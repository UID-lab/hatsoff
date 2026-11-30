import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { resolveUrl } from '../../lib/api.js';
import SmartLink from '../SmartLink.jsx';
import Icon from '../Icon.jsx';
import NavMenu from './NavMenu.jsx';
import MobileMenu from './MobileMenu.jsx';

/** Thin dark utility bar (contact + secondary links) above a sticky white main bar. */
export default function Header({ settings = {}, navigation = {}, contact = [] }) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const phone = contact.find((c) => c.kind === 'phone');
  const email = contact.find((c) => c.kind === 'email');
  const utility = navigation.top || [];
  const main = navigation.main || [];

  return (
    <>
      {/* z-[55]: the dropdowns of this bar (Testimonials, Policies) open over the sticky white bar
          below it (z-50); the phone menu (z-[60]) still covers both. */}
      <div className="relative z-[55] hidden bg-navy-950 text-navy-100/80 lg:block">
        <div className="container-site flex h-10 items-center justify-between gap-6 text-[13px]">
          <div className="flex items-center gap-6">
            {phone && (
              <a href={`tel:${phone.value.replace(/[^\d+]/g, '')}`} className="inline-flex items-center gap-2 hover:text-white">
                <Icon name="phone" className="h-4 w-4 text-lime-500" />
                {phone.value}
              </a>
            )}
            {email && (
              <a href={`mailto:${email.value}`} className="inline-flex items-center gap-2 hover:text-white">
                <Icon name="mail" className="h-4 w-4 text-lime-500" />
                {email.value}
              </a>
            )}
          </div>
          <NavMenu items={utility} label="Quick links" variant="utility" className="gap-5" />
        </div>
      </div>

      <header
        className={`sticky top-0 z-50 border-b bg-white/95 backdrop-blur transition-shadow ${
          scrolled ? 'border-slate-200 shadow-[0_8px_30px_-12px_rgba(6,21,33,0.25)]' : 'border-transparent'
        }`}
      >
        <div className={`container-site flex items-center justify-between gap-6 transition-all ${scrolled ? 'h-[72px]' : 'h-[88px]'}`}>
          <Link to="/" className="shrink-0" aria-label="Home">
            {settings.logo_url && (
              <img
                src={resolveUrl(settings.logo_url)}
                alt={settings.logo_alt || ''}
                width="221"
                height="108"
                className={`w-auto transition-all ${scrolled ? 'h-12' : 'h-14 sm:h-16'}`}
              />
            )}
          </Link>

          <div className="hidden items-center gap-8 xl:flex">
            <NavMenu items={main} label="Main menu" className="gap-6 2xl:gap-7" />
            {settings.header_cta_label && (
              <SmartLink href={settings.header_cta_url} className="btn-primary hidden whitespace-nowrap !py-2.5 !text-sm 2xl:inline-flex">
                {settings.header_cta_label}
                <Icon name="arrowRight" className="h-4 w-4" strokeWidth={2.2} />
              </SmartLink>
            )}
          </div>

          <MobileMenu main={main} utility={utility} settings={settings} />
        </div>
      </header>
    </>
  );
}
