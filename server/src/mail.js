// Sending email (used for password-reset links).
//
// With SMTP_HOST set, mail goes through that server (Google Workspace, Microsoft 365,
// Amazon SES, Brevo, Mailgun, your web host …). Without it, nothing is sent: the message
// is printed in the server log and kept in `outbox`, which is enough for development
// and tests. On staging/production, password reset by email needs SMTP_HOST.
import nodemailer from 'nodemailer';
import { config } from './config.js';

// Tests (NODE_ENV=test) never send real email, even when SMTP settings are present.
export const mailConfigured = Boolean(config.SMTP_HOST) && config.NODE_ENV !== 'test';
export const mailAvailable = mailConfigured || config.NODE_ENV !== 'production';

/** Messages "sent" without an SMTP server (newest last; development and tests only). */
export const outbox = [];

const from = config.MAIL_FROM || config.SMTP_USER || 'HATSOFF Website <no-reply@localhost>';
const local = ['localhost', '127.0.0.1', '::1'].includes(config.SMTP_HOST);
const secure = config.SMTP_SECURE || config.SMTP_PORT === 465;

let transport = null;
function getTransport() {
  transport ??= nodemailer.createTransport({
    host: config.SMTP_HOST,
    port: config.SMTP_PORT,
    secure,
    // Never send the password unencrypted to a mail server elsewhere.
    requireTLS: !secure && !local,
    auth: config.SMTP_USER ? { user: config.SMTP_USER, pass: config.SMTP_PASS } : undefined,
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 30_000,
  });
  return transport;
}

/** Sends { to, subject, text, html }. Throws if the mail server refuses it. */
export async function sendMail({ to, subject, text, html }) {
  const message = { from, to, subject, text, html };
  if (!mailConfigured) {
    outbox.push(message);
    if (outbox.length > 20) outbox.shift();
    if (config.NODE_ENV !== 'test') {
      console.log(`\n✉  Email (not sent, because SMTP_HOST is not set)\n   To: ${to}\n   Subject: ${subject}\n\n${text.replace(/^/gm, '   ')}\n`);
    }
    return;
  }
  await getTransport().sendMail(message);
}

/** Escapes text for use inside the HTML version of an email. */
export const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
