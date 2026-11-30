// Makes uploaded photos web-sized (sharp / libvips).
//
// JPG, PNG and WebP images are:
//   - turned upright (phone photos are often stored sideways with an "orientation" tag),
//   - scaled down to fit within IMAGE_MAX_PX × IMAGE_MAX_PX (never scaled up),
//   - stripped of hidden data such as camera details and GPS location,
//   - re-compressed (JPG quality 82, WebP 80, PNG at maximum lossless compression).
// An image that needs none of that, and wouldn't get at least 10 % smaller, is kept exactly as
// uploaded. GIFs and animated images are always kept as uploaded (resizing would stop them).
import sharp from 'sharp';
import { config } from '../config.js';

const FORMATS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

/**
 * @returns {Promise<{ buffer: Buffer, width?: number, height?: number, resized: boolean,
 *   changed: boolean, originalWidth?: number, originalHeight?: number }>}
 */
export async function optimizeImage(buffer, ext) {
  const max = config.IMAGE_MAX_PX;
  if (!FORMATS.has(ext) || !max) return { buffer, resized: false, changed: false };

  let meta;
  try {
    meta = await sharp(buffer, { failOn: 'none' }).metadata();
  } catch {
    return { buffer, resized: false, changed: false }; // unreadable: keep it as it is
  }
  const sideways = (meta.orientation || 1) >= 5;
  const width = sideways ? meta.height : meta.width;
  const height = sideways ? meta.width : meta.height;
  if ((meta.pages || 1) > 1) return { buffer, width, height, resized: false, changed: false }; // animated

  const tooBig = width > max || height > max;
  const hidden = Boolean(meta.exif || meta.xmp || meta.iptc) || (meta.orientation || 1) !== 1;

  let pipeline = sharp(buffer, { failOn: 'none' }).rotate(); // upright; metadata is not copied
  if (tooBig) pipeline = pipeline.resize({ width: max, height: max, fit: 'inside', withoutEnlargement: true });
  if (ext === '.png') pipeline = pipeline.png({ compressionLevel: 9, adaptiveFiltering: true });
  else if (ext === '.webp') pipeline = pipeline.webp({ quality: 80 });
  else pipeline = pipeline.jpeg({ quality: 82, mozjpeg: true });

  let out;
  try {
    out = await pipeline.toBuffer({ resolveWithObject: true });
  } catch {
    return { buffer, width, height, resized: false, changed: false };
  }
  const smaller = out.data.length < buffer.length * 0.9;
  if (!tooBig && !hidden && !smaller) return { buffer, width, height, resized: false, changed: false };
  return {
    buffer: out.data,
    width: out.info.width,
    height: out.info.height,
    resized: tooBig,
    changed: true,
    originalWidth: width,
    originalHeight: height,
  };
}
