"use client";

import {
  formatAmountNumber,
  formatWon,
} from "@/lib/expense-date";
import type { DateRange, PeriodPreset } from "@/lib/expense-period";

type Props = {
  periodPreset: PeriodPreset;
  range: DateRange;
  monthTotal: number;
  entryCount: number;
  categoryFilter: string;
  filteredTotal: number;
  filteredCount: number;
};

export function ExpenseSummaryCard({
  periodPreset,
  range,
  monthTotal,
  entryCount,
  categoryFilter,
  filteredTotal,
  filteredCount,
}: Props) {
  const filterActive = categoryFilter !== "all";

  const totalTitle =
    periodPreset === "this_month"
      ? "이번 달 총 사용금액"
      : "선택 기간 총 사용금액";

  return (
    <div className="mb-3 overflow-hidden rounded-[12px] border border-brand-border bg-brand-surface">
      <section className="bg-brand-yellow px-4 py-4 sm:px-5">
        <p className="text-base font-semibold text-brand-ink">{totalTitle}</p>
        <p className="mt-1 text-base text-brand-ink/90">
          {range.start} ~ {range.end} · 총{" "}
          <strong>{entryCount}건</strong>
        </p>
        <p className="mt-2 font-mono text-[clamp(2rem,9vw,2.75rem)] font-bold leading-none tracking-tight tabular-nums text-brand-ink">
          {formatAmountNumber(monthTotal)}
          <span className="ml-0.5 align-baseline text-[0.5em] font-semibold">
            원
          </span>
        </p>
        <p className="mt-2 text-sm text-brand-muted">
          카드 필터 기준 · 승인 총액(할부 1건 전액)
        </p>
        {filterActive ? (
          <p className="mt-2 text-base font-medium text-brand-ink/90">
            선택 분류 합계 {formatWon(filteredTotal)} · {filteredCount}건
          </p>
        ) : null}
      </section>
    </div>
  );
}