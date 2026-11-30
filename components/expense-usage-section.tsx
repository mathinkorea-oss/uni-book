"use client";

import {
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { DeleteExpenseDialog } from "@/components/delete-expense-dialog";
import { ExpandToggleButton } from "@/components/expand-toggle-button";
import { BackfillCategoriesSheet } from "@/components/backfill-categories-sheet";
import { CategoryManageSheet } from "@/components/category-manage-sheet";
import { ExpenseEditSheet } from "@/components/expense-edit-sheet";
import { AllMenuPanel } from "@/components/all-menu-panel";
import { ExpenseSummaryCard } from "@/components/expense-summary-card";
import { QuerySettingsForm } from "@/components/query-settings-form";
import { StatsTabPanel } from "@/components/stats-tab-panel";
import type { MobileNavTab } from "@/components/mobile-bottom-nav";
import type { PeriodPreset } from "@/lib/expense-period";
import {
  isSingleCalendarMonth,
  kstTodayYmd,
  kstViewMonth,
  resolvePeriodRange,
  type DateRange,
} from "@/lib/expense-period";
import {
  mergeCategoryOptions,
  resolveCategoryLabel,
  type UserCategoryRow,
} from "@/lib/user-categories";
import {
  buildReorderPayload,
  sortExpenses,
  type SortMode,
} from "@/lib/expense-sort";
import { expenseTextParts } from "@/lib/expense-parse";
import {
  formatDateWithWeekday,
  sumByWeekdayInMonth,
} from "@/lib/expense-date";
import {
  addMonths,
  formatMonthLabel,
  isSameMonth,
  monthDateRange,
  viewMonthFromExpenseDate,
  type ViewMonth,
} from "@/lib/month";
import {
  type CardFilter,
  getCardLabel,
  type UserCardRow,
} from "@/lib/cards";
import { defaultCardId } from "@/lib/user-cards-server";
import { EXPENSE_SELECT, type ExpenseRow, supabase } from "@/lib/supabase/client";
import {
  readUiPref,
  readUiPrefString,
  UI_PREF_KEYS,
  writeUiPref,
  writeUiPrefString,
} from "@/lib/ui-prefs";

const MOBILE_COLLAPSED = 3;
const EXPENSE_LIST_ID = "expense-usage-list";

export type UsageSectionHandle = {
  reload: () => Promise<void>;
  getSortMode: () => SortMode;
  getCardFilter: () => CardFilter;
  getCardIdForSave: () => string | null;
  getCards: () => UserCardRow[];
  persistSaveCardId: (cardId: string) => void;
  getFilterMismatchHint: (cardId: string | null | undefined) => string | null;
  getStatsQuery: () => {
    start: string;
    end: string;
    categoryCode: string | null;
  };
};

type Props = {
  savedOtherMonth: ViewMonth | null;
  onSavedOtherMonthChange: (vm: ViewMonth | null) => void;
  onMonthMovedNotice: (vm: ViewMonth) => void;
  onReady: (handle: UsageSectionHandle) => void;
  mobileTab: MobileNavTab;
  onOpenQueryTab: () => void;
  onAlertsRefresh?: () => void;
  onAlertEvaluationBlocked?: (blocked: boolean) => void;
  onOpenAlertSettings?: () => void;
  onOpenInbox?: () => void;
  onLogout?: () => void;
  recordInput?: (ctx: {
    cards: UserCardRow[];
    saveCardId: string;
    onSaveCardIdChange: (cardId: string) => void;
  }) => ReactNode;
};

function PencilIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M4 20h4l10-10-4-4L4 16v4zM14 6l4 4"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M4 7h16M9 7V5a1 1 0 011-1h4a1 1 0 011 1v2m-9 0l1 12a1 1 0 001 1h8a1 1 0 001-1l1-12"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CategoryBadge({
  label,
  needsReview,
}: {
  label: string;
  needsReview?: boolean | null;
}) {
  if (needsReview) {
    return (
      <span
        className="inline-flex rounded-md bg-brand-yellow px-1.5 py-0.5 text-xs font-medium text-brand-ink"
      >
        {label} · 확인
      </span>
    );
  }
  return (
    <span
      className="inline-flex rounded-md bg-[#e4f0e8] px-1.5 py-0.5 text-xs font-medium text-brand-green"
    >
      {label}
    </span>
  );
}

function SortableRow({
  entry,
  manualMode,
  filterActive,
  cardLabel,
  installmentMonths,
  categoryLabel,
  onEdit,
  onDelete,
  deleteConfirmOpen,
  onMoveUp,
  onMoveDown,
  disableUp,
  disableDown,
}: {
  entry: ExpenseRow;
  manualMode: boolean;
  filterActive: boolean;
  cardLabel: string;
  installmentMonths: number | null;
  categoryLabel: string;
  onEdit: () => void;
  onDelete: () => void;
  deleteConfirmOpen: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  disableUp: boolean;
  disableDown: boolean;
}) {
  const { main, note } = expenseTextParts(entry);
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: entry.id, disabled: !manualMode || filterActive });

  return (
    <li
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
      }}
      className={`w-full min-w-0 rounded-[12px] border border-brand-border bg-brand-surface px-3 py-2.5 ${
        isDragging ? "bg-brand-user-bubble ring-2 ring-brand-green" : ""
      }`}
    >
      <div className="flex items-start gap-2">
        {manualMode && !filterActive && (
          <button
            type="button"
            className="mt-0.5 flex h-10 w-8 shrink-0 cursor-grab touch-manipulation items-center justify-center rounded-md text-brand-muted active:cursor-grabbing"
            aria-label="순서 변경 핸들"
            {...attributes}
            {...listeners}
          >
            ≡
          </button>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="min-w-0 flex-1 text-[0.9375rem] font-medium leading-snug text-brand-ink sm:text-base">
              {main}
            </p>
            <p className="max-w-[45%] shrink-0 text-right font-mono text-[0.9375rem] font-bold tabular-nums leading-tight text-brand-ink sm:text-base">
              {new Intl.NumberFormat("ko-KR").format(entry.amount)}원
            </p>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <CategoryBadge
              label={categoryLabel}
              needsReview={entry.category_needs_review}
            />
            <p className="text-xs text-brand-muted sm:text-sm">
              {formatDateWithWeekday(entry.date)}
            </p>
            {cardLabel ? (
              <span className="text-xs text-brand-muted">{cardLabel}</span>
            ) : null}
            {installmentMonths ? (
              <span className="text-xs text-brand-muted">
                할부 {installmentMonths}개월
              </span>
            ) : null}
          </div>
          {note ? (
            <p className="mt-0.5 text-xs text-brand-muted sm:text-sm">{note}</p>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={onEdit}
            className="flex h-11 w-11 items-center justify-center rounded-[10px] text-brand-green hover:bg-brand-user-bubble"
            aria-label="사용내역 수정"
          >
            <PencilIcon />
          </button>
          <button
            type="button"
            onClick={onDelete}
            className={`flex h-11 w-11 items-center justify-center rounded-[10px] hover:bg-brand-user-bubble ${
              deleteConfirmOpen ? "text-[#b3261e]" : "text-brand-muted"
            }`}
            aria-label="사용내역 삭제"
          >
            <TrashIcon />
          </button>
        </div>
      </div>
      {manualMode && !filterActive && (
        <div className="mt-2 flex gap-2">
          <button
            type="button"
            disabled={disableUp}
            onClick={onMoveUp}
            className="flex-1 rounded-[8px] border border-brand-border py-1 text-xs disabled:opacity-40"
          >
            위로 이동
          </button>
          <button
            type="button"
            disabled={disableDown}
            onClick={onMoveDown}
            className="flex-1 rounded-[8px] border border-brand-border py-1 text-xs disabled:opacity-40"
          >
            아래로 이동
          </button>
        </div>
      )}
    </li>
  );
}

export function ExpenseUsageSection({
  savedOtherMonth,
  onSavedOtherMonthChange,
  onMonthMovedNotice,
  onReady,
  mobileTab,
  onOpenQueryTab,
  onAlertsRefresh,
  onAlertEvaluationBlocked,
  onOpenAlertSettings,
  onOpenInbox,
  onLogout,
  recordInput,
}: Props) {
  const [viewMonth, setViewMonth] = useState<ViewMonth | null>(null);
  const [entries, setEntries] = useState<ExpenseRow[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [sortMode, setSortMode] = useState<SortMode>("date");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [userCategories, setUserCategories] = useState<UserCategoryRow[]>([]);
  const [categoryManageOpen, setCategoryManageOpen] = useState(false);
  const [backfillOpen, setBackfillOpen] = useState(false);
  const [periodPreset, setPeriodPreset] = useState<PeriodPreset>("this_month");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [clientReady, setClientReady] = useState(false);
  const [cardFilter, setCardFilter] = useState<CardFilter>("all");
  const [cards, setCards] = useState<UserCardRow[]>([]);
  const [saveCardId, setSaveCardId] = useState<string>("");
  const [listExpanded, setListExpanded] = useState(false);
  const [editEntry, setEditEntry] = useState<ExpenseRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ExpenseRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteSuccessMsg, setDeleteSuccessMsg] = useState<string | null>(null);
  const [reorderError, setReorderError] = useState<string | null>(null);
  const [backfillMsg, setBackfillMsg] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [weekdayExpanded, setWeekdayExpanded] = useState(false);
  const [usageListVisible, setUsageListVisible] = useState(true);
  const [statsAiInput, setStatsAiInput] = useState("");
  const [statsAiMessages, setStatsAiMessages] = useState<
    { id: string; role: "user" | "assistant"; content: string }[]
  >([]);
  const [statsAiSending, setStatsAiSending] = useState(false);
  const listTopRef = useRef<HTMLDivElement>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 280, tolerance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const loadCategories = useCallback(async () => {
    const res = await fetch("/api/user-categories");
    const data = await res.json();
    if (data.categories) setUserCategories(data.categories as UserCategoryRow[]);
  }, []);

  const loadEntriesForRange = useCallback(async (range: DateRange) => {
    setLoadingList(true);
    setListError(null);
    const { data, error } = await supabase
      .from("expenses")
      .select(EXPENSE_SELECT)
      .gte("date", range.start)
      .lte("date", range.end);

    if (error) {
      setListError(
        error.message.includes("column")
          ? "DB 마이그레이션이 필요합니다. supabase/migrations SQL을 실행해 주세요."
          : "사용내역을 불러오지 못했습니다.",
      );
      setEntries([]);
    } else {
      setEntries(data ?? []);
    }
    setLoadingList(false);
  }, []);

  const periodResolved = useMemo(() => {
    if (!clientReady || !viewMonth) {
      return { range: null, error: null as string | null };
    }
    return resolvePeriodRange({
      preset: periodPreset,
      viewMonth,
      customStart,
      customEnd,
    });
  }, [clientReady, periodPreset, viewMonth, customStart, customEnd]);

  const dateRange = periodResolved.range;
  const periodError = periodResolved.error;

  const handleStatsAiAsk = useCallback(async () => {
    const text = statsAiInput.trim();
    if (!text || statsAiSending) return;
    if (!dateRange?.start || !dateRange?.end) {
      setStatsAiMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: "조회 기간이 없습니다. 조회 탭에서 기간을 설정해 주세요.",
        },
      ]);
      return;
    }

    const userMsg = {
      id: crypto.randomUUID(),
      role: "user" as const,
      content: text,
    };
    const nextMessages = [...statsAiMessages, userMsg];
    setStatsAiMessages(nextMessages);
    setStatsAiSending(true);

    const statsCardId =
      cardFilter === "all"
        ? null
        : cards.find((c) => c.code === cardFilter)?.id ?? null;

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
          cardId: statsCardId,
          statsQuery: {
            start: dateRange.start,
            end: dateRange.end,
            categoryCode: categoryFilter === "all" ? null : categoryFilter,
          },
        }),
      });
      const data = (await res.json()) as { reply?: string; error?: string };
      if (!res.ok) {
        setStatsAiMessages((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            role: "assistant",
            content:
              data.error ??
              "답변을 받지 못했습니다. 잠시 후 다시 질문해 주세요.",
          },
        ]);
      } else {
        setStatsAiInput("");
        setStatsAiMessages((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            role: "assistant",
            content: data.reply ?? "답변을 만들지 못했습니다.",
          },
        ]);
      }
    } catch {
      setStatsAiMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: "연결에 실패했습니다. 다시 질문해 주세요.",
        },
      ]);
    } finally {
      setStatsAiSending(false);
    }
  }, [
    statsAiInput,
    statsAiSending,
    statsAiMessages,
    dateRange,
    cardFilter,
    cards,
    sortMode,
    categoryFilter,
  ]);

  const triggerAlertEvaluate = useCallback(
    async (triggerDate?: string) => {
      try {
        const res = await fetch("/api/spending-alerts/evaluate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ triggerDate }),
        });
        const data = (await res.json()) as { alertEvaluationBlocked?: boolean };
        if (typeof data.alertEvaluationBlocked === "boolean") {
          onAlertEvaluationBlocked?.(data.alertEvaluationBlocked);
        }
        onAlertsRefresh?.();
      } catch {
        /* 알림 테이블 미적용 시 목록 갱신은 계속 */
      }
    },
    [onAlertsRefresh, onAlertEvaluationBlocked],
  );

  const reload = useCallback(async () => {
    if (dateRange) await loadEntriesForRange(dateRange);
    await triggerAlertEvaluate();
  }, [loadEntriesForRange, dateRange, triggerAlertEvaluate]);

  useEffect(() => {
    setClientReady(true);
    setViewMonth((prev) => prev ?? kstViewMonth());
    const today = kstTodayYmd();
    setCustomStart((s) => s || today);
    setCustomEnd((e) => e || today);
  }, []);

  useEffect(() => {
    void supabase.auth.getUser().then(({ data }) => {
      const id = data.user?.id ?? null;
      setUserId(id);
      if (id) {
        setWeekdayExpanded(
          readUiPref(id, UI_PREF_KEYS.weekdayExpanded, false),
        );
        setUsageListVisible(
          readUiPref(id, UI_PREF_KEYS.usageListVisible, true),
        );
      }
    });
  }, []);

  useEffect(() => {
    void fetch("/api/cards")
      .then((r) => r.json())
      .then((data: { cards?: UserCardRow[] }) => {
        setCards(data.cards ?? []);
      })
      .catch(() => {
        /* cards API unavailable before migration */
      });
    void loadCategories();
  }, [loadCategories]);

  const persistSaveCardId = useCallback(
    (cardId: string) => {
      setSaveCardId(cardId);
      writeUiPrefString(userId, UI_PREF_KEYS.lastSaveCardId, cardId);
    },
    [userId],
  );

  useEffect(() => {
    if (!cards.length) return;
    const last = readUiPrefString(userId, UI_PREF_KEYS.lastSaveCardId);
    const fallback =
      (last && cards.some((c) => c.id === last) ? last : null) ??
      defaultCardId(cards) ??
      cards[0]?.id ??
      "";
    setSaveCardId((prev) =>
      prev && cards.some((c) => c.id === prev) ? prev : fallback,
    );
  }, [cards, userId]);

  const getFilterMismatchHint = useCallback(
    (cardId: string | null | undefined): string | null => {
      if (!cardId) return null;
      const card = cards.find((c) => c.id === cardId);
      if (!card) return null;
      if (cardFilter !== "all" && card.code !== cardFilter) {
        return `저장한 카드는 ${card.display_name}입니다. 조회 설정에서 ‘${card.display_name}’ 또는 ‘전체 카드’로 바꾸면 방금 기록을 볼 수 있습니다.`;
      }
      return null;
    },
    [cardFilter, cards],
  );

  useEffect(() => {
    if (dateRange) void loadEntriesForRange(dateRange);
  }, [dateRange, loadEntriesForRange]);

  useEffect(() => {
    if (!dateRange || isSingleCalendarMonth(dateRange)) return;
    if (sortMode === "manual") {
      setSortMode("date");
      setListExpanded(false);
    }
  }, [dateRange, sortMode]);

  useEffect(() => {
    onReady({
      reload,
      getSortMode: () => sortMode,
      getCardFilter: () => cardFilter,
      getCardIdForSave: () => saveCardId || null,
      getCards: () => cards,
      persistSaveCardId,
      getFilterMismatchHint,
      getStatsQuery: () => ({
        start: dateRange?.start ?? "",
        end: dateRange?.end ?? "",
        categoryCode: categoryFilter === "all" ? null : categoryFilter,
      }),
    });
  }, [
    onReady,
    reload,
    sortMode,
    cardFilter,
    cards,
    saveCardId,
    persistSaveCardId,
    getFilterMismatchHint,
    dateRange,
    categoryFilter,
  ]);

  const cardFiltered = useMemo(() => {
    if (cardFilter === "all") return entries;
    const card = cards.find((c) => c.code === cardFilter);
    if (!card) return entries;
    return entries.filter((e) => e.card_id === card.id);
  }, [entries, cardFilter, cards]);

  const sorted = useMemo(
    () => sortExpenses(cardFiltered, sortMode),
    [cardFiltered, sortMode],
  );

  const filterCategoryOptions = useMemo(() => {
    const codes = entries.map((e) => e.category_code ?? "other");
    return mergeCategoryOptions(userCategories, codes);
  }, [userCategories, entries]);

  const filtered = useMemo(() => {
    if (categoryFilter === "all") return sorted;
    return sorted.filter((e) => (e.category_code ?? "other") === categoryFilter);
  }, [sorted, categoryFilter]);

  const manualSortAllowed = Boolean(
    dateRange && isSingleCalendarMonth(dateRange),
  );

  const listFilterActive =
    categoryFilter !== "all" || cardFilter !== "all";

  const monthTotal = cardFiltered.reduce((s, e) => s + e.amount, 0);
  const filteredTotal = filtered.reduce((s, e) => s + e.amount, 0);

  const weekdaySource = categoryFilter === "all" ? cardFiltered : filtered;
  const weekdaySums = useMemo(
    () => sumByWeekdayInMonth(weekdaySource),
    [weekdaySource],
  );

  const querySettingsSummary = useMemo(() => {
    let periodPart: string;
    switch (periodPreset) {
      case "this_month":
        periodPart = "이번 달";
        break;
      case "last_month":
        periodPart = "지난달";
        break;
      case "last_3_months":
        periodPart = "최근 3개월";
        break;
      case "month":
        periodPart = viewMonth ? formatMonthLabel(viewMonth) : "월별";
        break;
      case "custom":
        periodPart = "직접 선택";
        break;
      default:
        periodPart = "이번 달";
    }
    const cardPart =
      cardFilter === "all"
        ? "전체 카드"
        : (cards.find((c) => c.code === cardFilter)?.display_name ?? "카드");
    const categoryPart =
      categoryFilter === "all"
        ? "전체 분류"
        : resolveCategoryLabel(categoryFilter, filterCategoryOptions);
    return `${periodPart} · ${cardPart} · ${categoryPart}`;
  }, [
    periodPreset,
    viewMonth,
    cardFilter,
    cards,
    categoryFilter,
    filterCategoryOptions,
  ]);

  const showFullList =
    sortMode === "manual" ||
    listExpanded ||
    filtered.length <= MOBILE_COLLAPSED;

  const displayList = useMemo(() => {
    if (showFullList) return filtered;
    return filtered.slice(0, MOBILE_COLLAPSED);
  }, [filtered, showFullList]);

  const showExpandToggle =
    usageListVisible &&
    sortMode !== "manual" &&
    filtered.length > MOBILE_COLLAPSED;

  const setWeekdayExpandedPersist = useCallback(
    (expanded: boolean) => {
      setWeekdayExpanded(expanded);
      writeUiPref(userId, UI_PREF_KEYS.weekdayExpanded, expanded);
    },
    [userId],
  );

  const toggleUsageListVisible = useCallback(() => {
    if (sortMode === "manual") return;
    setUsageListVisible((prev) => {
      const next = !prev;
      if (next) setListExpanded(false);
      writeUiPref(userId, UI_PREF_KEYS.usageListVisible, next);
      return next;
    });
  }, [userId, sortMode]);

  function toggleListExpanded() {
    if (sortMode === "manual") return;
    setListExpanded((prev) => {
      const next = !prev;
      if (prev) {
        requestAnimationFrame(() => {
          listTopRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "start",
          });
        });
      }
      return next;
    });
  }

  function goToMonth(vm: ViewMonth) {
    setViewMonth(vm);
    setListExpanded(false);
    onSavedOtherMonthChange(null);
  }

  async function persistOrder(ordered: ExpenseRow[]) {
    const payload = buildReorderPayload(ordered);
    const prev = [...entries];
    setEntries(ordered);
    setReorderError(null);
    const res = await fetch("/api/expenses/reorder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items: payload }),
    });
    if (!res.ok) {
      setEntries(prev);
      setReorderError("순서를 저장하지 못했습니다. 이전 순서로 복원했습니다.");
    }
  }

  async function ensureManualSortInitialized() {
    const ordered = sortExpenses(entries, "date");
    const withOrder = ordered.map((row, i) => ({ ...row, sort_order: i }));
    setEntries(withOrder);
    await persistOrder(withOrder);
  }

  async function handleSortModeChange(mode: SortMode) {
    if (mode === "manual" && !manualSortAllowed) {
      setReorderError(
        "직접 정렬은 한 달 범위 조회에서만 사용할 수 있습니다.",
      );
      return;
    }
    if (mode === "manual") {
      setSortMode(mode);
      setUsageListVisible(true);
      writeUiPref(userId, UI_PREF_KEYS.usageListVisible, true);
      setListExpanded(true);
      if (entries.length && entries.some((e) => e.sort_order == null)) {
        await ensureManualSortInitialized();
      }
    } else {
      setSortMode(mode);
      setUsageListVisible(true);
      writeUiPref(userId, UI_PREF_KEYS.usageListVisible, true);
      setListExpanded(false);
    }
  }

  function handleDragEnd(event: DragEndEvent) {
    if (listFilterActive || sortMode !== "manual") return;
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = sorted.findIndex((e) => e.id === active.id);
    const newIndex = sorted.findIndex((e) => e.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    void persistOrder(arrayMove(sorted, oldIndex, newIndex));
  }

  function moveRow(id: string, dir: -1 | 1) {
    if (listFilterActive) return;
    const idx = sorted.findIndex((e) => e.id === id);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= sorted.length) return;
    void persistOrder(arrayMove(sorted, idx, target));
  }

  async function confirmDelete() {
    if (!deleteTarget || deleting) return;
    const targetId = deleteTarget.id;
    setDeleting(true);
    setDeleteError(null);
    setDeleteSuccessMsg(null);
    try {
      const res = await fetch(`/api/expenses/${targetId}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { deleted?: boolean; error?: string };
      if (!res.ok || !data.deleted) {
        setDeleteError(
          data.error ??
            "삭제에 실패했습니다. 네트워크를 확인한 뒤 다시 시도해 주세요.",
        );
        return;
      }
      setDeleteTarget(null);
      setDeleteSuccessMsg("삭제되었습니다.");
      if (editEntry?.id === targetId) setEditEntry(null);
      await reload();
    } catch {
      setDeleteError(
        "삭제에 실패했습니다. 네트워크를 확인한 뒤 다시 시도해 주세요.",
      );
    } finally {
      setDeleting(false);
    }
  }

  function openBackfill() {
    setBackfillMsg(null);
    if (!dateRange) {
      setBackfillMsg(periodError ?? "조회 기간을 먼저 선택해 주세요.");
      return;
    }
    setBackfillOpen(true);
  }

  if (!viewMonth || !dateRange) {
    return (
      <div className="bg-brand-saved-bg px-4 py-4 text-sm text-brand-muted">
        {periodError ?? "불러오는 중…"}
      </div>
    );
  }

  const cardFilterLabel =
    cardFilter === "all"
      ? "전체 카드"
      : (cards.find((c) => c.code === cardFilter)?.display_name ?? "카드");
  const categoryFilterLabel =
    categoryFilter === "all"
      ? "전체 분류"
      : resolveCategoryLabel(categoryFilter, filterCategoryOptions);

  const queryFormHandlers = {
    periodPreset,
    viewMonth,
    dateRange,
    customStart,
    customEnd,
    periodError,
    onPresetChange: (next: PeriodPreset) => {
      setPeriodPreset(next);
      if (next === "this_month") setViewMonth(kstViewMonth());
      if (next === "last_month") setViewMonth(addMonths(kstViewMonth(), -1));
      setListExpanded(false);
    },
    onViewMonthChange: (vm: ViewMonth) => {
      goToMonth(vm);
      if (periodPreset !== "month") setPeriodPreset("month");
    },
    onCustomStartChange: setCustomStart,
    onCustomEndChange: setCustomEnd,
    cards,
    cardFilter,
    onCardFilterChange: (next: CardFilter) => {
      setCardFilter(next);
      setListExpanded(false);
    },
    sortMode,
    manualSortAllowed,
    onSortModeChange: handleSortModeChange,
    categoryFilter,
    onCategoryFilterChange: (code: string) => {
      setCategoryFilter(code);
      setListExpanded(false);
    },
    filterCategoryOptions,
    listFilterActive,
  };

  return (
    <div className="bg-brand-saved-bg px-4 py-4 pb-[calc(4.25rem+env(safe-area-inset-bottom,0px))] sm:px-5 lg:px-6 lg:pb-5">
      <div className="mx-auto w-full min-w-0 max-w-xl">
        {mobileTab === "home" ? (
          <>
            {loadingList && !listError ? (
              <p className="mb-3 text-base text-brand-muted" role="status">
                사용내역을 불러오는 중…
              </p>
            ) : null}

            {!loadingList && !listError ? (
              <ExpenseSummaryCard
                periodPreset={periodPreset}
                range={dateRange}
                monthTotal={monthTotal}
                entryCount={cardFiltered.length}
                categoryFilter={categoryFilter}
                filteredTotal={filteredTotal}
                filteredCount={filtered.length}
              />
            ) : null}

            <button
              type="button"
              onClick={onOpenQueryTab}
              className="mb-3 flex min-h-11 w-full min-w-0 items-center justify-between gap-2 rounded-[10px] border border-brand-border bg-brand-surface px-3 text-left"
              aria-label="조회 설정 열기"
            >
              <span className="truncate text-base text-brand-muted">
                {querySettingsSummary}
              </span>
              <span className="shrink-0 text-base font-semibold text-brand-green">
                조회
              </span>
            </button>

            {recordInput?.({
              cards,
              saveCardId,
              onSaveCardIdChange: persistSaveCardId,
            })}

            {savedOtherMonth && !isSameMonth(savedOtherMonth, viewMonth) ? (
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-brand-border bg-brand-surface px-3 py-2 text-sm">
                <span>{formatMonthLabel(savedOtherMonth)}에 저장했습니다.</span>
                <button
                  type="button"
                  onClick={() => goToMonth(savedOtherMonth)}
                  className="rounded-[10px] bg-brand-green px-3 py-1.5 text-white"
                >
                  그 달 보기
                </button>
              </div>
            ) : null}
          </>
        ) : null}

        {mobileTab === "query" ? (
          <>
            <h2 className="mb-3 text-lg font-bold text-brand-ink">조회</h2>
            <QuerySettingsForm {...queryFormHandlers} />
          </>
        ) : null}

        {mobileTab === "stats" && !loadingList && !listError ? (
          <StatsTabPanel
            querySummary={querySettingsSummary}
            range={dateRange}
            entries={cardFiltered}
            cards={cards}
            cardFiltered={cardFiltered}
            categoryFilter={categoryFilter}
            cardFilterLabel={cardFilterLabel}
            categoryFilterLabel={categoryFilterLabel}
            filteredTotal={filteredTotal}
            cardTotal={monthTotal}
            weekdaySums={weekdaySums}
            weekdayExpanded={weekdayExpanded}
            onWeekdayExpandedChange={setWeekdayExpandedPersist}
            filterCategoryOptions={filterCategoryOptions}
            statsAiMessages={statsAiMessages}
            statsAiInput={statsAiInput}
            statsAiSending={statsAiSending}
            onStatsAiInputChange={setStatsAiInput}
            onStatsAiAsk={() => void handleStatsAiAsk()}
          />
        ) : null}

        {mobileTab === "stats" && loadingList ? (
          <p className="text-brand-muted">통계를 불러오는 중…</p>
        ) : null}

        {mobileTab === "all" ? (
          <AllMenuPanel
            onOpenAlertSettings={() => onOpenAlertSettings?.()}
            onOpenInbox={() => onOpenInbox?.()}
            onOpenCategoryManage={() => setCategoryManageOpen(true)}
            onAutoClassify={() => openBackfill()}
            onLogout={() => onLogout?.()}
          />
        ) : null}

        {reorderError ? (
          <p className="mb-2 text-sm text-[#b3261e]" role="alert">
            {reorderError}
          </p>
        ) : null}
        {backfillMsg ? (
          <p className="mb-2 text-sm text-brand-muted" role="status">
            {backfillMsg}
          </p>
        ) : null}
        {deleteSuccessMsg ? (
          <p
            className="mb-2 text-sm font-medium text-brand-green"
            role="status"
          >
            {deleteSuccessMsg}
          </p>
        ) : null}
        {deleteError ? (
          <p className="mb-2 text-sm text-[#b3261e]" role="alert">
            {deleteError}
          </p>
        ) : null}

        {mobileTab === "home" ? (
          <>
            <div className="mb-1 flex min-w-0 items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-brand-ink">
                  최근 사용내역
                </h3>
                <p className="text-sm text-brand-muted">
                  {loadingList ? "…" : `${filtered.length}건`}
                </p>
              </div>
              {sortMode !== "manual" ? (
                <ExpandToggleButton
                  expanded={usageListVisible}
                  onToggle={toggleUsageListVisible}
                  controlsId={EXPENSE_LIST_ID}
                />
              ) : null}
            </div>

            {sortMode === "manual" ? (
              <p className="mb-2 text-sm leading-relaxed text-brand-muted">
                직접 정렬 중에는 목록을 숨길 수 없어요. 날짜순으로 바꾸면 다시
                접을 수 있습니다.
              </p>
            ) : null}

            {usageListVisible && loadingList ? (
              <p className="text-sm text-brand-muted">불러오는 중…</p>
            ) : usageListVisible && listError ? (
              <p className="text-sm text-[#b3261e]">{listError}</p>
            ) : usageListVisible && filtered.length === 0 ? (
              <p className="text-sm text-brand-muted">
                아직 기록이 없어요. 첫 사용내역을 남겨보세요.
              </p>
            ) : null}

            <div id={EXPENSE_LIST_ID} ref={listTopRef}>
              {usageListVisible &&
              !loadingList &&
              !listError &&
              filtered.length > 0 ? (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={displayList.map((e) => e.id)}
              strategy={verticalListSortingStrategy}
            >
              <ul className="flex flex-col gap-1.5">
              {displayList.map((entry) => (
                <SortableRow
                  key={entry.id}
                  entry={entry}
                  categoryLabel={resolveCategoryLabel(
                    entry.category_code,
                    filterCategoryOptions,
                  )}
                  manualMode={sortMode === "manual"}
                  filterActive={listFilterActive}
                  cardLabel={getCardLabel(cards, entry.card_id)}
                  installmentMonths={entry.installment_months ?? null}
                  onEdit={() => {
                    setDeleteError(null);
                    setEditEntry(entry);
                  }}
                  onDelete={() => {
                    setDeleteError(null);
                    setDeleteSuccessMsg(null);
                    setDeleteTarget(entry);
                  }}
                  deleteConfirmOpen={deleteTarget?.id === entry.id}
                  onMoveUp={() => moveRow(entry.id, -1)}
                  onMoveDown={() => moveRow(entry.id, 1)}
                  disableUp={sorted.findIndex((e) => e.id === entry.id) === 0}
                  disableDown={
                    sorted.findIndex((e) => e.id === entry.id) ===
                    sorted.length - 1
                  }
                />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
              ) : null}
            </div>

            {showExpandToggle ? (
              <button
                type="button"
                onClick={toggleListExpanded}
                aria-expanded={listExpanded}
                aria-controls={EXPENSE_LIST_ID}
                className="mt-2 min-h-11 w-full rounded-[10px] border border-brand-border bg-brand-surface py-2 text-base font-semibold text-brand-green"
              >
                {listExpanded
                  ? "접기 · 3건만 보기"
                  : `전체 내역 보기 · ${filtered.length}건`}
              </button>
            ) : null}
          </>
        ) : null}
      </div>

      <DeleteExpenseDialog
        entry={deleteTarget}
        open={Boolean(deleteTarget)}
        deleting={deleting}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        onConfirm={() => void confirmDelete()}
      />

      <CategoryManageSheet
        open={categoryManageOpen}
        onClose={() => setCategoryManageOpen(false)}
        onUpdated={() => void loadCategories()}
      />

      <BackfillCategoriesSheet
        open={backfillOpen}
        onClose={() => setBackfillOpen(false)}
        range={dateRange}
        cardFilter={cardFilter}
        cards={cards}
        onDone={(msg) => {
          setBackfillMsg(msg);
          void reload();
        }}
      />

      <ExpenseEditSheet
        entry={editEntry}
        cards={cards}
        categoryOptions={filterCategoryOptions}
        open={Boolean(editEntry)}
        onClose={() => setEditEntry(null)}
        onSaved={(expense, previousDate) => {
          if (expense.card_id) persistSaveCardId(expense.card_id);
          const prevVm = viewMonthFromExpenseDate(previousDate);
          const nextVm = viewMonthFromExpenseDate(expense.date);
          if (nextVm && prevVm && !isSameMonth(prevVm, nextVm)) {
            onMonthMovedNotice(nextVm);
            goToMonth(nextVm);
          } else {
            void reload();
          }
          void triggerAlertEvaluate(expense.date);
        }}
      />
    </div>
  );
}
