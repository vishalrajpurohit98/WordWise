import { describe, expect, test } from "vitest";
import type { ActivityEvent, ActivityType, RevisionSchedule, WordEntry } from "@/lib/types";
import { addDays } from "@/lib/utils";
import { activeDays, compactActivity, countOf, currentStreak, dailySeries, dayTotals, didToday, KEEP_EVENT_DAYS, longestStreak, MAX_EVENTS, quizAccuracy } from "@/lib/learning/stats";
import { goalDays, goalStatus, goalStreak, streakTarget } from "@/lib/learning/goals";
import { recapHeadline, weeklyRecap, weekStart, weekSummary } from "@/lib/learning/weekly";
import { applyRevisionResult, createSchedule, dueState, REVISION_STAGES } from "@/lib/learning/revision";
import { buildRevisionQuiz, clozeQuestions, meaningQuestion } from "@/lib/learning/quiz";
import { WORD_LIBRARY } from "@/data/library";

const TODAY = "2027-01-06"; // a Wednesday
let n = 0;
const ev = (day: string, type: ActivityType, extra: Partial<ActivityEvent> = {}): ActivityEvent => ({ id: `e${n++}`, type, at: `${day}T10:00:00.000Z`, day, ...extra });
const entry = (i: number): WordEntry => ({ ...WORD_LIBRARY[i], id: `w${i}`, source: "starter", createdAt: "x", updatedAt: "x", presentedOn: TODAY, status: "learning", saved: false, statusHistory: [], sentenceAttempts: [], quizAttempts: [] });

describe("activity totals and streaks", () => {
  const events = [
    ev("2027-01-03", "word_learned"),
    ev("2027-01-04", "quiz", { score: 3, total: 4 }),
    ev("2027-01-05", "word_learned"),
    ev("2027-01-05", "revision"),
    ev("2027-01-06", "quiz", { score: 1, total: 4 }),
    ev("2027-01-06", "goal_met"),
  ];
  const totals = dayTotals(events);

  test("counts activities per day, without counting the goal marker as an activity", () => {
    expect(totals["2027-01-05"].n).toBe(2);
    expect(totals["2027-01-06"]).toMatchObject({ n: 1, t: { quiz: 1, goal_met: 1 }, qs: 1, qt: 4 });
    expect(activeDays(totals).size).toBe(4);
    expect(countOf(totals, "word_learned")).toBe(2);
    expect(quizAccuracy(totals)).toEqual({ correct: 4, total: 8 });
    expect(didToday(totals, ["quiz"], TODAY)).toBe(true);
    expect(didToday(totals, ["revision"], TODAY)).toBe(false);
  });

  test("streaks count consecutive days, and today not being done yet doesn't break one", () => {
    expect(currentStreak(totals, TODAY)).toBe(4);
    expect(currentStreak(totals, "2027-01-07")).toBe(4);
    expect(currentStreak(totals, "2027-01-08")).toBe(0);
    expect(longestStreak(dayTotals([...events, ev("2027-01-10", "quiz")]))).toBe(4);
  });

  test("the daily series covers the requested days in order", () => {
    const series = dailySeries(totals, 7, TODAY);
    expect(series.map((d) => d.day)).toEqual(Array.from({ length: 7 }, (_, i) => addDays(TODAY, i - 6)));
    expect(series.at(-2)).toMatchObject({ count: 2, words: 1, practice: 1 });
  });
});

describe("summarising old activity", () => {
  const old = addDays(TODAY, -(KEEP_EVENT_DAYS + 30));
  const events = [ev(old, "word_learned"), ev(old, "quiz", { score: 2, total: 4 }), ev(addDays(TODAY, -3), "revision"), ev(TODAY, "word_learned")];
  const before = dayTotals(events);
  const result = compactActivity(events, { through: "", days: {} }, TODAY)!;

  test("old events become daily totals and every statistic stays the same", () => {
    expect(result.activity).toHaveLength(2);
    expect(result.activitySummary.days[old]).toEqual({ n: 2, t: { word_learned: 1, quiz: 1 }, qs: 2, qt: 4 });
    const after = dayTotals(result.activity, result.activitySummary);
    expect(after).toEqual(before);
    expect(longestStreak(after)).toBe(longestStreak(before));
    expect(quizAccuracy(after)).toEqual(quizAccuracy(before));
  });

  test("running it again changes nothing, and old events sent again are not counted twice", () => {
    expect(compactActivity(result.activity, result.activitySummary, TODAY)).toBeNull();
    const again = compactActivity([...result.activity, ev(old, "word_learned")], result.activitySummary, TODAY)!;
    expect(again.activitySummary.days[old].n).toBe(2);
    expect(dayTotals([...result.activity, ev(old, "word_learned")], result.activitySummary)[old].n).toBe(2);
  });

  test("a very busy history is cut to the event limit but always keeps the last week", () => {
    const busy: ActivityEvent[] = [];
    for (let d = 0; d < 40; d++) for (let i = 0; i < 100; i++) busy.push(ev(addDays(TODAY, -d), "quiz", { score: 1, total: 1 }));
    const out = compactActivity(busy, { through: "", days: {} }, TODAY)!;
    expect(out.activity.length).toBeLessThanOrEqual(MAX_EVENTS);
    expect(out.activity.some((e) => e.day === addDays(TODAY, -6))).toBe(true);
    expect(quizAccuracy(dayTotals(out.activity, out.activitySummary))).toEqual({ correct: 4000, total: 4000 });
  });
});

