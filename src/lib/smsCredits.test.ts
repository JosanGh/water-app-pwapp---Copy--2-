import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { smsSegments } from "../../supabase/functions/_shared/smsCredits.ts";

describe("smsSegments", () => {
  it("counts GSM single and concatenated messages", () => {
    assert.equal(smsSegments("a".repeat(160)), 1);
    assert.equal(smsSegments("a".repeat(161)), 2);
    assert.equal(smsSegments("a".repeat(306)), 2);
    assert.equal(smsSegments("a".repeat(307)), 3);
    assert.equal(smsSegments("@".repeat(161)), 2);
  });

  it("counts GSM extension-table characters as two septets", () => {
    assert.equal(smsSegments("{".repeat(80)), 1);
    assert.equal(smsSegments("{".repeat(81)), 2);
    assert.equal(smsSegments("`".repeat(71)), 2);
  });

  it("uses UCS-2 segment sizes when GSM characters are not supported", () => {
    assert.equal(smsSegments("漢".repeat(70)), 1);
    assert.equal(smsSegments("漢".repeat(71)), 2);
    assert.equal(smsSegments("🙂"), 1);
    assert.equal(smsSegments(""), 0);
    assert.equal(smsSegments("   "), 0);
  });
});
