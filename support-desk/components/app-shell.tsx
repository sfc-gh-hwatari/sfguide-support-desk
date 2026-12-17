'use client';

import { BarChart3, BookOpen, Inbox, MessagesSquare, Puzzle, Siren } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type React from 'react';
import { useEffect, useRef } from 'react';

import { SampleBanner } from '@/components/sample-banner';
import { ThemeToggle } from '@/components/theme-toggle';
import { AS_OF, COMPANY } from '@/lib/constants';
import { fmtLongDateTime } from '@/lib/format';
import { asset } from '@/lib/hosted';
import { cn } from '@/lib/utils';

const NAV = [
  { href: '/', label: '受信箱', icon: Inbox, match: (p: string) => p === '/' || p.startsWith('/tickets') },
  { href: '/watch/', label: 'クレームの芽', icon: Siren, match: (p: string) => p.startsWith('/watch') },
  { href: '/knowledge/', label: 'ナレッジ検索', icon: BookOpen, match: (p: string) => p.startsWith('/knowledge') },
  { href: '/voc/', label: 'お客様の声', icon: MessagesSquare, match: (p: string) => p.startsWith('/voc') },
  { href: '/gaps/', label: 'ナレッジのすき間', icon: Puzzle, match: (p: string) => p.startsWith('/gaps') },
  { href: '/ops/', label: '運用', icon: BarChart3, match: (p: string) => p.startsWith('/ops') },
];

function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2.5" aria-label="サポートデスク（受信箱へ）">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={asset('/icon.svg')} alt="" width={32} height={32} className="h-8 w-8 rounded-lg" />
      <span className="leading-tight">
        <span className="block font-display text-[1.05rem]">サポートデスク</span>
        <span className="block text-[0.68rem] text-muted-foreground">{COMPANY}</span>
      </span>
    </Link>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const raw = usePathname() ?? '/';
  // usePathname() has no basePath; normalise the trailing slash.
  const path = raw.length > 1 ? raw.replace(/\/$/, '') + '/' : '/';
  const active = (m: (p: string) => boolean) => m(path === '/' ? '/' : path);
  // On a phone the screen links scroll sideways: keep the current one in view.
  const mobileNav = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = mobileNav.current;
    const current = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (nav && current) nav.scrollLeft = current.offsetLeft - nav.clientWidth / 2 + current.clientWidth / 2;
  }, [path]);
  return (
    <div className="flex min-h-screen flex-col">
      <SampleBanner />
      <div className="flex min-h-0 flex-1">
        <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r bg-sidebar px-4 py-5 lg:flex">
          <Brand />
          <nav className="mt-7 flex flex-col gap-1" aria-label="画面">
            {NAV.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                aria-current={active(n.match) ? 'page' : undefined}
                className={cn(
                  'flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm transition-colors',
                  active(n.match) ? 'bg-primary-soft font-semibold text-primary' : 'text-foreground/80 hover:bg-muted',
                )}
              >
                <n.icon className="h-4 w-4" aria-hidden />
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="mt-auto space-y-3 text-xs text-muted-foreground">
            <div className="rounded-xl border bg-card p-3">
              <p className="font-medium text-foreground">佐々木 美咲</p>
              <p>一次対応（このアプリの利用者）</p>
            </div>
            <p className="flex items-end justify-between gap-2 leading-relaxed">
              <span>
                データの基準
                <br />
                {fmtLongDateTime(AS_OF)}
              </span>
              <ThemeToggle />
            </p>
          </div>
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 border-b bg-background/90 backdrop-blur lg:hidden">
            <div className="flex items-center justify-between px-4 py-2.5">
              <Brand />
              <ThemeToggle />
            </div>
            <nav ref={mobileNav} className="flex gap-1 overflow-x-auto px-3 pb-2" aria-label="画面">
              {NAV.map((n) => (
                <Link
                  key={n.href}
                  href={n.href}
                  aria-current={active(n.match) ? 'page' : undefined}
                  className={cn(
                    'flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs',
                    active(n.match) ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground/80',
                  )}
                >
                  <n.icon className="h-3.5 w-3.5" aria-hidden />
                  {n.label}
                </Link>
              ))}
            </nav>
          </header>
          <main className="min-w-0 flex-1 px-4 py-5 sm:px-6 lg:px-8 lg:py-7">{children}</main>
        </div>
      </div>
    </div>
  );
}
