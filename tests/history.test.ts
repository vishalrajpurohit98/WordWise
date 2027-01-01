import { beforeEach, describe, expect, test } from "vitest";
import type { Conversation } from "@/lib/types";
import { initialData, useStore } from "@/store/useStore";
import { archiveOldChats, ARCHIVE_BUDGET, CHAT_SYNC_BUDGET, trimArchive } from "@/lib/chatArchive";
import { dayTotals } from "@/lib/learning/stats";
import { addDays, dayKey } from "@/lib/utils";
import { WORD_LIBRARY } from "@/data/library";

const NOW = Date.parse("2027-01-06T12:00:00.000Z");
const daysAgo = (d: number) => new Date(NOW - d * 86_400_000).toISOString();
const chat = (id: string, age: number, text = "hello", topicKey = "general"): Conversation => ({
  id,
  topicKey,
  title: `Chat ${id}`,
  messages: text ? [{ id: `m-${id}`, role: "user", content: text, at: daysAgo(age) }] : [],
  createdAt: daysAgo(age),
  updatedAt: daysAgo(age),
});
const byId = (...list: Conversation[]) => Object.fromEntries(list.map((c) => [c.id, c]));

describe("archiving chats", () => {
  test("chats unused for two months are archived, recent ones stay", () => {
    const out = archiveOldChats(byId(chat("recent", 5), chat("old", 90)), {}, NOW)!;
    expect(Object.keys(out.conversations)).toEqual(["recent"]);
    expect(Object.keys(out.archivedChats)).toEqual(["old"]);
  });
  test("empty chats are removed after a week, and nothing changes when there is nothing to do", () => {
    const out = archiveOldChats(byId(chat("empty-old", 10, ""), chat("empty-new", 1, "")), {}, NOW)!;
    expect(Object.keys(out.conversations)).toEqual(["empty-new"]);
    expect(out.archivedChats).toEqual({});
    expect(archiveOldChats(byId(chat("recent", 5)), {}, NOW)).toBeNull();
  });
  test("when recent chats are too big to sync, the least recently used are archived first", () => {
    const big = "x".repeat(250_000);
    const out = archiveOldChats(byId(chat("a", 3, big), chat("b", 2, big), chat("c", 1, big)), {}, NOW)!;
    expect(Object.keys(out.conversations).sort()).toEqual(["b", "c"]);
    expect(Object.keys(out.archivedChats)).toEqual(["a"]);
    expect(JSON.stringify(out.conversations).length).toBeLessThan(CHAT_SYNC_BUDGET);
  });
  test("the archive itself is limited, dropping the oldest chats", () => {
    const big = "y".repeat(600_000);
    const kept = trimArchive(byId(chat("oldest", 300, big), chat("older", 200, big), chat("newer", 100, big)));
    expect(Object.keys(kept).sort()).toEqual(["newer", "older"]);
    expect(JSON.stringify(kept).length).toBeLessThan(ARCHIVE_BUDGET);
  });
});

describe("store housekeeping", () => {
  beforeEach(() => useStore.setState({ ...initialData }));

  test("tidyHistory summarises old activity and archives old chats in one step", () => {
    const oldDay = addDays(dayKey(), -200);
    const oldIso = new Date(Date.now() - 200 * 86_400_000).toISOString();
    useStore.setState({
      activity: [{ id: "e1", type: "word_learned", at: oldIso, day: oldDay }, { id: "e2", type: "revision", at: new Date().toISOString(), day: dayKey() }],
      conversations: { old: { ...chat("old", 0), updatedAt: oldIso }, fresh: { ...chat("fresh", 0), updatedAt: new Date().toISOString() } },
    });
    useStore.getState().tidyHistory();
    const s = useStore.getState();
    expect(s.activity.map((e) => e.id)).toEqual(["e2"]);
    expect(s.activitySummary.days[oldDay]).toMatchObject({ n: 1, t: { word_learned: 1 } });
    expect(Object.keys(s.conversations)).toEqual(["fresh"]);
    expect(Object.keys(s.archivedChats)).toEqual(["old"]);
    const before = useStore.getState();
    useStore.getState().tidyHistory();
    expect(useStore.getState().activity).toBe(before.activity); // nothing to do the second time
  });

  test("an archived chat can be restored, and a chat about a word comes back when that word is reopened", () => {
    useStore.setState({ archivedChats: byId(chat("g", 90), chat("w", 90, "about a word", "word:w1")) });
    useStore.getState().restoreConversation("g");
    expect(Object.keys(useStore.getState().conversations)).toEqual(["g"]);
    const id = useStore.getState().openConversation({ topicKey: "word:w1", title: "Word" });
    expect(id).toBe("w");
    expect(useStore.getState().conversations.w.messages).toHaveLength(1);
    expect(useStore.getState().archivedChats).toEqual({});
    useStore.setState({ archivedChats: byId(chat("x", 90)) });
    useStore.getState().deleteArchivedChat("x");
    expect(useStore.getState().archivedChats).toEqual({});
  });

  test("the day is marked once when the daily goal is completed", () => {
    const word = useStore.getState().addDailyWord(WORD_LIBRARY[0], "starter");
    useStore.getState().markWordLearned(word.id); // creates a revision due tomorrow, so nothing is due today
    let today = dayTotals(useStore.getState().activity)[dayKey()];
    expect(today.t.goal_met).toBeUndefined();
    useStore.getState().recordSentenceAttempt(word.id, "We mitigated the risk.", true);
    today = dayTotals(useStore.getState().activity)[dayKey()];
    expect(today.t.goal_met).toBe(1);
    useStore.getState().addSentenceCheck({ isCorrect: true, original: "a", corrected: "a", natural: "", professional: "", mistakes: [], alternatives: [], whyBetter: "" });
    expect(dayTotals(useStore.getState().activity)[dayKey()].t.goal_met).toBe(1);
  });
});
