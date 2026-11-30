// Media library: list and upload files in server/public/media.
import fs from 'node:fs/promises';
import path from 'node:path';
import multer from 'multer';
import { config } from '../config.js';
import { HttpError } from '../middleware/errors.js';
import { optimizeImage } from './images.js';

export const FOLDERS = ['images', 'pdf', 'video'];

// Allowed file types. SVG is deliberately excluded: it can carry scripts.
const TYPES = {
  '.jpg': 'images', '.jpeg': 'images', '.png': 'images', '.webp': 'images', '.gif': 'images',
  '.pdf': 'pdf',
  '.mp4': 'video', '.webm': 'video',
};

// The first bytes of each format, so a renamed file can't slip through.
function contentMatches(ext, buf) {
  const starts = (...bytes) => bytes.every((b, i) => buf[i] === b);
  switch (ext) {
    case '.jpg':
    case '.jpeg':
      return starts(0xff, 0xd8, 0xff);
    case '.png':
      return starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
    case '.gif':
      return starts(0x47, 0x49, 0x46, 0x38);
    case '.webp':
      return starts(0x52, 0x49, 0x46, 0x46) && buf.subarray(8, 12).toString('latin1') === 'WEBP';
    case '.pdf':
      return starts(0x25, 0x50, 0x44, 0x46);
    case '.mp4':
      return buf.subarray(4, 8).toString('latin1') === 'ftyp';
    case '.webm':
      return starts(0x1a, 0x45, 0xdf, 0xa3);
    default:
      return false;
  }
}

/** "My Photo (1).JPG" → "my-photo-1.jpg" */
export function safeFileName(original) {
  const ext = path.extname(original).toLowerCase();
  const base =
    path
      .basename(original, path.extname(original))
      .normalize('NFKD')
      .replace(/[^\w\s.-]/g, '')
      .trim()
      .replace(/[\s_.]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .toLowerCase()
      .slice(0, 80) || 'file';
  return base + ext;
}

/** Every file in the media library (dot-folders such as .trash are skipped), newest first. */
export async function listMediaFiles(mediaDir) {
  const files = [];
  const walk = async (dir, rel) => {
    let entries = [];
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (e.name.startsWith('.')) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) await walk(full, `${rel}${e.name}/`);
      else if (Object.hasOwn(TYPES, path.extname(e.name).toLowerCase())) {
        const st = await fs.stat(full);
        files.push({
          path: `/media/${rel}${e.name}`,
          name: e.name,
          folder: rel.split('/')[0],
          type: TYPES[path.extname(e.name).toLowerCase()],
          size: st.size,
          modified: st.mtime,
        });
      }
    }
  };
  for (const folder of FOLDERS) await walk(path.join(mediaDir, folder), `${folder}/`);
  return files.sort((a, b) => new Date(b.modified) - new Date(a.modified));
}

/** "/media/images/logo.jpg" → the file on disk. Refuses anything outside the media folders. */
export async function resolveMediaFile(mediaDir, publicPath) {
  const rel = typeof publicPath === 'string' && publicPath.startsWith('/media/') ? publicPath.slice('/media/'.length) : null;
  const parts = rel ? rel.split('/') : [];
  if (!rel || parts.length < 2 || !FOLDERS.includes(parts[0]) || parts.some((p) => !p || p.startsWith('.') || p.includes('\\'))) {
    throw new HttpError(400, 'Not a file in the media library');
  }
  const full = path.join(mediaDir, ...parts);
  if (!full.startsWith(path.join(mediaDir, parts[0]) + path.sep)) throw new HttpError(400, 'Not a file in the media library');
  const st = await fs.stat(full).catch(() => null);
  if (!st?.isFile()) throw new HttpError(404, 'That file is not in the media library (any more)');
  return { full, rel, folder: parts[0], name: parts[parts.length - 1], ext: path.extname(full).toLowerCase(), publicPath };
}

const readOnly = (e) =>
  e.code === 'EACCES' || e.code === 'EROFS' || e.code === 'EPERM'
    ? Object.assign(new HttpError(500, 'The media folder is read-only on this server, so files cannot be changed'), { expose: true })
    : e;

/**
 * Renames a file in place (same folder, same type). Returns the new public path.
 * The name is cleaned like an upload ("My Photo" → my-photo.jpg) unless exact is true, which
 * undo uses to bring back an old name as it was (only checked to be a plain file name).
 */
export async function renameMediaFile(file, newName, { exact = false } = {}) {
  const raw = String(newName || '').trim();
  let name;
  if (exact) {
    if (!raw || raw.length > 150 || /[\\/\u0000-\u001f]/.test(raw) || raw.startsWith('.') || path.extname(raw).toLowerCase() !== file.ext) {
      throw new HttpError(400, 'Not a valid file name');
    }
    name = raw;
  } else {
    name = safeFileName(`${path.basename(raw, path.extname(raw))}${file.ext}`);
  }
  if (name === file.name) return { path: file.publicPath, name, full: file.full };
  const full = path.join(path.dirname(file.full), name);
  if (await fs.stat(full).catch(() => null)) throw new HttpError(409, `There is already a file called ${name}`);
  try {
    await fs.rename(file.full, full);
  } catch (e) {
    throw readOnly(e);
  }
  return { path: `${file.publicPath.slice(0, -file.name.length)}${name}`, name, full };
}

