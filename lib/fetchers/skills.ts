import type { SkillStat, SkillsOverview } from '@/types/skills';

const SKILLS_API_BASE = 'https://skills.sh';
const DEFAULT_SKILLS_REPOS = ['ciderjs/dgs'];
const MAX_PAGES = 10;

interface V1SkillItem {
  id: string;
  slug: string;
  name: string;
  source: string;
  installs: number;
  sourceType?: 'github' | 'well-known';
  installUrl?: string | null;
  url?: string;
}

interface V1SkillsResponse {
  data?: V1SkillItem[];
  pagination?: {
    page?: number;
    perPage?: number;
    total?: number;
    hasMore?: boolean;
  };
}

interface SearchSkillItem {
  id: string;
  source: string;
  skillId?: string;
  name: string;
  installs?: number;
}

interface SearchSkillsResponse {
  skills?: SearchSkillItem[];
}

/**
 * カンマ区切りのリポジトリ文字列 (例: "ciderjs/dgs,ciderjs/other") を正規化して配列化する。
 * 未指定または空の場合はデフォルト対象 (ciderjs/dgs) を返す。
 */
export function parseSkillsSources(raw?: string): string[] {
  if (!raw || raw.trim().length === 0) {
    return [...DEFAULT_SKILLS_REPOS];
  }
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of raw.split(',')) {
    const trimmed = part.trim().replace(/^\/+|\/+$/g, '');
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result.length > 0 ? result : [...DEFAULT_SKILLS_REPOS];
}

function normalizeSkillUrl(id: string, url?: string): string {
  if (url && url.startsWith('http')) return url;
  return `${SKILLS_API_BASE}/${id.replace(/^\/+/, '')}`;
}

async function fetchViaV1Api(
  source: string,
  oidcToken: string,
): Promise<SkillStat[] | null> {
  const items: SkillStat[] = [];

  for (let page = 0; page < MAX_PAGES; page++) {
    const url = `${SKILLS_API_BASE}/api/v1/skills?view=all-time&source=${encodeURIComponent(source)}&per_page=100&page=${page}`;
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${oidcToken}`,
        Accept: 'application/json',
      },
      cache: 'no-store',
    });

    if (res.status === 401 || res.status === 403) {
      return null;
    }

    if (!res.ok) {
      throw new Error(
        `Failed to fetch skills.sh v1 API for ${source}: ${res.status}`,
      );
    }

    const json = (await res.json()) as V1SkillsResponse;
    for (const row of json.data ?? []) {
      items.push({
        id: row.id,
        slug: row.slug,
        name: row.name,
        source: row.source,
        installs: typeof row.installs === 'number' ? row.installs : 0,
        sourceType: row.sourceType ?? 'github',
        installUrl: row.installUrl ?? null,
        url: normalizeSkillUrl(row.id, row.url),
      });
    }

    if (!json.pagination?.hasMore) {
      break;
    }
  }

  return items;
}

async function fetchViaSearchApi(source: string): Promise<SkillStat[]> {
  const url = `${SKILLS_API_BASE}/api/search?q=${encodeURIComponent(source)}&limit=100`;
  const res = await fetch(url, {
    headers: {
      Accept: 'application/json',
    },
    cache: 'no-store',
  });

  if (!res.ok) {
    throw new Error(
      `Failed to fetch skills.sh search API for ${source}: ${res.status}`,
    );
  }

  const json = (await res.json()) as SearchSkillsResponse;
  const targetLower = source.toLowerCase();

  return (json.skills ?? [])
    .filter((row) => row.source?.toLowerCase() === targetLower)
    .map((row) => ({
      id: row.id,
      slug: row.skillId ?? row.name,
      name: row.name,
      source: row.source,
      installs: typeof row.installs === 'number' ? row.installs : 0,
      sourceType: 'github' as const,
      installUrl: null,
      url: normalizeSkillUrl(row.id),
    }));
}

/**
 * 指定した GitHub リポジトリ (owner/repo) に属する Agent Skills の統計を取得する。
 * VERCEL_OIDC_TOKEN がある場合は公式 /api/v1/skills を優先し、
 * トークン未設定・認証失効時は公開 /api/search にフォールバックする。
 */
export async function fetchSkillsBySource(
  source: string,
  oidcToken?: string,
): Promise<SkillStat[]> {
  if (oidcToken) {
    const v1Items = await fetchViaV1Api(source, oidcToken);
    if (v1Items !== null) {
      return v1Items;
    }
  }
  return fetchViaSearchApi(source);
}

/**
 * 複数リポジトリの Agent Skills 統計を並列取得し、重複排除・集計して返す。
 */
export async function fetchAllSkillsStats(
  sources: string[],
  oidcToken?: string,
): Promise<SkillsOverview> {
  const normalizedSources = parseSkillsSources(sources.join(','));
  const perSource = await Promise.all(
    normalizedSources.map((src) => fetchSkillsBySource(src, oidcToken)),
  );

  const byId = new Map<string, SkillStat>();
  for (const list of perSource) {
    for (const item of list) {
      const existing = byId.get(item.id);
      if (!existing || item.installs > existing.installs) {
        byId.set(item.id, item);
      }
    }
  }

  const items = Array.from(byId.values()).sort(
    (a, b) => b.installs - a.installs || a.name.localeCompare(b.name),
  );
  const totalInstalls = items.reduce((sum, item) => sum + item.installs, 0);

  return {
    sources: normalizedSources,
    items,
    totalInstalls,
  };
}
