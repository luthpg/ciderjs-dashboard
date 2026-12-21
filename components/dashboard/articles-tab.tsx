'use client';

import { SiQiita, SiZenn } from '@icons-pack/react-simple-icons';
import { Bookmark, ExternalLink, Heart, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { CockpitTooltip } from '@/components/dashboard/chart-tooltip';
import {
  SortableTableHead,
  type SortDirection,
} from '@/components/dashboard/sortable-table-head';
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  compareNullableNumber,
  formatCompactNumber,
  formatNumber,
  formatPercent,
  formatShortDate,
  safeParseDate,
} from '@/lib/format';
import { cn } from '@/lib/utils';
import type {
  ArticleQuadrant,
  CockpitAnalytics,
  EnrichedArticle,
} from '@/types/dashboard';

interface ArticlesTabProps {
  analytics: CockpitAnalytics;
}

type PlatformFilter = 'all' | 'zenn' | 'qiita' | 'cross' | 'book';
type QuadrantFilter = 'all' | ArticleQuadrant;
type ArticleSortKey =
  'title' | 'views' | 'likes' | 'stocks' | 'likeRate' | 'date';

const QUADRANT_META: Record<
  ArticleQuadrant,
  { label: string; color: string; badgeClass: string }
> = {
  star: {
    label: '主力記事',
    color: 'var(--status-positive)',
    badgeClass: 'bg-status-positive/14 text-status-positive',
  },
  rewrite: {
    label: 'リライト候補',
    color: 'var(--status-warning)',
    badgeClass: 'bg-status-warning/14 text-status-warning',
  },
  promote: {
    label: '再拡散候補',
    color: 'var(--status-info)',
    badgeClass: 'bg-status-info/14 text-status-info',
  },
  growing: {
    label: '育成中',
    color: 'var(--muted-foreground)',
    badgeClass: 'bg-muted text-muted-foreground',
  },
};

const collator = new Intl.Collator('ja', {
  numeric: true,
  sensitivity: 'base',
});

