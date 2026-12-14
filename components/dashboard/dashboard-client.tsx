'use client';

import { AlertCircle, AlertTriangle, RefreshCw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import useSWR from 'swr';
import { ArticlesTab } from '@/components/dashboard/articles-tab';
import { CockpitHeader } from '@/components/dashboard/cockpit-header';
import { GithubTab } from '@/components/dashboard/github-tab';
import { KpiStrip } from '@/components/dashboard/kpi-strip';
import { OssNpmTab } from '@/components/dashboard/oss-npm-tab';
import { OverviewTab } from '@/components/dashboard/overview-tab';
import { DashboardSkeleton } from '@/components/dashboard-skeleton';
import { Button } from '@/components/ui/button';
import { computeCockpitAnalytics } from '@/lib/analytics';
import type { CockpitTab, DashboardData } from '@/types/dashboard';

class DashboardFetchError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'DashboardFetchError';
    this.status = status;
  }
}

async function fetcher(url: string): Promise<DashboardData> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new DashboardFetchError(
      `Dashboard fetch failed: ${res.status}`,
      res.status,
    );
  }
  return res.json();
}

export function DashboardClient() {
  const [activeTab, setActiveTab] = useState<CockpitTab>('overview');
  const [now, setNow] = useState<Date>(() => new Date());

  // 画面を開きっぱなしにしても相対時間・経過日数・鮮度がズレないよう1分ごとに基準時刻を更新
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 60_000);
    return () => clearInterval(timer);
  }, []);

  const { data, error, isLoading, isValidating, mutate } = useSWR<
    DashboardData,
    Error
  >('/api/dashboard', fetcher, {
    revalidateOnFocus: true,
    refreshInterval: 60_000,
  });

  const analytics = useMemo(
    () => (data ? computeCockpitAnalytics(data, now) : null),
    [data, now],
  );
  const isNotFound =
    error instanceof DashboardFetchError && error.status === 404;

  const handleNavigate = (tab: CockpitTab, scrollTargetId?: string) => {
    setActiveTab(tab);
    if (scrollTargetId) {
      requestAnimationFrame(() => {
        document.getElementById(scrollTargetId)?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      });
    }
  };

  if (isLoading) {
    return <DashboardSkeleton />;
  }

  // 全画面エラーは表示できる正常データがない場合のみ（初回404はバッチ案内へ）
  if (error && !analytics && !isNotFound) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background p-6">
        <div className="w-full max-w-md rounded-xl border bg-card p-6 text-center shadow-sm space-y-3">
          <AlertCircle
            className="mx-auto size-8 text-destructive"
            aria-hidden="true"
          />
          <h1 className="text-base font-semibold text-foreground">
            ダッシュボードデータの取得に失敗しました
          </h1>
          <p className="text-xs text-muted-foreground">
            ネットワーク接続または API エンドポイントの状態を確認してください。
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void mutate()}
            className="gap-1.5"
          >
            <RefreshCw className="size-3.5" aria-hidden="true" />
            再試行する
          </Button>
        </div>
      </div>
    );
  }

  if (!analytics) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background p-6">
        <div className="w-full max-w-md rounded-xl border bg-card p-6 text-center shadow-sm space-y-3">
          <h1 className="text-base font-semibold text-foreground">
            表示できるデータがまだありません
          </h1>
          <p className="text-xs text-muted-foreground">
            先にバッチ更新 (`/api/batch/update`)
            を実行して最新データを取得してください。
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void mutate()}
            className="gap-1.5"
          >
            <RefreshCw className="size-3.5" aria-hidden="true" />
            再確認する
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-background text-foreground pb-[max(2rem,env(safe-area-inset-bottom,0px))]">
      <CockpitHeader
        updatedAt={analytics.updatedAt}
        now={now}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onRefresh={() => void mutate()}
        isRefreshing={isValidating}
        counts={{
          insights: analytics.insights.length,
          articles: analytics.articles.totalCount,
          packages: analytics.npm.packages.length,
          repos: analytics.github.ownedRepoCount,
        }}
      />

      <main className="mx-auto max-w-[1440px] space-y-4 px-3 py-4 sm:px-6">
        {error ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2 text-xs shadow-2xs"
          >
            <div className="flex items-center gap-2 text-status-warning">
              <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
              <span>
                {isNotFound
                  ? '最新データが見つかりませんでした。直前の正常データを表示しています。'
                  : '最新データの再取得に失敗しました。直前の正常データを表示しています。'}
              </span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => void mutate()}
              disabled={isValidating}
              className="gap-1"
            >
              <RefreshCw
                className={isValidating ? 'size-3 animate-spin' : 'size-3'}
                aria-hidden="true"
              />
              再試行
            </Button>
          </div>
        ) : null}

        <KpiStrip analytics={analytics} onNavigate={handleNavigate} />

        <div
          role="tabpanel"
          aria-labelledby={`tab-${activeTab}`}
          className="outline-none"
        >
          {activeTab === 'overview' ? (
            <OverviewTab
              analytics={analytics}
              onNavigateTab={(tab) => setActiveTab(tab)}
            />
          ) : null}
          {activeTab === 'articles' ? (
            <ArticlesTab analytics={analytics} />
          ) : null}
          {activeTab === 'oss' ? <OssNpmTab analytics={analytics} /> : null}
          {activeTab === 'github' ? <GithubTab analytics={analytics} /> : null}
        </div>
      </main>
    </div>
  );
}
