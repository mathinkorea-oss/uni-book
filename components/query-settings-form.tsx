"use client";

import { CardFilterChips } from "@/components/card-filter-chips";
import { PeriodRangeControl } from "@/components/period-range-control";
import type { CardFilter, UserCardRow } from "@/lib/cards";
import { isSingleCalendarMonth, type PeriodPreset, type DateRange } from "@/lib/expense-period";
import type { SortMode } from "@/lib/expense-sort";
import {
  formatCategoryFilterSuffix,
  type UserCategoryRow,
} from "@/lib/user-categories";
import type { ViewMonth } from "@/lib/month";

export type QueryField = "period" | "card" | "category";

const fieldNames = {
  period: "기간",
  card: "카드",
  category: "분류",
} as const;

export function QueryFilterButtons({
  values,
  active,
  onSelect,
}: {
  values: Record<QueryField, string>;
  active?: QueryField;
  onSelect: (field: QueryField) => void;
}) {
  return (
    <div className="mb-3 grid grid-cols-3 gap-2" role="group" aria-label="조회 조건">
      {(["period", "card", "category"] as const).map((field) => (
        <button
          key={field}
          type="button"
          onClick={() => onSelect(field)}
          aria-pressed={active ? active === field : undefined}
          className={`min-h-11 min-w-0 rounded-[10px] border px-2 py-2 text-left ${
            active === field
              ? "border-brand-green bg-brand-user-bubble"
              : "border-brand-border bg-brand-surface"
          }`}
        >
          <span className="block text-xs text-brand-muted">{fieldNames[field]}</span>
          <span className="block truncate text-sm font-semibold text-brand-ink">{values[field]}</span>
        </button>
      ))}
    </div>
  );
}

export type QuerySettingsFormProps = {
  field: QueryField;
  showSort: boolean;
  periodPreset: PeriodPreset;
  viewMonth: ViewMonth;
  dateRange: DateRange | null;
  customStart: string;
  customEnd: string;
  periodError: string | null;
  onPresetChange: (preset: PeriodPreset) => void;
  onViewMonthChange: (vm: ViewMonth) => void;
  onCustomStartChange: (value: string) => void;
  onCustomEndChange: (value: string) => void;
  cards: UserCardRow[];
  cardFilter: CardFilter;
  onCardFilterChange: (next: CardFilter) => void;
  sortMode: SortMode;
  manualSortAllowed: boolean;
  onSortModeChange: (mode: SortMode) => void;
  categoryFilter: string;
  onCategoryFilterChange: (code: string) => void;
  filterCategoryOptions: UserCategoryRow[];
  listFilterActive: boolean;
  showCategoryManage?: boolean;
  onOpenCategoryManage?: () => void;
};

export function QuerySettingsForm({
  field,
  showSort,
  periodPreset,
  viewMonth,
  dateRange,
  customStart,
  customEnd,
  periodError,
  onPresetChange,
  onViewMonthChange,
  onCustomStartChange,
  onCustomEndChange,
  cards,
  cardFilter,
  onCardFilterChange,
  sortMode,
  manualSortAllowed,
  onSortModeChange,
  categoryFilter,
  onCategoryFilterChange,
  filterCategoryOptions,
  listFilterActive,
  showCategoryManage = false,
  onOpenCategoryManage,
}: QuerySettingsFormProps) {
  return (
    <div className="min-w-0 space-y-0" aria-label="조회 설정">
      {field === "period" ? (
        <PeriodRangeControl
          preset={periodPreset}
          viewMonth={viewMonth}
          range={dateRange}
          customStart={customStart}
          customEnd={customEnd}
          customError={periodPreset === "custom" ? periodError : null}
          onPresetChange={onPresetChange}
          onViewMonthChange={onViewMonthChange}
          onCustomStartChange={onCustomStartChange}
          onCustomEndChange={onCustomEndChange}
        />
      ) : null}

      {field === "card" ? (
        <CardFilterChips
          cards={cards}
          value={cardFilter}
          onChange={onCardFilterChange}
        />
      ) : null}

      {field === "category" ? (
        <div className="mb-2 flex min-w-0 flex-col gap-1">
          <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm text-brand-muted">
            분류
            <select
              value={categoryFilter}
              onChange={(e) => onCategoryFilterChange(e.target.value)}
              className="h-11 min-h-11 rounded-[10px] border border-brand-border bg-brand-surface px-3 text-base text-brand-ink"
            >
              <option value="all">전체 분류</option>
              {filterCategoryOptions.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.display_name}
                  {formatCategoryFilterSuffix(c)}
                </option>
              ))}
            </select>
          </label>
          {showCategoryManage && onOpenCategoryManage ? (
            <button
              type="button"
              onClick={onOpenCategoryManage}
              className="mt-1 flex min-h-11 w-full items-center justify-center rounded-[10px] border border-brand-border bg-brand-surface text-sm font-medium text-brand-ink"
            >
              분류 관리
            </button>
          ) : null}
        </div>
      ) : null}

      {showSort ? (
        <>
          <div className="mb-2 flex gap-2">
            <button
              type="button"
              aria-pressed={sortMode === "date"}
              onClick={() => void onSortModeChange("date")}
              className={`h-11 min-h-11 flex-1 rounded-[10px] px-2 text-sm font-medium ${
                sortMode === "date"
                  ? "bg-brand-green text-white"
                  : "border border-brand-border bg-brand-surface text-brand-ink"
              }`}
            >
              날짜순
            </button>
            <button
              type="button"
              aria-pressed={sortMode === "manual"}
              onClick={() => void onSortModeChange("manual")}
              disabled={!manualSortAllowed}
              className={`h-11 min-h-11 flex-1 rounded-[10px] px-2 text-sm font-medium disabled:opacity-50 ${
                sortMode === "manual"
                  ? "bg-brand-green text-white"
                  : "border border-brand-border bg-brand-surface text-brand-ink"
              }`}
            >
              직접 정렬
            </button>
          </div>

          {listFilterActive && sortMode === "manual" ? (
            <p className="mb-2 text-sm text-brand-muted">
              전체 카드·전체 분류에서만 순서를 변경할 수 있습니다.
            </p>
          ) : null}

          {dateRange && !isSingleCalendarMonth(dateRange) && sortMode === "date" ? (
            <p className="mb-2 text-sm text-brand-muted">
              여러 달을 조회 중일 때는 날짜순만 사용할 수 있습니다.
            </p>
          ) : null}
        </>
      ) : null}
    </div>
  );
}