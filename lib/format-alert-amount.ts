/** 알림·bigint 합계 표시 (2^31-1 초과 포함) */
export function formatAlertAmount(value: number | string | bigint): string {
  const zero = BigInt(0);
  const n =
    typeof value === "bigint"
      ? value
      : BigInt(typeof value === "string" ? value.trim() : Math.trunc(value));
  const abs = n < zero ? -n : n;
  if (abs <= BigInt(Number.MAX_SAFE_INTEGER)) {
    return new Intl.NumberFormat("ko-KR").format(Number(n));
  }
  const s = abs.toString();
  const withCommas = s.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return (n < zero ? "-" : "") + withCommas;
}