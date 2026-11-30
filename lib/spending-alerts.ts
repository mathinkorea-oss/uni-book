import { formatWon, parseExpenseDateLocal } from "@/lib/expense-date";
import { isValidExpenseDateYmd } from "@/lib/spending-alert-expense-date";
import { kstTodayYmd } from "@/lib/expense-period";

export type AlertPeriodKind = "day" | "week" | "month";

export type SpendingAlertSettingsRow = {
  user_id: string;
  day_enabled: boolean;
  day_threshold: number;
  week_enabled: boolean;
  week_threshold: number;
  month_enabled: boolean;
  month_threshold: number;
  card_scope: string;
  saved_at: string | null;
};

export const DEFAULT_ALERT_THRESHOLDS = {
  day: 100_000,
  week: 300_000,
  month: 1_000_000,
} as const;

export function formatYmdFromDate(d: Date): string {
  const y = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${mm}-${dd}`;
}

export function mondayOfWeekYmd(ymd: string): string {
  const d = parseExpenseDateLocal(ymd);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return formatYmdFromDate(d);
}

export function sundayOfWeekYmd(mondayYmd: string): string {
  const d = parseExpenseDateLocal(mondayYmd);
  d.setDate(d.getDate() + 6);
  return formatYmdFromDate(d);
}

export function monthRangeYmd(ymd: string): { start: string; end: string } {
  const y = Number(ymd.slice(0, 4));
  const m = Number(ymd.slice(5, 7));
  const lastDay = new Date(y, m, 0).getDate();
  const mm = ymd.slice(5, 7);
  return {
    start: `${y}-${mm}-01`,
    end: `${y}-${mm}-${String(lastDay).padStart(2, "0")}`,
  };
}

export function periodKeyForKind(
  kind: AlertPeriodKind,
  todayKst: string,
): string {
  if (kind === "day") return todayKst;
  if (kind === "week") return mondayOfWeekYmd(todayKst);
  return todayKst.slice(0, 7);
}

export function periodRangeForKind(
  kind: AlertPeriodKind,
  todayKst: string,
): { start: string; end: string } {
  if (kind === "day") {
    return { start: todayKst, end: todayKst };
  }
  if (kind === "week") {
    const start = mondayOfWeekYmd(todayKst);
    return { start, end: sundayOfWeekYmd(start) };
  }
  return monthRangeYmd(todayKst);
}

export function periodLabelKo(kind: AlertPeriodKind): string {
  if (kind === "day") return "오늘";
  if (kind === "week") return "이번 주";
  return "이번 달";
}

export function sumExpensesInRange(
  rows: { date: string; amount: number; card_id?: string | null }[],
  start: string,
  end: string,
  cardScope: string,
): number {
  return rows.reduce((sum, row) => {
    if (!isValidExpenseDateYmd(row.date)) return sum;
    if (row.date < start || row.date > end) return sum;
    if (cardScope !== "all") {
      if (row.card_id !== cardScope) return sum;
    }
    return sum + row.amount;
  }, 0);
}

export function shouldReevaluatePeriodForDate(
  kind: AlertPeriodKind,
  expenseDate: string,
  todayKst: string = kstTodayYmd(),
): boolean {
  const range = periodRangeForKind(kind, todayKst);
  return (
    expenseDate >= range.start &&
    expenseDate <= range.end &&
    todayKst >= range.start &&
    todayKst <= range.end
  );
}

export function kindsToEvaluateForExpenseDate(
  expenseDate: string,
  todayKst: string = kstTodayYmd(),
): AlertPeriodKind[] {
  const kinds: AlertPeriodKind[] = ["day", "week", "month"];
  return kinds.filter((k) => shouldReevaluatePeriodForDate(k, expenseDate, todayKst));
}

export function buildThresholdMessage(
  kind: AlertPeriodKind,
  threshold: number,
  total: number,
): string | null {
  if (total < threshold) return null;
  const label = periodLabelKo(kind);
  if (total === threshold) {
    return `${label} 사용금액이 기준 금액에 도달했습니다. 현재 ${formatWon(total)}입니다.`;
  }
  const overLabel =
    kind === "day"
      ? "오늘"
      : kind === "week"
        ? "이번 주"
        : "이번 달";
  return `${overLabel} 사용금액이 ${formatWon(threshold)}을 넘었습니다. 현재 ${formatWon(total)}입니다.`;
}

export function anyAlertEnabled(settings: SpendingAlertSettingsRow): boolean {
  return (
    settings.saved_at !== null &&
    (settings.day_enabled || settings.week_enabled || settings.month_enabled)
  );
}

export type EvaluatedAlert = {
  kind: AlertPeriodKind;
  periodKey: string;
  threshold: number;
  total: number;
  message: string;
};

export function evaluateAlertsFromData(
  settings: SpendingAlertSettingsRow,
  expenses: { date: string; amount: number; card_id?: string | null }[],
  todayKst: string = kstTodayYmd(),
  kinds?: AlertPeriodKind[],
): EvaluatedAlert[] {
  if (!anyAlertEnabled(settings)) return [];
  const cardScope = settings.card_scope || "all";
  const targetKinds = kinds ?? (["day", "week", "month"] as AlertPeriodKind[]);
  const out: EvaluatedAlert[] = [];

  for (const kind of targetKinds) {
    const enabled =
      (kind === "day" && settings.day_enabled) ||
      (kind === "week" && settings.week_enabled) ||
      (kind === "month" && settings.month_enabled);
    if (!enabled) continue;

    const threshold =
      kind === "day"
        ? settings.day_threshold
        : kind === "week"
          ? settings.week_threshold
          : settings.month_threshold;

    const range = periodRangeForKind(kind, todayKst);
    const total = sumExpensesInRange(expenses, range.start, range.end, cardScope);
    const message = buildThresholdMessage(kind, threshold, total);
    if (!message) continue;

    out.push({
      kind,
      periodKey: periodKeyForKind(kind, todayKst),
      threshold,
      total,
      message,
    });
  }

  return out;
}