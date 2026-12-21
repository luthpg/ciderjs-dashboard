import type {
  Ga4PageStats,
  Ga4SiteSummary,
  Ga4TrafficSource,
} from '@/types/ga4';
import type { GithubOverview, GithubRepoStats } from '@/types/github';
import type { LaprasActivity, LaprasPortfolio } from '@/types/lapras';
import type { NpmPackageSummary } from '@/types/npm';
import type { QiitaArticle } from '@/types/qiita';
import type { SkillStat, SkillsOverview } from '@/types/skills';
import type { ZennArticle, ZennBook } from '@/types/zenn';

export type CockpitTab = 'overview' | 'articles' | 'oss' | 'github';

export interface DashboardData {
  updatedAt: string;
  sourceUpdatedAt?: Record<string, string>;
  ga4?: {
    pageStats?: Ga4PageStats[];
    trafficSources?: Ga4TrafficSource[];
    siteSummary?: Ga4SiteSummary;
  };
  github?: GithubOverview;
  lapras?: {
    username?: string;
    scores?: {
      e_score?: number;
      b_score?: number;
      i_score?: number;
    };
    portfolio?: LaprasPortfolio;
  };
  npm?: {
    packages?: NpmPackageSummary[];
  };
  skills?: SkillsOverview;
  qiita?: {
    totalArticles?: number;
    totalLikes?: number;
    articles?: QiitaArticle[];
  };
  zenn?: {
    totalArticles?: number;
    totalLikes?: number;
    articles?: ZennArticle[];
    books?: ZennBook[];
  };
}

export type ArticlePlatformType = 'Zenn' | 'Qiita';

export type ArticleQuadrant = 'star' | 'rewrite' | 'promote' | 'growing';

export interface ArticlePlatformStat {
  type: ArticlePlatformType;
  isBook?: boolean;
  emoji?: string;
  url: string;
  likes: number;
  stocks: number;
  views: number | null;
  users?: number | null;
}

export interface EnrichedArticle {
  id: string;
  title: string;
  emoji?: string;
  isBook: boolean;
  isCrossPosted: boolean;
  date: string;
  publishedAt: string;
  daysSinceUpdate: number | null;
  tags: string[];
  platforms: ArticlePlatformStat[];
  primaryUrl: string;
  totalLikes: number;
  totalStocks: number;
  zennLikes: number;
  zennViews: number;
  /** 単一GA4パス一致時のみ確定値。複数パス/複数章合算や未一致時は null */
  zennUsers: number | null;
  /** Zenn 媒体単体の likes / views (GA4 PV 一致時のみ) */
  zennLikeRate: number | null;
  qiitaViews: number | null;
  hasViews: boolean;
  /** 同一媒体でPVが揃っている場合の反応比 (Zenn: 累計いいね/30日PV 参考値, Qiita: 累計いいね/累計PV) */
  likeRate: number | null;
  /** Zenn のように集計期間が異なる参考指標の場合は true */
  isReferenceRate: boolean;
  /** likeRate の算出根拠となった分子・分母 (未算出時は 0) */
  rateLikes: number;
  rateViews: number;
  ratePlatform: ArticlePlatformType | null;
  /** stocks / likes */
  stockToLikeRatio: number | null;
  quadrant: ArticleQuadrant;
}

export interface PlatformQuadrantBenchmark {
  medianViews: number;
  avgRate: number | null;
  sampleCount: number;
}

export interface PlatformSummaryRow {
  platform: 'Zenn 記事' | 'Zenn Book' | 'Qiita 記事';
  key: 'zenn-article' | 'zenn-book' | 'qiita';
  count: number;
  totalLikes: number;
  avgLikes: number;
  totalStocks: number;
  /** 計測済み記事が 0 件の場合は null（実測 0 件と区別） */
  totalViews: number | null;
  /** PV が取得できた記事数 */
  measuredViewCount: number;
  avgLikeRate: number | null;
  /** Zenn のように累計いいね÷30日PVの参考値の場合は true */
  isReferenceRate: boolean;
}

export interface TagPerformance {
  tag: string;
  articleCount: number;
  totalLikes: number;
  avgLikes: number;
  totalStocks: number;
  zennViews30d: number;
  qiitaViewsTotal: number;
  avgLikeRate: number | null;
}

export interface MonthlyCadencePoint {
  monthKey: string;
  label: string;
  zennArticles: number;
  zennBooks: number;
  qiitaArticles: number;
  total: number;
  likesEarned: number;
}

