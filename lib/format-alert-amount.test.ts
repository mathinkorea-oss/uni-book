import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatAlertAmount } from "@/lib/format-alert-amount";

describe("formatAlertAmount", () => {
  it("formats above 32-bit integer max", () => {
    const over = 2_147_483_648;
    assert.match(formatAlertAmount(over), /2,147,483,648/);
  });

  it("formats string bigint from API", () => {
    assert.match(formatAlertAmount("3000000000"), /3,000,000,000/);
  });
});