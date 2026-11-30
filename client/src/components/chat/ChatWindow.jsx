import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import Helicopter from './Helicopter.jsx';
import Icon from '../Icon.jsx';
import SmartLink from '../SmartLink.jsx';
import { safeHref } from '../../lib/api.js';
import { ask, forgetVisitor, getSuggestions, loadLog, loadVisitor, saveDetails, saveLog, saveVisitor } from './chatApi.js';

// The conversation: first the visitor's email address, then their phone number, then
// "How can I help you?" with suggestion buttons. Answers come from the website itself.

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const phoneOk = (p) => /^\+?[\d\s().-]+$/.test(p) && p.replace(/\D/g, '').length >= 7 && p.replace(/\D/g, '').length <= 15;
const smallScreen = () => typeof window !== 'undefined' && window.matchMedia('(max-width: 639px)').matches;

let nextId = 1;
const bot = (fields) => ({ id: nextId++, from: 'bot', ...fields });
const mine = (text) => ({ id: nextId++, from: 'me', text });

const CONTACT_ICON = { phone: 'phone', email: 'mail', address: 'pin', fax: 'fax', website: 'globe' };

function ContactLine({ item }) {
  const value = String(item.value || '');
  const href =
    item.kind === 'phone'
      ? `tel:${value.replace(/[^\d+]/g, '')}`
      : item.kind === 'email'
        ? `mailto:${value.trim()}`
        : item.kind === 'website'
          ? safeHref(/^https?:\/\//i.test(value) ? value : `https://${value}`)
          : null;
  return (
    <li className="flex gap-2.5">
      <Icon name={CONTACT_ICON[item.kind] || 'chevronRight'} className="mt-0.5 h-4 w-4 shrink-0 text-navy-500" />
      <span className="min-w-0">
        {item.label && <span className="block text-xs font-semibold uppercase tracking-wide text-slate-500">{item.label}</span>}
        {href ? (
          <a href={href} className="break-words font-medium text-navy-700 underline-offset-2 hover:underline" {...(item.kind === 'website' ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
            {value}
          </a>
        ) : (
          <span className="whitespace-pre-line">{value}</span>
        )}
      </span>
    </li>
  );
}

/** One answer from the assistant: text, points, matching pages, contact details, links. */
function Answer({ reply, onNavigate }) {
  return (
    <>
      {reply.text && <p>{reply.text}</p>}
      {reply.points?.length > 0 && (
        <ul className="mt-2 space-y-1.5">
          {reply.points.map((p, i) => (
            <li key={i} className="flex gap-2">
              <Icon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-lime-600" strokeWidth={2.4} />
              <span>{p}</span>
            </li>
          ))}
        </ul>
      )}
      {reply.more > 0 && <p className="mt-1.5 text-xs text-slate-500">…and {reply.more} more on the page.</p>}
      {reply.items?.length > 0 && (
        <ul className="mt-2.5 space-y-2">
          {reply.items.map((item) => (
            <li key={item.url}>
              <SmartLink
                href={item.url}
                onClick={onNavigate}
                className="group flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 transition hover:border-navy-300 hover:bg-white"
              >
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-navy-900">{item.title}</span>
                  {item.text && <span className="mt-0.5 block text-xs leading-snug text-slate-600">{item.text}</span>}
                </span>
                <Icon name="arrowRight" className="mt-0.5 h-4 w-4 shrink-0 text-navy-500 transition group-hover:translate-x-0.5" />
              </SmartLink>
            </li>
          ))}
        </ul>
      )}
      {reply.contact?.length > 0 && (
        <ul className="mt-2.5 space-y-2">
          {reply.contact.map((c, i) => (
            <ContactLine key={i} item={c} />
          ))}
        </ul>
      )}
      {reply.links?.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {reply.links.map((l, i) => (
            <SmartLink
              key={l.url}
              href={l.url}
              onClick={onNavigate}
              className={
                i === 0
                  ? 'inline-flex items-center gap-1.5 rounded-full bg-navy-700 px-3.5 py-1.5 text-[13px] font-semibold text-white transition hover:bg-navy-600'
                  : 'inline-flex items-center gap-1.5 rounded-full border border-navy-200 px-3.5 py-1.5 text-[13px] font-semibold text-navy-700 transition hover:bg-navy-50'
              }
            >
              {l.label}
              <Icon name="arrowRight" className="h-3.5 w-3.5" strokeWidth={2.2} />
            </SmartLink>
          ))}
        </div>
      )}
    </>
  );
}

/** The small print under the email question: what the details are for, and the privacy policy. */
function PrivacyNote({ note, link, onNavigate }) {
  if (!note && !link) return null;
  return (
    <p className="mt-1.5 text-xs leading-snug text-slate-500">
      {note}
      {note && link && ' '}
      {link && (
        <SmartLink
          href={link.url}
          onClick={onNavigate}
          className="font-semibold text-navy-600 underline decoration-navy-300 underline-offset-2 hover:text-navy-900"
        >
          {link.label}
        </SmartLink>
      )}
    </p>
  );
}

export default function ChatWindow({ open, onClose, settings, botName }) {
  const text = {
    greeting: settings.chat_greeting || "Hello! I'm the HATSOFF assistant.",
    askEmail: settings.chat_ask_email || "To get started, what's your email address?",
    askPhone: settings.chat_ask_phone || 'Thank you! And your phone number?',
    askHelp: settings.chat_ask_help || 'How can I help you today?',
    privacy: settings.chat_privacy_note || '',
  };
  const privacyLink = settings.chat_privacy_url
    ? { url: settings.chat_privacy_url, label: settings.chat_privacy_label || 'Read our privacy policy' }
    : null;

  const [visitor, setVisitor] = useState(loadVisitor);
  const [log, setLog] = useState(() => {
    const saved = loadLog();
    const usable = saved && Array.isArray(saved.messages) && saved.messages.length && (saved.step !== 'chat' || loadVisitor());
    if (usable) nextId = Math.max(nextId, ...saved.messages.map((m) => m.id + 1));
    return usable ? saved : null;
  });
  const messages = log?.messages || [];
  const step = log?.step || 'email';
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState('');
  const [trap, setTrap] = useState(''); // hidden field: only spam robots fill it in
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const titleId = useId();
  const inputId = useId();

  const update = useCallback((changes) => setLog((prev) => ({ messages: [], step: 'email', email: '', ...prev, ...changes })), []);
  const add = useCallback((...items) => setLog((prev) => ({ step: 'email', email: '', ...prev, messages: [...(prev?.messages || []), ...items] })), []);

  // The first messages: a greeting, then the email question (or "welcome back").
  const start = useCallback(
    (known) => {
      if (known) {
        const help = bot({ text: `Welcome back! ${text.askHelp}`, suggestions: [] });
        setLog({ step: 'chat', email: known.email, messages: [bot({ text: text.greeting }), help] });
        getSuggestions()
          .then(({ suggestions }) => setLog((prev) => prev && { ...prev, messages: prev.messages.map((m) => (m.id === help.id ? { ...m, suggestions } : m)) }))
          .catch(() => {});
      } else {
        setLog({ step: 'email', email: '', messages: [bot({ text: text.greeting }), bot({ text: text.askEmail, privacy: true })] });
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [settings]
  );

  useEffect(() => {
    if (!log) start(visitor);
  }, [log, start, visitor]);
  useEffect(() => {
    if (log) saveLog({ ...log, messages: log.messages.slice(-60) });
  }, [log]);
  useLayoutEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages.length, busy, open]);
  useEffect(() => {
    if (open) inputRef.current?.focus({ preventScroll: true });
  }, [open]);

  const send = async (question, slug) => {
    if (!visitor) return;
    add(mine(question));
    setInput('');
    setBusy(true);
    try {
      add(bot({ reply: await ask(visitor.token, question, slug) }));
    } catch (err) {
      if (err.status === 401) {
        forgetVisitor();
        setVisitor(null);
        update({ step: 'email', email: '' });
        add(bot({ text: `Sorry, I need your details again. ${text.askEmail}`, privacy: true }));
      } else {
        add(bot({ text: err.message, error: true }));
      }
    } finally {
      setBusy(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    const value = input.trim();
    if (!value || busy) return;
    setInput('');
    if (step === 'email') {
      if (!EMAIL.test(value)) {
        add(mine(value), bot({ text: "That doesn't look like an email address. Could you check it?", error: true }));
        return;
      }
      update({ step: 'phone', email: value.toLowerCase() });
      add(mine(value), bot({ text: text.askPhone }));
      return;
    }
    if (step === 'phone') {
      if (!phoneOk(value)) {
        add(mine(value), bot({ text: 'Please enter a phone number with 7 to 15 digits, for example +91 80 1234 5678.', error: true }));
        return;
      }
      add(mine(value));
      setBusy(true);
      try {
        const res = await saveDetails({ email: log.email, phone: value, page: window.location.pathname, website: trap });
        saveVisitor(res.token, log.email, res.expiresInDays);
        setVisitor({ token: res.token, email: log.email });
        update({ step: 'chat' });
        add(bot({ text: `Thank you! ${text.askHelp}`, suggestions: res.suggestions }));
      } catch (err) {
        add(bot({ text: err.message, error: true }));
        if (err.status === 400 && /email/i.test(err.message)) {
          update({ step: 'email', email: '' });
          add(bot({ text: text.askEmail }));
        }
      } finally {
        setBusy(false);
      }
      return;
    }
    send(value);
  };

  const restart = () => {
    forgetVisitor();
    setVisitor(null);
    setBusy(false);
    start(null);
    inputRef.current?.focus();
  };

  // A link in an answer opens the page; on a phone the chat steps aside to show it.
  const onNavigate = () => {
    if (smallScreen()) onClose();
  };

  const lastBot = [...messages].reverse().find((m) => m.from === 'bot');
  const field =
    step === 'email'
      ? { label: 'Your email address', type: 'email', inputMode: 'email', autoComplete: 'email', placeholder: 'you@example.com', maxLength: 200 }
      : step === 'phone'
        ? { label: 'Your phone number', type: 'tel', inputMode: 'tel', autoComplete: 'tel', placeholder: 'Your phone number', maxLength: 30 }
        : { label: 'Your question', type: 'text', inputMode: 'text', autoComplete: 'off', placeholder: 'Type your question…', maxLength: 500 };

  return (
    <section
      id="hatsoff-chat"
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
      className={`chat-in fixed inset-0 z-[80] flex flex-col overflow-hidden bg-slate-50 sm:inset-auto sm:bottom-28 sm:right-6 sm:h-[min(640px,calc(100vh-9rem))] sm:w-[390px] sm:rounded-2xl sm:shadow-lift sm:ring-1 sm:ring-slate-200 ${
        open ? '' : 'hidden'
      }`}
    >
      <header className="flex items-center gap-3 bg-navy-900 px-4 py-3 text-white">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-lime-500 ring-2 ring-white/20">
          <Helicopter className="h-9 w-9" spinning={busy} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="truncate font-display text-base font-semibold text-white">
            {botName}
          </h2>
          <p className="text-xs text-navy-200" aria-live="polite">
            {busy ? 'Looking that up…' : 'Answers from our website'}
          </p>
        </div>
        {step !== 'email' || messages.length > 2 ? (
          <button
            type="button"
            onClick={restart}
            className="grid h-9 w-9 place-items-center rounded-full text-navy-100 transition hover:bg-white/10 hover:text-white"
            aria-label="Start over with new details"
            title="Start over with new details"
          >
            <Icon name="refresh" className="h-[18px] w-[18px]" />
          </button>
        ) : null}
        <button
          type="button"
          onClick={onClose}
          className="grid h-9 w-9 place-items-center rounded-full text-navy-100 transition hover:bg-white/10 hover:text-white"
          aria-label="Close the chat"
          title="Close the chat"
        >
          <Icon name="close" className="h-5 w-5" />
        </button>
      </header>

      <div ref={listRef} role="log" aria-live="polite" aria-label="Conversation" className="flex-1 space-y-3 overflow-y-auto overscroll-contain px-3 py-4 sm:px-4">
        {messages.map((m) =>
          m.from === 'me' ? (
            <div key={m.id} className="flex justify-end">
              <p className="max-w-[85%] break-words rounded-2xl rounded-tr-md bg-navy-700 px-3.5 py-2 text-[14px] text-white">{m.text}</p>
            </div>
          ) : (
            <div key={m.id}>
              <div className="flex items-start gap-2">
                <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-lime-500" aria-hidden="true">
                  <Helicopter className="h-5 w-5" />
                </span>
                <div
                  className={`max-w-[85%] break-words rounded-2xl rounded-tl-md px-3.5 py-2.5 text-[14px] leading-relaxed shadow-sm ring-1 ${
                    m.error ? 'bg-amber-50 text-amber-900 ring-amber-200' : 'bg-white text-slate-700 ring-slate-200/80'
                  }`}
                >
                  <span className="sr-only">{botName}: </span>
                  {m.reply ? <Answer reply={m.reply} onNavigate={onNavigate} /> : <p>{m.text}</p>}
                  {/* m.note: a conversation saved by the previous version of the chat */}
                  {(m.privacy || m.note) && <PrivacyNote note={text.privacy} link={privacyLink} onNavigate={onNavigate} />}
                </div>
              </div>
              {m === lastBot && !busy && step === 'chat' && (m.suggestions || m.reply?.suggestions)?.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2 pl-9">
                  {(m.suggestions || m.reply.suggestions).map((s) => (
                    <button
                      key={`${s.label}|${s.slug || ''}`}
                      type="button"
                      onClick={() => send(s.question || s.label, s.slug)}
                      className="rounded-full border border-navy-200 bg-white px-3 py-1.5 text-[13px] font-medium text-navy-700 transition hover:border-navy-400 hover:bg-navy-50"
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )
        )}
        {busy && (
          <div className="flex items-start gap-2" aria-hidden="true">
            <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-lime-500">
              <Helicopter className="h-5 w-5" spinning />
            </span>
            <div className="flex gap-1 rounded-2xl rounded-tl-md bg-white px-4 py-3.5 shadow-sm ring-1 ring-slate-200/80">
              {[0, 0.15, 0.3].map((d) => (
                <span key={d} className="chat-dot h-1.5 w-1.5 rounded-full bg-navy-400" style={{ animationDelay: `${d}s` }} />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* noValidate: the chat explains a wrong email or phone number itself, in its own words. */}
      <form onSubmit={submit} noValidate className="relative border-t border-slate-200 bg-white p-3">
        <label htmlFor={inputId} className="sr-only">
          {field.label}
        </label>
        <div className="flex items-center gap-2">
          <input
            ref={inputRef}
            id={inputId}
            type={field.type}
            inputMode={field.inputMode}
            autoComplete={field.autoComplete}
            placeholder={field.placeholder}
            maxLength={field.maxLength}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            className="min-w-0 flex-1 rounded-full border border-slate-300 bg-white px-4 py-2.5 text-base text-navy-950 placeholder:text-slate-400 focus:border-navy-500 focus:outline-none focus:ring-2 focus:ring-navy-200 sm:text-[15px]"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            aria-label="Send"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-navy-700 text-white transition hover:bg-navy-600 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Icon name="arrowRight" className="h-5 w-5" strokeWidth={2.2} />
          </button>
        </div>
        <input
          type="text"
          name="website"
          tabIndex={-1}
          autoComplete="off"
          aria-hidden="true"
          value={trap}
          onChange={(e) => setTrap(e.target.value)}
          className="absolute -left-[9999px] top-0 h-px w-px opacity-0"
        />
      </form>
    </section>
  );
}
