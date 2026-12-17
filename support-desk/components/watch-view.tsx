'use client';

import { useQuery } from '@tanstack/react-query';
import { Siren } from 'lucide-react';
import Link from 'next/link';

import { FeatureTag, SampleMark, SentimentChip, StatusChip } from '@/components/chips';
import { EmptyNote, ErrorNote, LoadingLines } from '@/components/states';
import { api } from '@/lib/client';
import { fmtDateTime, fmtNum, fmtShortDate } from '@/lib/format';
import type { WatchData } from '@/lib/types';
import { cn } from '@/lib/utils';

export function WatchView() {
  const { data, error, isLoading, refetch } = useQuery({ queryKey: ['watch'], queryFn: () => api<WatchData>('/api/watch') });
  if (error) return <ErrorNote error={error} onRetry={() => refetch()} />;
  if (isLoading || !data) return <LoadingLines lines={5} />;
  return (
    <div className="mx-auto max-w-[1180px]">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl">クレームの芽</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            直近 30 日に、7 日のうちに 3 回以上問い合わせ、否定的な声が 2 回以上あったお客様です（{fmtNum(data.customers.length)} 人）。早めに上席が連絡するかを決めます。
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <FeatureTag>AI_SENTIMENT</FeatureTag>
          <FeatureTag>AI_COMPLETE で気持ちを抽出</FeatureTag>
        </div>
      </div>
      {data.customers.length === 0 ? (
        <div className="mt-5">
          <EmptyNote title="該当するお客様はいません" />
        </div>
      ) : (
        <ul className="mt-5 grid gap-4 lg:grid-cols-2">
          {data.customers.map((c) => (
            <li key={c.customerId} className={cn('rounded-2xl border bg-card p-4', c.openTickets > 0 && 'border-amber/50')}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-1.5 font-display text-lg">
                    <Siren className={cn('h-4 w-4', c.openTickets > 0 ? 'text-coral' : 'text-muted-foreground')} aria-hidden />
                    {c.name} 様
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {c.customerId} · {c.products.join('、')}
                  </p>
                </div>
                <div className="text-right text-xs">
                  <p className="font-display text-xl tabular-nums">
                    7 日で {c.contacts}
                    <span className="text-sm"> 回</span>
                  </p>
                  <p className="text-muted-foreground">
                    否定的 {c.negative} 回 · 未解決 {c.openTickets} 件
                  </p>
                </div>
              </div>
              <ol className="mt-3 space-y-2 border-l-2 border-primary/25 pl-3">
                {c.tickets.map((t) => (
                  <li key={t.id} className="text-sm">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs tabular-nums text-muted-foreground">{fmtDateTime(t.createdAt)}</span>
                      <Link href={`/tickets/${t.id}/`} className="font-medium hover:text-primary">
                        {t.subject}
                      </Link>
                      <StatusChip value={t.status} />
                      <SentimentChip value={t.sentiment} />
                      {t.emotion && t.emotion !== 'ふつう' && <span className="chip bg-muted text-muted-foreground">{t.emotion}</span>}
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      <SampleMark text={t.summary} />
                    </p>
                  </li>
                ))}
              </ol>
              <p className="mt-2 text-xs text-muted-foreground">
                {fmtShortDate(c.firstAt)}〜{fmtShortDate(c.lastAt)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
