import { SPENDING_ALERT_INVALID_EXPENSE_DATES_MESSAGE } from "@/lib/spending-alerts-copy";

export function SpendingAlertDateWarning({ className = "" }: { className?: string }) {
  return (
    <p
      role="status"
      className={`rounded-[10px] border border-[#e8c4a8] bg-[#fff4e8] px-3 py-2 text-sm leading-relaxed text-[#6b4423] ${className}`}
    >
      {SPENDING_ALERT_INVALID_EXPENSE_DATES_MESSAGE}
      <span className="mt-1 block text-xs text-[#6b4423]/80">
        임계값 미달로 보이는 상황이어도, 날짜를 고칠 때까지 새 알림은 생성되지
        않습니다. 기존 알림 목록은 그대로입니다.
      </span>
    </p>
  );
}