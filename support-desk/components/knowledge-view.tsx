'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Search } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { FeatureTag } from '@/components/chips';
import { EmptyNote, ErrorNote, LoadingLines } from '@/components/states';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/client';
import { fmtDate, fmtNum } from '@/lib/format';
import { SAMPLE_MODE } from '@/lib/hosted';
import type { ArticleDetail, ArticleSummary, KnowledgeHits } from '@/lib/types';
import { cn } from '@/lib/utils';

// Queries offered as buttons. The sample answers exactly these (recorded from the Live app).
export const PRESET_QUERIES = ['定期便を解約したい', 'アップデートのあと Wi-Fi が切れる', 'ふたのすき間から蒸気が漏れる', 'E-12 のエラーが出る', 'レシートがなくても保証を受けられる？', 'フィルターのランプが消えない'];

export function KnowledgeView() {
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const [type, setType] = useState('');
  const list = useQuery({ queryKey: ['articles'], queryFn: () => api<{ articles: ArticleSummary[] }>('/api/knowledge') });
  // The sample has only the recorded preset searches: other words get a calm note, not an error.
  const presetOnly = SAMPLE_MODE && query !== '' && !PRESET_QUERIES.includes(query);
  const hits = useQuery({
    queryKey: ['search', query],
    queryFn: () => api<KnowledgeHits>(`/api/knowledge?q=${encodeURIComponent(query)}`),
    enabled: query !== '' && !presetOnly,
  });
  const run = (q: string) => {
    setInput(q);
    setQuery(q.trim());
  };
  const types = [...new Set((list.data?.articles ?? []).map((a) => a.type))];

  return (
    <div className="mx-auto max-w-[1080px]">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl">ナレッジ検索</h1>
          <p className="mt-1 text-sm text-muted-foreground">FAQ・トラブルシューティング・取扱説明・ポリシーの {fmtNum(list.data?.articles.length ?? 0)} 記事を、ふだんの言葉で探せます。</p>
        </div>
        <FeatureTag>Cortex Search（voyage-multilingual-2）</FeatureTag>
      </div>

      <form
        className="mt-5 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          run(input);
        }}
      >
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">検索する言葉</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="例：定期便を解約したい"
            className="w-full rounded-xl border bg-card py-2.5 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </label>
        <Button type="submit">検索</Button>
      </form>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {PRESET_QUERIES.map((q) => (
          <button key={q} type="button" onClick={() => run(q)} className={cn('rounded-full border px-3 py-1 text-xs', query === q ? 'border-primary bg-primary-soft text-primary' : 'bg-card hover:bg-muted')}>
            {q}
          </button>
        ))}
      </div>
      {SAMPLE_MODE && <p className="mt-2 text-xs text-muted-foreground">サンプル版では、上のボタンの言葉（Live 版で一度検索して記録したもの）で検索できます。</p>}

      {query !== '' && (
        <section className="mt-6" aria-label="検索結果">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base">「{query}」の検索結果</h2>
            <button type="button" className="text-xs text-primary underline underline-offset-2" onClick={() => run('')}>
              記事の一覧に戻る
            </button>
          </div>
          {presetOnly ? (
            <div className="mt-3">
              <EmptyNote title="サンプル版では、用意した質問（選択肢）にだけ答えます。">上の検索例のボタンから選んでください。</EmptyNote>
            </div>
          ) : hits.error ? (
            <ErrorNote className="mt-3" error={hits.error} onRetry={() => hits.refetch()} />
          ) : hits.isLoading || !hits.data ? (
            <LoadingLines className="mt-3" lines={4} />
          ) : hits.data.hits.length === 0 ? (
            <div className="mt-3">
              <EmptyNote title="見つかりませんでした">言葉を変えてお試しください。</EmptyNote>
            </div>
          ) : (
            <ol className="mt-3 space-y-2">
              {hits.data.hits.map((h, i) => (
                <li key={h.id}>
                  <Link href={`/knowledge/${h.id}/`} className="block rounded-2xl border bg-card p-4 hover:shadow-md">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-lg text-primary/70 tabular-nums">{i + 1}</span>
                      <span className="text-xs text-muted-foreground">{h.id}</span>
                      <span className="font-medium">{h.title}</span>
                      <span className="chip bg-muted text-muted-foreground">{h.type}</span>
                      {h.score !== null && <span className="ml-auto text-xs tabular-nums text-muted-foreground">関連度 {h.score.toFixed(2)}</span>}
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-sm text-muted-foreground">
                      <Highlight text={h.snippet} query={query} />
                    </p>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}

      {query === '' && (
        <section className="mt-6" aria-label="記事の一覧">
          <div className="flex flex-wrap items-center gap-1.5">
            <h2 className="mr-2 font-display text-base">記事の一覧</h2>
            {['', ...types].map((t) => (
              <button key={t || 'all'} type="button" onClick={() => setType(t)} className={cn('rounded-full px-2.5 py-0.5 text-xs', type === t ? 'bg-primary text-primary-foreground' : 'bg-muted')}>
                {t || 'すべて'}
              </button>
            ))}
          </div>
          {list.error ? (
            <ErrorNote className="mt-3" error={list.error} onRetry={() => list.refetch()} />
          ) : list.isLoading || !list.data ? (
            <LoadingLines className="mt-3" lines={5} />
          ) : (
            <div className="mt-3 overflow-hidden rounded-2xl border bg-card">
              <ul className="divide-y">
                {list.data.articles
                  .filter((a) => !type || a.type === type)
                  .map((a) => (
                    <li key={a.id}>
                      <Link href={`/knowledge/${a.id}/`} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-4 py-2.5 text-sm hover:bg-muted/60">
                        <span className="w-14 shrink-0 text-xs tabular-nums text-muted-foreground">{a.id}</span>
                        <span className="min-w-0 flex-1 font-medium">{a.title}</span>
                        <span className="text-xs text-muted-foreground">{a.productName}</span>
                        <span className="text-xs text-muted-foreground">更新 {fmtDate(a.updatedOn)}</span>
                      </Link>
                    </li>
                  ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

/** Marks the words of the query that appear in the text (simple, for short Japanese queries). */
function Highlight({ text, query }: { text: string; query: string }) {
  const words = query
    .split(/[\s、。？?！!を・がのにはでもとい]+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 2);
  if (!words.length) return <>{text}</>;
  const re = new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'g');
  return (
    <>
      {text.split(re).map((part, i) =>
        words.includes(part) ? (
          <mark key={i} className="rounded bg-primary-soft px-0.5 text-foreground">
            {part}
          </mark>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </>
  );
}

export function ArticleView({ articleId }: { articleId: string }) {
  const { data, error, isLoading, refetch } = useQuery({ queryKey: ['article', articleId], queryFn: () => api<ArticleDetail>(`/api/knowledge/${articleId}`) });
  return (
    <div className="mx-auto max-w-[820px]">
      <Link href="/knowledge/" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary">
        <ArrowLeft className="h-4 w-4" aria-hidden />
        ナレッジ検索
      </Link>
      {error ? (
        <ErrorNote className="mt-4" error={error} onRetry={() => refetch()} />
      ) : isLoading || !data ? (
        <LoadingLines className="mt-4" lines={5} />
      ) : (
        <article className="mt-3 rounded-2xl border bg-card p-5 sm:p-7">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span>{data.id}</span>
            <span className="chip bg-muted text-muted-foreground">{data.type}</span>
            <span>{data.productName}</span>
            <span>最終更新 {fmtDate(data.updatedOn)}</span>
          </div>
          <h1 className="mt-2 font-display text-2xl">{data.title}</h1>
          <p className="mt-4 whitespace-pre-wrap text-[0.95rem] leading-loose">{data.body}</p>
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-primary-soft/60 p-3">
              <p className="text-xs text-muted-foreground">直近 90 日で、この記事がいちばん近かった問い合わせ</p>
              <p className="mt-0.5 font-display text-2xl tabular-nums">{fmtNum(data.bestMatchTickets)} 件</p>
              <FeatureTag className="mt-1">AI_EMBED で近さを計算</FeatureTag>
            </div>
            <div className={cn('rounded-xl p-3', data.notCoveredTickets > 0 ? 'bg-amber-soft' : 'bg-teal-soft')}>
              <p className="text-xs text-muted-foreground">そのうち、この記事などでは答えきれないと判定</p>
              <p className="mt-0.5 font-display text-2xl tabular-nums">{fmtNum(data.notCoveredTickets)} 件</p>
              <FeatureTag className="mt-1">AI_FILTER で判定</FeatureTag>
            </div>
          </div>
          {data.notCoveredTickets > 0 && (
            <p className="mt-3 text-sm">
              <Link href="/gaps/" className="text-primary underline underline-offset-2">
                ナレッジのすき間
              </Link>
              で、答えきれない話題と記事の見直し候補を見られます。
            </p>
          )}
        </article>
      )}
    </div>
  );
}
