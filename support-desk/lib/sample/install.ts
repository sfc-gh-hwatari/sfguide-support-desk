// Sample build only: answers same-origin /api/* requests in the browser (see lib/sample/api.ts).
// Imported by components/sample-install.tsx from app/layout.sample.tsx, before any screen fetches data.
import { SAMPLE_MODE } from '@/lib/hosted';

import { handleApi } from './api';

// AI calls (several seconds in the Live app) wait a little so the loading states show.
const SLOW = /\/api\/(tickets\/[^/]+\/draft|voc\/summary|gaps\/[^/]+\/draft)$/;

type W = Window & { __supportDeskSample?: boolean };

if (typeof window !== 'undefined' && SAMPLE_MODE && !(window as W).__supportDeskSample) {
  (window as W).__supportDeskSample = true;
  const original = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const href = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(href, window.location.href);
    if (url.origin !== window.location.origin || !url.pathname.includes('/api/')) return original(input, init);
    const method = (init?.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();
    let body: unknown = {};
    if (typeof init?.body === 'string') {
      try {
        body = JSON.parse(init.body);
      } catch {
        body = {};
      }
    }
    const path = url.pathname.slice(url.pathname.indexOf('/api/'));
    const res = handleApi(method, path, url.searchParams, body);
    await new Promise((r) => setTimeout(r, SLOW.test(path) ? 700 + Math.random() * 500 : 60));
    return new Response(JSON.stringify(res.json), { status: res.status ?? 200, headers: { 'Content-Type': 'application/json' } });
  };
}