// Deleted files go to media/.trash (never served) for TRASH_DAYS, so a delete can be undone.
const TRASH_DAYS = 30;
const trashDir = (mediaDir) => path.join(mediaDir, '.trash');

async function purgeTrash(mediaDir) {
  const cutoff = Date.now() - TRASH_DAYS * 86_400_000;
  for (const name of await fs.readdir(trashDir(mediaDir)).catch(() => [])) {
    const stamp = Number(name.split('-')[0]);
    if (stamp && stamp < cutoff) await fs.rm(path.join(trashDir(mediaDir), name), { force: true });
  }
}

/** Moves a file to the trash. Returns the id that restores it. */
export async function trashMediaFile(mediaDir, file) {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  try {
    await fs.mkdir(trashDir(mediaDir), { recursive: true });
    await fs.rename(file.full, path.join(trashDir(mediaDir), `${id}--${encodeURIComponent(file.rel)}`));
  } catch (e) {
    throw readOnly(e);
  }
  await purgeTrash(mediaDir).catch(() => {});
  return id;
}

/** Puts a trashed file back where it was. */
export async function restoreMediaFile(mediaDir, id) {
  if (!/^\d+-[a-z0-9]+$/.test(String(id))) throw new HttpError(400, 'Unknown deleted file');
  const entry = (await fs.readdir(trashDir(mediaDir)).catch(() => [])).find((n) => n.startsWith(`${id}--`));
  if (!entry) throw new HttpError(404, 'That deleted file is no longer in the trash');
  const rel = decodeURIComponent(entry.slice(id.length + 2));
  const target = path.join(mediaDir, ...rel.split('/'));
  if (!FOLDERS.includes(rel.split('/')[0]) || !target.startsWith(mediaDir + path.sep)) throw new HttpError(400, 'Unknown deleted file');
  if (await fs.stat(target).catch(() => null)) throw new HttpError(409, `There is already a file called ${path.basename(target)}`);
  await fs.mkdir(path.dirname(target), { recursive: true });
  try {
    await fs.rename(path.join(trashDir(mediaDir), entry), target);
  } catch (e) {
    throw readOnly(e);
  }
  return { path: `/media/${rel}`, name: path.basename(target) };
}

export function createMediaHandlers(mediaDir) {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: config.MAX_UPLOAD_MB * 1024 * 1024, files: 1 },
  }).single('file');

  async function list(req, res) {
    res.json(await listMediaFiles(mediaDir));
  }

  function create(req, res, next) {
    upload(req, res, async (err) => {
      try {
        if (err) {
          throw new HttpError(400, err.code === 'LIMIT_FILE_SIZE' ? `The file is larger than ${config.MAX_UPLOAD_MB} MB` : err.message);
        }
        if (!req.file) throw new HttpError(400, 'Choose a file to upload (form field "file")');
        const ext = path.extname(req.file.originalname).toLowerCase();
        const folder = Object.hasOwn(TYPES, ext) ? TYPES[ext] : null;
        if (!folder) throw new HttpError(400, `Only ${Object.keys(TYPES).join(', ')} files can be uploaded`);
        if (!contentMatches(ext, req.file.buffer)) throw new HttpError(400, `The file's content is not a real ${ext} file`);

        // Photos: upright, web-sized, without hidden camera/GPS data (see images.js).
        const image = folder === 'images' ? await optimizeImage(req.file.buffer, ext) : null;
        const data = image?.buffer ?? req.file.buffer;

        const dir = path.join(mediaDir, folder);
        await fs.mkdir(dir, { recursive: true });
        let name = safeFileName(req.file.originalname);
        const stem = name.slice(0, -ext.length);
        for (let i = 2; ; i++) {
          try {
            await fs.writeFile(path.join(dir, name), data, { flag: 'wx' }); // never overwrites
            break;
          } catch (e) {
            if (e.code !== 'EEXIST') throw e;
            name = `${stem}-${i}${ext}`;
          }
        }
        res.status(201).json({
          path: `/media/${folder}/${name}`,
          name,
          folder,
          type: folder,
          size: data.length,
          originalSize: req.file.size,
          ...(image && {
            width: image.width ?? null,
            height: image.height ?? null,
            resized: image.resized,
            optimized: image.changed,
            ...(image.resized && { originalWidth: image.originalWidth, originalHeight: image.originalHeight }),
          }),
        });
      } catch (e) {
        if (e.code === 'EACCES' || e.code === 'EROFS') {
          next(new HttpError(500, 'The media folder is read-only on this server, so files cannot be uploaded'));
        } else next(e);
      }
    });
  }

  return { list, create };
}
