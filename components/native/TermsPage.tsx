import { Container, Section } from '../Layout';
import { SiteHeader, SiteFooter } from '../site/SiteChrome';
import { renderCopy } from '@/lib/copy-render';
import type { NativeRouteProps } from './registry';

export default function TermsPage({ content, config, route }: NativeRouteProps) {
  return <>
    <SiteHeader config={config} currentPath={route.path} />
    <main id="main" data-terms><Container>
      <header className="page-intro"><h1>{content.h1}</h1><p>{renderCopy(content.heroText)}</p></header>
      <article className="page-content">
        {content.sections.map(section => <Section id={section.id} title={section.title} className="copy-section" key={section.id}>
          <p>{renderCopy(section.body)}</p>
        </Section>)}
      </article>
    </Container></main>
    <SiteFooter config={config} />
  </>;
}
