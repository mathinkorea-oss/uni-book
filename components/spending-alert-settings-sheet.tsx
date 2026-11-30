"use client";

import { useEffect, useState } from "react";
import { formatWon } from "@/lib/expense-date";
import { SpendingAlertDateWarning } from "@/components/spending-alert-date-warning";
import { DEFAULT_ALERT_THRESHOLDS } from "@/lib/spending-alerts";
import type { UserCardRow } from "@/lib/cards";

type Settings = {
  day_enabled: boolean;
  day_threshold: number;
  week_enabled: boolean;
  week_threshold: number;
  month_enabled: boolean;
  month_threshold: number;
  card_scope: string;
  saved_at: string | null;
};

type Props = {
  open: boolean;
  onClose: () => void;
  cards: UserCardRow[];
  onSaved: () => void;
};

export function SpendingAlertSettingsSheet({
  open,
  onClose,
  cards,
  onSaved,
}: Props) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [alertEvaluationBlocked, setAlertEvaluationBlocked] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    setError(null);
    void fetch("/api/spending-alerts/settings")
      .then((r) => r.json())
      .then(
        (data: {
          settings?: Settings;
          error?: string;
          alertEvaluationBlocked?: boolean;
        }) => {
          if (data.settings) setSettings(data.settings);
          else setError(data.error ?? "설정을 불러오지 못했습니다.");
          setAlertEvaluationBlocked(Boolean(data.alertEvaluationBlocked));
        },
      )
      .catch(() => setError("설정을 불러오지 못했습니다."))
      .finally(() => setLoading(false));
  }, [open]);

  if (!open) return null;

  async function handleSave() {
    if (!settings || saving) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/spending-alerts/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...settings, save: true }),
      });
      const data = (await res.json()) as {
        error?: string;
        alertEvaluationBlocked?: boolean;
      };
      if (!res.ok) {
        setError(data.error ?? "저장에 실패했습니다.");
        return;
      }
      setAlertEvaluationBlocked(Boolean(data.alertEvaluationBlocked));
      onSaved();
      onClose();
    } catch {
      setError("저장에 실패했습니다.");
    } finally {
      setSaving(false);
    }
  }

  function patch<K extends keyof Settings>(key: K, value: Settings[K]) {
    setSettings((prev) => (prev ? { ...prev, [key]: value } : prev));
  }

  return (
    <div
      className="fixed inset-0 z-[85] flex items-end justify-center bg-black/40 lg:items-center"
      role="dialog"
      aria-modal
      aria-labelledby="spending-alert-settings-title"
    >
      <div className="flex max-h-[min(92dvh,640px)] w-full min-w-0 flex-col rounded-t-[16px] bg-brand-surface shadow-lg lg:max-w-lg lg:rounded-[16px]">
        <header className="flex items-center justify-between border-b border-brand-border px-4 py-3">
          <h2
            id="spending-alert-settings-title"
            className="text-lg font-bold text-brand-ink"
          >
            사용금액 알림
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-11 min-w-11 items-center justify-center text-brand-muted"
            aria-label="닫기"
          >
            ✕
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 text-sm leading-relaxed text-brand-ink">
          <p className="mb-3 text-brand-muted">
            앱 안에서 확인하는 알림입니다. 푸시·문자·이메일은 보내지 않습니다.
          </p>
          <p className="mb-4 rounded-[10px] bg-brand-saved-bg px-3 py-2 text-brand-muted">
            한국 시간 기준으로 하루(해당 날짜), 한 주(월요일~일요일), 한
            달(달력 월) 합계를 실제 저장된 지출·승인 총액(할부 1건 전액)으로
            계산합니다. 조회 화면의 기간·분류 필터와는 별개입니다.
          </p>

          {alertEvaluationBlocked && settings?.saved_at ? (
            <SpendingAlertDateWarning className="mb-4" />
          ) : null}

          {loading ? (
            <p className="text-brand-muted">불러오는 중…</p>
          ) : error && !settings ? (
            <p className="text-[#b3261e]" role="alert">
              {error}
            </p>
          ) : settings ? (
            <div className="space-y-4">
              <ThresholdRow
                label="하루"
                hint="해당 날짜의 사용금액이 기준 이상이면 알려 드립니다."
                example={`예: 오늘 ${formatWon(settings.day_threshold)} 이상이면 알림`}
                enabled={settings.day_enabled}
                threshold={settings.day_threshold}
                defaultThreshold={DEFAULT_ALERT_THRESHOLDS.day}
                onEnabledChange={(v) => patch("day_enabled", v)}
                onThresholdChange={(v) => patch("day_threshold", v)}
              />
              <ThresholdRow
                label="한 주"
                hint="한 주는 월요일부터 일요일까지입니다."
                example={`예: 이번 주 ${formatWon(settings.week_threshold)} 이상이면 알림`}
                enabled={settings.week_enabled}
                threshold={settings.week_threshold}
                defaultThreshold={DEFAULT_ALERT_THRESHOLDS.week}
                onEnabledChange={(v) => patch("week_enabled", v)}
                onThresholdChange={(v) => patch("week_threshold", v)}
              />
              <ThresholdRow
                label="한 달"
                hint="달력 기준 해당 월의 사용금액입니다."
                example={`예: 이번 달 ${formatWon(settings.month_threshold)} 이상이면 알림`}
                enabled={settings.month_enabled}
                threshold={settings.month_threshold}
                defaultThreshold={DEFAULT_ALERT_THRESHOLDS.month}
                onEnabledChange={(v) => patch("month_enabled", v)}
                onThresholdChange={(v) => patch("month_threshold", v)}
              />

              <label className="flex flex-col gap-1 text-sm text-brand-muted">
                알림 대상 카드
                <select
                  value={settings.card_scope}
                  onChange={(e) => patch("card_scope", e.target.value)}
                  className="h-11 rounded-[10px] border border-brand-border bg-brand-surface px-3 text-base text-brand-ink"
                >
                  <option value="all">전체 카드</option>
                  {cards.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.display_name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ) : null}

          {error && settings ? (
            <p className="mt-3 text-sm text-[#b3261e]" role="alert">
              {error}
            </p>
          ) : null}
        </div>

        <footer className="border-t border-brand-border px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            disabled={!settings || saving}
            onClick={() => void handleSave()}
            className="flex min-h-11 w-full items-center justify-center rounded-[12px] bg-brand-green text-base font-semibold text-white disabled:opacity-50"
          >
            {saving ? "저장 중…" : "설정 저장"}
          </button>
          <p className="mt-2 text-center text-xs text-brand-muted">
            저장하기 전까지 알림은 켜지지 않습니다.
          </p>
        </footer>
      </div>
    </div>
  );
}

