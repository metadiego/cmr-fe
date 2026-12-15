"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowDown01Icon, ArrowUp01Icon, UnfoldMoreIcon } from "@hugeicons/core-free-icons";

import type { ResourceState } from "@/hooks/use-resource";
import type { ApiMeta } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { DataTable as DataTableFrame } from "@/components/ui/data-table";
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TableRowsSkeleton, type CellShape } from "@/components/kit/skeletons";

// One column of a DataTable. `cell` renders the value for a row; `align` and
// `className` style both the header and cells.
export interface Column<T> {
  key: string;
  header: React.ReactNode;
  cell: (row: T, index: number) => React.ReactNode; // index = posición 0-based dentro de la página
  align?: "left" | "right" | "center";
  className?: string;
  /** What the column holds, so its loading bar looks like the loaded cell (default "text"). */
  loadingShape?: CellShape;
  /** The header is a button that sorts by this column (the page sorts the rows; see `sort`). */
  sortable?: boolean;
}

/** The column the rows are sorted by; the page owns the order, DataTable only shows it. */
export interface TableSort {
  key: string;
  dir: "asc" | "desc";
}

type Pagination = NonNullable<ApiMeta["pagination"]>;

// Generic list table over a useResource state — renders the loading / empty /
// fail visual states (extracted from the original users-list.tsx) plus an
// optional pagination footer. Columns marked `sortable` get a clickable header when `onSort` is passed. The page owns data fetching (useResource +
// apiFetch/apiFetchPaged); DataTable only renders.
//
//   const { state, reload } = useResource(() => getPacientes());
//   <DataTable columns={cols} state={state} getRowKey={(p) => p.id} onReload={reload} />
export function DataTable<T>({
  columns,
  state,
  getRowKey,
  onReload,
  onRowClick,
  pagination,
  labels,
  fill = false,
  sort,
  onSort,
}: {
  columns: Column<T>[];
  state: ResourceState<T[]>;
  getRowKey: (row: T) => React.Key;
  onReload?: () => void;
  onRowClick?: (row: T) => void;
  pagination?: { meta: Pagination; onPageChange: (page: number) => void };
  /** `loading` is kept for callers; the skeleton announces the shared common.loading. */
  labels?: { loading?: string; empty?: string; retry?: string };
  /** The card stops at the bottom of the window and the rows scroll under a pinned header. */
  fill?: boolean;
  /** The sorted column (null = the data's own order); shown on its header. */
  sort?: TableSort | null;
  /** A sortable header was clicked: the page decides the next order. */
  onSort?: (key: string) => void;
}) {
  const t = useTranslations("common");
  const emptyLabel = labels?.empty ?? t("empty");
  const retryLabel = labels?.retry ?? t("retry");

  const alignClass = (align?: Column<T>["align"]) =>
    align === "right"
      ? "text-right"
      : align === "center"
        ? "text-center"
        : undefined;

  const ariaSort = (key: string) =>
    sort?.key === key ? (sort.dir === "asc" ? "ascending" : "descending") : undefined;

  // A sortable header is a button; the arrow shows the order (a muted up/down when not sorted by it).
  const headerContent = (col: Column<T>) => {
    if (!col.sortable || !onSort) return col.header;
    const dir = sort?.key === col.key ? sort.dir : null;
    return (
      <button
        type="button"
        onClick={() => onSort(col.key)}
        className="-mx-1 inline-flex items-center gap-1 rounded px-1 hover:text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        title={t("sort")}
      >
        {col.header}
        <HugeiconsIcon
          icon={dir === "asc" ? ArrowUp01Icon : dir === "desc" ? ArrowDown01Icon : UnfoldMoreIcon}
          strokeWidth={2}
          className={cn("no-print size-3.5", dir ? "text-foreground" : "text-muted-foreground/60")}
        />
      </button>
    );
  };

  // The real headers render at once; skeleton rows stand in for the body (shapes from `loadingShape`).
  if (state.kind === "loading") {
    return (
      <DataTableFrame fill={fill}>
        <TableHeader>
          <TableRow>
            {columns.map((col) => (
              <TableHead
                key={col.key}
                className={cn(alignClass(col.align), col.className)}
                aria-sort={ariaSort(col.key)}
              >
                {headerContent(col)}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRowsSkeleton columns={columns.map((col) => col.loadingShape ?? "text")} rows={6} />
        </TableBody>
      </DataTableFrame>
    );
  }

  if (state.kind === "fail") {
    return (
      <div className="space-y-2 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive shadow-sm shadow-[rgba(16,32,64,0.06)] ring-1 ring-foreground/10">
        <p>{state.message}</p>
        {onReload && (
          <Button size="sm" variant="outline" onClick={onReload}>
            {retryLabel}
          </Button>
        )}
      </div>
    );
  }

  if (state.data.length === 0) {
    return <p className="text-sm text-muted-foreground">{emptyLabel}</p>;
  }

  return (
    <div className="space-y-3">
      <DataTableFrame fill={fill}>
        <TableHeader>
          <TableRow>
            {columns.map((col) => (
              <TableHead
                key={col.key}
                className={cn(alignClass(col.align), col.className)}
                aria-sort={ariaSort(col.key)}
              >
                {headerContent(col)}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {state.data.map((row, rowIndex) => (
            <TableRow
              key={getRowKey(row)}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={onRowClick ? "cursor-pointer" : undefined}
            >
              {columns.map((col) => (
                <TableCell key={col.key} className={cn(alignClass(col.align), col.className)}>
                  {col.cell(row, rowIndex)}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </DataTableFrame>

      {pagination && (
        <PaginationFooter
          meta={pagination.meta}
          onPageChange={pagination.onPageChange}
          rangeLabel={(from, to, total) =>
            t("pagination.range", { from, to, total })
          }
          prevLabel={t("pagination.prev")}
          nextLabel={t("pagination.next")}
        />
      )}
    </div>
  );
}

function PaginationFooter({
  meta,
  onPageChange,
  rangeLabel,
  prevLabel,
  nextLabel,
}: {
  meta: Pagination;
  onPageChange: (page: number) => void;
  rangeLabel: (from: number, to: number, total: number) => string;
  prevLabel: string;
  nextLabel: string;
}) {
  const { total, page, limit } = meta;
  const pages = Math.max(1, Math.ceil(total / Math.max(1, limit)));
  const from = total === 0 ? 0 : (page - 1) * limit + 1;
  const to = Math.min(total, page * limit);

  return (
    <div className="flex items-center justify-between text-sm text-muted-foreground">
      <span>{rangeLabel(from, to, total)}</span>
      <div className="flex gap-2">
        <Button
          size="sm"
          variant="outline"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          {prevLabel}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={page >= pages}
          onClick={() => onPageChange(page + 1)}
        >
          {nextLabel}
        </Button>
      </div>
    </div>
  );
}
