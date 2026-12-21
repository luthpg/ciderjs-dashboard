'use client';

import {
  AlertCircle,
  Archive,
  Clock,
  ExternalLink,
  GitFork,
  Search,
  Star,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CockpitTooltip,
  getLanguageColor,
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
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  formatBytes,
  formatCompactNumber,
  formatNumber,
  formatPercent,
  formatRelativeTime,
  formatShortDate,
  safeParseDate,
} from '@/lib/format';
import { cn, truncateByDisplayWidth } from '@/lib/utils';
import type { CockpitAnalytics, RepoFreshness } from '@/types/dashboard';

interface GithubTabProps {
  analytics: CockpitAnalytics;
}

type LangMode = 'repos' | 'bytes';
type RepoSortKey = 'name' | 'stars' | 'forks' | 'issues' | 'updated';

const FRESHNESS_META: Record<
  RepoFreshness,
  { label: string; badgeClass: string }
> = {
  active: {
    label: 'Active',
    badgeClass: 'bg-status-positive/14 text-status-positive',
  },
  moderate: {
    label: 'Moderate',
    badgeClass: 'bg-muted text-muted-foreground',
  },
  stale: {
    label: 'Stale',
    badgeClass: 'bg-status-warning/14 text-status-warning',
  },
};

const collator = new Intl.Collator('en', {
  numeric: true,
  sensitivity: 'base',
});

