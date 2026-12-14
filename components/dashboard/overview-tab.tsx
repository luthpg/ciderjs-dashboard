'use client';

import { ExternalLink } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CHART_PALETTE,
  CockpitTooltip,
} from '@/components/dashboard/chart-tooltip';
import { InsightsPanel } from '@/components/dashboard/insights-panel';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  formatCompactNumber,
  formatNumber,
  formatPercent,
  formatRelativeTime,
  formatShortDate,
} from '@/lib/format';
import { cn, truncateByDisplayWidth } from '@/lib/utils';
import type { CockpitAnalytics, CockpitTab } from '@/types/dashboard';

interface OverviewTabProps {
  analytics: CockpitAnalytics;
  onNavigateTab: (tab: CockpitTab) => void;
}

type ArticleMetricMode = 'views' | 'likes' | 'likeRate' | 'users';
type ActivityFilter = 'all' | 'github' | 'zenn' | 'qiita' | 'other';

const METRIC_OPTIONS: {
  id: ArticleMetricMode;
  label: string;
  color: string;
}[] = [
  { id: 'views', label: 'PV数', color: 'var(--chart-1)' },
  { id: 'likes', label: 'いいね', color: 'var(--chart-2)' },
  { id: 'likeRate', label: '反応比(参考)', color: 'var(--chart-3)' },
  { id: 'users', label: 'UU数', color: 'var(--chart-4)' },
];

function formatActivityTypeLabel(type: string): string {
  switch (type) {
    case 'github_pr':
      return 'GitHub PR';
    case 'github_commit':
      return 'Commit';
    case 'github_issue':
      return 'Issue';
    case 'zenn':
      return 'Zenn';
    case 'qiita':
      return 'Qiita';
    case 'note':
      return 'note';
    default:
      return type;
  }
}

