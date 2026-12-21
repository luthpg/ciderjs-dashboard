/** npm Registry 型定義 */

export interface NpmPackageInfo {
  /** パッケージ名 */
  name: string;
  /** 最新バージョン */
  version: string;
  /** 説明 */
  description: string;
  /** 最終公開日時 (ISO 8601)。取得不能時は null */
  lastPublished: string | null;
  /** npm ページ URL */
  url: string;
}

export interface NpmDownloadStats {
  /** パッケージ名 */
  package: string;
  /** 直近7日間のダウンロード数 */
  weeklyDownloads: number;
  /** 直近30日間のダウンロード数 */
  monthlyDownloads: number;
  /** 日別ダウンロード推移 */
  dailyDownloads: NpmDailyDownload[];
}

export interface NpmDailyDownload {
  /** 日付 (YYYY-MM-DD) */
  day: string;
  /** ダウンロード数 */
  downloads: number;
}

export interface NpmPackageSize {
  /** パッケージ単体の展開サイズ (npm dist.unpackedSize, bytes) */
  unpackedSize: number;
  /** 配布 tarball サイズ (bytes)。HEAD 取得失敗時は null */
  tarballSize: number | null;
  /** @deprecated 旧バンドル計測データとの後方互換用 */
  publishSize?: number;
  /** @deprecated 旧バンドル計測データとの後方互換用 */
  installSize?: number;
}

/** fetchNpmPackageSummary() の戻り値 */
export interface NpmPackageSummary {
  info: NpmPackageInfo;
  downloads: NpmDownloadStats;
  packageSize: NpmPackageSize | null;
}