export function GithubTab({ analytics }: GithubTabProps) {
  const { github } = analytics;
  const [langMode, setLangMode] = useState<LangMode>('repos');
  const [query, setQuery] = useState('');
  const [selectedLang, setSelectedLang] = useState<string>('all');
  const [hideForks, setHideForks] = useState(true);
  const [hideArchived, setHideArchived] = useState(true);
  const [onlyWithIssues, setOnlyWithIssues] = useState(false);
  const [sortKey, setSortKey] = useState<RepoSortKey>('stars');
  const [sortDir, setSortDir] = useState<SortDirection>('descending');
  const [sortAnnouncement, setSortAnnouncement] = useState('');

  const hasLaprasBytes = github.languagesByBytes.length > 0;
  const activeLanguages =
    langMode === 'bytes' && hasLaprasBytes
      ? github.languagesByBytes
      : github.languagesByRepo;

  const availableLanguages = useMemo(() => {
    const counts = new Map<string, number>();
    for (const repo of github.repositories) {
      if (!repo.primaryLanguage) continue;
      counts.set(
        repo.primaryLanguage,
        (counts.get(repo.primaryLanguage) ?? 0) + 1,
      );
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || collator.compare(a[0], b[0]))
      .map(([lang]) => lang);
  }, [github.repositories]);

  const topReposData = useMemo(
    () =>
      github.repositories
        .filter((r) => !r.isFork && !r.isArchived)
        .sort((a, b) => b.stargazerCount - a.stargazerCount)
        .slice(0, 8)
        .map((r) => ({
          name: r.name,
          shortName: truncateByDisplayWidth(r.name, 11),
          stars: r.stargazerCount,
          forks: r.forkCount,
          issues: r.openIssueCount,
          url: r.url,
        })),
    [github.repositories],
  );

  const maxTopStars = Math.max(1, ...topReposData.map((r) => r.stars));

  const handleSort = (key: RepoSortKey) => {
    const nextDir: SortDirection =
      sortKey === key && sortDir === 'descending' ? 'ascending' : 'descending';
    setSortKey(key);
    setSortDir(nextDir);
    setSortAnnouncement(
      `${key} で${nextDir === 'ascending' ? '昇順' : '降順'}に並び替えました`,
    );
  };

  const filteredRepos = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = github.repositories.filter((repo) => {
      if (hideForks && repo.isFork) return false;
      if (hideArchived && repo.isArchived) return false;
      if (onlyWithIssues && repo.openIssueCount <= 0) return false;
      if (selectedLang !== 'all' && repo.primaryLanguage !== selectedLang)
        return false;
      if (q) {
        const matchName = repo.name.toLowerCase().includes(q);
        const matchDesc = (repo.description ?? '').toLowerCase().includes(q);
        if (!matchName && !matchDesc) return false;
      }
      return true;
    });

    const factor = sortDir === 'ascending' ? 1 : -1;
    return [...list].sort((a, b) => {
      switch (sortKey) {
        case 'name':
          return factor * collator.compare(a.name, b.name);
        case 'stars':
          return factor * (a.stargazerCount - b.stargazerCount);
        case 'forks':
          return factor * (a.forkCount - b.forkCount);
        case 'issues':
          return factor * (a.openIssueCount - b.openIssueCount);
        case 'updated': {
          const da = safeParseDate(a.pushedAt ?? a.updatedAt)?.getTime() ?? 0;
          const db = safeParseDate(b.pushedAt ?? b.updatedAt)?.getTime() ?? 0;
          return factor * (da - db);
        }
        default:
          return 0;
      }
    });
  }, [
    github.repositories,
    query,
    selectedLang,
    hideForks,
    hideArchived,
    onlyWithIssues,
    sortKey,
    sortDir,
  ]);

  return (
    <div className="space-y-4">
      {/* Top 4 KPI Tiles */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <div className="rounded-xl border bg-card p-3 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>総 Stars</span>
            <Star className="size-3.5 text-chart-3" aria-hidden="true" />
          </div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums sm:text-2xl">
            {formatNumber(github.totalStars)}
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            @{github.owner || 'github'} · 自作稼働 {github.ownedRepoCount} / 全{' '}
            {github.totalRepoCount}
          </p>
        </div>

        <div className="rounded-xl border bg-card p-3 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>総 Forks</span>
            <GitFork className="size-3.5 text-chart-1" aria-hidden="true" />
          </div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums sm:text-2xl">
            {formatNumber(github.totalForks)}
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Fork 比率{' '}
            {formatPercent(
              github.totalStars > 0
                ? github.totalForks / github.totalStars
                : null,
            )}
          </p>
        </div>

        <div className="rounded-xl border bg-card p-3 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>Open Issues</span>
            <AlertCircle
              className={cn(
                'size-3.5',
                github.totalOpenIssues > 0
                  ? 'text-status-warning'
                  : 'text-status-positive',
              )}
              aria-hidden="true"
            />
          </div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums sm:text-2xl">
            {formatNumber(github.totalOpenIssues)}
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            要対応 {github.reposWithIssuesCount} リポジトリ
          </p>
        </div>

        <div className="rounded-xl border bg-card p-3 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>自作公開リポ</span>
            <Clock className="size-3.5 text-chart-2" aria-hidden="true" />
          </div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums sm:text-2xl">
            {github.ownedRepoCount}
          </div>
          <p className="mt-1 font-mono text-[11px] tabular-nums text-muted-foreground">
            30日以内更新 {github.recentlyActiveRepoCount}件 · 全体{' '}
            {github.totalRepoCount}件
          </p>
        </div>
      </div>

      {/* Language Breakdown + Top Repos Chart */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Language Breakdown */}
        <Card className="gap-3 py-4 shadow-2xs lg:col-span-5">
          <CardHeader className="flex flex-col gap-2 px-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-sm font-semibold sm:text-base">
                技術スタック構成
              </CardTitle>
              <CardDescription className="text-xs">
                {langMode === 'bytes' && hasLaprasBytes
                  ? 'LAPRAS 集計のコード量比率（副言語を含む全体構成）'
                  : '主言語別の比率（クリックで下の表を絞り込み）'}
              </CardDescription>
            </div>
            {hasLaprasBytes ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-pressed={langMode === 'repos'}
                  onClick={() => setLangMode('repos')}
                  className={cn(
                    'rounded border px-2 py-0.5 text-[11px] font-medium',
                    langMode === 'repos'
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-background text-muted-foreground',
                  )}
                >
                  リポ数
                </button>
                <button
                  type="button"
                  aria-pressed={langMode === 'bytes'}
                  onClick={() => setLangMode('bytes')}
                  className={cn(
                    'rounded border px-2 py-0.5 text-[11px] font-medium',
                    langMode === 'bytes'
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-background text-muted-foreground',
                  )}
                >
                  コード量
                </button>
              </div>
            ) : null}
          </CardHeader>

          <CardContent className="space-y-3 px-4">
            {activeLanguages.length === 0 ? (
              <p className="py-10 text-center text-xs text-muted-foreground">
                言語データがありません。
              </p>
            ) : (
              <>
                {/* Stacked proportional bar */}
                <div className="flex h-3 w-full overflow-hidden rounded-full bg-muted">
                  {activeLanguages.slice(0, 7).map((lang) => (
                    <div
                      key={lang.name}
                      style={{
                        width: `${Math.max(2, lang.share * 100)}%`,
                        backgroundColor: getLanguageColor(lang.name),
                      }}
                      title={`${lang.name}: ${formatPercent(lang.share)}`}
                    />
                  ))}
                </div>

                {/* Language Rows */}
                <div className="space-y-1.5">
                  {activeLanguages.slice(0, 8).map((lang) => {
                    const isBytesMode = langMode === 'bytes' && hasLaprasBytes;
                    const isSelected =
                      !isBytesMode && selectedLang === lang.name;
                    const rowContent = (
                      <>
                        <span className="flex items-center gap-2 font-medium text-foreground">
                          <span
                            className="size-2.5 shrink-0 rounded-full"
                            style={{
                              backgroundColor: getLanguageColor(lang.name),
                            }}
                            aria-hidden="true"
                          />
                          {lang.name}
                        </span>
                        <span className="flex items-center gap-3 font-mono text-[11px] tabular-nums">
                          <span className="text-muted-foreground">
                            {isBytesMode
                              ? formatBytes(lang.value)
                              : `${lang.value} repo · ★${formatNumber(lang.secondaryValue ?? 0)}`}
                          </span>
                          <span className="w-10 text-right font-semibold text-foreground">
                            {formatPercent(lang.share)}
                          </span>
                        </span>
                      </>
                    );

                    if (isBytesMode) {
                      return (
                        <div
                          key={lang.name}
                          className="flex w-full items-center justify-between rounded-md border border-transparent px-2.5 py-1.5 text-xs"
                        >
                          {rowContent}
                        </div>
                      );
                    }

                    return (
                      <button
                        key={lang.name}
                        type="button"
                        onClick={() =>
                          setSelectedLang(isSelected ? 'all' : lang.name)
                        }
                        className={cn(
                          'flex w-full items-center justify-between rounded-md border px-2.5 py-1.5 text-xs transition-colors',
                          isSelected
                            ? 'border-primary bg-primary/10'
                            : 'border-transparent hover:border-border hover:bg-muted/50',
                        )}
                      >
                        {rowContent}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* Top Repos Star / Fork Comparison */}
        <Card className="gap-3 py-4 shadow-2xs lg:col-span-7">
          <CardHeader className="px-4">
            <CardTitle className="text-sm font-semibold sm:text-base">
              注目リポジトリ Top 8 (Stars & Forks)
            </CardTitle>
            <CardDescription className="text-xs">
              非 Fork・非 Archive リポジトリの Star 上位比較
            </CardDescription>
          </CardHeader>
          <CardContent className="px-4">
            {topReposData.length === 0 ? (
              <p className="py-10 text-center text-xs text-muted-foreground">
                表示できるリポジトリがありません。
              </p>
            ) : (
              <>
                {/* Mobile ranked bars (< sm) */}
                <div className="space-y-2 sm:hidden">
                  {topReposData.map((repo) => (
                    <a
                      key={repo.name}
                      href={repo.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block rounded-lg border bg-background/60 p-2.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-mono font-semibold text-foreground">
                          {repo.name}
                        </span>
                        <span className="shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground">
                          ★ {formatNumber(repo.stars)} · ⑂{' '}
                          {formatNumber(repo.forks)}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-chart-3"
                          style={{
                            width: `${Math.max(4, (repo.stars / maxTopStars) * 100)}%`,
                          }}
                        />
                      </div>
                    </a>
                  ))}
                </div>

                {/* Desktop horizontal BarChart (>= sm) */}
                <div className="hidden h-[265px] w-full sm:block">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={topReposData}
                      layout="vertical"
                      margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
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
                        tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
                        tickFormatter={(v) => formatCompactNumber(Number(v))}
                      />
                      <YAxis
                        type="category"
                        dataKey="shortName"
                        width={145}
                        interval={0}
                        tickLine={false}
                        axisLine={false}
                        tick={{ fill: 'var(--foreground)', fontSize: 11 }}
                      />
                      <Tooltip
                        cursor={{ fill: 'var(--muted)', opacity: 0.45 }}
                        content={({ active, payload }) => {
                          const item = payload?.[0]?.payload as
                            | (typeof topReposData)[number]
                            | undefined;
                          if (!active || !item) return null;
                          return (
                            <CockpitTooltip
                              active
                              label={item.name}
                              payload={[
                                {
                                  name: 'Stars',
                                  value: item.stars,
                                  color: 'var(--chart-3)',
                                },
                                {
                                  name: 'Forks',
                                  value: item.forks,
                                  color: 'var(--chart-1)',
                                },
                                {
                                  name: 'Open Issues',
                                  value: item.issues,
                                  color: 'var(--chart-5)',
                                },
                              ]}
                            />
                          );
                        }}
                      />
                      <Bar
                        dataKey="stars"
                        name="Stars"
                        fill="var(--chart-3)"
                        radius={[0, 4, 4, 0]}
                        barSize={14}
                      />
                      <Bar
                        dataKey="forks"
                        name="Forks"
                        fill="var(--chart-1)"
                        radius={[0, 4, 4, 0]}
                        barSize={10}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Repository Operations Explorer */}
      <Card className="gap-3 py-4 shadow-2xs">
        <CardHeader className="space-y-3 px-4">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-sm font-semibold sm:text-base">
                リポジトリ運用・健全性一覧
              </CardTitle>
              <CardDescription className="text-xs">
                表示中 {filteredRepos.length} / {github.totalRepoCount} 件
              </CardDescription>
            </div>
          </div>

          {/* Filter Toolbar */}
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:max-w-xs">
                <Search
                  className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="リポジトリ名・説明で検索..."
                  aria-label="リポジトリを検索"
                  className="cockpit-control w-full rounded-md border border-input bg-background py-1.5 pr-3 pl-8 text-xs placeholder:text-muted-foreground focus:border-ring focus:ring-1 focus:ring-ring focus:outline-none"
                />
              </div>

              <select
                value={selectedLang}
                onChange={(e) => setSelectedLang(e.target.value)}
                aria-label="言語で絞り込み"
                className="cockpit-control rounded-md border border-input bg-background px-2.5 py-1.5 text-xs text-foreground"
              >
                <option value="all">すべての言語</option>
                {availableLanguages.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <FilterToggleChip
                label="Fork 除外"
                active={hideForks}
                onClick={() => setHideForks((v) => !v)}
              />
              <FilterToggleChip
                label="Archive 除外"
                active={hideArchived}
                onClick={() => setHideArchived((v) => !v)}
              />
              <FilterToggleChip
                label="Issue ありのみ"
                active={onlyWithIssues}
                onClick={() => setOnlyWithIssues((v) => !v)}
              />
            </div>
          </div>

          {/* Mobile Sort Controls (matches all desktop keys & directions) */}
          <div className="flex items-center justify-between gap-2 md:hidden">
            <label
              htmlFor="mobile-repo-sort"
              className="text-xs text-muted-foreground"
            >
              並び替え
            </label>
            <div className="flex items-center gap-1.5">
              <select
                id="mobile-repo-sort"
                value={sortKey}
                onChange={(e) => {
                  const nextKey = e.target.value as RepoSortKey;
                  setSortKey(nextKey);
                  setSortAnnouncement(
                    `${nextKey} で${sortDir === 'ascending' ? '昇順' : '降順'}に並び替えました`,
                  );
                }}
                className="cockpit-control rounded-md border border-input bg-background px-2.5 py-1 text-xs text-foreground"
              >
                <option value="stars">Stars</option>
                <option value="forks">Forks</option>
                <option value="issues">Open Issues</option>
                <option value="updated">鮮度 / 最終更新</option>
                <option value="name">リポジトリ</option>
              </select>
              <button
                type="button"
                onClick={() => {
                  const nextDir: SortDirection =
                    sortDir === 'descending' ? 'ascending' : 'descending';
                  setSortDir(nextDir);
                  setSortAnnouncement(
                    `${sortKey} で${nextDir === 'ascending' ? '昇順' : '降順'}に並び替えました`,
                  );
                }}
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

          {filteredRepos.length === 0 ? (
            <div className="rounded-lg border border-dashed py-10 text-center text-xs text-muted-foreground">
              条件に一致するリポジトリがありません。
            </div>
          ) : (
            <>
              {/* Mobile Cards (< md) */}
              <div className="space-y-2.5 md:hidden">
                {filteredRepos.map((repo) => {
                  const fMeta = FRESHNESS_META[repo.freshness];
                  return (
                    <article
                      key={repo.nameWithOwner}
                      className="rounded-lg border bg-background/70 p-3 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <a
                          href={repo.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-mono text-sm font-semibold text-foreground hover:text-primary hover:underline"
                        >
                          <span>{repo.name}</span>
                          <ExternalLink
                            className="size-3 shrink-0 opacity-50"
                            aria-hidden="true"
                          />
                        </a>
                        <span
                          className={cn(
                            'rounded px-1.5 py-0.5 text-[10px] font-semibold',
                            fMeta.badgeClass,
                          )}
                        >
                          {fMeta.label}
                        </span>
                      </div>

                      {repo.description ? (
                        <p className="line-clamp-2 text-xs text-muted-foreground">
                          {repo.description}
                        </p>
                      ) : null}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                        <div className="flex items-center gap-3 font-mono tabular-nums">
                          {repo.primaryLanguage ? (
                            <span className="inline-flex items-center gap-1 font-sans text-[11px]">
                              <span
                                className="size-2 rounded-full"
                                style={{
                                  backgroundColor: getLanguageColor(
                                    repo.primaryLanguage,
                                  ),
                                }}
                                aria-hidden="true"
                              />
                              {repo.primaryLanguage}
                            </span>
                          ) : null}
                          <span>★ {formatNumber(repo.stargazerCount)}</span>
                          <span>⑂ {formatNumber(repo.forkCount)}</span>
                          {repo.openIssueCount > 0 ? (
                            <a
                              href={`${repo.url}/issues`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-0.5 rounded bg-status-warning/14 px-1.5 py-0.5 text-[11px] font-semibold text-status-warning"
                            >
                              <AlertCircle
                                className="size-3"
                                aria-hidden="true"
                              />
                              {repo.openIssueCount}
                            </a>
                          ) : null}
                        </div>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {formatRelativeTime(repo.pushedAt ?? repo.updatedAt)}
                        </span>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Desktop Table (>= md) */}
              <section
                // biome-ignore lint/a11y/noNoninteractiveTabindex: Scrollable table region requires keyboard focusability
                tabIndex={0}
                aria-label="GitHubリポジトリ一覧テーブル"
                className="cockpit-scroll hidden max-h-[520px] overflow-auto rounded-lg border md:block"
              >
                <Table>
                  <TableHeader className="sticky top-0 z-10 bg-muted/90 backdrop-blur-sm">
                    <TableRow className="hover:bg-transparent">
                      <SortableTableHead
                        columnKey="name"
                        label="リポジトリ"
                        activeKey={sortKey}
                        direction={sortDir}
                        onSort={handleSort}
                        className="min-w-[260px]"
                      />
                      <SortableTableHead
                        columnKey="stars"
                        label="Stars"
                        activeKey={sortKey}
                        direction={sortDir}
                        onSort={handleSort}
                        align="right"
                        className="w-[88px]"
                      />
                      <SortableTableHead
                        columnKey="forks"
                        label="Forks"
                        activeKey={sortKey}
                        direction={sortDir}
                        onSort={handleSort}
                        align="right"
                        className="w-[82px]"
                      />
                      <SortableTableHead
                        columnKey="issues"
                        label="Open Issues"
                        activeKey={sortKey}
                        direction={sortDir}
                        onSort={handleSort}
                        align="right"
                        className="w-[106px]"
                      />
                      <SortableTableHead
                        columnKey="updated"
                        label="鮮度 / 最終更新"
                        activeKey={sortKey}
                        direction={sortDir}
                        onSort={handleSort}
                        align="right"
                        className="w-[160px]"
                      />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredRepos.map((repo) => {
                      const fMeta = FRESHNESS_META[repo.freshness];
                      return (
                        <TableRow key={repo.nameWithOwner}>
                          <TableCell className="max-w-[400px] py-2.5 whitespace-normal">
                            <div className="space-y-0.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <a
                                  href={repo.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="font-mono text-xs font-semibold text-foreground hover:text-primary hover:underline"
                                >
                                  {repo.name}
                                </a>
                                {repo.primaryLanguage ? (
                                  <span className="inline-flex items-center gap-1 rounded bg-secondary px-1.5 py-0.5 text-[10px] text-secondary-foreground">
                                    <span
                                      className="size-1.5 rounded-full"
                                      style={{
                                        backgroundColor: getLanguageColor(
                                          repo.primaryLanguage,
                                        ),
                                      }}
                                      aria-hidden="true"
                                    />
                                    {repo.primaryLanguage}
                                  </span>
                                ) : null}
                                {repo.isFork ? (
                                  <Badge
                                    variant="outline"
                                    className="px-1.5 py-0 text-[10px]"
                                  >
                                    Fork
                                  </Badge>
                                ) : null}
                                {repo.isArchived ? (
                                  <Badge
                                    variant="outline"
                                    className="gap-0.5 px-1.5 py-0 text-[10px] text-muted-foreground"
                                  >
                                    <Archive
                                      className="size-2.5"
                                      aria-hidden="true"
                                    />
                                    Archived
                                  </Badge>
                                ) : null}
                              </div>
                              {repo.description ? (
                                <p className="line-clamp-1 text-[11px] text-muted-foreground">
                                  {repo.description}
                                </p>
                              ) : null}
                            </div>
                          </TableCell>
                          <TableCell className="py-2.5 text-right font-mono text-xs font-semibold tabular-nums">
                            {formatNumber(repo.stargazerCount)}
                          </TableCell>
                          <TableCell className="py-2.5 text-right font-mono text-xs tabular-nums text-muted-foreground">
                            {formatNumber(repo.forkCount)}
                          </TableCell>
                          <TableCell className="py-2.5 text-right">
                            {repo.openIssueCount > 0 ? (
                              <a
                                href={`${repo.url}/issues`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded bg-status-warning/14 px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-status-warning hover:underline"
                              >
                                <AlertCircle
                                  className="size-3"
                                  aria-hidden="true"
                                />
                                {repo.openIssueCount}
                              </a>
                            ) : (
                              <span className="font-mono text-xs tabular-nums text-muted-foreground">
                                0
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="py-2.5 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <span
                                className={cn(
                                  'rounded px-1.5 py-0.5 text-[10px] font-semibold',
                                  fMeta.badgeClass,
                                )}
                              >
                                {fMeta.label}
                              </span>
                              <span
                                className="font-mono text-xs tabular-nums text-muted-foreground"
                                title={formatRelativeTime(
                                  repo.pushedAt ?? repo.updatedAt,
                                )}
                              >
                                {formatShortDate(
                                  repo.pushedAt ?? repo.updatedAt,
                                )}
                              </span>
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
    </div>
  );
}

function FilterToggleChip({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'cockpit-control rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
        active
          ? 'border-primary bg-primary text-primary-foreground'
          : 'border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground',
      )}
    >
      {label}
    </button>
  );
}
