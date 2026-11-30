import { Fragment } from 'react';
import SmartLink from './SmartLink.jsx';

/*
 * Formatting for text stored in the database (the admin portal's toolbar writes it):
 *   blank line                 → new paragraph
 *   single line break          → line break
 *   **bold**   *italic*        → bold, italic (***both***)
 *   [link text](/page)         → a link (site pages, https://, mailto:, tel: — see safeHref)
 *   lines starting with "- "   → bulleted list
 *   lines starting with "1. "  → numbered list
 * Nothing is ever inserted as HTML, so text from the database can't add scripts or markup.
 */
const INLINE = /\*\*\*([^*\n]+?)\*\*\*|\*\*([^*\n]+?)\*\*|\*([^*\s](?:[^*\n]*[^*\s])?)\*|\[([^\]\n]+)\]\(([^)\s]+)\)/g;
const BULLET = /^\s*[-*•]\s+/;
const NUMBER = /^\s*\d{1,3}[.)]\s+/;

function inline(text, linkClass, keyBase = '') {
  const out = [];
  let last = 0;
  let n = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const key = `${keyBase}${n++}`;
    if (m[1] !== undefined) {
      out.push(
        <strong key={key}>
          <em>{m[1]}</em>
        </strong>
      );
    } else if (m[2] !== undefined) out.push(<strong key={key}>{inline(m[2], linkClass, `${key}.`)}</strong>);
    else if (m[3] !== undefined) out.push(<em key={key}>{m[3]}</em>);
    else {
      out.push(
        <SmartLink key={key} href={m[5]} className={linkClass}>
          {m[4]}
        </SmartLink>
      );
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

function withBreaks(lines, linkClass) {
  return lines.map((line, i) => (
    <Fragment key={i}>
      {inline(line, linkClass, `${i}:`)}
      {i < lines.length - 1 && <br />}
    </Fragment>
  ));
}

const LINK = 'font-semibold text-navy-600 underline decoration-navy-300 underline-offset-2 hover:text-navy-900';
const LINK_ON_DARK = 'font-semibold underline underline-offset-2 hover:opacity-80';

/** Paragraphs, line breaks, lists, bold, italic and links. */
export default function RichText({ text, className = '' }) {
  if (!text) return null;
  const blocks = [];
  for (const para of text.replace(/\r\n?/g, '\n').split(/\n\s*\n/)) {
    // Consecutive list lines form a list; other lines form a paragraph.
    let run = null;
    for (const line of para.trim().split('\n')) {
      const type = BULLET.test(line) ? 'ul' : NUMBER.test(line) ? 'ol' : 'p';
      if (!run || run.type !== type) blocks.push((run = { type, lines: [] }));
      run.lines.push(type === 'ul' ? line.replace(BULLET, '') : type === 'ol' ? line.replace(NUMBER, '') : line);
    }
  }
  return blocks.map((b, i) => {
    if (b.type === 'p') {
      return (
        <p key={i} className={`mb-4 last:mb-0 ${className}`}>
          {withBreaks(b.lines, LINK)}
        </p>
      );
    }
    const List = b.type;
    return (
      <List key={i} className={`mb-4 space-y-1.5 pl-6 last:mb-0 ${b.type === 'ul' ? 'list-disc' : 'list-decimal'} marker:text-navy-400 ${className}`}>
        {b.lines.map((line, j) => (
          <li key={j}>{inline(line, LINK, `${i}.${j}:`)}</li>
        ))}
      </List>
    );
  });
}

/** One block of text: line breaks, bold, italic and links (no paragraphs or lists).
 *  `dark` styles links for text on a dark background. */
export function RichInline({ text, dark = false }) {
  return text ? withBreaks(text.replace(/\r\n?/g, '\n').split('\n'), dark ? LINK_ON_DARK : LINK) : null;
}

/** Plain text with line breaks (addresses and other data, no formatting). */
export function LineBreaks({ text }) {
  if (!text) return null;
  const lines = text.split('\n');
  return lines.map((line, i) => (
    <Fragment key={i}>
      {line}
      {i < lines.length - 1 && <br />}
    </Fragment>
  ));
}
