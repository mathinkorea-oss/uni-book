import { NextResponse } from "next/server";
import { SPENDING_ALERT_INVALID_EXPENSE_DATES_MESSAGE } from "@/lib/spending-alerts-copy";
import {
  evaluateAndPersistSpendingAlerts,
  logSpendingAlertFailure,
} from "@/lib/spending-alerts-server";
import { isAuthError, requireUser } from "@/lib/supabase/route-auth";

export async function POST(request: Request) {
  const auth = await requireUser();
  if (isAuthError(auth)) return auth;

  let triggerDate: string | undefined;
  try {
    const body = (await request.json()) as { triggerDate?: string };
    triggerDate = body.triggerDate?.trim() || undefined;
  } catch {
    triggerDate = undefined;
  }

  try {
    const result = await evaluateAndPersistSpendingAlerts(auth.supabase, auth.user.id, {
      triggerDate,
    });
    return NextResponse.json({
      ok: true,
      alertEvaluationBlocked: result.blockedInvalidDates,
      ...(result.blockedInvalidDates
        ? { message: SPENDING_ALERT_INVALID_EXPENSE_DATES_MESSAGE }
        : {}),
    });
  } catch (err) {
    logSpendingAlertFailure("evaluate_api", err);
    return NextResponse.json(
      { error: "알림 점검에 실패했습니다. 마이그레이션 적용 여부를 확인해 주세요." },
      { status: 500 },
    );
  }
}