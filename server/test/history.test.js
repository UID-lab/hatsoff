// Change history and undo (db/schema.sql). Needs a seeded database at DATABASE_URL.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { pool } from '../src/db/pool.js';

after(() => pool.end());
const q = async (sql, params) => (await pool.query(sql, params)).rows;
const last = async () => (await q('SELECT * FROM change_history ORDER BY id DESC LIMIT 1'))[0];
const historyCount = async () => (await q('SELECT count(*)::int AS n FROM change_history'))[0].n;

test('an edit is recorded with old and new values, and can be undone', async () => {
  const [before] = await q(`SELECT value FROM contact_details WHERE label = 'Fax'`);
  await q(`UPDATE contact_details SET value = 'TEST-VALUE' WHERE label = 'Fax'`);
  const h = await last();
  assert.equal(h.table_name, 'contact_details');
  assert.equal(h.action, 'UPDATE');
  assert.deepEqual(h.changed_columns, ['value']);
  assert.equal(h.old_row.value, before.value);
  assert.equal(h.new_row.value, 'TEST-VALUE');

  await q('SELECT undo_change($1)', [h.id]);
  const [after] = await q(`SELECT value FROM contact_details WHERE label = 'Fax'`);
  assert.equal(after.value, before.value);
  assert.equal((await last()).note, `undo of change #${h.id}`);
});

test('saving without a real change, or with recording switched off, adds nothing', async () => {
  const n = await historyCount();
  await q(`UPDATE pages SET title = title WHERE slug = 'facilities'`);
  assert.equal(await historyCount(), n);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`SET LOCAL hatsoff.skip_history = 'on'`);
    await client.query(`UPDATE pages SET title = 'Not recorded' WHERE slug = 'facilities'`);
    const { rows } = await client.query('SELECT count(*)::int AS n FROM change_history');
    assert.equal(rows[0].n, n);
  } finally {
    await client.query('ROLLBACK');
    client.release();
  }
});

test('deleting a page records its sections and items too; undo_transaction brings all back', async () => {
  const [page] = await q(`SELECT id FROM pages WHERE slug = 'board-of-directors'`);
  const counts = async () =>
    (
      await q(
        `SELECT (SELECT count(*) FROM page_sections WHERE page_id = $1)::int AS sections,
                (SELECT count(*) FROM section_items i JOIN page_sections s ON s.id = i.section_id
                  WHERE s.page_id = $1)::int AS items`,
        [page.id]
      )
    )[0];
  const before = await counts();
  assert.ok(before.items > 0);

  await q('DELETE FROM pages WHERE id = $1', [page.id]);
  const { txid } = await last();
  const entries = await q('SELECT table_name, action FROM change_history WHERE txid = $1', [txid]);
  assert.equal(entries.length, 1 + before.sections + before.items);
  assert.ok(entries.every((e) => e.action === 'DELETE'));

  await q('SELECT undo_transaction($1)', [txid]);
  const [restored] = await q(`SELECT id FROM pages WHERE slug = 'board-of-directors'`);
  assert.equal(restored.id, page.id, 'same id as before');
  assert.deepEqual(await counts(), before);
});

test('an old change cannot be undone over a newer one (nothing changes)', async () => {
  const [orig] = await q('SELECT title FROM news_items WHERE id = 1');
  await q(`UPDATE news_items SET title = 'First edit' WHERE id = 1`);
  const first = await last();
  await q(`UPDATE news_items SET title = 'Second edit' WHERE id = 1`);
  const second = await last();

  await assert.rejects(q('SELECT undo_change($1)', [first.id]), /was changed or deleted after it/);
  assert.equal((await q('SELECT title FROM news_items WHERE id = 1'))[0].title, 'Second edit');

  await q('SELECT undo_change($1)', [second.id]);
  await q('SELECT undo_change($1)', [first.id]);
  assert.equal((await q('SELECT title FROM news_items WHERE id = 1'))[0].title, orig.title);
});

test('rows added together: undoing only the parent is refused, undoing the save removes both', async () => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`INSERT INTO pages (slug, title) VALUES ('history-test', 'History test')`);
    await client.query(
      `INSERT INTO page_sections (page_id, section_type, heading) SELECT id, 'text', 'Hi' FROM pages WHERE slug = 'history-test'`
    );
    await client.query('COMMIT');
  } finally {
    client.release();
  }
  const [pageInsert] = await q(
    `SELECT id, txid FROM change_history WHERE table_name = 'pages' AND action = 'INSERT' ORDER BY id DESC LIMIT 1`
  );
  await assert.rejects(q('SELECT undo_change($1)', [pageInsert.id]), /were added inside/);
  await q('SELECT undo_transaction($1)', [pageInsert.txid]);
  assert.equal((await q(`SELECT count(*)::int AS n FROM pages WHERE slug = 'history-test'`))[0].n, 0);
});

test('recent_changes gives a readable summary', async () => {
  await q(`UPDATE site_settings SET value = 'Summary test' WHERE key = 'footer_training_title'`);
  const [row] = await q('SELECT * FROM recent_changes LIMIT 1');
  assert.match(row.summary, /^value: .+ → Summary test$/);
  await q('SELECT undo_change($1)', [row.id]);
});
