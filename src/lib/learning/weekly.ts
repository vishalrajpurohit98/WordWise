import { addDays, dayKey, parseDay } from "@/lib/utils";
import { SENTENCE_TYPES } from "./goals";
import type { Totals } from "./stats";

/** The Monday of the week that contains `day`. */
export function weekStart(day = dayKey()): string {
  return addDays(day, -((parseDay(day).getDay() + 6) % 7));
}

export interface WeekSummary {
  start: string; // Monday
  end: string; // Sunday
  activeDays: number;
  goalDays: number;
  words: number;
  revisions: number;
  sentences: number;
  grammar: number;
  quizCorrect: number;
  quizTotal: number;
  activities: number;
}

export function weekSummary(totals: Totals, start: string): WeekSummary {
  const w: WeekSummary = { start, end: addDays(start, 6), activeDays: 0, goalDays: 0, words: 0, revisions: 0, sentences: 0, grammar: 0, quizCorrect: 0, quizTotal: 0, activities: 0 };
  for (let i = 0; i < 7; i++) {
    const d = totals[addDays(start, i)];
    if (!d) continue;
    if (d.n > 0) w.activeDays++;
    if ((d.t.goal_met ?? 0) > 0) w.goalDays++;
    w.words += d.t.word_learned ?? 0;
    w.revisions += d.t.revision ?? 0;
    w.sentences += SENTENCE_TYPES.reduce((a, x) => a + (d.t[x] ?? 0), 0);
    w.grammar += d.t.grammar_completed ?? 0;
    w.quizCorrect += d.qs ?? 0;
    w.quizTotal += d.qt ?? 0;
    w.activities += d.n;
  }
  return w;
}

/** This week so far, and the full week before it. */
export function weeklyRecap(totals: Totals, today = dayKey()) {
  const start = weekStart(today);
  return { thisWeek: weekSummary(totals, start), lastWeek: weekSummary(totals, addDays(start, -7)) };
}

/** A short, honest sentence about a finished week compared with the one before. */
export function recapHeadline(week: WeekSummary, before: WeekSummary): string {
  if (week.goalDays === 7) return "A perfect week: you met your goal every single day.";
  if (week.activeDays > before.activeDays && before.activeDays > 0) return `You studied on ${week.activeDays} days, up from ${before.activeDays} the week before.`;
  if (week.goalDays >= 5) return `You met your daily goal on ${week.goalDays} of 7 days. That is a strong week.`;
  if (week.activeDays >= 3) return `You studied on ${week.activeDays} days. One more day this week would beat it.`;
  return `You studied on ${week.activeDays} ${week.activeDays === 1 ? "day" : "days"}. A few minutes a day this week will build the habit.`;
}
