import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isValidExpenseDateYmd } from "@/lib/spending-alert-expense-date";
import { sumExpensesInRange } from "@/lib/spending-alerts";

describe("spending-alert-expense-date", () => {
  it("matches calendar round-trip rules (DB parity)", () => {
    assert.equal(isValidExpenseDateYmd(null), false);
    assert.equal(isValidExpenseDateYmd(""), false);
    assert.equal(isValidExpenseDateYmd("   "), false);
    assert.equal(isValidExpenseDateYmd("2026/11/25"), false);
    assert.equal(isValidExpenseDateYmd("2026-02-28"), true);
    assert.equal(isValidExpenseDateYmd("2026-02-30"), false);
    assert.equal(isValidExpenseDateYmd("2026-04-31"), false);
    assert.equal(isValidExpenseDateYmd("2028-02-29"), true);
    assert.equal(isValidExpenseDateYmd("2026-11-25"), true);
  });

  it("excludes invalid dates from sum (inclusive YYYY-MM-DD text)", () => {
    const rows = [
      { date: "2026-11-25", amount: 100 },
      { date: "2026-02-30", amount: 9_999_999 },
      { date: "bad", amount: 50_000 },
    ];
    assert.equal(
      sumExpensesInRange(rows, "2026-11-25", "2026-11-25", "all"),
      100,
    );
  });

  it("includes both ends of period", () => {
    const rows = [
      { date: "2026-11-23", amount: 1 },
      { date: "2026-11-25", amount: 2 },
    ];
    assert.equal(
      sumExpensesInRange(rows, "2026-11-23", "2026-11-25", "all"),
      3,
    );
  });
});