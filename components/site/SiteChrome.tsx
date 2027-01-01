'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { SiteConfig } from '@/lib/site-config';
import { uiStringsFor } from '@/lib/ui-strings';

export type HeaderConfig = Pick<SiteConfig, 'language' | 'brandLogo' | 'brandName' | 'nav'>;
export type FooterConfig = Pick<SiteConfig, 'language' | 'brandName' | 'footerGroups' | 'footerNote'>;
const normalized = (path: string) => path.replace(/\/+$/, '') || '/';

export function SiteHeader({ config, currentPath }: { config: HeaderConfig; currentPath?: string }) {
  const pathname = usePathname();
  const active = normalized(currentPath ?? pathname ?? '/');
  const t = uiStringsFor(config.language);

  return (
    <header className="site-header">
      <a className="skip-link" href="#main">{t.skipContent}</a>
      <div className="header-inner">
        <Link prefetch={false} className="brand" href="/">
          {config.brandLogo && <img className="brand-logo" src={config.brandLogo} alt="" width={32} height={32} />}
          {config.brandName}
        </Link>
        <nav className="header-nav" aria-label={t.mainNavigation}>
          {config.nav.filter(({ href, label }, index, links) =>
            !(normalized(href) === '/' && label.trim() === config.brandName.trim()) &&
            links.findIndex(item => normalized(item.href) === normalized(href) && item.label.trim() === label.trim()) === index
          ).map(({ href, label }) => (
            <Link prefetch={false} key={href} href={href} aria-current={active === normalized(href) ? 'page' : undefined}>{label}</Link>
          ))}
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter({ config }: { config: FooterConfig }) {
  const t = uiStringsFor(config.language);
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <strong className="footer-brand">{config.brandName}</strong>
        <nav className="footer-nav" aria-label={t.footerNavigation}>
          {config.footerGroups?.map(group => (
            <div className="footer-group" key={group.title}>
              <strong>{group.title}</strong>
              <ul>{group.links.map(({ href, label }) => <li key={href}><Link prefetch={false} href={href}>{label}</Link></li>)}</ul>
            </div>
          ))}
        </nav>
        {config.footerNote && <small className="footer-note">{config.footerNote}</small>}
      </div>
    </footer>
  );
}
