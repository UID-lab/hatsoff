import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import SmartLink from '../SmartLink.jsx';
import Icon from '../Icon.jsx';
import { resolveUrl } from '../../lib/api.js';

function Entry({ item }) {
  const [open, setOpen] = useState(false);
  const label = <span className="normal-case">{item.label}</span>;
  if (!item.children?.length) {
    return (
      <li>
        <SmartLink href={item.url} newTab={item.openInNewTab} className="flex items-center justify-between py-3.5 font-display text-lg font-semibold text-navy-950">
          {label}
        </SmartLink>
      </li>
    );
  }
  return (
    <li>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between py-3.5 font-display text-lg font-semibold text-navy-950"
      >
        {label}
        <Icon name="chevronDown" className={`h-5 w-5 text-navy-600 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <ul className="mb-3 space-y-1 border-l-2 border-lime-500 pl-4">
          {item.url && (
            <li>
              <SmartLink href={item.url} newTab={item.openInNewTab} className="block py-1.5 text-[15px] text-slate-600">
                {label}
              </SmartLink>
            </li>
          )}
          {item.children.map((c) => (
            <li key={c.id}>
              <SmartLink href={c.url} newTab={c.openInNewTab} className="block py-1.5 text-[15px] text-slate-600">
                {c.label}
              </SmartLink>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

/** Full-height slide-over menu for screens below the xl breakpoint. */
export default function MobileMenu({ main = [], utility = [], settings = {} }) {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const openButtonRef = useRef(null);
  const closeButtonRef = useRef(null);
  const wasOpen = useRef(false);
  useEffect(() => {
    setOpen(false);
  }, [pathname]);
  // Move keyboard focus into the panel when it opens, and back to the menu button when it closes.
  useEffect(() => {
    if (open) closeButtonRef.current?.focus();
    else if (wasOpen.current) openButtonRef.current?.focus();
    wasOpen.current = open;
  }, [open]);
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = '';
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="xl:hidden">
      <button
        ref={openButtonRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-expanded={open}
        aria-controls="mobile-menu"
        className="grid h-11 w-11 place-items-center rounded-full border border-slate-200 text-navy-950 hover:bg-navy-50"
      >
        <Icon name="menu" className="h-5 w-5" strokeWidth={2} />
        <span className="sr-only">Open menu</span>
      </button>

      {createPortal(
      <div className={`fixed inset-0 z-[60] overflow-hidden ${open ? 'visible' : 'invisible pointer-events-none delay-300'}`} aria-hidden={!open}>
        <div
          className={`absolute inset-0 bg-navy-950/50 backdrop-blur-sm transition-opacity ${open ? 'opacity-100' : 'opacity-0'}`}
          onClick={() => setOpen(false)}
        />
        <div
          id="mobile-menu"
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
          className={`absolute inset-y-0 right-0 flex w-full max-w-sm flex-col bg-white shadow-2xl transition-transform duration-300 ${
            open ? 'translate-x-0' : 'translate-x-full'
          }`}
        >
          <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
            {settings.logo_url && <img src={resolveUrl(settings.logo_url)} alt={settings.logo_alt || ''} className="h-12 w-auto" />}
            <button ref={closeButtonRef} type="button" onClick={() => setOpen(false)} className="grid h-10 w-10 place-items-center rounded-full hover:bg-slate-100">
              <Icon name="close" className="h-5 w-5" strokeWidth={2} />
              <span className="sr-only">Close menu</span>
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-6 py-4">
            <ul className="divide-y divide-slate-100">
              {main.map((item) => (
                <Entry key={item.id} item={item} />
              ))}
            </ul>
            <ul className="mt-6 grid grid-cols-2 gap-x-4 gap-y-1 border-t border-slate-100 pt-6 text-sm">
              {utility.flatMap((item) =>
                item.children?.length ? item.children : [item]
              ).map((item) => (
                <li key={item.id}>
                  <SmartLink href={item.url} newTab={item.openInNewTab} className="block py-1.5 text-slate-600 hover:text-navy-600">
                    {item.label}
                  </SmartLink>
                </li>
              ))}
            </ul>
          </div>
          {settings.header_cta_label && (
            <div className="border-t border-slate-100 p-6">
              <SmartLink href={settings.header_cta_url} className="btn-primary w-full">
                {settings.header_cta_label}
              </SmartLink>
            </div>
          )}
        </div>
      </div>,
        document.body
      )}
    </div>
  );
}
