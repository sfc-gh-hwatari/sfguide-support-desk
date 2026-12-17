'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { TrendingUp } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

import { CategoryChip, FeatureTag, SampleMark, SentimentChip } from '@/components/chips';
import { EmptyNote, ErrorNote, LoadingLines, Working } from '@/components/states';
import { api } from '@/lib/client';
import { fmtNum } from '@/lib/format';
import { CATEGORIES, type VocData, type VocQuotes, type VocSummary } from '@/lib/types';
import { cn } from '@/lib/utils';

const CAT_COLOR: Record<string, string> = {
  使い方: 'var(--chart-6)',
  '不具合・故障': 'var(--chart-1)',
  '修理・保証': 'var(--chart-5)',
  '配送・返品': 'var(--chart-4)',
  '定期便・契約': 'var(--chart-8)',
  安全: 'var(--chart-2)',
  'ご意見・ご要望': 'var(--chart-7)',
  お礼: 'var(--chart-3)',
};
const AXIS = { fontSize: 11, fill: 'var(--chart-axis)' };
export const SUMMARY_WEEKS = 8;

function ChartTooltip() {
  return <Tooltip contentStyle={{ background: 'var(--popover)', border: '1px solid var(--border)', borderRadius: 12, fontSize: 12 }} />;
}

