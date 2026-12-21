import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchGithubRepos } from '@/lib/fetchers/github';

describe('fetchGithubRepos', () => {
  const originalToken = process.env.GITHUB_TOKEN;

  beforeEach(() => {
    process.env.GITHUB_TOKEN = 'test-token';
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalToken === undefined) {
      delete process.env.GITHUB_TOKEN;
    } else {
      process.env.GITHUB_TOKEN = originalToken;
    }
  });

  it('GraphQL クエリに privacy: PUBLIC を指定し、ページネーションを辿って公開リポジトリを集計する', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: {
            user: {
              repositories: {
                nodes: [
                  {
                    name: 'repo-a',
                    nameWithOwner: 'luthpg/repo-a',
                    description: 'Public A',
                    url: 'https://github.com/luthpg/repo-a',
                    stargazerCount: 12,
                    forkCount: 3,
                    issues: { totalCount: 2 },
                    primaryLanguage: { name: 'TypeScript' },
                    updatedAt: '2026-12-10T00:00:00Z',
                    pushedAt: '2026-12-09T00:00:00Z',
                    isFork: false,
                    isArchived: false,
                  },
                ],
                pageInfo: { hasNextPage: true, endCursor: 'cursor-1' },
              },
            },
          },
        }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: {
            user: {
              repositories: {
                nodes: [
                  {
                    name: 'repo-b',
                    nameWithOwner: 'luthpg/repo-b',
                    description: null,
                    url: 'https://github.com/luthpg/repo-b',
                    stargazerCount: 5,
                    forkCount: 1,
                    issues: { totalCount: 0 },
                    primaryLanguage: null,
                    updatedAt: '2026-12-01T00:00:00Z',
                    pushedAt: null,
                    isFork: true,
                    isArchived: false,
                  },
                ],
                pageInfo: { hasNextPage: false, endCursor: null },
              },
            },
          },
        }),
      } as Response);

    const overview = await fetchGithubRepos('luthpg');

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    const firstCallInit = fetchSpy.mock.calls[0]?.[1];
    const parsedBody = JSON.parse(String(firstCallInit?.body)) as {
      query: string;
      variables: { owner: string; after: string | null };
    };
    expect(parsedBody.query).toContain('privacy: PUBLIC');
    expect(parsedBody.query).toContain('pushedAt');
    expect(parsedBody.variables).toEqual({ owner: 'luthpg', after: null });

    expect(overview.owner).toBe('luthpg');
    expect(overview.totalStars).toBe(17);
    expect(overview.totalForks).toBe(4);
    expect(overview.repositories).toHaveLength(2);
    expect(overview.repositories[0].openIssueCount).toBe(2);
    expect(overview.repositories[0].pushedAt).toBe('2026-12-09T00:00:00Z');
    expect(overview.repositories[1].primaryLanguage).toBeNull();
    expect(overview.repositories[1].pushedAt).toBeNull();
  });

  it('GITHUB_TOKEN 未設定時または HTTP エラー時に例外を投げる', async () => {
    delete process.env.GITHUB_TOKEN;
    await expect(fetchGithubRepos('luthpg')).rejects.toThrow(
      'GITHUB_TOKEN is not set',
    );

    process.env.GITHUB_TOKEN = 'test-token';
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: false,
      status: 401,
      statusText: 'Unauthorized',
    } as Response);

    await expect(fetchGithubRepos('luthpg')).rejects.toThrow(
      '[GitHub] GraphQL request failed: 401 Unauthorized',
    );
  });
});
