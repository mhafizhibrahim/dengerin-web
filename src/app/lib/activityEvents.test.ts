import { describe, expect, it } from "vitest";
import { pruneListeningEvents, shouldRecordListening } from "./activityEvents";
import type { ListeningEvent } from "./activityTypes";

function event(overrides: Partial<ListeningEvent> = {}): ListeningEvent {
  return {
    clientEventId: "e1",
    deviceType: "pc",
    deviceName: "soniv",
    trackId: "t1",
    title: "Judul",
    artist: "Artis",
    artwork: "https://img.example/cover-300.jpg",
    videoId: "v1",
    durationSec: 200,
    listenedSec: 30,
    audioSource: "online",
    playedAt: "2026-01-01T00:00:00.000Z",
    isMock: false,
    synced: true,
    ...overrides,
  };
}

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

describe("pruneListeningEvents", () => {
  it("drops data-URI artwork and keeps the event intact", () => {
    const [pruned] = pruneListeningEvents([event({ artwork: "data:image/png;base64," + "A".repeat(5000) })]);
    expect(pruned.artwork).toBe("");
    expect(pruned.clientEventId).toBe("e1");
    expect(pruned.listenedSec).toBe(30);
  });

  it("truncates oversized artwork URLs instead of removing events", () => {
    const pruned = pruneListeningEvents([event({ artwork: "https://img.example/" + "x".repeat(2000) })]);
    expect(pruned).toHaveLength(1);
    expect(pruned[0].artwork.length).toBe(512);
  });

  it("keeps events and listening totals when under budget", () => {
    const events = [
      event({ clientEventId: "a", playedAt: "2026-01-01T00:00:00.000Z", listenedSec: 30 }),
      event({ clientEventId: "b", playedAt: "2026-02-01T00:00:00.000Z", listenedSec: 45 }),
    ];
    const pruned = pruneListeningEvents(events);
    expect(pruned).toHaveLength(2);
    expect(pruned.reduce((sum, item) => sum + item.listenedSec, 0)).toBe(75);
  });
});
