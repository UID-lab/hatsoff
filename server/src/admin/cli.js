// Manage admin portal users from the command line (e.g. to create the first admin).
//
//   npm run admin:create -- --email you@example.com --name "Your Name" [--role editor]
//   npm run admin:password -- --email you@example.com
//   npm run admin:list
//
// Passwords are typed at a hidden prompt (or read from standard input when piped),
// so they never end up in your shell history.
import readline from 'node:readline';
import { parseArgs } from 'node:util';
import { adminPool, closePools } from '../db/pool.js';
import { hashPassword, passwordProblem } from './passwords.js';

const [command, ...rest] = process.argv.slice(2);
const { values: opts } = parseArgs({
  args: rest,
  options: { email: { type: 'string' }, name: { type: 'string' }, role: { type: 'string', default: 'admin' } },
  allowPositionals: false,
});

let pipedLines = null;
async function ask(question, { hidden = false } = {}) {
  if (!process.stdin.isTTY) {
    if (!pipedLines) {
      let data = '';
      for await (const chunk of process.stdin) data += chunk;
      pipedLines = data.split(/\r?\n/);
    }
    return pipedLines.shift() ?? '';
  }
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) {
      // Print the question, then echo nothing while the password is typed.
      rl._writeToOutput = (s) => {
        if (s.startsWith(question)) rl.output.write(question);
      };
    }
    rl.question(question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write('\n');
      resolve(answer);
    });
  });
}

async function askNewPassword() {
  const pw = await ask('New password (at least 12 characters): ', { hidden: true });
  const problem = passwordProblem(pw);
  if (problem) throw new Error(problem);
  const again = await ask('Repeat the password: ', { hidden: true });
  if (pw !== again) throw new Error('The two passwords are different');
  return pw;
}

function needEmail() {
  const email = (opts.email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+$/.test(email)) throw new Error('Give a valid --email');
  return email;
}

async function main() {
  if (command === 'create') {
    const email = needEmail();
    const name = (opts.name || '').trim();
    if (!name) throw new Error('Give a --name, e.g. --name "Jane Smith"');
    if (!['admin', 'editor'].includes(opts.role)) throw new Error('--role must be admin or editor');
    const password = await askNewPassword();
    const { rows } = await adminPool.query(
      `INSERT INTO admin_users (email, name, role, password_hash) VALUES ($1, $2, $3, $4)
       ON CONFLICT (email) DO NOTHING RETURNING id`,
      [email, name, opts.role, await hashPassword(password)]
    );
    if (!rows.length) throw new Error(`${email} already exists. Use admin:password to set a new password.`);
    console.log(`✔ Created ${opts.role} ${email}. Log in at /admin.`);
  } else if (command === 'password') {
    const email = needEmail();
    const password = await askNewPassword();
    const { rowCount } = await adminPool.query(
      `UPDATE admin_users SET password_hash = $2, session_version = session_version + 1, is_active = true,
              password_reset_hash = NULL, password_reset_expires_at = NULL
        WHERE email = $1`,
      [email, await hashPassword(password)]
    );
    if (!rowCount) throw new Error(`There is no admin user ${email}`);
    console.log(`✔ New password set for ${email} (and the account is active). Other sessions were logged out.`);
  } else if (command === 'list') {
    const { rows } = await adminPool.query(
      'SELECT email, name, role, is_active, last_login_at FROM admin_users ORDER BY is_active DESC, email'
    );
    if (!rows.length) console.log('No admin users yet. Create one with: npm run admin:create -- --email … --name "…"');
    for (const u of rows) {
      console.log(
        `${u.is_active ? '●' : '○'} ${u.email.padEnd(34)} ${u.role.padEnd(7)} ${u.name}` +
          (u.last_login_at ? `  (last login ${u.last_login_at.toISOString().slice(0, 16).replace('T', ' ')})` : '')
      );
    }
  } else {
    console.log('Usage: admin:create -- --email … --name "…" [--role admin|editor] | admin:password -- --email … | admin:list');
    process.exitCode = 1;
  }
}

try {
  await main();
} catch (err) {
  console.error(`✖ ${err.message}`);
  if (/permission denied/i.test(err.message)) {
    console.error('  This needs a database login that may write admin_users: the owner (hatsoff) or hatsoff_admin.');
  }
  process.exitCode = 1;
} finally {
  await closePools();
}
