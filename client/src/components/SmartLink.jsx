import { Link } from 'react-router-dom';
import { isInternalRoute, resolveUrl, safeHref } from '../lib/api.js';

/** Renders a router <Link> for site pages and a plain <a> for files / external URLs. */
export default function SmartLink({ href: rawHref, newTab, children, ...rest }) {
  const href = safeHref(rawHref);
  if (!href) return <span {...rest}>{children}</span>;
  if (isInternalRoute(href) && !newTab) {
    return (
      <Link to={href} {...rest}>
        {children}
      </Link>
    );
  }
  const external = newTab || /^https?:/i.test(href);
  return (
    <a href={resolveUrl(href)} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})} {...rest}>
      {children}
    </a>
  );
}
