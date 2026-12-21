import {
  daysSince,
  formatNumber,
  formatPercent,
  safeParseDate,
} from '@/lib/format';
import type {
  ActionableInsight,
  ArticlePlatformStat,
  ArticlePlatformType,
  ArticleQuadrant,
  CockpitAnalytics,
  DashboardData,
  EnrichedArticle,
  EnrichedGithubRepo,
  EnrichedNpmPackage,
  EnrichedSkillStat,
  Ga4AnalyticsSummary,
  GithubAnalyticsSummary,
  LanguageStat,
  LaprasAnalyticsSummary,
  MonthlyCadencePoint,
  NpmAnalyticsSummary,
  NpmDailySeriesPoint,
  PlatformQuadrantBenchmark,
  PlatformSummaryRow,
  RepoFreshness,
  SkillsAnalyticsSummary,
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
const MS_PER_DAY = 86_400_000;

/**
 * ページパスからクエリ・ハッシュ・末尾スラッシュを取り除いて正規化する
 */
export function normalizePagePath(
  path: string | undefined | null,
): string | null {
  if (!path) return null;
  const cleaned = path.split(/[?#]/)[0].trim();
  if (!cleaned) return null;
  const withLeading = cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
  return withLeading.length > 1 ? withLeading.replace(/\/+$/, '') : withLeading;
}

/**
 * Zenn の path (例: /luth/articles/my-slug) から末尾スラッグを抽出する
 */
export function extractZennSlug(
  path: string | undefined | null,
): string | null {
  const normalized = normalizePagePath(path);
  if (!normalized || normalized === '/') return null;
  const segments = normalized.split('/').filter(Boolean);
  return segments.length > 0 ? segments[segments.length - 1] : null;
}

/**
 * GA4 pageStats を正規化ページパス全体で照合して合算する
 * - 記事: 正規化パス完全一致
 * - 書籍 (includeSubpaths: true): 正規化パス自身または配下の章パス一致
 * - activeUsers は複数パス/複数行を単純加算すると重複計上になるため、単一行一致時のみ確定値とし、それ以外は null を返す
 */
export function matchGa4Stats(
  pageStats: Ga4PageStats[] | undefined,
  targetPath: string | null | undefined,
  options?: { includeSubpaths?: boolean },
): {
  views: number;
  users: number | null;
  matched: boolean;
  matchedRows: number;
} {
  const target = normalizePagePath(targetPath);
  if (!pageStats?.length || !target) {
    return { views: 0, users: null, matched: false, matchedRows: 0 };
  }

  const includeSubpaths = options?.includeSubpaths ?? false;
  const prefix = `${target}/`;
  let views = 0;
  let singleRowUsers: number | null = null;
  let matchedRows = 0;

  for (const row of pageStats) {
    const rowPath = normalizePagePath(row.path);
    if (!rowPath) continue;
    const isMatch =
      rowPath === target || (includeSubpaths && rowPath.startsWith(prefix));
    if (isMatch) {
      views += Number(row.views) || 0;
      matchedRows += 1;
      singleRowUsers = matchedRows === 1 ? Number(row.users) || 0 : null;
    }
  }

  return {
    views,
    users: matchedRows === 1 ? singleRowUsers : null,
    matched: matchedRows > 0,
    matchedRows,
  };
}

function normalizeKey(value: string): string {
  return value.trim().toLowerCase();
}

function normalizeUrlKey(value: string | undefined | null): string | null {
  if (!value) return null;
  const trimmed = value.trim().replace(/\/+$/, '').toLowerCase();
  return trimmed || null;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

interface LaprasTitleTagEntry {
  url: string | null;
  tags: string[];
  count: number;
}

function buildLaprasTagLookup(portfolio?: LaprasPortfolio) {
  const zennByUrl = new Map<string, string[]>();
  const zennByTitle = new Map<string, LaprasTitleTagEntry>();

  for (const item of portfolio?.zenn_articles ?? []) {
    const urlKey = normalizeUrlKey(item.url);
    const titleKey = item.title ? normalizeKey(item.title) : null;
    const tags = item.tags ?? [];

    if (urlKey && tags.length > 0) {
      zennByUrl.set(urlKey, tags);
    }
    if (titleKey) {
      const existing = zennByTitle.get(titleKey);
      if (existing) {
        existing.count += 1;
      } else {
        zennByTitle.set(titleKey, {
          url: urlKey,
          tags,
          count: 1,
        });
      }
    }
  }

  return { zennByUrl, zennByTitle };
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

function computeBenchmarkForPool(
  pool: { rateViews: number; rateLikes: number }[],
): PlatformQuadrantBenchmark {
  if (pool.length === 0) {
    return { medianViews: 0, avgRate: null, sampleCount: 0 };
  }
  const medianViews = median(pool.map((a) => a.rateViews));
  const weightedPool = pool.filter((a) => a.rateViews >= 20);
  const activePool = weightedPool.length > 0 ? weightedPool : pool;
  const sumViews = activePool.reduce((s, a) => s + a.rateViews, 0);
  const sumLikes = activePool.reduce((s, a) => s + a.rateLikes, 0);
  return {
    medianViews,
    avgRate: sumViews > 0 ? sumLikes / sumViews : null,
    sampleCount: pool.length,
  };
}

/**
 * YYYY-MM-DD を UTC 日次タイムスタンプへ厳密パースする
 */
function parseIsoDayUtc(day: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const date = Number(match[3]);
  const utc = Date.UTC(year, month - 1, date);
  const check = new Date(utc);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== date
  ) {
    return null;
  }
  return utc;
}

/**
 * 末尾14件が重複・欠落のない連続14暦日であるか検証し、当週7日・前週7日・日付署名を返す
 */
function extractConsecutive14Days(
  daily: { day: string; downloads: number }[],
): { curr7: number; prev7: number; dateSignature: string } | null {
  if (daily.length < 14) return null;
  const window14 = daily.slice(-14);
  let prevTs: number | null = null;

  for (const entry of window14) {
    const ts = parseIsoDayUtc(entry.day);
    if (ts === null) return null;
    if (prevTs !== null && ts - prevTs !== MS_PER_DAY) {
      return null;
    }
    prevTs = ts;
  }

  const prev7 = window14.slice(0, 7).reduce((s, d) => s + d.downloads, 0);
  const curr7 = window14.slice(7, 14).reduce((s, d) => s + d.downloads, 0);
  const dateSignature = window14.map((d) => d.day.trim()).join(',');

  return { curr7, prev7, dateSignature };
}

interface RawMergedArticle {
  id: string;
  title: string;
  emoji?: string;
  isBook: boolean;
  date: string;
  publishedAt: string;
  tags: string[];
  platforms: ArticlePlatformStat[];
  zennLikes: number;
  zennViews: number;
  zennUsers: number | null;
  qiitaViews: number | null;
  hasViews: boolean;
}

/**
 * Zenn記事・Zenn Book・Qiita記事を統合し、GA4 PV/UU と LAPRAS タグをエンリッチ
 * - 同一媒体内は元IDで独立保持し、意図しないタイトル重複統合を防止
 * - Zenn記事とQiita記事の間で正規化タイトル候補が一意な場合のみクロスポスト名寄せ
 * - 4象限診断の基準値（中央値PV・加重平均反応比）は Zenn系(30日PV) と Qiita系(累計PV) で母集団を分離して算出
 */
export function buildEnrichedArticles(
  data: DashboardData,
  now: Date = new Date(),
): {
  items: EnrichedArticle[];
  medianViews: number;
  avgLikeRate: number | null;
  zennBenchmark: PlatformQuadrantBenchmark;
  qiitaBenchmark: PlatformQuadrantBenchmark;
  quadrantCounts: Record<ArticleQuadrant, number>;
} {
  const pageStats = data.ga4?.pageStats ?? [];
  const laprasTags = buildLaprasTagLookup(data.lapras?.portfolio);

  const zennArticles = data.zenn?.articles ?? [];
  const zennBooks = data.zenn?.books ?? [];
  const qiitaArticles = data.qiita?.articles ?? [];

  // 媒体間のタイトル一意性カウント（候補が一意な場合のみ名寄せ・タイトル補完するため）
  const zennTitleCounts = new Map<string, number>();
  for (const a of zennArticles) {
    const k = normalizeKey(a.title);
    zennTitleCounts.set(k, (zennTitleCounts.get(k) ?? 0) + 1);
  }
  const qiitaTitleCounts = new Map<string, number>();
  for (const a of qiitaArticles) {
    const k = normalizeKey(a.title);
    qiitaTitleCounts.set(k, (qiitaTitleCounts.get(k) ?? 0) + 1);
  }

  const rawEntries: RawMergedArticle[] = [];
  const uniqueZennByTitle = new Map<string, RawMergedArticle>();

  // 1. Zenn 記事 (元IDで独立保持)
  for (let i = 0; i < zennArticles.length; i++) {
    const article = zennArticles[i];
    const title = article.title.trim();
    const normTitle = normalizeKey(title);
    const url = `https://zenn.dev${article.path}`;
    const normUrl = normalizeUrlKey(url);
    const ga = matchGa4Stats(pageStats, article.path, {
      includeSubpaths: false,
    });

    // URL 一致を最優先し、タイトル補完は Zenn 側・LAPRAS 側ともに候補が一意かつ URL が矛盾しない場合のみ
    let enrichedTags =
      (normUrl ? laprasTags.zennByUrl.get(normUrl) : undefined) ?? [];
    if (enrichedTags.length === 0 && zennTitleCounts.get(normTitle) === 1) {
      const titleCandidate = laprasTags.zennByTitle.get(normTitle);
      if (
        titleCandidate &&
        titleCandidate.count === 1 &&
        titleCandidate.tags.length > 0 &&
        (!titleCandidate.url || !normUrl || titleCandidate.url === normUrl)
      ) {
        enrichedTags = titleCandidate.tags;
      }
    }

    const likes = article.liked_count ?? 0;

    const entry: RawMergedArticle = {
      id: `zenn-${article.id ?? i}`,
      title,
      emoji: article.emoji,
      isBook: false,
      date: article.published_at,
      publishedAt: article.published_at,
      tags: [...enrichedTags],
      platforms: [
        {
          type: 'Zenn',
          isBook: false,
          emoji: article.emoji,
          url,
          likes,
          stocks: article.bookmarked_count ?? 0,
          views: ga.matched ? ga.views : null,
          users: ga.users,
        },
      ],
      zennLikes: likes,
      zennViews: ga.views,
      zennUsers: ga.users,
      qiitaViews: null,
      hasViews: ga.matched,
    };

    rawEntries.push(entry);
    if (zennTitleCounts.get(normTitle) === 1) {
      uniqueZennByTitle.set(normTitle, entry);
    }
  }

  // 2. Zenn Books (元IDで独立保持・配下章パスもPV集計対象)
  for (let i = 0; i < zennBooks.length; i++) {
    const book = zennBooks[i];
    const title = book.title.trim();
    const url = `https://zenn.dev${book.path}`;
    const ga = matchGa4Stats(pageStats, book.path, { includeSubpaths: true });
    const likes = book.liked_count ?? 0;

    rawEntries.push({
      id: `zenn-book-${book.id ?? i}`,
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
          likes,
          stocks: 0,
          views: ga.matched ? ga.views : null,
          users: ga.users,
        },
      ],
      zennLikes: likes,
      zennViews: ga.views,
      zennUsers: ga.users,
      qiitaViews: null,
      hasViews: ga.matched,
    });
  }

  // 3. Qiita 記事 (Zenn・Qiita間で候補が一意な場合のみ名寄せ)
  for (let i = 0; i < qiitaArticles.length; i++) {
    const article = qiitaArticles[i];
    const title = article.title.trim();
    const normTitle = normalizeKey(title);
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

    const mergeTarget =
      qiitaTitleCounts.get(normTitle) === 1
        ? uniqueZennByTitle.get(normTitle)
        : undefined;

    if (mergeTarget) {
      mergeTarget.platforms.push(platformEntry);
      mergeTarget.tags.push(...qiitaTags);
      if (qiitaViews !== null) {
        mergeTarget.qiitaViews = (mergeTarget.qiitaViews ?? 0) + qiitaViews;
        mergeTarget.hasViews = true;
      }
      const nextDate = safeParseDate(article.updated_at);
      const curDate = safeParseDate(mergeTarget.date);
      if (nextDate && (!curDate || nextDate > curDate)) {
        mergeTarget.date = article.updated_at;
      }
      const pubDate = safeParseDate(article.created_at);
      const curPub = safeParseDate(mergeTarget.publishedAt);
      if (pubDate && (!curPub || pubDate < curPub)) {
        mergeTarget.publishedAt = article.created_at;
      }
    } else {
      rawEntries.push({
        id: `qiita-${article.id || i}`,
        title,
        isBook: false,
        date: article.updated_at,
        publishedAt: article.created_at || article.updated_at,
        tags: [...qiitaTags],
        platforms: [platformEntry],
        zennLikes: 0,
        zennViews: 0,
        zennUsers: null,
        qiitaViews,
        hasViews: qiitaViews !== null,
      });
    }
  }

  const prelim = rawEntries.map((raw) => {
    const totalLikes = raw.platforms.reduce((s, p) => s + p.likes, 0);
    const totalStocks = raw.platforms.reduce((s, p) => s + p.stocks, 0);
    const stockToLikeRatio = totalLikes > 0 ? totalStocks / totalLikes : null;
    const uniqueTypes = new Set(raw.platforms.map((p) => p.type));

    // Zenn 単体の反応比 (参考値: 累計いいね ÷ 直近30日 GA4 PV)
    const zennLikeRate =
      raw.zennViews > 0 ? raw.zennLikes / raw.zennViews : null;

    // 記事の反応比: PV がある媒体が1種類だけの場合のみその媒体の likes / views を採用
    // (Zenn=30日GA4 PV参考値 / Qiita=累計PVいいね率。両媒体にPVがある重複投稿は期間混在のため null)
    const matchedPlatforms = raw.platforms.filter(
      (p) => p.views !== null && p.views > 0,
    );
    const matchedTypes = new Set(matchedPlatforms.map((p) => p.type));

    let likeRate: number | null = null;
    let rateLikes = 0;
    let rateViews = 0;
    let ratePlatform: ArticlePlatformType | null = null;

    if (matchedTypes.size === 1) {
      ratePlatform = matchedPlatforms[0].type;
      rateLikes = matchedPlatforms.reduce((s, p) => s + p.likes, 0);
      rateViews = matchedPlatforms.reduce((s, p) => s + (p.views ?? 0), 0);
      likeRate = rateViews > 0 ? rateLikes / rateViews : null;
    }

    const isReferenceRate = ratePlatform === 'Zenn';

    return {
      id: raw.id,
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
      zennLikes: raw.zennLikes,
      zennViews: raw.zennViews,
      zennUsers: raw.zennUsers,
      zennLikeRate,
      qiitaViews: raw.qiitaViews,
      hasViews: raw.hasViews || raw.zennViews > 0 || raw.qiitaViews !== null,
      likeRate,
      isReferenceRate,
      rateLikes,
      rateViews,
      ratePlatform,
      stockToLikeRatio,
    };
  });

  // 媒体グループ別に母集団基準を分離 (Zenn 30日PV系 vs Qiita 累計PV系を混ぜない)
  const zennPool = prelim.filter(
    (a) => a.ratePlatform === 'Zenn' && a.likeRate !== null && a.rateViews > 0,
  );
  const qiitaPool = prelim.filter(
    (a) => a.ratePlatform === 'Qiita' && a.likeRate !== null && a.rateViews > 0,
  );

  const zennBenchmark = computeBenchmarkForPool(zennPool);
  const qiitaBenchmark = computeBenchmarkForPool(qiitaPool);

  // 後方互換・代表ベンチマーク (Zenn 優先、なければ Qiita)
  const primaryBenchmark =
    zennBenchmark.sampleCount > 0 ? zennBenchmark : qiitaBenchmark;
  const medianViews = primaryBenchmark.medianViews;
  const avgLikeRate = primaryBenchmark.avgRate;

  const quadrantCounts: Record<ArticleQuadrant, number> = {
    star: 0,
    rewrite: 0,
    promote: 0,
    growing: 0,
  };

  const items: EnrichedArticle[] = prelim
    .map((item) => {
      let quadrant: ArticleQuadrant = 'growing';
      const bench =
        item.ratePlatform === 'Zenn'
          ? zennBenchmark
          : item.ratePlatform === 'Qiita'
            ? qiitaBenchmark
            : null;

      if (
        bench &&
        bench.avgRate !== null &&
        bench.avgRate > 0 &&
        item.likeRate !== null &&
        bench.medianViews > 0
      ) {
        const isHighViews = item.rateViews >= bench.medianViews;
        const isHighRate = item.rateLikes > 0 && item.likeRate >= bench.avgRate;
        if (isHighViews && isHighRate) {
          quadrant = 'star';
        } else if (
          item.rateViews >= Math.max(bench.medianViews, REWRITE_MIN_VIEWS) &&
          !isHighRate
        ) {
          quadrant = 'rewrite';
        } else if (
          !isHighViews &&
          isHighRate &&
          item.rateLikes >= PROMOTE_MIN_LIKES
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

  return {
    items,
    medianViews,
    avgLikeRate,
    zennBenchmark,
    qiitaBenchmark,
    quadrantCounts,
  };
}

/**
 * プラットフォーム別比較サマリー (Zenn 記事 / Zenn Book / Qiita 記事)
 * - 計測済み記事が 0 件の場合は totalViews を null にし、実測 0 件と区別
 * - avgLikeRate は PV が取得できた記事だけの likes / views で算出
 */
export function buildPlatformComparison(
  data: DashboardData,
): PlatformSummaryRow[] {
  const pageStats = data.ga4?.pageStats ?? [];

  const zennArticles = data.zenn?.articles ?? [];
  let zennArticleViews = 0;
  let zennArticleLikes = 0;
  let zennArticleStocks = 0;
  let zennArticleMeasuredCount = 0;
  let zennArticleMatchedLikes = 0;
  let zennArticleMatchedViews = 0;
  for (const a of zennArticles) {
    const likes = a.liked_count ?? 0;
    zennArticleLikes += likes;
    zennArticleStocks += a.bookmarked_count ?? 0;
    const ga = matchGa4Stats(pageStats, a.path, { includeSubpaths: false });
    if (ga.matched) {
      zennArticleMeasuredCount += 1;
      zennArticleViews += ga.views;
      if (ga.views > 0) {
        zennArticleMatchedLikes += likes;
        zennArticleMatchedViews += ga.views;
      }
    }
  }

  const zennBooks = data.zenn?.books ?? [];
  let zennBookViews = 0;
  let zennBookLikes = 0;
  let zennBookMeasuredCount = 0;
  let zennBookMatchedLikes = 0;
  let zennBookMatchedViews = 0;
  for (const b of zennBooks) {
    const likes = b.liked_count ?? 0;
    zennBookLikes += likes;
    const ga = matchGa4Stats(pageStats, b.path, { includeSubpaths: true });
    if (ga.matched) {
      zennBookMeasuredCount += 1;
      zennBookViews += ga.views;
      if (ga.views > 0) {
        zennBookMatchedLikes += likes;
        zennBookMatchedViews += ga.views;
      }
    }
  }

  const qiitaArticles = data.qiita?.articles ?? [];
  let qiitaLikes = 0;
  let qiitaStocks = 0;
  let qiitaViews = 0;
  let qiitaMeasuredCount = 0;
  let qiitaMatchedLikes = 0;
  let qiitaMatchedViews = 0;
  for (const q of qiitaArticles) {
    const likes = q.likes_count ?? 0;
    qiitaLikes += likes;
    qiitaStocks += q.stocks_count ?? 0;
    if (typeof q.page_views_count === 'number') {
      qiitaMeasuredCount += 1;
      qiitaViews += q.page_views_count;
      if (q.page_views_count > 0) {
        qiitaMatchedLikes += likes;
        qiitaMatchedViews += q.page_views_count;
      }
    }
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
      totalViews: zennArticleMeasuredCount > 0 ? zennArticleViews : null,
      measuredViewCount: zennArticleMeasuredCount,
      avgLikeRate:
        zennArticleMatchedViews > 0
          ? zennArticleMatchedLikes / zennArticleMatchedViews
          : null,
      isReferenceRate: true,
    },
    {
      platform: 'Zenn Book',
      key: 'zenn-book',
      count: zennBooks.length,
      totalLikes: zennBookLikes,
      avgLikes: zennBooks.length > 0 ? zennBookLikes / zennBooks.length : 0,
      totalStocks: 0,
      totalViews: zennBookMeasuredCount > 0 ? zennBookViews : null,
      measuredViewCount: zennBookMeasuredCount,
      avgLikeRate:
        zennBookMatchedViews > 0
          ? zennBookMatchedLikes / zennBookMatchedViews
          : null,
      isReferenceRate: true,
    },
    {
      platform: 'Qiita 記事',
      key: 'qiita',
      count: qiitaArticles.length,
      totalLikes: qiitaLikes,
      avgLikes:
        qiitaArticles.length > 0 ? qiitaLikes / qiitaArticles.length : 0,
      totalStocks: qiitaStocks,
      totalViews: qiitaMeasuredCount > 0 ? qiitaViews : null,
      measuredViewCount: qiitaMeasuredCount,
      avgLikeRate:
        qiitaMatchedViews > 0 ? qiitaMatchedLikes / qiitaMatchedViews : null,
      isReferenceRate: false,
    },
  ];
}

/**
 * タグ別パフォーマンス集計
 * - avgLikeRate は同一媒体でPVが揃った記事群に限定して算出（異なる集計期間の混在時は null）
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
      zennViews30d: number;
      qiitaViewsTotal: number;
      matchedLikes: number;
      matchedViews: number;
      ratePlatforms: Set<ArticlePlatformType>;
    }
  >();

  for (const article of articles) {
    for (const tag of article.tags) {
      const key = normalizeKey(tag);
      let entry = tagMap.get(key);
      if (!entry) {
        entry = {
          display: tag,
          articleCount: 0,
          totalLikes: 0,
          totalStocks: 0,
          zennViews30d: 0,
          qiitaViewsTotal: 0,
          matchedLikes: 0,
          matchedViews: 0,
          ratePlatforms: new Set<ArticlePlatformType>(),
        };
        tagMap.set(key, entry);
      }
      entry.articleCount += 1;
      entry.totalLikes += article.totalLikes;
      entry.totalStocks += article.totalStocks;
      entry.zennViews30d += article.zennViews;
      entry.qiitaViewsTotal += article.qiitaViews ?? 0;
      if (
        article.likeRate !== null &&
        article.ratePlatform !== null &&
        article.rateViews > 0
      ) {
        entry.matchedLikes += article.rateLikes;
        entry.matchedViews += article.rateViews;
        entry.ratePlatforms.add(article.ratePlatform);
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
      zennViews30d: entry.zennViews30d,
      qiitaViewsTotal: entry.qiitaViewsTotal,
      avgLikeRate:
        entry.ratePlatforms.size === 1 && entry.matchedViews > 0
          ? entry.matchedLikes / entry.matchedViews
          : null,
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
 * - 全体の前週比は全パッケージで重複・欠落のない同一の14暦日が揃った場合のみ算出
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
  let comparableCurrWeeklySum = 0;
  let comparablePrevWeeklySum = 0;
  let comparableCount = 0;
  const dateSignatures = new Set<string>();
  const dayMap = new Map<string, Record<string, number>>();

  const packages: EnrichedNpmPackage[] = rawPackages.map((pkg) => {
    const daily = [...(pkg.downloads?.dailyDownloads ?? [])].sort((a, b) =>
      a.day.localeCompare(b.day),
    );
    let weeklyDownloads =
      pkg.downloads?.weeklyDownloads ??
      daily.slice(-7).reduce((s, d) => s + d.downloads, 0);
    const monthlyDownloads =
      pkg.downloads?.monthlyDownloads ??
      daily.reduce((s, d) => s + d.downloads, 0);

    let previousWeeklyDownloads: number | null = null;
    let wowDelta: number | null = null;
    let wowPercent: number | null = null;

    const window14 = extractConsecutive14Days(daily);
    if (window14) {
      const { curr7, prev7, dateSignature } = window14;
      weeklyDownloads = curr7;
      previousWeeklyDownloads = prev7;
      wowDelta = curr7 - prev7;
      wowPercent = prev7 > 0 ? ((curr7 - prev7) / prev7) * 100 : null;
      comparableCurrWeeklySum += curr7;
      comparablePrevWeeklySum += prev7;
      comparableCount += 1;
      dateSignatures.add(dateSignature);
    }

    totalWeeklyDownloads += weeklyDownloads;

    for (const point of daily) {
      const entry = dayMap.get(point.day) ?? {};
      entry[pkg.info.name] = point.downloads;
      dayMap.set(point.day, entry);
    }

    const unpackedSize =
      pkg.packageSize?.unpackedSize ?? pkg.packageSize?.publishSize ?? null;
    const tarballSize =
      pkg.packageSize?.tarballSize ?? pkg.packageSize?.installSize ?? null;
    const compressionRatio =
      unpackedSize && tarballSize && unpackedSize > 0
        ? tarballSize / unpackedSize
        : null;

    return {
      name: pkg.info.name,
      version: pkg.info.version,
      description: pkg.info.description ?? '',
      url: pkg.info.url || `https://www.npmjs.com/package/${pkg.info.name}`,
      lastPublished: pkg.info.lastPublished ?? null,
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
      unpackedSize,
      tarballSize,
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

  const tarballSizes = packages
    .map((p) => p.tarballSize)
    .filter((v): v is number => v !== null);
  const unpackedSizes = packages
    .map((p) => p.unpackedSize)
    .filter((v): v is number => v !== null);

  // 全パッケージが同一の連続14暦日で揃っている場合のみ全体 WoW を算出
  const allPackagesComparable =
    packages.length > 0 &&
    comparableCount === packages.length &&
    dateSignatures.size === 1;
  const totalPreviousWeeklyDownloads = allPackagesComparable
    ? comparablePrevWeeklySum
    : null;
  const overallWowPercent =
    allPackagesComparable && comparablePrevWeeklySum > 0
      ? ((comparableCurrWeeklySum - comparablePrevWeeklySum) /
          comparablePrevWeeklySum) *
        100
      : null;

  return {
    packages,
    dailySeries,
    totalWeeklyDownloads,
    totalPreviousWeeklyDownloads,
    totalMonthlyDownloads,
    overallWowPercent,
    avgUnpackedBytes:
      unpackedSizes.length > 0
        ? unpackedSizes.reduce((s, v) => s + v, 0) / unpackedSizes.length
        : null,
    avgTarballBytes:
      tarballSizes.length > 0
        ? tarballSizes.reduce((s, v) => s + v, 0) / tarballSizes.length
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
    const activityDate = repo.pushedAt ?? repo.updatedAt;
    const age = daysSince(activityDate, now);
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

  const ownedPublicRepos = repositories.filter(
    (r) => !r.isFork && !r.isArchived,
  );
  const archivedNameSet = new Set(
    repositories.filter((r) => r.isArchived).map((r) => r.name.toLowerCase()),
  );
  const recentlyActiveRepoCount = ownedPublicRepos.filter(
    (r) => r.freshness === 'active',
  ).length;
  const totalOpenIssues = ownedPublicRepos.reduce(
    (s, r) => s + r.openIssueCount,
    0,
  );
  const reposWithIssuesCount = ownedPublicRepos.filter(
    (r) => r.openIssueCount > 0,
  ).length;

  // 言語別集計 (非Fork・非Archive の自作公開リポジトリ基準に統一)
  const langRepoMap = new Map<string, { count: number; stars: number }>();
  let totalLangRepos = 0;
  for (const repo of ownedPublicRepos) {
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

  // 言語別バイト数集計 (LAPRAS github_repositories 基準・Fork/Archive除外)
  const langByteMap = new Map<string, number>();
  let totalBytes = 0;
  for (const repo of data.lapras?.portfolio?.github_repositories ?? []) {
    if (repo.is_fork) continue;
    if (repo.title && archivedNameSet.has(repo.title.toLowerCase())) continue;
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

  const totalStars = ownedPublicRepos.reduce((s, r) => s + r.stargazerCount, 0);
  const totalForks = ownedPublicRepos.reduce((s, r) => s + r.forkCount, 0);

  return {
    owner: gh?.owner ?? '',
    totalStars,
    totalForks,
    totalOpenIssues,
    reposWithIssuesCount,
    ownedRepoCount: ownedPublicRepos.length,
    recentlyActiveRepoCount,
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

function resolveInsightArticleMeta(art: EnrichedArticle): {
  url: string;
  platformTag: string;
  pvLabel: string;
  rateLabel: string;
} {
  const matchedPlatform = art.ratePlatform
    ? art.platforms.find((p) => p.type === art.ratePlatform)
    : undefined;
  const url = matchedPlatform?.url ?? art.primaryUrl;

  if (art.ratePlatform === 'Qiita') {
    return {
      url,
      platformTag: 'Qiita',
      pvLabel: `累計PV ${formatNumber(art.rateViews)}`,
      rateLabel: `いいね率 ${formatPercent(art.likeRate)}`,
    };
  }
  return {
    url,
    platformTag: 'Zenn(参考)',
    pvLabel: `30日PV ${formatNumber(art.rateViews)}`,
    rateLabel: `反応比 ${formatPercent(art.likeRate)}`,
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

  // 1. リライト候補 (高PV × 低反応比)
  const rewriteCandidates = articles
    .filter((a) => a.quadrant === 'rewrite')
    .sort((a, b) => b.rateViews - a.rateViews)
    .slice(0, 3);

  for (const art of rewriteCandidates) {
    const meta = resolveInsightArticleMeta(art);
    insights.push({
      id: `rewrite-${art.id}`,
      category: 'article',
      severity: 'opportunity',
      title: `リライト候補: ${art.title}`,
      detail:
        '流入は多い一方で同媒体内の基準より反応比が低めです。冒頭構成・コード例・まとめの改善で反応向上が見込めます。',
      metricLabel: `${meta.platformTag} · ${meta.pvLabel} · ${meta.rateLabel}`,
      targetTab: 'articles',
      externalUrl: meta.url,
    });
  }

  // 2. 再拡散・タイトル改善候補 (高反応比 × 低PV)
  const promoteCandidates = articles
    .filter((a) => a.quadrant === 'promote')
    .sort((a, b) => (b.likeRate ?? 0) - (a.likeRate ?? 0))
    .slice(0, 2);

  for (const art of promoteCandidates) {
    const meta = resolveInsightArticleMeta(art);
    insights.push({
      id: `promote-${art.id}`,
      category: 'article',
      severity: 'momentum',
      title: `再拡散候補: ${art.title}`,
      detail:
        '読者反応が高い隠れた良記事です。SNS 再シェアやタイトル・導入の検索最適化が効果的です。',
      metricLabel: `${meta.platformTag} · ${meta.rateLabel} · ${meta.pvLabel}`,
      targetTab: 'articles',
      externalUrl: meta.url,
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
 * Agent Skills (skills.sh) 統計の集計サマリーを構築する
 */
export function buildSkillsAnalytics(
  data: DashboardData,
): SkillsAnalyticsSummary {
  const rawItems = data.skills?.items ?? [];
  const byId = new Map<string, (typeof rawItems)[number]>();
  for (const item of rawItems) {
    const existing = byId.get(item.id);
    if (!existing || item.installs > existing.installs) {
      byId.set(item.id, item);
    }
  }

  const deduped = Array.from(byId.values()).sort(
    (a, b) => b.installs - a.installs || a.name.localeCompare(b.name),
  );
  const totalInstalls = deduped.reduce((sum, item) => sum + item.installs, 0);

  const items: EnrichedSkillStat[] = deduped.map((item) => ({
    ...item,
    installShare: totalInstalls > 0 ? item.installs / totalInstalls : 0,
    installCommand: `npx skills add ${item.source}`,
  }));

  const sourceSet = new Set<string>(data.skills?.sources ?? []);
  for (const item of items) {
    if (item.source) sourceSet.add(item.source);
  }
  const sources = Array.from(sourceSet);

  return {
    sources,
    items,
    totalInstalls,
    totalSkills: items.length,
    sourceCount: sources.length,
  };
}

/**
 * DashboardData 全体からコックピット用の全分析結果を一括生成するエントリポイント
 */
export function computeCockpitAnalytics(
  data: DashboardData,
  now: Date = new Date(),
): CockpitAnalytics {
  const ga4 = buildGa4Analytics(data);
  const {
    items,
    medianViews,
    avgLikeRate,
    zennBenchmark,
    qiitaBenchmark,
    quadrantCounts,
  } = buildEnrichedArticles(data, now);
  const platformComparison = buildPlatformComparison(data);
  const tags = buildTagAnalytics(items);
  const monthlyCadence = buildMonthlyCadence(data, now, 12);
  const npm = buildNpmAnalytics(data, now);
  const skills = buildSkillsAnalytics(data);
  const github = buildGithubAnalytics(data, now);
  const lapras = buildLaprasAnalytics(data);

  const totalLikes = items.reduce((s, a) => s + a.totalLikes, 0);
  const totalStocks = items.reduce((s, a) => s + a.totalStocks, 0);
  const totalZennViews30d = items.reduce((s, a) => s + a.zennViews, 0);
  const totalQiitaViews = items.reduce((s, a) => s + (a.qiitaViews ?? 0), 0);
  const crossPostedCount = items.filter((a) => a.isCrossPosted).length;

  const topZennPerformance = items
    .filter((a) => a.platforms.some((p) => p.type === 'Zenn'))
    .sort((a, b) => b.zennViews - a.zennViews || b.zennLikes - a.zennLikes);

  // 名寄せ前の各媒体の公開日から直近の公開日を算出（月別グラフと整合）
  const rawPublishedDates: (string | undefined)[] = [
    ...(data.zenn?.articles ?? []).map((a) => a.published_at),
    ...(data.zenn?.books ?? []).map((b) => b.published_at),
    ...(data.qiita?.articles ?? []).map((q) => q.created_at || q.updated_at),
  ];
  const latestPublishedDays = rawPublishedDates
    .map((d) => daysSince(d, now))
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
      totalZennViews30d,
      totalQiitaViews,
      avgLikesPerArticle: items.length > 0 ? totalLikes / items.length : 0,
      crossPostedCount,
      medianViews,
      avgLikeRate,
      zennBenchmark,
      qiitaBenchmark,
      quadrantCounts,
      platformComparison,
      tags,
      monthlyCadence,
      topZennPerformance,
      daysSinceLastArticle,
    },
    npm,
    skills,
    github,
    lapras,
    insights,
  };
}