describe("daily goal: one word, one sentence, one revision", () => {
  const due: Record<string, RevisionSchedule> = { w1: { ...createSchedule("w1", addDays(TODAY, -1)) } };
  test("each part is tracked separately", () => {
    const g = goalStatus(dayTotals([ev(TODAY, "word_learned")]), due, TODAY);
    expect(g).toMatchObject({ word: true, sentence: false, revision: false, revisionsDue: 1, done: 1, complete: false });
  });
  test("a revision is only required when one is due", () => {
    const g = goalStatus(dayTotals([ev(TODAY, "word_learned"), ev(TODAY, "sentence_check")]), {}, TODAY);
    expect(g).toMatchObject({ revision: true, complete: true });
  });
  test("one revision completes that part even if more are waiting", () => {
    const g = goalStatus(dayTotals([ev(TODAY, "word_learned"), ev(TODAY, "word_practice"), ev(TODAY, "revision")]), due, TODAY);
    expect(g.complete).toBe(true);
  });
  test("goal days, goal streak and the next streak target", () => {
    const totals = dayTotals([ev(addDays(TODAY, -2), "goal_met"), ev(addDays(TODAY, -1), "goal_met")]);
    expect(goalDays(totals).size).toBe(2);
    expect(goalStreak(totals, TODAY)).toBe(2);
    expect(streakTarget(0)).toMatchObject({ target: 3, remaining: 3 });
    expect(streakTarget(7)).toMatchObject({ target: 14, previous: 7, remaining: 7, progress: 0 });
    expect(streakTarget(1200).target).toBe(1500);
  });
});

describe("weekly summary", () => {
  const monday = "2027-01-04";
  const totals = dayTotals([
    ev("2026-12-29", "word_learned"),
    ev("2026-12-29", "goal_met"),
    ev(monday, "word_learned"),
    ev(monday, "sentence_check"),
    ev(monday, "goal_met"),
    ev("2027-01-05", "revision"),
    ev(TODAY, "quiz", { score: 3, total: 4 }),
  ]);
  test("weeks run Monday to Sunday", () => {
    expect(weekStart(TODAY)).toBe(monday);
    expect(weekStart("2027-01-10")).toBe(monday); // Sunday
    expect(weekStart(monday)).toBe(monday);
  });
  test("this week and last week are added up separately", () => {
    const { thisWeek, lastWeek } = weeklyRecap(totals, TODAY);
    expect(thisWeek).toMatchObject({ start: monday, end: "2027-01-10", activeDays: 3, goalDays: 1, words: 1, sentences: 1, revisions: 1, quizCorrect: 3, quizTotal: 4 });
    expect(lastWeek).toMatchObject({ start: "2026-12-28", activeDays: 1, goalDays: 1, words: 1 });
  });
  test("the recap sentence matches the numbers", () => {
    const week = weekSummary(totals, monday);
    expect(recapHeadline(week, weekSummary(totals, "2026-12-28"))).toMatch(/3 days, up from 1/);
    expect(recapHeadline({ ...week, goalDays: 7 }, week)).toMatch(/perfect week/);
  });
});

describe("spaced revision", () => {
  test("passing moves to the next stage and failing repeats it tomorrow", () => {
    let s = createSchedule("w", TODAY);
    expect(s.nextDue).toBe(addDays(TODAY, 1));
    const failed = applyRevisionResult(s, 0.5, addDays(TODAY, 1));
    expect(failed).toMatchObject({ stage: 0, nextDue: addDays(TODAY, 2) });
    s = applyRevisionResult(s, 1, addDays(TODAY, 1));
    expect(s).toMatchObject({ stage: 1, nextDue: addDays(TODAY, REVISION_STAGES[1].offset) });
    expect(dueState(s, TODAY)).toBe("upcoming");
    expect(dueState(s, addDays(TODAY, 10))).toBe("overdue");
  });
  test("passing every stage completes the schedule", () => {
    let s = createSchedule("w", TODAY);
    REVISION_STAGES.forEach((st) => (s = applyRevisionResult(s, 1, addDays(TODAY, st.offset))));
    expect(s.completed).toBe(true);
    expect(dueState(s)).toBe("completed");
  });
});

describe("revision quizzes", () => {
  const word = entry(0);
  const others = [entry(1), entry(2), entry(3), { ...entry(4), meaning: entry(1).meaning }];
  const valid = (q: { options: string[]; answerIndex: number }) => new Set(q.options.map((o) => o.toLowerCase())).size === q.options.length && q.answerIndex >= 0 && q.answerIndex < q.options.length;
  test("questions have four different options and a correct answer", () => {
    for (let i = 0; i < 20; i++) {
      const q = meaningQuestion(word, others);
      expect(q.options).toHaveLength(4);
      expect(valid(q)).toBe(true);
      expect(q.options[q.answerIndex]).toBe(word.meaning);
    }
    expect(clozeQuestions(word, others, 3).every(valid)).toBe(true);
    expect(buildRevisionQuiz(word, others, "retention").every(valid)).toBe(true);
  });
});
