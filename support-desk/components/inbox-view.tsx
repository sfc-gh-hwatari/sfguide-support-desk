'use client';

import { useQuery } from '@tanstack/react-query';
import { Flame, MessageCircle, Repeat, ShieldAlert, Timer } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';

import { CategoryChip, FeatureTag, SampleMark, SentimentChip, SlaChip, StatusChip } from '@/components/chips';
import { EmptyNote, ErrorNote, LoadingLines } from '@/components/states';
import { api } from '@/lib/client';
import { COMPANY } from '@/lib/constants';
import { fmtAgo, fmtDuration, fmtLongDateTime, fmtNum } from '@/lib/format';
import { CATEGORIES, type InboxData, type Status, type TicketRow } from '@/lib/types';
import { cn } from '@/lib/utils';

type Focus = 'all' | 'safety' | 'overdue' | 'repeat' | 'mine';

export function slaText(t: TicketRow): string {
  if (t.slaState === '応答済み') return '初回応答済み';
  if (t.slaState === '超過') return `期限超過 ${fmtDuration(-t.minutesLeft)}`;
  return `残り ${fmtDuration(t.minutesLeft)}`;
}

const PRIORITY_BAR: Record<TicketRow['priority'], string> = {
  1: 'bg-coral',
  2: 'bg-coral/60',
  3: 'bg-amber',
  4: 'bg-primary/25',
};

