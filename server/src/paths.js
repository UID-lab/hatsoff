// Folders the server works with.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';

export const SERVER_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
/** Images, PDFs and videos, served at /media. MEDIA_DIR moves it (the browser tests use a throwaway one). */
export const MEDIA_DIR = config.MEDIA_DIR ? path.resolve(config.MEDIA_DIR) : path.join(SERVER_DIR, 'public', 'media');
