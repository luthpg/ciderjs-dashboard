import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  fetchAllSkillsStats,
  fetchSkillsBySource,
  parseSkillsSources,
} from '@/lib/fetchers/skills';

describe('skills fetcher', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('parseSkillsSources', () => {
    it('未指定または空文字列の場合はデフォルトの ciderjs/dgs を返す', () => {
      expect(parseSkillsSources(undefined)).toEqual(['ciderjs/dgs']);
      expect(parseSkillsSources('')).toEqual(['ciderjs/dgs']);
      expect(parseSkillsSources('   ')).toEqual(['ciderjs/dgs']);
    });

    it('カンマ区切り文字列をトリム・重複排除して配列化する', () => {
      expect(
        parseSkillsSources(' ciderjs/dgs , /ciderjs/other/ , CIDERJS/DGS '),
      ).toEqual(['ciderjs/dgs', 'ciderjs/other']);
    });
  });

  describe('fetchSkillsBySource', () => {
    it('OIDC トークン指定時は公式 /api/v1/skills を使いページネーションを辿る', async () => {
      const fetchMock = vi
        .spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              data: [
                {
                  id: 'ciderjs/dgs/dgs',
                  slug: 'dgs',
                  name: 'dgs',
                  source: 'ciderjs/dgs',
                  installs: 12,
                  sourceType: 'github',
                  installUrl: 'https://github.com/ciderjs/dgs',
                  url: 'https://skills.sh/ciderjs/dgs/dgs',
                },
              ],
              pagination: { page: 0, perPage: 100, total: 2, hasMore: true },
            }),
            { status: 200 },
          ),
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              data: [
                {
                  id: 'ciderjs/dgs/dgs-cli',
                  slug: 'dgs-cli',
                  name: 'dgs-cli',
                  source: 'ciderjs/dgs',
                  installs: 3,
                },
              ],
              pagination: { page: 1, perPage: 100, total: 2, hasMore: false },
            }),
            { status: 200 },
          ),
        );

      const items = await fetchSkillsBySource('ciderjs/dgs', 'oidc-token-123');
      expect(items).toHaveLength(2);
      expect(items[0]).toMatchObject({
        id: 'ciderjs/dgs/dgs',
        installs: 12,
        url: 'https://skills.sh/ciderjs/dgs/dgs',
      });
      expect(items[1]).toMatchObject({
        id: 'ciderjs/dgs/dgs-cli',
        installs: 3,
        url: 'https://skills.sh/ciderjs/dgs/dgs-cli',
      });
      expect(fetchMock).toHaveBeenNthCalledWith(
        1,
        'https://skills.sh/api/v1/skills?view=all-time&source=ciderjs%2Fdgs&per_page=100&page=0',
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: 'Bearer oidc-token-123',
          }),
        }),
      );
    });

    it('トークン未指定時は公開 /api/search を呼び出し、source 完全一致のみ抽出する', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            skills: [
              {
                id: 'ciderjs/dgs/dgs',
                source: 'ciderjs/dgs',
                skillId: 'dgs',
                name: 'dgs',
                installs: 5,
              },
              {
                id: 'other/dgs/dgs',
                source: 'other/dgs',
                skillId: 'dgs',
                name: 'dgs',
                installs: 999,
              },
            ],
          }),
          { status: 200 },
        ),
      );

      const items = await fetchSkillsBySource('ciderjs/dgs');
      expect(items).toEqual([
        {
          id: 'ciderjs/dgs/dgs',
          slug: 'dgs',
          name: 'dgs',
          source: 'ciderjs/dgs',
          installs: 5,
          sourceType: 'github',
          installUrl: null,
          url: 'https://skills.sh/ciderjs/dgs/dgs',
        },
      ]);
    });

    it('/api/v1/skills が 401 を返した場合は /api/search にフォールバックする', async () => {
      const fetchMock = vi
        .spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(new Response('Unauthorized', { status: 401 }))
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              skills: [
                {
                  id: 'ciderjs/dgs/dgs',
                  source: 'ciderjs/dgs',
                  skillId: 'dgs',
                  name: 'dgs',
                  installs: 2,
                },
              ],
            }),
            { status: 200 },
          ),
        );

      const items = await fetchSkillsBySource('ciderjs/dgs', 'expired-token');
      expect(items).toHaveLength(1);
      expect(items[0].installs).toBe(2);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
  });

  describe('fetchAllSkillsStats', () => {
    it('複数リポジトリを集計しインストール数降順でソートして返す', async () => {
      vi.spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              skills: [
                {
                  id: 'ciderjs/dgs/dgs',
                  source: 'ciderjs/dgs',
                  skillId: 'dgs',
                  name: 'dgs',
                  installs: 4,
                },
              ],
            }),
            { status: 200 },
          ),
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              skills: [
                {
                  id: 'ciderjs/extra/alpha',
                  source: 'ciderjs/extra',
                  skillId: 'alpha',
                  name: 'alpha',
                  installs: 10,
                },
              ],
            }),
            { status: 200 },
          ),
        );

      const overview = await fetchAllSkillsStats([
        'ciderjs/dgs',
        'ciderjs/extra',
      ]);
      expect(overview.sources).toEqual(['ciderjs/dgs', 'ciderjs/extra']);
      expect(overview.totalInstalls).toBe(14);
      expect(overview.items.map((i) => i.id)).toEqual([
        'ciderjs/extra/alpha',
        'ciderjs/dgs/dgs',
      ]);
    });
  });
});
