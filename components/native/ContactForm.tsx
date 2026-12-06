"use client";

import { useState, type FormEvent } from 'react';
import type { uiStringsFor } from '@/lib/ui-strings';

type Strings = ReturnType<typeof uiStringsFor>;

export function ContactForm({ t }: { t: Strings }) {
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState('');

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const payload = Object.fromEntries(new FormData(form));
    setPending(true);
    setStatus(t.contactSending);
    try {
      const response = await fetch('/api/_site/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (response.ok && (await response.json()).ok === true) {
        form.reset();
        setStatus(t.contactSent);
      } else {
        setStatus(response.status === 429 ? t.contactRateLimited : response.status === 400 || response.status === 413 ? t.contactInvalid : t.contactFailed);
      }
    } catch {
      setStatus(t.contactFailed);
    } finally {
      setPending(false);
    }
  }

  return <form className="contact-form" data-shipsite-contact action="/api/_site/contact" method="post" onSubmit={send}>
    <label>{t.contactName}<input name="name" autoComplete="name" required maxLength={100} readOnly={pending} /></label>
    <label>{t.contactEmail}<input type="email" name="email" autoComplete="email" required maxLength={254} readOnly={pending} /></label>
    <label>{t.contactSubject}<input name="subject" required maxLength={160} readOnly={pending} /></label>
    <label>{t.contactMessage}<textarea name="message" required rows={6} maxLength={4000} readOnly={pending} /></label>
    <button className="button primary" type="submit" disabled={pending} aria-busy={pending}>{pending ? t.contactSending : t.contactSend}</button>
    <p data-shipsite-status role="status" aria-live="polite">{status}</p>
  </form>;
}
