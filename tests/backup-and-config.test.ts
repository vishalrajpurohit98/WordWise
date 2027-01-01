import { describe, expect, test } from "vitest";
import { initialData, sanitizeData, useStore } from "@/store/useStore";
import { parseFirebaseConfig } from "@/lib/sync/config";
import { WORD_LIBRARY } from "@/data/library";

/** Compares two values ignoring the order of object keys. */
const canon = (v: unknown): string => JSON.stringify(v, (_k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.localeCompare(b))) : x));

describe("importing a backup", () => {
  test("a valid backup passes through unchanged", () => {
    const word = { ...WORD_LIBRARY[0], id: "w1", source: "starter", createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z", presentedOn: "2026-12-01", status: "learning", saved: true, statusHistory: [{ status: "new", at: "x" }], sentenceAttempts: [], quizAttempts: [] };
    const good = JSON.parse(JSON.stringify({
      ...initialData,
      words: { w1: word },
      dailyHistory: [{ day: "2026-12-01", wordId: "w1" }],
      knownWords: ["abc"],
      activitySummary: { through: "2026-10-01", days: { "2026-09-30": { n: 2, t: { quiz: 2 }, qs: 3, qt: 8 } } },
      archivedChats: { c9: { id: "c9", topicKey: "general", title: "Old", messages: [{ id: "m", role: "user", content: "hi", at: "x" }], createdAt: "x", updatedAt: "x" } },
    }));
    const cleaned = sanitizeData(good) as Record<string, unknown>;
    for (const k of Object.keys(good)) expect(canon(cleaned[k]), k).toBe(canon(good[k]));
  });

  test("damaged entries are dropped or repaired and unknown keys ignored", () => {
    const bad = sanitizeData({
      words: { a: "nope", b: { word: "ok", examples: "not-a-list", usage: null, status: "weird" }, c: null },
      dailyHistory: "x",
      knownWords: [1, "Yes"],
      activity: [null, { type: "quiz", day: "2026-12-01" }],
      activitySummary: { through: 5, days: { "2026-01-01": { n: "many", t: { quiz: -1, revision: 2 } } } },
      conversations: { c: { topicKey: "general", messages: "x" } },
      preferences: { reminder: { time: "soon", days: "all" } },
      hacked: 1,
    }) as any;
    expect(Object.keys(bad.words)).toEqual(["b"]);
    expect(bad.words.b).toMatchObject({ examples: [], status: "new", quiz: [], usage: { email: [] } });
    expect(bad.dailyHistory).toEqual([]);
    expect(bad.knownWords).toEqual(["yes"]);
    expect(bad.activity).toHaveLength(1);
    expect(bad.activitySummary).toEqual({ through: "", days: { "2026-01-01": { n: 0, t: { revision: 2 } } } });
    expect(bad.conversations.c.messages).toEqual([]);
    expect(bad.preferences.reminder).toMatchObject({ time: "19:00", days: [0, 1, 2, 3, 4, 5, 6] });
    expect("hacked" in bad).toBe(false);

    useStore.getState().importData(bad);
    expect(useStore.getState().words.b.word).toBe("ok");
    expect(useStore.getState().grammarLessons).toEqual({});
  });
});

describe("reading the Firebase config", () => {
  test("accepts the snippet from the Firebase console, including a databaseURL and comments", () => {
    const cfg = parseFirebaseConfig(`// my project
const firebaseConfig = {
  apiKey: "AIza", // key
  authDomain: "demo.firebaseapp.com",
  databaseURL: "https://demo-default-rtdb.firebaseio.com",
  projectId: 'demo',
  appId: "1:1:web:1",
};`) as unknown as Record<string, string>;
    expect(cfg).toMatchObject({ apiKey: "AIza", projectId: "demo", databaseURL: "https://demo-default-rtdb.firebaseio.com" });
  });
  test("accepts plain JSON and rejects text that isn't a config", () => {
    expect(parseFirebaseConfig('{"apiKey":"k","projectId":"p","appId":"a"}').projectId).toBe("p");
    expect(() => parseFirebaseConfig("hello")).toThrow();
    expect(() => parseFirebaseConfig('{"apiKey":"k"}')).toThrow(/apiKey, projectId and appId/);
  });
});
