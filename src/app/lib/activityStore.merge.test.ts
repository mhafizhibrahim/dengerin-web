import { describe, expect, it } from "vitest";
import { mergeEvents } from "./activityStore";

const base = {
  userId: null, trackId: "t", title: "S", artist: "A", artwork: "", videoId: "", durationSec: 100, listenedSec: 30,
  audioSource: "online" as const, playedAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z",
  deviceType: "pc" as const, deviceName: "PC", isMock: false, synced: false,
};

describe("mergeEvents", () => {
  it("dedups by clientEventId", () => {
    const merged = mergeEvents([{ ...base, clientEventId: "1" }], [{ ...base, clientEventId: "1", listenedSec: 40 }]);
    expect(merged).toHaveLength(1);
  });
  it("keeps different events", () => {
    const merged = mergeEvents([{ ...base, clientEventId: "1" }], [{ ...base, clientEventId: "2" }]);
    expect(merged).toHaveLength(2);
  });
});
