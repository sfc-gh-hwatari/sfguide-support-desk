'use client';

import { AlertTriangle, Inbox, Loader2, RotateCw } from 'lucide-react';
import type React from 'react';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

export function LoadingLines({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <div className={cn('space-y-3', className)} aria-busy="true" aria-label="読み込み中">
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} className="h-14 w-full rounded-xl" style={{ opacity: 1 - i * 0.15 }} />
      ))}
    </div>
  );
}

/** For AI calls: says which Snowflake step is running. */
export function Working({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2 rounded-xl border border-dashed border-primary/40 bg-primary-soft/50 p-4 text-sm" aria-busy="true">
      <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-primary" aria-hidden />
      <p className="min-w-0 flex-1 text-foreground/80">{children}</p>
    </div>
  );
}

export function ErrorNote({ error, onRetry, className }: { error: unknown; onRetry?: () => void; className?: string }) {
  const message = error instanceof Error ? error.message : '読み込みに失敗しました。';
  return (
    <div role="alert" className={cn('flex flex-wrap items-start gap-3 rounded-xl border border-coral/40 bg-coral-soft/60 p-4 text-sm', className)}>
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-coral" aria-hidden />
      <p className="min-w-0 flex-1">{message}</p>
      {onRetry && (
        <Button size="sm" variant="outline" onClick={onRetry}>
          <RotateCw className="h-3.5 w-3.5" aria-hidden />
          もう一度
        </Button>
      )}
    </div>
  );
}

export function EmptyNote({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed px-5 py-8 text-center">
      <Inbox className="mx-auto h-6 w-6 text-muted-foreground" aria-hidden />
      <p className="mt-2 font-display text-base">{title}</p>
      {children && <p className="mt-1 text-sm text-muted-foreground">{children}</p>}
    </div>
  );
}
