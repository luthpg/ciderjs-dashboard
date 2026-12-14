import {
  daysSince,
  formatNumber,
  formatPercent,
  safeParseDate,
} from '@/lib/format';
import type {
  ActionableInsight,
  ArticlePlatformStat,
  ArticleQuadrant,
  CockpitAnalytics,
  DashboardData,
  EnrichedArticle,
  EnrichedGithubRepo,
  EnrichedNpmPackage,
  Ga4AnalyticsSummary,
  GithubAnalyticsSummary,
  LanguageStat,
  LaprasAnalyticsSummary,
  MonthlyCadencePoint,
  NpmAnalyticsSummary,
  NpmDailySeriesPoint,
  PlatformSummaryRow,
  RepoFreshness,
  TagPerformance,
  TrafficSourceSummary,
} from '@/types/dashboard';
import type { Ga4PageStats } from '@/types/ga4';
import type { LaprasPortfolio } from '@/types/lapras';

const REWRITE_MIN_VIEWS = 30;
const PROMOTE_MIN_LIKES = 3;
const NPM_WOW_THRESHOLD = 20;
const NPM_MIN_WEEKLY_FOR_ALERT = 10;
const STALE_DAYS_THRESHOLD = 180;
const ACTIVE_DAYS_THRESHOLD = 30;
const ARTICLE_CADENCE_WARN_DAYS = 30;

/**
 * Zenn の path (例: /luth/articles/my-slug) から末尾スラッグを抽出する
 */
