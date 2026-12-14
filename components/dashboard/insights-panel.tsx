'use client';

import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import type {
  ActionableInsight,
  CockpitTab,
  InsightCategory,
  InsightSeverity,
} from '@/types/dashboard';

interface InsightsPanelProps {
  insights: ActionableInsight[];
  onNavigateTab: (tab: CockpitTab) => void;
}

const CATEGORY_LABELS: Record<'all' | InsightCategory, string> = {
  all: 'すべて',
  article: '記事改善',
  oss: 'OSS運用',
  trend: 'トレンド',
};

const SEVERITY_META: Record<
  InsightSeverity,
  {
    label: string;
    icon: typeof AlertTriangle;
    pillClass: string;
  }
> = {
  warning: {
    label: '要対応',
    icon: AlertTriangle,
    pillClass: 'bg-status-warning/14 text-status-warning',
  },
  opportunity: {
    label: '改善余地',
    icon: Sparkles,
    pillClass: 'bg-status-info/14 text-status-info',
  },
  momentum: {
    label: '好調・好機',
    icon: TrendingUp,
    pillClass: 'bg-status-positive/14 text-status-positive',
  },
};

export function InsightsPanel({ insights, onNavigateTab }: InsightsPanelProps) {
  const [category, setCategory] = useState<'all' | InsightCategory>('all');
  const [expanded, setExpanded] = useState(false);

  const counts = useMemo(() => {
    const map: Record<'all' | InsightCategory, number> = {
      all: insights.length,
      article: 0,
      oss: 0,
      trend: 0,
    };
    for (const item of insights) {
      map[item.category] += 1;
    }
    return map;
  }, [insights]);

  const filtered = useMemo(() => {
    if (category === 'all') return insights;
    return insights.filter((i) => i.category === category);
  }, [insights, category]);

  const visibleItems = expanded ? filtered : filtered.slice(0, 4);
  const hasMore = filtered.length > 4;

  return (
    <Card id="action-center" className="gap-3 py-4 shadow-2xs">
      <CardHeader className="flex flex-col gap-2.5 px-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2 text-sm font-semibold sm:text-base">
            <span>運用アクションセンター</span>
            <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-muted-foreground">
              {filtered.length}件
            </span>
          </CardTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">
            PV・いいね率・Open Issue・npm 前週比から優先アクションを自動抽出
          </p>
        </div>

        <fieldset
          className="m-0 flex flex-wrap items-center gap-1 border-0 p-0"
          aria-label="インサイトカテゴリ絞り込み"
        >
          {(['all', 'article', 'oss', 'trend'] as const).map((key) => {
            const active = category === key;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setCategory(key);
                  setExpanded(false);
                }}
                className={cn(
                  'cockpit-control inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring',
                  active
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                <span>{CATEGORY_LABELS[key]}</span>
                <span className="font-mono text-[10px] tabular-nums opacity-80">
                  {counts[key]}
                </span>
              </button>
            );
          })}
        </fieldset>
      </CardHeader>

      <CardContent className="px-4">
        {visibleItems.length === 0 ? (
          <div className="rounded-lg border border-dashed bg-muted/30 px-4 py-5 text-center text-xs text-muted-foreground">
            このカテゴリで検出された要対応・改善項目はありません。
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {visibleItems.map((item) => {
              const meta = SEVERITY_META[item.severity];
              const Icon = meta.icon;
              return (
                <article
                  key={item.id}
                  className="flex flex-col justify-between gap-2 rounded-lg border bg-background/60 p-3 transition-colors hover:bg-muted/40"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold',
                          meta.pillClass,
                        )}
                      >
                        <Icon className="size-3 shrink-0" aria-hidden="true" />
                        {meta.label}
                      </span>
                      <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums text-foreground">
                        {item.metricLabel}
                      </span>
                    </div>

                    <h3 className="line-clamp-1 text-xs font-semibold text-foreground sm:text-sm">
                      {item.title}
                    </h3>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {item.detail}
                    </p>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    {item.targetTab !== 'overview' ? (
                      <button
                        type="button"
                        onClick={() => onNavigateTab(item.targetTab)}
                        className="text-[11px] font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                      >
                        詳細タブで確認
                      </button>
                    ) : null}
                    {item.externalUrl ? (
                      <a
                        href={item.externalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground hover:underline"
                      >
                        <span>開く</span>
                        <ExternalLink className="size-3" aria-hidden="true" />
                      </a>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {hasMore ? (
          <div className="mt-3 flex justify-center">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setExpanded((prev) => !prev)}
              className="h-8 gap-1 text-xs text-muted-foreground"
            >
              {expanded ? (
                <>
                  <ChevronUp className="size-3.5" aria-hidden="true" />
                  <span>折りたたむ</span>
                </>
              ) : (
                <>
                  <ChevronDown className="size-3.5" aria-hidden="true" />
                  <span>他 {filtered.length - 4} 件を表示</span>
                </>
              )}
            </Button>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
