"use client";

import { useRef, type FormEvent, type KeyboardEvent } from "react";

function ClipboardIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden
      className="shrink-0"
    >
      <path
        d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

import type { UserCardRow } from "@/lib/cards";

type Props = {
  manualOpen: boolean;
  onToggleManual: () => void;
  smsNotice: string;
  input: string;
  sending: boolean;
  onInputChange: (value: string) => void;
  onSubmit: (e?: FormEvent) => void;
  onOpenCardSms: () => void;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  cards?: UserCardRow[];
  saveCardId?: string;
  onSaveCardIdChange?: (cardId: string) => void;
};

export function ExpenseRecordInput({
  manualOpen,
  onToggleManual,
  smsNotice,
  input,
  sending,
  onInputChange,
  onSubmit,
  onOpenCardSms,
  inputRef,
  cards = [],
  saveCardId = "",
  onSaveCardIdChange,
}: Props) {
  const composingRef = useRef(false);
  const localRef = useRef<HTMLInputElement>(null);
  const ref = inputRef ?? localRef;

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter") return;
    if (composingRef.current || e.nativeEvent.isComposing) return;
    e.preventDefault();
    void onSubmit();
  }

  return (
    <div className="mb-4 rounded-[12px] border border-brand-border bg-brand-surface px-3 py-3">
      <button
        type="button"
        onClick={onOpenCardSms}
        className="mb-2 flex h-12 w-full min-h-12 items-center justify-center gap-2 rounded-[12px] bg-brand-green text-base font-medium text-white transition-colors hover:bg-brand-green-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/30 active:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <ClipboardIcon />
        카드 문자 붙여넣기
      </button>

      <button
        type="button"
        aria-expanded={manualOpen}
        aria-controls="manual-expense-fields"
        onClick={onToggleManual}
        className="flex min-h-11 w-full items-center justify-between rounded-[10px] border border-brand-border px-3 text-sm font-semibold text-brand-ink"
      >
        지출 직접 입력
        <span aria-hidden>{manualOpen ? "−" : "+"}</span>
      </button>
      {!manualOpen && smsNotice ? (
        <p role="status" className="mt-2 text-sm text-brand-green">{smsNotice}</p>
      ) : null}
      <div id="manual-expense-fields" hidden={!manualOpen} className="mt-3">
        {cards.length > 0 ? (
          <label className="mb-2 flex flex-col gap-1 text-sm text-brand-muted">
            저장할 카드
            <select
              value={saveCardId}
              onChange={(e) => onSaveCardIdChange?.(e.target.value)}
              className="h-11 rounded-[10px] border border-brand-border bg-brand-surface px-3 text-base text-brand-ink"
              aria-label="저장할 카드 선택"
            >
              {cards.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.display_name}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void onSubmit(e);
          }}
          className="flex min-w-0 items-center gap-2"
        >
          <input
            id="expense-record-input"
            ref={ref}
            type="text"
            enterKeyHint="send"
            value={input}
            onChange={(e) => onInputChange(e.target.value)}
            onKeyDown={handleKeyDown}
            onCompositionStart={() => {
              composingRef.current = true;
            }}
            onCompositionEnd={() => {
              composingRef.current = false;
            }}
            onFocus={() => {
              window.setTimeout(() => {
                ref.current?.scrollIntoView({
                  block: "nearest",
                  behavior: "smooth",
                });
              }, 280);
            }}
            disabled={sending}
            placeholder="언제, 어디서, 얼마?"
            aria-label="사용내역 직접 입력"
            autoComplete="off"
            className="box-border h-12 min-h-12 max-h-12 min-w-0 flex-1 overflow-x-auto rounded-[12px] border border-brand-border bg-brand-surface px-3 text-base leading-normal text-brand-ink outline-none placeholder:text-[#5c6560] focus:border-brand-green focus:ring-2 focus:ring-brand-green/20 disabled:opacity-70"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="box-border inline-flex h-12 min-h-12 shrink-0 items-center justify-center whitespace-nowrap rounded-[12px] bg-brand-green px-4 text-base font-medium text-white hover:bg-brand-green-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/30 active:opacity-90 disabled:cursor-not-allowed disabled:bg-[#a8c4b4]"
          >
            {sending ? "기록 중…" : "기록하기"}
          </button>
        </form>
      </div>
    </div>
  );
}
