import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import SmartLink from '../SmartLink.jsx';
import Icon from '../Icon.jsx';

function isActive(item, pathname) {
  return item.url === pathname || item.children?.some((c) => c.url === pathname);
}

/** A desktop menu entry; parents open a dropdown panel on hover, focus or click. */
function NavEntry({ item, variant }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const closeTimer = useRef(null);
  const openedByHover = useRef(false); // so a click right after hovering doesn't close it again
  const { pathname } = useLocation();
  const active = isActive(item, pathname);
  const hasChildren = item.children?.length > 0;

  useEffect(() => {
    setOpen(false);
  }, [pathname]);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    const onDown = (e) => !ref.current?.contains(e.target) && setOpen(false);
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDown);
    };
  }, [open]);

  const styles =
    variant === 'utility'
      ? `text-[12px] font-medium tracking-wider ${active ? 'text-lime-400' : 'text-navy-100/80 hover:text-white'}`
      : `relative py-2 text-[13px] font-semibold tracking-[0.06em] ${
          active ? 'text-navy-600' : 'text-navy-950 hover:text-navy-600'
        } after:absolute after:inset-x-0 after:-bottom-0.5 after:h-0.5 after:origin-left after:bg-lime-500 after:transition-transform ${
          active ? 'after:scale-x-100' : 'after:scale-x-0 hover:after:scale-x-100'
        }`;
  const cls = `inline-flex items-center gap-1 whitespace-nowrap uppercase ${styles}`;

  if (!hasChildren) {
    return (
      <li>
        <SmartLink href={item.url} newTab={item.openInNewTab} className={cls} aria-current={item.url === pathname ? 'page' : undefined}>
          {item.label}
        </SmartLink>
      </li>
    );
  }

  return (
    <li
      ref={ref}
      className="relative"
      onMouseEnter={() => {
        clearTimeout(closeTimer.current);
        if (!open) openedByHover.current = true;
        setOpen(true);
      }}
      onMouseLeave={() => {
        openedByHover.current = false;
        closeTimer.current = setTimeout(() => setOpen(false), 120);
      }}
    >
      <button type="button" className={cls} aria-haspopup="true" aria-expanded={open} onClick={() => {
          if (openedByHover.current) openedByHover.current = false;
          else setOpen((o) => !o);
        }}>
        {item.label}
        <Icon name="chevronDown" className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} strokeWidth={2.2} />
      </button>
      <div
        className={`absolute left-1/2 top-full z-50 w-64 -translate-x-1/2 pt-3 transition duration-150 ${
          open ? 'visible translate-y-0 opacity-100' : 'invisible -translate-y-1 opacity-0'
        }`}
      >
        <ul className="overflow-hidden rounded-xl border border-slate-200 bg-white p-2 shadow-lift">
          {item.url && (
            <li>
              <SmartLink href={item.url} newTab={item.openInNewTab} className="block rounded-lg px-3 py-2.5 text-sm font-medium text-navy-950 hover:bg-navy-50">
                {item.label}
              </SmartLink>
            </li>
          )}
          {item.children.map((child) => (
            <li key={child.id}>
              <SmartLink
                href={child.url}
                newTab={child.openInNewTab}
                className={`flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-navy-50 ${
                  child.url === pathname ? 'bg-navy-50 text-navy-600' : 'text-slate-700 hover:text-navy-950'
                }`}
              >
                <span className="normal-case">{child.label}</span>
                {child.openInNewTab && <Icon name="external" className="h-3.5 w-3.5 shrink-0 text-slate-400" />}
              </SmartLink>
            </li>
          ))}
        </ul>
      </div>
    </li>
  );
}

export default function NavMenu({ items = [], label, variant = 'main', className = '' }) {
  return (
    <nav aria-label={label}>
      <ul className={`flex items-center ${className}`}>
        {items.map((item) => (
          <NavEntry key={item.id} item={item} variant={variant} />
        ))}
      </ul>
    </nav>
  );
}
