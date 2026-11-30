// Makes the images already in the media library web-sized, using the upload rules
// (images.js: upright, at most IMAGE_MAX_PX, no hidden camera/GPS data, re-compressed), but
// only for images where that clearly helps (see below).
// File names don't change, so every link keeps working. Originals are kept in
// media/.originals (never served) unless backup is false.
import fs from 'node:fs/promises';
import path from 'node:path';
import { optimizeImage } from './images.js';

const FORMATS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

async function imageFiles(dir, rel = '') {
  const out = [];
  for (const e of await fs.readdir(path.join(dir, rel), { withFileTypes: true }).catch(() => [])) {
    if (e.name.startsWith('.')) continue;
    const child = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...(await imageFiles(dir, child)));
    else if (FORMATS.has(path.extname(e.name).toLowerCase())) out.push(child);
  }
  return out.sort();
}

/**
 * Checks (and with apply: true, changes) every JPG/PNG/WebP under media/images.
 * @returns {{ applied, checked, changed: Array<{ path, before, after, resized, from, to }>, bytesBefore, bytesAfter }}
 */
export async function optimizeLibrary(mediaDir, { apply = false, backup = true } = {}) {
  const imagesDir = path.join(mediaDir, 'images');
  const report = { applied: apply, checked: 0, changed: [], bytesBefore: 0, bytesAfter: 0 };
  for (const rel of await imageFiles(imagesDir)) {
    const full = path.join(imagesDir, rel);
    const buffer = await fs.readFile(full);
    report.checked++;
    const out = await optimizeImage(buffer, path.extname(rel).toLowerCase());
    // Existing images are only rewritten when it really helps: too large, or at least 30 %
    // and 100 KB smaller. Small logos and banners are left alone, so they never lose sharpness.
    const saved = buffer.length - out.buffer.length;
    if (!out.changed || !(out.resized || (saved >= 100 * 1024 && saved >= buffer.length * 0.3))) continue;
    report.changed.push({
      path: `/media/images/${rel}`,
      before: buffer.length,
      after: out.buffer.length,
      resized: out.resized,
      from: out.originalWidth ? `${out.originalWidth}×${out.originalHeight}` : `${out.width}×${out.height}`,
      to: `${out.width}×${out.height}`,
    });
    report.bytesBefore += buffer.length;
    report.bytesAfter += out.buffer.length;
    if (!apply) continue;
    if (backup) {
      const copy = path.join(mediaDir, '.originals', 'images', rel);
      if (!(await fs.stat(copy).catch(() => null))) {
        await fs.mkdir(path.dirname(copy), { recursive: true });
        await fs.copyFile(full, copy);
      }
    }
    // Write next to it, then swap, so a visitor never gets a half-written file.
    const temp = `${full}.optimizing-${process.pid}`;
    await fs.writeFile(temp, out.buffer);
    await fs.rename(temp, full);
  }
  return report;
}