export function VocView() {
  const { data, error, isLoading, refetch } = useQuery({ queryKey: ['voc'], queryFn: () => api<VocData>('/api/voc') });
  const [week, setWeek] = useState(0);
  const [product, setProduct] = useState('P01');

  if (error) return <ErrorNote error={error} onRetry={() => refetch()} />;
  if (isLoading || !data) return <LoadingLines lines={6} />;

  // oldest -> newest for the charts
  const weeksAsc = [...data.weeks].reverse();
  const volume = weeksAsc.map((w) => {
    const row: Record<string, number | string> = { label: w.label };
    for (const c of CATEGORIES) row[c] = data.volume.find((v) => v.week === w.index && v.category === c)?.n ?? 0;
    return row;
  });
  const sentiment = weeksAsc.map((w) => {
    const s = data.sentiment.find((x) => x.week === w.index);
    const total = s ? s.positive + s.negative + s.neutral + s.mixed : 0;
    return { label: w.label, 否定的: total ? Math.round((s!.negative / total) * 1000) / 10 : 0, 好意的: total ? Math.round((s!.positive / total) * 1000) / 10 : 0 };
  });
  const thisWeek = data.volume.filter((v) => v.week === 0).reduce((a, b) => a + b.n, 0);

  return (
    <div className="mx-auto max-w-[1180px]">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl">お客様の声</h1>
          <p className="mt-1 text-sm text-muted-foreground">直近 12 週の問い合わせを、AI が付けた種類と感情で見ます。直近 7 日（{data.weeks[0]?.label}）は {fmtNum(thisWeek)} 件です。</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <FeatureTag>AI_CLASSIFY</FeatureTag>
          <FeatureTag>AI_SENTIMENT</FeatureTag>
          <FeatureTag>AI_AGG で週の要約</FeatureTag>
        </div>
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section className="rounded-2xl border bg-card p-4" aria-label="週ごとの件数">
          <h2 className="font-display text-base">週ごとの件数（種類別）</h2>
          <div className="mt-2 h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={volume} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="label" tick={AXIS} interval="preserveStartEnd" minTickGap={18} tickLine={false} axisLine={false} />
                <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} />
                {ChartTooltip()}
                <Legend wrapperStyle={{ fontSize: 11 }} />
                {CATEGORIES.map((c) => (
                  <Bar key={c} dataKey={c} stackId="v" fill={CAT_COLOR[c]} isAnimationActive={false} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="rounded-2xl border bg-card p-4" aria-label="感情の推移">
          <h2 className="font-display text-base">感情の推移（割合）</h2>
          <div className="mt-2 h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={sentiment} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="label" tick={AXIS} interval="preserveStartEnd" minTickGap={18} tickLine={false} axisLine={false} />
                <YAxis tick={AXIS} tickLine={false} axisLine={false} unit="%" domain={[0, 100]} />
                {ChartTooltip()}
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line type="monotone" dataKey="否定的" stroke="var(--chart-2)" strokeWidth={2.5} dot={false} isAnimationActive={false} />
                <Line type="monotone" dataKey="好意的" stroke="var(--chart-3)" strokeWidth={2.5} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      <section className="mt-4 rounded-2xl border bg-card p-4" aria-label="いま増えている声">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-1.5 font-display text-base">
            <TrendingUp className="h-4 w-4 text-coral" aria-hidden />
            いま増えている声
          </h2>
          <p className="text-xs text-muted-foreground">直近 7 日の件数を、その前の 8 週の平均とばらつきと比べたスコア（製品 × 種類）</p>
        </div>
        {data.emerging.length === 0 ? (
          <div className="mt-3">
            <EmptyNote title="目立って増えている声はありません" />
          </div>
        ) : (
          <ul className="mt-3 grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {data.emerging.map((e) => (
              <li key={`${e.productId}-${e.category}`}>
                <button
                  type="button"
                  onClick={() => {
                    setProduct(e.productId);
                    setWeek(0);
                  }}
                  className={cn('w-full rounded-xl border p-3 text-left hover:shadow-sm', e.score >= 3 ? 'border-coral/50 bg-coral-soft/40' : 'bg-background')}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-medium">{e.productName}</span>
                    <span className={cn('font-display text-lg tabular-nums', e.score >= 3 ? 'text-coral' : 'text-primary')}>+{e.score.toFixed(1)}</span>
                  </div>
                  <div className="mt-1 flex items-center gap-2">
                    <CategoryChip value={e.category} />
                    <span className="text-xs text-muted-foreground">
                      直近 7 日 {fmtNum(e.thisWeek)} 件 · 平常 {e.baseline} 件
                    </span>
                  </div>
                  <div className="mt-2 h-10">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={e.weekly.map((n, i) => ({ i, n }))} margin={{ top: 2, right: 2, left: 2, bottom: 2 }}>
                        <Area type="monotone" dataKey="n" stroke={e.score >= 3 ? 'var(--chart-2)' : 'var(--chart-1)'} fill={e.score >= 3 ? 'var(--coral-soft)' : 'var(--primary-soft)'} strokeWidth={2} isAnimationActive={false} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <WeekPanel data={data} week={week} setWeek={setWeek} product={product} setProduct={setProduct} />
    </div>
  );
}

function WeekPanel({ data, week, setWeek, product, setProduct }: { data: VocData; week: number; setWeek: (n: number) => void; product: string; setProduct: (p: string) => void }) {
  const quotes = useQuery({ queryKey: ['voc-quotes', week, product], queryFn: () => api<VocQuotes>(`/api/voc/quotes?week=${week}&product=${product}`) });
  const summary = useMutation({ mutationFn: (v: { week: number; product: string }) => api<VocSummary>('/api/voc/summary', { method: 'POST', body: v }) });
  const { mutate } = summary;
  useEffect(() => {
    mutate({ week, product });
  }, [week, product, mutate]);
  const productName = data.products.find((p) => p.id === product)?.name ?? '';

  return (
    <section className="mt-4 rounded-2xl border bg-card p-4" aria-label="製品ごとの声の要約">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto font-display text-base">製品ごとの声（週の要約）</h2>
        <label className="flex items-center gap-1.5 text-sm">
          <span className="text-muted-foreground">製品</span>
          <select value={product} onChange={(e) => setProduct(e.target.value)} className="rounded-lg border bg-background px-2 py-1">
            {data.products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-1.5 text-sm">
          <span className="text-muted-foreground">週</span>
          <select value={week} onChange={(e) => setWeek(Number(e.target.value))} className="rounded-lg border bg-background px-2 py-1">
            {data.weeks.slice(0, SUMMARY_WEEKS).map((w) => (
              <option key={w.index} value={w.index}>
                {w.label}
                {w.index === 0 ? '（直近 7 日）' : ''}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="mt-3 grid gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold">{productName} の声</h3>
            <FeatureTag>AI_AGG</FeatureTag>
          </div>
          <div className="mt-2">
            {summary.isPending ? (
              <Working>この週の {productName} の問い合わせ（個人情報を伏せた本文）を AI_AGG で要約しています…</Working>
            ) : summary.error ? (
              <ErrorNote error={summary.error} onRetry={() => mutate({ week, product })} />
            ) : summary.data && summary.data.ticketCount === 0 ? (
              <EmptyNote title="この週の問い合わせはありません" />
            ) : summary.data ? (
              <div className="rounded-xl bg-primary-soft/50 p-3.5 text-sm leading-relaxed">
                <p className="mb-1 text-xs text-muted-foreground">{fmtNum(summary.data.ticketCount)} 件を要約</p>
                <SummaryText text={summary.data.summary} />
              </div>
            ) : null}
          </div>
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold">お客様の言葉（抜粋）</h3>
            <FeatureTag>AI_REDACT で伏せ字</FeatureTag>
          </div>
          {quotes.error ? (
            <ErrorNote className="mt-2" error={quotes.error} onRetry={() => quotes.refetch()} />
          ) : quotes.isLoading || !quotes.data ? (
            <LoadingLines className="mt-2" lines={3} />
          ) : quotes.data.quotes.length === 0 ? (
            <div className="mt-2">
              <EmptyNote title="この週の問い合わせはありません" />
            </div>
          ) : (
            <ul className="mt-2 space-y-2">
              {quotes.data.quotes.map((q) => (
                <li key={q.ticketId} className="rounded-xl border bg-bubble-customer p-3 text-sm">
                  <div className="mb-1 flex items-center gap-1.5">
                    <CategoryChip value={q.category} />
                    <SentimentChip value={q.sentiment} />
                    <span className="ml-auto text-[0.7rem] text-muted-foreground">{q.ticketId}</span>
                  </div>
                  <p className="line-clamp-3 leading-relaxed">「{q.text}」</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

/** AI_AGG text: a first sentence, then "- " bullet lines. */
export function SummaryText({ text }: { text: string }) {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const bullets = lines.filter((l) => /^[-・*]\s?/.test(l));
  const prose = lines.filter((l) => !/^[-・*]\s?/.test(l));
  return (
    <div className="space-y-2">
      {prose.map((p, i) => (
        <p key={i}>{i === 0 ? <SampleMark text={p.replace(/\*\*/g, '')} /> : p.replace(/\*\*/g, '')}</p>
      ))}
      {bullets.length > 0 && (
        <ul className="list-disc space-y-1 pl-5">
          {bullets.map((b, i) => (
            <li key={i}>{b.replace(/^[-・*]\s?/, '').replace(/\*\*/g, '')}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
