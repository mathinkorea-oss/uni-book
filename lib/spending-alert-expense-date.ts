/** DB spending_alert_is_valid_expense_date 와 동일한 읽기 전용 규칙 */
export function isValidExpenseDateYmd(value: string | null | undefined): boolean {
  if (value == null) return false;
  const t = value.trim();
  if (!t) return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const d = new Date(year, month - 1, day);
  return (
    d.getFullYear() === year &&
    d.getMonth() === month - 1 &&
    d.getDate() === day
  );
}