export function OverviewTab({ analytics, onNavigateTab }: OverviewTabProps) {
  const [metricMode, setMetricMode] = useState<ArticleMetricMode>('views');
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>('all');
  const [showAllActivities, setShowAllActivities] = useState(false);

  const activeMetric =
    METRIC_OPTIONS.find((m) => m.id === metricMode) ?? METRIC_OPTIONS[0];

  const topArticlesData = useMemo(() => {
    const base = analytics.articles.topZennPerformance.filter((art) => {
      if (metricMode === 'likeRate') return art.zennLikeRate !== null;
      if (metricMode === 'users') return art.zennUsers !== null;
      return true;
    });

    const sorted = [...base].sort((a, b) => {
      switch (metricMode) {
        case 'views':
          return b.zennViews - a.zennViews || b.zennLikes - a.zennLikes;
        case 'likes':
          return b.zennLikes - a.zennLikes || b.zennViews - a.zennViews;
        case 'likeRate':
          return (b.zennLikeRate ?? -1) - (a.zennLikeRate ?? -1);
        case 'users':
          return (
            (b.zennUsers ?? -1) - (a.zennUsers ?? -1) ||
            b.zennViews - a.zennViews
          );
        default:
          return 0;
      }
    });

    return sorted.slice(0, 10).map((art) => {
      const value =
        metricMode === 'views'
          ? art.zennViews
          : metricMode === 'likes'
            ? art.zennLikes
            : metricMode === 'likeRate'
              ? Number(((art.zennLikeRate ?? 0) * 100).toFixed(2))
              : (art.zennUsers ?? 0);
      return {
        id: art.id,
        shortTitle: truncateByDisplayWidth(art.title, 10),
        fullTitle: `${art.emoji ? `${art.emoji} ` : ''}${art.title}`,
        url: art.primaryUrl,
        value,
        views: art.zennViews,
        users: art.zennUsers,
        likes: art.zennLikes,
        likeRate: art.zennLikeRate,
      };
    });
  }, [analytics.articles.topZennPerformance, metricMode]);

  const maxMobileMetric = useMemo(
    () => Math.max(1, ...topArticlesData.map((d) => d.value)),
    [topArticlesData],
  );

  const formatMetricValue = (v: number) =>
    metricMode === 'likeRate' ? `${v.toFixed(1)}%` : formatNumber(v);

  const filteredActivities = useMemo(() => {
    const list = analytics.lapras.activities;
    if (activityFilter === 'all') return list;
    if (activityFilter === 'github') {
      return list.filter((a) => a.type.startsWith('github'));
    }
    if (activityFilter === 'other') {
      return list.filter(
        (a) =>
          !a.type.startsWith('github') &&
          a.type !== 'zenn' &&
          a.type !== 'qiita',
      );
    }
    return list.filter((a) => a.type === activityFilter);
  }, [analytics.lapras.activities, activityFilter]);

  const visibleActivities = showAllActivities
    ? filteredActivities.slice(0, 20)
    : filteredActivities.slice(0, 8);

  const yearlyTotalPosts = useMemo(
    () => analytics.articles.monthlyCadence.reduce((s, m) => s + m.total, 0),
    [analytics.articles.monthlyCadence],
  );

  const laprasAxes = [
    {
      key: 'e',
      label: '技術力 (E-Score)',
      score: analytics.lapras.eScore,
      color: 'var(--chart-1)',
    },
    {
      key: 'b',
      label: 'ビジネス (B-Score)',
      score: analytics.lapras.bScore,
      color: 'var(--chart-2)',
    },
    {
      key: 'i',
      label: '影響力 (I-Score)',
      score: analytics.lapras.iScore,
      color: 'var(--chart-3)',
    },
  ];

  return (
    <div className="space-y-4">
      {/* Row 1: Actionable Insights Center */}
      <InsightsPanel
        insights={analytics.insights}
        onNavigateTab={onNavigateTab}
      />

      {/* Row 2: Zenn × GA4 Top Performance + GA4 Traffic Sources */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: Zenn × GA4 Performance Chart */}
        <Card className="gap-3 py-4 shadow-2xs lg:col-span-7">
          <CardHeader className="flex flex-col gap-2.5 px-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-sm font-semibold sm:text-base">
                記事別パフォーマンス Top 10 (Zenn × GA4)
              </CardTitle>
              <CardDescription className="text-xs">
                指標を切替えて単一スケールで比較（直近30日 GA4 PV + 累計反応
                ※反応比は参考値）
              </CardDescription>
            </div>
            <fieldset
              className="m-0 flex flex-wrap items-center gap-1 border-0 p-0"
              aria-label="表示指標の切替"
            >
              {METRIC_OPTIONS.map((opt) => {
                const active = opt.id === metricMode;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setMetricMode(opt.id)}
                    className={cn(
                      'cockpit-control rounded-md border px-2 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring',
                      active
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground',
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </fieldset>
          </CardHeader>

          <CardContent className="px-4">
            {topArticlesData.length === 0 ? (
              <p className="py-12 text-center text-xs text-muted-foreground">
                表示できる記事データがありません。
              </p>
            ) : (
              <>
                {/* Mobile-first compact ranked bar list (< sm) */}
                <div className="space-y-2.5 sm:hidden">
                  {topArticlesData.slice(0, 8).map((row, idx) => {
                    const pct = Math.max(
                      4,
                      (row.value / maxMobileMetric) * 100,
                    );
                    return (
                      <a
                        key={row.id}
                        href={row.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block rounded-lg border bg-background/60 p-2.5 transition-colors hover:bg-muted/50"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="line-clamp-2 text-xs font-medium leading-snug text-foreground">
                            <span className="mr-1.5 font-mono text-[11px] text-muted-foreground">
                              {idx + 1}.
                            </span>
                            {row.fullTitle}
                          </span>
                          <span className="shrink-0 font-mono text-xs font-bold tabular-nums text-foreground">
                            {formatMetricValue(row.value)}
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${pct}%`,
                              backgroundColor: activeMetric.color,
                            }}
                          />
                        </div>
                        <div className="mt-1.5 flex items-center gap-3 font-mono text-[10px] tabular-nums text-muted-foreground">
                          <span>PV {formatNumber(row.views)}</span>
                          <span>UU {formatNumber(row.users)}</span>
                          <span>♥ {formatNumber(row.likes)}</span>
                          <span>反応比 {formatPercent(row.likeRate)}</span>
                        </div>
                      </a>
                    );
                  })}
                </div>

                {/* Desktop / Tablet Recharts horizontal BarChart (>= sm) */}
                <div className="hidden h-[360px] w-full sm:block">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={topArticlesData}
                      layout="vertical"
                      margin={{ top: 4, right: 20, left: 4, bottom: 4 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        horizontal={false}
                        stroke="var(--border)"
                      />
                      <XAxis
                        type="number"
                        tickLine={false}
                        axisLine={false}
                        tick={{
                          fill: 'var(--muted-foreground)',
                          fontSize: 11,
                        }}
                        tickFormatter={(v) =>
                          metricMode === 'likeRate'
                            ? `${v}%`
                            : formatCompactNumber(Number(v))
                        }
                      />
                      <YAxis
                        type="category"
                        dataKey="shortTitle"
                        width={175}
                        interval={0}
                        tickLine={false}
                        axisLine={false}
                        tick={{
                          fill: 'var(--foreground)',
                          fontSize: 11,
                        }}
                      />
                      <Tooltip
                        cursor={{ fill: 'var(--muted)', opacity: 0.45 }}
                        content={({ active, payload }) => {
                          const item = payload?.[0]?.payload as
                            | (typeof topArticlesData)[number]
                            | undefined;
                          if (!active || !item) return null;
                          return (
                            <CockpitTooltip
                              active
                              label={item.fullTitle}
                              payload={[
                                {
                                  name: '30日 PV',
                                  value: item.views,
                                  color: 'var(--chart-1)',
                                },
                                {
                                  name: '30日 UU',
                                  value: item.users ?? 0,
                                  color: 'var(--chart-4)',
                                },
                                {
                                  name: 'Zenn 累計いいね',
                                  value: item.likes,
                                  color: 'var(--chart-2)',
                                },
                                {
                                  name: '反応比(参考)',
                                  value:
                                    item.likeRate !== null
                                      ? Number((item.likeRate * 100).toFixed(2))
                                      : 0,
                                  color: 'var(--chart-3)',
                                },
                              ]}
                              valueFormatter={(val, name) => {
                                if (name === '30日 UU') {
                                  return item.users !== null
                                    ? formatNumber(item.users)
                                    : '—';
                                }
                                if (name === '反応比(参考)') {
                                  return item.likeRate !== null
                                    ? `${val.toFixed(1)}%`
                                    : '—';
                                }
                                return formatNumber(val);
                              }}
                            />
                          );
                        }}
                      />
                      <Bar
                        dataKey="value"
                        name={activeMetric.label}
                        fill={activeMetric.color}
                        radius={[0, 4, 4, 0]}
                        barSize={20}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* Right: GA4 Traffic Sources */}
        <Card className="gap-3 py-4 shadow-2xs lg:col-span-5">
          <CardHeader className="px-4">
            <CardTitle className="text-sm font-semibold sm:text-base">
              流入元チャネル分析 (GA4 30日)
            </CardTitle>
            <CardDescription className="text-xs">
              総セッション {formatNumber(analytics.ga4.totalSessions)} · 回遊率{' '}
              {analytics.ga4.pagesPerSession.toFixed(2)} PV/セッション
            </CardDescription>
          </CardHeader>

          <CardContent className="px-4">
            {analytics.ga4.trafficSources.length === 0 ? (
              <p className="py-12 text-center text-xs text-muted-foreground">
                GA4 の流入元チャネルデータがありません。
              </p>
            ) : (
              <div className="space-y-3">
                <div className="relative mx-auto h-[185px] w-full max-w-[260px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={analytics.ga4.trafficSources}
                        dataKey="sessions"
                        nameKey="channel"
                        innerRadius="56%"
                        outerRadius="86%"
                        paddingAngle={2}
                        strokeWidth={0}
                      >
                        {analytics.ga4.trafficSources.map((entry, index) => (
                          <Cell
                            key={entry.channel}
                            fill={CHART_PALETTE[index % CHART_PALETTE.length]}
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        content={({ active, payload }) => {
                          const item = payload?.[0]?.payload as
                            | (typeof analytics.ga4.trafficSources)[number]
                            | undefined;
                          if (!active || !item) return null;
                          return (
                            <CockpitTooltip
                              active
                              label={item.channel}
                              payload={[
                                {
                                  name: 'セッション',
                                  value: item.sessions,
                                  color: 'var(--chart-1)',
                                },
                                {
                                  name: 'ユーザー',
                                  value: item.users,
                                  color: 'var(--chart-2)',
                                },
                              ]}
                            />
                          );
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="font-mono text-lg font-bold tabular-nums">
                      {formatCompactNumber(analytics.ga4.totalSessions)}
                    </span>
                    <span className="text-[10px] text-muted-foreground">
                      Sessions
                    </span>
                  </div>
                </div>

                {/* Compact Breakdown Rows */}
                <div className="space-y-1.5 border-t pt-2.5">
                  {analytics.ga4.trafficSources.map((src, idx) => (
                    <div
                      key={src.channel}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className="size-2.5 shrink-0 rounded-xs"
                          style={{
                            backgroundColor:
                              CHART_PALETTE[idx % CHART_PALETTE.length],
                          }}
                          aria-hidden="true"
                        />
                        <span className="truncate font-medium text-foreground">
                          {src.channel}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-3 font-mono tabular-nums">
                        <span className="text-muted-foreground">
                          {formatNumber(src.sessions)}
                        </span>
                        <span className="w-11 text-right font-semibold text-foreground">
                          {formatPercent(src.share)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Row 3: Monthly Publishing Cadence + LAPRAS 3-Axis & Activity Feed */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: Monthly Output Cadence */}
        <Card className="gap-3 py-4 shadow-2xs lg:col-span-7">
          <CardHeader className="flex flex-col gap-1 px-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-sm font-semibold sm:text-base">
                月別アウトプット推移 (直近12ヶ月)
              </CardTitle>
              <CardDescription className="text-xs">
                公開本数の継続ペースとプラットフォーム構成
              </CardDescription>
            </div>
            <div className="flex items-center gap-2 font-mono text-xs tabular-nums text-muted-foreground">
              <span>年間 {yearlyTotalPosts}本</span>
              {analytics.articles.daysSinceLastArticle !== null ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    最終公開 {analytics.articles.daysSinceLastArticle}日前
                  </span>
                </>
              ) : null}
            </div>
          </CardHeader>

          <CardContent className="px-4">
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={analytics.articles.monthlyCadence}
                  margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="var(--border)"
                  />
                  <XAxis
                    dataKey="label"
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
                  />
                  <YAxis
                    allowDecimals={false}
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
                  />
                  <Tooltip
                    cursor={{ fill: 'var(--muted)', opacity: 0.45 }}
                    content={({ active, payload, label }) => (
                      <CockpitTooltip
                        active={active}
                        label={`${label ?? ''} 公開数`}
                        payload={payload?.map((p) => ({
                          name: p.name,
                          value: p.value as number,
                          color: p.color,
                        }))}
                        valueFormatter={(val) => `${val} 本`}
                      />
                    )}
                  />
                  <Bar
                    dataKey="zennArticles"
                    name="Zenn 記事"
                    stackId="a"
                    fill="var(--chart-4)"
                  />
                  <Bar
                    dataKey="zennBooks"
                    name="Zenn Book"
                    stackId="a"
                    fill="var(--chart-3)"
                  />
                  <Bar
                    dataKey="qiitaArticles"
                    name="Qiita 記事"
                    stackId="a"
                    fill="var(--chart-2)"
                    radius={[3, 3, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-end gap-4 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="size-2.5 rounded-xs"
                  style={{ backgroundColor: 'var(--chart-4)' }}
                  aria-hidden="true"
                />
                Zenn 記事
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="size-2.5 rounded-xs"
                  style={{ backgroundColor: 'var(--chart-3)' }}
                  aria-hidden="true"
                />
                Zenn Book
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="size-2.5 rounded-xs"
                  style={{ backgroundColor: 'var(--chart-2)' }}
                  aria-hidden="true"
                />
                Qiita 記事
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Right: LAPRAS 3-Axis + Activity Timeline */}
        <Card
          id="lapras-section"
          className="flex flex-col gap-3 py-4 shadow-2xs lg:col-span-5"
        >
          <CardHeader className="px-4">
            <CardTitle className="text-sm font-semibold sm:text-base">
              LAPRAS スコア & 最近の活動
            </CardTitle>
            <CardDescription className="text-xs">
              3軸評価プロファイル（5.0満点）と統合アクティビティ
            </CardDescription>
          </CardHeader>

          <CardContent className="flex flex-1 flex-col gap-4 px-4">
            {/* 3-Axis Score Bars */}
            <div className="space-y-2 rounded-lg border bg-background/60 p-3">
              {laprasAxes.map((axis) => {
                const pct = Math.min(100, Math.max(0, (axis.score / 5) * 100));
                return (
                  <div key={axis.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-muted-foreground">
                        {axis.label}
                      </span>
                      <span className="font-mono font-bold tabular-nums text-foreground">
                        {axis.score.toFixed(2)}
                        <span className="font-normal text-muted-foreground">
                          {' '}
                          / 5.00
                        </span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: axis.color,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Activity Filter + List */}
            <div className="flex flex-1 flex-col space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-foreground">
                  アクティビティ ({filteredActivities.length})
                </span>
                <div className="flex flex-wrap items-center gap-1">
                  {(
                    [
                      ['all', 'すべて'],
                      ['github', 'GitHub'],
                      ['zenn', 'Zenn'],
                      ['qiita', 'Qiita'],
                      ['other', 'その他'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={activityFilter === key}
                      onClick={() => setActivityFilter(key)}
                      className={cn(
                        'rounded border px-2 py-0.5 text-[11px] font-medium transition-colors',
                        activityFilter === key
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border bg-background text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {visibleActivities.length === 0 ? (
                <p className="py-4 text-center text-xs text-muted-foreground">
                  該当するアクティビティがありません。
                </p>
              ) : (
                <ul className="space-y-2">
                  {visibleActivities.map((act) => (
                    <li
                      key={`${act.type}-${act.title}-${act.date}`}
                      className="flex items-start justify-between gap-2 border-b pb-2 last:border-b-0 last:pb-0"
                    >
                      <div className="min-w-0 space-y-1">
                        <a
                          href={act.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group inline-flex items-start gap-1 text-xs font-medium leading-snug text-foreground hover:text-primary hover:underline"
                        >
                          <span className="line-clamp-1">{act.title}</span>
                          <ExternalLink
                            className="mt-0.5 size-3 shrink-0 opacity-50 group-hover:opacity-100"
                            aria-hidden="true"
                          />
                        </a>
                        <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                          <Badge
                            variant="secondary"
                            className="px-1.5 py-0 text-[10px] font-normal"
                          >
                            {formatActivityTypeLabel(act.type)}
                          </Badge>
                          <time
                            dateTime={act.date}
                            className="font-mono tabular-nums"
                            title={formatShortDate(act.date)}
                          >
                            {formatRelativeTime(act.date)}
                          </time>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              {filteredActivities.length > 8 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowAllActivities((v) => !v)}
                  className="h-7 w-full text-xs text-muted-foreground"
                >
                  {showAllActivities
                    ? '直近8件に戻す'
                    : `さらに表示 (最大20件)`}
                </Button>
              ) : null}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
