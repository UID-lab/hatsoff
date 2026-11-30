// /api/chat — the chat assistant on the website (the helicopter button).
//
//   GET  /api/chat/suggestions  the buttons offered after "How can I help you?"
//   POST /api/chat/leads        the visitor's email and phone → a chat token
//   POST /api/chat/ask          a question (with the token) → an answer from the website
//
// These are the only public routes that write to the database, and only to the chat tables
// (on servers the website's login may insert there, and nothing else). Content stays read-only.
import express, { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { pool } from '../db/pool.js';
import { config } from '../config.js';
import { asyncHandler, HttpError } from '../middleware/errors.js';
import { escapeHtml, mailAvailable, sendMail } from '../mail.js';
import { CHAT_DAYS, createChatToken, readChatToken, sessionsEnabled } from '../admin/session.js';
import { getKnowledge } from './knowledge.js';
import { answerQuestion } from './answer.js';

function parse(schema, data) {
  const result = schema.safeParse(data ?? {});
  if (!result.success) {
    const details = result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    throw new HttpError(400, details[0].message, details);
  }
  return result.data;
}

const phoneDigits = (p) => p.replace(/\D/g, '').length;
const leadSchema = z.object({
  email: z.string().trim().toLowerCase().max(200, 'Please enter a valid email address').email('Please enter a valid email address'),
  phone: z
    .string()
    .trim()
    .max(30, 'Please enter a valid phone number')
    .refine((p) => /^\+?[\d\s().-]+$/.test(p) && phoneDigits(p) >= 7 && phoneDigits(p) <= 15, 'Please enter a valid phone number')
    .transform((p) => p.replace(/\s+/g, ' ')),
  // Where the chat was started; just for the team's information.
  page: z.string().max(200).regex(/^\/[^\s]*$/).optional().catch(undefined),
  // Left empty by people; filled in by spam robots (the field is hidden on the website).
  website: z.string().max(500).optional(),
});
const askSchema = z.object({
  token: z.string().min(1, 'Please share your email address first').max(2048),
  question: z.string().trim().min(1, 'Please type a question').max(500, 'Please keep your question under 500 characters'),
  slug: z.string().max(100).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).optional(),
});

/** One row per email address: a returning visitor keeps their row (with their new phone number). */
async function saveLead({ email, phone, page }) {
  const found = await pool.query('SELECT id FROM chat_leads WHERE email = $1', [email]);
  if (found.rows[0]) {
    await pool.query('UPDATE chat_leads SET phone = $2, last_seen_at = now() WHERE id = $1', [found.rows[0].id, phone]);
    return { id: found.rows[0].id, created: false };
  }
  try {
    const { rows } = await pool.query('INSERT INTO chat_leads (email, phone, source_page) VALUES ($1, $2, $3) RETURNING id', [
      email,
      phone,
      page ?? null,
    ]);
    return { id: rows[0].id, created: true };
  } catch (err) {
    if (err.code === '23505') return saveLead({ email, phone, page }); // the same email at the same moment
    throw err;
  }
}

/** Emails the team (CHAT_NOTIFY_EMAIL) about a new visitor. Never delays or breaks the chat. */
function notifyTeam({ email, phone, page }) {
  const to = config.CHAT_NOTIFY_EMAIL.trim();
  if (!to || !mailAvailable) return;
  const portal = config.SITE_URL ? `${config.SITE_URL}/admin/chat` : '/admin/chat';
  const lines = [`Email: ${email}`, `Phone: ${phone}`, `Started on: ${page || '(unknown page)'}`];
  sendMail({
    to,
    subject: `New chat enquiry from ${email}`,
    text: `Someone left their details in the chat on the website:\n\n${lines.join('\n')}\n\nTheir questions are listed in the admin portal: ${portal}\n`,
    html:
      `<p>Someone left their details in the chat on the website:</p><p>${lines.map(escapeHtml).join('<br>')}</p>` +
      `<p>Their questions are listed in the admin portal: <a href="${escapeHtml(portal)}">Chat enquiries</a></p>`,
  }).catch((err) => console.error('Could not email the chat enquiry to the team:', err.message));
}

/** limits: { leadsPerHour, questionsPer10Minutes } per IP address (tests raise them). */
export function createChatRouter({ leadsPerHour = 10, questionsPer10Minutes = 60 } = {}) {
  const r = Router();
  r.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  r.use(express.json({ limit: '16kb' }));

  const limited = (windowMinutes, limit, message) =>
    rateLimit({ windowMs: windowMinutes * 60_000, limit, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: { status: 429, message } } });
  const leadLimit = limited(60, leadsPerHour, 'Too many attempts. Please try again later.');
  const askLimit = limited(10, questionsPer10Minutes, "You've asked a lot of questions in a short time. Please wait a few minutes.");

  async function openChat() {
    const kb = await getKnowledge();
    if (kb.settings.chat_enabled !== 'true') throw new HttpError(404, 'The chat is switched off');
    if (!sessionsEnabled) throw Object.assign(new HttpError(503, "The chat isn't available right now. Please try again later."), { expose: true });
    return kb;
  }

  r.get(
    '/suggestions',
    asyncHandler(async (req, res) => {
      const kb = await openChat();
      res.json({ suggestions: kb.suggestions });
    })
  );

  r.post(
    '/leads',
    leadLimit,
    asyncHandler(async (req, res) => {
      const kb = await openChat();
      const body = parse(leadSchema, req.body);
      if (body.website) throw new HttpError(400, 'Something went wrong. Please try again.');
      const { id, created } = await saveLead(body);
      if (created) notifyTeam(body);
      res.status(created ? 201 : 200).json({ token: await createChatToken(id), expiresInDays: CHAT_DAYS, suggestions: kb.suggestions });
    })
  );

  r.post(
    '/ask',
    askLimit,
    asyncHandler(async (req, res) => {
      const kb = await openChat();
      const body = parse(askSchema, req.body);
      const leadId = await readChatToken(body.token);
      const lead = leadId && (await pool.query('SELECT id, email FROM chat_leads WHERE id = $1', [leadId])).rows[0];
      if (!lead) throw new HttpError(401, 'Please share your email address and phone number again.');

      const result = answerQuestion(kb, body.question, { slug: body.slug, email: lead.email });
      await pool.query(
        'INSERT INTO chat_messages (lead_id, question, outcome, answer_slug, answer_title) VALUES ($1, $2, $3, $4, $5)',
        [lead.id, body.question, result.outcome, result.answerSlug ?? null, result.answerTitle ? result.answerTitle.slice(0, 200) : null]
      );
      await pool.query('UPDATE chat_leads SET last_seen_at = now() WHERE id = $1', [lead.id]);
      res.json(result.reply);
    })
  );

  return r;
}
