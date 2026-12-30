import React from 'react';

export function TableSkeleton({ rows = 6, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-surface">
      <div className="border-b border-border bg-background px-4 py-3">
        <div className="h-4 w-48 animate-pulse rounded bg-border/70" />
      </div>
      <div className="divide-y divide-border">
        {Array.from({ length: rows }).map((_, r) => (
          <div key={r} className="flex items-center gap-4 px-4 py-4">
            {Array.from({ length: cols }).map((__, c) => (
              <div
                key={c}
                className="h-4 flex-1 animate-pulse rounded bg-border/60"
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function CardListSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="rounded-xl border border-border bg-surface p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-4">
            <div className="h-5 w-1/3 animate-pulse rounded bg-border/70" />
            <div className="h-6 w-20 animate-pulse rounded-lg bg-border/60" />
          </div>
          <div className="h-4 w-2/3 animate-pulse rounded bg-border/50" />
          <div className="h-3 w-1/4 animate-pulse rounded bg-border/50" />
        </div>
      ))}
    </div>
  );
}
