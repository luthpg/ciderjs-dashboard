'use client';

import { useId } from 'react';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';

export const CHART_PALETTE = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
] as const;

export const LANGUAGE_COLOR_MAP: Record<string, string> = {
  TypeScript: '#3178c6',
  JavaScript: '#eab308',
  Rust: '#ea7c49',
  Go: '#00add8',
  Python: '#3b82f6',
  CSS: '#0ea5e9',
  HTML: '#f97316',
  Lua: '#60a5fa',
  Shell: '#22c55e',
  Vue: '#10b981',
  Svelte: '#ff3e00',
  Astro: '#f59e0b',
};

export function getLanguageColor(language: string | null | undefined): string {
  if (!language) return 'var(--muted-foreground)';
  return LANGUAGE_COLOR_MAP[language] ?? 'var(--chart-1)';
}

export interface TooltipEntry {
  name?: string | number;
  value?: number | string;
  color?: string;
  dataKey?: string | number;
}

interface CockpitTooltipProps {
  active?: boolean;
  label?: string | number;
  payload?: ReadonlyArray<TooltipEntry>;
  valueFormatter?: (value: number, name: string) => string;
  labelFormatter?: (label: string) => string;
}

export function CockpitTooltip({
  active,
  label,
  payload,
  valueFormatter,
  labelFormatter,
}: CockpitTooltipProps) {
  if (!active || !payload?.length) return null;

  const formattedLabel =
    label !== undefined
      ? labelFormatter
        ? labelFormatter(String(label))
        : String(label)
      : '';

  return (
    <div className="max-w-[260px] rounded-lg border bg-popover/95 px-3 py-2 text-xs text-popover-foreground shadow-md backdrop-blur-sm">
      {formattedLabel ? (
        <p className="mb-1.5 border-b pb-1 font-medium leading-snug text-foreground">
          {formattedLabel}
        </p>
      ) : null}
      <div className="space-y-1">
        {payload.map((entry) => {
          const name = String(entry.name ?? entry.dataKey ?? '');
          const numericVal =
            typeof entry.value === 'number'
              ? entry.value
              : Number(entry.value ?? 0);
          const display = valueFormatter
            ? valueFormatter(numericVal, name)
            : formatNumber(numericVal);
          return (
            <div
              key={`${name}-${String(entry.dataKey ?? '')}`}
              className="flex items-center justify-between gap-4"
            >
              <div className="flex min-w-0 items-center gap-1.5">
                <span
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: entry.color ?? 'var(--chart-1)' }}
                  aria-hidden="true"
                />
                <span className="truncate text-muted-foreground">{name}</span>
              </div>
              <span className="font-mono font-semibold tabular-nums text-foreground">
                {display}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface MiniSparklineProps {
  values: number[];
  trend?: 'up' | 'down' | 'flat';
  width?: number;
  height?: number;
  className?: string;
  ariaLabel?: string;
}

export function MiniSparkline({
  values,
  trend = 'flat',
  width = 88,
  height = 24,
  className,
  ariaLabel,
}: MiniSparklineProps) {
  const gradientId = useId();

  if (values.length < 2) {
    return (
      <span className="text-xs text-muted-foreground" aria-hidden="true">
        —
      </span>
    );
  }

  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const padX = 2;
  const padY = 3;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const coords = values.map((val, i) => {
    const x = padX + (i / (values.length - 1)) * innerW;
    const y = padY + innerH - ((val - min) / span) * innerH;
    return { x, y };
  });

  const linePath = coords
    .map(
      (pt, i) => `${i === 0 ? 'M' : 'L'}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`,
    )
    .join(' ');
  const areaPath = `${linePath} L${coords[coords.length - 1].x.toFixed(1)},${height} L${coords[0].x.toFixed(1)},${height} Z`;

  const strokeColor =
    trend === 'up'
      ? 'var(--status-positive)'
      : trend === 'down'
        ? 'var(--status-negative)'
        : 'var(--chart-1)';

  const last = coords[coords.length - 1];

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={cn('overflow-visible', className)}
      role={ariaLabel ? 'img' : undefined}
      aria-label={ariaLabel}
      aria-hidden={ariaLabel ? undefined : true}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={strokeColor} stopOpacity="0.28" />
          <stop offset="100%" stopColor={strokeColor} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradientId})`} />
      <path
        d={linePath}
        fill="none"
        stroke={strokeColor}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={last.x} cy={last.y} r="2.1" fill={strokeColor} />
    </svg>
  );
}