export function InboxView() {
  const { data, error, isLoading, refetch } = useQuery({ queryKey: ['inbox'], queryFn: () => api<InboxData>('/api/inbox') });
  const [status, setStatus] = useState<Status | 'open'>('open');
  const [focus, setFocus] = useState<Focus>('all');
  const [category, setCategory] = useState<string>('');
  const [product, setProduct] = useState<string>('');

  const tickets = data?.tickets ?? [];
  const products = useMemo(() => [...new Map(tickets.map((t) => [t.productId, t.productName])).entries()].sort(), [tickets]);
  const shown = tickets.filter(
    (t) =>
      (status === 'open' ? t.status !== '保留' : t.status === status) &&
      (focus === 'all' ||
        (focus === 'safety' && t.safety) ||
        (focus === 'overdue' && t.slaState === '超過') ||
        (focus === 'repeat' && t.recentContacts >= 3) ||
        (focus === 'mine' && t.assigneeId === data?.viewer.id)) &&
      (!category || t.category === category) &&
      (!product || t.productId === product),
  );
  const safety = tickets.filter((t) => t.safety && t.status !== '解決').length;
  const overdue = tickets.filter((t) => t.slaState === '超過').length;
  const repeat = tickets.filter((t) => t.recentContacts >= 3).length;
  const mine = tickets.filter((t) => t.assigneeId === data?.viewer.id).length;

  return (
    <div className="mx-auto max-w-[1180px]">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl">受信箱</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {COMPANY} · {data ? `${fmtLongDateTime(data.asOf)} 時点` : '読み込み中'}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <FeatureTag>AI_CLASSIFY で種類</FeatureTag>
          <FeatureTag>AI_SENTIMENT で感情</FeatureTag>
          <FeatureTag>AI_FILTER で安全の疑い</FeatureTag>
          <FeatureTag>AI_COMPLETE で要約</FeatureTag>
        </div>
      </div>

      {error ? (
        <ErrorNote className="mt-6" error={error} onRetry={() => refetch()} />
      ) : isLoading || !data ? (
        <LoadingLines className="mt-6" lines={6} />
      ) : (
        <>
          <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
            {(['新規', '対応中', '保留', '解決'] as Status[]).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatus(s === '解決' ? status : s)}
                disabled={s === '解決'}
                className={cn(
                  'rounded-2xl border bg-card p-4 text-left transition-shadow disabled:cursor-default',
                  status === s ? 'border-primary shadow-[0_0_0_1px_var(--primary)]' : 'hover:shadow-sm',
                )}
              >
                <p className="text-xs text-muted-foreground">{s === '解決' ? '解決（直近 7 日）' : s}</p>
                <p className="mt-1 font-display text-3xl tabular-nums">{fmtNum(data.counts[s])}</p>
              </button>
            ))}
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <FocusButton active={focus === 'all' && status === 'open'} onClick={() => { setFocus('all'); setStatus('open'); }} icon={MessageCircle} label="対応待ち（新規・対応中）" n={tickets.filter((t) => t.status !== '保留').length} />
            <FocusButton active={focus === 'safety'} tone="coral" onClick={() => setFocus(focus === 'safety' ? 'all' : 'safety')} icon={ShieldAlert} label="安全の疑い" n={safety} />
            <FocusButton active={focus === 'overdue'} tone="coral" onClick={() => setFocus(focus === 'overdue' ? 'all' : 'overdue')} icon={Timer} label="初回応答の期限超過" n={overdue} />
            <FocusButton active={focus === 'repeat'} tone="amber" onClick={() => setFocus(focus === 'repeat' ? 'all' : 'repeat')} icon={Repeat} label="7 日で 3 回以上" n={repeat} />
            <FocusButton active={focus === 'mine'} onClick={() => setFocus(focus === 'mine' ? 'all' : 'mine')} icon={Flame} label="自分の担当" n={mine} />
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <label className="flex items-center gap-1.5">
              <span className="text-muted-foreground">種類</span>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="rounded-lg border bg-card px-2 py-1">
                <option value="">すべて</option>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-1.5">
              <span className="text-muted-foreground">製品</span>
              <select value={product} onChange={(e) => setProduct(e.target.value)} className="max-w-[12rem] rounded-lg border bg-card px-2 py-1">
                <option value="">すべて</option>
                {products.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            {status !== 'open' && (
              <button type="button" className="text-xs text-primary underline underline-offset-2" onClick={() => setStatus('open')}>
                状態の絞り込みを外す
              </button>
            )}
            <span className="ml-auto text-xs text-muted-foreground">
              {fmtNum(shown.length)} 件 · 並び順：安全 → 期限超過 → 期限が近い・強い不満 → 受付順
            </span>
          </div>

          <ul className="mt-3 space-y-2">
            {shown.length === 0 && <EmptyNote title="条件に合う問い合わせはありません">絞り込みを変えてください。</EmptyNote>}
            {shown.map((t) => (
              <li key={t.id}>
                <TicketCard t={t} asOf={data.asOf} />
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function FocusButton({ active, onClick, icon: Icon, label, n, tone }: { active: boolean; onClick: () => void; icon: typeof Flame; label: string; n: number; tone?: 'coral' | 'amber' }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition-colors',
        active ? 'border-primary bg-primary text-primary-foreground' : 'bg-card hover:bg-muted',
        !active && tone === 'coral' && n > 0 && 'border-coral/50 text-coral',
        !active && tone === 'amber' && n > 0 && 'border-amber/50 text-amber',
      )}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {label}
      <span className="tabular-nums font-semibold">{fmtNum(n)}</span>
    </button>
  );
}

function TicketCard({ t, asOf }: { t: TicketRow; asOf: string }) {
  return (
    <Link href={`/tickets/${t.id}/`} className="group flex overflow-hidden rounded-2xl border bg-card transition-shadow hover:shadow-md">
      <span className={cn('w-1.5 shrink-0', PRIORITY_BAR[t.priority])} aria-hidden />
      <div className="min-w-0 flex-1 p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {t.safety && (
            <span className="chip bg-coral text-white dark:text-[#13122a]">
              <ShieldAlert className="h-3 w-3" aria-hidden />
              安全の疑い・エスカレーション
            </span>
          )}
          <StatusChip value={t.status} />
          <CategoryChip value={t.category} />
          <SentimentChip value={t.sentiment} />
          {t.recentContacts >= 3 && <span className="chip bg-amber-soft text-amber">7 日で {t.recentContacts} 回目</span>}
          <span className="ml-auto text-xs text-muted-foreground">
            {t.id} · {t.channel} · {fmtAgo(t.createdAt, asOf)}
          </span>
        </div>
        <p className="mt-2 font-medium group-hover:text-primary">{t.subject}</p>
        <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">
          <SampleMark text={t.summary} />
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span>{t.productName}</span>
          <span>お客様：{t.customerName} 様</span>
          <span>担当：{t.assigneeName ?? '未割り当て'}</span>
          {t.priorityReason && <span className="font-medium text-foreground/80">優先の理由：{t.priorityReason}</span>}
          <span className="ml-auto">
            <SlaChip state={t.slaState}>{slaText(t)}</SlaChip>
          </span>
        </div>
      </div>
    </Link>
  );
}
