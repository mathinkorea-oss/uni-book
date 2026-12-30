"use client";

import { CardPeriodTotals } from "@/components/card-period-totals";
import { CategoryPeriodStats } from "@/components/category-period-stats";
import { WeekdaySpendingPanel } from "@/components/weekday-spending-panel";
import { ExpandToggleButton } from "@/components/expand-toggle-button";
import type { DateRange } from "@/lib/expense-period";
import type { UserCategoryRow } from "@/lib/user-categories";
import type { UserCardRow } from "@/lib/cards";
import type { ExpenseRow } from "@/lib/supabase/client";
import { StatsAiAskPanel } from "@/components/stats-ai-ask-panel";

type StatsAiMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
};

type Props = {
  range: DateRange;
  entries: ExpenseRow[];
  cards: UserCardRow[];
  categoryFilter: string;
  cardFilterLabel: string;
  categoryFilterLabel: string;
  weekdaySums: Record<number, number>;
  categoryExpanded: boolean;
  onCategoryExpandedChange: (v: boolean) => void;
  weekdayExpanded: boolean;
  onWeekdayExpandedChange: (v: boolean) => void;
  filterCategoryOptions: UserCategoryRow[];
  statsAiMessages: StatsAiMessage[];
  statsAiInput: string;
  statsAiSending: boolean;
  onStatsAiInputChange: (value: string) => void;
  onStatsAiAsk: () => void;
};

export function StatsTabPanel({
  range,
  entries,
  cards,
  categoryFilter,
  cardFilterLabel,
  categoryFilterLabel,
  weekdaySums,
  categoryExpanded,
  onCategoryExpandedChange,
  weekdayExpanded,
  onWeekdayExpandedChange,
  filterCategoryOptions,
  statsAiMessages,
  statsAiInput,
  statsAiSending,
  onStatsAiInputChange,
  onStatsAiAsk,
}: Props) {
  const categoryFilterActive = categoryFilter !== "all";
  return (
    <div className="min-w-0 pb-2">
      <CardPeriodTotals entries={entries} cards={cards} />

      <section aria-label="분류별 통계" className="mb-3 rounded-[12px] border border-brand-border bg-brand-surface">
        <div className="flex items-center justify-between gap-2 px-4 py-3">
          <h3 className="text-base font-semibold text-brand-ink">분류별 통계</h3>
          <ExpandToggleButton
            expanded={categoryExpanded}
            onToggle={() => onCategoryExpandedChange(!categoryExpanded)}
            controlsId="category-breakdown"
          />
        </div>
        <div id="category-breakdown" hidden={!categoryExpanded} className="border-t border-brand-border px-4 py-3">
          {categoryExpanded ? <CategoryPeriodStats entries={entries} categoryOptions={filterCategoryOptions} /> : null}
        </div>
      </section>

      <WeekdaySpendingPanel
        weekdaySums={weekdaySums}
        expanded={weekdayExpanded}
        onExpandedChange={onWeekdayExpandedChange}
        subtitle={
          categoryFilterActive
            ? "선택 분류 · 선택 기간"
            : "조회 카드 · 선택 기간"
        }
      />

      <StatsAiAskPanel
        analysisBasis={`${range.start} ~ ${range.end} · ${cardFilterLabel}${
          categoryFilterActive ? ` · ${categoryFilterLabel}` : ""
        }`}
        messages={statsAiMessages}
        input={statsAiInput}
        sending={statsAiSending}
        onInputChange={onStatsAiInputChange}
        onAsk={onStatsAiAsk}
      />
    </div>
  );
}