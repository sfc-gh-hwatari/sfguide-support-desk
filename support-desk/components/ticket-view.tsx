'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, BookOpen, Check, CornerUpLeft, Pause, ShieldAlert, Sparkles, UserCheck } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { CategoryChip, FeatureTag, SampleMark, SentimentChip, SlaChip, StatusChip } from '@/components/chips';
import { slaText } from '@/components/inbox-view';
import { EmptyNote, ErrorNote, LoadingLines, Working } from '@/components/states';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/client';
import { fmtDate, fmtDateTime, fmtShortDate } from '@/lib/format';
import { SAMPLE_MODE } from '@/lib/hosted';
import type { ActionResult, AnswerDraft, KnowledgeHits, TicketDetail } from '@/lib/types';
import { cn } from '@/lib/utils';

const SEND_LABEL = SAMPLE_MODE ? '送信（サンプルでは保存のみ）' : '送信（返信として記録）';

export function TicketView({ ticketId }: { ticketId: string }) {
  const qc = useQueryClient();
  const detail = useQuery({ queryKey: ['ticket', ticketId], queryFn: () => api<TicketDetail>(`/api/tickets/${ticketId}`) });
  const knowledge = useQuery({ queryKey: ['ticket-knowledge', ticketId], queryFn: () => api<KnowledgeHits>(`/api/tickets/${ticketId}/knowledge`) });
  const [draftText, setDraftText] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const draft = useMutation({
    mutationFn: () => api<AnswerDraft>(`/api/tickets/${ticketId}/draft`, { method: 'POST', body: {} }),
    onSuccess: (d) => setDraftText(d.draft),
  });
  const act = useMutation({
    mutationFn: (body: { action: string; body?: string; assigneeId?: string }) => api<ActionResult>(`/api/tickets/${ticketId}/actions`, { method: 'POST', body }),
    onSuccess: (r, v) => {
      setNotice(
        v.action === 'REPLY'
          ? `返信を記録しました（状態：${r.status}）。`
          : v.action === 'ESCALATE'
            ? `製品担当にエスカレーションしました（担当：${r.assigneeName ?? '製品担当'}）。`
            : v.action === 'ASSIGN'
              ? `担当を ${r.assigneeName ?? ''} にしました。`
              : `状態を「${r.status}」にしました。`,
      );
      if (v.action === 'REPLY') setDraftText('');
      void qc.invalidateQueries({ queryKey: ['ticket', ticketId] });
      void qc.invalidateQueries({ queryKey: ['inbox'] });
    },
  });
  useEffect(() => setNotice(null), [ticketId]);

  if (detail.error) return <ErrorNote error={detail.error} onRetry={() => detail.refetch()} />;
  if (detail.isLoading || !detail.data) return <LoadingLines lines={6} />;
  const { ticket: t, thread, customer } = detail.data;
  const resolved = t.status === '解決';

  return (
    <div className="mx-auto max-w-[1320px]">
      <Link href="/" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary">
        <ArrowLeft className="h-4 w-4" aria-hidden />
        受信箱
      </Link>
      <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            {t.safety && (
              <span className="chip bg-coral text-white dark:text-[#13122a]">
                <ShieldAlert className="h-3 w-3" aria-hidden />
                安全の疑い（AI_FILTER）・エスカレーション
              </span>
            )}
            <StatusChip value={t.status} />
            <CategoryChip value={t.category} />
            <SentimentChip value={t.sentiment} />
            {!resolved && <SlaChip state={t.slaState}>{slaText(t)}</SlaChip>}
          </div>
          <h1 className="mt-2 font-display text-xl sm:text-2xl">{t.subject}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t.id} · {t.productName} · {t.channel} · 受付 {fmtDateTime(t.createdAt)} · 担当 {t.assigneeName ?? '未割り当て'}
          </p>
        </div>
        {!resolved && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" disabled={act.isPending} onClick={() => act.mutate({ action: 'ASSIGN', assigneeId: 'A01' })}>
              <UserCheck className="h-3.5 w-3.5" aria-hidden />
              自分の担当にする
            </Button>
            <Button size="sm" variant="outline" disabled={act.isPending} onClick={() => act.mutate({ action: 'ESCALATE' })} className="border-coral/50 text-coral hover:bg-coral-soft">
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden />
              製品担当へエスカレーション
            </Button>
            <Button size="sm" variant="outline" disabled={act.isPending} onClick={() => act.mutate({ action: 'HOLD' })}>
              <Pause className="h-3.5 w-3.5" aria-hidden />
              保留
            </Button>
            <Button size="sm" disabled={act.isPending} onClick={() => act.mutate({ action: 'RESOLVE' })} className="bg-teal text-white hover:bg-teal/90 dark:text-[#13122a]">
              <Check className="h-3.5 w-3.5" aria-hidden />
              解決にする
            </Button>
          </div>
        )}
      </div>
      {notice && <p className="mt-3 rounded-xl bg-teal-soft px-4 py-2 text-sm text-teal">{notice}</p>}
      {act.error && <ErrorNote className="mt-3" error={act.error} />}

      <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)_minmax(0,1.1fr)]">
        {/* 1. thread */}
        <section className="min-w-0 rounded-2xl border bg-card p-4" aria-label="やりとり">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base">やりとり</h2>
            <FeatureTag>AI_REDACT で個人情報を伏せて表示</FeatureTag>
          </div>
          <ol className="mt-3 space-y-3">
            {thread.map((m) => (
              <li key={m.id} className={cn('flex', m.sender === 'agent' ? 'justify-end' : 'justify-start')}>
                <div className={cn('max-w-[92%] rounded-2xl border px-3.5 py-2.5 text-sm shadow-sm', m.sender === 'agent' ? 'rounded-br-md bg-bubble-agent' : 'rounded-bl-md bg-bubble-customer')}>
                  <p className="mb-1 text-[0.7rem] text-muted-foreground">
                    {m.sender === 'agent' ? (m.fromApp ? '相談室（このアプリから送信）' : '相談室') : 'お客様'} · {fmtDateTime(m.sentAt)}
                  </p>
                  <p className="whitespace-pre-wrap break-words leading-relaxed">{m.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* 2. AI insights + customer */}
        <div className="min-w-0 space-y-4">
          <section className="rounded-2xl border bg-card p-4" aria-label="AI の要約と抽出">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base">AI の要約と抽出</h2>
              <FeatureTag>AI_COMPLETE（JSON 出力）</FeatureTag>
            </div>
            <p className="mt-2 text-sm leading-relaxed">
              <SampleMark text={t.summary} />
            </p>
            <dl className="mt-3 grid grid-cols-[5.5rem_1fr] gap-x-2 gap-y-1.5 text-sm">
              <dt className="text-muted-foreground">話題</dt>
              <dd>{t.topic || '—'}</dd>
              <dt className="text-muted-foreground">型番</dt>
              <dd>{t.modelText || '—'}</dd>
              <dt className="text-muted-foreground">症状</dt>
              <dd>{t.symptom || '—'}</dd>
              <dt className="text-muted-foreground">いつから</dt>
              <dd>{t.since === '<UNKNOWN>' ? '不明' : t.since || '—'}</dd>
              <dt className="text-muted-foreground">求めること</dt>
              <dd>{t.request || '—'}</dd>
              <dt className="text-muted-foreground">気持ち</dt>
              <dd>{t.emotion}</dd>
            </dl>
          </section>

          <section className="rounded-2xl border bg-card p-4" aria-label="お客様">
            <h2 className="font-display text-base">{customer.name} 様</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {customer.id} · {customer.email} · 登録 {fmtDate(customer.since)}
            </p>
            {t.recentContacts >= 3 && <p className="mt-2 rounded-lg bg-amber-soft px-2.5 py-1.5 text-xs text-amber">直近 7 日で {t.recentContacts} 回の問い合わせ（クレームの芽）</p>}
            <h3 className="mt-3 text-xs font-semibold text-muted-foreground">購入・登録</h3>
            <ul className="mt-1 space-y-1 text-sm">
              {customer.orders.length === 0 && <li className="text-muted-foreground">登録はありません</li>}
              {customer.orders.map((o) => {
                const inWarranty = o.warrantyUntil ? o.warrantyUntil >= detail.data.asOf.slice(0, 10) : null;
                return (
                  <li key={o.id} className="flex flex-wrap items-baseline gap-x-2">
                    <span>{o.productName}</span>
                    <span className="text-xs text-muted-foreground">
                      {fmtShortDate(o.purchasedAt)} · {o.channel}
                      {o.cycle && ` · ${o.cycle}ごと`}
                    </span>
                    {inWarranty !== null && (
                      <span className={cn('chip', inWarranty ? 'bg-teal-soft text-teal' : 'bg-muted text-muted-foreground')}>
                        {inWarranty ? `保証 ${fmtShortDate(o.warrantyUntil)} まで${o.extended ? '（延長）' : ''}` : '保証期間外'}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
            <h3 className="mt-3 text-xs font-semibold text-muted-foreground">ほかの問い合わせ</h3>
            <ul className="mt-1 space-y-1 text-sm">
              {customer.tickets.length === 0 && <li className="text-muted-foreground">ありません</li>}
              {customer.tickets.map((p) => (
                <li key={p.id} className="flex flex-wrap items-baseline gap-x-2">
                  <span className="text-xs tabular-nums text-muted-foreground">{fmtShortDate(p.createdAt)}</span>
                  <span>{p.subject}</span>
                  <StatusChip value={p.status} />
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* 3. draft (the operator's main task, shown first) + knowledge */}
        <div className="flex min-w-0 flex-col gap-4">
          <section className="rounded-2xl border bg-card p-4" aria-label="関連ナレッジ">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base">関連ナレッジ</h2>
              <FeatureTag>Cortex Search</FeatureTag>
            </div>
            {knowledge.error ? (
              <ErrorNote className="mt-3" error={knowledge.error} onRetry={() => knowledge.refetch()} />
            ) : knowledge.isLoading || !knowledge.data ? (
              <LoadingLines className="mt-3" lines={3} />
            ) : knowledge.data.hits.length === 0 ? (
              <div className="mt-3">
                <EmptyNote title="近い記事が見つかりません" />
              </div>
            ) : (
              <ul className="mt-3 space-y-2">
                {knowledge.data.hits.map((h) => (
                  <li key={h.id} className="rounded-xl border p-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <Link href={`/knowledge/${h.id}/`} className="text-sm font-medium hover:text-primary">
                        <span className="mr-1 text-xs text-muted-foreground">{h.id}</span>
                        {h.title}
                      </Link>
                      {h.score !== null && <ScoreBar score={h.score} />}
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{h.snippet}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="order-first rounded-2xl border border-primary/30 bg-card p-4" aria-label="回答案">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base">回答案</h2>
              <FeatureTag>AI_COMPLETE（claude-sonnet-4-5）</FeatureTag>
            </div>
            {resolved ? (
              <p className="mt-3 text-sm text-muted-foreground">この問い合わせは解決済みです。回答案は、対応中の問い合わせで作れます。</p>
            ) : null}
            {!resolved && !draft.data && !draft.isPending && (
              <div className="mt-3">
                <p className="text-sm text-muted-foreground">関連ナレッジ（下）の上位の記事と、やりとり・購入履歴をもとに、記事番号を示した返信の下書きを作ります。</p>
                <Button className="mt-3" onClick={() => draft.mutate()}>
                  <Sparkles className="h-4 w-4" aria-hidden />
                  回答案を作る
                </Button>
              </div>
            )}
            {draft.isPending && (
              <div className="mt-3">
                <Working>Cortex Search の上位の記事・やりとり・購入履歴を AI_COMPLETE に渡して、下書きを書いています…</Working>
              </div>
            )}
            {draft.error && <ErrorNote className="mt-3" error={draft.error} onRetry={() => draft.mutate()} />}
            {draft.data && (
              <div className="mt-3 space-y-3">
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="text-muted-foreground">方針</span>
                  <span className="chip bg-primary-soft text-primary">{draft.data.tone || '—'}</span>
                  <span className="text-muted-foreground">根拠</span>
                  {draft.data.citedArticleIds.length === 0 && <span className="chip bg-coral-soft text-coral">記事なし</span>}
                  {draft.data.citedArticleIds.map((id) => (
                    <Link key={id} href={`/knowledge/${id}/`} className="chip bg-card text-primary ring-1 ring-primary/30 hover:bg-primary-soft">
                      <BookOpen className="h-3 w-3" aria-hidden />
                      {id}
                    </Link>
                  ))}
                </div>
                <label className="block">
                  <span className="sr-only">返信の本文</span>
                  <textarea
                    value={draftText}
                    onChange={(e) => setDraftText(e.target.value)}
                    rows={10}
                    className="w-full resize-y rounded-xl border bg-background p-3 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </label>
                {draft.data.missingInfo.length > 0 && (
                  <div className="rounded-xl bg-amber-soft p-3 text-sm">
                    <p className="text-xs font-semibold text-amber">送る前に確かめること</p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-5">
                      {draft.data.missingInfo.map((m, i) => (
                        <li key={i}>{m}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  <Button disabled={resolved || act.isPending || !draftText.trim()} onClick={() => act.mutate({ action: 'REPLY', body: draftText })}>
                    <CornerUpLeft className="h-4 w-4" aria-hidden />
                    {SEND_LABEL}
                  </Button>
                  <Button variant="outline" disabled={draft.isPending} onClick={() => draft.mutate()}>
                    作り直す
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  {SAMPLE_MODE
                    ? 'サンプル版では、送信した返信はこのブラウザの中だけに残ります。'
                    : 'Live 版でも、お客様にメールは送りません。返信の本文を CORE.TICKET_ACTIONS に記録します。'}
                </p>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function ScoreBar({ score }: { score: number }) {
  const pct = Math.max(0, Math.min(1, score));
  return (
    <span className="flex shrink-0 items-center gap-1.5 text-[0.68rem] text-muted-foreground" title="Cortex Search の関連度（cosine_similarity）">
      <span className="h-1.5 w-12 overflow-hidden rounded-full bg-muted">
        <span className={cn('block h-full rounded-full', pct >= 0.65 ? 'bg-teal' : pct >= 0.55 ? 'bg-primary' : 'bg-amber')} style={{ width: `${pct * 100}%` }} />
      </span>
      <span className="tabular-nums">{score.toFixed(2)}</span>
    </span>
  );
}
