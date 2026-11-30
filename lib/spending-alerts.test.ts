import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildThresholdMessage,
  evaluateAlertsFromData,
  kindsToEvaluateForExpenseDate,
  mondayOfWeekYmd,
  monthRangeYmd,
  periodRangeForKind,
  shouldReevaluatePeriodForDate,
  sumExpensesInRange,
  sundayOfWeekYmd,
} from "@/lib/spending-alerts";

describe("spending-alerts periods", () => {
  it("week is Monday through Sunday", () => {
    assert.equal(mondayOfWeekYmd("2026-11-25"), "2026-11-23");
    assert.equal(sundayOfWeekYmd("2026-11-23"), "2026-11-29");
    const range = periodRangeForKind("week", "2026-11-25");
    assert.equal(range.start, "2026-11-23");
    assert.equal(range.end, "2026-11-29");
  });

  it("month uses calendar boundaries", () => {
    const range = monthRangeYmd("2026-11-25");
    assert.equal(range.start, "2026-11-01");
    assert.equal(range.end, "2026-11-30");
  });
});

describe("spending-alerts sums", () => {
  const rows = [
    { date: "2026-11-25", amount: 40_000, card_id: "c1" },
    { date: "2026-11-25", amount: 70_000, card_id: "c2" },
    { date: "2026-11-20", amount: 50_000, card_id: "c1" },
  ];

  it("sums all cards in range", () => {
    assert.equal(
      sumExpensesInRange(rows, "2026-11-25", "2026-11-25", "all"),
      110_000,
    );
  });

  it("filters by card", () => {
    assert.equal(
      sumExpensesInRange(rows, "2026-11-01", "2026-11-30", "c1"),
      90_000,
    );
  });

  it("sums above 32-bit int max when amounts aggregate", () => {
    const rows = [
      { date: "2026-11-25", amount: 1_500_000_000 },
      { date: "2026-11-25", amount: 800_000_000 },
    ];
    assert.equal(
      sumExpensesInRange(rows, "2026-11-25", "2026-11-25", "all"),
      2_300_000_000,
    );
  });
});

describe("spending-alerts thresholds", () => {
  it("builds exact and over messages", () => {
    assert.equal(
      buildThresholdMessage("day", 100_000, 99_999),
      null,
    );
    assert.match(
      buildThresholdMessage("day", 100_000, 100_000) ?? "",
      /기준 금액에 도달/,
    );
    assert.match(
      buildThresholdMessage("month", 1_000_000, 1_036_318) ?? "",
      /넘었습니다/,
    );
  });

  const settings = {
    user_id: "u",
    day_enabled: true,
    day_threshold: 100_000,
    week_enabled: true,
    week_threshold: 300_000,
    month_enabled: true,
    month_threshold: 1_000_000,
    card_scope: "all",
    saved_at: "2026-01-01T00:00:00Z",
  };

  it("evaluates when total meets threshold", () => {
    const expenses = [{ date: "2026-11-25", amount: 100_000 }];
    const alerts = evaluateAlertsFromData(
      settings,
      expenses,
      "2026-11-25",
      ["day"],
    );
    assert.equal(alerts.length, 1);
    assert.equal(alerts[0]?.total, 100_000);
  });

  it("does not evaluate when not saved", () => {
    const alerts = evaluateAlertsFromData(
      { ...settings, saved_at: null },
      [{ date: "2026-11-25", amount: 500_000 }],
      "2026-11-25",
    );
    assert.equal(alerts.length, 0);
  });
});

describe("spending-alerts expense date scope", () => {
  it("skips past month expense for current month alert", () => {
    assert.equal(
      shouldReevaluatePeriodForDate("month", "2026-10-15", "2026-11-25"),
      false,
    );
  });

  it("includes current week expense", () => {
    const kinds = kindsToEvaluateForExpenseDate("2026-11-23", "2026-11-25");
    assert.ok(kinds.includes("week"));
    assert.ok(kinds.includes("month"));
  });

  it("past day in same week does not trigger today-only day alert", () => {
    const kinds = kindsToEvaluateForExpenseDate("2026-11-23", "2026-11-25");
    assert.equal(kinds.includes("day"), false);
  });
});