'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

import { CategoryChip, FeatureTag, StatusChip } from '@/components/chips';
import { EmptyNote, ErrorNote, LoadingLines } from '@/components/states';
import { api } from '@/lib/client';
import { fmtDateTime, fmtHours, fmtNum, fmtPct } from '@/lib/format';
import type { OpsData } from '@/lib/types';
import { cn } from '@/lib/utils';

const AXIS = { fontSize: 11, fill: 'var(--chart-axis)' };

export function OpsView() {
  const { data, error, isLoading, refetch } = useQuery({ queryKey: ['ops'], queryFn: () => api<OpsData>('/api/ops') });
  if (error) return <ErrorNote error={error} onRetry={() => refetch()} />;
  if (isLoading || !data) return <LoadingLines lines={6} />;
  const k = data.kpis;
  const weekly = [...data.weekly].map((w) => ({ ...w, csat: w.csat ?? undefined }));

  return (
    <div className="mx-auto max-w-[1180px]">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl">運用</h1>
          <p className="mt-1 text-sm text-muted-foreground">初回応答・解決までの時間・残件・満足度（CSAT）・SLA の超過を、週ごとに見ます。</p>
        </div>
        <FeatureTag>SQL（CORE.V_TICKETS）</FeatureTag>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Kpi label="対応待ち（いま）" value={`${fmtNum(k.openNow)} 件`} />
        <Kpi label="初回応答の期限超過（いま）" value={`${fmtNum(k.overdueNow)} 件`} tone={k.overdueNow > 0 ? 'coral' : undefined} />
        <Kpi label="初回応答の中央値（30 日）" value={fmtHours(k.medianFirstResponseH)} />
        <Kpi label="SLA 超過率（30 日）" value={fmtPct(k.slaBreachRate)} tone={k.slaBreachRate > 0.1 ? 'amber' : undefined} />
        <Kpi label="解決までの中央値（30 日）" value={fmtHours(k.medianResolutionH)} />
        <Kpi label={`CSAT（30 日・${fmtNum(k.csatResponses)} 件）`} value={`${k.csat.toFixed(2)} / 5`} />
      </div>

      <section className="mt-4 rounded-2xl border bg-card p-4" aria-label="週ごとの推移">
        <h2 className="font-display text-base">週ごとの推移（直近 12 週）</h2>
        <div className="mt-2 h-[280px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={weekly} margin={{ top: 8, right: 4, left: -14, bottom: 0 }}>
              <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
              <XAxis dataKey="label" tick={AXIS} interval="preserveStartEnd" minTickGap={18} tickLine={false} axisLine={false} />
              <YAxis yAxisId="n" tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} />
              <YAxis yAxisId="h" orientation="right" tick={AXIS} tickLine={false} axisLine={false} unit="h" />
              <Tooltip contentStyle={{ background: 'var(--popover)', border: '1px solid var(--border)', borderRadius: 12, fontSize: 12 }} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar yAxisId="n" dataKey="tickets" name="問い合わせ（件）" fill="var(--chart-1)" radius={[6, 6, 0, 0]} isAnimationActive={false} />
              <Bar yAxisId="n" dataKey="breaches" name="SLA 超過（件）" fill="var(--chart-2)" radius={[6, 6, 0, 0]} isAnimationActive={false} />
              <Line yAxisId="n" dataKey="backlog" name="週末の残件（件）" stroke="var(--chart-4)" strokeWidth={2.5} dot={false} isAnimationActive={false} />
              <Line yAxisId="h" dataKey="medianFrtH" name="初回応答の中央値（時間）" stroke="var(--chart-3)" strokeWidth={2.5} dot={{ r: 2 }} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </section>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border bg-card p-4" aria-label="チャネル別">
          <h2 className="font-display text-base">チャネル別（30 日）</h2>
          <table className="mt-2 w-full text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr className="border-b">
                <th className="py-1.5 text-left font-normal">チャネル</th>
                <th className="py-1.5 text-right font-normal">件数</th>
                <th className="py-1.5 text-right font-normal">初回応答</th>
                <th className="py-1.5 text-right font-normal">SLA 超過</th>
                <th className="py-1.5 text-right font-normal">CSAT</th>
              </tr>
            </thead>
            <tbody>
              {data.byChannel.map((c) => (
                <tr key={c.channel} className="border-b last:border-0">
                  <td className="py-1.5">{c.channel}</td>
                  <td className="py-1.5 text-right tabular-nums">{fmtNum(c.tickets)}</td>
                  <td className="py-1.5 text-right tabular-nums">{fmtHours(c.medianFrtH)}</td>
                  <td className="py-1.5 text-right tabular-nums">{fmtNum(c.breaches)}</td>
                  <td className="py-1.5 text-right tabular-nums">{c.csat === null ? '—' : c.csat.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-muted-foreground">SLA：初回応答まで、安全の疑いは 4 時間、チャットは 1 時間、ほかは 24 時間。</p>
        </section>
        <section className="rounded-2xl border bg-card p-4" aria-label="種類別">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base">種類別（30 日）</h2>
            <FeatureTag>AI_CLASSIFY</FeatureTag>
          </div>
          <table className="mt-2 w-full text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr className="border-b">
                <th className="py-1.5 text-left font-normal">種類</th>
                <th className="py-1.5 text-right font-normal">件数</th>
                <th className="py-1.5 text-right font-normal">解決まで</th>
                <th className="py-1.5 text-right font-normal">CSAT</th>
              </tr>
            </thead>
            <tbody>
              {data.byCategory.map((c) => (
                <tr key={c.category} className="border-b last:border-0">
                  <td className="py-1.5">
                    <CategoryChip value={c.category} />
                  </td>
                  <td className="py-1.5 text-right tabular-nums">{fmtNum(c.tickets)}</td>
                  <td className="py-1.5 text-right tabular-nums">{c.medianResolutionH > 0 ? fmtHours(c.medianResolutionH) : '—'}</td>
                  <td className={cn('py-1.5 text-right tabular-nums', c.csat !== null && c.csat < 3 && 'text-coral')}>{c.csat === null ? '—' : c.csat.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>

      <section className="mt-4 rounded-2xl border bg-card p-4" aria-label="SLA を超えた問い合わせ">
        <h2 className="font-display text-base">SLA を超えた問い合わせ（直近 14 日）</h2>
        {data.breaches.length === 0 ? (
          <div className="mt-2">
            <EmptyNote title="ありません" />
          </div>
        ) : (
          <ul className="mt-2 divide-y text-sm">
            {data.breaches.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                <Link href={`/tickets/${b.id}/`} className="text-xs text-primary underline underline-offset-2">
                  {b.id}
                </Link>
                <span className="min-w-0 flex-1 truncate">{b.subject}</span>
                <span className="text-xs text-muted-foreground">
                  {b.channel} · 受付 {fmtDateTime(b.createdAt)} · 期限 {b.slaHours} 時間
                </span>
                <span className="chip bg-coral-soft text-coral tabular-nums">{fmtHours(b.hoursLate)} 超過{b.firstResponseAt ? '' : '（未応答）'}</span>
                <StatusChip value={b.status} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Kpi({ label, value, tone }: { label: string; value: string; tone?: 'coral' | 'amber' }) {
  return (
    <div className={cn('rounded-2xl border bg-card p-3.5', tone === 'coral' && 'border-coral/40 bg-coral-soft/40', tone === 'amber' && 'border-amber/40 bg-amber-soft/40')}>
      <p className="text-[0.72rem] text-muted-foreground">{label}</p>
      <p className={cn('mt-1 font-display text-2xl tabular-nums', tone === 'coral' && 'text-coral')}>{value}</p>
    </div>
  );
}
