'use client';

import {
  Activity,
  BookOpen,
  GitBranch,
  LayoutDashboard,
  Package,
  RefreshCw,
} from 'lucide-react';
import { useRef } from 'react';
import { ModeToggle } from '@/components/mode-toggle';
import { Button } from '@/components/ui/button';
import { formatDateTime, formatRelativeTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { CockpitTab } from '@/types/dashboard';

interface CockpitHeaderProps {
  updatedAt: string;
  now?: Date;
  activeTab: CockpitTab;
  onTabChange: (tab: CockpitTab) => void;
  onRefresh: () => void;
  isRefreshing: boolean;
  counts: {
    insights: number;
    articles: number;
    packages: number;
    repos: number;
  };
}

interface TabDef {
  id: CockpitTab;
  label: string;
  shortLabel: string;
  icon: typeof LayoutDashboard;
  count?: number;
}

export function CockpitHeader({
  updatedAt,
  now,
  activeTab,
  onTabChange,
  onRefresh,
  isRefreshing,
  counts,
}: CockpitHeaderProps) {
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const tabs: TabDef[] = [
    {
      id: 'overview',
      label: 'Overview',
      shortLabel: 'Overview',
      icon: LayoutDashboard,
      count: counts.insights > 0 ? counts.insights : undefined,
    },
    {
      id: 'articles',
      label: 'Articles',
      shortLabel: 'Articles',
      icon: BookOpen,
      count: counts.articles,
    },
    {
      id: 'oss',
      label: 'OSS & npm',
      shortLabel: 'npm',
      icon: Package,
      count: counts.packages,
    },
    {
      id: 'github',
      label: 'GitHub',
      shortLabel: 'GitHub',
      icon: GitBranch,
      count: counts.repos,
    },
  ];

  const handleSelect = (tabId: CockpitTab) => {
    onTabChange(tabId);
    const el = tabRefs.current[tabId];
    el?.scrollIntoView({
      block: 'nearest',
      inline: 'nearest',
    });
  };

  const handleKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    let nextIndex: number | null = null;
    if (e.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
    else if (e.key === 'ArrowLeft')
      nextIndex = (index - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') nextIndex = 0;
    else if (e.key === 'End') nextIndex = tabs.length - 1;

    if (nextIndex !== null) {
      e.preventDefault();
      const target = tabs[nextIndex];
      handleSelect(target.id);
      tabRefs.current[target.id]?.focus();
    }
  };

  return (
    <header className="sticky top-0 z-30 border-b bg-background/92 pt-[env(safe-area-inset-top,0px)] backdrop-blur-md">
      {/* Row 1: Identity + Sync & Controls */}
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-2 px-3 py-2 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className="flex size-8 shrink-0 items-center justify-center rounded-lg border bg-card text-primary shadow-2xs"
            aria-hidden="true"
          >
            <Activity className="size-4" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-base font-bold tracking-tight sm:text-lg">
              CiderJS Cockpit
            </h1>
            <p className="hidden text-[11px] text-muted-foreground sm:block">
              個人開発・技術発信 運用アナリティクス
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <div
            className="flex items-center gap-1.5 rounded-md border bg-card px-2 py-1 text-[11px] text-muted-foreground shadow-2xs"
            title={`最終バッチ同期: ${formatDateTime(updatedAt)}`}
          >
            <span
              className="size-1.5 shrink-0 rounded-full bg-status-positive"
              aria-hidden="true"
            />
            <span className="hidden sm:inline">同期</span>
            <time
              dateTime={updatedAt}
              className="font-mono font-medium tabular-nums text-foreground"
            >
              {formatRelativeTime(updatedAt, now)}
            </time>
            <span className="hidden font-mono text-[10px] text-muted-foreground lg:inline">
              ({formatDateTime(updatedAt)})
            </span>
          </div>

          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            onClick={onRefresh}
            disabled={isRefreshing}
            aria-label="最新データを再読み込み"
            title="最新データを再読み込み"
            className="cockpit-control"
          >
            <RefreshCw
              className={cn('size-3.5', isRefreshing && 'animate-spin')}
              aria-hidden="true"
            />
          </Button>

          <ModeToggle />
        </div>
      </div>

      {/* Row 2: Single-row horizontally scrollable Tab Strip */}
      <div className="border-t bg-muted/30">
        <div className="mx-auto max-w-[1440px] px-2 sm:px-6">
          <div
            role="tablist"
            aria-label="コックピット表示セクション"
            className="tab-strip-scroll flex items-center gap-0.5 sm:gap-1"
          >
            {tabs.map((tab, index) => {
              const Icon = tab.icon;
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(node) => {
                    tabRefs.current[tab.id] = node;
                  }}
                  id={`tab-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  tabIndex={isSelected ? 0 : -1}
                  onClick={() => handleSelect(tab.id)}
                  onKeyDown={(e) => handleKeyDown(e, index)}
                  className={cn(
                    'cockpit-control relative flex shrink-0 snap-start items-center gap-1 px-2 py-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:gap-1.5 sm:px-3 sm:text-sm',
                    isSelected
                      ? 'text-foreground after:absolute after:inset-x-1 after:bottom-0 after:border-b-2 after:border-primary sm:after:inset-x-1.5'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                  <span className="sm:hidden">{tab.shortLabel}</span>
                  <span className="hidden sm:inline">{tab.label}</span>
                  {tab.count !== undefined ? (
                    <span
                      className={cn(
                        'rounded-full px-1.5 py-0.5 font-mono text-[10px] leading-none tabular-nums',
                        tab.id === 'overview'
                          ? 'bg-status-warning/15 text-status-warning'
                          : isSelected
                            ? 'bg-primary/12 text-primary'
                            : 'bg-muted text-muted-foreground',
                      )}
                    >
                      {tab.count}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </header>
  );
}
