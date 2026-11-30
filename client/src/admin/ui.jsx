// Small shared building blocks for the admin portal: toasts, confirm dialogs, modal, buttons.
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from '../components/Icon.jsx';

// ------------------------------------------------------------------ buttons & bits
const BTN = {
  primary: 'bg-navy-950 text-white hover:bg-navy-800',
  accent: 'bg-lime-500 text-navy-950 hover:bg-lime-400',
  secondary: 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50',
  danger: 'border border-red-200 bg-white text-red-700 hover:bg-red-50',
  ghost: 'text-slate-600 hover:bg-slate-100',
};
export function Button({ variant = 'primary', size = 'md', className = '', busy = false, children, ...rest }) {
  const sizes = { sm: 'px-3 py-1.5 text-sm', md: 'px-4 py-2 text-sm' };
  return (
    <button
      type="button"
      {...rest}
      disabled={busy || rest.disabled}
      className={`inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${BTN[variant]} ${sizes[size]} ${className}`}
    >
      {busy && <Spinner className="h-4 w-4" />}
      {children}
    </button>
  );
}

export function Spinner({ className = 'h-5 w-5' }) {
  return <span className={`inline-block animate-spin rounded-full border-2 border-current border-t-transparent ${className}`} aria-hidden="true" />;
}

export function Loading({ label = 'Loading…' }) {
  return (
    <div role="status" className="flex items-center gap-3 py-16 text-slate-500">
      <Spinner /> {label}
    </div>
  );
}

const BADGE = {
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  amber: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  red: 'bg-red-50 text-red-700 ring-red-600/20',
  blue: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  slate: 'bg-slate-100 text-slate-600 ring-slate-500/20',
  navy: 'bg-navy-50 text-navy-700 ring-navy-600/20',
};
export function Badge({ tone = 'slate', children }) {
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${BADGE[tone]}`}>{children}</span>;
}

export function ErrorBox({ error, onRetry }) {
  if (!error) return null;
  return (
    <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
      <p className="font-semibold">{error.message || String(error)}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="mt-2 font-semibold underline">
          Try again
        </button>
      )}
    </div>
  );
}

/** A labelled text input. The hint is linked with aria-describedby, not part of the label. */
export function TextInput({ label, help, error, id, className = '', inputClassName = '', ...props }) {
  const autoId = useId();
  const inputId = id || autoId;
  return (
    <div className={className}>
      <label htmlFor={inputId} className="mb-1.5 block text-sm font-semibold text-slate-800">
        {label}
      </label>
      <input
        id={inputId}
        aria-describedby={help ? `${inputId}-help` : undefined}
        aria-invalid={error ? true : undefined}
        className={`w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-[15px] shadow-sm disabled:bg-slate-50 disabled:text-slate-500 ${inputClassName}`}
        {...props}
      />
      {help && (
        <p id={`${inputId}-help`} className="mt-1 text-xs leading-relaxed text-slate-500">
          {help}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-1 text-sm font-medium text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ modal
// Open dialogs, newest last. Escape closes only the top one (e.g. a "Delete?" question,
// not the editor underneath it with unsaved changes).
const openModals = [];

/**
 * A dialog. side: a full-height panel on the right. aside: extra content (the preview) that
 * fills the rest of the screen beside a side panel on wide screens, and covers it on small ones.
 */
export function Modal({ open, onClose, title, children, footer, wide = false, side = false, aside = null }) {
  const panelRef = useRef(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  useEffect(() => {
    if (!open) return undefined;
    const token = {};
    openModals.push(token);
    const onKey = (e) => {
      if (e.key === 'Escape' && openModals[openModals.length - 1] === token) onCloseRef.current?.();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const returnFocusTo = document.activeElement;
    panelRef.current?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      openModals.splice(openModals.indexOf(token), 1);
      document.body.style.overflow = prev;
      if (returnFocusTo?.isConnected) returnFocusTo.focus();
    };
  }, [open]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[80] flex justify-end">
      <div className="absolute inset-0 bg-navy-950/40 backdrop-blur-[2px]" onClick={onClose} />
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={
          side
            ? 'relative flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl outline-none'
            : `relative m-auto flex max-h-[90vh] w-[calc(100%-2rem)] ${wide ? 'max-w-5xl' : 'max-w-lg'} flex-col rounded-2xl bg-white shadow-2xl outline-none`
        }
      >
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <h2 className="font-display text-xl font-bold text-navy-950">{title}</h2>
          <button type="button" onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full text-slate-500 hover:bg-slate-100">
            <Icon name="close" className="h-5 w-5" strokeWidth={2} />
            <span className="sr-only">Close</span>
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3">{footer}</div>}
      </div>
      {side && aside && <div className="absolute inset-0 z-10 lg:right-[42rem] lg:z-auto">{aside}</div>}
    </div>,
    document.body
  );
}

// ------------------------------------------------------------------ toasts
const ToastContext = createContext(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const dismiss = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const show = useCallback(
    ({ message, tone = 'success', action, duration = 7000 }) => {
      const id = Math.random().toString(36).slice(2);
      setToasts((t) => [...t.slice(-3), { id, message, tone, action }]);
      setTimeout(() => dismiss(id), duration);
    },
    [dismiss]
  );
  return (
    <ToastContext.Provider value={show}>
      {children}
      {/* Top centre, so a message never covers the Save button at the bottom of an editor. */}
      <div aria-live="polite" className="pointer-events-none fixed left-1/2 top-4 z-[90] flex w-[min(28rem,calc(100%-2rem))] -translate-x-1/2 flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-3 rounded-xl px-4 py-3 text-sm shadow-lg ring-1 ${
              t.tone === 'error' ? 'bg-red-50 text-red-900 ring-red-200' : 'bg-navy-950 text-white ring-navy-900'
            }`}
          >
            <span className="flex-1">{t.message}</span>
            {t.action && (
              <button
                type="button"
                onClick={() => {
                  dismiss(t.id);
                  t.action.onClick();
                }}
                className={`font-semibold underline ${t.tone === 'error' ? '' : 'text-lime-400'}`}
              >
                {t.action.label}
              </button>
            )}
            <button type="button" onClick={() => dismiss(t.id)} className="opacity-60 hover:opacity-100">
              <Icon name="close" className="h-4 w-4" strokeWidth={2} />
              <span className="sr-only">Dismiss</span>
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

// ------------------------------------------------------------------ confirm dialog
const ConfirmContext = createContext(async () => false);
export const useConfirm = () => useContext(ConfirmContext);

export function ConfirmProvider({ children }) {
  const [state, setState] = useState(null);
  const confirm = useCallback(
    (opts) => new Promise((resolve) => setState({ ...opts, resolve })),
    []
  );
  const close = (answer) => {
    state?.resolve(answer);
    setState(null);
  };
  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Modal
        open={Boolean(state)}
        onClose={() => close(false)}
        title={state?.title || 'Are you sure?'}
        footer={
          <>
            <Button variant="secondary" onClick={() => close(false)}>
              Cancel
            </Button>
            <Button variant={state?.danger ? 'danger' : 'primary'} onClick={() => close(true)}>
              {state?.confirmLabel || 'Confirm'}
            </Button>
          </>
        }
      >
        <p className="text-[15px] leading-relaxed text-slate-700">{state?.message}</p>
      </Modal>
    </ConfirmContext.Provider>
  );
}