export function extractZennSlug(
  path: string | undefined | null,
): string | null {
  if (!path) return null;
  const cleaned = path.split(/[?#]/)[0];
  const segments = cleaned.split('/').filter(Boolean);
  return segments.length > 0 ? segments[segments.length - 1] : null;
}

/**
 * GA4 pageStats から対象スラッグに完全一致（パスセグメント単位）する全行を合算する
 */
export function matchGa4Stats(
  pageStats: Ga4PageStats[] | undefined,
  slug: string | null,
): { views: number; users: number; matched: boolean } {
  if (!pageStats?.length || !slug) {
    return { views: 0, users: 0, matched: false };
  }

  let views = 0;
  let users = 0;
  let matched = false;

  for (const row of pageStats) {
    const cleanPath = row.path.split(/[?#]/)[0];
    const segments = cleanPath.split('/').filter(Boolean);
    if (segments.includes(slug)) {
      views += Number(row.views) || 0;
      users += Number(row.users) || 0;
      matched = true;
    }
  }

  return { views, users, matched };
}

function normalizeKey(value: string): string {
  return value.trim().toLowerCase();
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

function buildLaprasTagLookup(portfolio?: LaprasPortfolio) {
  const byUrl = new Map<string, string[]>();
  const byTitle = new Map<string, string[]>();

  for (const item of portfolio?.zenn_articles ?? []) {
    if (!item.tags?.length) continue;
    if (item.url) byUrl.set(normalizeKey(item.url), item.tags);
    if (item.title) byTitle.set(normalizeKey(item.title), item.tags);
  }

  for (const item of portfolio?.qiita_articles ?? []) {
    if (!item.tags?.length) continue;
    if (item.url) byUrl.set(normalizeKey(item.url), item.tags);
    if (item.title && !byTitle.has(normalizeKey(item.title))) {
      byTitle.set(normalizeKey(item.title), item.tags);
    }
  }

  return { byUrl, byTitle };
}

function dedupeTags(tags: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of tags) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(trimmed);
    }
  }
  return result;
}

interface RawMergedArticle {
  title: string;
  emoji?: string;
  isBook: boolean;
  date: string;
  publishedAt: string;
  tags: string[];
  platforms: ArticlePlatformStat[];
  zennViews: number;
  zennUsers: number;
  qiitaViews: number | null;
  hasViews: boolean;
}

/**
 * Zenn記事・Zenn Book・Qiita記事を名寄せし、GA4 PV/UU と LAPRAS タグを統合
 */
export function buildEnrichedArticles(
  data: DashboardData,
  now: Date = new Date(),
): {
  items: EnrichedArticle[];
  medianViews: number;
  avgLikeRate: number | null;
  quadrantCounts: Record<ArticleQuadrant, number>;
} {
  const pageStats = data.ga4?.pageStats ?? [];
  const laprasTags = buildLaprasTagLookup(data.lapras?.portfolio);
  const articleMap = new Map<string, RawMergedArticle>();

  // 1. Zenn 記事
  for (const article of data.zenn?.articles ?? []) {
    const title = article.title.trim();
    const key = normalizeKey(title);
    const url = `https://zenn.dev${article.path}`;
    const slug = extractZennSlug(article.path);
    const ga = matchGa4Stats(pageStats, slug);
    const enrichedTags =
      laprasTags.byUrl.get(normalizeKey(url)) ??
      laprasTags.byTitle.get(key) ??
      [];

    const platformEntry: ArticlePlatformStat = {
      type: 'Zenn',
      isBook: false,
      emoji: article.emoji,
      url,
      likes: article.liked_count ?? 0,
      stocks: article.bookmarked_count ?? 0,
      views: ga.matched ? ga.views : null,
      users: ga.matched ? ga.users : undefined,
    };

    const existing = articleMap.get(key);
    if (existing) {
      existing.platforms.push(platformEntry);
      existing.emoji = existing.emoji ?? article.emoji;
      existing.zennViews += ga.views;
      existing.zennUsers += ga.users;
      existing.hasViews = existing.hasViews || ga.matched;
      existing.tags.push(...enrichedTags);
      const nextDate = safeParseDate(article.published_at);
      const curDate = safeParseDate(existing.date);
      if (nextDate && (!curDate || nextDate > curDate)) {
        existing.date = article.published_at;
      }
    } else {
      articleMap.set(key, {
        title,
        emoji: article.emoji,
        isBook: false,
        date: article.published_at,
        publishedAt: article.published_at,
        tags: [...enrichedTags],
        platforms: [platformEntry],
        zennViews: ga.views,
        zennUsers: ga.users,
        qiitaViews: null,
        hasViews: ga.matched,
      });
    }
  }

  // 2. Zenn Books
  for (const book of data.zenn?.books ?? []) {
    const title = book.title.trim();
    const key = `book::${normalizeKey(title)}`;
    const url = `https://zenn.dev${book.path}`;
    const slug = book.slug || extractZennSlug(book.path);
    const ga = matchGa4Stats(pageStats, slug);

    articleMap.set(key, {
      title,
      emoji: book.emoji,
      isBook: true,
      date: book.published_at,
      publishedAt: book.published_at,
      tags: ['Book'],
      platforms: [
        {
          type: 'Zenn',
          isBook: true,
          emoji: book.emoji,
          url,
          likes: book.liked_count ?? 0,
          stocks: 0,
          views: ga.matched ? ga.views : null,
          users: ga.matched ? ga.users : undefined,
        },
      ],
      zennViews: ga.views,
      zennUsers: ga.users,
      qiitaViews: null,
      hasViews: ga.matched,
    });
  }

  // 3. Qiita 記事
  for (const article of data.qiita?.articles ?? []) {
    const title = article.title.trim();
    const key = normalizeKey(title);
    const qiitaTags = (article.tags ?? []).map((t) => t.name);
    const qiitaViews =
      typeof article.page_views_count === 'number'
        ? article.page_views_count
        : null;

    const platformEntry: ArticlePlatformStat = {
      type: 'Qiita',
      isBook: false,
      url: article.url,
      likes: article.likes_count ?? 0,
      stocks: article.stocks_count ?? 0,
      views: qiitaViews,
    };

    const existing = articleMap.get(key);
    if (existing) {
      existing.platforms.push(platformEntry);
      existing.tags.push(...qiitaTags);
      if (qiitaViews !== null) {
        existing.qiitaViews = (existing.qiitaViews ?? 0) + qiitaViews;
        existing.hasViews = true;
      }
      const nextDate = safeParseDate(article.updated_at);
      const curDate = safeParseDate(existing.date);
      if (nextDate && (!curDate || nextDate > curDate)) {
        existing.date = article.updated_at;
      }
      const pubDate = safeParseDate(article.created_at);
      const curPub = safeParseDate(existing.publishedAt);
      if (pubDate && (!curPub || pubDate < curPub)) {
        existing.publishedAt = article.created_at;
      }
    } else {
      articleMap.set(key, {
        title,
        isBook: false,
        date: article.updated_at,
        publishedAt: article.created_at || article.updated_at,
        tags: [...qiitaTags],
        platforms: [platformEntry],
        zennViews: 0,
        zennUsers: 0,
        qiitaViews,
        hasViews: qiitaViews !== null,
      });
    }
  }

  const prelim = Array.from(articleMap.entries()).map(([id, raw]) => {
    const totalLikes = raw.platforms.reduce((s, p) => s + p.likes, 0);
    const totalStocks = raw.platforms.reduce((s, p) => s + p.stocks, 0);
    const totalViews = raw.zennViews + (raw.qiitaViews ?? 0);
    const likeRate = totalViews > 0 ? totalLikes / totalViews : null;
    const stockToLikeRatio = totalLikes > 0 ? totalStocks / totalLikes : null;
    const uniqueTypes = new Set(raw.platforms.map((p) => p.type));

    return {
      id,
      title: raw.title,
      emoji: raw.emoji,
      isBook: raw.isBook,
      isCrossPosted: uniqueTypes.size > 1,
      date: raw.date,
      publishedAt: raw.publishedAt,
      daysSinceUpdate: daysSince(raw.date, now),
      tags: dedupeTags(raw.tags),
      platforms: raw.platforms,
      primaryUrl: raw.platforms[0]?.url ?? '#',
      totalLikes,
      totalStocks,
      zennViews: raw.zennViews,
      zennUsers: raw.zennUsers,
      qiitaViews: raw.qiitaViews,
      totalViews,
      hasViews: raw.hasViews || totalViews > 0,
      likeRate,
      stockToLikeRatio,
    };
  });

  // 中央値 PV と加重平均いいね率（PV >= 20 の母集団で総いいね / 総PV を算出）
  const viewsPool = prelim
    .filter((a) => a.totalViews > 0)
    .map((a) => a.totalViews);
  const medianViews = median(viewsPool);

  const benchmarkPool = prelim.filter((a) => a.totalViews >= 20);
  const activePool =
    benchmarkPool.length > 0
      ? benchmarkPool
      : prelim.filter((a) => a.totalViews > 0);
  const poolViews = activePool.reduce((s, a) => s + a.totalViews, 0);
  const poolLikes = activePool.reduce((s, a) => s + a.totalLikes, 0);
  const avgLikeRate = poolViews > 0 ? poolLikes / poolViews : null;

  const quadrantCounts: Record<ArticleQuadrant, number> = {
    star: 0,
    rewrite: 0,
    promote: 0,
    growing: 0,
  };

  const items: EnrichedArticle[] = prelim
    .map((item) => {
      let quadrant: ArticleQuadrant = 'growing';
      if (avgLikeRate !== null && item.likeRate !== null && medianViews > 0) {
        const isHighViews = item.totalViews >= medianViews;
        const isHighRate = item.likeRate >= avgLikeRate;
        if (isHighViews && isHighRate) {
          quadrant = 'star';
        } else if (
          item.totalViews >= Math.max(medianViews, REWRITE_MIN_VIEWS) &&
          !isHighRate
        ) {
          quadrant = 'rewrite';
        } else if (
          !isHighViews &&
          isHighRate &&
          item.totalLikes >= PROMOTE_MIN_LIKES
        ) {
          quadrant = 'promote';
        }
      }
      quadrantCounts[quadrant] += 1;
      return { ...item, quadrant };
    })
    .sort((a, b) => {
      const da = safeParseDate(a.date)?.getTime() ?? 0;
      const db = safeParseDate(b.date)?.getTime() ?? 0;
      return db - da;
    });

  return { items, medianViews, avgLikeRate, quadrantCounts };
}

/**
 * プラットフォーム別比較サマリー (Zenn 記事 / Zenn Book / Qiita 記事)
 */
export function buildPlatformComparison(
  data: DashboardData,
): PlatformSummaryRow[] {
  const pageStats = data.ga4?.pageStats ?? [];

  const zennArticles = data.zenn?.articles ?? [];
  let zennArticleViews = 0;
  let zennArticleLikes = 0;
  let zennArticleStocks = 0;
  for (const a of zennArticles) {
    zennArticleLikes += a.liked_count ?? 0;
    zennArticleStocks += a.bookmarked_count ?? 0;
    zennArticleViews += matchGa4Stats(pageStats, extractZennSlug(a.path)).views;
  }

  const zennBooks = data.zenn?.books ?? [];
  let zennBookViews = 0;
  let zennBookLikes = 0;
  for (const b of zennBooks) {
    zennBookLikes += b.liked_count ?? 0;
    zennBookViews += matchGa4Stats(
      pageStats,
      b.slug || extractZennSlug(b.path),
    ).views;
  }

  const qiitaArticles = data.qiita?.articles ?? [];
  let qiitaLikes = 0;
  let qiitaStocks = 0;
  let qiitaViews = 0;
  for (const q of qiitaArticles) {
    qiitaLikes += q.likes_count ?? 0;
    qiitaStocks += q.stocks_count ?? 0;
    qiitaViews += q.page_views_count ?? 0;
  }

  return [
    {
      platform: 'Zenn 記事',
      key: 'zenn-article',
      count: zennArticles.length,
      totalLikes: zennArticleLikes,
      avgLikes:
        zennArticles.length > 0 ? zennArticleLikes / zennArticles.length : 0,
      totalStocks: zennArticleStocks,
      totalViews: zennArticleViews,
      avgLikeRate:
        zennArticleViews > 0 ? zennArticleLikes / zennArticleViews : null,
    },
    {
      platform: 'Zenn Book',
      key: 'zenn-book',
      count: zennBooks.length,
      totalLikes: zennBookLikes,
      avgLikes: zennBooks.length > 0 ? zennBookLikes / zennBooks.length : 0,
      totalStocks: 0,
      totalViews: zennBookViews,
      avgLikeRate: zennBookViews > 0 ? zennBookLikes / zennBookViews : null,
    },
    {
      platform: 'Qiita 記事',
      key: 'qiita',
      count: qiitaArticles.length,
      totalLikes: qiitaLikes,
      avgLikes:
        qiitaArticles.length > 0 ? qiitaLikes / qiitaArticles.length : 0,
      totalStocks: qiitaStocks,
      totalViews: qiitaViews,
      avgLikeRate: qiitaViews > 0 ? qiitaLikes / qiitaViews : null,
    },
  ];
}

/**
 * タグ別パフォーマンス集計
 */
export function buildTagAnalytics(
  articles: EnrichedArticle[],
): TagPerformance[] {
  const tagMap = new Map<
    string,
    {
      display: string;
      articleCount: number;
      totalLikes: number;
      totalStocks: number;
      totalViews: number;
    }
  >();

  for (const article of articles) {
    for (const tag of article.tags) {
      const key = normalizeKey(tag);
      const current = tagMap.get(key);
      if (current) {
        current.articleCount += 1;
        current.totalLikes += article.totalLikes;
        current.totalStocks += article.totalStocks;
        current.totalViews += article.totalViews;
      } else {
        tagMap.set(key, {
          display: tag,
          articleCount: 1,
          totalLikes: article.totalLikes,
          totalStocks: article.totalStocks,
          totalViews: article.totalViews,
        });
      }
    }
  }

  return Array.from(tagMap.values())
    .map((entry) => ({
      tag: entry.display,
      articleCount: entry.articleCount,
      totalLikes: entry.totalLikes,
      avgLikes:
        entry.articleCount > 0 ? entry.totalLikes / entry.articleCount : 0,
      totalStocks: entry.totalStocks,
      totalViews: entry.totalViews,
      avgLikeRate:
        entry.totalViews > 0 ? entry.totalLikes / entry.totalViews : null,
    }))
    .sort((a, b) => {
      if (b.totalLikes !== a.totalLikes) return b.totalLikes - a.totalLikes;
      return b.articleCount - a.articleCount;
    });
}

/**
 * 直近12ヶ月間の月別アウトプット推移
 */
export function buildMonthlyCadence(
  data: DashboardData,
  now: Date = new Date(),
  months = 12,
): MonthlyCadencePoint[] {
  const buckets = new Map<string, MonthlyCadencePoint>();
  const orderedKeys: string[] = [];

  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const key = `${y}-${m}`;
    orderedKeys.push(key);
    buckets.set(key, {
      monthKey: key,
      label: `${String(y).slice(-2)}/${m}`,
      zennArticles: 0,
      zennBooks: 0,
      qiitaArticles: 0,
      total: 0,
      likesEarned: 0,
    });
  }

  const monthKeyOf = (iso: string | undefined): string | null => {
    const d = safeParseDate(iso);
    if (!d) return null;
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  };

  for (const a of data.zenn?.articles ?? []) {
    const key = monthKeyOf(a.published_at);
    const bucket = key ? buckets.get(key) : undefined;
    if (bucket) {
      bucket.zennArticles += 1;
      bucket.total += 1;
      bucket.likesEarned += a.liked_count ?? 0;
    }
  }

  for (const b of data.zenn?.books ?? []) {
    const key = monthKeyOf(b.published_at);
    const bucket = key ? buckets.get(key) : undefined;
    if (bucket) {
      bucket.zennBooks += 1;
      bucket.total += 1;
      bucket.likesEarned += b.liked_count ?? 0;
    }
  }

  for (const q of data.qiita?.articles ?? []) {
    const key = monthKeyOf(q.created_at || q.updated_at);
    const bucket = key ? buckets.get(key) : undefined;
    if (bucket) {
      bucket.qiitaArticles += 1;
      bucket.total += 1;
      bucket.likesEarned += q.likes_count ?? 0;
    }
  }

  return orderedKeys.map((k) => buckets.get(k) as MonthlyCadencePoint);
}

/**
 * GA4 サマリー・流入元チャネル分析
 */
export function buildGa4Analytics(data: DashboardData): Ga4AnalyticsSummary {
  const summary = data.ga4?.siteSummary;
  const totalUsers = summary?.totalUsers ?? 0;
  const totalSessions = summary?.totalSessions ?? 0;
  const totalPageViews = summary?.totalPageViews ?? 0;

  const rawSources = data.ga4?.trafficSources ?? [];
  const totalChannelSessions = rawSources.reduce(
    (s, r) => s + (r.sessions || 0),
    0,
  );

  const trafficSources: TrafficSourceSummary[] = [...rawSources]
    .sort((a, b) => b.sessions - a.sessions)
    .map((source) => ({
      channel: source.channel || 'Other',
      sessions: source.sessions ?? 0,
      users: source.users ?? 0,
      share:
        totalChannelSessions > 0 ? source.sessions / totalChannelSessions : 0,
      sessionsPerUser: source.users > 0 ? source.sessions / source.users : 0,
    }));

  return {
    totalUsers,
    totalSessions,
    totalPageViews,
    pagesPerSession: totalSessions > 0 ? totalPageViews / totalSessions : 0,
    pagesPerUser: totalUsers > 0 ? totalPageViews / totalUsers : 0,
    startDate: summary?.startDate ?? '30daysAgo',
    endDate: summary?.endDate ?? 'today',
    trafficSources,
  };
}

/**
 * npm 30日推移・WoW成長率・バンドルサイズ分析
 */
export function buildNpmAnalytics(
  data: DashboardData,
  now: Date = new Date(),
): NpmAnalyticsSummary {
  const rawPackages = data.npm?.packages ?? [];
  const totalMonthlyDownloads = rawPackages.reduce(
    (s, p) => s + (p.downloads?.monthlyDownloads ?? 0),
    0,
  );

  let totalWeeklyDownloads = 0;
  let prevWeeklySum = 0;
  let hasPrevWeekly = false;
  const dayMap = new Map<string, Record<string, number>>();

  const packages: EnrichedNpmPackage[] = rawPackages.map((pkg) => {
    const daily = [...(pkg.downloads?.dailyDownloads ?? [])].sort((a, b) =>
      a.day.localeCompare(b.day),
    );
    const weeklyDownloads =
      pkg.downloads?.weeklyDownloads ??
      daily.slice(-7).reduce((s, d) => s + d.downloads, 0);
    const monthlyDownloads =
      pkg.downloads?.monthlyDownloads ??
      daily.reduce((s, d) => s + d.downloads, 0);

    let previousWeeklyDownloads: number | null = null;
    let wowDelta: number | null = null;
    let wowPercent: number | null = null;

    if (daily.length >= 14) {
      const curr7 = daily.slice(-7).reduce((s, d) => s + d.downloads, 0);
      const prev7 = daily.slice(-14, -7).reduce((s, d) => s + d.downloads, 0);
      previousWeeklyDownloads = prev7;
      wowDelta = curr7 - prev7;
      wowPercent =
        prev7 > 0 ? ((curr7 - prev7) / prev7) * 100 : curr7 > 0 ? 100 : 0;
      prevWeeklySum += prev7;
      hasPrevWeekly = true;
    }

    totalWeeklyDownloads += weeklyDownloads;

    for (const point of daily) {
      const entry = dayMap.get(point.day) ?? {};
      entry[pkg.info.name] = point.downloads;
      dayMap.set(point.day, entry);
    }

    const publishSize = pkg.packageSize?.publishSize ?? null;
    const installSize = pkg.packageSize?.installSize ?? null;
    const compressionRatio =
      publishSize && installSize && publishSize > 0
        ? installSize / publishSize
        : null;

    return {
      name: pkg.info.name,
      version: pkg.info.version,
      description: pkg.info.description ?? '',
      url: pkg.info.url || `https://www.npmjs.com/package/${pkg.info.name}`,
      lastPublished: pkg.info.lastPublished,
      daysSincePublish: daysSince(pkg.info.lastPublished, now),
      weeklyDownloads,
      previousWeeklyDownloads,
      monthlyDownloads,
      monthlyShare:
        totalMonthlyDownloads > 0
          ? monthlyDownloads / totalMonthlyDownloads
          : 0,
      wowDelta,
      wowPercent,
      publishSize,
      installSize,
      compressionRatio,
      dailyDownloads: daily,
    };
  });

  packages.sort((a, b) => b.monthlyDownloads - a.monthlyDownloads);

  // 日付軸整列 + 7日移動平均
  const sortedDays = Array.from(dayMap.keys()).sort((a, b) =>
    a.localeCompare(b),
  );
  const totalsHistory: number[] = [];
  const dailySeries: NpmDailySeriesPoint[] = sortedDays.map((day, idx) => {
    const byPackage: Record<string, number> = {};
    const rawDay = dayMap.get(day) ?? {};
    let total = 0;
    for (const pkg of packages) {
      const val = rawDay[pkg.name] ?? 0;
      byPackage[pkg.name] = val;
      total += val;
    }
    totalsHistory.push(total);
    const windowStart = Math.max(0, idx - 6);
    const slice = totalsHistory.slice(windowStart, idx + 1);
    const movingAvg7d =
      slice.length > 0
        ? Math.round(slice.reduce((s, v) => s + v, 0) / slice.length)
        : 0;

    return {
      day,
      label: day.slice(5).replace('-', '/'),
      total,
      movingAvg7d,
      byPackage,
    };
  });

  const gzipSizes = packages
    .map((p) => p.installSize)
    .filter((v): v is number => v !== null);
  const minSizes = packages
    .map((p) => p.publishSize)
    .filter((v): v is number => v !== null);

  const overallWowPercent =
    hasPrevWeekly && prevWeeklySum > 0
      ? ((totalWeeklyDownloads - prevWeeklySum) / prevWeeklySum) * 100
      : hasPrevWeekly && totalWeeklyDownloads > 0
        ? 100
        : null;

  return {
    packages,
    dailySeries,
    totalWeeklyDownloads,
    totalPreviousWeeklyDownloads: hasPrevWeekly ? prevWeeklySum : null,
    totalMonthlyDownloads,
    overallWowPercent,
    avgGzipBytes:
      gzipSizes.length > 0
        ? gzipSizes.reduce((s, v) => s + v, 0) / gzipSizes.length
        : null,
    avgMinifiedBytes:
      minSizes.length > 0
        ? minSizes.reduce((s, v) => s + v, 0) / minSizes.length
        : null,
  };
}

/**
 * GitHub リポジトリ健全性 & 言語構成分析
 */
export function buildGithubAnalytics(
  data: DashboardData,
  now: Date = new Date(),
): GithubAnalyticsSummary {
  const gh = data.github;
  const rawRepos = gh?.repositories ?? [];

  const repositories: EnrichedGithubRepo[] = rawRepos.map((repo) => {
    const age = daysSince(repo.updatedAt, now);
    let freshness: RepoFreshness = 'moderate';
    if (age !== null && age <= ACTIVE_DAYS_THRESHOLD) {
      freshness = 'active';
    } else if (age !== null && age > STALE_DAYS_THRESHOLD) {
      freshness = 'stale';
    }
    return {
      ...repo,
      daysSinceUpdate: age,
      freshness,
      hasOpenIssues: repo.openIssueCount > 0,
    };
  });

  const ownedActiveRepos = repositories.filter(
    (r) => !r.isFork && !r.isArchived,
  );
  const totalOpenIssues = ownedActiveRepos.reduce(
    (s, r) => s + r.openIssueCount,
    0,
  );
  const reposWithIssuesCount = ownedActiveRepos.filter(
    (r) => r.openIssueCount > 0,
  ).length;

  // 言語別集計 (GitHub 非Forkリポジトリ基準)
  const langRepoMap = new Map<string, { count: number; stars: number }>();
  const nonForkRepos = repositories.filter((r) => !r.isFork);
  let totalLangRepos = 0;
  for (const repo of nonForkRepos) {
    if (!repo.primaryLanguage) continue;
    totalLangRepos += 1;
    const prev = langRepoMap.get(repo.primaryLanguage) ?? {
      count: 0,
      stars: 0,
    };
    prev.count += 1;
    prev.stars += repo.stargazerCount;
    langRepoMap.set(repo.primaryLanguage, prev);
  }

  const languagesByRepo: LanguageStat[] = Array.from(langRepoMap.entries())
    .map(([name, val]) => ({
      name,
      value: val.count,
      secondaryValue: val.stars,
      share: totalLangRepos > 0 ? val.count / totalLangRepos : 0,
    }))
    .sort((a, b) => b.value - a.value);

  // 言語別バイト数集計 (LAPRAS github_repositories 基準)
  const langByteMap = new Map<string, number>();
  let totalBytes = 0;
  for (const repo of data.lapras?.portfolio?.github_repositories ?? []) {
    if (repo.is_fork) continue;
    for (const lang of repo.languages ?? []) {
      const b = Number(lang.bytes) || 0;
      if (b <= 0) continue;
      langByteMap.set(lang.name, (langByteMap.get(lang.name) ?? 0) + b);
      totalBytes += b;
    }
  }

  const languagesByBytes: LanguageStat[] = Array.from(langByteMap.entries())
    .map(([name, bytes]) => ({
      name,
      value: bytes,
      share: totalBytes > 0 ? bytes / totalBytes : 0,
    }))
    .sort((a, b) => b.value - a.value);

  return {
    owner: gh?.owner ?? '',
    totalStars:
      gh?.totalStars ?? repositories.reduce((s, r) => s + r.stargazerCount, 0),
    totalForks:
      gh?.totalForks ?? repositories.reduce((s, r) => s + r.forkCount, 0),
    totalOpenIssues,
    reposWithIssuesCount,
    activeRepoCount: ownedActiveRepos.length,
    totalRepoCount: repositories.length,
    repositories,
    languagesByRepo,
    languagesByBytes,
  };
}

/**
 * LAPRAS 3軸スコアと活動タイプ集計
 */
export function buildLaprasAnalytics(
  data: DashboardData,
): LaprasAnalyticsSummary {
  const portfolio = data.lapras?.portfolio;
  const scores = data.lapras?.scores;
  const activities = portfolio?.activities ?? [];

  const activityTypeCounts: Record<string, number> = {};
  for (const act of activities) {
    const key = act.type || 'other';
    activityTypeCounts[key] = (activityTypeCounts[key] ?? 0) + 1;
  }

  return {
    eScore: scores?.e_score ?? portfolio?.e_score ?? 0,
    bScore: scores?.b_score ?? portfolio?.b_score ?? 0,
    iScore: scores?.i_score ?? portfolio?.i_score ?? 0,
    activities,
    activityTypeCounts,
  };
}

/**
 * 運用アクションに繋がる決定論的インサイトを自動抽出
 */
export function buildActionableInsights(
  articles: EnrichedArticle[],
  npm: NpmAnalyticsSummary,
  github: GithubAnalyticsSummary,
  daysSinceLastArticle: number | null,
): ActionableInsight[] {
  const insights: ActionableInsight[] = [];

  // 1. リライト候補 (高PV × 低いいね率)
  const rewriteCandidates = articles
    .filter((a) => a.quadrant === 'rewrite')
    .sort((a, b) => b.totalViews - a.totalViews)
    .slice(0, 3);

  for (const art of rewriteCandidates) {
    insights.push({
      id: `rewrite-${art.id}`,
      category: 'article',
      severity: 'opportunity',
      title: `リライト候補: ${art.title}`,
      detail:
        '流入は多い一方でいいね率が平均未満です。冒頭構成・コード例・まとめの改善で反応向上が見込めます。',
      metricLabel: `PV ${formatNumber(art.totalViews)} · いいね率 ${formatPercent(art.likeRate)}`,
      targetTab: 'articles',
      externalUrl: art.primaryUrl,
    });
  }

  // 2. 再拡散・タイトル改善候補 (高いいね率 × 低PV)
  const promoteCandidates = articles
    .filter((a) => a.quadrant === 'promote')
    .sort((a, b) => (b.likeRate ?? 0) - (a.likeRate ?? 0))
    .slice(0, 2);

  for (const art of promoteCandidates) {
    insights.push({
      id: `promote-${art.id}`,
      category: 'article',
      severity: 'momentum',
      title: `再拡散候補: ${art.title}`,
      detail:
        '読者反応率が高い隠れた良記事です。SNS 再シェアやタイトル・導入の検索最適化が効果的です。',
      metricLabel: `いいね率 ${formatPercent(art.likeRate)} · PV ${formatNumber(art.totalViews)}`,
      targetTab: 'articles',
      externalUrl: art.primaryUrl,
    });
  }

  // 3. GitHub Open Issue アラート
  const issueRepos = github.repositories
    .filter((r) => !r.isFork && !r.isArchived && r.openIssueCount > 0)
    .sort((a, b) => b.openIssueCount - a.openIssueCount)
    .slice(0, 3);

  for (const repo of issueRepos) {
    insights.push({
      id: `gh-issue-${repo.name}`,
      category: 'oss',
      severity: 'warning',
      title: `Open Issue 滞留: ${repo.name}`,
      detail: `${repo.openIssueCount} 件の未解決 Issue があります（★${formatNumber(repo.stargazerCount)}）。優先トリアージ候補です。`,
      metricLabel: `Open ${repo.openIssueCount}件`,
      targetTab: 'github',
      externalUrl: `${repo.url}/issues`,
    });
  }

  // 4. npm WoW 急変検知
  for (const pkg of npm.packages) {
    if (pkg.wowPercent === null) continue;
    if (
      pkg.wowPercent >= NPM_WOW_THRESHOLD &&
      pkg.weeklyDownloads >= NPM_MIN_WEEKLY_FOR_ALERT
    ) {
      insights.push({
        id: `npm-up-${pkg.name}`,
        category: 'trend',
        severity: 'momentum',
        title: `npm 急伸: ${pkg.name}`,
        detail:
          '直近7日のダウンロード数が前週比で大きく伸びています。関連ドキュメント整備やリリースノート発信の好機です。',
        metricLabel: `WoW +${pkg.wowPercent.toFixed(1)}% · ${formatNumber(pkg.weeklyDownloads)}/週`,
        targetTab: 'oss',
        externalUrl: pkg.url,
      });
    } else if (
      pkg.wowPercent <= -NPM_WOW_THRESHOLD &&
      (pkg.previousWeeklyDownloads ?? 0) >= NPM_MIN_WEEKLY_FOR_ALERT
    ) {
      insights.push({
        id: `npm-down-${pkg.name}`,
        category: 'trend',
        severity: 'warning',
        title: `npm 減少傾向: ${pkg.name}`,
        detail:
          '直近7日のダウンロード数が前週比で減少しています。依存互換性や最新ランタイム対応を確認してください。',
        metricLabel: `WoW ${pkg.wowPercent.toFixed(1)}% · ${formatNumber(pkg.weeklyDownloads)}/週`,
        targetTab: 'oss',
        externalUrl: pkg.url,
      });
    }
  }

  // 5. 長期未更新 npm パッケージ
  const staleNpm = npm.packages
    .filter(
      (p) =>
        p.daysSincePublish !== null &&
        p.daysSincePublish >= STALE_DAYS_THRESHOLD,
    )
    .slice(0, 2);

  for (const pkg of staleNpm) {
    insights.push({
      id: `npm-stale-${pkg.name}`,
      category: 'oss',
      severity: 'warning',
      title: `メンテナンス確認: ${pkg.name}`,
      detail: `最終リリースから ${pkg.daysSincePublish} 日経過しています（v${pkg.version}）。依存関係やセキュリティ更新の棚卸し候補です。`,
      metricLabel: `${pkg.daysSincePublish}日経過`,
      targetTab: 'oss',
      externalUrl: pkg.url,
    });
  }

  // 6. 執筆インターバルチェック
  if (
    daysSinceLastArticle !== null &&
    daysSinceLastArticle >= ARTICLE_CADENCE_WARN_DAYS
  ) {
    insights.push({
      id: 'article-cadence',
      category: 'trend',
      severity: 'opportunity',
      title: `アウトプット間隔: ${daysSinceLastArticle} 日経過`,
      detail:
        '直近の記事公開から1ヶ月以上空いています。高反応タグ領域での小ネタ記事やリリース振り返りがおすすめです。',
      metricLabel: `最終公開 ${daysSinceLastArticle}日前`,
      targetTab: 'articles',
    });
  }

  const severityOrder: Record<ActionableInsight['severity'], number> = {
    warning: 0,
    opportunity: 1,
    momentum: 2,
  };

  return insights.sort(
    (a, b) => severityOrder[a.severity] - severityOrder[b.severity],
  );
}

/**
 * DashboardData 全体からコックピット用の全分析結果を一括生成するエントリポイント
 */
export function computeCockpitAnalytics(
  data: DashboardData,
  now: Date = new Date(),
): CockpitAnalytics {
  const ga4 = buildGa4Analytics(data);
  const { items, medianViews, avgLikeRate, quadrantCounts } =
    buildEnrichedArticles(data, now);
  const platformComparison = buildPlatformComparison(data);
  const tags = buildTagAnalytics(items);
  const monthlyCadence = buildMonthlyCadence(data, now, 12);
  const npm = buildNpmAnalytics(data, now);
  const github = buildGithubAnalytics(data, now);
  const lapras = buildLaprasAnalytics(data);

  const totalLikes = items.reduce((s, a) => s + a.totalLikes, 0);
  const totalStocks = items.reduce((s, a) => s + a.totalStocks, 0);
  const totalViews = items.reduce((s, a) => s + a.totalViews, 0);
  const crossPostedCount = items.filter((a) => a.isCrossPosted).length;

  const topZennPerformance = items
    .filter((a) => a.platforms.some((p) => p.type === 'Zenn'))
    .sort((a, b) => b.zennViews - a.zennViews || b.totalLikes - a.totalLikes);

  const latestPublishedDays = items
    .map((a) => daysSince(a.publishedAt, now))
    .filter((d): d is number => d !== null);
  const daysSinceLastArticle =
    latestPublishedDays.length > 0 ? Math.min(...latestPublishedDays) : null;

  const insights = buildActionableInsights(
    items,
    npm,
    github,
    daysSinceLastArticle,
  );

  return {
    updatedAt: data.updatedAt,
    ga4,
    articles: {
      items,
      totalCount: items.length,
      totalLikes,
      totalStocks,
      totalViews,
      avgLikesPerArticle: items.length > 0 ? totalLikes / items.length : 0,
      crossPostedCount,
      medianViews,
      avgLikeRate,
      quadrantCounts,
      platformComparison,
      tags,
      monthlyCadence,
      topZennPerformance,
      daysSinceLastArticle,
    },
    npm,
    github,
    lapras,
    insights,
  };
}
