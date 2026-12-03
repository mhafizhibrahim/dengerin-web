import { describe, expect, it } from "vitest";
import { getWrappedReport } from "./wrappedAnalytics";
import type { ListeningEvent } from "./activityTypes";

function ev(partial: Partial<ListeningEvent>): ListeningEvent {
  return {
    clientEventId: partial.clientEventId ?? crypto.randomUUID(),
    
    trackId: partial.trackId ?? "t1",
    title: partial.title ?? "Song",
    artist: partial.artist ?? "Artist",
    artwork: partial.artwork ?? "",
    videoId: partial.videoId ?? "",
    durationSec: partial.durationSec ?? 200,
    listenedSec: partial.listenedSec ?? 120,
    audioSource: partial.audioSource ?? "online",
    playedAt: partial.playedAt ?? "2026-06-10T10:00:00.000Z",
    updatedAt: partial.updatedAt ?? "2026-06-10T10:00:00.000Z",
    deviceType: partial.deviceType ?? "pc",
    deviceName: partial.deviceName ?? "PC",
    isMock: partial.isMock ?? false,
    synced: partial.synced ?? false,
  };
}

describe("wrappedAnalytics", () => {
  it("filters by year and device", () => {
    const events = [
      ev({ clientEventId: "1", deviceType: "pc", playedAt: "2026-05-01T10:00:00.000Z" }),
      ev({ clientEventId: "2", deviceType: "android", playedAt: "2026-05-01T10:00:00.000Z" }),
      ev({ clientEventId: "3", deviceType: "pc", playedAt: "2025-05-01T10:00:00.000Z" }),
    ];
    const pc = getWrappedReport(events, 2026, "pc", new Date("2026-12-20T00:00:00.000Z"));
    expect(pc.totalPlays).toBe(1);
  });

  it("computes streaks", () => {
    const events = [
      ev({ clientEventId: "a", playedAt: "2026-03-01T10:00:00.000Z" }),
      ev({ clientEventId: "b", playedAt: "2026-03-02T10:00:00.000Z" }),
      ev({ clientEventId: "c", playedAt: "2026-03-03T10:00:00.000Z" }),
    ];
    const report = getWrappedReport(events, 2026, "all", new Date("2026-03-03T12:00:00.000Z"));
    expect(report.streak.longest).toBe(3);
  });

  it("selects persona", () => {
    const events = Array.from({ length: 30 }, (_, i) => ev({ clientEventId: String(i), trackId: "same", title: "Same", artist: "A", playedAt: `2026-04-${String((i%28)+1).padStart(2,"0")}T23:00:00.000Z` }));
    const report = getWrappedReport(events, 2026, "all", new Date("2026-12-20T00:00:00.000Z"));
    expect(typeof report.persona.id).toBe("string");
  });
});
