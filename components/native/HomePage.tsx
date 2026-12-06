import type { NativeRouteProps } from './registry';
import { SiteHeader, SiteFooter } from '../site/SiteChrome';
import { Container } from '../Layout';
import { TrackTool } from './TrackTool';
import { renderCopy } from '../../lib/copy-render';
import { uiStringsFor } from '../../lib/ui-strings';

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
          <TrackTool t={t} />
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
            {section.steps?.map(step => <article key={step.title}><h3>{step.title}</h3><p>{renderCopy(step.body)}</p></article>)}
            {section.items?.map(item => <article key={item.title}><h3>{item.title}</h3><p>{renderCopy(item.body)}</p></article>)}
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
