"use client";

import type { ReactNode } from "react";

export type MobileNavTab = "home" | "query" | "stats" | "all";

const TABS: {
  id: MobileNavTab;
  label: string;
  Icon: (props: { active: boolean }) => ReactNode;
}[] = [
  {
    id: "home",
    label: "홈",
    Icon: ({ active }) => (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
        <path
          d="M4 10.5L12 4l8 6.5V20a1 1 0 01-1 1h-5v-6H10v6H5a1 1 0 01-1-1v-9.5z"
          stroke="currentColor"
          strokeWidth={active ? 2.2 : 1.8}
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  {
    id: "query",
    label: "조회",
    Icon: ({ active }) => (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
        <circle
          cx="11"
          cy="11"
          r="6.5"
          stroke="currentColor"
          strokeWidth={active ? 2.2 : 1.8}
        />
        <path
          d="M16 16l5 5"
          stroke="currentColor"
          strokeWidth={active ? 2.2 : 1.8}
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  {
    id: "stats",
    label: "통계",
    Icon: ({ active }) => (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
        <path
          d="M5 19V9M12 19V5M19 19v-7"
          stroke="currentColor"
          strokeWidth={active ? 2.2 : 1.8}
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  {
    id: "all",
    label: "전체",
    Icon: ({ active }) => (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
        <path
          d="M5 7h14M5 12h14M5 17h14"
          stroke="currentColor"
          strokeWidth={active ? 2.2 : 1.8}
          strokeLinecap="round"
        />
      </svg>
    ),
  },
];

type Props = {
  active: MobileNavTab;
  onChange: (tab: MobileNavTab) => void;
};

export function MobileBottomNav({ active, onChange }: Props) {
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-30 border-t border-brand-border bg-brand-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
      aria-label="주요 메뉴"
    >
      <ul className="mx-auto grid max-w-xl grid-cols-4">
        {TABS.map((tab) => {
          const isActive = active === tab.id;
          return (
            <li key={tab.id}>
              <button
                type="button"
                onClick={() => onChange(tab.id)}
                aria-current={isActive ? "page" : undefined}
                className={`flex min-h-11 w-full flex-col items-center justify-center gap-0.5 px-1 py-2 text-xs font-semibold ${
                  isActive ? "text-brand-green" : "text-brand-muted"
                }`}
              >
                <tab.Icon active={isActive} />
                <span className="text-[13px] leading-none">{tab.label}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}