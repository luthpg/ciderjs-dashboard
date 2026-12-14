import { describe, expect, it } from 'vitest';
import {
  buildEnrichedArticles,
  buildGithubAnalytics,
  buildNpmAnalytics,
  computeCockpitAnalytics,
  extractZennSlug,
  matchGa4Stats,
} from '@/lib/analytics';
import { mockDashboardData } from '@/lib/mock-dashboard-data';
import type { DashboardData } from '@/types/dashboard';

const FIXED_NOW = new Date('2026-12-14T12:00:00Z');

describe('analytics engine', () => {
  describe('extractZennSlug & matchGa4Stats', () => {
    it('Zenn パスからクエリ・末尾スラッシュを除いてスラッグを抽出する', () => {
      expect(extractZennSlug('/luth/articles/react19-tips')).toBe(
        'react19-tips',
      );
      expect(extractZennSlug('/luth/articles/react19-tips/?ref=x#top')).toBe(
        'react19-tips',
      );
      expect(extractZennSlug('')).toBeNull();
    });

    it('GA4 pageStats をパスセグメント完全一致で合算し、部分一致の誤爆を防ぐ', () => {
      const stats = [
        { path: '/luth/articles/ts', views: 100, users: 80 },
        { path: '/luth/articles/ts/?utm=x', views: 25, users: 20 },
        { path: '/luth/articles/typescript-guide', views: 999, users: 888 },
      ];
      const matched = matchGa4Stats(stats, 'ts');
      expect(matched).toEqual({ views: 125, users: 100, matched: true });
    });
  });

  describe('buildEnrichedArticles', () => {
    it('Zenn・Qiita の同一タイトル記事を名寄せし、LAPRAS タグと GA4 PV を統合する', () => {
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
      // タグ重複排除確認 (TailwindCSS, CSS, DesignSystem)
      expect(crossPosted?.tags).toEqual(
        expect.arrayContaining(['TailwindCSS', 'CSS', 'DesignSystem']),
      );
      expect(
        crossPosted?.tags.filter((t) => t.toLowerCase() === 'css'),
      ).toHaveLength(1);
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

    it('日別データが 14日未満の場合は WoW を null とする', () => {
      const data: DashboardData = {
        updatedAt: '2026-12-14T00:00:00Z',
        npm: {
          packages: [
            {
              info: {
                name: 'short-pkg',
                version: '1.0.0',
                description: '',
                lastPublished: '2026-12-10T00:00:00Z',
                url: 'https://www.npmjs.com/package/short-pkg',
              },
              downloads: {
                package: 'short-pkg',
                weeklyDownloads: 70,
                monthlyDownloads: 70,
                dailyDownloads: [
                  { day: '2026-12-13', downloads: 10 },
                  { day: '2026-12-14', downloads: 12 },
                ],
              },
              packageSize: null,
            },
          ],
        },
      };
      const npm = buildNpmAnalytics(data, FIXED_NOW);
      expect(npm.packages[0].wowPercent).toBeNull();
      expect(npm.overallWowPercent).toBeNull();
    });
  });

  describe('buildGithubAnalytics', () => {
    it('非ArchiveのOpen Issue件数・鮮度・言語別構成を正しく集計する', () => {
      const gh = buildGithubAnalytics(mockDashboardData, FIXED_NOW);
      // archived repo の Open Issue 2件は除外され、4 + 2 + 1 = 7件
      expect(gh.totalOpenIssues).toBe(7);
      expect(gh.reposWithIssuesCount).toBe(3);
      expect(gh.activeRepoCount).toBe(6);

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
