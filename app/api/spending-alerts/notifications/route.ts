import { NextResponse } from "next/server";
import { isAuthError, requireUser } from "@/lib/supabase/route-auth";

export async function GET(request: Request) {
  const auth = await requireUser();
  if (isAuthError(auth)) return auth;

  const { searchParams } = new URL(request.url);
  const unreadOnly = searchParams.get("unread") === "1";

  let query = auth.supabase
    .from("spending_alert_notifications")
    .select(
      "id, period_kind, period_key, card_scope, threshold_amount, total_amount, message, created_at, read_at",
    )
    .order("created_at", { ascending: false })
    .limit(50);

  if (unreadOnly) {
    query = query.is("read_at", null);
  }

  const { data, error } = await query;
  if (error) {
    if (error.code === "42P01") {
      return NextResponse.json(
        { error: "알림 테이블이 없습니다. 마이그레이션을 적용해 주세요." },
        { status: 503 },
      );
    }
    return NextResponse.json(
      { error: "알림을 불러오지 못했습니다." },
      { status: 500 },
    );
  }

  const { count: unreadCount } = await auth.supabase
    .from("spending_alert_notifications")
    .select("id", { count: "exact", head: true })
    .is("read_at", null);

  return NextResponse.json({
    notifications: data ?? [],
    unreadCount,
  });
}

export async function PATCH() {
  const auth = await requireUser();
  if (isAuthError(auth)) return auth;

  const { error } = await auth.supabase.rpc("mark_all_spending_alerts_read");

  if (error) {
    if (error.code === "42P01") {
      return NextResponse.json({ error: "알림 테이블이 없습니다." }, { status: 503 });
    }
    return NextResponse.json({ error: "읽음 처리에 실패했습니다." }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}