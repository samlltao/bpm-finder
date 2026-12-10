import { renderCopy } from '@/lib/copy-render';
import type { NativeRouteProps } from './registry';
import { SiteHeader, SiteFooter } from '../site/SiteChrome';
import { Container } from '../Layout';

export default function PricingPage({route, content, config}: NativeRouteProps) {
  return <>
    <SiteHeader config={config} currentPath={route.path}/>
    <main id="main"><Container>
      <header className="page-intro"><h1>{content.h1}</h1><p>{renderCopy(content.heroText)}</p></header>
      {content.sections.map(section => <section key={section.id} id={section.id} className="copy-section pricing-section">
        <h2>{section.title}</h2><p>{renderCopy(section.body)}</p>
        {section.items && <div className="price-options">{section.items.map((item, index) => <article key={index}>
          <h3>{item.title}</h3><p>{renderCopy(item.body)}</p>
          {index === 0 && content.ctas?.map(cta => <a className="button" key={cta.href} href={cta.href}>{cta.label}</a>)}
        </article>)}</div>}
        {section.table && <>
          <div className="plan-table"><table aria-label={section.title}>
            <thead><tr>{section.table.columns.map((column, i) => <th key={i} scope="col">{column}</th>)}</tr></thead>
            <tbody>{section.table.rows.map(row => <tr key={row.recordKey}>{row.cells.map((cell, i) => i === 0 ? <th key={i} scope="row">{cell}</th> : <td key={i}>{cell}</td>)}</tr>)}</tbody>
          </table></div>
          {section.table.lastCheckedAt && <p className="checked-date"><time dateTime={section.table.lastCheckedAt}>{new Intl.DateTimeFormat(config.language, {dateStyle:'long', timeZone:'UTC'}).format(new Date(section.table.lastCheckedAt))}</time></p>}
        </>}
      </section>)}
      <section id="faq" className="copy-section pricing-section" aria-labelledby="pricing-questions">
        <h2 id="pricing-questions">{content.faq?.[0]?.question}</h2>
        {(content.faq ?? []).map((item, i) => <article key={item.question}>{i > 0 && <h3>{item.question}</h3>}<p>{renderCopy(item.answer)}</p></article>)}
      </section>
    </Container></main>
    <SiteFooter config={config}/>
  </>;
}
