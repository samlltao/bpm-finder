import { Fragment } from 'react';
import { renderCopy } from '@/lib/copy-render';
import { Container, Section } from '../Layout';
import { SiteHeader, SiteFooter } from '../site/PageChrome';
import type { NativeRouteProps } from './registry';

export default function TempoGuidePage({ content, config, route }: NativeRouteProps) {
  const isDrumLoopGuide = route.path === "/how-to-find-the-bpm-of-a-drum-loop/";
  const isCompareGuide = route.path === "/how-to-compare-bpm-of-two-songs/";
  const isChangeGuide = route.path === '/new-page/';
  const ArticleFrame = isDrumLoopGuide ? Container : Fragment;
  const compareJumps = [
    { id: 'choose-representative-sections', label: 'Choose representative passages', section: 'analyze-both-sections', paragraph: 1 },
    { id: 'check-half-time-double-time', label: 'Check half-time or double-time', section: 'confirm-and-record-the-results', paragraph: 2 },
    { id: 'treat-bpm-as-an-estimate', label: 'Treat BPM as an estimate', section: 'analyze-both-sections', paragraph: 2 },
  ];
  return <>
    <SiteHeader config={config} currentPath={route.path} />
    <main id="main"><Container>
      <header className="page-intro">
        <h1>{content.h1}</h1>
        <p>{renderCopy(content.heroText)}</p>
        {isChangeGuide && content.ctas?.map(cta => <a key={cta.href} className="button" href={cta.href}>{cta.label}</a>)}
        {content.reviewedAt && <p className="checked-date">
          Last updated: <time dateTime={content.reviewedAt} itemProp="dateModified">{new Intl.DateTimeFormat(config.language, {
            dateStyle: 'long',
            timeZone: 'UTC',
          }).format(new Date(content.reviewedAt))}</time>
        </p>}
      </header>
    </Container>
    {isCompareGuide ? <Container><nav aria-label="Jump to comparison tips"><ul className="ss-flow">{compareJumps.map(jump => <li key={jump.id}><a href={`#${jump.id}`}>{jump.label}</a></li>)}</ul></nav></Container> : null}
    <ArticleFrame>
      <article className={isCompareGuide ? "compact-prose" : "page-content"}>
        {content.sections.map(section => {
          if (!isCompareGuide) return <section key={section.id} id={section.id} className={isDrumLoopGuide ? "copy-section compact-prose" : "copy-section"}>
            <h2 id={`${section.id}-title`}>{section.title}</h2>
            {isChangeGuide ? section.body.split('\n\n').map((paragraph, index) => <p key={index}>{renderCopy(paragraph)}</p>) : <p>{renderCopy(section.body)}</p>}
            {isChangeGuide && section.id === 'home-example-record' && <div className="ss-scroll" tabIndex={0} role="region" aria-label="Window comparison example">
              <table>
                <caption>Window notes: fill in the readings your run displays</caption>
                <thead><tr><th scope="col">Window</th><th scope="col">Start (seconds)</th><th scope="col">Displayed range</th><th scope="col">Original-time BPM</th><th scope="col">Main beat interval</th></tr></thead>
                <tbody>
                  <tr><th scope="row">Earlier</th><td>0</td><td>Copy from result</td><td>Copy from result</td><td>Time by ear</td></tr>
                  <tr><th scope="row">Later</th><td>30 (adjust as needed)</td><td>Copy after analyzing</td><td>Copy after analyzing</td><td>Time by ear</td></tr>
                </tbody>
              </table>
            </div>}
            {section.items?.map(item => <div key={item.title}>
              <h3>{item.title}</h3>
              <p>{renderCopy(item.body)}</p>
            </div>)}
          </section>;
          const anchorAlias = section.id === 'confirm-and-record-the-results' ? 'compare-the-readings' : undefined;
          const bodyParagraphs = String(section.body ?? '').split(/\n\n+/).filter(Boolean);
          const aside = section.id === 'listen-to-the-transition' && <figure className="tempo-compare-figure" aria-labelledby="tempo-compare-caption">
                <div className="tempo-compare-bars" role="img" aria-label="Two beat timelines: the outgoing track has evenly spaced beats; the incoming track's beats fall progressively later, showing drift.">
                  <div><strong>Outgoing</strong><span>●────●────●────●────●</span></div>
                  <div><strong>Incoming</strong><span>●─────●─────●─────●─────●</span></div>
                </div>
                <figcaption id="tempo-compare-caption">The first beats line up, but each incoming beat lands a little later than the matching outgoing beat.</figcaption>
              </figure>;
          return <Fragment key={section.id}>
            {anchorAlias && <span id={anchorAlias} aria-hidden="true" />}
            <Section id={section.id} title={section.title} className="copy-section" aside={aside || undefined}>
              {bodyParagraphs.map((paragraph, index) => <p key={index} id={compareJumps.find(jump => jump.section === section.id && jump.paragraph === index)?.id}>{renderCopy(paragraph)}</p>)}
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
