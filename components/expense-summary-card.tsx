"use client";

import { formatAmountNumber } from "@/lib/expense-date";
import type { DateRange } from "@/lib/expense-period";

type Props = {
  title: string;
  range: DateRange;
  amount: number;
  count: number;
  detail?: string;
  onOpen?: () => void;
};

export function ExpenseSummaryCard({ title, range, amount, count, detail, onOpen }: Props) {
  return (
    <section aria-label={title} className="relative mb-3 rounded-[12px] bg-brand-yellow px-4 py-4 text-brand-ink sm:px-5">
      <h2 className="text-base font-semibold">
        {onOpen ? (
          <button type="button" onClick={onOpen} aria-label={`${title} 내역 조회`}
            className="text-left after:absolute after:inset-0 after:rounded-[12px] focus-visible:after:outline-2">
            {title}<span aria-hidden="true" className="ml-1.5">›</span>
          </button>
        ) : title}
      </h2>
      <p className="mt-1 text-sm">{range.start} ~ {range.end} · {count.toLocaleString("ko-KR")}건</p>
      <p className="mt-2 break-all font-mono text-[clamp(2rem,9vw,2.75rem)] font-bold leading-none tracking-tight tabular-nums">
        {formatAmountNumber(amount)}<span className="ml-0.5 text-[0.5em] font-semibold">원</span>
      </p>
      <p className="mt-2 text-xs">승인금액 기준 · 할부는 승인일에 전액 반영</p>
      {detail ? <p className="mt-2 text-sm font-semibold">{detail}</p> : null}
    </section>
  );
}
