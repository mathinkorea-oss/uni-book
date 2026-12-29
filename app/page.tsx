"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ExpenseUsageSection,
  type UsageSectionHandle,
} from "@/components/expense-usage-section";
import { CardSmsSheet } from "@/components/card-sms-sheet";
import { ExpenseRecordInput } from "@/components/expense-record-input";
import { LogoutButton } from "@/components/logout-button";
import {
  MobileBottomNav,
  type MobileNavTab,
} from "@/components/mobile-bottom-nav";
import { SpendingAlertDateWarning } from "@/components/spending-alert-date-warning";
import { SpendingAlertInboxSheet } from "@/components/spending-alert-inbox-sheet";
import { SpendingAlertSettingsSheet } from "@/components/spending-alert-settings-sheet";
import { createClient } from "@/lib/supabase/client";
import {
  formatMonthLabel,
  viewMonthFromExpenseDate,
  type ViewMonth,
} from "@/lib/month";

type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  savedSuccess?: boolean;
};

function BellIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M15 17h5l-1.4-1.4A2 2 0 0118 14.2V11a6 6 0 10-12 0v3.2c0 .53-.21 1.04-.59 1.41L4 17h5m6 0v1a3 3 0 11-6 0v-1"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function Home() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [savedOtherMonth, setSavedOtherMonth] = useState<ViewMonth | null>(null);
  const [monthMovedNotice, setMonthMovedNotice] = useState<ViewMonth | null>(
    null,
  );
  const [manualOpen, setManualOpen] = useState(false);
  const [smsNotice, setSmsNotice] = useState("");
  const [cardSmsOpen, setCardSmsOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState<MobileNavTab>("home");
  const [unreadAlerts, setUnreadAlerts] = useState(0);
  const [alertEvaluationBlocked, setAlertEvaluationBlocked] = useState(false);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [alertSettingsOpen, setAlertSettingsOpen] = useState(false);
  const [cardsForAlerts, setCardsForAlerts] = useState<
    import("@/lib/cards").UserCardRow[]
  >([]);

  const chatScrollRef = useRef<HTMLDivElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const usageRef = useRef<UsageSectionHandle | null>(null);
  const prevMessageCount = useRef(0);

  const refreshAlertsState = useCallback(async () => {
    await Promise.allSettled([
      fetch("/api/spending-alerts/notifications?unread=1").then(async (res) => {
        const data = (await res.json()) as { unreadCount?: number };
        if (res.ok && typeof data.unreadCount === "number") {
          setUnreadAlerts(data.unreadCount);
        }
      }),
      fetch("/api/spending-alerts/settings").then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as {
          settings?: { saved_at: string | null };
          alertEvaluationBlocked?: boolean;
        };
        setAlertEvaluationBlocked(Boolean(data.settings?.saved_at && data.alertEvaluationBlocked));
      }),
    ]);
  }, []);

  useEffect(() => {
    void refreshAlertsState();
  }, [refreshAlertsState]);

  const handleUsageReady = useCallback((handle: UsageSectionHandle) => {
    usageRef.current = handle;
    setCardsForAlerts(handle.getCards());
  }, []);

  function selectTab(tab: MobileNavTab) {
    setMobileTab(tab);
    window.scrollTo(0, 0);
  }

  function openFullHome() {
    usageRef.current?.resetHome();
    setManualOpen(false);
    setMonthMovedNotice(null);
    setSavedOtherMonth(null);
    setSmsNotice("");
    selectTab("home");
  }

  const showChatPanel = mobileTab === "home" && manualOpen && (messages.length > 0 || sending);

  useEffect(() => {
    const el = chatScrollRef.current;
    if (!el) return;
    if (messages.length <= prevMessageCount.current) return;
    prevMessageCount.current = messages.length;
    el.scrollTop = el.scrollHeight;
  }, [messages, sending]);

  async function handleLogout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    window.location.href = "/login";
  }

  async function handleSend(e?: React.FormEvent) {
    e?.preventDefault();
    const text = input.trim();
    if (!text || sending) return;

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: text,
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setSending(true);

    const sortMode = usageRef.current?.getSortMode() ?? "date";
    const cardId = usageRef.current?.getCardIdForSave() ?? null;
    const statsQuery = usageRef.current?.getStatsQuery();
    if (cardId) usageRef.current?.persistSaveCardId(cardId);

    try {
      const res = await fetch("/api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: nextMessages.map((m) => ({
            role: m.role,
            content: m.content,
          })),
          sortMode,
          cardId,
          statsQuery,
        }),
      });

      const data = (await res.json()) as {
        reply?: string;
        error?: string;
        expenseSaved?: boolean;
        extracted?: { date?: string };
      };

      if (!res.ok) {
        setMessages((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            role: "assistant",
            content:
              data.error ??
              "응답을 받지 못했습니다. 입력 내용을 확인한 뒤 다시 기록해 주세요.",
          },
        ]);
      } else {
        setInput("");
        setMessages((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            role: "assistant",
            content: data.reply ?? "답변을 생성하지 못했습니다.",
            savedSuccess: Boolean(data.expenseSaved),
          },
        ]);

        if (data.expenseSaved && data.extracted?.date) {
          const savedVm = viewMonthFromExpenseDate(data.extracted.date);
          if (savedVm) {
            setSavedOtherMonth(savedVm);
          }
          usageRef.current?.reload();
          void refreshAlertsState();
          const hint = usageRef.current?.getFilterMismatchHint(cardId);
          if (hint) {
            setMessages((prev) => [
              ...prev,
              {
                id: crypto.randomUUID(),
                role: "assistant",
                content: hint,
              },
            ]);
          }
        }
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content:
            "연결에 실패했습니다. 입력 내용을 유지했으니 다시 기록해 주세요.",
        },
      ]);
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  }

  function handleCardSmsSaved(
    date: string,
    savedCardId?: string | null,
  ) {
    const savedVm = viewMonthFromExpenseDate(date);
    if (savedVm) {
      setSavedOtherMonth(savedVm);
    }
    if (savedCardId) {
      usageRef.current?.persistSaveCardId(savedCardId);
    }
    usageRef.current?.reload();
    void refreshAlertsState();
    const hint = usageRef.current?.getFilterMismatchHint(savedCardId);
    const notice = hint
      ? `카드 승인 문자를 지출로 저장했습니다. ${hint}`
      : "카드 승인 문자를 지출로 저장했습니다.";
    setSmsNotice(notice);
    setMessages((prev) => [
      ...prev,
      { id: crypto.randomUUID(), role: "assistant", content: notice, savedSuccess: true },
    ]);
  }

  return (
    <div className="flex min-h-[100dvh] min-w-0 flex-col bg-brand-page-bg">
      <header className="shrink-0 border-b border-brand-border bg-brand-surface px-4 py-2.5">
        <div className="mx-auto flex max-w-6xl min-w-0 items-center gap-2">
          <h1 className="min-w-0 flex-1 text-[1.125rem] font-bold leading-none tracking-tight min-[360px]:text-[1.25rem] sm:text-[1.375rem]">
            <button
              type="button"
              onClick={openFullHome}
              aria-label="유니더노트 전체 홈"
              className="inline-flex min-h-11 items-center gap-2 rounded-md hover:text-brand-green"
            >
              <span className="h-3 w-3 rounded-[3px] bg-brand-green" aria-hidden />
              유니더노트
            </button>
          </h1>
          <button
            type="button"
            onClick={() => setInboxOpen(true)}
            className="relative flex min-h-11 min-w-11 items-center justify-center rounded-[10px] text-brand-ink hover:bg-brand-user-bubble"
            aria-label={
              unreadAlerts > 0
                ? `알림함, 읽지 않음 ${unreadAlerts}건`
                : "알림함"
            }
          >
            <BellIcon />
            {unreadAlerts > 0 ? (
              <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-green px-1 text-[10px] font-bold text-white">
                {unreadAlerts > 9 ? "9+" : unreadAlerts}
              </span>
            ) : null}
          </button>
          <div className="hidden lg:block">
            <LogoutButton />
          </div>
        </div>
        <nav
          className="mx-auto mt-2 hidden max-w-6xl gap-1 border-t border-brand-border pt-2 lg:flex"
          aria-label="데스크톱 메뉴"
        >
          {(
            [
              ["home", "홈"],
              ["query", "조회"],
              ["all", "전체"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => selectTab(id)}
              aria-current={mobileTab === id ? "page" : undefined}
              className={`min-h-11 rounded-[10px] px-4 text-sm font-semibold ${
                mobileTab === id
                  ? "bg-brand-green text-white"
                  : "text-brand-muted hover:bg-brand-user-bubble"
              }`}
            >
              {label}
            </button>
          ))}
        </nav>
      </header>

      {monthMovedNotice && (
        <p
          className="border-b border-brand-border bg-brand-surface px-4 py-2 text-center text-sm text-brand-ink"
          role="status"
        >
          {formatMonthLabel(monthMovedNotice)} 내역으로 이동했습니다.
        </p>
      )}

      {alertEvaluationBlocked ? (
        <div className="border-b border-brand-border bg-brand-surface px-4 py-2">
          <div className="mx-auto max-w-6xl">
            <SpendingAlertDateWarning />
          </div>
        </div>
      ) : null}

      <div className="mx-auto flex w-full max-w-6xl min-w-0 flex-1 flex-col lg:min-h-0 lg:flex-row lg:overflow-hidden">
        <aside
          className={`w-full shrink-0 border-b border-brand-border lg:overflow-y-auto lg:border-b-0 lg:border-r ${
            showChatPanel ? "lg:w-[min(440px,42%)]" : "lg:flex-1 lg:border-r-0"
          }`}
          aria-label="월별 사용내역"
        >
          <ExpenseUsageSection
            savedOtherMonth={savedOtherMonth}
            onSavedOtherMonthChange={setSavedOtherMonth}
            onMonthMovedNotice={setMonthMovedNotice}
            onReady={handleUsageReady}
            mobileTab={mobileTab}
            onOpenQueryTab={() => selectTab("query")}
            onAlertsRefresh={refreshAlertsState}
            onOpenAlertSettings={() => setAlertSettingsOpen(true)}
            onOpenInbox={() => setInboxOpen(true)}
            onLogout={() => void handleLogout()}
            recordInput={({ cards, saveCardId, onSaveCardIdChange }) => (
              <ExpenseRecordInput
                input={input}
                sending={sending}
                onInputChange={setInput}
                onSubmit={handleSend}
                manualOpen={manualOpen}
                onToggleManual={() => setManualOpen((open) => !open)}
                smsNotice={smsNotice}
                onOpenCardSms={() => {
                  setSmsNotice("");
                  setCardSmsOpen(true);
                }}
                inputRef={inputRef}
                cards={cards}
                saveCardId={saveCardId}
                onSaveCardIdChange={onSaveCardIdChange}
              />
            )}
          />
        </aside>

        {showChatPanel ? (
          <section
            className="flex min-h-0 min-w-0 flex-1 flex-col bg-brand-surface lg:min-h-0"
            aria-label="기록 대화"
          >
            <div
              ref={chatScrollRef}
              className="max-h-[min(40vh,360px)] flex-1 overflow-y-auto px-3 py-3 sm:px-4 lg:max-h-none lg:py-4"
              role="log"
              aria-live="polite"
            >
              <div className="mx-auto flex w-full max-w-xl min-w-0 flex-col gap-2">
                {messages.map((msg) => {
                  const isUser = msg.role === "user";
                  return (
                    <div
                      key={msg.id}
                      className={`flex ${isUser ? "justify-end" : "justify-start"}`}
                    >
                      <div
                        className={`max-w-[90%] min-w-0 whitespace-pre-wrap rounded-[12px] text-base leading-relaxed ${
                          isUser
                            ? "rounded-br-[4px] bg-brand-user-bubble px-3.5 py-2.5 text-brand-ink"
                            : "rounded-bl-[4px] bg-brand-bot-bubble px-3.5 py-2.5 text-brand-ink"
                        }`}
                      >
                        {msg.savedSuccess ? (
                          <p className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-brand-green">
                            <span
                              aria-hidden
                              className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-brand-green text-[10px] text-white"
                            >
                              ✓
                            </span>
                            저장되었습니다
                          </p>
                        ) : null}
                        {msg.content}
                      </div>
                    </div>
                  );
                })}
                {sending ? (
                  <div className="flex justify-start">
                    <div className="rounded-[12px] rounded-bl-[4px] bg-brand-bot-bubble px-4 py-2.5 text-sm text-brand-muted">
                      기록 중…
                    </div>
                  </div>
                ) : null}
                <div ref={chatEndRef} className="h-1 shrink-0" aria-hidden />
              </div>
            </div>
          </section>
        ) : null}
      </div>

      <MobileBottomNav active={mobileTab} onChange={selectTab} />

      <CardSmsSheet
        open={cardSmsOpen}
        onClose={() => setCardSmsOpen(false)}
        getSortMode={() => usageRef.current?.getSortMode() ?? "date"}
        onSaved={(expense, date) => {
          handleCardSmsSaved(date, expense.card_id);
        }}
      />

      <SpendingAlertInboxSheet
        open={inboxOpen}
        onClose={() => setInboxOpen(false)}
        onUnreadChange={() => void refreshAlertsState()}
        alertEvaluationBlocked={alertEvaluationBlocked}
      />

      <SpendingAlertSettingsSheet
        open={alertSettingsOpen}
        onClose={() => setAlertSettingsOpen(false)}
        cards={cardsForAlerts}
        onSaved={() => void refreshAlertsState()}
      />
    </div>
  );
}