/** Formatting for Japanese screens. Timestamps arrive as 'YYYY-MM-DD HH:MM:SS' in JST wall-clock time. */
const WD = ['日', '月', '火', '水', '木', '金', '土'];

function parts(s: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(s ?? '');
  if (!m) return null;
  const [y, mo, d, h, mi] = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4] ?? 0), Number(m[5] ?? 0)];
  const wd = WD[new Date(Date.UTC(y, mo - 1, d)).getUTCDay()];
  return { y, mo, d, h, mi, wd };
}

const pad = (n: number) => String(n).padStart(2, '0');

/** 12/10（木）09:32 */
export function fmtDateTime(s: string | null | undefined): string {
  const p = s ? parts(s) : null;
  return p ? `${p.mo}/${p.d}（${p.wd}）${pad(p.h)}:${pad(p.mi)}` : '—';
}

/** 12/10（木） */
export function fmtShortDate(s: string | null | undefined): string {
  const p = s ? parts(s) : null;
  return p ? `${p.mo}/${p.d}（${p.wd}）` : '—';
}

/** 2026年12月10日（木） */
export function fmtDate(s: string | null | undefined): string {
  const p = s ? parts(s) : null;
  return p ? `${p.y}年${p.mo}月${p.d}日（${p.wd}）` : '—';
}

/** 2026年12月10日（木）10:00 */
export function fmtLongDateTime(s: string | null | undefined): string {
  const p = s ? parts(s) : null;
  return p ? `${p.y}年${p.mo}月${p.d}日（${p.wd}）${pad(p.h)}:${pad(p.mi)}` : '—';
}

function toMs(s: string): number {
  const p = parts(s);
  return p ? Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi) : NaN;
}

/** Minutes from a to b (b - a). */
export function minutesBetween(a: string, b: string): number {
  const v = (toMs(b) - toMs(a)) / 60000;
  return Number.isFinite(v) ? Math.round(v) : 0;
}

/** 3 時間 20 分 / 2 日 4 時間 / 45 分 */
export function fmtDuration(minutes: number): string {
  const m = Math.max(0, Math.round(Math.abs(minutes)));
  if (m < 60) return `${m} 分`;
  const h = Math.floor(m / 60);
  if (h < 24) return m % 60 ? `${h} 時間 ${m % 60} 分` : `${h} 時間`;
  const d = Math.floor(h / 24);
  return h % 24 ? `${d} 日 ${h % 24} 時間` : `${d} 日`;
}

/** 3 時間前 / 2 日前 (relative to the as-of time) */
export function fmtAgo(s: string, asOf: string): string {
  const m = minutesBetween(s, asOf);
  if (m < 1) return 'たった今';
  if (m < 60) return `${m} 分前`;
  if (m < 60 * 24) return `${Math.floor(m / 60)} 時間前`;
  return `${Math.floor(m / 1440)} 日前`;
}

export function fmtHours(h: number): string {
  if (!Number.isFinite(h)) return '—';
  return h < 10 ? `${h.toFixed(1)} 時間` : `${Math.round(h).toLocaleString('ja-JP')} 時間`;
}

export const fmtNum = (n: number) => (Number.isFinite(n) ? n.toLocaleString('ja-JP') : '—');
export const fmtPct = (r: number) => (Number.isFinite(r) ? `${(r * 100).toFixed(1)}%` : '—');

/** Week i = the 7 days ending 7*i days before the as-of time. Label: 12/4〜12/10 */
export function weekLabel(asOf: string, i: number): string {
  const end = toMs(asOf) - i * 7 * 86400000;
  const start = end - 6 * 86400000;
  if (!Number.isFinite(end)) return `${i} 週前`;
  const f = (ms: number) => {
    const d = new Date(ms);
    return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
  };
  return `${f(start)}〜${f(end)}`;
}

export const SENTIMENT_JA: Record<string, string> = {
  positive: '好意的',
  negative: '否定的',
  neutral: '中立',
  mixed: '入りまじる',
  unknown: '判定なし',
};
