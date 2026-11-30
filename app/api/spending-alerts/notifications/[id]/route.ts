import { NextResponse } from "next/server";
import { isAuthError, requireUser } from "@/lib/supabase/route-auth";

export async function PATCH(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser();
  if (isAuthError(auth)) return auth;

  const { id } = await context.params;
  const { data: marked, error } = await auth.supabase.rpc(
    "mark_spending_alert_read",
    { p_id: id },
  );

  if (error) {
    return NextResponse.json({ error: "읽음 처리에 실패했습니다." }, { status: 500 });
  }
  if (!marked) {
    return NextResponse.json(
      { error: "알림을 찾을 수 없습니다." },
      { status: 404 },
    );
  }

  return NextResponse.json({ ok: true });
}