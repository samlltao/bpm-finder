'use client';

import { useEffect, useRef } from 'react';
import { reportSiteEvent } from '../lib/site-events';

export function PageView({ path }: { path: string }) {
  const lastPath = useRef('');
  useEffect(() => {
    if (lastPath.current === path) return;
    const firstPage = lastPath.current === '';
    lastPath.current = path;
    const referrer = document.referrer;
    const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    const entrance = firstPage && navigation?.type !== 'reload'
      && (!referrer || new URL(referrer).host !== window.location.host);
    reportSiteEvent({ name: 'page_view', props: { entrance } });
  }, [path]);
  return null;
}
