import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { zonedDateTimeToIso } from "./zonedDateTime.ts";

describe("zonedDateTimeToIso", () => {
  it("converts workspace-local times into UTC correctly", () => {
    assert.equal(zonedDateTimeToIso("2027-01-02T09:30", "Africa/Accra"), "2027-01-02T09:30:00.000Z");
    assert.equal(zonedDateTimeToIso("2027-01-02T09:30", "Asia/Kolkata"), "2027-01-02T04:00:00.000Z");
  });

  it("rejects invalid dates, zones, and nonexistent daylight-saving times", () => {
    assert.throws(() => zonedDateTimeToIso("2027-02-30T09:30", "UTC"));
    assert.throws(() => zonedDateTimeToIso("2027-01-02T09:30", "Invalid/Zone"));
    assert.throws(() => zonedDateTimeToIso("2027-03-14T02:30", "America/New_York"));
  });
});
