"use client";

import type { FormEvent, KeyboardEvent } from "react";
import { useRef } from "react";

type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
};

type Props = {
  analysisBasis: string;
  messages: Message[];
  input: string;
  sending: boolean;
  onInputChange: (value: string) => void;
  onAsk: () => void;
};

export function StatsAiAskPanel({
  analysisBasis,
  messages,
  input,
  sending,
  onInputChange,
  onAsk,
}: Props) {
  const composingRef = useRef(false);

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter") return;
    if (composingRef.current || e.nativeEvent.isComposing) return;
    e.preventDefault();
    void onAsk();
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void onAsk();
  }

  return (
    <section
      className="mt-4 rounded-[12px] border border-brand-border bg-brand-surface px-3 py-3"
      aria-labelledby="stats-ai-heading"
    >
      <h3 id="stats-ai-heading" className="text-base font-semibold text-brand-ink">
        AI 통계
      </h3>
      <p className="mt-1 text-sm leading-relaxed text-brand-muted">
        아래 질문은{" "}
        <strong className="font-medium text-brand-ink">조회 탭에서 설정한 기간·카드·분류</strong>
        와 같은 범위의 저장 지출만 분석합니다. 홈 입력칸은 지출 <em>기록</em>용입니다.
      </p>
      <p
        className="mt-2 rounded-[10px] bg-brand-saved-bg px-2.5 py-2 text-xs leading-relaxed text-brand-muted"
        role="note"
      >
        분석 기준: {analysisBasis}
      </p>

      {messages.length > 0 ? (
        <ul className="mt-3 max-h-48 space-y-2 overflow-y-auto border-t border-brand-border pt-3">
          {messages.map((m) => (
            <li
              key={m.id}
              className={`rounded-[10px] px-2.5 py-2 text-sm leading-relaxed ${
                m.role === "user"
                  ? "bg-brand-user-bubble text-brand-ink"
                  : "bg-brand-bot-bubble text-brand-ink"
              }`}
            >
              {m.content}
            </li>
          ))}
        </ul>
      ) : null}

      <form onSubmit={handleSubmit} className="mt-3 flex min-w-0 flex-col gap-2">
        <label className="text-sm text-brand-muted" htmlFor="stats-ai-question">
          통계 질문
        </label>
        <div className="flex min-w-0 items-center gap-2">
          <input
            id="stats-ai-question"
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
            disabled={sending}
            placeholder="예: 가장 많이 쓴 분류는?"
            autoComplete="off"
            className="box-border h-11 min-h-11 min-w-0 flex-1 rounded-[10px] border border-brand-border bg-brand-surface px-3 text-base text-brand-ink outline-none placeholder:text-[#5c6560] focus:border-brand-green focus:ring-2 focus:ring-brand-green/20 disabled:opacity-70"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="box-border inline-flex h-11 min-h-11 shrink-0 items-center justify-center whitespace-nowrap rounded-[10px] border border-brand-green bg-brand-surface px-4 text-sm font-semibold text-brand-green hover:bg-brand-green/5 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {sending ? "답변 중…" : "질문하기"}
          </button>
        </div>
      </form>
    </section>
  );
}