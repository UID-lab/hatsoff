import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Helicopter from './Helicopter.jsx';

// The conversation itself is downloaded the first time someone opens the chat (or points
// at the button), so it doesn't slow down the pages for everyone else.
const loadWindow = () => import('./ChatWindow.jsx');
const ChatWindow = lazy(loadWindow);

/** The helicopter button at the bottom right of every page, and the chat it opens. */
export default function ChatLauncher({ settings }) {
  const [open, setOpen] = useState(false);
  const [opened, setOpened] = useState(false); // keep the conversation mounted once started
  const [intro, setIntro] = useState(true);
  const buttonRef = useRef(null);
  const botName = settings.chat_bot_name || 'HATSOFF Assistant';
  const label = settings.chat_launcher_label ?? 'Ask us';

  // A short "take-off" when the page first shows the button.
  useEffect(() => {
    const t = setTimeout(() => setIntro(false), 1800);
    return () => clearTimeout(t);
  }, []);

  const show = () => {
    setOpened(true);
    setOpen(true);
  };
  const close = useCallback(() => {
    setOpen(false);
    buttonRef.current?.focus();
  }, []);

  return (
    <>
      {opened && (
        <Suspense fallback={null}>
          <ChatWindow open={open} onClose={close} settings={settings} botName={botName} />
        </Suspense>
      )}
      <div className={`fixed bottom-4 right-4 z-[75] flex items-center gap-3 sm:bottom-6 sm:right-6 ${open ? 'max-sm:hidden' : ''}`}>
        {label && !open && (
          <button
            type="button"
            onClick={show}
            onPointerEnter={loadWindow}
            tabIndex={-1}
            aria-hidden="true"
            className="chat-in hidden rounded-full bg-white px-4 py-2 font-display text-sm font-semibold text-navy-900 shadow-lift ring-1 ring-slate-200 transition hover:text-navy-600 sm:block"
          >
            {label}
          </button>
        )}
        <button
          ref={buttonRef}
          type="button"
          onClick={() => (open ? close() : show())}
          onPointerEnter={loadWindow}
          onFocus={loadWindow}
          aria-expanded={open}
          aria-controls={opened ? 'hatsoff-chat' : undefined}
          aria-label={open ? `Close the chat with the ${botName}` : `Chat with the ${botName}`}
          title={open ? 'Close the chat' : `Chat with the ${botName}`}
          className="heli-launcher grid h-16 w-16 place-items-center rounded-full bg-lime-500 shadow-lift ring-4 ring-white transition hover:-translate-y-0.5 hover:bg-lime-400"
        >
          <Helicopter className="h-12 w-12" spinning={intro} />
        </button>
      </div>
    </>
  );
}
