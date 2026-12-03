import { describe, expect, it } from "vitest";
import { normalizeListeningEvent, mergeListeningEvents, toFirestoreListeningEvent } from "./activityEvents";

describe("activityEvents normalization", () => {
  it("tolerates snake_case and camelCase", () => {
    const a = normalizeListeningEvent({ client_event_id: "1", played_at: "2026-01-01T00:00:00.000Z", title: "T", artist: "A", listened_sec: 30, duration_sec: 100, device_type: "android" });
    const b = normalizeListeningEvent({ clientEventId: "2", playedAt: "2026-01-01T00:00:00.000Z", title: "T2", artist: "A", listenedSec: 30, durationSec: 100, deviceType: "pc" });
    expect(a?.deviceType).toBe("android");
    expect(b?.deviceType).toBe("pc");
  });
  it("skips bad rows", () => {
    expect(normalizeListeningEvent({})).toBeNull();
    expect(normalizeListeningEvent({ clientEventId: "x" })).toBeNull();
  });
  it("accepts Firestore Timestamp objects and millisecond numbers", () => {
    const fromTimestamp = normalizeListeningEvent({
      clientEventId: "ts-1",
      playedAt: { seconds: 1_767_225_600, nanoseconds: 0 },
      updatedAt: { toDate: () => new Date("2026-01-02T00:00:00.000Z") },
      title: "T",
      artist: "A",
      listenedSec: 30,
      durationSec: 100,
    });
    expect(fromTimestamp?.playedAt).toBe("2026-01-01T00:00:00.000Z");
    expect(fromTimestamp?.updatedAt).toBe("2026-01-02T00:00:00.000Z");
    const fromMillis = normalizeListeningEvent({
      clientEventId: "ts-2",
      playedAt: Date.parse("2026-03-01T00:00:00.000Z"),
      title: "T",
      artist: "A",
    });
    expect(fromMillis?.playedAt).toBe("2026-03-01T00:00:00.000Z");
  });
  it("maps an event to the Firestore Android-compatible document", () => {
    const event = normalizeListeningEvent({
      clientEventId: "3",
      playedAt: "2026-01-01T00:00:00.000Z",
      title: "T",
      artist: "A",
      artwork: "",
      videoId: "",
      listenedSec: 30,
      durationSec: 100,
      deviceType: "android",
      audioSource: "local",
    });
    const doc = toFirestoreListeningEvent(event!);
    expect(doc.clientEventId).toBe("3");
    expect(doc.deviceType).toBe("android");
    expect(doc.artwork).toBeNull();
    expect(doc.videoId).toBeNull();
    expect(doc.playedAt).toBe("2026-01-01T00:00:00.000Z");
  });
  it("dedups by clientEventId preferring synced/newer", () => {
    const a = normalizeListeningEvent({ clientEventId: "1", playedAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", title: "T", artist: "A", listenedSec: 20, durationSec: 100, synced: false });
    const b = normalizeListeningEvent({ clientEventId: "1", playedAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-02T00:00:00.000Z", title: "T", artist: "A", listenedSec: 40, durationSec: 100, synced: true });
    const merged = mergeListeningEvents([a!], [b!]);
    expect(merged).toHaveLength(1);
    expect(merged[0].synced).toBe(true);
    expect(merged[0].listenedSec).toBe(40);
  });
});
