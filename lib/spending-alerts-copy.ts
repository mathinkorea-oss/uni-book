export const SPENDING_ALERT_INVALID_EXPENSE_DATES_MESSAGE =
  "날짜를 확인해야 할 내역이 있어 사용금액 알림을 계산하지 못했습니다.";

export type SpendingAlertInsertRpcResult =
  | "inserted"
  | "not_due"
  | "blocked_invalid_dates";