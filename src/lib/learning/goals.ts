import type { ActivityType, RevisionSchedule } from "@/lib/types";
import { addDays, dayKey } from "@/lib/utils";
import { dueState } from "./revision";
import type { Totals } from "./stats";

/** What counts as "one sentence": writing with the day's word, fixing a sentence, or answering an interview question. */
export const SENTENCE_TYPES: ActivityType[] = ["word_practice", "sentence_check", "interview_answer"];

export interface GoalStatus {
  word: boolean; // learned a word today
  sentence: boolean; // wrote at least one sentence today
  revision: boolean; // revised today, or nothing was due
  revisionsDue: number; // revisions still waiting right now
  revisedToday: boolean;
  done: number; // how many of the three parts are done
  complete: boolean;
}

/** The daily goal: one word, one revision, one sentence. */
export function goalStatus(totals: Totals, revisions: Record<string, RevisionSchedule>, today = dayKey()): GoalStatus {
  const t = totals[today]?.t ?? {};
  const word = (t.word_learned ?? 0) > 0;
  const sentence = SENTENCE_TYPES.some((x) => (t[x] ?? 0) > 0);
  const revisedToday = (t.revision ?? 0) > 0;
  const revisionsDue = Object.values(revisions).filter((r) => ["today", "overdue"].includes(dueState(r, today))).length;
  // With nothing due, the revision part is already taken care of for the day.
  const revision = revisedToday || revisionsDue === 0;
  const done = [word, sentence, revision].filter(Boolean).length;
  return { word, sentence, revision, revisionsDue, revisedToday, done, complete: done === 3 };
}

/** Days on which the daily goal was completed. */
export function goalDays(totals: Totals): Set<string> {
  return new Set(Object.keys(totals).filter((d) => (totals[d].t.goal_met ?? 0) > 0));
}

/** Consecutive days with the goal completed, ending today (or yesterday if today's isn't done yet). */
export function goalStreak(totals: Totals, today = dayKey()): number {
  const days = goalDays(totals);
  let cursor = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(cursor)) {
    n++;
    cursor = addDays(cursor, -1);
  }
  return n;
}

export const STREAK_TARGETS = [3, 7, 14, 30, 60, 100, 180, 365, 500, 730, 1000];

/** The next streak to aim for, and how far along the learner is towards it. */
export function streakTarget(streak: number): { target: number; previous: number; remaining: number; progress: number } {
  const target = STREAK_TARGETS.find((m) => m > streak) ?? (Math.floor(streak / 500) + 1) * 500;
  const previous = [...STREAK_TARGETS].reverse().find((m) => m <= streak) ?? 0;
  return { target, previous, remaining: target - streak, progress: (streak - previous) / (target - previous) };
}
