'use client';

import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BookOpen,
  Eye,
  Gauge,
  Package,
  Star,
} from 'lucide-react';
import {
  formatCompactNumber,
  formatDeltaPercent,
  formatNumber,
} from '@/lib/format';
import { cn } from '@/lib/utils';
import type { CockpitAnalytics, CockpitTab } from '@/types/dashboard';

interface KpiStripProps {
  analytics: CockpitAnalytics;
  onNavigate: (tab: CockpitTab, scrollTargetId?: string) => void;
}

export function KpiStrip({ analytics, onNavigate }: KpiStripProps) {
  const { ga4, articles, npm, skills, github, lapras, insights } = analytics;
  const warningCount = insights.filter((i) => i.severity === 'warning').length;
  const wow = npm.overallWowPercent;
  const wowTrend =
    wow === null ? 'flat' : wow > 0 ? 'up' : wow < 0 ? 'down' : 'flat';

  return (
    <section aria-label="主要KPIサマリー">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-6">
        {/* 1. GA4 PV & UU */}
        <button
          type="button"
          onClick={() => onNavigate('overview')}
          className="group flex flex-col justify-between rounded-xl border bg-card p-3 text-left shadow-2xs transition-colors hover:bg-accent/40 focus-visible:outline-2 focus-visible:outline-ring"
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-medium text-muted-foreground">
              月間 PV (GA4)
            </span>
            <Eye
              className="size-3.5 shrink-0 text-chart-1"
              aria-hidden="true"
            />
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="font-mono text-xl font-bold tracking-tight tabular-nums sm:text-2xl">
              {formatCompactNumber(ga4.totalPageViews)}
            </span>
            <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
              PV
            </span>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
            <span className="font-mono tabular-nums">
              {formatNumber(ga4.totalUsers)} UU
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {ga4.pagesPerSession.toFixed(2)} PV/回
            </span>
          </div>
        </button>

        {/* 2. Articles & Engagement */}
        <button
          type="button"
          onClick={() => onNavigate('articles')}
          className="group flex flex-col justify-between rounded-xl border bg-card p-3 text-left shadow-2xs transition-colors hover:bg-accent/40 focus-visible:outline-2 focus-visible:outline-ring"
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-medium text-muted-foreground">
              記事・Book 反応
            </span>
            <BookOpen
              className="size-3.5 shrink-0 text-chart-4"
              aria-hidden="true"
            />
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="font-mono text-xl font-bold tracking-tight tabular-nums sm:text-2xl">
              {formatNumber(articles.totalLikes)}
            </span>
            <span className="text-[11px] text-muted-foreground">いいね</span>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
            <span className="font-mono tabular-nums">
              {articles.totalCount}本
            </span>
            <span aria-hidden="true">·</span>
            <span
              className="font-mono tabular-nums"
              title="名寄せ後の記事1本あたり平均いいね数（複数媒体合算）"
            >
              平均 {articles.avgLikesPerArticle.toFixed(1)}/本
            </span>
          </div>
        </button>

        {/* 3. npm Monthly DL & WoW */}
        <button
          type="button"
          onClick={() => onNavigate('oss')}
          className="group flex flex-col justify-between rounded-xl border bg-card p-3 text-left shadow-2xs transition-colors hover:bg-accent/40 focus-visible:outline-2 focus-visible:outline-ring"
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-medium text-muted-foreground">
              npm 月間 DL
            </span>
            <Package
              className="size-3.5 shrink-0 text-chart-5"
              aria-hidden="true"
            />
          </div>
          <div className="mt-1.5 flex flex-wrap items-baseline gap-1.5">
            <span className="font-mono text-xl font-bold tracking-tight tabular-nums sm:text-2xl">
              {formatCompactNumber(npm.totalMonthlyDownloads)}
            </span>
            {wow !== null ? (
              <span
                className={cn(
                  'inline-flex items-center gap-0.5 rounded px-1 py-0.5 font-mono text-[10px] font-semibold tabular-nums',
                  wowTrend === 'up' &&
                    'bg-status-positive/12 text-status-positive',
                  wowTrend === 'down' &&
                    'bg-status-negative/12 text-status-negative',
                  wowTrend === 'flat' && 'bg-muted text-muted-foreground',
                )}
              >
                {wowTrend === 'up' ? (
                  <ArrowUpRight className="size-3" aria-hidden="true" />
                ) : wowTrend === 'down' ? (
                  <ArrowDownRight className="size-3" aria-hidden="true" />
                ) : null}
                {formatDeltaPercent(wow)}
              </span>
            ) : null}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
            <span className="font-mono tabular-nums">
              週 {formatCompactNumber(npm.totalWeeklyDownloads)}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {npm.packages.length} pkg
            </span>
            {skills.totalSkills > 0 ? (
              <>
                <span aria-hidden="true">·</span>
                <span
                  className="font-mono tabular-nums"
                  title={`Agent Skills (${skills.totalSkills}件) 累計インストール数`}
                >
                  skills {formatCompactNumber(skills.totalInstalls)}
                </span>
              </>
            ) : null}
          </div>
        </button>

        {/* 4. GitHub Stars & Open Issues */}
        <button
          type="button"
          onClick={() => onNavigate('github')}
          className="group flex flex-col justify-between rounded-xl border bg-card p-3 text-left shadow-2xs transition-colors hover:bg-accent/40 focus-visible:outline-2 focus-visible:outline-ring"
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-medium text-muted-foreground">
              GitHub Stars
            </span>
            <Star
              className="size-3.5 shrink-0 text-chart-3"
              aria-hidden="true"
            />
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="font-mono text-xl font-bold tracking-tight tabular-nums sm:text-2xl">
              {formatNumber(github.totalStars)}
            </span>
            <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
              {formatNumber(github.totalForks)} fork
            </span>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
            <span className="font-mono tabular-nums">
              {github.ownedRepoCount} repo
            </span>
            <span aria-hidden="true">·</span>
            <span
              className={cn(
                'font-mono tabular-nums',
                github.totalOpenIssues > 0 && 'font-medium text-status-warning',
              )}
            >
              {github.totalOpenIssues} issues
            </span>
          </div>
        </button>

        {/* 5. LAPRAS E / B / I */}
        <button
          type="button"
          onClick={() => onNavigate('overview', 'lapras-section')}
          className="group flex flex-col justify-between rounded-xl border bg-card p-3 text-left shadow-2xs transition-colors hover:bg-accent/40 focus-visible:outline-2 focus-visible:outline-ring"
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-medium text-muted-foreground">
              LAPRAS スコア
            </span>
            <Gauge
              className="size-3.5 shrink-0 text-chart-2"
              aria-hidden="true"
            />
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="font-mono text-xl font-bold tracking-tight tabular-nums sm:text-2xl">
              {lapras.eScore.toFixed(2)}
            </span>
            <span className="text-[11px] text-muted-foreground">技術(E)</span>
          </div>
          <div className="mt-1.5 flex items-center gap-2 font-mono text-[11px] tabular-nums text-muted-foreground">
            <span>B {lapras.bScore.toFixed(2)}</span>
            <span aria-hidden="true">·</span>
            <span>I {lapras.iScore.toFixed(2)}</span>
          </div>
        </button>

        {/* 6. Actionable Insights Counter */}
        <button
          type="button"
          onClick={() => onNavigate('overview', 'action-center')}
          className="group flex flex-col justify-between rounded-xl border bg-card p-3 text-left shadow-2xs transition-colors hover:bg-accent/40 focus-visible:outline-2 focus-visible:outline-ring"
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-medium text-muted-foreground">
              改善・要対応
            </span>
            <AlertTriangle
              className={cn(
                'size-3.5 shrink-0',
                warningCount > 0
                  ? 'text-status-warning'
                  : 'text-status-positive',
              )}
              aria-hidden="true"
            />
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="font-mono text-xl font-bold tracking-tight tabular-nums sm:text-2xl">
              {insights.length}
            </span>
            <span className="text-[11px] text-muted-foreground">件検出</span>
          </div>
          <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <span
              className={cn(
                'font-mono tabular-nums',
                warningCount > 0 && 'font-medium text-status-warning',
              )}
            >
              要対応 {warningCount}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              改善 {insights.length - warningCount}
            </span>
          </div>
        </button>
      </div>
    </section>
  );
}
