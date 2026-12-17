'use client';

import { Snowflake } from 'lucide-react';
import type React from 'react';

import { SENTIMENT_JA } from '@/lib/format';
import type { Sentiment, SlaState, Status } from '@/lib/types';
import { cn } from '@/lib/utils';

const CATEGORY_TONE: Record<string, string> = {
  使い方: 'bg-[#e7effc] text-[#2b5fa8] dark:bg-[#1d2c48] dark:text-[#9cc2f5]',
  '不具合・故障': 'bg-primary-soft text-primary',
  '修理・保証': 'bg-[#f1e8fb] text-[#7a45b5] dark:bg-[#2f2148] dark:text-[#cfa9f5]',
  '配送・返品': 'bg-amber-soft text-amber',
  '定期便・契約': 'bg-[#e6f3ea] text-[#2f7a45] dark:bg-[#1d3527] dark:text-[#93d6a6]',
  安全: 'bg-coral text-white dark:text-[#13122a]',
  'ご意見・ご要望': 'bg-muted text-muted-foreground',
  お礼: 'bg-teal-soft text-teal',
};

export function CategoryChip({ value }: { value: string }) {
  return <span className={cn('chip', CATEGORY_TONE[value] ?? 'bg-muted text-muted-foreground')}>{value}</span>;
}

const SENTIMENT_TONE: Record<Sentiment, string> = {
  negative: 'bg-coral-soft text-coral',
  mixed: 'bg-amber-soft text-amber',
  neutral: 'bg-muted text-muted-foreground',
  positive: 'bg-teal-soft text-teal',
  unknown: 'bg-muted text-muted-foreground',
};

export function SentimentChip({ value }: { value: Sentiment }) {
  return <span className={cn('chip', SENTIMENT_TONE[value])}>{SENTIMENT_JA[value] ?? '判定なし'}</span>;
}

export function StatusChip({ value }: { value: Status }) {
  const tone =
    value === '新規'
      ? 'bg-primary text-primary-foreground'
      : value === '対応中'
        ? 'bg-primary-soft text-primary'
        : value === '保留'
          ? 'bg-amber-soft text-amber'
          : 'bg-teal-soft text-teal';
  return <span className={cn('chip', tone)}>{value}</span>;
}

export function SlaChip({ state, children }: { state: SlaState; children: React.ReactNode }) {
  const tone =
    state === '超過'
      ? 'bg-coral text-white dark:text-[#13122a]'
      : state === '残りわずか'
        ? 'bg-amber-soft text-amber'
        : state === '期限内'
          ? 'bg-muted text-muted-foreground'
          : 'bg-teal-soft text-teal';
  return <span className={cn('chip tabular-nums', tone)}>{children}</span>;
}

/** Where Snowflake does the work, e.g. 「AI_CLASSIFY で分類」 */
export function FeatureTag({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-md border border-primary/25 bg-card px-1.5 py-0.5 text-[0.68rem] font-medium text-primary', className)}>
      <Snowflake className="h-3 w-3" aria-hidden />
      {children}
    </span>
  );
}

export function SampleMark({ text }: { text: string }) {
  // AI text recorded from the Live app starts with 【サンプル】 in the sample build: show it as a badge.
  if (!text.startsWith('【サンプル】')) return <>{text}</>;
  return (
    <>
      <span className="mr-1 rounded bg-amber-soft px-1 py-0.5 text-[0.7rem] font-bold text-amber">【サンプル】</span>
      {text.slice('【サンプル】'.length)}
    </>
  );
}
