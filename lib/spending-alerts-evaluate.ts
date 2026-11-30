import type { AlertPeriodKind } from "@/lib/spending-alerts";
import { kindsToEvaluateForExpenseDate } from "@/lib/spending-alerts";

export type EvaluateAlertKindsOptions = {
  triggerDate?: string;
  previousDate?: string;
  activation?: boolean;
  /** 지출 수정·삭제 후 현재 일·주·월 전체 재판정 */
  fullCurrentPeriods?: boolean;
};

const ALL_KINDS: AlertPeriodKind[] = ["day", "week", "month"];

export function resolveAlertKindsToEvaluate(
  opts?: EvaluateAlertKindsOptions,
): AlertPeriodKind[] {
  if (opts?.activation || opts?.fullCurrentPeriods) {
    return [...ALL_KINDS];
  }

  const kinds = new Set<AlertPeriodKind>();

  if (opts?.triggerDate) {
    for (const k of kindsToEvaluateForExpenseDate(opts.triggerDate)) {
      kinds.add(k);
    }
  }

  if (opts?.previousDate) {
    for (const k of kindsToEvaluateForExpenseDate(opts.previousDate)) {
      kinds.add(k);
    }
  }

  if (opts?.triggerDate === undefined && opts?.previousDate === undefined) {
    return [...ALL_KINDS];
  }

  return [...kinds];
}

export function logSpendingAlertFailure(context: string, err: unknown): void {
  const code =
    err && typeof err === "object" && "code" in err
      ? String((err as { code: string }).code)
      : "unknown";
  const message =
    err && typeof err === "object" && "message" in err
      ? String((err as { message: string }).message).slice(0, 120)
      : "error";
  console.error(`[spending-alerts] ${context} failed`, { code, message });
}