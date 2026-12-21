import type {
  NpmDailyDownload,
  NpmDownloadStats,
  NpmPackageInfo,
  NpmPackageSize,
  NpmPackageSummary,
} from '@/types/npm';

/**
 * Proxyを利用したインメモリのPromiseキャッシュラッパー
 * 同一プロセス（バッチ実行中など）での重複リクエストを統合し、1回だけ実行させます。
 */
function withMemoryCache<T extends (...args: any[]) => Promise<any>>(fn: T): T {
  const cache = new Map<string, Promise<any>>();

  return new Proxy(fn, {
    apply(target, thisArg, args) {
      const key = JSON.stringify(args);

      if (cache.has(key)) {
        return cache.get(key);
      }

      const promise = Reflect.apply(target, thisArg, args).catch((err) => {
        cache.delete(key);
        throw err;
      });

      cache.set(key, promise);
      return promise;
    },
  });
}

interface NpmRegistryPackument {
  name?: string;
  description?: string;
  'dist-tags'?: {
    latest?: string;
  };
  time?: Record<string, string>;
  versions?: Record<
    string,
    {
      version?: string;
      description?: string;
      dist?: {
        unpackedSize?: number;
        tarball?: string;
      };
    }
  >;
}

/**
 * tarball URL へ HEAD リクエストを送り Content-Length (bytes) を取得
 */
async function fetchTarballSize(tarballUrl?: string): Promise<number | null> {
  if (!tarballUrl) return null;
  try {
    const res = await fetch(tarballUrl, { method: 'HEAD' });
    if (!res.ok) return null;
    const len = Number(res.headers.get('content-length'));
    return Number.isFinite(len) && len > 0 ? len : null;
  } catch {
    return null;
  }
}

/**
 * npm Registry の packument からメタデータ（最終公開日時含む）と単体サイズを取得
 */
export const fetchNpmPackageMeta = withMemoryCache(
  async (
    packageName: string,
  ): Promise<{ info: NpmPackageInfo; packageSize: NpmPackageSize | null }> => {
    const res = await fetch(`https://registry.npmjs.org/${packageName}`);

    if (!res.ok) {
      console.error(await res.text());
      throw new Error(
        `[npm] Failed to fetch package info for ${packageName}: ${res.status}`,
      );
    }

    const data: NpmRegistryPackument = await res.json();
    const latestVersion = data['dist-tags']?.latest ?? '';
    const latestMeta = latestVersion
      ? data.versions?.[latestVersion]
      : undefined;

    const info: NpmPackageInfo = {
      name: data.name ?? packageName,
      version: latestVersion || latestMeta?.version || '',
      description: latestMeta?.description ?? data.description ?? '',
      lastPublished:
        (latestVersion ? data.time?.[latestVersion] : undefined) ??
        data.time?.modified ??
        null,
      url: `https://www.npmjs.com/package/${packageName}`,
    };

    const unpackedSize = latestMeta?.dist?.unpackedSize;
    let packageSize: NpmPackageSize | null = null;
    if (typeof unpackedSize === 'number' && unpackedSize >= 0) {
      const tarballSize = await fetchTarballSize(latestMeta?.dist?.tarball);
      packageSize = {
        unpackedSize,
        tarballSize,
      };
    }

    return { info, packageSize };
  },
);

/**
 * npm Registry の downloads API からダウンロード統計を取得
 */
export const fetchNpmDownloads = withMemoryCache(
  async (packageName: string): Promise<NpmDownloadStats> => {
    // 日別ダウンロード数 (直近30日)
    const rangeRes = await fetch(
      `https://api.npmjs.org/downloads/range/last-month/${packageName}`,
    );

    if (!rangeRes.ok) {
      throw new Error(
        `[npm] Failed to fetch downloads for ${packageName}: ${rangeRes.status}`,
      );
    }

    const rangeData: { downloads: Array<{ day: string; downloads: number }> } =
      await rangeRes.json();

    const dailyDownloads: NpmDailyDownload[] = rangeData.downloads.map((d) => ({
      day: d.day,
      downloads: d.downloads,
    }));

    const monthlyDownloads = dailyDownloads.reduce(
      (sum, d) => sum + d.downloads,
      0,
    );

    // 直近7日間
    const weeklyDownloads = dailyDownloads
      .slice(-7)
      .reduce((sum, d) => sum + d.downloads, 0);

    return {
      package: packageName,
      weeklyDownloads,
      monthlyDownloads,
      dailyDownloads,
    };
  },
);

/**
 * パッケージのサマリー情報を一括取得
 */
export async function fetchNpmPackageSummary(
  packageName: string,
): Promise<NpmPackageSummary> {
  const [{ info, packageSize }, downloads] = await Promise.all([
    fetchNpmPackageMeta(packageName),
    fetchNpmDownloads(packageName),
  ]);

  return { info, downloads, packageSize };
}
