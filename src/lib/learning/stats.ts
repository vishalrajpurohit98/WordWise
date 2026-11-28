import type { ActivityEvent, ActivityType } from "@/lib/types";
import { addDays, dayKey } from "@/lib/utils";

export function activeDays(events: ActivityEvent[]): Set<string> {
  return new Set(events.map((e) => e.day));
}

/** Consecutive days with activity, ending today (or yesterday if nothing yet today). */
export function currentStreak(events: ActivityEvent[], today = dayKey()): number {
  const days = activeDays(events);
  let cursor = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(cursor)) {
    n++;
    cursor = addDays(cursor, -1);
  }
  return n;
}

export function longestStreak(events: ActivityEvent[]): number {
  const days = [...activeDays(events)].sort();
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

export function didToday(events: ActivityEvent[], types: ActivityType[], today = dayKey()) {
  return events.some((e) => e.day === today && types.includes(e.type));
}

export function countOf(events: ActivityEvent[], type: ActivityType) {
  return events.filter((e) => e.type === type).length;
}

export function quizAccuracy(events: ActivityEvent[]): { correct: number; total: number } {
  return events
    .filter((e) => e.type === "quiz" && typeof e.total === "number")
    .reduce((a, e) => ({ correct: a.correct + (e.score ?? 0), total: a.total + (e.total ?? 0) }), { correct: 0, total: 0 });
}

export function dailySeries(events: ActivityEvent[], days: number, today = dayKey()) {
  const out: { day: string; count: number; words: number; grammar: number; practice: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = addDays(today, -i);
    const evs = events.filter((e) => e.day === d);
    out.push({
      day: d,
      count: evs.length,
      words: evs.filter((e) => e.type === "word_learned").length,
      grammar: evs.filter((e) => e.type === "grammar_completed").length,
      practice: evs.filter((e) => ["quiz", "sentence_check", "word_practice", "interview_answer", "revision"].includes(e.type)).length,
    });
  }
  return out;
}
