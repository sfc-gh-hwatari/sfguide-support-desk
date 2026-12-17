// Records the Live app's API responses into lib/sample/snapshot.json for the browser-only sample.
//   1. Run the Live dev server (README: Live 版), e.g. on http://localhost:3512
//   2. BASE_URL=http://localhost:3512 RECORD_HIDE_USER=<your Snowflake user> npm run record
// Calls every API the screens use with every parameter the UI can produce: all tickets the sample
// links to (detail, related knowledge, and an answer draft for each open one), every article, the
// preset searches, every product x week of お客様の声, and an FAQ draft for every gap topic.
// Re-run it after any Live change so the sample matches the Live app.
import { readFileSync, writeFileSync } from 'node:fs';

const BASE = (process.env.BASE_URL ?? 'http://localhost:3512').replace(/\/$/, '');
const OUT = new URL('../lib/sample/snapshot.json', import.meta.url);
const CONCURRENCY = Number(process.env.RECORD_CONCURRENCY ?? 4);

// Keep the finite choices in sync with the screens.
const knowledgeView = readFileSync(new URL('../components/knowledge-view.tsx', import.meta.url), 'utf8');
const PRESET_QUERIES = JSON.parse(
  /PRESET_QUERIES = (\[[^\]]+\])/.exec(knowledgeView)[1].replace(/'/g, '"'),
);
const vocView = readFileSync(new URL('../components/voc-view.tsx', import.meta.url), 'utf8');
const SUMMARY_WEEKS = Number(/SUMMARY_WEEKS = (\d+)/.exec(vocView)[1]);

async function call(method, path, body) {
  for (let attempt = 1; ; attempt++) {
    const started = Date.now();
    const res = await fetch(BASE + path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => null);
    const secs = ((Date.now() - started) / 1000).toFixed(1);
    if (res.ok) {
      console.log(`${method} ${path} ${res.status} ${secs}s`);
      return json;
    }
    console.log(`${method} ${path} ${res.status} ${secs}s ${JSON.stringify(json)}`);
    if (attempt >= 3) throw new Error(`${method} ${path} failed: ${res.status}`);
  }
}
const get = (p) => call('GET', p);
const post = (p, b) => call('POST', p, b ?? {});

async function pool(items, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i], i);
      }
    }),
  );
  return out;
}

const snap = { recordedAt: new Date().toISOString().slice(0, 10) };
[snap.inbox, snap.voc, snap.gaps, snap.ops, snap.watch, snap.articleList] = await Promise.all([
  get('/api/inbox'),
  get('/api/voc'),
  get('/api/gaps'),
  get('/api/ops'),
  get('/api/watch'),
  get('/api/knowledge'),
]);

// Every ticket a screen links to.
const ids = new Set(snap.inbox.tickets.map((t) => t.id));
for (const t of snap.gaps.topics) for (const e of t.examples) ids.add(e.ticketId);
for (const r of snap.gaps.reviews) for (const e of r.evidence) ids.add(e.ticketId);
for (const c of snap.watch.customers) for (const t of c.tickets) ids.add(t.id);
for (const b of snap.ops.breaches) ids.add(b.id);
const ticketIds = [...ids].sort();
console.log(`tickets: ${ticketIds.length}`);

snap.tickets = {};
snap.ticketKnowledge = {};
await pool(ticketIds, async (id) => {
  snap.tickets[id] = await get(`/api/tickets/${id}`);
  snap.ticketKnowledge[id] = await get(`/api/tickets/${id}/knowledge`);
});

// Answer drafts: the screen offers them for every ticket that is not resolved.
snap.drafts = {};
const openIds = ticketIds.filter((id) => snap.tickets[id].ticket.status !== '解決');
console.log(`answer drafts: ${openIds.length}`);
await pool(openIds, async (id) => {
  snap.drafts[id] = await post(`/api/tickets/${id}/draft`);
});

snap.articleDetails = {};
await pool(
  snap.articleList.articles.map((a) => a.id),
  async (id) => {
    snap.articleDetails[id] = await get(`/api/knowledge/${id}`);
  },
);

snap.searches = {};
for (const q of PRESET_QUERIES) snap.searches[q] = await get(`/api/knowledge?q=${encodeURIComponent(q)}`);

snap.vocQuotes = {};
snap.vocSummaries = {};
const combos = snap.voc.products.flatMap((p) => Array.from({ length: SUMMARY_WEEKS }, (_, w) => ({ week: w, product: p.id })));
console.log(`voc combos: ${combos.length}`);
await pool(combos, async ({ week, product }) => {
  const key = `${week}|${product}`;
  snap.vocQuotes[key] = await get(`/api/voc/quotes?week=${week}&product=${product}`);
  snap.vocSummaries[key] = await post('/api/voc/summary', { week, product });
});

snap.faqDrafts = {};
await pool(
  snap.gaps.topics.map((t) => t.id),
  async (id) => {
    snap.faqDrafts[id] = await post(`/api/gaps/${id}/draft`);
  },
);

// Never publish the real user name of whoever recorded it: RECORD_HIDE_USER=<your Snowflake user>.
let text = JSON.stringify(snap);
const hide = (process.env.RECORD_HIDE_USER ?? '').trim();
if (hide) text = text.replace(new RegExp(hide.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '<YOUR_USER>');
writeFileSync(OUT, text + '\n');
console.log(`wrote ${OUT.pathname} (${(text.length / 1024).toFixed(0)} KB)`);
