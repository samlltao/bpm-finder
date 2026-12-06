import type { NativeRouteProps } from './registry';
import { SiteHeader, SiteFooter } from '../site/SiteChrome';
import { Container } from '../Layout';
import { TrackTool } from './TrackTool';
import { renderCopy } from '../../lib/copy-render';
import { uiStringsFor } from '../../lib/ui-strings';

export default function HomePage({ content, config, route }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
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
        {content.sections.map(section => <section className="copy-section" id={section.id} key={section.id}>
          <Container>
            <h2>{section.title}</h2>
            <p>{renderCopy(section.body)}</p>
            {section.steps?.map(step => <article key={step.title}><h3>{step.title}</h3><p>{renderCopy(step.body)}</p></article>)}
            {section.items?.map(item => <article key={item.title}><h3>{item.title}</h3><p>{renderCopy(item.body)}</p></article>)}
          </Container>
        </section>)}
        <section id="faq" className="copy-section"><Container>
          <h2>{t.homeQuestions}</h2>
          {(content.faq ?? []).map(item => <article key={item.question}><h3>{item.question}</h3><p>{renderCopy(item.answer)}</p></article>)}
        </Container></section>
        <Container><a className="button" href="#tool">{t.homeReturn}</a></Container>
      </div>
    </main>
    <SiteFooter config={config} />
  </>;
}
