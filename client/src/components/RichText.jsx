import { Fragment } from 'react';

/**
 * Minimal formatter for text stored in the database:
 *   blank line   -> new paragraph
 *   single line break -> <br>
 *   **text**     -> bold
 */
function inline(text) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> : part
  );
}

function lines(text) {
  const parts = text.split('\n');
  return parts.map((line, i) => (
    <Fragment key={i}>
      {inline(line)}
      {i < parts.length - 1 && <br />}
    </Fragment>
  ));
}

export default function RichText({ text, className = '' }) {
  if (!text) return null;
  return text
    .split(/\n\s*\n/)
    .map((para, i) => (
      <p key={i} className={`mb-4 last:mb-0 ${className}`}>
        {lines(para.trim())}
      </p>
    ));
}

export function LineBreaks({ text }) {
  return text ? lines(text) : null;
}
