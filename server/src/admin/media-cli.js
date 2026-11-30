// Media library from the command line.
//
//   npm run media:optimize                  shows which images would be made web-sized (changes nothing)
//   npm run media:optimize -- --apply       makes them web-sized; originals are kept in media/.originals
//   npm run media:optimize -- --apply --no-backup
//
// Uses MEDIA_DIR from server/.env (default server/public/media) and IMAGE_MAX_PX (default 2000).
import { parseArgs } from 'node:util';
import { config } from '../config.js';
import { MEDIA_DIR } from '../paths.js';
import { optimizeLibrary } from './optimizeMedia.js';

const mb = (bytes) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;
const [command, ...rest] = process.argv.slice(2);

if (command !== 'optimize') {
  console.error('Usage: npm run media:optimize [-- --apply [--no-backup]]');
  process.exit(1);
}
const { values } = parseArgs({ args: rest, options: { apply: { type: 'boolean' }, 'no-backup': { type: 'boolean' } } });
if (!config.IMAGE_MAX_PX) {
  console.log('IMAGE_MAX_PX is 0, so images are kept as they are. Nothing to do.');
  process.exit(0);
}

console.log(`${values.apply ? 'Optimizing' : 'Checking'} images in ${MEDIA_DIR}/images (largest side ${config.IMAGE_MAX_PX} px)…\n`);
const report = await optimizeLibrary(MEDIA_DIR, { apply: Boolean(values.apply), backup: !values['no-backup'] });
for (const c of report.changed) {
  console.log(`  ${c.path}  ${c.from}${c.resized ? ` → ${c.to}` : ''}  ${mb(c.before)} → ${mb(c.after)}`);
}
const saved = report.bytesBefore - report.bytesAfter;
console.log(`\n${report.checked} images checked, ${report.changed.length} ${values.apply ? 'made' : 'can be made'} web-sized (${mb(report.bytesBefore)} → ${mb(report.bytesAfter)}, ${saved >= 0 ? 'saves' : 'adds'} ${mb(Math.abs(saved))}).`);
if (!values.apply && report.changed.length) console.log('Run again with --apply to change them:  npm run media:optimize -- --apply');
if (values.apply && report.changed.length && !values['no-backup']) console.log(`The originals are in ${MEDIA_DIR}/.originals (not on the website). Delete that folder once you're happy.`);
