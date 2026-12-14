import { Skeleton } from '@/components/ui/skeleton';

const KPI_SKELETON_KEYS = [
  'ga4',
  'articles',
  'npm',
  'github',
  'lapras',
  'actions',
];

export function DashboardSkeleton() {
  return (
    <div className="min-h-dvh bg-background text-foreground">
      {/* Sticky Header Skeleton (320px-safe) */}
      <div className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-2 px-3 py-2.5 sm:px-6">
          <div className="min-w-0 space-y-1.5">
            <Skeleton className="h-5 w-28 sm:w-36" />
            <Skeleton className="hidden h-3 w-48 sm:block" />
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <Skeleton className="h-8 w-16 rounded-md sm:w-24" />
            <Skeleton className="size-8 rounded-md" />
          </div>
        </div>
        <div className="mx-auto flex max-w-[1440px] gap-2 overflow-hidden border-t px-3 py-1.5 sm:px-6">
          {['overview', 'articles', 'npm', 'github'].map((id) => (
            <Skeleton
              key={id}
              className="h-8 w-16 shrink-0 rounded-md sm:w-24"
            />
          ))}
        </div>
      </div>

      <main className="mx-auto max-w-[1440px] space-y-4 px-3 py-4 sm:px-6">
        {/* 6-tile KPI Strip Skeleton */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-6">
          {KPI_SKELETON_KEYS.map((key) => (
            <div
              key={key}
              className="rounded-xl border bg-card p-3 shadow-xs space-y-2"
            >
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-7 w-24" />
              <Skeleton className="h-3 w-full" />
            </div>
          ))}
        </div>

        {/* Insights Panel Skeleton */}
        <Skeleton className="h-36 w-full rounded-xl" />

        {/* Two-column Chart Area Skeleton */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Skeleton className="h-[380px] rounded-xl lg:col-span-7" />
          <Skeleton className="h-[380px] rounded-xl lg:col-span-5" />
        </div>
      </main>
    </div>
  );
}