function ThresholdRow({
  label,
  hint,
  example,
  enabled,
  threshold,
  defaultThreshold,
  onEnabledChange,
  onThresholdChange,
}: {
  label: string;
  hint: string;
  example: string;
  enabled: boolean;
  threshold: number;
  defaultThreshold: number;
  onEnabledChange: (v: boolean) => void;
  onThresholdChange: (v: number) => void;
}) {
  return (
    <div className="rounded-[12px] border border-brand-border px-3 py-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-base font-semibold text-brand-ink">{label}</p>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <span className="text-brand-muted">알림</span>
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => onEnabledChange(e.target.checked)}
            className="h-5 w-5 accent-brand-green"
          />
        </label>
      </div>
      <p className="mt-1 text-brand-muted">{hint}</p>
      <p className="mt-0.5 text-xs text-brand-muted">{example}</p>
      <label className="mt-2 flex flex-col gap-1 text-sm text-brand-muted">
        기준 금액 (원)
        <input
          type="number"
          inputMode="numeric"
          min={1}
          value={threshold || defaultThreshold}
          onChange={(e) =>
            onThresholdChange(Math.max(1, Number(e.target.value) || defaultThreshold))
          }
          className="h-11 rounded-[10px] border border-brand-border px-3 text-base text-brand-ink"
        />
      </label>
    </div>
  );
}