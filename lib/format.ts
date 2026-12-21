const jaNumberFormatter = new Intl.NumberFormat('ja-JP');
const jaRelativeFormatter = new Intl.RelativeTimeFormat('ja', {
  numeric: 'auto',
});

/**
 * 文字列や数値などから安全に Date を生成する（不正値の場合は null）
 */
export function safeParseDate(value: unknown): Date | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  if (typeof value !== 'string' && typeof value !== 'number') {
    return null;
  }
  if (typeof value === 'string' && value.trim() === '') {
    return null;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * 指定日時から現在までの経過日数（負の場合は 0）
 */
export function daysSince(
  value: string | null | undefined,
  now: Date = new Date(),
): number | null {
  const date = safeParseDate(value);
  if (!date) return null;
  const diffMs = now.getTime() - date.getTime();
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
}

/**
 * 3桁区切り数値フォーマット
 */
export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  return jaNumberFormatter.format(Math.round(value));
}

/**
 * チャート軸・高密度カード向けコンパクト数値フォーマット (例: 1.2k, 24k, 1.4M)
 */
export function formatCompactNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  const roundedInt = Math.round(abs);
  if (roundedInt >= 1_000_000) {
    return `${sign}${(abs / 1_000_000).toFixed(1)}M`;
  }
  if (roundedInt >= 1_000) {
    const inK = abs / 1_000;
    if (Number(inK.toFixed(1)) >= 1_000) {
      return `${sign}${(abs / 1_000_000).toFixed(1)}M`;
    }
    return `${sign}${inK.toFixed(1)}k`;
  }
  return jaNumberFormatter.format(Math.round(value));
}

/**
 * 比率 (0..1) をパーセント表記に変換 (例: 0.042 -> "4.2%")
 */
export function formatPercent(
  ratio: number | null | undefined,
  digits = 1,
): string {
  if (ratio === null || ratio === undefined || !Number.isFinite(ratio)) {
    return '—';
  }
  return `${(ratio * 100).toFixed(digits)}%`;
}

/**
 * パーセント値 (例: 18.4, -4.2) を符号付きデルタ表記に変換 (例: "+18.4%", "-4.2%")
 */
export function formatDeltaPercent(
  percent: number | null | undefined,
  digits = 1,
): string {
  if (percent === null || percent === undefined || !Number.isFinite(percent)) {
    return '—';
  }
  const rounded = Number(percent.toFixed(digits));
  if (rounded > 0) return `+${rounded.toFixed(digits)}%`;
  if (rounded < 0) return `${rounded.toFixed(digits)}%`;
  return `${(0).toFixed(digits)}%`;
}

/**
 * バイト数を可読表記に変換 (B / kB / MB)
 */
export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes)) {
    return '—';
  }
  if (bytes < 0) return '—';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} kB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * YYYY/MM/DD の等幅表記
 */
export function formatShortDate(value: string | null | undefined): string {
  const date = safeParseDate(value);
  if (!date) return '—';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}/${m}/${d}`;
}

/**
 * YYYY/MM/DD HH:mm の等幅表記
 */
export function formatDateTime(value: string | null | undefined): string {
  const date = safeParseDate(value);
  if (!date) return '—';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${y}/${m}/${d} ${hh}:${mm}`;
}

/**
 * Intl.RelativeTimeFormat('ja') による相対時間表記
 */
export function formatRelativeTime(
  value: string | null | undefined,
  now: Date = new Date(),
): string {
  const date = safeParseDate(value);
  if (!date) return '—';
  const diffSec = Math.round((date.getTime() - now.getTime()) / 1000);
  const absSec = Math.abs(diffSec);

  if (absSec < 60) {
    return 'たった今';
  }
  if (absSec < 3600) {
    return jaRelativeFormatter.format(Math.round(diffSec / 60), 'minute');
  }
  if (absSec < 86_400) {
    return jaRelativeFormatter.format(Math.round(diffSec / 3600), 'hour');
  }
  const diffDays = Math.round(diffSec / 86_400);
  if (Math.abs(diffDays) < 30) {
    return jaRelativeFormatter.format(diffDays, 'day');
  }
  const diffMonths = Math.round(diffDays / 30);
  if (Math.abs(diffMonths) < 12) {
    return jaRelativeFormatter.format(diffMonths, 'month');
  }
  return jaRelativeFormatter.format(Math.round(diffDays / 365), 'year');
}

/**
 * null / undefined / NaN をソート方向に関わらず常に末尾へ固定する数値比較ヘルパー
 */
export function compareNullableNumber(
  a: number | null | undefined,
  b: number | null | undefined,
  direction: 'ascending' | 'descending',
): number {
  const aNull = a === null || a === undefined || Number.isNaN(a);
  const bNull = b === null || b === undefined || Number.isNaN(b);
  if (aNull && bNull) return 0;
  if (aNull) return 1;
  if (bNull) return -1;
  return direction === 'ascending' ? a - b : b - a;
}
