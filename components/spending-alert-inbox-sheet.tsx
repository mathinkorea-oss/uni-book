"use client";

import { useEffect, useState } from "react";
import { SpendingAlertDateWarning } from "@/components/spending-alert-date-warning";
import { formatAlertAmount } from "@/lib/format-alert-amount";

type Notification = {
  id: string;
  message: string;
  created_at: string;
  read_at: string | null;
  total_amount: number | string;
};

type Props = {
  open: boolean;
  onClose: () => void;
  onUnreadChange: () => void;
  alertEvaluationBlocked?: boolean;
};

export function SpendingAlertInboxSheet({
  open,
  onClose,
  onUnreadChange,
  alertEvaluationBlocked = false,
}: Props) {
  const [items, setItems] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    void fetch("/api/spending-alerts/notifications")
      .then((r) => r.json())
      .then((data: { notifications?: Notification[]; error?: string }) => {
        if (data.notifications) setItems(data.notifications);
        else setError(data.error ?? "알림을 불러오지 못했습니다.");
      })
      .catch(() => setError("알림을 불러오지 못했습니다."))
      .finally(() => setLoading(false));
  }, [open]);

  async function markRead(id: string) {
    await fetch(`/api/spending-alerts/notifications/${id}`, { method: "PATCH" });
    setItems((prev) =>
      prev.map((n) =>
        n.id === id ? { ...n, read_at: new Date().toISOString() } : n,
      ),
    );
    onUnreadChange();
  }

  async function markAllRead() {
    await fetch("/api/spending-alerts/notifications", { method: "PATCH" });
    setItems((prev) =>
      prev.map((n) => ({ ...n, read_at: n.read_at ?? new Date().toISOString() })),
    );
    onUnreadChange();
  }

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[85] flex items-end justify-center bg-black/40 lg:items-center"
      role="dialog"
      aria-modal
      aria-labelledby="alert-inbox-title"
    >
      <div className="flex max-h-[min(92dvh,640px)] w-full min-w-0 flex-col rounded-t-[16px] bg-brand-surface lg:max-w-lg lg:rounded-[16px]">
        <header className="flex items-center justify-between border-b border-brand-border px-4 py-3">
          <h2 id="alert-inbox-title" className="text-lg font-bold text-brand-ink">
            알림함
          </h2>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => void markAllRead()}
              className="min-h-11 rounded-[10px] px-2 text-sm font-semibold text-brand-green"
            >
              모두 읽음
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex min-h-11 min-w-11 items-center justify-center text-brand-muted"
              aria-label="닫기"
            >
              ✕
            </button>
          </div>
        </header>

        {alertEvaluationBlocked ? (
          <div className="px-4 pt-2">
            <SpendingAlertDateWarning />
          </div>
        ) : null}

        <ul className="min-h-0 flex-1 overflow-y-auto px-4 py-2">
          {loading ? (
            <li className="py-4 text-sm text-brand-muted">불러오는 중…</li>
          ) : error ? (
            <li className="py-4 text-sm text-[#b3261e]" role="alert">
              {error}
            </li>
          ) : items.length === 0 ? (
            <li className="py-4 text-sm text-brand-muted">
              아직 알림이 없습니다.
            </li>
          ) : (
            items.map((n) => (
              <li
                key={n.id}
                className={`mb-2 rounded-[12px] border px-3 py-3 ${
                  n.read_at
                    ? "border-brand-border bg-brand-surface"
                    : "border-brand-green/40 bg-brand-user-bubble"
                }`}
              >
                <p className="text-base text-brand-ink">{n.message}</p>
                <p className="mt-1 text-xs text-brand-muted">
                  알림 발생 당시 사용금액 ·{" "}
                  {formatAlertAmount(n.total_amount)}원
                </p>
                <p className="mt-0.5 text-xs text-brand-muted">
                  {new Date(n.created_at).toLocaleString("ko-KR")}
                </p>
                <div className="mt-2 flex items-start">
                  {n.read_at ? (
                    <span
                      className="text-sm font-medium text-brand-muted"
                      aria-live="polite"
                    >
                      읽음 완료
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void markRead(n.id)}
                      className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-[10px] border border-brand-green bg-brand-surface px-3 py-2 text-sm font-semibold text-brand-green transition-colors hover:bg-brand-green/12 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/30 active:bg-brand-green/20 active:opacity-90"
                    >
                      읽음 처리
                    </button>
                  )}
                </div>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
}