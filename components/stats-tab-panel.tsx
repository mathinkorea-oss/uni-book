"use client";

import { CardPeriodTotals } from "@/components/card-period-totals";
import { CategoryPeriodStats } from "@/components/category-period-stats";
import { WeekdaySpendingPanel } from "@/components/weekday-spending-panel";
import { formatWon } from "@/lib/expense-date";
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
  querySummary: string;
  range: DateRange;
  entries: ExpenseRow[];
  cards: UserCardRow[];
  cardFiltered: ExpenseRow[];
  categoryFilter: string;
  cardFilterLabel: string;
  categoryFilterLabel: string;
  filteredTotal: number;
  cardTotal: number;
  weekdaySums: Record<number, number>;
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
  querySummary,
  range,
  entries,
  cards,
  cardFiltered,
  categoryFilter,
  cardFilterLabel,
  categoryFilterLabel,
  filteredTotal,
  cardTotal,
  weekdaySums,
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
  const statsEntries = categoryFilterActive
    ? cardFiltered.filter((e) => (e.category_code ?? "other") === categoryFilter)
    : cardFiltered;

  return (
    <div className="min-w-0 pb-2">
      <h2 className="mb-1 text-lg font-bold text-brand-ink">통계</h2>
      <p className="mb-3 text-base text-brand-muted">{querySummary}</p>
      <p className="mb-4 rounded-[10px] border border-brand-border bg-brand-surface px-3 py-2 text-sm leading-relaxed text-brand-ink">
        {range.start} ~ {range.end} · {cardFilterLabel}
        {categoryFilterActive ? ` · ${categoryFilterLabel}` : ""}
      </p>
      <p className="mb-4 text-sm leading-relaxed text-brand-muted">
        홈 상단 총액은 <strong className="text-brand-ink">조회 카드 필터</strong>
        기준입니다. 아래 통계는 같은 기간·카드에{" "}
        {categoryFilterActive
          ? "선택한 분류만 반영합니다."
          : "분류별·요일별 내역을 보여 줍니다."}
        사용금액 알림은 조회 조건과 별도로 전체 지출을 집계합니다.
      </p>

      <div className="mb-3 rounded-[12px] border border-brand-border bg-brand-yellow px-3 py-3">
        <p className="text-sm font-semibold text-brand-ink">기간 합계 (카드·분류 반영)</p>
        <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-brand-ink">
          {formatWon(categoryFilterActive ? filteredTotal : cardTotal)}
        </p>
        {!categoryFilterActive ? (
          <p className="mt-1 text-xs text-brand-muted">
            홈 총액과 동일한 카드 기준 · 승인 총액(할부 1건 전액)
          </p>
        ) : (
          <p className="mt-1 text-xs text-brand-muted">
            홈에 표시된 카드 합계 {formatWon(cardTotal)}과 다를 수 있습니다.
          </p>
        )}
      </div>

      <CardPeriodTotals range={range} entries={entries} cards={cards} />

      <section className="mb-3">
        <h3 className="mb-2 text-base font-semibold text-brand-ink">분류별 통계</h3>
        <CategoryPeriodStats
          entries={statsEntries}
          categoryOptions={filterCategoryOptions}
        />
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