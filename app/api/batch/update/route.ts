import { NextResponse } from 'next/server';
import { env } from '@/lib/env';
// 各種フェッチャーのインポート
import {
  getSiteSummary,
  getTrafficSources,
  getWebsiteStats,
} from '@/lib/fetchers/ga4';
import { fetchGithubRepos } from '@/lib/fetchers/github';
import { fetchLaprasStats } from '@/lib/fetchers/lapras';
import { fetchNpmPackageSummary } from '@/lib/fetchers/npm';
import { fetchQiitaArticles } from '@/lib/fetchers/qiita';
import { fetchAllSkillsStats, parseSkillsSources } from '@/lib/fetchers/skills';
import { fetchAllZennArticles, fetchAllZennBooks } from '@/lib/fetchers/zenn';
import { db } from '@/lib/firebase-admin';

const GITHUB_OWNER = env.NEXT_PUBLIC_GITHUB_USER_NAME;
const LAPRAS_USERNAME = env.NEXT_PUBLIC_USER_NAME;
const QIITA_USER_ID = env.NEXT_PUBLIC_USER_NAME;
const ZENN_USERNAME = env.NEXT_PUBLIC_USER_NAME;
const NPM_PACKAGES = env.NEXT_PUBLIC_OSS_PACKAGES.split(',');
const SKILLS_REPOS = parseSkillsSources(env.NEXT_PUBLIC_SKILLS_REPOS);

export async function GET(request: Request) {
  // セキュリティチェック：許可されたリクエスト（Cronジョブなど）のみ実行
  const authHeader = request.headers.get('authorization');
  if (authHeader !== `Bearer ${env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const vercelOidcToken =
      request.headers.get('x-vercel-oidc-token') ?? env.VERCEL_OIDC_TOKEN;

    // 全外部APIを並列でフェッチ
    const results = await Promise.allSettled([
      getWebsiteStats(),
      getTrafficSources(),
      getSiteSummary(),
      fetchGithubRepos(GITHUB_OWNER),
      fetchLaprasStats(LAPRAS_USERNAME),
      Promise.all(NPM_PACKAGES.map((pkg) => fetchNpmPackageSummary(pkg))),
      fetchQiitaArticles(QIITA_USER_ID),
      fetchAllZennArticles(ZENN_USERNAME),
      fetchAllZennBooks(ZENN_USERNAME),
      fetchAllSkillsStats(SKILLS_REPOS, vercelOidcToken),
    ]);

    // 結果を安全に展開する
    const [
      ga4PageStatsRes,
      ga4TrafficSources,
      ga4SiteSummaryRes,
      githubRes,
      laprasRes,
      npmRes,
      qiitaRes,
      zennRes,
      zennBooksRes,
      skillsRes,
    ] = results;

    // 失敗したものを特定してログ出力（デバッグ用）
    results.forEach((result, index) => {
      if (result.status === 'rejected') {
        console.error(`API Fetch Error [Index: ${index}]:`, result.reason);
      }
    });

    const nowIso = new Date().toISOString();
    const aggregatedData: Record<string, unknown> = {
      updatedAt: nowIso,
    };
    const sourceUpdatedAt: Record<string, string> = {};
    const failedSources: string[] = [];

    const ga4Data: Record<string, unknown> = {};
    if (ga4PageStatsRes.status === 'fulfilled') {
      ga4Data.pageStats = ga4PageStatsRes.value;
    } else {
      failedSources.push('ga4.pageStats');
    }
    if (ga4TrafficSources.status === 'fulfilled') {
      ga4Data.trafficSources = ga4TrafficSources.value;
    } else {
      failedSources.push('ga4.trafficSources');
    }
    if (ga4SiteSummaryRes.status === 'fulfilled') {
      ga4Data.siteSummary = ga4SiteSummaryRes.value;
    } else {
      failedSources.push('ga4.siteSummary');
    }
    if (Object.keys(ga4Data).length > 0) {
      aggregatedData.ga4 = ga4Data;
      sourceUpdatedAt.ga4 = nowIso;
    }

    if (githubRes.status === 'fulfilled') {
      aggregatedData.github = githubRes.value;
      sourceUpdatedAt.github = nowIso;
    } else {
      failedSources.push('github');
    }

    if (laprasRes.status === 'fulfilled') {
      aggregatedData.lapras = {
        scores: {
          e_score: laprasRes.value.e_score,
          b_score: laprasRes.value.b_score,
          i_score: laprasRes.value.i_score,
        },
        portfolio: laprasRes.value,
      };
      sourceUpdatedAt.lapras = nowIso;
    } else {
      failedSources.push('lapras');
    }

    if (npmRes.status === 'fulfilled') {
      aggregatedData.npm = { packages: npmRes.value };
      sourceUpdatedAt.npm = nowIso;
    } else {
      failedSources.push('npm');
    }

    if (qiitaRes.status === 'fulfilled') {
      aggregatedData.qiita = {
        totalArticles: qiitaRes.value.length,
        totalLikes: qiitaRes.value.reduce((sum, a) => sum + a.likes_count, 0),
        articles: qiitaRes.value,
      };
      sourceUpdatedAt.qiita = nowIso;
    } else {
      failedSources.push('qiita');
    }

    const zennData: Record<string, unknown> = {};
    if (zennRes.status === 'fulfilled') {
      zennData.articles = zennRes.value;
    } else {
      failedSources.push('zenn.articles');
    }
    if (zennBooksRes.status === 'fulfilled') {
      zennData.books = zennBooksRes.value;
    } else {
      failedSources.push('zenn.books');
    }
    if (zennRes.status === 'fulfilled' && zennBooksRes.status === 'fulfilled') {
      zennData.totalArticles = zennRes.value.length + zennBooksRes.value.length;
      zennData.totalLikes =
        zennRes.value.reduce((sum, a) => sum + a.liked_count, 0) +
        zennBooksRes.value.reduce((sum, b) => sum + b.liked_count, 0);
    }
    if (Object.keys(zennData).length > 0) {
      aggregatedData.zenn = zennData;
      sourceUpdatedAt.zenn = nowIso;
    }

    if (skillsRes.status === 'fulfilled') {
      aggregatedData.skills = skillsRes.value;
      sourceUpdatedAt.skills = nowIso;
    } else {
      failedSources.push('skills');
    }

    if (Object.keys(sourceUpdatedAt).length > 0) {
      aggregatedData.sourceUpdatedAt = sourceUpdatedAt;
    }

    // Firestore に保存 (成功したソースのみ安全にマージ)
    await db
      .collection('dashboard')
      .doc('latest')
      .set(aggregatedData, { merge: true });

    return NextResponse.json({
      message:
        failedSources.length === 0
          ? 'Dashboard data updated successfully'
          : 'Dashboard data partially updated',
      updatedAt: nowIso,
      failedSources,
    });
  } catch (error: any) {
    console.error('[Batch Update Error]', error);
    return NextResponse.json(
      { error: 'Internal Server Error', details: error.message },
      { status: 500 },
    );
  }
}
