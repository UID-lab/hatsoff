import { config } from './config.js';
import { createApp } from './app.js';
import { closePools } from './db/pool.js';

const app = createApp();
const server = app.listen(config.PORT, () => {
  console.log(`HATSOFF API listening on http://localhost:${config.PORT} (${config.NODE_ENV})`);
  // Things an operator should know about when a server starts.
  if (config.NODE_ENV === 'production') {
    if (!config.JWT_SECRET) console.warn('⚠  The admin portal and the chat assistant are switched off: set JWT_SECRET (see README § 6d).');
    if (!config.SMTP_HOST) console.warn('⚠  "Forgot your password?" emails are off: set SMTP_HOST and the other SMTP_ settings.');
    else if (!config.SITE_URL) console.warn('⚠  "Forgot your password?" emails are off: set SITE_URL, used in the reset links.');
    if (config.CHAT_NOTIFY_EMAIL && !config.SMTP_HOST) console.warn('⚠  Chat enquiries are not emailed to CHAT_NOTIFY_EMAIL: set SMTP_HOST (they are still in the admin portal).');
  }
});

async function shutdown(signal) {
  console.log(`${signal} received, shutting down…`);
  server.close(async () => {
    await closePools();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('unhandledRejection', (reason) => console.error('Unhandled promise rejection:', reason));
process.on('SIGTERM', () => shutdown('SIGTERM'));
