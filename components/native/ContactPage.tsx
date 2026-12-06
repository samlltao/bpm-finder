import { renderCopy } from '@/lib/copy-render';
import { uiStringsFor } from '@/lib/ui-strings';
import type { NativeRouteProps } from './registry';
import { SiteHeader, SiteFooter } from '../site/SiteChrome';
import { ContactForm } from './ContactForm';

export default function ContactPage({ content, config, route }: NativeRouteProps) {
  const t = uiStringsFor('en');
  return <>
    <SiteHeader config={config} currentPath={route.path} />
    <main id="main" className="contact-page">
      <header className="page-intro"><h1>{content.h1}</h1><p>{renderCopy(content.heroText)}</p></header>
      <div className="contact-layout">
        <ContactForm t={t} />
        <aside className="contact-guidance">
          {content.sections?.map(section => <section key={section.id} id={section.id}>
            <h2>{section.title}</h2><p>{renderCopy(section.body)}</p>
          </section>)}
        </aside>
      </div>
    </main>
    <SiteFooter config={config} />
  </>;
}
