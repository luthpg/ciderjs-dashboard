import { describe, expect, it } from 'vitest';
import {
  buildEnrichedArticles,
  buildGithubAnalytics,
  buildNpmAnalytics,
  buildPlatformComparison,
  buildSkillsAnalytics,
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
      // Zenn GA4(30日) 740 と Qiita(累計) 1120 は合算せず分離保持
      expect(crossPosted?.zennViews).toBe(740);
      expect(crossPosted?.qiitaViews).toBe(1120);
      expect(crossPosted?.hasViews).toBe(true);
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
      expect(result.items[0].zennViews).toBe(0);
      expect(result.items[0].qiitaViews).toBeNull();
      expect(result.items[0].hasViews).toBe(false);
      expect(result.items[0].likeRate).toBeNull();
    });

    it('Qiita のベンチマーク avgRate が 0 のとき、0いいね記事を star に分類しない', () => {
      const data: DashboardData = {
        updatedAt: '2026-12-14T00:00:00Z',
        qiita: {
          articles: [
            {
              id: 'q1',
              title: 'Zero Like High PV',
              url: 'https://qiita.com/luth/items/q1',
              created_at: '2026-12-01T00:00:00Z',
              updated_at: '2026-12-01T00:00:00Z',
              tags: [],
              likes_count: 0,
              stocks_count: 0,
              page_views_count: 500,
              private: false,
            },
            {
              id: 'q2',
              title: 'Zero Like Low PV',
              url: 'https://qiita.com/luth/items/q2',
              created_at: '2026-12-02T00:00:00Z',
              updated_at: '2026-12-02T00:00:00Z',
              tags: [],
              likes_count: 0,
              stocks_count: 0,
              page_views_count: 100,
              private: false,
            },
          ],
        },
      };
      const result = buildEnrichedArticles(data, FIXED_NOW);
      expect(result.qiitaBenchmark.avgRate).toBe(0);
      expect(result.items.every((a) => a.quadrant === 'growing')).toBe(true);
    });

    it('Zenn 1件と Qiita 2件が同一正規化タイトルの場合、誤って名寄せせず3件独立で元URLを保持する', () => {
      const data: DashboardData = {
        updatedAt: '2026-12-14T00:00:00Z',
        zenn: {
          articles: [
            {
              id: 1,
              title: 'React Tips',
              liked_count: 10,
              bookmarked_count: 2,
              published_at: '2026-12-01T00:00:00Z',
              path: '/luth/articles/react-tips',
              emoji: '⚛️',
            },
          ],
        },
        qiita: {
          articles: [
            {
              id: 'q1',
              title: 'React Tips',
              url: 'https://qiita.com/luth/items/q1',
              created_at: '2026-12-02T00:00:00Z',
              updated_at: '2026-12-02T00:00:00Z',
              tags: [{ name: 'React', versions: [] }],
              likes_count: 4,
              stocks_count: 1,
              page_views_count: 120,
              private: false,
            },
            {
              id: 'q2',
              title: 'react tips',
              url: 'https://qiita.com/luth/items/q2',
              created_at: '2026-12-03T00:00:00Z',
              updated_at: '2026-12-03T00:00:00Z',
              tags: [{ name: 'React', versions: [] }],
              likes_count: 2,
              stocks_count: 0,
              page_views_count: 80,
              private: false,
            },
          ],
        },
      };

      const result = buildEnrichedArticles(data, FIXED_NOW);
      expect(result.items).toHaveLength(3);
      expect(result.items.every((a) => !a.isCrossPosted)).toBe(true);
      expect(result.items.map((a) => a.primaryUrl)).toEqual(
        expect.arrayContaining([
          'https://zenn.dev/luth/articles/react-tips',
          'https://qiita.com/luth/items/q1',
          'https://qiita.com/luth/items/q2',
        ]),
      );
    });

    it('タイトル重複やURL矛盾があるZenn記事にはLAPRASタグをタイトル補完しない', () => {
      const data: DashboardData = {
        updatedAt: '2026-12-14T00:00:00Z',
        zenn: {
          articles: [
            {
              id: 1,
              title: 'TypeScript',
              liked_count: 10,
              bookmarked_count: 0,
              published_at: '2026-12-01T00:00:00Z',
              path: '/luth/articles/ts-1',
              emoji: '📘',
            },
            {
              id: 2,
              title: 'Typescript',
              liked_count: 5,
              bookmarked_count: 0,
              published_at: '2026-12-02T00:00:00Z',
              path: '/luth/articles/ts-2',
              emoji: '📗',
            },
            {
              id: 3,
              title: 'Unique Title',
              liked_count: 3,
              bookmarked_count: 0,
              published_at: '2026-12-03T00:00:00Z',
              path: '/luth/articles/new-slug',
              emoji: '📙',
            },
          ],
        },
        lapras: {
          portfolio: {
            name: 'luth',
            description: '',
            iconimage_url: '',
            e_score: 3,
            b_score: 3,
            i_score: 3,
            enable_it_engineer: true,
            zenn_articles: [
              {
                title: 'TypeScript',
                url: 'https://zenn.dev/luth/articles/ts-1',
                tags: ['React'],
                posted_at: '2026-12-01',
              },
              {
                title: 'Unique Title',
                url: 'https://zenn.dev/luth/articles/different-slug',
                tags: ['Rust'],
                posted_at: '2026-12-03',
              },
            ],
            qiita_articles: [],
            note_articles: [],
            blog_articles: [],
            hatena_articles: [],
            speaker_deck_slides: [],
            github_repositories: [],
            teratail_replies: [],
            events: [],
            activities: [],
          },
        },
      };

      const result = buildEnrichedArticles(data, FIXED_NOW);
      const ts1 = result.items.find(
        (a) => a.primaryUrl === 'https://zenn.dev/luth/articles/ts-1',
      );
      const ts2 = result.items.find(
        (a) => a.primaryUrl === 'https://zenn.dev/luth/articles/ts-2',
      );
      const uniqueWithConflict = result.items.find(
        (a) => a.primaryUrl === 'https://zenn.dev/luth/articles/new-slug',
      );

      expect(ts1?.tags).toEqual(['React']);
      expect(ts2?.tags).toEqual([]);
      expect(uniqueWithConflict?.tags).toEqual([]);
    });

    it('Zenn(30日PV)とQiita(累計PV)の4象限ベンチマークを分離し、isReferenceRateを識別する', () => {
      const data: DashboardData = {
        updatedAt: '2026-12-14T00:00:00Z',
        ga4: {
          pageStats: [
            { path: '/luth/articles/z-high', views: 200, users: 150 },
            { path: '/luth/articles/z-low', views: 100, users: 80 },
          ],
        },
        zenn: {
          articles: [
            {
              id: 1,
              title: 'Zenn High',
              liked_count: 20,
              bookmarked_count: 0,
              published_at: '2026-12-01T00:00:00Z',
              path: '/luth/articles/z-high',
              emoji: '🔥',
            },
            {
              id: 2,
              title: 'Zenn Low',
              liked_count: 5,
              bookmarked_count: 0,
              published_at: '2026-12-02T00:00:00Z',
              path: '/luth/articles/z-low',
              emoji: '📝',
            },
          ],
        },
        qiita: {
          articles: [
            {
              id: 'q1',
              title: 'Qiita Giant',
              url: 'https://qiita.com/luth/items/q1',
              created_at: '2025-01-01T00:00:00Z',
              updated_at: '2025-01-01T00:00:00Z',
              tags: [],
              likes_count: 100,
              stocks_count: 50,
              page_views_count: 10000,
              private: false,
            },
            {
              id: 'q2',
              title: 'Qiita Small',
              url: 'https://qiita.com/luth/items/q2',
              created_at: '2025-02-01T00:00:00Z',
              updated_at: '2025-02-01T00:00:00Z',
              tags: [],
              likes_count: 20,
              stocks_count: 5,
              page_views_count: 4000,
              private: false,
            },
          ],
        },
      };

      const result = buildEnrichedArticles(data, FIXED_NOW);
      expect(result.zennBenchmark).toEqual({
        medianViews: 150,
        avgRate: 25 / 300,
        sampleCount: 2,
      });
      expect(result.qiitaBenchmark).toEqual({
        medianViews: 7000,
        avgRate: 120 / 14000,
        sampleCount: 2,
      });

      const zHigh = result.items.find((a) => a.title === 'Zenn High');
      const qGiant = result.items.find((a) => a.title === 'Qiita Giant');
      // Qiitaの10,000累計PVに引っ張られず、Zenn 200 PV は Zenn群の中央値150以上で star 判定
      expect(zHigh?.quadrant).toBe('star');
      expect(zHigh?.isReferenceRate).toBe(true);
      expect(qGiant?.quadrant).toBe('star');
      expect(qGiant?.isReferenceRate).toBe(false);
    });

    it('Qiitaの未計測PV(null)と実測0PVを区別し、一部計測時の件数を保持する', () => {
      const unmeasuredData: DashboardData = {
        updatedAt: '2026-12-14T00:00:00Z',
        qiita: {
          articles: [
            {
              id: 'q1',
              title: 'No PV',
              url: 'https://qiita.com/luth/items/q1',
              created_at: '2026-12-01T00:00:00Z',
              updated_at: '2026-12-01T00:00:00Z',
              tags: [],
              likes_count: 5,
              stocks_count: 2,
              page_views_count: null,
              private: false,
            },
          ],
        },
      };
      const unmeasuredRow = buildPlatformComparison(unmeasuredData).find(
        (r) => r.key === 'qiita',
      );
      expect(unmeasuredRow?.totalViews).toBeNull();
      expect(unmeasuredRow?.measuredViewCount).toBe(0);
      expect(unmeasuredRow?.isReferenceRate).toBe(false);

      const zeroAndPartialData: DashboardData = {
        updatedAt: '2026-12-14T00:00:00Z',
        qiita: {
          articles: [
            {
              id: 'q1',
              title: 'Zero PV',
              url: 'https://qiita.com/luth/items/q1',
              created_at: '2026-12-01T00:00:00Z',
              updated_at: '2026-12-01T00:00:00Z',
              tags: [],
              likes_count: 0,
              stocks_count: 0,
              page_views_count: 0,
              private: false,
            },
            {
              id: 'q2',
              title: 'Null PV',
              url: 'https://qiita.com/luth/items/q2',
              created_at: '2026-12-02T00:00:00Z',
              updated_at: '2026-12-02T00:00:00Z',
              tags: [],
              likes_count: 3,
              stocks_count: 1,
              page_views_count: null,
              private: false,
            },
          ],
        },
      };
      const partialRow = buildPlatformComparison(zeroAndPartialData).find(
        (r) => r.key === 'qiita',
      );
      expect(partialRow?.totalViews).toBe(0);
      expect(partialRow?.measuredViewCount).toBe(1);
      expect(partialRow?.count).toBe(2);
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

    it('14行揃っていてもパッケージ間で日付範囲が1日ズレる場合や欠落日がある場合は全体前週比を null にする', () => {
      const windowA = Array.from({ length: 14 }, (_, i) => ({
        day: `2026-12-${String(i + 1).padStart(2, '0')}`,
        downloads: 10,
      }));
      const windowShifted = Array.from({ length: 14 }, (_, i) => ({
        day: `2026-12-${String(i + 2).padStart(2, '0')}`,
        downloads: 20,
      }));
      const shiftedData: DashboardData = {
        updatedAt: '2026-12-15T00:00:00Z',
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
                dailyDownloads: windowA,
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
                weeklyDownloads: 140,
                monthlyDownloads: 280,
                dailyDownloads: windowShifted,
              },
              packageSize: null,
            },
          ],
        },
      };
      const shiftedNpm = buildNpmAnalytics(shiftedData, FIXED_NOW);
      expect(shiftedNpm.totalWeeklyDownloads).toBe(210);
      expect(shiftedNpm.totalPreviousWeeklyDownloads).toBeNull();
      expect(shiftedNpm.overallWowPercent).toBeNull();

      // 1日欠落 (12/05 が抜けて 12/15 まで14行)
      const gappedWindow = Array.from({ length: 15 }, (_, i) => ({
        day: `2026-12-${String(i + 1).padStart(2, '0')}`,
        downloads: 10,
      })).filter((d) => d.day !== '2026-12-05');
      const gappedData: DashboardData = {
        updatedAt: '2026-12-15T00:00:00Z',
        npm: {
          packages: [
            {
              info: {
                name: 'pkg-gap',
                version: '1.0.0',
                description: '',
                lastPublished: '2026-12-10T00:00:00Z',
                url: 'https://www.npmjs.com/package/pkg-gap',
              },
              downloads: {
                package: 'pkg-gap',
                weeklyDownloads: 70,
                monthlyDownloads: 140,
                dailyDownloads: gappedWindow,
              },
              packageSize: null,
            },
          ],
        },
      };
      const gappedNpm = buildNpmAnalytics(gappedData, FIXED_NOW);
      expect(gappedNpm.packages[0].wowPercent).toBeNull();
      expect(gappedNpm.overallWowPercent).toBeNull();
    });

    it('前週DLが0のとき +100% とせず wowPercent を null にし、旧サイズスキーマも後方互換で読み取る', () => {
      const zeroPrev14 = Array.from({ length: 14 }, (_, i) => ({
        day: `2026-12-${String(i + 1).padStart(2, '0')}`,
        downloads: i < 7 ? 0 : 10,
      }));
      const data: DashboardData = {
        updatedAt: '2026-12-14T00:00:00Z',
        npm: {
          packages: [
            {
              info: {
                name: 'pkg-new',
                version: '0.1.0',
                description: '',
                lastPublished: '2026-12-10T00:00:00Z',
                url: 'https://www.npmjs.com/package/pkg-new',
              },
              downloads: {
                package: 'pkg-new',
                weeklyDownloads: 999,
                monthlyDownloads: 70,
                dailyDownloads: zeroPrev14,
              },
              packageSize: {
                unpackedSize: undefined as unknown as number,
                tarballSize: null,
                publishSize: 4000,
                installSize: 1000,
              },
            },
          ],
        },
      };
      const npm = buildNpmAnalytics(data, FIXED_NOW);
      // window14 の curr7 (=70) に統一され、前週0のため WoW% は null
      expect(npm.packages[0].weeklyDownloads).toBe(70);
      expect(npm.packages[0].wowPercent).toBeNull();
      expect(npm.overallWowPercent).toBeNull();
      // 旧スキーマの後方互換フォールバック
      expect(npm.packages[0].unpackedSize).toBe(4000);
      expect(npm.packages[0].tarballSize).toBe(1000);
      expect(npm.avgUnpackedBytes).toBe(4000);
      expect(npm.avgTarballBytes).toBe(1000);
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

    it('鮮度は pushedAt を優先し、Fork/Archived の Star・言語を集計から除外する', () => {
      const data: DashboardData = {
        updatedAt: '2026-12-14T00:00:00Z',
        github: {
          owner: 'luthpg',
          totalStars: 100,
          totalForks: 20,
          repositories: [
            {
              name: 'active-repo',
              nameWithOwner: 'luthpg/active-repo',
              description: null,
              url: 'https://github.com/luthpg/active-repo',
              stargazerCount: 10,
              forkCount: 2,
              openIssueCount: 1,
              primaryLanguage: 'TypeScript',
              updatedAt: '2026-12-13T00:00:00Z',
              pushedAt: '2026-01-01T00:00:00Z',
              isFork: false,
              isArchived: false,
            },
            {
              name: 'archived-repo',
              nameWithOwner: 'luthpg/archived-repo',
              description: null,
              url: 'https://github.com/luthpg/archived-repo',
              stargazerCount: 50,
              forkCount: 10,
              openIssueCount: 3,
              primaryLanguage: 'Ruby',
              updatedAt: '2026-12-13T00:00:00Z',
              pushedAt: '2026-12-13T00:00:00Z',
              isFork: false,
              isArchived: true,
            },
            {
              name: 'fork-repo',
              nameWithOwner: 'luthpg/fork-repo',
              description: null,
              url: 'https://github.com/luthpg/fork-repo',
              stargazerCount: 40,
              forkCount: 8,
              openIssueCount: 0,
              primaryLanguage: 'Python',
              updatedAt: '2026-12-13T00:00:00Z',
              pushedAt: '2026-12-13T00:00:00Z',
              isFork: true,
              isArchived: false,
            },
          ],
        },
      };
      const gh = buildGithubAnalytics(data, FIXED_NOW);
      expect(gh.totalStars).toBe(10);
      expect(gh.totalForks).toBe(2);
      expect(gh.languagesByRepo.map((l) => l.name)).toEqual(['TypeScript']);
      // updatedAt は1日前だが pushedAt が約1年前なので stale 判定
      const activeRepo = gh.repositories.find((r) => r.name === 'active-repo');
      expect(activeRepo?.freshness).toBe('stale');
      expect(gh.recentlyActiveRepoCount).toBe(0);
    });
  });

  describe('computeCockpitAnalytics', () => {
    it('Qiita単体PVで判定されたクロスポスト記事のインサイトはQiita URLと媒体名を使う', () => {
      const data: DashboardData = {
        updatedAt: '2026-12-14T00:00:00Z',
        ga4: { pageStats: [] },
        zenn: {
          articles: [
            {
              id: 1,
              title: 'Cross Rewrite Target',
              liked_count: 50,
              bookmarked_count: 5,
              published_at: '2026-12-01T00:00:00Z',
              path: '/luth/articles/cross-rewrite',
              emoji: '📝',
            },
          ],
        },
        qiita: {
          articles: [
            {
              id: 'q1',
              title: 'Cross Rewrite Target',
              url: 'https://qiita.com/luth/items/q-rewrite',
              created_at: '2026-12-05T00:00:00Z',
              updated_at: '2026-12-05T00:00:00Z',
              tags: [],
              likes_count: 1,
              stocks_count: 0,
              page_views_count: 500,
              private: false,
            },
            {
              id: 'q2',
              title: 'Qiita High Rate',
              url: 'https://qiita.com/luth/items/q-high',
              created_at: '2026-12-06T00:00:00Z',
              updated_at: '2026-12-06T00:00:00Z',
              tags: [],
              likes_count: 30,
              stocks_count: 10,
              page_views_count: 200,
              private: false,
            },
          ],
        },
      };

      const analytics = computeCockpitAnalytics(data, FIXED_NOW);
      const rewriteInsight = analytics.insights.find((i) =>
        i.title.includes('Cross Rewrite Target'),
      );
      expect(rewriteInsight).toBeDefined();
      expect(rewriteInsight?.externalUrl).toBe(
        'https://qiita.com/luth/items/q-rewrite',
      );
      expect(rewriteInsight?.metricLabel).toContain('Qiita');
      expect(rewriteInsight?.metricLabel).toContain('累計PV');
    });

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
      expect(analytics.skills.items).toHaveLength(0);
      expect(analytics.skills.totalInstalls).toBe(0);
      expect(analytics.github.repositories).toHaveLength(0);
      expect(analytics.insights).toHaveLength(0);
    });
  });

  describe('buildSkillsAnalytics', () => {
    it('スキル統計の重複排除・シェア計算・インストールコマンド生成が正しく動く', () => {
      const data: DashboardData = {
        updatedAt: '2026-12-21T00:00:00Z',
        skills: {
          sources: ['ciderjs/dgs', 'ciderjs/other'],
          totalInstalls: 10,
          items: [
            {
              id: 'ciderjs/dgs/dgs',
              slug: 'dgs',
              name: 'dgs',
              source: 'ciderjs/dgs',
              installs: 2,
              url: 'https://skills.sh/ciderjs/dgs/dgs',
            },
            {
              id: 'ciderjs/other/foo',
              slug: 'foo',
              name: 'foo',
              source: 'ciderjs/other',
              installs: 8,
              url: 'https://skills.sh/ciderjs/other/foo',
            },
          ],
        },
      };

      const summary = buildSkillsAnalytics(data);
      expect(summary.totalInstalls).toBe(10);
      expect(summary.totalSkills).toBe(2);
      expect(summary.sourceCount).toBe(2);
      expect(summary.items[0].id).toBe('ciderjs/other/foo');
      expect(summary.items[0].installShare).toBeCloseTo(0.8, 4);
      expect(summary.items[1].installCommand).toBe(
        'npx skills add ciderjs/dgs',
      );
    });
  });
});
