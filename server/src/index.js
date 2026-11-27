import { config } from './config.js';
import { createApp } from './app.js';
import { pool } from './db/pool.js';

const app = createApp();
const server = app.listen(config.PORT, () => {
  console.log(`HATSOFF API listening on http://localhost:${config.PORT} (${config.NODE_ENV})`);
});

async function shutdown(signal) {
  console.log(`${signal} received, shutting down…`);
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('unhandledRejection', (reason) => console.error('Unhandled promise rejection:', reason));
process.on('SIGTERM', () => shutdown('SIGTERM'));
