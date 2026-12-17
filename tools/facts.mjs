// Prints every number used on the pack page, README and catalog entry, counted from the recorded
// Live responses (support-desk/lib/sample/snapshot.json) and the generated CSV files (data/).
//   node tools/facts.mjs
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const snap = JSON.parse(readFileSync(new URL('support-desk/lib/sample/snapshot.json', root), 'utf8'));
const csvRows = (name) => readFileSync(new URL(`data/${name}.csv`, root), 'utf8').split('\n').filter((l, i) => i > 0 && l.trim() !== '');
// Rows of a CSV with quoted multi-line fields: count record starts instead of lines.
const records = (name, idPrefix) => readFileSync(new URL(`data/${name}.csv`, root), 'utf8').split('\n').filter((l) => new RegExp(`^${idPrefix}\\d+,`).test(l)).length;
const n = (v) => Number(v).toLocaleString('ja-JP');
const out = [];
const fact = (k, v) => out.push(`${k.padEnd(34, ' ')} ${v}`);

fact('tickets (CSV)', n(records('tickets', 'SD-')));
fact('messages (CSV)', n(records('messages', 'M')));
fact('customers (CSV)', n(csvRows('customers').length));
fact('orders (CSV)', n(csvRows('orders').length));
fact('articles (CSV)', n(records('articles', 'KB-')));
fact('agents (CSV)', n(csvRows('agents').length));
fact('as-of', snap.inbox.asOf);

const inbox = snap.inbox;
fact('counts by status', JSON.stringify(inbox.counts));
const open = inbox.tickets.filter((t) => t.status !== '保留');
fact('waiting (新規+対応中)', n(open.length));
fact('on hold (保留)', n(inbox.tickets.filter((t) => t.status === '保留').length));
const safety = inbox.tickets.filter((t) => t.safety);
fact('safety flagged in queue', `${n(safety.length)} (${safety.map((t) => `${t.id} ${t.subject}`).join(' / ')})`);
fact('overdue first response (queue)', n(inbox.tickets.filter((t) => t.slaState === '超過').length));
fact('7 日で 3 回以上 (queue)', n(inbox.tickets.filter((t) => t.recentContacts >= 3).length));
fact('top of queue', `${inbox.tickets[0].id} ${inbox.tickets[0].subject} (${inbox.tickets[0].priorityReason})`);

const em = snap.voc.emerging;
for (const e of em.slice(0, 3)) fact('emerging', `${e.productName} ${e.category}: this week ${e.thisWeek}, baseline ${e.baseline}, sd ${e.sd}, score +${e.score}`);
const weekTotal = (w) => snap.voc.volume.filter((v) => v.week === w).reduce((a, b) => a + b.n, 0);
fact('voc tickets last 7 days', `${n(weekTotal(0))} (${snap.voc.weeks[0].label})`);
const sub = (w) => snap.voc.volume.filter((v) => v.week === w && v.category === '定期便・契約').reduce((a, b) => a + b.n, 0);
fact('定期便・契約 weeks 0-3 / 8-11', `${[0, 1, 2, 3].map(sub).join(',')} / ${[8, 9, 10, 11].map(sub).join(',')}`);

const g = snap.gaps;
fact('gaps judged / not covered', `${n(g.judged)} / ${n(g.candidates)} (${((g.candidates / g.judged) * 100).toFixed(1)}%)`);
fact('gap topics (all / 4+ tickets)', `${g.topics.length} / ${g.topics.filter((t) => t.ticketCount >= 4).length}`);
for (const t of g.topics.slice(0, 4)) fact('gap topic', `${t.id} ${t.productName} 「${t.title}」 ${t.ticketCount} 件 (14d ${t.last14d}) ${t.suggestion} near ${t.nearestArticle?.id ?? '-'} ${t.avgSimilarity}`);
fact('articles to review', `${g.reviews.length}: ${g.reviews.map((r) => `${r.articleId} ${r.title}`).join(' / ')}`);

const o = snap.ops.kpis;
fact('ops kpis', JSON.stringify(o));
fact('watch customers', n(snap.watch.customers.length));

fact('recorded ticket pages', n(Object.keys(snap.tickets).length));
fact('recorded answer drafts', n(Object.keys(snap.drafts).length));
const cited = Object.values(snap.drafts).filter((d) => d.citedArticleIds.length > 0).length;
fact('drafts citing a KB article', `${n(cited)} / ${n(Object.keys(snap.drafts).length)}`);
fact('recorded article pages', n(Object.keys(snap.articleDetails).length));
fact('recorded searches', Object.keys(snap.searches).join(' / '));
fact('recorded weekly summaries', `${n(Object.values(snap.vocSummaries).filter((s) => s.ticketCount > 0).length)} with tickets / ${n(Object.keys(snap.vocSummaries).length)}`);
fact('recorded FAQ drafts', n(Object.keys(snap.faqDrafts).length));
const d = snap.drafts['SD-12396'];
if (d) fact('SD-12396 draft', `tone ${d.tone}, cites ${d.citedArticleIds.join(',')}, missing ${d.missingInfo.length}`);
fact('snapshot size', `${(readFileSync(new URL('support-desk/lib/sample/snapshot.json', root)).length / 1024 / 1024).toFixed(2)} MB`);
console.log(out.join('\n'));
