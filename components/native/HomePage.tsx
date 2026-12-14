import siteConfig from '../../lib/site-config.json';
import type { NativeRouteProps } from './registry';
import { SiteHeader, SiteFooter } from '../site/SiteChrome';
import { Container } from '../Layout';
import { TrackTool } from './TrackTool';
import { renderCopy } from '../../lib/copy-render';
import { uiStringsFor } from '../../lib/ui-strings';
import { imageDerivatives } from '../../lib/images';

const countingMedia = [
  { src: '/images/booth-mix.jpg', alt: 'Hands working the controls on a DJ mixer' },
  { src: '/images/home-studio.jpg', alt: 'A keyboard set up beside a window' },
  { src: '/images/set-notes.jpg', alt: 'A person writing notes in a graph-paper notebook' },
  { src: '/images/drummer-cue.jpg', alt: 'A drummer holding a stick above the drumhead' },
];

function CountingMedia() {
  return <div className="counting-media">
    {countingMedia.map(({ src, alt }) => {
      const image = imageDerivatives(src);
      return <picture key={src}>
        {image?.sources.map(source => <source key={source.type} {...source} sizes="(min-width: 701px) 280px, 46vw" />)}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} loading="lazy" decoding="async" width={image?.width} height={image?.height} />
      </picture>;
    })}
  </div>;
}

function GuideFigure({ src, alt }: { src: string; alt: string }) {
  const image = imageDerivatives(src);
  return <figure className="beat-figure">
    <picture>
      {image?.sources.map(source => <source key={source.type} {...source} sizes="(min-width: 768px) 720px, 94vw" />)}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} width={image?.width ?? 960} height={image?.height ?? 360} loading="lazy" decoding="async" />
    </picture>
  </figure>;
}

export default function HomePage({ content, config, route }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  const review = content.reviewedAt;
  const faq = (content.faq?.length ?? 0) > 0 && (
        <section id="faq" className="copy-section"><Container>
          <h2>{t.homeQuestions}</h2>
          {(content.faq ?? []).map(item => <article key={item.question}><h3>{item.question}</h3><p>{renderCopy(item.answer)}</p></article>)}
        </Container></section>
  );
  return <>
    <SiteHeader config={config} currentPath={route.path} />
    <main id="main">
      <Container>
        <section className="hero">
          <h1>{content.h1}</h1>
          <p>{renderCopy(content.heroText ?? '')}</p>
          <TrackTool upgradesAvailable={siteConfig.publicSalesAllowed === true} t={t} />
        </section>
      </Container>
      <div className="below">
        {content.sections.map((section, index) => {
          const closing = index === content.sections.length - 1 && section.id === 'close';
          return <div key={section.id}>
          {closing && faq}
          <section className="copy-section" id={section.id}>
          <Container>
            <h2>{section.title}</h2>
            <p>{renderCopy(section.body)}</p>
            {section.id === 'limits' && <GuideFigure src="/images/tempo-drift.png" alt="Across the planned overlap, beat marks are closer together in the second passage than in the first, indicating a faster tempo." />}
            {section.steps?.map((step, stepIndex) => <article key={step.title}>
              <h3>{step.title}</h3><p>{renderCopy(step.body)}</p>
              {section.id === 'how-it-works' && stepIndex === 0 && <CountingMedia />}
              {section.id === 'how-it-works' && stepIndex === 1 && (
                <GuideFigure src="/images/beat-count.png" alt="Over the same passage, Half-time marks two beats, Original-time marks four, and Double-time marks eight." />
              )}
            </article>)}
            {section.items?.map(item => <article key={item.title}><h3>{item.title}</h3><p>{renderCopy(item.body)}</p>{item.title === 'Sparse openings' && (section.items?.length ?? 0) > 0 && <div className="pulse-pattern" role="img" aria-label="Isolated opening hits followed by an even repeating pulse"><span /><span /><span /></div>}</article>)}
            {closing && <>
              {review && <p className="tool-hint">{t.homeReviewed} <time dateTime={review}>{new Intl.DateTimeFormat(config.language, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(review))}</time></p>}
              <a className="button secondary" href="#tool">{t.homeReturn}</a>
            </>}
          </Container>
          </section></div>;
        })}
        {content.sections.at(-1)?.id !== 'close' && faq}

      </div>
    </main>
    <SiteFooter config={config} />
  </>;
}
