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
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from "react";
import { DeleteExpenseDialog } from "@/components/delete-expense-dialog";
import { ExpandToggleButton } from "@/components/expand-toggle-button";
import { BackfillCategoriesSheet } from "@/components/backfill-categories-sheet";
import { CategoryManageSheet } from "@/components/category-manage-sheet";
import { ExpenseEditSheet } from "@/components/expense-edit-sheet";
import { AllMenuPanel } from "@/components/all-menu-panel";
import { CardPeriodTotals } from "@/components/card-period-totals";
import { ExpenseSummaryCard } from "@/components/expense-summary-card";
import { QueryFilterButtons, QuerySettingsForm, type QueryField } from "@/components/query-settings-form";
import { StatsTabPanel } from "@/components/stats-tab-panel";
import type { MobileNavTab } from "@/components/mobile-bottom-nav";
import type { PeriodPreset } from "@/lib/expense-period";
import {
  isSingleCalendarMonth,
  kstTodayYmd,
  kstViewMonth,
  resolvePeriodRange,
  formatPeriodLabel,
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
  formatWon,
  sumByWeekdayInMonth,
} from "@/lib/expense-date";
import {
  addMonths,
  formatMonthLabel,
  isSameMonth,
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
const QUERY_PAGE_SIZE = 20;
const FETCH_PAGE_SIZE = 1000;
const EXPENSE_LIST_ID = "expense-usage-list";

type AmountRow = Pick<ExpenseRow, "amount" | "card_id">;

async function readExpensePages<T>(
  query: (offset: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
) {
  const rows: T[] = [];
  for (let offset = 0; ; offset += FETCH_PAGE_SIZE) {
    const { data, error } = await query(offset);
    if (error) throw new Error(error.message);
    if (data) rows.push(...data);
    if (!data || data.length < FETCH_PAGE_SIZE) return rows;
  }
}

export type UsageSectionHandle = {
  resetHome: () => void;
  reload: () => void;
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

type ExpenseListRowProps = {
  entry: ExpenseRow;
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
};

function SortableRow(props: ExpenseListRowProps) {
  const drag = useSortable({ id: props.entry.id });
  return <ExpenseListRow {...props} drag={drag} />;
}

function ExpenseListRow({
  entry,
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
  drag,
}: ExpenseListRowProps & { drag?: ReturnType<typeof useSortable> }) {
  const { main, note } = expenseTextParts(entry);
  return (
    <li
      ref={drag?.setNodeRef}
      style={{
        transform: CSS.Transform.toString(drag?.transform ?? null),
        transition: drag?.transition,
      }}
      className={`w-full min-w-0 rounded-[12px] border border-brand-border bg-brand-surface px-3 py-2.5 ${
        drag?.isDragging ? "bg-brand-user-bubble ring-2 ring-brand-green" : ""
      }`}
    >
      <div className="flex items-start gap-2">
        {drag && (
          <button
            type="button"
            className="mt-0.5 flex h-10 w-8 shrink-0 cursor-grab touch-manipulation items-center justify-center rounded-md text-brand-muted active:cursor-grabbing"
            aria-label="순서 변경 핸들"
            {...drag.attributes}
            {...drag.listeners}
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
              {formatWon(entry.amount)}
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
      {drag && (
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
  onOpenAlertSettings,
  onOpenInbox,
  onLogout,
  recordInput,
}: Props) {
  const [viewMonth, setViewMonth] = useState<ViewMonth | null>(null);
  const [entries, setEntries] = useState<ExpenseRow[]>([]);
  const [revision, setRevision] = useState(0);
  const [amountSnapshot, setAmountSnapshot] = useState<{ key: string; rows: AmountRow[] } | null>(null);
  const [loadedKey, setLoadedKey] = useState("");
  const [queryView, setQueryView] = useState<"list" | "stats">("list");
  const [queryField, setQueryField] = useState<QueryField>("period");
  const [queryLimit, setQueryLimit] = useState(QUERY_PAGE_SIZE);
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
  const [categoryExpanded, setCategoryExpanded] = useState(false);
  const [weekdayExpanded, setWeekdayExpanded] = useState(false);
  const [usageListVisible, setUsageListVisible] = useState(true);
  const [statsAiInput, setStatsAiInput] = useState("");
  const [statsAiMessages, setStatsAiMessages] = useState<
    { id: string; role: "user" | "assistant"; content: string; scope: string }[]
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

  const statsScope = JSON.stringify([dateRange?.start, dateRange?.end, cardFilter, categoryFilter]);
  const scopedMessages = useMemo(
    () => statsAiMessages.filter((message) => message.scope === statsScope),
    [statsAiMessages, statsScope],
  );

  const handleStatsAiAsk = useCallback(async () => {
    const text = statsAiInput.trim();
    if (!text || statsAiSending || !dateRange) return;
    const userMsg = {
      id: crypto.randomUUID(),
      role: "user" as const,
      scope: statsScope,
      content: text,
    };
    const nextMessages = [...scopedMessages, userMsg];
    setStatsAiMessages((prev) => [...prev, userMsg]);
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
          mode: "stats",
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
      const reply = res.ok
        ? data.reply ?? "답변을 만들지 못했습니다."
        : data.error ?? "답변을 받지 못했습니다. 잠시 후 다시 질문해 주세요.";
      if (res.ok) setStatsAiInput("");
      setStatsAiMessages((prev) => [
        ...prev,
        { id: crypto.randomUUID(), role: "assistant", content: reply, scope: statsScope },
      ]);
    } catch {
      setStatsAiMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          scope: statsScope,
          content: "연결에 실패했습니다. 다시 질문해 주세요.",
        },
      ]);
    } finally {
      setStatsAiSending(false);
    }
  }, [
    statsAiInput,
    statsAiSending,
    scopedMessages,
    statsScope,
    dateRange,
    cardFilter,
    cards,
    sortMode,
    categoryFilter,
  ]);

  const reload = useCallback(() => setRevision((n) => n + 1), []);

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
        setCategoryExpanded(readUiPref(id, UI_PREF_KEYS.categoryExpanded, false));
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

  const start = dateRange?.start;
  const end = dateRange?.end;
  const requestKey = `${start}/${end}/${revision}`;
  const loadingList = Boolean(dateRange) && loadedKey !== requestKey;

  const startsOnHome = useEffectEvent(() => mobileTab === "home");

  useEffect(() => {
    if (!start || !end) return;
    const controller = new AbortController();
    const { signal } = controller;
    const prioritizeTotals = startsOnHome();
    async function fetchEntries(fromDate: string, toDate: string) {
      setAmountSnapshot(null);
      if (prioritizeTotals) {
        try {
          const rows = await readExpensePages<AmountRow>((offset) =>
            supabase.from("expenses").select("card_id, amount")
              .gte("date", fromDate).lte("date", toDate).order("id")
              .range(offset, offset + FETCH_PAGE_SIZE - 1).abortSignal(signal),
          );
          if (!signal.aborted) setAmountSnapshot({ key: requestKey, rows });
        } catch {
          // The full list below can still supply the totals.
        }
        if (signal.aborted) return;
      }
      try {
        const rows = await readExpensePages<ExpenseRow>((offset) =>
          supabase.from("expenses").select(EXPENSE_SELECT)
            .gte("date", fromDate).lte("date", toDate).order("id")
            .range(offset, offset + FETCH_PAGE_SIZE - 1).abortSignal(signal),
        );
        if (signal.aborted) return;
        setEntries(rows);
        setAmountSnapshot(null);
        setListError(null);
      } catch (error) {
        if (signal.aborted) return;
        setEntries([]);
        setListError(
          error instanceof Error && error.message.includes("column")
            ? "DB 마이그레이션이 필요합니다. supabase/migrations SQL을 실행해 주세요."
            : "사용내역을 불러오지 못했습니다.",
        );
      }
      setLoadedKey(requestKey);
    }
    void fetchEntries(start, end);
    return () => controller.abort();
  }, [start, end, requestKey]);

  useEffect(() => {
    if (!dateRange || isSingleCalendarMonth(dateRange)) return;
    if (sortMode === "manual") {
      setSortMode("date");
      setListExpanded(false);
    }
  }, [dateRange, sortMode]);

  const resetHome = useCallback(() => {
    setViewMonth(kstViewMonth());
    setPeriodPreset("this_month");
    setCustomStart(kstTodayYmd());
    setCustomEnd(kstTodayYmd());
    setCardFilter("all");
    setCategoryFilter("all");
    setSortMode("date");
    setQueryField("period");
    setQueryView("list");
    setQueryLimit(QUERY_PAGE_SIZE);
    setListExpanded(false);
  }, []);

  useEffect(() => {
    onReady({
      resetHome,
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
    resetHome,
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
    if (!card) return [];
    return entries.filter((e) => e.card_id === card.id);
  }, [entries, cardFilter, cards]);

  const sorted = useMemo(
    () => sortExpenses(cardFiltered, sortMode),
    [cardFiltered, sortMode],
  );

  const filterCategoryOptions = useMemo(() => {
    const codes = entries.map((e) => e.category_code ?? "other");
    if (categoryFilter !== "all") codes.push(categoryFilter);
    return mergeCategoryOptions(userCategories, codes);
  }, [userCategories, entries, categoryFilter]);

  const filtered = useMemo(() => {
    if (categoryFilter === "all") return sorted;
    return sorted.filter((e) => (e.category_code ?? "other") === categoryFilter);
  }, [sorted, categoryFilter]);

  const manualSortAllowed = Boolean(
    dateRange && isSingleCalendarMonth(dateRange) && !loadingList && !listError,
  );

  const listFilterActive =
    categoryFilter !== "all" || cardFilter !== "all";

  const monthTotal = useMemo(() => cardFiltered.reduce((s, e) => s + e.amount, 0), [cardFiltered]);
  const filteredTotal = useMemo(() => filtered.reduce((s, e) => s + e.amount, 0), [filtered]);

  const weekdaySource = categoryFilter === "all" ? cardFiltered : filtered;
  const weekdaySums = useMemo(
    () => sumByWeekdayInMonth(weekdaySource),
    [weekdaySource],
  );

  const isQuery = mobileTab === "query";
  const isQueryList = isQuery && queryView === "list";
  const listVisible = isQueryList || usageListVisible;
  const limit = isQuery ? queryLimit : MOBILE_COLLAPSED;
  const displayList = useMemo(() => {
    if (sortMode === "manual" || (!isQuery && listExpanded)) return filtered;
    return filtered.slice(0, limit);
  }, [filtered, sortMode, isQuery, listExpanded, limit]);

  const showExpandToggle =
    listVisible && !loadingList && !listError && sortMode !== "manual" &&
    (isQuery ? filtered.length > queryLimit : filtered.length > MOBILE_COLLAPSED);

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
    setPeriodPreset("month");
    setQueryLimit(QUERY_PAGE_SIZE);
    setListExpanded(false);
    onSavedOtherMonthChange(null);
  }

  async function persistOrder(ordered: ExpenseRow[]) {
    const payload = buildReorderPayload(ordered);
    setEntries(ordered);
    setReorderError(null);
    const res = await fetch("/api/expenses/reorder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items: payload }),
    });
    if (!res.ok) {
      reload();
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
      reload();
      onAlertsRefresh?.();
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

  if (!viewMonth) {
    return (
      <div className="bg-brand-saved-bg px-4 py-4 text-sm text-brand-muted">
        불러오는 중…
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

  const filterLabels = {
    period: dateRange ? formatPeriodLabel(periodPreset, dateRange, viewMonth) : "직접 선택",
    card: cardFilterLabel,
    category: categoryFilterLabel,
  };

  function openQueryField(field: QueryField) {
    setQueryField(field);
    setQueryView("list");
    onOpenQueryTab();
  }

  function resetListLimit() {
    setListExpanded(false);
    setQueryLimit(QUERY_PAGE_SIZE);
  }

  const queryFormHandlers = {
    field: queryField,
    showSort: isQueryList,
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
      resetListLimit();
    },
    onViewMonthChange: goToMonth,
    onCustomStartChange: (value: string) => {
      setCustomStart(value);
      resetListLimit();
    },
    onCustomEndChange: (value: string) => {
      setCustomEnd(value);
      resetListLimit();
    },
    cards,
    cardFilter,
    onCardFilterChange: (next: CardFilter) => {
      setCardFilter(next);
      resetListLimit();
    },
    sortMode,
    manualSortAllowed,
    onSortModeChange: handleSortModeChange,
    categoryFilter,
    onCategoryFilterChange: (code: string) => {
      setCategoryFilter(code);
      resetListLimit();
    },
    filterCategoryOptions,
    listFilterActive,
  };

  const detailsReady = !loadingList && !listError;
  const earlyRows = !detailsReady && amountSnapshot?.key === requestKey ? amountSnapshot.rows : null;
  const selectedCard = cards.find((card) => card.code === cardFilter);
  const earlyCardRows = cardFilter === "all" ? earlyRows :
    selectedCard && earlyRows ? earlyRows.filter((row) => row.card_id === selectedCard.id) : null;
  const hasEarlyTotal = earlyCardRows !== null && (!isQuery || categoryFilter === "all");
  const totalRows = detailsReady ? entries : earlyRows;

  const canReorder = sortMode === "manual" && !listFilterActive;
  const Row = canReorder ? SortableRow : ExpenseListRow;
  const rows = dateRange && (isQueryList || mobileTab === "home") && listVisible &&
    !loadingList && !listError && filtered.length > 0 ? (
    <ul className="flex flex-col gap-1.5">
      {displayList.map((entry, index) => (
        <Row
          key={entry.id}
          entry={entry}
          categoryLabel={resolveCategoryLabel(
            entry.category_code,
            filterCategoryOptions,
          )}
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
          disableUp={index === 0}
          disableDown={index === filtered.length - 1}
        />
      ))}
    </ul>
  ) : null;

  return (
    <div className="bg-brand-saved-bg px-4 py-4 pb-[calc(4.25rem+env(safe-area-inset-bottom,0px))] sm:px-5 lg:px-6 lg:pb-5">
      <div className="mx-auto w-full min-w-0 max-w-xl">
        {isQuery ? <h2 className="mb-3 text-lg font-bold text-brand-ink">조회</h2> : null}

        {mobileTab !== "all" && loadingList && !hasEarlyTotal ? (
          <p className="mb-3 text-base text-brand-muted" role="status">사용내역을 불러오는 중…</p>
        ) : null}

        {mobileTab !== "all" && dateRange && (detailsReady || hasEarlyTotal) ? (
          <ExpenseSummaryCard
            title={`${periodPreset === "this_month" ? "이번 달" : "선택 기간"} ${cardFilterLabel} ${isQuery && categoryFilter !== "all" ? categoryFilterLabel + " 사용금액" : "총 사용금액"}`}
            range={dateRange}
            amount={hasEarlyTotal ? earlyCardRows.reduce((sum, row) => sum + row.amount, 0) : isQuery ? filteredTotal : monthTotal}
            count={hasEarlyTotal ? earlyCardRows.length : isQuery ? filtered.length : cardFiltered.length}
            detail={!detailsReady || categoryFilter === "all" ? undefined : isQuery
              ? `${cardFilterLabel} 전체 분류 합계 ${formatWon(monthTotal)}`
              : `${categoryFilterLabel} 합계 ${formatWon(filteredTotal)} · ${filtered.length}건`}
          />
        ) : null}

        {mobileTab === "home" ? (
          <>
            {dateRange && totalRows ? (
              <CardPeriodTotals
                entries={totalRows}
                cards={cards}
                onSelect={(card) => {
                  setCardFilter(card);
                  setCategoryFilter("all");
                  resetListLimit();
                  openQueryField("card");
                }}
              />
            ) : null}
            <QueryFilterButtons values={filterLabels} onSelect={openQueryField} />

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

        {isQuery ? (
          <>
            <QueryFilterButtons values={filterLabels} active={queryField} onSelect={setQueryField} />
            <QuerySettingsForm {...queryFormHandlers} />
            <div className="my-3 flex gap-1 rounded-[10px] border border-brand-border bg-brand-surface p-1" role="group" aria-label="조회 화면 선택">
              {([["list", "사용내역"], ["stats", "통계"]] as const).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={queryView === value}
                  onClick={() => setQueryView(value)}
                  className={`min-h-11 flex-1 rounded-lg px-3 text-sm font-semibold ${queryView === value ? "bg-brand-green text-white" : "text-brand-muted"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </>
        ) : null}

        {isQuery && queryView === "stats" && dateRange && !loadingList && !listError ? (
          <StatsTabPanel
            range={dateRange}
            entries={filtered}
            cards={cardFilter === "all" ? cards : cards.filter((card) => card.code === cardFilter)}
            categoryFilter={categoryFilter}
            cardFilterLabel={cardFilterLabel}
            categoryFilterLabel={categoryFilterLabel}
            categoryExpanded={categoryExpanded}
            onCategoryExpandedChange={(expanded) => {
              setCategoryExpanded(expanded);
              writeUiPref(userId, UI_PREF_KEYS.categoryExpanded, expanded);
            }}
            weekdaySums={weekdaySums}
            weekdayExpanded={weekdayExpanded}
            onWeekdayExpandedChange={setWeekdayExpandedPersist}
            filterCategoryOptions={filterCategoryOptions}
            statsAiMessages={scopedMessages}
            statsAiInput={statsAiInput}
            statsAiSending={statsAiSending}
            onStatsAiInputChange={setStatsAiInput}
            onStatsAiAsk={() => void handleStatsAiAsk()}
          />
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

        {periodError && mobileTab !== "all" && !(isQuery && queryField === "period") ? (
          <button type="button" className="mb-2 min-h-11 text-left text-sm text-brand-green"
            onClick={() => openQueryField("period")}>
            {periodError} · 기간 선택
          </button>
        ) : null}
        {dateRange && !loadingList && listError && mobileTab !== "all" ? (
          <div className="mb-2 flex items-center gap-3 text-sm" role="alert">
            <span>{listError}</span>
            <button type="button" className="min-h-11 font-semibold text-brand-green" onClick={reload}>
              다시 시도
            </button>
          </div>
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

        {dateRange && (mobileTab === "home" || isQueryList) ? (
          <>
            <div className="mb-1 flex min-w-0 items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-brand-ink">
                  {isQuery ? "조회 결과" : "최근 사용내역"}
                </h3>
                <p className="text-sm text-brand-muted" role="status">
                  {loadingList ? "조회 중…" : listError ? "" : `${filtered.length.toLocaleString("ko-KR")}건`}
                </p>
              </div>
              {!isQuery && sortMode !== "manual" ? (
                <ExpandToggleButton
                  expanded={usageListVisible}
                  onToggle={toggleUsageListVisible}
                  controlsId={EXPENSE_LIST_ID}
                />
              ) : null}
            </div>

            {sortMode === "manual" && !listFilterActive ? (
              <p className="mb-2 text-sm leading-relaxed text-brand-muted">
                {isQuery ? "전체 카드·전체 분류에서는 항목의 순서를 바꿀 수 있습니다." : "직접 정렬 중에는 전체 내역이 표시됩니다."}
              </p>
            ) : null}

            {listVisible && loadingList ? (
              <p className="text-sm text-brand-muted">불러오는 중…</p>
            ) : listVisible && !listError && filtered.length === 0 ? (
              <p className="text-sm text-brand-muted">
                {isQuery ? "선택한 조건에 맞는 사용내역이 없습니다." : "아직 기록이 없어요. 첫 사용내역을 남겨보세요."}
              </p>
            ) : null}

            <div id={EXPENSE_LIST_ID} ref={listTopRef}>
              {rows && canReorder ? (
                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                  <SortableContext items={displayList.map((entry) => entry.id)} strategy={verticalListSortingStrategy}>
                    {rows}
                  </SortableContext>
                </DndContext>
              ) : rows}
            </div>

            {showExpandToggle ? (
              <button
                type="button"
                onClick={isQuery ? () => setQueryLimit((n) => n + QUERY_PAGE_SIZE) : toggleListExpanded}
                aria-expanded={isQuery ? undefined : listExpanded}
                aria-controls={EXPENSE_LIST_ID}
                className="mt-2 min-h-11 w-full rounded-[10px] border border-brand-border bg-brand-surface py-2 text-base font-semibold text-brand-green"
              >
                {isQuery
                  ? `다음 ${Math.min(QUERY_PAGE_SIZE, filtered.length - queryLimit)}건 더 보기`
                  : listExpanded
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

      {dateRange ? (
        <BackfillCategoriesSheet
          open={backfillOpen}
          onClose={() => setBackfillOpen(false)}
          range={dateRange}
          cardFilter={cardFilter}
          cards={cards}
          onDone={(msg) => {
            setBackfillMsg(msg);
            reload();
          }}
        />
      ) : null}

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
          }
          reload();
          onAlertsRefresh?.();
        }}
      />
    </div>
  );
}
