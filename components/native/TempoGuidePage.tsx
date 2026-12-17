import { Fragment } from 'react';
import { renderCopy } from '@/lib/copy-render';
import { Container, Section } from '../Layout';
import { SiteHeader, SiteFooter } from '../site/SiteChrome';
import type { NativeRouteProps } from './registry';

export default function TempoGuidePage({ content, config, route }: NativeRouteProps) {
  const isDrumLoopGuide = route.path === "/how-to-find-the-bpm-of-a-drum-loop/";
  const isCompareGuide = route.path === "/how-to-compare-bpm-of-two-songs/";
  const ArticleFrame = isCompareGuide ? Fragment : Container;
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
    </Container>
    <ArticleFrame>
      <article className={isCompareGuide ? undefined : "page-content"}>
        {content.sections.map(section => {
          if (!isCompareGuide) return <section key={section.id} id={section.id} className="copy-section">
            <h2 id={`${section.id}-title`}>{section.title}</h2>
            <p>{renderCopy(section.body)}</p>
            {section.items?.map(item => <div key={item.title}>
              <h3>{item.title}</h3>
              <p>{renderCopy(item.body)}</p>
            </div>)}
          </section>;
          const anchorAlias = isCompareGuide
            ? section.id === 'confirm-and-record-the-results'
              ? 'compare-the-readings'
              : section.id === 'treat-bpm-as-an-estimate'
                ? 'check-half-time-double-time'
                : undefined
            : undefined;
          const bodyParagraphs = String(section.body ?? '').split(/\n\n+/).filter(Boolean);
          return <Fragment key={section.id}>
            {anchorAlias && <span id={anchorAlias} aria-hidden="true" />}
            <Section id={section.id} title={section.title} className="copy-section">
              {bodyParagraphs.map((paragraph, index) => <p key={`${section.id}-body-${index}`}>{renderCopy(paragraph)}</p>)}
              {isCompareGuide && section.id === 'confirm-and-record-the-results' && <figure className="tempo-compare-figure" aria-labelledby="tempo-compare-caption">
                <div className="tempo-compare-bars" role="img" aria-label="Two beat timelines: the outgoing track has evenly spaced beats; the incoming track's beats fall progressively later, showing drift.">
                  <div><strong>Outgoing</strong><span>●────●────●────●────●</span></div>
                  <div><strong>Incoming</strong><span>●─────●──────●───────●</span></div>
                </div>
                <figcaption id="tempo-compare-caption">Compare the beat spacing across several bars: growing separation means the selected tempo relationship is drifting.</figcaption>
              </figure>}
              {section.items?.flatMap(item => [
                <h3 key={item.title}>{item.title}</h3>,
                ...String(item.body ?? '').split(/\n\n+/).filter(Boolean).map((paragraph, index) => <p key={`${item.title}-body-${index}`}>{renderCopy(paragraph)}</p>),
              ])}
            </Section>
          </Fragment>;
        })}
        {content.ctas?.map(cta => <a key={cta.href} className="button" href={cta.href}>{cta.label}</a>)}
        {isDrumLoopGuide && <nav className="copy-section" aria-labelledby="related-pages">
          <h2 id="related-pages">Related pages</h2>
          <ul>
            <li><a href="/#how-it-works">How to count beats</a></li>
            <li><a href="/privacy/">Privacy and local audio analysis</a></li>
          </ul>
        </nav>}
      </article>
    </ArticleFrame></main>
    <SiteFooter config={config} />
  </>;
}