export interface TrafficSourceSummary {
  channel: string;
  sessions: number;
  users: number;
  share: number;
  sessionsPerUser: number;
}

export interface EnrichedNpmPackage {
  name: string;
  version: string;
  description: string;
  url: string;
  lastPublished: string | null;
  daysSincePublish: number | null;
  weeklyDownloads: number;
  previousWeeklyDownloads: number | null;
  monthlyDownloads: number;
  monthlyShare: number;
  wowDelta: number | null;
  wowPercent: number | null;
  unpackedSize: number | null;
  tarballSize: number | null;
  /** tarballSize / unpackedSize */
  compressionRatio: number | null;
  dailyDownloads: { day: string; downloads: number }[];
}

export interface NpmDailySeriesPoint {
  day: string;
  label: string;
  total: number;
  movingAvg7d: number;
  byPackage: Record<string, number>;
}

export interface NpmAnalyticsSummary {
  packages: EnrichedNpmPackage[];
  dailySeries: NpmDailySeriesPoint[];
  totalWeeklyDownloads: number;
  totalPreviousWeeklyDownloads: number | null;
  totalMonthlyDownloads: number;
  overallWowPercent: number | null;
  avgUnpackedBytes: number | null;
  avgTarballBytes: number | null;
}

export interface EnrichedSkillStat extends SkillStat {
  installShare: number;
  installCommand: string;
}

export interface SkillsAnalyticsSummary {
  sources: string[];
  items: EnrichedSkillStat[];
  totalInstalls: number;
  totalSkills: number;
  sourceCount: number;
}

export type RepoFreshness = 'active' | 'moderate' | 'stale';

export interface EnrichedGithubRepo extends GithubRepoStats {
  daysSinceUpdate: number | null;
  freshness: RepoFreshness;
  hasOpenIssues: boolean;
}

export interface LanguageStat {
  name: string;
  value: number;
  secondaryValue?: number;
  share: number;
}

export interface GithubAnalyticsSummary {
  owner: string;
  totalStars: number;
  totalForks: number;
  totalOpenIssues: number;
  reposWithIssuesCount: number;
  /** 非Fork・非Archive の自作公開リポジトリ数 */
  ownedRepoCount: number;
  /** 非Fork・非Archive かつ直近30日以内に更新された (freshness === 'active') リポジトリ数 */
  recentlyActiveRepoCount: number;
  totalRepoCount: number;
  repositories: EnrichedGithubRepo[];
  languagesByRepo: LanguageStat[];
  languagesByBytes: LanguageStat[];
}

export interface LaprasAnalyticsSummary {
  eScore: number;
  bScore: number;
  iScore: number;
  activities: LaprasActivity[];
  activityTypeCounts: Record<string, number>;
}

export type InsightCategory = 'article' | 'oss' | 'trend';
export type InsightSeverity = 'warning' | 'opportunity' | 'momentum';

export interface ActionableInsight {
  id: string;
  category: InsightCategory;
  severity: InsightSeverity;
  title: string;
  detail: string;
  metricLabel: string;
  targetTab: CockpitTab;
  externalUrl?: string;
}

export interface Ga4AnalyticsSummary {
  totalUsers: number;
  totalSessions: number;
  totalPageViews: number;
  pagesPerSession: number;
  pagesPerUser: number;
  startDate: string;
  endDate: string;
  trafficSources: TrafficSourceSummary[];
}

export interface CockpitAnalytics {
  updatedAt: string;
  ga4: Ga4AnalyticsSummary;
  articles: {
    items: EnrichedArticle[];
    totalCount: number;
    totalLikes: number;
    totalStocks: number;
    totalZennViews30d: number;
    totalQiitaViews: number;
    avgLikesPerArticle: number;
    crossPostedCount: number;
    medianViews: number;
    avgLikeRate: number | null;
    zennBenchmark: PlatformQuadrantBenchmark;
    qiitaBenchmark: PlatformQuadrantBenchmark;
    quadrantCounts: Record<ArticleQuadrant, number>;
    platformComparison: PlatformSummaryRow[];
    tags: TagPerformance[];
    monthlyCadence: MonthlyCadencePoint[];
    topZennPerformance: EnrichedArticle[];
    daysSinceLastArticle: number | null;
  };
  npm: NpmAnalyticsSummary;
  skills: SkillsAnalyticsSummary;
  github: GithubAnalyticsSummary;
  lapras: LaprasAnalyticsSummary;
  insights: ActionableInsight[];
}
