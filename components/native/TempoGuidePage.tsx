import { renderCopy } from '@/lib/copy-render';
import { Container } from '../Layout';
import { SiteHeader, SiteFooter } from '../site/SiteChrome';
import type { NativeRouteProps } from './registry';

export default function TempoGuidePage({ content, config, route }: NativeRouteProps) {
  const isDrumLoopGuide = route.path === "/how-to-find-the-bpm-of-a-drum-loop/";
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
        {content.sections.map(section => <section key={section.id} id={section.id === 'check-the-pulse' ? section.id : section.id} className="copy-section">
          <h2>{section.title}</h2>
          <p>{renderCopy(section.body)}</p>
          {section.items?.map(item => <div key={item.title}>
            <h3>{item.title}</h3>
            <p>{renderCopy(item.body)}</p>
          </div>)}
        </section>)}
        {content.ctas?.map(cta => <a key={cta.href} className="button" href={cta.href}>{cta.label}</a>)}
        {isDrumLoopGuide && <nav className="copy-section" aria-labelledby="related-pages">
          <h2 id="related-pages">Related pages</h2>
          <ul>
            <li><a href="/#how-it-works">How to count beats</a></li>
            <li><a href="/privacy/">Privacy and local audio analysis</a></li>
          </ul>
        </nav>}
      </article>
    </Container></main>
    <SiteFooter config={config} />
  </>;
}
