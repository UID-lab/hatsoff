// Where media files are used in the content, and moving those links when a file is renamed.
//
// Content stores plain paths such as "/media/images/logo.jpg" or "/media/pdf/CSR Policy.pdf",
// in image/link columns and inside text. A path counts as used when it appears in any text
// value and isn't just the start of a longer file name ("a.jpg" is not "a.jpg.bak").
import { describeTables } from './tables.js';

const ident = (s) => `"${String(s).replace(/"/g, '""')}"`;
const NAME_CHAR = /[A-Za-z0-9_.-]/;

/** Positions of `path` in `text` that are whole paths. */
function wholeMatches(text, path) {
  const found = [];
  for (let at = text.indexOf(path); at !== -1; at = text.indexOf(path, at + 1)) {
    if (!NAME_CHAR.test(text.charAt(at + path.length))) found.push(at);
  }
  return found;
}

export const usesPath = (text, path) => typeof text === 'string' && wholeMatches(text, path).length > 0;

/** Every text value in the content that mentions /media/, with where it is. */
async function mediaTexts(db) {
  const tables = await describeTables();
  const out = [];
  for (const meta of Object.values(tables)) {
    const { rows } = await db.query(`SELECT * FROM ${ident(meta.name)}`);
    const labels = Object.fromEntries(meta.columns.map((c) => [c.name, c.label]));
    for (const row of rows) {
      for (const [column, value] of Object.entries(row)) {
        if (typeof value !== 'string' || !value.includes('/media/')) continue;
        const title = meta.titleColumns.map((c) => row[c]).find((v) => v !== null && v !== undefined && String(v).trim() !== '');
        out.push({
          table: meta.name,
          tableLabel: meta.label,
          rowKey: String(row[meta.pk]),
          title: title ? String(title).slice(0, 120) : `#${row[meta.pk]}`,
          column,
          columnLabel: labels[column] || column,
          value,
        });
      }
    }
  }
  return out;
}

/** For each path: how many places use it. */
export async function countMediaUses(db, paths) {
  const texts = await mediaTexts(db);
  return new Map(paths.map((p) => [p, texts.filter((t) => usesPath(t.value, p)).length]));
}

/** The places that use one path: [{ table, tableLabel, rowKey, title, column, columnLabel }]. */
export async function findMediaUses(db, path) {
  return (await mediaTexts(db)).filter((t) => usesPath(t.value, path)).map(({ value, ...where }) => where);
}

/**
 * Replaces `from` with `to` in every text value that uses it (inside the caller's transaction,
 * so the edits are recorded in the change history). Returns the number of values changed.
 */
export async function replaceMediaPath(db, from, to) {
  const tables = await describeTables();
  let changed = 0;
  for (const meta of Object.values(tables)) {
    const { rows } = await db.query(`SELECT * FROM ${ident(meta.name)}`);
    for (const row of rows) {
      const set = {};
      for (const [column, value] of Object.entries(row)) {
        if (!usesPath(value, from)) continue;
        // Replace from the end, so earlier positions stay valid.
        let next = value;
        for (const at of wholeMatches(value, from).reverse()) next = next.slice(0, at) + to + next.slice(at + from.length);
        set[column] = next;
      }
      const cols = Object.keys(set);
      if (!cols.length) continue;
      await db.query(
        `UPDATE ${ident(meta.name)} SET ${cols.map((c, i) => `${ident(c)} = $${i + 1}`).join(', ')} WHERE ${ident(meta.pk)}::text = $${cols.length + 1}`,
        [...cols.map((c) => set[c]), String(row[meta.pk])]
      );
      changed += cols.length;
    }
  }
  return changed;
}
