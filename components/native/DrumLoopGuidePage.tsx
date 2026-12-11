import { renderCopy } from '@/lib/copy-render';
import { Container } from '../Layout';
import { SiteHeader, SiteFooter } from '../site/SiteChrome';
import type { NativeRouteProps } from './registry';

export default function DrumLoopGuidePage({ content, config, route }: NativeRouteProps) {
  return <>
    <SiteHeader config={config} currentPath={route.path} />
    <main id="main"><Container>
      <header className="page-intro">
        <h1>{content.h1}</h1>
        <p>{renderCopy(content.heroText)}</p>
        {content.reviewedAt && <p className="checked-date">
          Last updated: <time dateTime={content.reviewedAt} itemProp="dateModified">{new Intl.DateTimeFormat(config.language, {
            dateStyle: 'long',
            timeZone: 'UTC',
          }).format(new Date(content.reviewedAt))}</time>
        </p>}
      </header>
      <article className="page-content">
        {content.sections.map(section => <section key={section.id} id={section.id} className="copy-section">
          <h2>{section.title}</h2>
          <p>{renderCopy(section.body)}</p>
        </section>)}
        {content.ctas?.map(cta => <a key={cta.href} className="button" href={cta.href}>{cta.label}</a>)}
        <nav className="copy-section" aria-labelledby="related-pages">
          <h2 id="related-pages">Related pages</h2>
          <ul>
            <li><a href="/#how-it-works">How to count beats</a></li>
            <li><a href="/privacy/">Privacy and local audio analysis</a></li>
          </ul>
        </nav>
      </article>
    </Container></main>
    <SiteFooter config={config} />
  </>;
}
