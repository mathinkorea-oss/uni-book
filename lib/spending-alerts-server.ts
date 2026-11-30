import type { SupabaseClient } from "@supabase/supabase-js";
import { isValidExpenseDateYmd } from "@/lib/spending-alert-expense-date";
import { DEFAULT_ALERT_THRESHOLDS } from "@/lib/spending-alerts";
import type { AlertPeriodKind, SpendingAlertSettingsRow } from "@/lib/spending-alerts";
import type { SpendingAlertInsertRpcResult } from "@/lib/spending-alerts-copy";
import {
  logSpendingAlertFailure,
  resolveAlertKindsToEvaluate,
  type EvaluateAlertKindsOptions,
} from "@/lib/spending-alerts-evaluate";

const INVALID_DATE_SCAN_PAGE = 500;

/** 본인 지출·알림 카드 범위에서만 스캔 (RLS + user_id 조건) */
export async function hasInvalidExpenseDatesInAlertScope(
  supabase: SupabaseClient,
  userId: string,
  cardScope: string,
): Promise<boolean> {
  let from = 0;
  while (true) {
    let query = supabase
      .from("expenses")
      .select("date")
      .eq("user_id", userId)
      .range(from, from + INVALID_DATE_SCAN_PAGE - 1);
    if (cardScope !== "all") {
      query = query.eq("card_id", cardScope);
    }
    const { data, error } = await query;
    if (error) {
      if (error.code === "42P01") return false;
      throw error;
    }
    if (!data?.length) return false;
    if (data.some((row) => !isValidExpenseDateYmd(row.date))) return true;
    if (data.length < INVALID_DATE_SCAN_PAGE) return false;
    from += INVALID_DATE_SCAN_PAGE;
  }
}

export type SpendingAlertNotificationRow = {
  id: string;
  user_id: string;
  period_kind: AlertPeriodKind;
  period_key: string;
  card_scope: string;
  threshold_amount: number;
  total_amount: number | string;
  message: string;
  created_at: string;
  read_at: string | null;
};

export async function getOrCreateAlertSettings(
  supabase: SupabaseClient,
  userId: string,
): Promise<SpendingAlertSettingsRow | null> {
  const { data, error } = await supabase
    .from("spending_alert_settings")
    .select(
      "user_id, day_enabled, day_threshold, week_enabled, week_threshold, month_enabled, month_threshold, card_scope, saved_at",
    )
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    if (error.code === "42P01") return null;
    throw error;
  }
  if (data) return data as SpendingAlertSettingsRow;

  const { data: inserted, error: insertErr } = await supabase
    .from("spending_alert_settings")
    .insert({
      user_id: userId,
      day_enabled: false,
      day_threshold: DEFAULT_ALERT_THRESHOLDS.day,
      week_enabled: false,
      week_threshold: DEFAULT_ALERT_THRESHOLDS.week,
      month_enabled: false,
      month_threshold: DEFAULT_ALERT_THRESHOLDS.month,
      card_scope: "all",
      saved_at: null,
    })
    .select(
      "user_id, day_enabled, day_threshold, week_enabled, week_threshold, month_enabled, month_threshold, card_scope, saved_at",
    )
    .single();

  if (insertErr) {
    if (insertErr.code === "42P01") return null;
    throw insertErr;
  }
  return inserted as SpendingAlertSettingsRow;
}

export type EvaluateSpendingAlertsOptions = EvaluateAlertKindsOptions;

export type EvaluateSpendingAlertsResult = {
  blockedInvalidDates: boolean;
};

export async function evaluateAndPersistSpendingAlerts(
  supabase: SupabaseClient,
  userId: string,
  opts?: EvaluateSpendingAlertsOptions,
): Promise<EvaluateSpendingAlertsResult> {
  const settings = await getOrCreateAlertSettings(supabase, userId);
  if (!settings?.saved_at) {
    return { blockedInvalidDates: false };
  }

  if (await hasInvalidExpenseDatesInAlertScope(supabase, userId, settings.card_scope)) {
    return { blockedInvalidDates: true };
  }

  const kinds = resolveAlertKindsToEvaluate(opts);
  if (!kinds.length) {
    return { blockedInvalidDates: false };
  }

  let blockedInvalidDates = false;

  for (const kind of kinds) {
    const { data, error } = await supabase.rpc("insert_spending_alert_if_due", {
      p_period_kind: kind,
    });
    if (error) {
      if (error.code === "42883" || error.code === "PGRST202") {
        throw error;
      }
      if (error.code === "42P01") {
        return { blockedInvalidDates: false };
      }
      throw error;
    }
    const outcome = data as SpendingAlertInsertRpcResult | null;
    if (outcome === "blocked_invalid_dates") {
      blockedInvalidDates = true;
    }
  }

  return { blockedInvalidDates };
}

export { logSpendingAlertFailure } from "@/lib/spending-alerts-evaluate";

export async function evaluateAndPersistSpendingAlertsSafe(
  supabase: SupabaseClient,
  userId: string,
  opts: EvaluateSpendingAlertsOptions,
  context: string,
): Promise<EvaluateSpendingAlertsResult> {
  try {
    return await evaluateAndPersistSpendingAlerts(supabase, userId, opts);
  } catch (err) {
    logSpendingAlertFailure(context, err);
    return { blockedInvalidDates: false };
  }
}