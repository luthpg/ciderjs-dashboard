'use client';

import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { TableHead } from '@/components/ui/table';
import { cn } from '@/lib/utils';

export type SortDirection = 'ascending' | 'descending';

interface SortableTableHeadProps<K extends string> {
  columnKey: K;
  label: string;
  activeKey: K;
  direction: SortDirection;
  onSort: (key: K) => void;
  align?: 'left' | 'right';
  className?: string;
}

export function SortableTableHead<K extends string>({
  columnKey,
  label,
  activeKey,
  direction,
  onSort,
  align = 'left',
  className,
}: SortableTableHeadProps<K>) {
  const isSorted = activeKey === columnKey;

  return (
    <TableHead
      scope="col"
      aria-sort={isSorted ? direction : undefined}
      className={cn('p-0', className)}
    >
      <button
        type="button"
        aria-description="Sortable"
        onClick={() => onSort(columnKey)}
        className={cn(
          'cockpit-control flex w-full items-center gap-1 px-2.5 py-2 text-xs font-semibold tracking-wide transition-colors hover:bg-muted/70 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
          align === 'right'
            ? 'justify-end text-right'
            : 'justify-start text-left',
          isSorted ? 'text-foreground' : 'text-muted-foreground',
        )}
      >
        <span>{label}</span>
        {isSorted ? (
          direction === 'ascending' ? (
            <ArrowUp className="size-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <ArrowDown className="size-3.5 shrink-0" aria-hidden="true" />
          )
        ) : (
          <ArrowUpDown
            className="size-3 shrink-0 opacity-45"
            aria-hidden="true"
          />
        )}
      </button>
    </TableHead>
  );
}
