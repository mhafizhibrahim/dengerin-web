import { describe, expect, it } from "vitest";
import { shouldRecordListening } from "./activityEvents";

describe("shouldRecordListening", () => {
  it("records at 25 seconds", () => {
    expect(shouldRecordListening(25, 300)).toBe(true);
  });
  it("records at 40 percent for short tracks", () => {
    expect(shouldRecordListening(20, 40)).toBe(true);
  });
  it("does not record too early", () => {
    expect(shouldRecordListening(10, 300)).toBe(false);
  });
});
