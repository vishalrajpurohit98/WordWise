import type { ActivityEvent, ActivitySummary, ActivityType, DayTotals } from "@/lib/types";
import { addDays, dayKey } from "@/lib/utils";

/** Activity per day (YYYY-MM-DD), from both recent events and the summary of older days. */
export type Totals = Record<string, DayTotals>;

const PRACTICE: ActivityType[] = ["quiz", "sentence_check", "word_practice", "interview_answer", "revision"];
const emptyDay = (): DayTotals => ({ n: 0, t: {} });

function addEvent(d: DayTotals, e: ActivityEvent) {
  if (e.type !== "goal_met") d.n++;
  d.t[e.type] = (d.t[e.type] ?? 0) + 1;
  if (e.type === "quiz" && typeof e.total === "number") {
    d.qs = (d.qs ?? 0) + (e.score ?? 0);
    d.qt = (d.qt ?? 0) + e.total;
  }
}

/** Adds everything up per day. Events on days the summary already covers are not counted twice. */
export function dayTotals(events: ActivityEvent[], summary?: ActivitySummary): Totals {
  const out: Totals = {};
  const through = summary?.through ?? "";
  for (const [day, d] of Object.entries(summary?.days ?? {})) out[day] = { ...d, t: { ...d.t } };
  for (const e of events) {
    if (through && e.day <= through) continue;
    addEvent((out[e.day] ??= emptyDay()), e);
  }
  return out;
}

export function activeDays(totals: Totals): Set<string> {
  return new Set(Object.keys(totals).filter((d) => totals[d].n > 0));
}

/** Consecutive days with activity, ending today (or yesterday if nothing yet today). */
export function currentStreak(totals: Totals, today = dayKey()): number {
  const days = activeDays(totals);
  let cursor = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(cursor)) {
    n++;
    cursor = addDays(cursor, -1);
  }
  return n;
}

export function longestStreak(totals: Totals): number {
  const days = [...activeDays(totals)].sort();
  let best = 0;
  let run = 0;
  let prev = "";
  for (const d of days) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

export function didToday(totals: Totals, types: ActivityType[], today = dayKey()) {
  const t = totals[today]?.t ?? {};
  return types.some((x) => (t[x] ?? 0) > 0);
}

export function countOf(totals: Totals, type: ActivityType) {
  return Object.values(totals).reduce((a, d) => a + (d.t[type] ?? 0), 0);
}

export function quizAccuracy(totals: Totals): { correct: number; total: number } {
  return Object.values(totals).reduce((a, d) => ({ correct: a.correct + (d.qs ?? 0), total: a.total + (d.qt ?? 0) }), { correct: 0, total: 0 });
}

export function dailySeries(totals: Totals, days: number, today = dayKey()) {
  const out: { day: string; count: number; words: number; grammar: number; practice: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = addDays(today, -i);
    const d = totals[day] ?? emptyDay();
    out.push({
      day,
      count: d.n,
      words: d.t.word_learned ?? 0,
      grammar: d.t.grammar_completed ?? 0,
      practice: PRACTICE.reduce((a, x) => a + (d.t[x] ?? 0), 0),
    });
  }
  return out;
}

export const KEEP_EVENT_DAYS = 60;
export const MAX_EVENTS = 2500;
const MIN_EVENT_DAYS = 7;

/**
 * Folds old activity events into daily totals so the history stays small enough to save and sync.
 * Events from the last 60 days are kept as they are (fewer days if there are more than 2,500 of them,
 * but always the last week). Returns null when there is nothing to fold.
 */
export function compactActivity(
  activity: ActivityEvent[],
  summary: ActivitySummary,
  today = dayKey()
): { activity: ActivityEvent[]; activitySummary: ActivitySummary } | null {
  let cutoff = addDays(today, -KEEP_EVENT_DAYS); // days up to and including this one are summarised
  if (summary.through > cutoff) cutoff = summary.through;

  // Too many events even after that? Summarise more days, oldest first.
  const perDay: Record<string, number> = {};
  for (const e of activity) if (e.day > cutoff) perDay[e.day] = (perDay[e.day] ?? 0) + 1;
  let kept = Object.values(perDay).reduce((a, n) => a + n, 0);
  const latestCutoff = addDays(today, -MIN_EVENT_DAYS);
  for (const day of Object.keys(perDay).sort()) {
    if (kept <= MAX_EVENTS || day > latestCutoff) break;
    kept -= perDay[day];
    cutoff = day;
  }

  if (!activity.some((e) => e.day <= cutoff)) return null;
  const days: Record<string, DayTotals> = { ...summary.days };
  const touched = new Set<string>();
  for (const e of activity) {
    if (e.day > cutoff) continue;
    if (summary.through && e.day <= summary.through) continue; // already counted (e.g. sent again by an older copy of the app)
    if (!touched.has(e.day)) {
      days[e.day] = days[e.day] ? { ...days[e.day], t: { ...days[e.day].t } } : emptyDay();
      touched.add(e.day);
    }
    addEvent(days[e.day], e);
  }
  return { activity: activity.filter((e) => e.day > cutoff), activitySummary: { through: cutoff, days } };
}
