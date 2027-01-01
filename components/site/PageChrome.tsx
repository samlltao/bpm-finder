import {
  SiteHeader as ClientHeader,
  SiteFooter as ClientFooter,
  type HeaderConfig,
  type FooterConfig,
} from './SiteChrome';

// Only navigation and branding belong in the client payload, not the site plan.
export function SiteHeader({ config, currentPath }: { config: HeaderConfig; currentPath?: string }) {
  const { language, brandLogo, brandName, nav } = config;
  return <ClientHeader config={{ language, brandLogo, brandName, nav }} currentPath={currentPath} />;
}

export function SiteFooter({ config }: { config: FooterConfig }) {
  const { language, brandName, footerGroups, footerNote } = config;
  return <ClientFooter config={{ language, brandName, footerGroups, footerNote }} />;
}
