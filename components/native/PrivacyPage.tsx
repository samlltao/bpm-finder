import { Container } from '../Layout';
import { SiteHeader, SiteFooter } from '../site/SiteChrome';
import { renderCopy } from '@/lib/copy-render';
import type { NativeRouteProps } from './registry';

export default function PrivacyPage({ content, config, route }: NativeRouteProps) {
  return <>
    <SiteHeader config={config} currentPath={route.path} />
    <main id="main"><Container>
      <header className="page-intro"><h1>{content.h1}</h1><p>{renderCopy(content.heroText)}</p></header>
      <article className="page-content">
        {content.sections.map(section => <section id={section.id} className="copy-section" key={section.id}>
          <h2>{section.title}</h2>
          <p>{renderCopy(section.body)}</p>
          {section.items?.map(item => <div key={item.title}><h3>{item.title}</h3><p>{renderCopy(item.body)}</p></div>)}
        </section>)}
      </article>
    </Container></main>
    <SiteFooter config={config} />
  </>;
}
