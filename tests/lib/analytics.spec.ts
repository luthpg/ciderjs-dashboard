import { describe, expect, it } from 'vitest';
import {
  buildEnrichedArticles,
  buildGithubAnalytics,
  buildNpmAnalytics,
  buildPlatformComparison,
  computeCockpitAnalytics,
  extractZennSlug,
  matchGa4Stats,
  normalizePagePath,
} from '@/lib/analytics';
import { mockDashboardData } from '@/lib/mock-dashboard-data';
import type { DashboardData } from '@/types/dashboard';

const FIXED_NOW = new Date('2026-12-14T12:00:00Z');

describe('analytics engine', () => {
  describe('normalizePagePath, extractZennSlug & matchGa4Stats', () => {
    it('パスからクエリ・ハッシュ・末尾スラッシュを除いて正規化しスラッグ抽出できる', () => {
      expect(normalizePagePath('/luth/articles/react19-tips/?ref=x#top')).toBe(
        '/luth/articles/react19-tips',
      );
      expect(extractZennSlug('/luth/articles/react19-tips/?ref=x#top')).toBe(
        'react19-tips',
      );
      expect(extractZennSlug('')).toBeNull();
    });

    it('記事のGA4照合は正規化パス完全一致で行い、別パス同スラッグを混入しない', () => {
      const stats = [
        { path: '/luth/articles/ts', views: 100, users: 80 },
        { path: '/other/articles/ts', views: 900, users: 700 },
        { path: '/luth/articles/typescript-guide', views: 999, users: 888 },
      ];
      const matched = matchGa4Stats(stats, '/luth/articles/ts');
      expect(matched).toEqual({
        views: 100,
        users: 80,
        matched: true,
        matchedRows: 1,
      });
    });

    it('複数行または書籍の複数章が一致した場合、PVは合算し重複計上されるUUは null にする', () => {
      const stats = [
        { path: '/luth/books/my-book', views: 120, users: 90 },
        { path: '/luth/books/my-book/chapter-1', views: 80, users: 70 },
        { path: '/luth/books/my-book-2', views: 500, users: 400 },
      ];
      const matched = matchGa4Stats(stats, '/luth/books/my-book', {
        includeSubpaths: true,
      });
      expect(matched).toEqual({
        views: 200,
        users: null,
        matched: true,
        matchedRows: 2,
      });
    });
  });

  describe('buildEnrichedArticles & buildPlatformComparison', () => {
    it('Zenn・Qiita の一意な同一タイトル記事を名寄せし、LAPRAS タグ統合と期間混在ガードを行う', () => {
      const result = buildEnrichedArticles(mockDashboardData, FIXED_NOW);
      const crossPosted = result.items.find((a) =>
        a.title.includes('Tailwind CSS v4'),
      );

      expect(crossPosted).toBeDefined();
      expect(crossPosted?.isCrossPosted).toBe(true);
      expect(crossPosted?.platforms).toHaveLength(2);
      // Zenn 54 + Qiita 39 = 93
      expect(crossPosted?.totalLikes).toBe(93);
      // Zenn GA4 740 + Qiita 1120 = 1860
      expect(crossPosted?.totalViews).toBe(1860);
      // 30日GA4 PV と Qiita 累計PV の混在のため統合 likeRate は null、Zenn 単体率は保持
      expect(crossPosted?.likeRate).toBeNull();
      expect(crossPosted?.zennLikeRate).toBeCloseTo(54 / 740, 4);
      // タグ重複排除確認 (TailwindCSS, CSS, DesignSystem)
      expect(crossPosted?.tags).toEqual(
        expect.arrayContaining(['TailwindCSS', 'CSS', 'DesignSystem']),
      );
      expect(
        crossPosted?.tags.filter((t) => t.toLowerCase() === 'css'),
      ).toHaveLength(1);
    });

    it('同一媒体内で大文字小文字違いの別記事を誤って統合しない', () => {
      const data: DashboardData = {
        updatedAt: '2026-12-14T00:00:00Z',
        zenn: {
          articles: [
            {
              id: 1,
              title: 'TypeScript',
              liked_count: 10,
              bookmarked_count: 2,
              published_at: '2026-12-01T00:00:00Z',
              path: '/luth/articles/ts-1',
              emoji: '📘',
            },
            {
              id: 2,
              title: 'Typescript',
              liked_count: 5,
              bookmarked_count: 1,
              published_at: '2026-12-05T00:00:00Z',
              path: '/luth/articles/ts-2',
              emoji: '📗',
            },
          ],
        },
      };
      const result = buildEnrichedArticles(data, FIXED_NOW);
      expect(result.items).toHaveLength(2);
      expect(result.items.map((a) => a.primaryUrl)).toEqual(
        expect.arrayContaining([
          'https://zenn.dev/luth/articles/ts-1',
          'https://zenn.dev/luth/articles/ts-2',
        ]),
      );
    });

    it('PV未取得媒体のいいねを別媒体のPVで割らない（101%歪みを防止）', () => {
      const data: DashboardData = {
        updatedAt: '2026-12-14T00:00:00Z',
        ga4: { pageStats: [] },
        zenn: {
          articles: [
            {
              id: 1,
              title: 'Cross Post',
              liked_count: 100,
              bookmarked_count: 10,
              published_at: '2026-10-01T00:00:00Z',
              path: '/luth/articles/cross',
              emoji: '📝',
            },
          ],
        },
        qiita: {
          articles: [
            {
              id: 'q1',
              title: 'Cross Post',
              url: 'https://qiita.com/luth/items/q1',
              created_at: '2026-12-10T00:00:00Z',
              updated_at: '2026-12-10T00:00:00Z',
              tags: [],
              likes_count: 1,
              stocks_count: 0,
              page_views_count: 100,
              private: false,
            },
          ],
        },
      };
      const result = buildEnrichedArticles(data, FIXED_NOW);
      expect(result.items).toHaveLength(1);
      // 総いいねは 101 だが、likeRate は PV がある Qiita 単体 (1 / 100 = 0.01) のみで算出
      expect(result.items[0].totalLikes).toBe(101);
      expect(result.items[0].likeRate).toBeCloseTo(0.01, 5);
    });

    it('媒体別比較の avgLikeRate は PV が取得できた記事のいいねのみを分子に使う', () => {
      const data: DashboardData = {
        updatedAt: '2026-12-14T00:00:00Z',
        ga4: {
          pageStats: [{ path: '/luth/articles/a1', views: 100, users: 80 }],
        },
        zenn: {
          articles: [
            {
              id: 1,
              title: 'In Top 50',
              liked_count: 5,
              bookmarked_count: 0,
              published_at: '2026-12-01T00:00:00Z',
              path: '/luth/articles/a1',
              emoji: '🅰️',
            },
            {
              id: 2,
              title: 'Outside Top 50',
              liked_count: 95,
              bookmarked_count: 0,
              published_at: '2026-01-01T00:00:00Z',
              path: '/luth/articles/a2',
              emoji: '🅱️',
            },
          ],
        },
      };
      const rows = buildPlatformComparison(data);
      const zennRow = rows.find((r) => r.key === 'zenn-article');
      expect(zennRow?.totalLikes).toBe(100);
      expect(zennRow?.totalViews).toBe(100);
      // 100/100=1.0 ではなく、PV取得済みの a1 のみ (5/100=0.05)
      expect(zennRow?.avgLikeRate).toBeCloseTo(0.05, 5);
    });

    it('高PV×高いいね率を主力 (star)、高PV×低いいね率をリライト候補 (rewrite) に分類する', () => {
      const result = buildEnrichedArticles(mockDashboardData, FIXED_NOW);
      const reactArticle = result.items.find((a) =>
        a.title.includes('React 19 Compiler'),
      );
      const nextjsArticle = result.items.find((a) =>
        a.title.includes('Next.js 16'),
      );
      expect(reactArticle?.quadrant).toBe('star');
      expect(nextjsArticle?.quadrant).toBe('rewrite');
    });

    it('PVが 0 の記事でもゼロ除算せず likeRate を null にする', () => {
      const data: DashboardData = {
        updatedAt: '2026-12-14T00:00:00Z',
        zenn: {
          articles: [
            {
              id: 1,
              title: 'Zero View Article',
              liked_count: 5,
              bookmarked_count: 2,
              published_at: '2026-12-01T00:00:00Z',
              path: '/luth/articles/zero-view',
              emoji: '📝',
            },
          ],
        },
      };
      const result = buildEnrichedArticles(data, FIXED_NOW);
      expect(result.items[0].totalViews).toBe(0);
      expect(result.items[0].likeRate).toBeNull();
    });
  });

  describe('buildNpmAnalytics', () => {
    it('dailyDownloads から前週比 WoW% と7日移動平均を正しく計算する', () => {
      const npm = buildNpmAnalytics(mockDashboardData, FIXED_NOW);
      expect(npm.packages).toHaveLength(3);
      expect(npm.dailySeries).toHaveLength(30);

      const core = npm.packages.find((p) => p.name === '@ciderjs/core');
      const router = npm.packages.find((p) => p.name === '@ciderjs/router');
      expect(core?.wowPercent).not.toBeNull();
      expect((core?.wowPercent ?? 0) > 0).toBe(true);
      expect((router?.wowPercent ?? 0) < 0).toBe(true);
      expect(core?.compressionRatio).toBeCloseTo(3420 / 9840, 4);
    });

    it('一部パッケージの日別データが14日未満の場合、当週合計は維持しつつ全体前週比を null にする', () => {
      const full14 = Array.from({ length: 14 }, (_, i) => ({
        day: `2026-12-${String(i + 1).padStart(2, '0')}`,
        downloads: 10,
      }));
      const short7 = Array.from({ length: 7 }, (_, i) => ({
        day: `2026-12-${String(i + 8).padStart(2, '0')}`,
        downloads: 10,
      }));
      const data: DashboardData = {
        updatedAt: '2026-12-14T00:00:00Z',
        npm: {
          packages: [
            {
              info: {
                name: 'pkg-a',
                version: '1.0.0',
                description: '',
                lastPublished: '2026-12-10T00:00:00Z',
                url: 'https://www.npmjs.com/package/pkg-a',
              },
              downloads: {
                package: 'pkg-a',
                weeklyDownloads: 70,
                monthlyDownloads: 140,
                dailyDownloads: full14,
              },
              packageSize: null,
            },
            {
              info: {
                name: 'pkg-b',
                version: '1.0.0',
                description: '',
                lastPublished: '2026-12-10T00:00:00Z',
                url: 'https://www.npmjs.com/package/pkg-b',
              },
              downloads: {
                package: 'pkg-b',
                weeklyDownloads: 70,
                monthlyDownloads: 70,
                dailyDownloads: short7,
              },
              packageSize: null,
            },
          ],
        },
      };
      const npm = buildNpmAnalytics(data, FIXED_NOW);
      expect(npm.totalWeeklyDownloads).toBe(140);
      expect(npm.totalPreviousWeeklyDownloads).toBeNull();
      expect(npm.overallWowPercent).toBeNull();
    });
  });

  describe('buildGithubAnalytics', () => {
    it('非ArchiveのOpen Issue件数・自作リポ数・30日以内更新数・言語別構成を正しく集計する', () => {
      const gh = buildGithubAnalytics(mockDashboardData, FIXED_NOW);
      // archived repo の Open Issue 2件は除外され、4 + 2 + 1 = 7件
      expect(gh.totalOpenIssues).toBe(7);
      expect(gh.reposWithIssuesCount).toBe(3);
      expect(gh.ownedRepoCount).toBe(6);
      // 2026-12-14 基準で30日以内更新: ciderjs-core, ciderjs-router, ciderjs-dashboard, dotfiles = 4件
      expect(gh.recentlyActiveRepoCount).toBe(4);

      const dashboardRepo = gh.repositories.find(
        (r) => r.name === 'ciderjs-dashboard',
      );
      const staleRepo = gh.repositories.find(
        (r) => r.name === 'zenn-ga4-exporter',
      );
      expect(dashboardRepo?.freshness).toBe('active');
      expect(staleRepo?.freshness).toBe('stale');

      // LAPRAS 言語バイト集計も算出される
      expect(gh.languagesByBytes[0]?.name).toBe('TypeScript');
      expect(gh.languagesByRepo[0]?.name).toBe('TypeScript');
    });
  });

  describe('computeCockpitAnalytics', () => {
    it('クロス投稿の再掲日も含めて直近の公開日から daysSinceLastArticle を算出する', () => {
      const data: DashboardData = {
        updatedAt: '2026-12-14T00:00:00Z',
        zenn: {
          articles: [
            {
              id: 1,
              title: 'Reposted Article',
              liked_count: 10,
              bookmarked_count: 2,
              published_at: '2026-10-15T00:00:00Z',
              path: '/luth/articles/reposted',
              emoji: '🔁',
            },
          ],
        },
        qiita: {
          articles: [
            {
              id: 'q1',
              title: 'Reposted Article',
              url: 'https://qiita.com/luth/items/q1',
              created_at: '2026-12-09T12:00:00Z',
              updated_at: '2026-12-09T12:00:00Z',
              tags: [],
              likes_count: 3,
              stocks_count: 1,
              page_views_count: 50,
              private: false,
            },
          ],
        },
      };
      const analytics = computeCockpitAnalytics(data, FIXED_NOW);
      expect(analytics.articles.daysSinceLastArticle).toBe(5);
      expect(analytics.insights.some((i) => i.id === 'article-cadence')).toBe(
        false,
      );
    });

    it('全サービス統合と運用インサイト自動抽出が正常に動作する', () => {
      const analytics = computeCockpitAnalytics(mockDashboardData, FIXED_NOW);
      expect(analytics.ga4.pagesPerSession).toBeCloseTo(10940 / 6390, 3);
      expect(analytics.ga4.trafficSources).toHaveLength(5);
      expect(analytics.articles.monthlyCadence).toHaveLength(12);
      expect(analytics.lapras.eScore).toBe(3.92);
      expect(analytics.lapras.bScore).toBe(3.45);
      expect(analytics.lapras.iScore).toBe(3.68);

      // リライト候補・Open Issue アラート・長期未更新 npm が抽出される
      expect(analytics.insights.some((i) => i.id.startsWith('rewrite-'))).toBe(
        true,
      );
      expect(analytics.insights.some((i) => i.id.startsWith('gh-issue-'))).toBe(
        true,
      );
      expect(
        analytics.insights.some((i) => i.id.startsWith('npm-stale-')),
      ).toBe(true);
    });

    it('全サービスが欠損した空データでもクラッシュせず安全に集計できる', () => {
      const empty: DashboardData = { updatedAt: '2026-12-14T00:00:00Z' };
      const analytics = computeCockpitAnalytics(empty, FIXED_NOW);
      expect(analytics.ga4.totalPageViews).toBe(0);
      expect(analytics.articles.totalCount).toBe(0);
      expect(analytics.npm.packages).toHaveLength(0);
      expect(analytics.github.repositories).toHaveLength(0);
      expect(analytics.insights).toHaveLength(0);
    });
  });
});
