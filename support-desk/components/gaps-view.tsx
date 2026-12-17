'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, FilePlus2, FileWarning, Save, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { FeatureTag, SampleMark, StatusChip } from '@/components/chips';
import { EmptyNote, ErrorNote, LoadingLines, Working } from '@/components/states';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/client';
import { fmtDate, fmtDateTime, fmtNum, fmtPct, fmtShortDate } from '@/lib/format';
import type { FaqDraft, GapsData, GapTopic } from '@/lib/types';
import { cn } from '@/lib/utils';

// Topics with fewer tickets are folded away (AI groupings of 3 tickets are often noise).
const MAIN_MIN_TICKETS = 4;

export function GapsView() {
  const { data, error, isLoading, refetch } = useQuery({ queryKey: ['gaps'], queryFn: () => api<GapsData>('/api/gaps') });
  const [showSmall, setShowSmall] = useState(false);
  if (error) return <ErrorNote error={error} onRetry={() => refetch()} />;
  if (isLoading || !data) return <LoadingLines lines={6} />;
  const main = data.topics.filter((t) => t.ticketCount >= MAIN_MIN_TICKETS);
  const small = data.topics.filter((t) => t.ticketCount < MAIN_MIN_TICKETS);

  return (
    <div className="mx-auto max-w-[1180px]">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl">ナレッジのすき間</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            直近 90 日の問い合わせ {fmtNum(data.judged)} 件のうち、今の記事では答えきれないと AI が判定したのは {fmtNum(data.candidates)} 件（{fmtPct(data.candidates / Math.max(1, data.judged))}）です。
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <FeatureTag>AI_EMBED で近い記事</FeatureTag>
          <FeatureTag>AI_FILTER で答えられるか</FeatureTag>
          <FeatureTag>AI_COMPLETE で話題にまとめる</FeatureTag>
        </div>
      </div>

      <div className="mt-5 grid gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <section aria-label="答えきれない話題" className="min-w-0">
          <h2 className="font-display text-base">答えきれない話題</h2>
          <ul className="mt-2 space-y-3">
            {main.length === 0 && <EmptyNote title="答えきれない話題はありません" />}
            {main.map((t) => (
              <li key={t.id}>
                <TopicCard topic={t} saved={data.drafts.find((d) => d.topicId === t.id)?.savedAt ?? null} />
              </li>
            ))}
          </ul>
          {small.length > 0 && (
            <div className="mt-3">
              <button type="button" className="text-sm text-primary underline underline-offset-2" onClick={() => setShowSmall(!showSmall)}>
                {showSmall ? '件数の少ない話題を閉じる' : `件数の少ない話題（${small.length} 件）を見る`}
              </button>
              {showSmall && (
                <ul className="mt-2 space-y-3">
                  {small.map((t) => (
                    <li key={t.id}>
                      <TopicCard topic={t} saved={data.drafts.find((d) => d.topicId === t.id)?.savedAt ?? null} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>

        <div className="min-w-0 space-y-4">
          <section className="rounded-2xl border bg-card p-4" aria-label="見直したい記事">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-1.5 font-display text-base">
                <FileWarning className="h-4 w-4 text-amber" aria-hidden />
                見直したい記事
              </h2>
              <FeatureTag>AI_COMPLETE</FeatureTag>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">最近の問い合わせが、記事の画面名や手順と食い違っていると AI が判定した記事です。</p>
            <ul className="mt-3 space-y-2.5">
              {data.reviews.length === 0 && <EmptyNote title="見直しの候補はありません" />}
              {data.reviews.map((r) => (
                <li key={r.articleId} className="rounded-xl border p-3">
                  <Link href={`/knowledge/${r.articleId}/`} className="text-sm font-medium hover:text-primary">
                    <span className="mr-1 text-xs text-muted-foreground">{r.articleId}</span>
                    {r.title}
                  </Link>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {r.productName} · 最終更新 {fmtDate(r.updatedOn)} · 最近の問い合わせ {fmtNum(r.recentTickets)} 件
                  </p>
                  <p className="mt-1.5 text-sm leading-relaxed">
                    <SampleMark text={r.reason} />
                  </p>
                  {r.evidence.length > 0 && (
                    <p className="mt-1.5 flex flex-wrap gap-1.5 text-xs">
                      <span className="text-muted-foreground">根拠</span>
                      {r.evidence.map((e) => (
                        <Link key={e.ticketId} href={`/tickets/${e.ticketId}/`} className="text-primary underline underline-offset-2">
                          {e.ticketId}
                        </Link>
                      ))}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-2xl border bg-card p-4" aria-label="保存した下書き">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base">保存した下書き</h2>
              <span className="text-[0.7rem] text-muted-foreground">KB.ARTICLE_DRAFTS</span>
            </div>
            {data.drafts.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">まだありません。話題の「FAQ の下書きを作る」から保存できます。</p>
            ) : (
              <ul className="mt-2 space-y-1.5 text-sm">
                {data.drafts.map((d) => (
                  <li key={d.draftId} className="flex flex-wrap items-baseline gap-x-2">
                    <span className="text-xs text-muted-foreground">{d.topicId}</span>
                    <span className="min-w-0 flex-1">{d.title}</span>
                    <span className="text-xs text-muted-foreground">{fmtDateTime(d.savedAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function TopicCard({ topic: t, saved }: { topic: GapTopic; saved: string | null }) {
  const qc = useQueryClient();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const draft = useMutation({
    mutationFn: () => api<FaqDraft>(`/api/gaps/${t.id}/draft`, { method: 'POST', body: {} }),
    onSuccess: (d) => {
      setTitle(d.title);
      setBody(d.body);
    },
  });
  const save = useMutation({
    mutationFn: () => api<{ ok: true; savedAt: string }>(`/api/gaps/${t.id}/save`, { method: 'POST', body: { title, body, basedOn: draft.data?.basedOn ?? null } }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['gaps'] }),
  });
  const update = t.suggestion === '記事の更新';
  return (
    <article className="rounded-2xl border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">
            {t.id} · {t.productName}
          </p>
          <h3 className="mt-0.5 font-display text-lg">{t.title}</h3>
        </div>
        <div className="text-right">
          <p className="font-display text-2xl tabular-nums">
            {fmtNum(t.ticketCount)}
            <span className="ml-0.5 text-sm">件</span>
          </p>
          <p className={cn('text-xs', t.last14d > 0 ? 'text-coral' : 'text-muted-foreground')}>直近 14 日 {fmtNum(t.last14d)} 件</p>
        </div>
      </div>
      <p className="mt-1.5 text-sm leading-relaxed text-foreground/85">
        <SampleMark text={t.description} />
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
        <span className={cn('chip', update ? 'bg-amber-soft text-amber' : 'bg-primary-soft text-primary')}>
          {update ? <BookOpen className="h-3 w-3" aria-hidden /> : <FilePlus2 className="h-3 w-3" aria-hidden />}
          提案：{update ? `${t.nearestArticle?.id} の更新` : '新しい記事'}
        </span>
        {t.nearestArticle && (
          <span className="text-muted-foreground">
            いちばん近い記事：
            <Link href={`/knowledge/${t.nearestArticle.id}/`} className="text-primary underline underline-offset-2">
              {t.nearestArticle.id} {t.nearestArticle.title}
            </Link>
            （近さ {t.avgSimilarity.toFixed(2)}）
          </span>
        )}
        <span className="text-muted-foreground">
          {fmtShortDate(t.firstSeen)}〜{fmtShortDate(t.lastSeen)}
        </span>
      </div>
      {t.examples.length > 0 && (
        <ul className="mt-3 space-y-1 rounded-xl bg-muted/60 p-2.5 text-sm">
          {t.examples.map((e) => (
            <li key={e.ticketId} className="flex flex-wrap items-baseline gap-x-2">
              <Link href={`/tickets/${e.ticketId}/`} className="text-xs text-primary underline underline-offset-2">
                {e.ticketId}
              </Link>
              <span className="min-w-0 flex-1 truncate">
                <SampleMark text={e.summary || e.subject} />
              </span>
              <StatusChip value={e.status} />
            </li>
          ))}
        </ul>
      )}

      <div className="mt-3">
        {!draft.data && !draft.isPending && (
          <Button size="sm" onClick={() => draft.mutate()}>
            <Sparkles className="h-3.5 w-3.5" aria-hidden />
            {update ? '改訂案を作る' : 'FAQ の下書きを作る'}
          </Button>
        )}
        {draft.isPending && <Working>話題の問い合わせの要約{update ? 'と既存の記事' : ''}を AI_COMPLETE に渡して、FAQ の下書きを書いています…</Working>}
        {draft.error && <ErrorNote error={draft.error} onRetry={() => draft.mutate()} />}
        {draft.data && (
          <div className="space-y-2 rounded-xl border border-primary/30 bg-primary-soft/30 p-3">
            <label className="block text-xs text-muted-foreground">
              見出し
              <input value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1 w-full rounded-lg border bg-background px-2.5 py-1.5 text-sm text-foreground" />
            </label>
            <label className="block text-xs text-muted-foreground">
              本文
              <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={9} className="mt-1 w-full resize-y rounded-lg border bg-background p-2.5 text-sm leading-relaxed text-foreground" />
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" disabled={save.isPending || !title.trim() || !body.trim()} onClick={() => save.mutate()}>
                <Save className="h-3.5 w-3.5" aria-hidden />
                下書きとして保存
              </Button>
              {(save.data || saved) && <span className="chip bg-teal-soft text-teal">保存しました{save.data ? `（${fmtDateTime(save.data.savedAt)}）` : ''}</span>}
              {save.error && <span className="text-xs text-coral">{save.error instanceof Error ? save.error.message : '保存に失敗しました。'}</span>}
            </div>
          </div>
        )}
      </div>
    </article>
  );
}