export function ArticlesTab({ analytics }: ArticlesTabProps) {
  const [query, setQuery] = useState('');
  const [platformFilter, setPlatformFilter] = useState<PlatformFilter>('all');
  const [quadrantFilter, setQuadrantFilter] = useState<QuadrantFilter>('all');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<ArticleSortKey>('views');
  const [sortDir, setSortDir] = useState<SortDirection>('descending');
  const [sortAnnouncement, setSortAnnouncement] = useState('');

  const { articles } = analytics;
  const hasZennScatter = articles.zennBenchmark.sampleCount > 0;
  const hasQiitaScatter = articles.qiitaBenchmark.sampleCount > 0;
  const [scatterPlatform, setScatterPlatform] = useState<'Zenn' | 'Qiita'>(
    hasZennScatter ? 'Zenn' : 'Qiita',
  );
  const activeScatterPlatform: 'Zenn' | 'Qiita' =
    scatterPlatform === 'Zenn' && !hasZennScatter && hasQiitaScatter
      ? 'Qiita'
      : scatterPlatform === 'Qiita' && !hasQiitaScatter && hasZennScatter
        ? 'Zenn'
        : scatterPlatform;
  const activeBenchmark =
    activeScatterPlatform === 'Zenn'
      ? articles.zennBenchmark
      : articles.qiitaBenchmark;

  const topTags = articles.tags.slice(0, 10);
  const maxTagLikes = Math.max(1, ...topTags.map((t) => t.totalLikes));

  const scatterPoints = useMemo(
    () =>
      articles.items
        .filter(
          (a) =>
            a.ratePlatform === activeScatterPlatform &&
            a.likeRate !== null &&
            a.rateViews > 0,
        )
        .map((a) => ({
          id: a.id,
          title: a.title,
          views: a.rateViews,
          likes: a.rateLikes,
          stocks: a.totalStocks,
          likeRate: a.likeRate,
          isReferenceRate: a.isReferenceRate,
          quadrant: a.quadrant,
        })),
    [articles.items, activeScatterPlatform],
  );

  const activeQuadrantCounts = useMemo(() => {
    const counts: Record<ArticleQuadrant, number> = {
      star: 0,
      rewrite: 0,
      promote: 0,
      growing: 0,
    };
    for (const pt of scatterPoints) {
      counts[pt.quadrant] += 1;
    }
    return counts;
  }, [scatterPoints]);

  const handleSort = (key: ArticleSortKey) => {
    const nextDir: SortDirection =
      sortKey === key && sortDir === 'descending' ? 'ascending' : 'descending';
    setSortKey(key);
    setSortDir(nextDir);
    setSortAnnouncement(
      `${key} で${nextDir === 'ascending' ? '昇順' : '降順'}に並び替えました`,
    );
  };

  const filteredAndSorted = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = articles.items.filter((item) => {
      if (q) {
        const matchesTitle = item.title.toLowerCase().includes(q);
        const matchesTag = item.tags.some((t) => t.toLowerCase().includes(q));
        if (!matchesTitle && !matchesTag) return false;
      }
      if (platformFilter === 'zenn') {
        if (!item.platforms.some((p) => p.type === 'Zenn' && !p.isBook))
          return false;
      } else if (platformFilter === 'qiita') {
        if (!item.platforms.some((p) => p.type === 'Qiita')) return false;
      } else if (platformFilter === 'cross') {
        if (!item.isCrossPosted) return false;
      } else if (platformFilter === 'book') {
        if (!item.isBook) return false;
      }

      if (quadrantFilter !== 'all' && item.quadrant !== quadrantFilter) {
        return false;
      }

      if (
        selectedTag &&
        !item.tags.some((t) => t.toLowerCase() === selectedTag.toLowerCase())
      ) {
        return false;
      }
      return true;
    });

    const factor = sortDir === 'ascending' ? 1 : -1;
    return [...list].sort((a, b) => {
      switch (sortKey) {
        case 'title':
          return factor * collator.compare(a.title, b.title);
        case 'views': {
          const getSortViews = (art: EnrichedArticle): number | null => {
            if (platformFilter === 'qiita') return art.qiitaViews;
            if (platformFilter === 'zenn' || platformFilter === 'book') {
              return art.zennViews > 0 ? art.zennViews : null;
            }
            return art.zennViews > 0 ? art.zennViews : art.qiitaViews;
          };
          return compareNullableNumber(
            getSortViews(a),
            getSortViews(b),
            sortDir,
          );
        }
        case 'likes':
          return factor * (a.totalLikes - b.totalLikes);
        case 'stocks':
          return factor * (a.totalStocks - b.totalStocks);
        case 'likeRate':
          return compareNullableNumber(a.likeRate, b.likeRate, sortDir);
        case 'date': {
          const da = safeParseDate(a.date)?.getTime() ?? 0;
          const db = safeParseDate(b.date)?.getTime() ?? 0;
          return factor * (da - db);
        }
        default:
          return 0;
      }
    });
  }, [
    articles.items,
    query,
    platformFilter,
    quadrantFilter,
    selectedTag,
    sortKey,
    sortDir,
  ]);

  const hasActiveFilter =
    query.trim() !== '' ||
    platformFilter !== 'all' ||
    quadrantFilter !== 'all' ||
    selectedTag !== null;

  const clearFilters = () => {
    setQuery('');
    setPlatformFilter('all');
    setQuadrantFilter('all');
    setSelectedTag(null);
  };

  return (
    <div className="space-y-4">
      {/* Top 3 Analytical Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* 1. Platform Comparison */}
        <Card className="gap-3 py-4 shadow-2xs lg:col-span-4">
          <CardHeader className="px-4">
            <CardTitle className="flex items-center justify-between text-sm font-semibold">
              <span>プラットフォーム別比較</span>
              {articles.crossPostedCount > 0 ? (
                <Badge variant="secondary" className="font-mono text-[10px]">
                  重複投稿 {articles.crossPostedCount}本
                </Badge>
              ) : null}
            </CardTitle>
            <CardDescription className="text-xs">
              媒体ごとの反応比較（Zenn: 30日PV参考比 / Qiita: 累計PV）
            </CardDescription>
          </CardHeader>
          <CardContent className="px-4">
            <div className="space-y-2.5">
              {articles.platformComparison.map((row) => (
                <div
                  key={row.key}
                  className="rounded-lg border bg-background/60 p-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-foreground">
                      {row.platform}
                    </span>
                    <span className="font-mono text-xs font-bold tabular-nums text-foreground">
                      {row.count}本
                    </span>
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-2 text-[11px]">
                    <div>
                      <span className="block text-[10px] text-muted-foreground">
                        総いいね / 平均
                      </span>
                      <span className="font-mono font-semibold tabular-nums">
                        {formatNumber(row.totalLikes)}
                      </span>
                      <span className="ml-1 font-mono text-[10px] tabular-nums text-muted-foreground">
                        ({row.avgLikes.toFixed(1)})
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] text-muted-foreground">
                        ストック / BM
                      </span>
                      <span className="font-mono font-semibold tabular-nums">
                        {formatNumber(row.totalStocks)}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="block text-[10px] text-muted-foreground">
                        {row.isReferenceRate
                          ? '30日PV / 反応比(参考)'
                          : '累計PV / いいね率'}
                      </span>
                      <span
                        className="font-mono font-semibold tabular-nums"
                        title={
                          row.totalViews === null
                            ? 'PV 未取得'
                            : `PV 計測済み ${row.measuredViewCount}/${row.count}件の合計`
                        }
                      >
                        {formatCompactNumber(row.totalViews)}
                      </span>
                      <span className="ml-1 font-mono text-[10px] tabular-nums text-muted-foreground">
                        / {formatPercent(row.avgLikeRate)}
                      </span>
                      {row.measuredViewCount > 0 &&
                      row.measuredViewCount < row.count ? (
                        <span className="block font-mono text-[10px] tabular-nums text-muted-foreground">
                          計測 {row.measuredViewCount}/{row.count}件
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* 2. Tag Performance Top 10 (Clickable Filter) */}
        <Card className="gap-3 py-4 shadow-2xs lg:col-span-4">
          <CardHeader className="px-4">
            <CardTitle className="flex items-center justify-between text-sm font-semibold">
              <span>タグ別パフォーマンス Top 10</span>
              {selectedTag ? (
                <button
                  type="button"
                  onClick={() => setSelectedTag(null)}
                  className="text-[11px] font-medium text-primary hover:underline"
                >
                  絞り込み解除
                </button>
              ) : null}
            </CardTitle>
            <CardDescription className="text-xs">
              クリックすると下の記事一覧をそのタグで絞り込み
            </CardDescription>
          </CardHeader>
          <CardContent className="px-4">
            {topTags.length === 0 ? (
              <p className="py-10 text-center text-xs text-muted-foreground">
                タグデータがありません。
              </p>
            ) : (
              <div className="space-y-1.5">
                {topTags.map((tag) => {
                  const isActive =
                    selectedTag?.toLowerCase() === tag.tag.toLowerCase();
                  const barPct = Math.max(
                    6,
                    (tag.totalLikes / maxTagLikes) * 100,
                  );
                  return (
                    <button
                      key={tag.tag}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => setSelectedTag(isActive ? null : tag.tag)}
                      className={cn(
                        'block w-full rounded-md border px-2.5 py-1.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-ring',
                        isActive
                          ? 'border-primary bg-primary/10'
                          : 'border-transparent hover:border-border hover:bg-muted/50',
                      )}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-medium text-foreground">
                          #{tag.tag}
                        </span>
                        <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] tabular-nums">
                          <span className="text-muted-foreground">
                            {tag.articleCount}本
                          </span>
                          <span className="font-semibold text-foreground">
                            ♥ {formatNumber(tag.totalLikes)}
                          </span>
                          <span className="text-[10px] text-muted-foreground">
                            (平均 {tag.avgLikes.toFixed(1)})
                          </span>
                        </div>
                      </div>
                      <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-chart-1"
                          style={{ width: `${barPct}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* 3. PV vs Likes 4-Quadrant Analysis (Separated by Platform Group) */}
        <Card className="gap-3 py-4 shadow-2xs lg:col-span-4">
          <CardHeader className="px-4">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-sm font-semibold">
                PV × 反応 4象限診断
              </CardTitle>
              {hasZennScatter && hasQiitaScatter ? (
                <fieldset
                  className="m-0 flex items-center gap-1 border-0 p-0"
                  aria-label="散布図の対象媒体を切替"
                >
                  {(
                    [
                      ['Zenn', 'Zenn(30日)'],
                      ['Qiita', 'Qiita(累計)'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={activeScatterPlatform === key}
                      onClick={() => setScatterPlatform(key)}
                      className={cn(
                        'rounded border px-1.5 py-0.5 text-[10px] font-medium transition-colors',
                        activeScatterPlatform === key
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border bg-background text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </fieldset>
              ) : null}
            </div>
            <CardDescription className="text-xs">
              {activeBenchmark.sampleCount > 0 ? (
                activeScatterPlatform === 'Zenn' ? (
                  <>
                    Zenn 30日PV 中央値{' '}
                    {formatNumber(activeBenchmark.medianViews)} ·
                    基準反応比(参考) {formatPercent(activeBenchmark.avgRate)}
                  </>
                ) : (
                  <>
                    Qiita 累計PV 中央値{' '}
                    {formatNumber(activeBenchmark.medianViews)} · 基準いいね率{' '}
                    {formatPercent(activeBenchmark.avgRate)}
                  </>
                )
              ) : (
                '比較可能なPV・反応比データがありません'
              )}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 px-4">
            {/* Clickable Quadrant Filter Pills */}
            <div className="grid grid-cols-2 gap-1.5">
              {(
                ['star', 'rewrite', 'promote', 'growing'] as ArticleQuadrant[]
              ).map((q) => {
                const meta = QUADRANT_META[q];
                const active = quadrantFilter === q;
                return (
                  <button
                    key={q}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setQuadrantFilter(active ? 'all' : q)}
                    className={cn(
                      'flex items-center justify-between rounded-md border px-2 py-1.5 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-ring',
                      active
                        ? 'border-primary bg-primary/10 font-semibold'
                        : 'border-border bg-background/60 hover:bg-muted/50',
                    )}
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      <span
                        className="size-2 shrink-0 rounded-full"
                        style={{ backgroundColor: meta.color }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{meta.label}</span>
                    </span>
                    <span className="font-mono font-bold tabular-nums">
                      {activeQuadrantCounts[q]}
                    </span>
                  </button>
                );
              })}
            </div>

            {scatterPoints.length > 0 ? (
              <div className="h-[195px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart
                    margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="var(--border)"
                    />
                    <XAxis
                      type="number"
                      dataKey="views"
                      name={
                        activeScatterPlatform === 'Zenn' ? '30日PV' : '累計PV'
                      }
                      tickLine={false}
                      axisLine={false}
                      tick={{ fill: 'var(--muted-foreground)', fontSize: 10 }}
                      tickFormatter={(v) => formatCompactNumber(Number(v))}
                    />
                    <YAxis
                      type="number"
                      dataKey="likes"
                      name="いいね"
                      tickLine={false}
                      axisLine={false}
                      tick={{ fill: 'var(--muted-foreground)', fontSize: 10 }}
                    />
                    <ZAxis range={[44, 44]} />
                    {activeBenchmark.medianViews > 0 ? (
                      <ReferenceLine
                        x={activeBenchmark.medianViews}
                        stroke="var(--muted-foreground)"
                        strokeDasharray="3 3"
                        strokeOpacity={0.6}
                      />
                    ) : null}
                    <Tooltip
                      cursor={{ strokeDasharray: '3 3' }}
                      content={({ active, payload }) => {
                        const pt = payload?.[0]?.payload as
                          | (typeof scatterPoints)[number]
                          | undefined;
                        if (!active || !pt) return null;
                        const pvLabel = pt.isReferenceRate
                          ? '30日 PV'
                          : '累計 PV';
                        const likesLabel = pt.isReferenceRate
                          ? 'Zenn 累計いいね'
                          : 'Qiita 累計いいね';
                        const rateLabel = pt.isReferenceRate
                          ? '反応比(参考)'
                          : 'いいね率';
                        return (
                          <CockpitTooltip
                            active
                            label={pt.title}
                            payload={[
                              {
                                name: pvLabel,
                                value: pt.views,
                                color: 'var(--chart-1)',
                              },
                              {
                                name: likesLabel,
                                value: pt.likes,
                                color: 'var(--chart-2)',
                              },
                              {
                                name: rateLabel,
                                value:
                                  pt.likeRate !== null ? pt.likeRate * 100 : 0,
                                color: QUADRANT_META[pt.quadrant].color,
                              },
                            ]}
                            valueFormatter={(val, name) =>
                              name === rateLabel
                                ? `${val.toFixed(1)}% (${QUADRANT_META[pt.quadrant].label})`
                                : formatNumber(val)
                            }
                          />
                        );
                      }}
                    />
                    <Scatter data={scatterPoints} name="記事">
                      {scatterPoints.map((pt) => (
                        <Cell
                          key={pt.id}
                          fill={QUADRANT_META[pt.quadrant].color}
                          fillOpacity={0.85}
                        />
                      ))}
                    </Scatter>
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="py-10 text-center text-xs text-muted-foreground">
                比較可能なPV・反応比を持つ記事がありません。
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Articles Explorer Card */}
      <Card className="gap-3 py-4 shadow-2xs">
        <CardHeader className="space-y-3 px-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-sm font-semibold sm:text-base">
                公開記事・Book エクスプローラー
              </CardTitle>
              <CardDescription className="text-xs">
                表示中 {filteredAndSorted.length} / {articles.totalCount} 件
                （Zenn GA4 PV・Qiita PV・LAPRAS タグ統合済み）
              </CardDescription>
            </div>
            {hasActiveFilter ? (
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={clearFilters}
                className="w-fit gap-1"
              >
                <X className="size-3" aria-hidden="true" />
                フィルタをリセット
              </Button>
            ) : null}
          </div>

          {/* Search & Filter Controls */}
          <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
            <div className="relative flex-1 md:max-w-sm">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="タイトル・タグで検索..."
                aria-label="記事をタイトルまたはタグで検索"
                className="cockpit-control w-full rounded-md border border-input bg-background py-1.5 pr-3 pl-8 text-xs text-foreground placeholder:text-muted-foreground focus:border-ring focus:ring-1 focus:ring-ring focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['all', 'すべて'],
                  ['zenn', 'Zenn'],
                  ['qiita', 'Qiita'],
                  ['cross', '重複投稿'],
                  ['book', 'Book'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={platformFilter === key}
                  onClick={() => setPlatformFilter(key)}
                  className={cn(
                    'cockpit-control rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
                    platformFilter === key
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground',
                  )}
                >
                  {label}
                </button>
              ))}

              {selectedTag ? (
                <Badge variant="default" className="gap-1 py-1 text-xs">
                  #{selectedTag}
                  <button
                    type="button"
                    onClick={() => setSelectedTag(null)}
                    aria-label={`${selectedTag} タグフィルタを解除`}
                    className="rounded-full hover:opacity-80"
                  >
                    <X className="size-3" />
                  </button>
                </Badge>
              ) : null}
            </div>
          </div>

          {/* Mobile Sort Controls (matches all desktop keys & directions) */}
          <div className="flex items-center justify-between gap-2 md:hidden">
            <label
              htmlFor="mobile-article-sort"
              className="text-xs text-muted-foreground"
            >
              並び替え
            </label>
            <div className="flex items-center gap-1.5">
              <select
                id="mobile-article-sort"
                value={sortKey}
                onChange={(e) => {
                  setSortKey(e.target.value as ArticleSortKey);
                }}
                className="cockpit-control rounded-md border border-input bg-background px-2.5 py-1 text-xs text-foreground"
              >
                <option value="views">PV</option>
                <option value="likes">いいね</option>
                <option value="likeRate">反応比 / いいね率</option>
                <option value="stocks">ストック</option>
                <option value="date">公開 / 更新日</option>
                <option value="title">タイトル</option>
              </select>
              <button
                type="button"
                onClick={() =>
                  setSortDir((prev) =>
                    prev === 'descending' ? 'ascending' : 'descending',
                  )
                }
                aria-label={
                  sortDir === 'descending'
                    ? '現在: 降順（タップで昇順に切替）'
                    : '現在: 昇順（タップで降順に切替）'
                }
                className="cockpit-control rounded-md border border-input bg-background px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted"
              >
                {sortDir === 'descending' ? '降順 ↓' : '昇順 ↑'}
              </button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="px-4">
          <output className="sr-live">{sortAnnouncement}</output>

          {filteredAndSorted.length === 0 ? (
            <div className="rounded-lg border border-dashed py-10 text-center text-xs text-muted-foreground">
              条件に一致する記事が見つかりませんでした。
            </div>
          ) : (
            <>
              {/* Mobile Compact Metric Cards (< md) */}
              <div className="space-y-2.5 md:hidden">
                {filteredAndSorted.map((art) => (
                  <ArticleMobileCard
                    key={art.id}
                    article={art}
                    onTagClick={(tag) => setSelectedTag(tag)}
                  />
                ))}
              </div>

              {/* Desktop High-Density Sortable Table (>= md) */}
              <section
                // biome-ignore lint/a11y/noNoninteractiveTabindex: Scrollable table region requires keyboard focusability
                tabIndex={0}
                aria-label="公開記事データテーブル"
                className="cockpit-scroll hidden max-h-[560px] overflow-auto rounded-lg border md:block"
              >
                <Table>
                  <TableHeader className="sticky top-0 z-10 bg-muted/90 backdrop-blur-sm">
                    <TableRow className="hover:bg-transparent">
                      <SortableTableHead
                        columnKey="title"
                        label="タイトル / タグ"
                        activeKey={sortKey}
                        direction={sortDir}
                        onSort={handleSort}
                        className="min-w-[280px]"
                      />
                      <TableHead className="w-[84px] text-xs font-semibold text-muted-foreground">
                        診断
                      </TableHead>
                      <SortableTableHead
                        columnKey="views"
                        label="PV"
                        activeKey={sortKey}
                        direction={sortDir}
                        onSort={handleSort}
                        align="right"
                        className="w-[96px]"
                      />
                      <SortableTableHead
                        columnKey="likes"
                        label="いいね"
                        activeKey={sortKey}
                        direction={sortDir}
                        onSort={handleSort}
                        align="right"
                        className="w-[84px]"
                      />
                      <SortableTableHead
                        columnKey="stocks"
                        label="ストック"
                        activeKey={sortKey}
                        direction={sortDir}
                        onSort={handleSort}
                        align="right"
                        className="w-[84px]"
                      />
                      <SortableTableHead
                        columnKey="likeRate"
                        label="反応比"
                        activeKey={sortKey}
                        direction={sortDir}
                        onSort={handleSort}
                        align="right"
                        className="w-[100px]"
                      />
                      <SortableTableHead
                        columnKey="date"
                        label="公開 / 更新日"
                        activeKey={sortKey}
                        direction={sortDir}
                        onSort={handleSort}
                        align="right"
                        className="w-[112px]"
                      />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredAndSorted.map((art) => {
                      const qMeta = QUADRANT_META[art.quadrant];
                      return (
                        <TableRow key={art.id} className="group">
                          <TableCell className="max-w-[420px] py-2.5 whitespace-normal">
                            <div className="flex items-start gap-2">
                              <div className="mt-0.5 flex shrink-0 items-center gap-1">
                                {art.platforms.map((p) => (
                                  <a
                                    key={`${p.type}-${p.url}`}
                                    href={p.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    aria-label={`${p.type}で開く: ${art.title}`}
                                    className={cn(
                                      'transition-opacity hover:opacity-80',
                                      p.type === 'Zenn'
                                        ? 'text-[#3EA8FF]'
                                        : 'text-[#55C500]',
                                    )}
                                  >
                                    {p.type === 'Zenn' ? (
                                      <SiZenn className="size-3.5" />
                                    ) : (
                                      <SiQiita className="size-3.5" />
                                    )}
                                  </a>
                                ))}
                              </div>
                              <div className="min-w-0 space-y-1">
                                <a
                                  href={art.primaryUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="line-clamp-1 text-xs font-medium text-foreground hover:text-primary hover:underline"
                                  title={art.title}
                                >
                                  {art.emoji ? `${art.emoji} ` : ''}
                                  {art.title}
                                </a>
                                {art.tags.length > 0 ? (
                                  <div className="flex flex-wrap gap-1">
                                    {art.tags.slice(0, 4).map((tag) => (
                                      <button
                                        key={tag}
                                        type="button"
                                        onClick={() => setSelectedTag(tag)}
                                        className="rounded bg-secondary px-1.5 py-0.5 text-[10px] text-secondary-foreground transition-colors hover:bg-primary hover:text-primary-foreground"
                                      >
                                        {tag}
                                      </button>
                                    ))}
                                  </div>
                                ) : null}
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="py-2.5">
                            <span
                              className={cn(
                                'inline-flex rounded px-1.5 py-0.5 text-[10px] font-semibold',
                                qMeta.badgeClass,
                              )}
                            >
                              {qMeta.label}
                            </span>
                          </TableCell>
                          <TableCell className="py-2.5 text-right font-mono text-xs tabular-nums">
                            {art.hasViews ? (
                              <div className="space-y-0.5">
                                {art.zennViews > 0 ? (
                                  <div>
                                    <span className="font-semibold text-foreground">
                                      {formatNumber(art.zennViews)}
                                    </span>
                                    <span className="ml-1 text-[10px] text-muted-foreground">
                                      {art.isCrossPosted ? 'Zenn 30日' : '30日'}
                                    </span>
                                  </div>
                                ) : null}
                                {art.qiitaViews !== null ? (
                                  <div>
                                    <span className="font-semibold text-foreground">
                                      {formatNumber(art.qiitaViews)}
                                    </span>
                                    <span className="ml-1 text-[10px] text-muted-foreground">
                                      {art.isCrossPosted
                                        ? 'Qiita 累計'
                                        : '累計'}
                                    </span>
                                  </div>
                                ) : null}
                                {art.zennUsers !== null && art.zennUsers > 0 ? (
                                  <div className="text-[10px] text-muted-foreground">
                                    {formatNumber(art.zennUsers)} UU
                                  </div>
                                ) : null}
                              </div>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell className="py-2.5 text-right font-mono text-xs font-semibold tabular-nums">
                            {formatNumber(art.totalLikes)}
                          </TableCell>
                          <TableCell className="py-2.5 text-right font-mono text-xs tabular-nums text-muted-foreground">
                            {formatNumber(art.totalStocks)}
                          </TableCell>
                          <TableCell
                            className="py-2.5 text-right font-mono text-xs tabular-nums"
                            title={
                              art.likeRate === null
                                ? '同一媒体のPVデータがないか、期間混在の重複投稿のため未算出'
                                : art.isReferenceRate
                                  ? 'Zenn 参考比: 累計いいね ÷ 直近30日 GA4 PV'
                                  : 'Qiita いいね率: 累計いいね ÷ 累計PV'
                            }
                          >
                            <span
                              className={cn(
                                art.quadrant === 'rewrite' &&
                                  'font-semibold text-status-warning',
                                art.quadrant === 'star' &&
                                  'font-semibold text-status-positive',
                                art.quadrant === 'promote' &&
                                  'font-semibold text-status-info',
                              )}
                            >
                              {formatPercent(art.likeRate)}
                            </span>
                            {art.likeRate !== null && art.isReferenceRate ? (
                              <span className="ml-0.5 font-sans text-[9px] text-muted-foreground">
                                参考
                              </span>
                            ) : null}
                          </TableCell>
                          <TableCell className="py-2.5 text-right font-mono text-xs tabular-nums text-muted-foreground">
                            {formatShortDate(art.date)}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </section>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function ArticleMobileCard({
  article,
  onTagClick,
}: {
  article: EnrichedArticle;
  onTagClick: (tag: string) => void;
}) {
  const qMeta = QUADRANT_META[article.quadrant];
  return (
    <article className="rounded-lg border bg-background/70 p-3 space-y-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {article.platforms.map((p) => (
            <a
              key={`${p.type}-${p.url}`}
              href={p.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${p.type}で記事を開く`}
              className={
                p.type === 'Zenn' ? 'text-[#3EA8FF]' : 'text-[#55C500]'
              }
            >
              {p.type === 'Zenn' ? (
                <SiZenn className="size-4" />
              ) : (
                <SiQiita className="size-4" />
              )}
            </a>
          ))}
          <span
            className={cn(
              'rounded px-1.5 py-0.5 text-[10px] font-semibold',
              qMeta.badgeClass,
            )}
          >
            {qMeta.label}
          </span>
        </div>
        <time
          dateTime={article.date}
          className="font-mono text-[11px] tabular-nums text-muted-foreground"
        >
          {formatShortDate(article.date)}
        </time>
      </div>

      <a
        href={article.primaryUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-start gap-1 text-sm font-medium leading-snug text-foreground hover:text-primary hover:underline"
      >
        <span>
          {article.emoji ? `${article.emoji} ` : ''}
          {article.title}
        </span>
        <ExternalLink
          className="mt-1 size-3 shrink-0 opacity-50"
          aria-hidden="true"
        />
      </a>

      {/* 4-cell KPI Mini-Grid */}
      <div className="grid grid-cols-4 gap-1.5 rounded-md bg-muted/50 p-2 text-center">
        <div>
          <span className="block text-[10px] text-muted-foreground">PV</span>
          {article.hasViews ? (
            <div className="font-mono text-xs font-semibold tabular-nums">
              {article.zennViews > 0 ? (
                <div>
                  {formatCompactNumber(article.zennViews)}
                  <span className="ml-0.5 text-[9px] font-normal text-muted-foreground">
                    30日
                  </span>
                </div>
              ) : null}
              {article.qiitaViews !== null ? (
                <div>
                  {formatCompactNumber(article.qiitaViews)}
                  <span className="ml-0.5 text-[9px] font-normal text-muted-foreground">
                    累計
                  </span>
                </div>
              ) : null}
            </div>
          ) : (
            <span className="font-mono text-xs font-semibold tabular-nums">
              —
            </span>
          )}
        </div>
        <div>
          <span className="flex items-center justify-center gap-0.5 text-[10px] text-muted-foreground">
            <Heart className="size-2.5" aria-hidden="true" />
            いいね
          </span>
          <span className="font-mono text-xs font-semibold tabular-nums">
            {formatNumber(article.totalLikes)}
          </span>
        </div>
        <div>
          <span className="flex items-center justify-center gap-0.5 text-[10px] text-muted-foreground">
            <Bookmark className="size-2.5" aria-hidden="true" />
            ストック
          </span>
          <span className="font-mono text-xs font-semibold tabular-nums">
            {formatNumber(article.totalStocks)}
          </span>
        </div>
        <div>
          <span className="block text-[10px] text-muted-foreground">
            {article.isReferenceRate ? '反応比(参考)' : 'いいね率'}
          </span>
          <span className="font-mono text-xs font-semibold tabular-nums">
            {formatPercent(article.likeRate)}
          </span>
        </div>
      </div>

      {article.tags.length > 0 ? (
        <div className="flex flex-wrap gap-1">
          {article.tags.slice(0, 4).map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => onTagClick(tag)}
              className="rounded bg-secondary px-1.5 py-0.5 text-[10px] text-secondary-foreground"
            >
              #{tag}
            </button>
          ))}
        </div>
      ) : null}
    </article>
  );
}
