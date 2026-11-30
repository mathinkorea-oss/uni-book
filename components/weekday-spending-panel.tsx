"use client";

import { ExpandToggleButton } from "@/components/expand-toggle-button";
import {
  formatWon,
  WEEKDAY_DISPLAY_ORDER,
} from "@/lib/expense-date";

const WEEKDAY_PANEL_ID = "expense-weekday-breakdown";

type Props = {
  weekdaySums: Record<number, number>;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  subtitle?: string;
};

export function WeekdaySpendingPanel({
  weekdaySums,
  expanded,
  onExpandedChange,
  subtitle = "선택한 기간 기준",
}: Props) {
  const weekdayAmounts = WEEKDAY_DISPLAY_ORDER.map(
    ({ jsDay }) => weekdaySums[jsDay] ?? 0,
  );
  const weekdayMax = weekdayAmounts.length
    ? Math.max(...weekdayAmounts, 0)
    : 0;

  return (
    <section className="mb-3 overflow-hidden rounded-[12px] border border-brand-border bg-brand-surface">
      <div className="flex items-center justify-between gap-2 px-4 py-3">
        <div className="min-w-0">
          <p className="text-base font-semibold text-brand-ink">
            요일별 사용금액
          </p>
          <p className="mt-0.5 text-sm text-brand-muted">{subtitle}</p>
        </div>
        <ExpandToggleButton
          expanded={expanded}
          onToggle={() => onExpandedChange(!expanded)}
          controlsId={WEEKDAY_PANEL_ID}
        />
      </div>
      {expanded ? (
        <ul
          id={WEEKDAY_PANEL_ID}
          className="border-t border-brand-border px-4 pb-3 pt-2 space-y-0.5"
          aria-label="요일별 사용금액"
        >
          {WEEKDAY_DISPLAY_ORDER.map(({ jsDay, label }) => {
            const amount = weekdaySums[jsDay] ?? 0;
            const isPeak = weekdayMax > 0 && amount === weekdayMax;
            const barPct =
              weekdayMax > 0 ? Math.round((amount / weekdayMax) * 100) : 0;

            return (
              <li
                key={label}
                className="grid h-[2rem] grid-cols-[1.125rem_minmax(0,1fr)_minmax(4.75rem,auto)] items-center gap-x-2"
              >
                <span
                  className={`text-base text-brand-ink ${isPeak ? "font-bold" : "font-medium"}`}
                >
                  {label}
                </span>
                <div
                  className="h-2 min-w-0 rounded-full bg-[#e4ebe6]"
                  role="presentation"
                >
                  <div
                    className="h-full rounded-full bg-brand-green"
                    style={{ width: `${barPct}%` }}
                  />
                </div>
                <span
                  className={`text-right font-mono text-base tabular-nums text-brand-ink ${
                    isPeak ? "font-bold" : "font-semibold"
                  }`}
                >
                  {formatWon(amount)}
                </span>
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}