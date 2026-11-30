import { NextResponse } from "next/server";
import { SPENDING_ALERT_INVALID_EXPENSE_DATES_MESSAGE } from "@/lib/spending-alerts-copy";
import {
  evaluateAndPersistSpendingAlerts,
  getOrCreateAlertSettings,
  hasInvalidExpenseDatesInAlertScope,
} from "@/lib/spending-alerts-server";
import { DEFAULT_ALERT_THRESHOLDS } from "@/lib/spending-alerts";
import { assertUserOwnsCard } from "@/lib/user-cards-server";
import { isAuthError, requireUser } from "@/lib/supabase/route-auth";

type PatchBody = {
  day_enabled?: boolean;
  day_threshold?: number;
  week_enabled?: boolean;
  week_threshold?: number;
  month_enabled?: boolean;
  month_threshold?: number;
  card_scope?: string;
  save?: boolean;
};

function validThreshold(n: unknown): n is number {
  return typeof n === "number" && Number.isFinite(n) && n > 0 && n <= 2_000_000_000;
}

export async function GET() {
  const auth = await requireUser();
  if (isAuthError(auth)) return auth;

  try {
    const settings = await getOrCreateAlertSettings(auth.supabase, auth.user.id);
    if (!settings) {
      return NextResponse.json(
        { error: "알림 설정 테이블이 없습니다. 마이그레이션을 적용해 주세요." },
        { status: 503 },
      );
    }
    const alertEvaluationBlocked = settings.saved_at
      ? await hasInvalidExpenseDatesInAlertScope(
          auth.supabase,
          auth.user.id,
          settings.card_scope,
        )
      : false;

    return NextResponse.json({
      settings,
      defaults: DEFAULT_ALERT_THRESHOLDS,
      alertEvaluationBlocked,
      ...(alertEvaluationBlocked
        ? { message: SPENDING_ALERT_INVALID_EXPENSE_DATES_MESSAGE }
        : {}),
    });
  } catch {
    return NextResponse.json(
      { error: "알림 설정을 불러오지 못했습니다." },
      { status: 500 },
    );
  }
}

export async function PATCH(request: Request) {
  const auth = await requireUser();
  if (isAuthError(auth)) return auth;

  let body: PatchBody;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  }

  const cardScope = body.card_scope?.trim();
  if (cardScope && cardScope !== "all") {
    const owned = await assertUserOwnsCard(auth.supabase, auth.user.id, cardScope);
    if (!owned.ok) {
      return NextResponse.json({ error: owned.message }, { status: 403 });
    }
  }

  const updates: Record<string, unknown> = {};
  if (body.day_enabled !== undefined) updates.day_enabled = Boolean(body.day_enabled);
  if (body.week_enabled !== undefined) updates.week_enabled = Boolean(body.week_enabled);
  if (body.month_enabled !== undefined) updates.month_enabled = Boolean(body.month_enabled);
  if (body.day_threshold !== undefined) {
    if (!validThreshold(body.day_threshold)) {
      return NextResponse.json({ error: "하루 기준 금액이 올바르지 않습니다." }, { status: 400 });
    }
    updates.day_threshold = Math.round(body.day_threshold);
  }
  if (body.week_threshold !== undefined) {
    if (!validThreshold(body.week_threshold)) {
      return NextResponse.json({ error: "한 주 기준 금액이 올바르지 않습니다." }, { status: 400 });
    }
    updates.week_threshold = Math.round(body.week_threshold);
  }
  if (body.month_threshold !== undefined) {
    if (!validThreshold(body.month_threshold)) {
      return NextResponse.json({ error: "한 달 기준 금액이 올바르지 않습니다." }, { status: 400 });
    }
    updates.month_threshold = Math.round(body.month_threshold);
  }
  if (cardScope) updates.card_scope = cardScope;

  if (body.save) {
    updates.saved_at = new Date().toISOString();
  }

  if (!Object.keys(updates).length) {
    return NextResponse.json({ error: "변경할 항목이 없습니다." }, { status: 400 });
  }

  try {
    await getOrCreateAlertSettings(auth.supabase, auth.user.id);
    const { data, error } = await auth.supabase
      .from("spending_alert_settings")
      .update(updates)
      .eq("user_id", auth.user.id)
      .select(
        "user_id, day_enabled, day_threshold, week_enabled, week_threshold, month_enabled, month_threshold, card_scope, saved_at",
      )
      .single();

    if (error) {
      return NextResponse.json(
        { error: "알림 설정을 저장하지 못했습니다. 마이그레이션을 확인해 주세요." },
        { status: 500 },
      );
    }

    let alertEvaluationBlocked = false;
    if (body.save) {
      const result = await evaluateAndPersistSpendingAlerts(auth.supabase, auth.user.id, {
        activation: true,
      });
      alertEvaluationBlocked = result.blockedInvalidDates;
    } else if (data?.saved_at) {
      alertEvaluationBlocked = await hasInvalidExpenseDatesInAlertScope(
        auth.supabase,
        auth.user.id,
        data.card_scope,
      );
    }

    return NextResponse.json({
      settings: data,
      alertEvaluationBlocked,
      ...(alertEvaluationBlocked
        ? { message: SPENDING_ALERT_INVALID_EXPENSE_DATES_MESSAGE }
        : {}),
    });
  } catch {
    return NextResponse.json(
      { error: "알림 설정을 저장하지 못했습니다." },
      { status: 500 },
    );
  }
}