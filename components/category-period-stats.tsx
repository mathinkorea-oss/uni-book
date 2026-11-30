"use client";

import { formatWon } from "@/lib/expense-date";
import {
  resolveCategoryLabel,
  type UserCategoryRow,
} from "@/lib/user-categories";
import type { ExpenseRow } from "@/lib/supabase/client";

type Props = {
  entries: ExpenseRow[];
  categoryOptions: UserCategoryRow[];
};

export function CategoryPeriodStats({ entries, categoryOptions }: Props) {
  const byCode = new Map<string, { total: number; count: number }>();
  for (const row of entries) {
    const code = row.category_code ?? "other";
    const prev = byCode.get(code) ?? { total: 0, count: 0 };
    byCode.set(code, {
      total: prev.total + row.amount,
      count: prev.count + 1,
    });
  }

  const rows = [...byCode.entries()]
    .map(([code, stats]) => ({
      code,
      label: resolveCategoryLabel(code, categoryOptions),
      ...stats,
    }))
    .sort((a, b) => b.total - a.total);

  if (!rows.length) {
    return (
      <p className="text-sm text-brand-muted">분류별 집계할 내역이 없습니다.</p>
    );
  }

  return (
    <ul className="space-y-1.5 text-sm">
      {rows.map((row) => (
        <li
          key={row.code}
          className="flex items-center justify-between gap-2 rounded-[10px] border border-brand-border bg-brand-surface px-3 py-2"
        >
          <span className="min-w-0 truncate text-brand-ink">{row.label}</span>
          <span className="shrink-0 font-mono tabular-nums text-brand-ink">
            {formatWon(row.total)} · {row.count}건
          </span>
        </li>
      ))}
    </ul>
  );
}