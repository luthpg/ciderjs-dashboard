import type { DashboardData } from '@/types/dashboard';

function makeDailyDownloads(
  base: number,
  growthFactor: number,
  days = 30,
): { day: string; downloads: number }[] {
  const anchor = new Date('2026-12-14T00:00:00Z');
  const result: { day: string; downloads: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(anchor);
    d.setUTCDate(d.getUTCDate() - i);
    const dayStr = d.toISOString().slice(0, 10);
    const weekday = d.getUTCDay();
    const weekendDip = weekday === 0 || weekday === 6 ? 0.58 : 1;
    const progress = (days - 1 - i) / (days - 1);
    const trend = 1 + (growthFactor - 1) * progress;
    const wave = 1 + Math.sin(i * 0.9) * 0.12;
    const downloads = Math.max(1, Math.round(base * weekendDip * trend * wave));
    result.push({ day: dayStr, downloads });
  }
  return result;
}

const ciderDaily = makeDailyDownloads(210, 1.48, 30);
const routerDaily = makeDailyDownloads(92, 0.72, 30);
const utilsDaily = makeDailyDownloads(64, 1.08, 30);

export const mockDashboardData: DashboardData = {
  updatedAt: '2026-12-14T09:00:00.000Z',
  ga4: {
    siteSummary: {
      totalUsers: 4820,
      totalSessions: 6390,
      totalPageViews: 10940,
      startDate: '30daysAgo',
      endDate: 'today',
    },
    trafficSources: [
      { channel: 'Organic Search', sessions: 3920, users: 2980 },
      { channel: 'Direct', sessions: 1180, users: 890 },
      { channel: 'Organic Social', sessions: 790, users: 610 },
      { channel: 'Referral', sessions: 410, users: 270 },
      { channel: 'Unassigned', sessions: 90, users: 70 },
    ],
    pageStats: [
      {
        path: '/luth/articles/react19-compiler-benchmark',
        views: 2480,
        users: 1920,
      },
      {
        path: '/luth/articles/nextjs16-cache-pitfalls',
        views: 1860,
        users: 1510,
      },
      {
        path: '/luth/articles/rolldown-bundle-size-analyzer',
        views: 1320,
        users: 1080,
      },
      {
        path: '/luth/articles/typescript-satisfies-patterns',
        views: 980,
        users: 810,
      },
      {
        path: '/luth/articles/tailwind-v4-oklch-tokens',
        views: 740,
        users: 620,
      },
      {
        path: '/luth/articles/cloudflare-workers-hono-edge',
        views: 510,
        users: 430,
      },
      {
        path: '/luth/articles/biome-v2-migration-guide',
        views: 340,
        users: 280,
      },
      {
        path: '/luth/articles/vitest-coverage-v8-tips',
        views: 190,
        users: 160,
      },
      {
        path: '/luth/books/modern-frontend-observability',
        views: 640,
        users: 490,
      },
    ],
  },
  github: {
    owner: 'luthpg',
    totalStars: 418,
    totalForks: 47,
    repositories: [
      {
        name: 'ciderjs-core',
        nameWithOwner: 'luthpg/ciderjs-core',
        description:
          '超軽量ゼロ依存のリアクティブ状態管理・ストリームライブラリ',
        url: 'https://github.com/luthpg/ciderjs-core',
        stargazerCount: 184,
        forkCount: 21,
        openIssueCount: 4,
        primaryLanguage: 'TypeScript',
        updatedAt: '2026-12-11T14:20:00Z',
        isFork: false,
        isArchived: false,
      },
      {
        name: 'ciderjs-router',
        nameWithOwner: 'luthpg/ciderjs-router',
        description: '型安全なクライアントサイドルーターとプリフェッチ機構',
        url: 'https://github.com/luthpg/ciderjs-router',
        stargazerCount: 96,
        forkCount: 11,
        openIssueCount: 2,
        primaryLanguage: 'TypeScript',
        updatedAt: '2026-11-28T08:15:00Z',
        isFork: false,
        isArchived: false,
      },
      {
        name: 'ciderjs-dashboard',
        nameWithOwner: 'luthpg/ciderjs-dashboard',
        description:
          '個人開発・技術記事の運用分析コックピット (Next.js + Firestore)',
        url: 'https://github.com/luthpg/ciderjs-dashboard',
        stargazerCount: 54,
        forkCount: 6,
        openIssueCount: 1,
        primaryLanguage: 'TypeScript',
        updatedAt: '2026-12-14T02:00:00Z',
        isFork: false,
        isArchived: false,
      },
      {
        name: 'rolldown-size-check',
        nameWithOwner: 'luthpg/rolldown-size-check',
        description:
          'Rolldown + Terser で ESM パッケージの Tree-shaken サイズを計測する CLI',
        url: 'https://github.com/luthpg/rolldown-size-check',
        stargazerCount: 48,
        forkCount: 5,
        openIssueCount: 0,
        primaryLanguage: 'Rust',
        updatedAt: '2026-10-05T11:30:00Z',
        isFork: false,
        isArchived: false,
      },
      {
        name: 'zenn-ga4-exporter',
        nameWithOwner: 'luthpg/zenn-ga4-exporter',
        description: 'Zenn 記事と GA4 レポートを突き合わせるバッチスクリプト',
        url: 'https://github.com/luthpg/zenn-ga4-exporter',
        stargazerCount: 26,
        forkCount: 3,
        openIssueCount: 0,
        primaryLanguage: 'Go',
        updatedAt: '2026-04-10T09:00:00Z',
        isFork: false,
        isArchived: false,
      },
      {
        name: 'dotfiles',
        nameWithOwner: 'luthpg/dotfiles',
        description: 'macOS / Linux 開発環境・Neovim・Ghostty 設定一式',
        url: 'https://github.com/luthpg/dotfiles',
        stargazerCount: 10,
        forkCount: 1,
        openIssueCount: 0,
        primaryLanguage: 'Lua',
        updatedAt: '2026-12-01T18:00:00Z',
        isFork: false,
        isArchived: false,
      },
      {
        name: 'legacy-blog-theme',
        nameWithOwner: 'luthpg/legacy-blog-theme',
        description: '旧個人ブログ向けテンプレート（アーカイブ済み）',
        url: 'https://github.com/luthpg/legacy-blog-theme',
        stargazerCount: 0,
        forkCount: 0,
        openIssueCount: 2,
        primaryLanguage: 'CSS',
        updatedAt: '2025-01-20T00:00:00Z',
        isFork: false,
        isArchived: true,
      },
    ],
  },
  npm: {
    packages: [
      {
        info: {
          name: '@ciderjs/core',
          version: '2.4.1',
          description: '超軽量・型安全なリアクティブ状態管理ライブラリ',
          lastPublished: '2026-12-02T10:00:00Z',
          url: 'https://www.npmjs.com/package/@ciderjs/core',
        },
        downloads: {
          package: '@ciderjs/core',
          weeklyDownloads: ciderDaily
            .slice(-7)
            .reduce((s, d) => s + d.downloads, 0),
          monthlyDownloads: ciderDaily.reduce((s, d) => s + d.downloads, 0),
          dailyDownloads: ciderDaily,
        },
        packageSize: {
          unpackedSize: 9_840,
          tarballSize: 3_420,
        },
      },
      {
        info: {
          name: '@ciderjs/router',
          version: '1.8.0',
          description: 'URLPattern ベースのゼロ依存クライアントルーター',
          lastPublished: '2026-10-15T12:00:00Z',
          url: 'https://www.npmjs.com/package/@ciderjs/router',
        },
        downloads: {
          package: '@ciderjs/router',
          weeklyDownloads: routerDaily
            .slice(-7)
            .reduce((s, d) => s + d.downloads, 0),
          monthlyDownloads: routerDaily.reduce((s, d) => s + d.downloads, 0),
          dailyDownloads: routerDaily,
        },
        packageSize: {
          unpackedSize: 14_200,
          tarballSize: 4_890,
        },
      },
      {
        info: {
          name: '@ciderjs/utils',
          version: '0.9.3',
          description: '日付・幅計算・型ガードなどの小粒ユーティリティ群',
          lastPublished: '2026-04-02T08:30:00Z',
          url: 'https://www.npmjs.com/package/@ciderjs/utils',
        },
        downloads: {
          package: '@ciderjs/utils',
          weeklyDownloads: utilsDaily
            .slice(-7)
            .reduce((s, d) => s + d.downloads, 0),
          monthlyDownloads: utilsDaily.reduce((s, d) => s + d.downloads, 0),
          dailyDownloads: utilsDaily,
        },
        packageSize: {
          unpackedSize: 5_120,
          tarballSize: 1_960,
        },
      },
    ],
  },
  skills: {
    sources: ['ciderjs/dgs'],
    totalInstalls: 1,
    items: [
      {
        id: 'ciderjs/dgs/dgs',
        slug: 'dgs',
        name: 'dgs',
        source: 'ciderjs/dgs',
        installs: 1,
        sourceType: 'github',
        installUrl: null,
        url: 'https://skills.sh/ciderjs/dgs/dgs',
      },
    ],
  },
  zenn: {
    totalArticles: 8,
    totalLikes: 382,
    articles: [
      {
        id: 101,
        title:
          'React 19 Compiler を本番アプリに導入して計測したリアルな描画ベンチマーク',
        liked_count: 118,
        bookmarked_count: 64,
        published_at: '2026-11-18T09:00:00+09:00',
        path: '/luth/articles/react19-compiler-benchmark',
        emoji: '⚡',
      },
      {
        id: 102,
        title:
          'Next.js 16 のキャッシュ挙動でハマった5つの落とし穴と回避パターン',
        liked_count: 14,
        bookmarked_count: 19,
        published_at: '2026-10-22T09:00:00+09:00',
        path: '/luth/articles/nextjs16-cache-pitfalls',
        emoji: '🧱',
      },
      {
        id: 103,
        title:
          'Rolldown と Terser で自前の Bundlephobia 代替サイズ計測器を作った話',
        liked_count: 86,
        bookmarked_count: 48,
        published_at: '2026-12-03T09:00:00+09:00',
        path: '/luth/articles/rolldown-bundle-size-analyzer',
        emoji: '📦',
      },
      {
        id: 104,
        title:
          'TypeScript の satisfies と const 型パラメータで設計する壊れない API 型定義',
        liked_count: 12,
        bookmarked_count: 9,
        published_at: '2026-09-10T09:00:00+09:00',
        path: '/luth/articles/typescript-satisfies-patterns',
        emoji: '🛡️',
      },
      {
        id: 105,
        title:
          'Tailwind CSS v4 と OKLCH で作る破綻しないライト・ダーク設計トークン',
        liked_count: 54,
        bookmarked_count: 37,
        published_at: '2026-08-19T09:00:00+09:00',
        path: '/luth/articles/tailwind-v4-oklch-tokens',
        emoji: '🎨',
      },
      {
        id: 106,
        title:
          'Cloudflare Workers + Hono で低コストにエッジ集計 API を組む実践メモ',
        liked_count: 42,
        bookmarked_count: 28,
        published_at: '2026-07-04T09:00:00+09:00',
        path: '/luth/articles/cloudflare-workers-hono-edge',
        emoji: '☁️',
      },
      {
        id: 107,
        title: 'Biome v2 へ移行して ESLint + Prettier を完全撤去した記録',
        liked_count: 34,
        bookmarked_count: 21,
        published_at: '2026-05-14T09:00:00+09:00',
        path: '/luth/articles/biome-v2-migration-guide',
        emoji: '🧹',
      },
      {
        id: 108,
        title: 'Vitest + V8 カバレッジで純粋ロジックを高速に守るテスト設計',
        liked_count: 22,
        bookmarked_count: 14,
        published_at: '2026-03-25T09:00:00+09:00',
        path: '/luth/articles/vitest-coverage-v8-tips',
        emoji: '🧪',
      },
    ],
    books: [
      {
        id: 201,
        title: '個人開発のためのフロントエンド計測・可視化実践ハンドブック',
        slug: 'modern-frontend-observability',
        published_at: '2026-06-12T09:00:00+09:00',
        liked_count: 47,
        path: '/luth/books/modern-frontend-observability',
        emoji: '📘',
        book_type: 'tech',
        reading_time: 45,
      },
    ],
  },
  qiita: {
    totalArticles: 4,
    totalLikes: 112,
    articles: [
      {
        id: 'q1',
        title:
          'Tailwind CSS v4 と OKLCH で作る破綻しないライト・ダーク設計トークン',
        url: 'https://qiita.com/luth/items/q1',
        created_at: '2026-08-20T09:00:00+09:00',
        updated_at: '2026-08-22T09:00:00+09:00',
        tags: [
          { name: 'TailwindCSS', versions: [] },
          { name: 'CSS', versions: [] },
          { name: 'DesignSystem', versions: [] },
        ],
        likes_count: 39,
        stocks_count: 52,
        page_views_count: 1120,
        private: false,
      },
      {
        id: 'q2',
        title:
          'Firestore × Vercel Cron で無料枠内に収める個人ダッシュボード構築術',
        url: 'https://qiita.com/luth/items/q2',
        created_at: '2026-11-05T09:00:00+09:00',
        updated_at: '2026-11-08T09:00:00+09:00',
        tags: [
          { name: 'Next.js', versions: [] },
          { name: 'Firebase', versions: [] },
          { name: 'TypeScript', versions: [] },
        ],
        likes_count: 31,
        stocks_count: 44,
        page_views_count: 890,
        private: false,
      },
      {
        id: 'q3',
        title:
          'GA4 Data API を Node.js から叩いて記事別 PV と流入チャネルを取得する',
        url: 'https://qiita.com/luth/items/q3',
        created_at: '2026-04-12T09:00:00+09:00',
        updated_at: '2026-04-15T09:00:00+09:00',
        tags: [
          { name: 'GA4', versions: [] },
          { name: 'TypeScript', versions: [] },
          { name: 'Node.js', versions: [] },
        ],
        likes_count: 27,
        stocks_count: 38,
        page_views_count: 1450,
        private: false,
      },
      {
        id: 'q4',
        title: 'pnpm + Biome + tsgo で爆速フロントエンド開発環境を整える',
        url: 'https://qiita.com/luth/items/q4',
        created_at: '2026-02-09T09:00:00+09:00',
        updated_at: '2026-02-11T09:00:00+09:00',
        tags: [
          { name: 'TypeScript', versions: [] },
          { name: 'Biome', versions: [] },
          { name: 'pnpm', versions: [] },
        ],
        likes_count: 15,
        stocks_count: 24,
        page_views_count: 620,
        private: false,
      },
    ],
  },
  lapras: {
    username: 'luth',
    scores: {
      e_score: 3.92,
      b_score: 3.45,
      i_score: 3.68,
    },
    portfolio: {
      name: 'CiderJS / luth',
      description: 'Frontend & OSS Developer',
      iconimage_url: '',
      e_score: 3.92,
      b_score: 3.45,
      i_score: 3.68,
      enable_it_engineer: true,
      qiita_articles: [],
      zenn_articles: [
        {
          title:
            'React 19 Compiler を本番アプリに導入して計測したリアルな描画ベンチマーク',
          url: 'https://zenn.dev/luth/articles/react19-compiler-benchmark',
          posted_at: '2026-11-18',
          tags: ['React', 'Performance', 'TypeScript'],
        },
        {
          title:
            'Next.js 16 のキャッシュ挙動でハマった5つの落とし穴と回避パターン',
          url: 'https://zenn.dev/luth/articles/nextjs16-cache-pitfalls',
          posted_at: '2026-10-22',
          tags: ['Next.js', 'React', 'TypeScript'],
        },
        {
          title:
            'Rolldown と Terser で自前の Bundlephobia 代替サイズ計測器を作った話',
          url: 'https://zenn.dev/luth/articles/rolldown-bundle-size-analyzer',
          posted_at: '2026-12-03',
          tags: ['Rolldown', 'npm', 'TypeScript'],
        },
        {
          title:
            'TypeScript の satisfies と const 型パラメータで設計する壊れない API 型定義',
          url: 'https://zenn.dev/luth/articles/typescript-satisfies-patterns',
          posted_at: '2026-09-10',
          tags: ['TypeScript'],
        },
        {
          title:
            'Tailwind CSS v4 と OKLCH で作る破綻しないライト・ダーク設計トークン',
          url: 'https://zenn.dev/luth/articles/tailwind-v4-oklch-tokens',
          posted_at: '2026-08-19',
          tags: ['TailwindCSS', 'CSS'],
        },
        {
          title:
            'Cloudflare Workers + Hono で低コストにエッジ集計 API を組む実践メモ',
          url: 'https://zenn.dev/luth/articles/cloudflare-workers-hono-edge',
          posted_at: '2026-07-04',
          tags: ['Cloudflare', 'Hono', 'TypeScript'],
        },
        {
          title: 'Biome v2 へ移行して ESLint + Prettier を完全撤去した記録',
          url: 'https://zenn.dev/luth/articles/biome-v2-migration-guide',
          posted_at: '2026-05-14',
          tags: ['Biome', 'TypeScript'],
        },
        {
          title: 'Vitest + V8 カバレッジで純粋ロジックを高速に守るテスト設計',
          url: 'https://zenn.dev/luth/articles/vitest-coverage-v8-tips',
          posted_at: '2026-03-25',
          tags: ['Vitest', 'TypeScript', 'Testing'],
        },
      ],
      note_articles: [],
      blog_articles: [],
      hatena_articles: [],
      speaker_deck_slides: [],
      github_repositories: [
        {
          id: 1,
          title: 'ciderjs-core',
          url: 'https://github.com/luthpg/ciderjs-core',
          description: null,
          is_owner: true,
          is_fork: false,
          is_oss: true,
          language: 'TypeScript',
          stargazers_count: 184,
          stargazers_url: '',
          forks: 21,
          contributors_count: 3,
          contributors_url: '',
          contributions: 142,
          contributions_url: '',
          languages: [
            { name: 'TypeScript', bytes: 184_000 },
            { name: 'CSS', bytes: 18_500 },
          ],
        },
        {
          id: 2,
          title: 'rolldown-size-check',
          url: 'https://github.com/luthpg/rolldown-size-check',
          description: null,
          is_owner: true,
          is_fork: false,
          is_oss: true,
          language: 'Rust',
          stargazers_count: 48,
          stargazers_url: '',
          forks: 5,
          contributors_count: 1,
          contributors_url: '',
          contributions: 64,
          contributions_url: '',
          languages: [
            { name: 'Rust', bytes: 74_000 },
            { name: 'TypeScript', bytes: 12_000 },
          ],
        },
        {
          id: 3,
          title: 'zenn-ga4-exporter',
          url: 'https://github.com/luthpg/zenn-ga4-exporter',
          description: null,
          is_owner: true,
          is_fork: false,
          is_oss: true,
          language: 'Go',
          stargazers_count: 26,
          stargazers_url: '',
          forks: 3,
          contributors_count: 1,
          contributors_url: '',
          contributions: 29,
          contributions_url: '',
          languages: [{ name: 'Go', bytes: 42_000 }],
        },
      ],
      teratail_replies: [],
      events: [],
      activities: [
        {
          title:
            'feat: add analytics cockpit dashboard layout (luthpg/ciderjs-dashboard)',
          url: 'https://github.com/luthpg/ciderjs-dashboard',
          date: '2026-12-13T12:00:00Z',
          type: 'github_pr',
        },
        {
          title:
            'fix: reduce signal subscription overhead in batch updates (luthpg/ciderjs-core)',
          url: 'https://github.com/luthpg/ciderjs-core',
          date: '2026-12-11T09:30:00Z',
          type: 'github_commit',
        },
        {
          title:
            'Rolldown と Terser で自前の Bundlephobia 代替サイズ計測器を作った話',
          url: 'https://zenn.dev/luth/articles/rolldown-bundle-size-analyzer',
          date: '2026-12-03T00:00:00Z',
          type: 'zenn',
        },
        {
          title:
            'React 19 Compiler を本番アプリに導入して計測したリアルな描画ベンチマーク',
          url: 'https://zenn.dev/luth/articles/react19-compiler-benchmark',
          date: '2026-11-18T00:00:00Z',
          type: 'zenn',
        },
        {
          title:
            'Firestore × Vercel Cron で無料枠内に収める個人ダッシュボード構築術',
          url: 'https://qiita.com/luth/items/q2',
          date: '2026-11-05T00:00:00Z',
          type: 'qiita',
        },
        {
          title:
            'chore: upgrade rolldown to 1.0.0-rc.5 (luthpg/ciderjs-dashboard)',
          url: 'https://github.com/luthpg/ciderjs-dashboard',
          date: '2026-10-29T15:00:00Z',
          type: 'github_pr',
        },
        {
          title:
            'Next.js 16 のキャッシュ挙動でハマった5つの落とし穴と回避パターン',
          url: 'https://zenn.dev/luth/articles/nextjs16-cache-pitfalls',
          date: '2026-10-22T00:00:00Z',
          type: 'zenn',
        },
        {
          title:
            'Issue #14: Support React 19 useSyncExternalStore tear-free snapshot',
          url: 'https://github.com/luthpg/ciderjs-core/issues',
          date: '2026-10-14T11:00:00Z',
          type: 'github_issue',
        },
      ],
    },
  },
};
