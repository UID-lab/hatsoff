// /api/admin/chat — the visitors who left their email and phone number in the chat
// assistant, and the questions they asked. Admins and editors can read them, change their
// status and notes, and export them; only admins can delete them (deleting is final).
import { Router } from 'express';
import { z } from 'zod';
import { adminPool } from '../db/pool.js';
import { asyncHandler, HttpError } from '../middleware/errors.js';
import { requireRole } from './auth.js';

const STATUSES = ['new', 'contacted', 'closed'];

function parse(schema, data) {
  const result = schema.safeParse(data ?? {});
  if (!result.success) {
    const details = result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    throw new HttpError(400, details[0].message, details);
  }
  return result.data;
}

const filtersSchema = z.object({
  status: z.enum(STATUSES).optional().catch(undefined),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
});
const PAGE_SIZE = 50;

// One query for the list and the export: the lead, how many questions, how many the
// assistant passed to the team (no answer, prices, bookings), and the latest question.
const LEADS_SQL = `
  SELECT l.id, l.email, l.phone, l.source_page, l.status, l.notes, l.created_at, l.last_seen_at,
         count(m.id)::int AS questions,
         (count(m.id) FILTER (WHERE m.outcome IN ('none', 'handoff')))::int AS for_team,
         (array_agg(m.question ORDER BY m.created_at DESC, m.id DESC) FILTER (WHERE m.id IS NOT NULL))[1] AS last_question,
         string_agg(m.question, ' | ' ORDER BY m.created_at, m.id) AS all_questions
    FROM chat_leads l
    LEFT JOIN chat_messages m ON m.lead_id = l.id
   WHERE ($1::text IS NULL OR l.status = $1)
     AND ($2::text IS NULL OR strpos(lower(l.email), lower($2)) > 0 OR strpos(l.phone, $2) > 0
          OR strpos(lower(coalesce(l.notes, '')), lower($2)) > 0)
   GROUP BY l.id
   ORDER BY l.last_seen_at DESC, l.id DESC`;

const toLead = (r) => ({
  id: r.id,
  email: r.email,
  phone: r.phone,
  sourcePage: r.source_page,
  status: r.status,
  notes: r.notes,
  createdAt: r.created_at,
  lastSeenAt: r.last_seen_at,
  questions: r.questions,
  forTeam: r.for_team,
  lastQuestion: r.last_question,
});

/** A CSV cell. Cells starting with = + - @ get a leading ' so spreadsheet apps don't run them as formulas. */
function csvCell(value) {
  let s = value == null ? '' : value instanceof Date ? value.toISOString().replace('T', ' ').slice(0, 16) : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) || s !== s.trim() ? `"${s.replace(/"/g, '""')}"` : s;
}

export function createChatLeadsRouter() {
  const r = Router();

  r.get(
    '/leads',
    asyncHandler(async (req, res) => {
      const f = parse(filtersSchema, req.query);
      const { rows } = await adminPool.query(`${LEADS_SQL} LIMIT ${PAGE_SIZE + 1} OFFSET ${(f.page - 1) * PAGE_SIZE}`, [f.status ?? null, f.q || null]);
      const counts = Object.fromEntries(STATUSES.map((s) => [s, 0]));
      for (const c of (await adminPool.query('SELECT status, count(*)::int AS n FROM chat_leads GROUP BY status')).rows) counts[c.status] = c.n;
      res.json({ leads: rows.slice(0, PAGE_SIZE).map(toLead), hasMore: rows.length > PAGE_SIZE, page: f.page, counts });
    })
  );

  // Spreadsheet of the leads matching the same filters (Excel opens it directly).
  r.get(
    '/export',
    asyncHandler(async (req, res) => {
      const f = parse(filtersSchema, req.query);
      const { rows } = await adminPool.query(`${LEADS_SQL} LIMIT 10000`, [f.status ?? null, f.q || null]);
      const header = ['Email', 'Phone', 'Status', 'Notes', 'First contact', 'Last activity', 'Started on', 'Questions', 'Questions asked'];
      const lines = rows.map((l) =>
        [l.email, l.phone, l.status, l.notes, l.created_at, l.last_seen_at, l.source_page, l.questions, l.all_questions].map(csvCell).join(',')
      );
      const day = new Date().toISOString().slice(0, 10);
      res
        .set('Content-Type', 'text/csv; charset=utf-8')
        .set('Content-Disposition', `attachment; filename="hatsoff-chat-enquiries-${day}.csv"`)
        .send(`﻿${[header.join(','), ...lines].join('\r\n')}\r\n`);
    })
  );

  const idParam = z.object({ id: z.coerce.number().int().positive() });

  r.get(
    '/leads/:id',
    asyncHandler(async (req, res) => {
      const { id } = parse(idParam, req.params);
      const { rows } = await adminPool.query(`SELECT * FROM (${LEADS_SQL}) l WHERE l.id = $3`, [null, null, id]);
      if (!rows[0]) throw new HttpError(404, 'This chat enquiry no longer exists');
      const { rows: messages } = await adminPool.query(
        `SELECT id, question, outcome, answer_slug AS "answerSlug", answer_title AS "answerTitle", created_at AS "createdAt"
           FROM chat_messages WHERE lead_id = $1 ORDER BY created_at, id`,
        [id]
      );
      res.json({ lead: toLead(rows[0]), messages });
    })
  );

  r.put(
    '/leads/:id',
    asyncHandler(async (req, res) => {
      const { id } = parse(idParam, req.params);
      const body = parse(
        z.object({ status: z.enum(STATUSES).optional(), notes: z.string().max(4000, 'The notes may have at most 4000 characters').nullable().optional() }),
        req.body
      );
      const { rowCount } = await adminPool.query(
        `UPDATE chat_leads SET status = COALESCE($2, status), notes = CASE WHEN $3 THEN $4 ELSE notes END WHERE id = $1`,
        [id, body.status ?? null, body.notes !== undefined, body.notes?.trim() || null]
      );
      if (!rowCount) throw new HttpError(404, 'This chat enquiry no longer exists');
      const { rows } = await adminPool.query(`SELECT * FROM (${LEADS_SQL}) l WHERE l.id = $3`, [null, null, id]);
      res.json(toLead(rows[0]));
    })
  );

  // Deleting removes the person's email, phone and questions for good (e.g. when they ask).
  r.delete(
    '/leads/:id',
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const { id } = parse(idParam, req.params);
      const { rowCount } = await adminPool.query('DELETE FROM chat_leads WHERE id = $1', [id]);
      if (!rowCount) throw new HttpError(404, 'This chat enquiry no longer exists');
      res.json({ ok: true });
    })
  );

  return r;
}
