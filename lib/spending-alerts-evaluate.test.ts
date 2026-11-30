import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveAlertKindsToEvaluate } from "@/lib/spending-alerts-evaluate";

describe("resolveAlertKindsToEvaluate", () => {
  it("activation checks all periods", () => {
    const kinds = resolveAlertKindsToEvaluate({ activation: true });
    assert.deepEqual(kinds.sort(), ["day", "month", "week"]);
  });

  it("fullCurrentPeriods checks all after expense mutation", () => {
    const kinds = resolveAlertKindsToEvaluate({ fullCurrentPeriods: true });
    assert.equal(kinds.length, 3);
  });

  it("omits triggerDate when outside current periods", () => {
    const kinds = resolveAlertKindsToEvaluate({
      triggerDate: "2020-01-01",
    });
    assert.equal(kinds.length, 0);
  });
});