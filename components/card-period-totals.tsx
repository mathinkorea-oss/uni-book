"use client";

import { useMemo } from "react";
import { formatWon } from "@/lib/expense-date";
import type { CardFilter, UserCardRow } from "@/lib/cards";
import type { ExpenseRow } from "@/lib/supabase/client";

type Props = {
  entries: Pick<ExpenseRow, "amount" | "card_id">[];
  cards: UserCardRow[];
  onSelect?: (card: CardFilter) => void;
};

export function CardPeriodTotals({ entries, cards, onSelect }: Props) {
  const { total, byCard } = useMemo(() => {
    let total = 0;
    const byCard = new Map<string, { amount: number; count: number }>();
    for (const entry of entries) {
      total += entry.amount;
      const key = entry.card_id ?? "";
      const stats = byCard.get(key) ?? { amount: 0, count: 0 };
      stats.amount += entry.amount;
      stats.count++;
      byCard.set(key, stats);
    }
    return { total, byCard };
  }, [entries]);

  const totals = cards.map((card) => ({
    code: card.code,
    label: card.display_name,
    amount: byCard.get(card.id)?.amount ?? 0,
    count: byCard.get(card.id)?.count ?? 0,
  }));

  if (onSelect) {
    const choices = [
      { code: "all" as const, label: "전체 카드", amount: total },
      ...totals,
    ];
    return (
      <section aria-label="카드별 총 사용금액" className="mb-3">
        <h3 className="mb-1.5 text-sm font-semibold text-brand-ink">카드별 총 사용금액 <span className="font-normal text-brand-muted">· 전체 분류</span></h3>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(7rem,100%),1fr))] gap-2">
          {choices.map(({ code, label, amount }) => (
            <button
              key={code}
              type="button"
              onClick={() => onSelect(code)}
              aria-label={`${label} 총 사용금액 ${formatWon(amount)} 조회`}
              className="min-h-12 min-w-0 rounded-[10px] border border-brand-border bg-brand-surface px-3 py-2 text-left hover:border-brand-green"
            >
              <span className="block text-sm text-brand-muted">{label}</span>
              <strong className="block break-all font-mono text-base tabular-nums text-brand-green">{formatWon(amount)}</strong>
            </button>
          ))}
        </div>
      </section>
    );
  }

  const remainingCount = entries.length - totals.reduce((sum, card) => sum + card.count, 0);
  const remainingAmount = total - totals.reduce((sum, card) => sum + card.amount, 0);
  return (
    <section className="mb-3 rounded-[12px] border border-brand-border bg-brand-surface px-4 py-3">
      <h3 className="mb-2 text-base font-semibold text-brand-ink">카드별 사용금액</h3>
      <ul className="space-y-1.5 text-sm text-brand-ink">
        {totals.map(({ code, label, amount, count }) => (
          <li key={code} className="flex justify-between gap-2">
            <span>{label}</span>
            <span className="font-mono tabular-nums">{formatWon(amount)} · {count}건</span>
          </li>
        ))}
        {remainingCount > 0 ? (
          <li className="flex justify-between gap-2">
            <span>카드 미지정</span>
            <span className="font-mono tabular-nums">{formatWon(remainingAmount)} · {remainingCount}건</span>
          </li>
        ) : null}
      </ul>
    </section>
  );
}
