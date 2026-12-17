'use client';

import { PACK_PAGE, SAMPLE_MODE } from '@/lib/hosted';

/** Shown only in the browser-only sample build. */
export function SampleBanner() {
  if (!SAMPLE_MODE) return null;
  return (
    <div className="border-b border-amber/30 bg-amber-soft text-foreground">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-xs leading-relaxed sm:px-6">
        <span className="rounded-full border border-amber/60 px-2 py-0.5 font-medium text-amber">サンプル版（ブラウザ内で動作）</span>
        {/* On a phone the text gets its own full-width line under the badge and the link. */}
        <span className="order-last min-w-0 basis-full sm:order-none sm:flex-1 sm:basis-0">
          会社・お客様・問い合わせは架空のデータです。AI の出力は Live 版で一度生成したものを記録したもので、「【サンプル】」と出ます。再読み込みで初期状態に戻ります。
        </span>
        <a href={PACK_PAGE} className="ml-auto font-medium text-primary underline underline-offset-2 hover:opacity-80 sm:order-last sm:ml-0">
          説明ページ
        </a>
      </div>
    </div>
  );
}
