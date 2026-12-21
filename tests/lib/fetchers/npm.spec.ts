import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchNpmPackageSummary } from '@/lib/fetchers/npm';

describe('fetchNpmPackageSummary', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('packument から最新バージョンの公開日時・unpackedSize と tarball サイズを取得する', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input, init) => {
        const url = String(input);
        if (url === 'https://registry.npmjs.org/@ciderjs/sample-pkg') {
          return {
            ok: true,
            json: async () => ({
              name: '@ciderjs/sample-pkg',
              description: 'Sample package',
              'dist-tags': { latest: '1.2.3' },
              time: {
                modified: '2026-12-15T00:00:00.000Z',
                '1.2.3': '2026-11-01T10:00:00.000Z',
              },
              versions: {
                '1.2.3': {
                  version: '1.2.3',
                  description: 'Sample v1.2.3',
                  dist: {
                    unpackedSize: 12345,
                    tarball:
                      'https://registry.npmjs.org/@ciderjs/sample-pkg/-/sample-pkg-1.2.3.tgz',
                  },
                },
              },
            }),
          } as Response;
        }
        if (
          url ===
            'https://registry.npmjs.org/@ciderjs/sample-pkg/-/sample-pkg-1.2.3.tgz' &&
          init?.method === 'HEAD'
        ) {
          return {
            ok: true,
            headers: new Headers({ 'content-length': '4321' }),
          } as Response;
        }
        if (
          url ===
          'https://api.npmjs.org/downloads/range/last-month/@ciderjs/sample-pkg'
        ) {
          return {
            ok: true,
            json: async () => ({
              downloads: [
                { day: '2026-12-13', downloads: 10 },
                { day: '2026-12-14', downloads: 20 },
              ],
            }),
          } as Response;
        }
        throw new Error(`Unexpected fetch URL: ${url}`);
      });

    const summary = await fetchNpmPackageSummary('@ciderjs/sample-pkg');

    expect(fetchSpy).toHaveBeenCalledTimes(3);
    expect(summary.info).toEqual({
      name: '@ciderjs/sample-pkg',
      version: '1.2.3',
      description: 'Sample v1.2.3',
      lastPublished: '2026-11-01T10:00:00.000Z',
      url: 'https://www.npmjs.com/package/@ciderjs/sample-pkg',
    });
    expect(summary.packageSize).toEqual({
      unpackedSize: 12345,
      tarballSize: 4321,
    });
    expect(summary.downloads.monthlyDownloads).toBe(30);
    expect(summary.downloads.weeklyDownloads).toBe(30);
  });
});
