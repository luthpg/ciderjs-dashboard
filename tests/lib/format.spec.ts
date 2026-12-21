import { describe, expect, it } from 'vitest';
import {
  compareNullableNumber,
  daysSince,
  formatBytes,
  formatCompactNumber,
  formatDateTime,
  formatDeltaPercent,
  formatNumber,
  formatPercent,
  formatRelativeTime,
  formatShortDate,
  safeParseDate,
} from '@/lib/format';

describe('format utilities', () => {
  describe('safeParseDate & daysSince', () => {
    it('有効なISO文字列・Dateをパースし、不正値は null を返す', () => {
      expect(safeParseDate('2026-12-14T00:00:00Z')).toBeInstanceOf(Date);
      expect(safeParseDate(new Date('2026-01-01'))).toBeInstanceOf(Date);
      expect(safeParseDate('')).toBeNull();
      expect(safeParseDate('not-a-date')).toBeNull();
      expect(safeParseDate(null)).toBeNull();
      expect(safeParseDate(undefined)).toBeNull();
    });

    it('経過日数を正確に計算し、未来日付は 0 に丸める', () => {
      const now = new Date('2026-12-14T12:00:00Z');
      expect(daysSince('2026-12-04T12:00:00Z', now)).toBe(10);
      expect(daysSince('2026-12-20T12:00:00Z', now)).toBe(0);
      expect(daysSince('invalid', now)).toBeNull();
    });
  });

  describe('number & percent formatting', () => {
    it('3桁区切りとコンパクト表記（繰り上げ含む）を正しく出力する', () => {
      expect(formatNumber(12345)).toBe('12,345');
      expect(formatNumber(null)).toBe('—');
      expect(formatCompactNumber(850)).toBe('850');
      expect(formatCompactNumber(1250)).toBe('1.3k');
      expect(formatCompactNumber(14500)).toBe('14.5k');
      expect(formatCompactNumber(999_949)).toBe('999.9k');
      expect(formatCompactNumber(999_950)).toBe('1.0M');
      expect(formatCompactNumber(999_999)).toBe('1.0M');
      expect(formatCompactNumber(1_250_000)).toBe('1.3M');
      expect(formatCompactNumber(undefined)).toBe('—');
    });

    it('割合とデルタ表記（digits=0 含む）を正しく出力する', () => {
      expect(formatPercent(0.0425)).toBe('4.3%');
      expect(formatPercent(0, 1)).toBe('0.0%');
      expect(formatPercent(null)).toBe('—');

      expect(formatDeltaPercent(18.42)).toBe('+18.4%');
      expect(formatDeltaPercent(-4.26)).toBe('-4.3%');
      expect(formatDeltaPercent(0)).toBe('0.0%');
      expect(formatDeltaPercent(0, 0)).toBe('0%');
      expect(formatDeltaPercent(-0.01, 0)).toBe('0%');
      expect(formatDeltaPercent(null)).toBe('—');
    });
  });

  describe('bytes & date formatting', () => {
    it('バイト単位を B / kB / MB へ変換する', () => {
      expect(formatBytes(512)).toBe('512 B');
      expect(formatBytes(3420)).toBe('3.3 kB');
      expect(formatBytes(2 * 1024 * 1024)).toBe('2.00 MB');
      expect(formatBytes(-1)).toBe('—');
      expect(formatBytes(null)).toBe('—');
    });

    it('日付フォーマットと相対時間を出力する', () => {
      const now = new Date('2026-12-14T12:00:00Z');
      expect(formatShortDate('2026-04-05T00:00:00Z')).toMatch(
        /^2026\/04\/0[456]$/,
      );
      expect(formatShortDate('invalid')).toBe('—');
      expect(formatDateTime('invalid')).toBe('—');
      expect(formatRelativeTime('2026-12-14T11:59:40Z', now)).toBe('たった今');
      expect(formatRelativeTime('2026-12-12T12:00:00Z', now)).toBe('一昨日');
      expect(formatRelativeTime('2026-12-09T12:00:00Z', now)).toContain('5');
      expect(formatRelativeTime('invalid', now)).toBe('—');
    });
  });

  describe('compareNullableNumber', () => {
    it('昇順・降順ともに null / undefined / NaN を常に末尾に固定する', () => {
      const values: Array<number | null | undefined> = [
        null,
        20,
        undefined,
        5,
        Number.NaN,
        10,
      ];
      const asc = [...values].sort((a, b) =>
        compareNullableNumber(a, b, 'ascending'),
      );
      expect(asc.slice(0, 3)).toEqual([5, 10, 20]);
      expect(asc.slice(3).every((v) => v == null || Number.isNaN(v))).toBe(
        true,
      );

      const desc = [...values].sort((a, b) =>
        compareNullableNumber(a, b, 'descending'),
      );
      expect(desc.slice(0, 3)).toEqual([20, 10, 5]);
      expect(desc.slice(3).every((v) => v == null || Number.isNaN(v))).toBe(
        true,
      );
    });
  });
});
