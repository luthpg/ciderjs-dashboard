'use client';

import { SiNpm } from '@icons-pack/react-simple-icons';
import {
  ArrowDownRight,
  ArrowUpRight,
  ExternalLink,
  Package,
  Scale,
  Sparkles,
  Terminal,
  TrendingUp,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CHART_PALETTE,
  CockpitTooltip,
  MiniSparkline,
} from '@/components/dashboard/chart-tooltip';
import {
  SortableTableHead,
  type SortDirection,
} from '@/components/dashboard/sortable-table-head';
import { Badge } from '@/components/ui/badge';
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
  formatBytes,
  formatCompactNumber,
  formatDeltaPercent,
  formatNumber,
  formatPercent,
  formatRelativeTime,
  formatShortDate,
} from '@/lib/format';
import { cn } from '@/lib/utils';
import type { CockpitAnalytics } from '@/types/dashboard';

interface OssNpmTabProps {
  analytics: CockpitAnalytics;
}

type ChartMode = 'aggregate' | 'packages';
type NpmSortKey = 'name' | 'weekly' | 'wow' | 'monthly' | 'size' | 'published';

const collator = new Intl.Collator('en', {
  numeric: true,
  sensitivity: 'base',
});

export function OssNpmTab({ analytics }: OssNpmTabProps) {
  const { npm, skills } = analytics;
  const [chartMode, setChartMode] = useState<ChartMode>('packages');
  const [hiddenPackages, setHiddenPackages] = useState<Set<string>>(new Set());
  const [sortKey, setSortKey] = useState<NpmSortKey>('monthly');
  const [sortDir, setSortDir] = useState<SortDirection>('descending');
  const [sortAnnouncement, setSortAnnouncement] = useState('');

  const packageKey = (name: string) => `pkg::${name}`;

  const effectiveHidden = useMemo(() => {
    const validNames = new Set(npm.packages.map((p) => p.name));
    const filtered = new Set<string>();
    for (const name of hiddenPackages) {
      if (validNames.has(name)) filtered.add(name);
    }
    if (npm.packages.length > 0 && filtered.size >= npm.packages.length) {
      return new Set<string>();
    }
    return filtered;
  }, [hiddenPackages, npm.packages]);

  const togglePackageVisibility = (pkgName: string) => {
    setHiddenPackages(() => {
      const next = new Set(effectiveHidden);
      if (next.has(pkgName)) {
        next.delete(pkgName);
      } else if (next.size < npm.packages.length - 1) {
        next.add(pkgName);
      }
      return next;
    });
  };

  const chartData = useMemo(
    () =>
      npm.dailySeries.map((pt) => {
        const namespaced: Record<string, number> = {};
        for (const [name, downloads] of Object.entries(pt.byPackage)) {
          namespaced[`pkg::${name}`] = downloads;
        }
        return {
          day: pt.day,
          label: pt.label,
          total: pt.total,
          movingAvg7d: pt.movingAvg7d,
          ...namespaced,
        };
      }),
    [npm.dailySeries],
  );

  const handleSort = (key: NpmSortKey) => {
    const nextDir: SortDirection =
      sortKey === key && sortDir === 'descending' ? 'ascending' : 'descending';
    setSortKey(key);
    setSortDir(nextDir);
    setSortAnnouncement(
      `${key} で${nextDir === 'ascending' ? '昇順' : '降順'}に並び替えました`,
    );
  };

  const sortedPackages = useMemo(() => {
    const factor = sortDir === 'ascending' ? 1 : -1;
    return [...npm.packages].sort((a, b) => {
      switch (sortKey) {
        case 'name':
          return factor * collator.compare(a.name, b.name);
        case 'weekly':
          return factor * (a.weeklyDownloads - b.weeklyDownloads);
        case 'wow':
          return compareNullableNumber(a.wowPercent, b.wowPercent, sortDir);
        case 'monthly':
          return factor * (a.monthlyDownloads - b.monthlyDownloads);
        case 'size':
          return compareNullableNumber(a.unpackedSize, b.unpackedSize, sortDir);
        case 'published':
          return compareNullableNumber(
            a.daysSincePublish,
            b.daysSincePublish,
            sortDir,
          );
        default:
          return 0;
      }
    });
  }, [npm.packages, sortKey, sortDir]);

  const visiblePackages = npm.packages.filter(
    (p) => !effectiveHidden.has(p.name),
  );

  return (
    <div className="space-y-4">
      {/* Top 4 KPI Tiles */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <div className="rounded-xl border bg-card p-3 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>月間合計 DL (30日)</span>
            <Package className="size-3.5 text-chart-1" aria-hidden="true" />
          </div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums sm:text-2xl">
            {formatNumber(npm.totalMonthlyDownloads)}
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            全 {npm.packages.length} パッケージ合算
          </p>
        </div>

        <div className="rounded-xl border bg-card p-3 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>週間 DL & 前週比</span>
            <TrendingUp className="size-3.5 text-chart-2" aria-hidden="true" />
          </div>
          <div className="mt-1 flex flex-wrap items-baseline gap-2">
            <span className="font-mono text-xl font-bold tabular-nums sm:text-2xl">
              {formatNumber(npm.totalWeeklyDownloads)}
            </span>
            <WowBadge percent={npm.overallWowPercent} />
          </div>
          <p className="mt-1 font-mono text-[11px] tabular-nums text-muted-foreground">
            前週:{' '}
            {npm.totalPreviousWeeklyDownloads !== null
              ? formatNumber(npm.totalPreviousWeeklyDownloads)
              : '—'}
          </p>
        </div>

        <div className="rounded-xl border bg-card p-3 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>平均 展開サイズ</span>
            <Scale className="size-3.5 text-chart-3" aria-hidden="true" />
          </div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums sm:text-2xl">
            {formatBytes(npm.avgUnpackedBytes)}
          </div>
          <p className="mt-1 font-mono text-[11px] tabular-nums text-muted-foreground">
            平均 Tarball: {formatBytes(npm.avgTarballBytes)}
          </p>
        </div>

        <div className="rounded-xl border bg-card p-3 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>主力パッケージ</span>
            <SiNpm className="size-3.5 text-[#CB3837]" aria-hidden="true" />
          </div>
          <div className="mt-1 truncate font-mono text-base font-bold sm:text-lg">
            {npm.packages[0]?.name ?? '—'}
          </div>
          <p className="mt-1 font-mono text-[11px] tabular-nums text-muted-foreground">
            シェア {formatPercent(npm.packages[0]?.monthlyShare)}
          </p>
        </div>
      </div>

      {/* 30-Day Daily Download Trend Chart */}
      <Card className="gap-3 py-4 shadow-2xs">
        <CardHeader className="flex flex-col gap-2.5 px-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-sm font-semibold sm:text-base">
              30日間 日別ダウンロード推移
            </CardTitle>
            <CardDescription className="text-xs">
              週末の谷と実トレンドを 7日移動平均 / パッケージ別比較で把握
            </CardDescription>
          </div>

          <fieldset
            className="m-0 flex items-center gap-1 border-0 p-0"
            aria-label="グラフ表示モード"
          >
            <button
              type="button"
              aria-pressed={chartMode === 'packages'}
              onClick={() => setChartMode('packages')}
              className={cn(
                'cockpit-control rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
                chartMode === 'packages'
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-background text-muted-foreground hover:text-foreground',
              )}
            >
              パッケージ別
            </button>
            <button
              type="button"
              aria-pressed={chartMode === 'aggregate'}
              onClick={() => setChartMode('aggregate')}
              className={cn(
                'cockpit-control rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
                chartMode === 'aggregate'
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-background text-muted-foreground hover:text-foreground',
              )}
            >
              合計 + 7日移動平均
            </button>
          </fieldset>
        </CardHeader>

        <CardContent className="space-y-3 px-4">
          {chartMode === 'packages' && npm.packages.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {npm.packages.map((pkg, idx) => {
                const isHidden = effectiveHidden.has(pkg.name);
                const color = CHART_PALETTE[idx % CHART_PALETTE.length];
                return (
                  <button
                    key={pkg.name}
                    type="button"
                    aria-pressed={!isHidden}
                    onClick={() => togglePackageVisibility(pkg.name)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] transition-opacity',
                      isHidden
                        ? 'border-border bg-muted/40 text-muted-foreground opacity-50'
                        : 'border-border bg-background text-foreground',
                    )}
                  >
                    <span
                      className="size-2 rounded-full"
                      style={{ backgroundColor: color }}
                      aria-hidden="true"
                    />
                    {pkg.name}
                  </button>
                );
              })}
            </div>
          ) : null}

          {chartData.length === 0 ? (
            <p className="py-12 text-center text-xs text-muted-foreground">
              日別ダウンロードデータがありません。
            </p>
          ) : (
            <div className="h-[260px] w-full sm:h-[290px]">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={chartData}
                  margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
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
                    minTickGap={22}
                    tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
                    tickFormatter={(v) => formatCompactNumber(Number(v))}
                  />
                  <Tooltip
                    content={({ active, payload, label }) => (
                      <CockpitTooltip
                        active={active}
                        label={label}
                        payload={payload?.map((p) => ({
                          name: p.name,
                          value: p.value as number,
                          color: p.color,
                        }))}
                        valueFormatter={(val) => `${formatNumber(val)} DL`}
                      />
                    )}
                  />
                  {chartMode === 'aggregate' ? (
                    <>
                      <Area
                        type="monotone"
                        dataKey="total"
                        name="日別合計 DL"
                        stroke="var(--chart-1)"
                        fill="var(--chart-1)"
                        fillOpacity={0.14}
                        strokeWidth={1.75}
                      />
                      <Line
                        type="monotone"
                        dataKey="movingAvg7d"
                        name="7日移動平均"
                        stroke="var(--chart-3)"
                        strokeWidth={2.2}
                        dot={false}
                      />
                    </>
                  ) : (
                    visiblePackages.map((pkg) => {
                      const originalIdx = npm.packages.findIndex(
                        (p) => p.name === pkg.name,
                      );
                      const color =
                        CHART_PALETTE[originalIdx % CHART_PALETTE.length];
                      return (
                        <Area
                          key={pkg.name}
                          type="monotone"
                          dataKey={packageKey(pkg.name)}
                          name={pkg.name}
                          stroke={color}
                          fill={color}
                          fillOpacity={0.09}
                          strokeWidth={2}
                        />
                      );
                    })
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Package Health & Size Table / Mobile Cards */}
      <Card className="gap-3 py-4 shadow-2xs">
        <CardHeader className="px-4">
          <CardTitle className="text-sm font-semibold sm:text-base">
            パッケージ別 成長・バンドルサイズ詳細
          </CardTitle>
          <CardDescription className="text-xs">
            週次トレンド、30日スパークライン、Gzip / Minified
            圧縮サイズ、最終公開鮮度
          </CardDescription>
        </CardHeader>

        <CardContent className="px-4">
          <output className="sr-live">{sortAnnouncement}</output>

          {sortedPackages.length === 0 ? (
            <p className="py-10 text-center text-xs text-muted-foreground">
              npm パッケージデータがありません。
            </p>
          ) : (
            <>
              {/* Mobile Cards (< md) */}
              <div className="space-y-2.5 md:hidden">
                {sortedPackages.map((pkg) => {
                  const trend =
                    pkg.wowPercent === null
                      ? 'flat'
                      : pkg.wowPercent > 0
                        ? 'up'
                        : pkg.wowPercent < 0
                          ? 'down'
                          : 'flat';
                  return (
                    <article
                      key={pkg.name}
                      className="rounded-lg border bg-background/70 p-3 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <a
                            href={pkg.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 font-mono text-sm font-semibold text-foreground hover:text-primary hover:underline"
                          >
                            <SiNpm
                              className="size-3.5 shrink-0 text-[#CB3837]"
                              aria-hidden="true"
                            />
                            <span className="truncate">{pkg.name}</span>
                            <ExternalLink
                              className="size-3 shrink-0 opacity-50"
                              aria-hidden="true"
                            />
                          </a>
                          <div className="mt-0.5 flex items-center gap-2 text-[11px] text-muted-foreground">
                            <Badge
                              variant="secondary"
                              className="px-1.5 py-0 font-mono text-[10px]"
                            >
                              v{pkg.version}
                            </Badge>
                            <span>
                              公開 {formatRelativeTime(pkg.lastPublished)}
                            </span>
                          </div>
                        </div>
                        <MiniSparkline
                          values={pkg.dailyDownloads.map((d) => d.downloads)}
                          trend={trend}
                          width={76}
                          height={24}
                        />
                      </div>

                      {pkg.description ? (
                        <p className="line-clamp-2 text-xs text-muted-foreground">
                          {pkg.description}
                        </p>
                      ) : null}

                      <div className="grid grid-cols-3 gap-2 rounded-md bg-muted/50 p-2 text-center">
                        <div>
                          <span className="block text-[10px] text-muted-foreground">
                            週次 / WoW
                          </span>
                          <div className="font-mono text-xs font-semibold tabular-nums">
                            {formatNumber(pkg.weeklyDownloads)}
                          </div>
                          <div className="mt-0.5 flex justify-center">
                            <WowBadge percent={pkg.wowPercent} />
                          </div>
                        </div>
                        <div>
                          <span className="block text-[10px] text-muted-foreground">
                            月間 DL
                          </span>
                          <div className="font-mono text-xs font-semibold tabular-nums">
                            {formatNumber(pkg.monthlyDownloads)}
                          </div>
                          <div className="font-mono text-[10px] text-muted-foreground">
                            {formatPercent(pkg.monthlyShare)}
                          </div>
                        </div>
                        <div>
                          <span className="block text-[10px] text-muted-foreground">
                            Unpacked / Tarball
                          </span>
                          <div className="font-mono text-xs font-semibold tabular-nums">
                            {formatBytes(pkg.unpackedSize)}
                          </div>
                          <div className="font-mono text-[10px] text-muted-foreground">
                            {formatBytes(pkg.tarballSize)}
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Desktop Table (>= md) */}
              <section
                // biome-ignore lint/a11y/noNoninteractiveTabindex: Scrollable table region requires keyboard focusability
                tabIndex={0}
                aria-label="npmパッケージ詳細テーブル"
                className="cockpit-scroll hidden overflow-x-auto rounded-lg border md:block"
              >
                <Table>
                  <TableHeader className="bg-muted/80">
                    <TableRow className="hover:bg-transparent">
                      <SortableTableHead
                        columnKey="name"
                        label="パッケージ"
                        activeKey={sortKey}
                        direction={sortDir}
                        onSort={handleSort}
                        className="min-w-[220px]"
                      />
                      <SortableTableHead
                        columnKey="weekly"
                        label="週次 DL"
                        activeKey={sortKey}
                        direction={sortDir}
                        onSort={handleSort}
                        align="right"
                      />
                      <SortableTableHead
                        columnKey="wow"
                        label="前週比"
                        activeKey={sortKey}
                        direction={sortDir}
                        onSort={handleSort}
                        align="right"
                      />
                      <TableHead className="w-[108px] text-center text-xs font-semibold text-muted-foreground">
                        30日推移
                      </TableHead>
                      <SortableTableHead
                        columnKey="monthly"
                        label="月間 DL"
                        activeKey={sortKey}
                        direction={sortDir}
                        onSort={handleSort}
                        align="right"
                      />
                      <SortableTableHead
                        columnKey="size"
                        label="Unpacked / Tarball"
                        activeKey={sortKey}
                        direction={sortDir}
                        onSort={handleSort}
                        align="right"
                      />
                      <SortableTableHead
                        columnKey="published"
                        label="最終公開"
                        activeKey={sortKey}
                        direction={sortDir}
                        onSort={handleSort}
                        align="right"
                      />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sortedPackages.map((pkg) => {
                      const trend =
                        pkg.wowPercent === null
                          ? 'flat'
                          : pkg.wowPercent > 0
                            ? 'up'
                            : pkg.wowPercent < 0
                              ? 'down'
                              : 'flat';
                      const isStale =
                        pkg.daysSincePublish !== null &&
                        pkg.daysSincePublish >= 180;
                      return (
                        <TableRow key={pkg.name}>
                          <TableCell className="max-w-[280px] py-2.5 whitespace-normal">
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-2">
                                <a
                                  href={pkg.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-foreground hover:text-primary hover:underline"
                                >
                                  <SiNpm
                                    className="size-3.5 shrink-0 text-[#CB3837]"
                                    aria-hidden="true"
                                  />
                                  <span>{pkg.name}</span>
                                </a>
                                <Badge
                                  variant="secondary"
                                  className="px-1.5 py-0 font-mono text-[10px]"
                                >
                                  v{pkg.version}
                                </Badge>
                              </div>
                              {pkg.description ? (
                                <p className="line-clamp-1 text-[11px] text-muted-foreground">
                                  {pkg.description}
                                </p>
                              ) : null}
                            </div>
                          </TableCell>
                          <TableCell className="py-2.5 text-right font-mono text-xs font-semibold tabular-nums">
                            {formatNumber(pkg.weeklyDownloads)}
                          </TableCell>
                          <TableCell className="py-2.5 text-right">
                            <WowBadge percent={pkg.wowPercent} />
                          </TableCell>
                          <TableCell className="py-2.5">
                            <div className="flex justify-center">
                              <MiniSparkline
                                values={pkg.dailyDownloads.map(
                                  (d) => d.downloads,
                                )}
                                trend={trend}
                              />
                            </div>
                          </TableCell>
                          <TableCell className="py-2.5 text-right">
                            <div className="font-mono text-xs font-semibold tabular-nums">
                              {formatNumber(pkg.monthlyDownloads)}
                            </div>
                            <div className="mt-1 ml-auto h-1 w-20 overflow-hidden rounded-full bg-muted">
                              <div
                                className="h-full rounded-full bg-chart-1"
                                style={{
                                  width: `${Math.max(4, pkg.monthlyShare * 100)}%`,
                                }}
                              />
                            </div>
                          </TableCell>
                          <TableCell className="py-2.5 text-right font-mono text-xs tabular-nums">
                            <div className="font-semibold text-foreground">
                              {formatBytes(pkg.unpackedSize)}
                            </div>
                            <div className="text-[10px] text-muted-foreground">
                              tarball {formatBytes(pkg.tarballSize)}
                              {pkg.compressionRatio !== null
                                ? ` (${Math.round(pkg.compressionRatio * 100)}%)`
                                : ''}
                            </div>
                          </TableCell>
                          <TableCell className="py-2.5 text-right font-mono text-xs tabular-nums">
                            <div
                              className={cn(
                                isStale
                                  ? 'font-semibold text-status-warning'
                                  : 'text-foreground',
                              )}
                            >
                              {formatShortDate(pkg.lastPublished)}
                            </div>
                            <div className="text-[10px] text-muted-foreground">
                              {formatRelativeTime(pkg.lastPublished)}
                            </div>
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

      {/* Agent Skills (skills.sh) */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-1.5 text-sm font-semibold">
                <Sparkles className="size-4 text-chart-4" aria-hidden="true" />
                Agent Skills (skills.sh)
              </CardTitle>
              <CardDescription className="text-xs">
                公開中の Agent Skills 累計インストール数（対象:{' '}
                {skills.sources.length > 0
                  ? skills.sources.join(', ')
                  : '未設定'}
                ）
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="font-mono text-[11px]">
                累計 {formatNumber(skills.totalInstalls)} installs
              </Badge>
              <Badge variant="secondary" className="font-mono text-[11px]">
                {skills.totalSkills} skills
              </Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {skills.items.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-8 text-center">
              <Sparkles
                className="size-6 text-muted-foreground/50"
                aria-hidden="true"
              />
              <p className="mt-2 text-xs text-muted-foreground">
                Agent Skills
                の統計データがまだありません。バッチ更新を実行すると表示されます。
              </p>
            </div>
          ) : (
            <>
              {/* Mobile cards */}
              <div className="space-y-2 md:hidden">
                {skills.items.map((skill) => (
                  <div
                    key={skill.id}
                    className="rounded-lg border bg-card/60 p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <a
                          href={skill.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-foreground hover:text-primary hover:underline"
                        >
                          <span>{skill.name}</span>
                          <ExternalLink
                            className="size-3 shrink-0 text-muted-foreground"
                            aria-hidden="true"
                          />
                        </a>
                        <div className="mt-0.5 text-[11px] text-muted-foreground">
                          {skill.source}
                        </div>
                      </div>
                      <div className="shrink-0 text-right font-mono tabular-nums">
                        <div className="text-sm font-bold text-foreground">
                          {formatNumber(skill.installs)}
                        </div>
                        <div className="text-[10px] text-muted-foreground">
                          installs
                        </div>
                      </div>
                    </div>
                    <div className="mt-2 flex items-center gap-1.5 rounded bg-muted/60 px-2 py-1 font-mono text-[10px] text-muted-foreground">
                      <Terminal
                        className="size-3 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="truncate">{skill.installCommand}</span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop table */}
              <div className="hidden overflow-x-auto md:block">
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="text-xs">Skill</TableHead>
                      <TableHead className="text-xs">Repository</TableHead>
                      <TableHead className="text-xs">Install Command</TableHead>
                      <TableHead className="text-right text-xs">
                        累計 Installs
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {skills.items.map((skill) => (
                      <TableRow key={skill.id}>
                        <TableCell className="py-2.5">
                          <a
                            href={skill.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-foreground hover:text-primary hover:underline"
                          >
                            <span>{skill.name}</span>
                            <ExternalLink
                              className="size-3 shrink-0 text-muted-foreground"
                              aria-hidden="true"
                            />
                          </a>
                        </TableCell>
                        <TableCell className="py-2.5">
                          <Badge
                            variant="secondary"
                            className="font-mono text-[10px]"
                          >
                            {skill.source}
                          </Badge>
                        </TableCell>
                        <TableCell className="py-2.5">
                          <code className="inline-flex items-center gap-1.5 rounded bg-muted/60 px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                            <Terminal
                              className="size-3 shrink-0"
                              aria-hidden="true"
                            />
                            {skill.installCommand}
                          </code>
                        </TableCell>
                        <TableCell className="py-2.5 text-right">
                          <div className="font-mono text-xs font-semibold tabular-nums">
                            {formatNumber(skill.installs)}
                          </div>
                          {skills.items.length > 1 ? (
                            <div className="mt-1 ml-auto h-1 w-20 overflow-hidden rounded-full bg-muted">
                              <div
                                className="h-full rounded-full bg-chart-4"
                                style={{
                                  width: `${Math.max(4, skill.installShare * 100)}%`,
                                }}
                              />
                            </div>
                          ) : null}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function WowBadge({ percent }: { percent: number | null }) {
  if (percent === null) {
    return (
      <span className="font-mono text-[11px] text-muted-foreground">—</span>
    );
  }
  const isUp = percent > 0;
  const isDown = percent < 0;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums',
        isUp && 'bg-status-positive/12 text-status-positive',
        isDown && 'bg-status-negative/12 text-status-negative',
        !isUp && !isDown && 'bg-muted text-muted-foreground',
      )}
    >
      {isUp ? (
        <ArrowUpRight className="size-3" aria-hidden="true" />
      ) : isDown ? (
        <ArrowDownRight className="size-3" aria-hidden="true" />
      ) : null}
      {formatDeltaPercent(percent)}
    </span>
  );
}
