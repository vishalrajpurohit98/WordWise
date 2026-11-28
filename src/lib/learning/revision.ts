import type { RevisionSchedule, RevisionTaskType } from "@/lib/types";
import { addDays, dayKey, diffDays } from "@/lib/utils";

/**
 * Spaced repetition plan. Day 1 is the day the word is marked as learned.
 * Each stage is a task due `offset` days after day 1.
 */
export const REVISION_STAGES: { day: number; offset: number; type: RevisionTaskType; label: string; description: string }[] = [
  { day: 2, offset: 1, type: "quick", label: "Quick revision", description: "Recall the meaning from memory." },
  { day: 4, offset: 3, type: "sentence", label: "Sentence practice", description: "Write your own sentence with the word." },
  { day: 7, offset: 6, type: "quiz", label: "Quiz", description: "Answer questions about meaning and usage." },
  { day: 14, offset: 13, type: "review", label: "Revision", description: "Fill in the missing word in real sentences." },
  { day: 30, offset: 29, type: "retention", label: "Retention test", description: "A final test to check you still remember it." },
];

export const PASS_MARK = 0.7;

export function createSchedule(wordId: string, startDay = dayKey()): RevisionSchedule {
  return {
    wordId,
    startedOn: startDay,
    stage: 0,
    nextDue: addDays(startDay, REVISION_STAGES[0].offset),
    history: [],
    completed: false,
  };
}

/** Apply the result of an attempted revision task and return the updated schedule. */
export function applyRevisionResult(s: RevisionSchedule, score: number, today = dayKey()): RevisionSchedule {
  const stageDef = REVISION_STAGES[s.stage];
  if (!stageDef || s.completed) return s;
  const passed = score >= PASS_MARK;
  const history = [...s.history, { stage: s.stage, type: stageDef.type, date: today, score, passed }];

  if (!passed) {
    // Needs more practice: try the same stage again tomorrow.
    return { ...s, history, nextDue: addDays(today, 1) };
  }
  const nextStage = s.stage + 1;
  if (nextStage >= REVISION_STAGES.length) {
    return { ...s, history, stage: nextStage, completed: true, nextDue: today };
  }
  // Keep the original rhythm, but never schedule in the past or on the same day.
  const planned = addDays(s.startedOn, REVISION_STAGES[nextStage].offset);
  const gap = REVISION_STAGES[nextStage].offset - stageDef.offset;
  const nextDue = diffDays(planned, today) >= 1 ? planned : addDays(today, gap);
  return { ...s, history, stage: nextStage, nextDue };
}

export type DueState = "overdue" | "today" | "upcoming" | "completed";

export function dueState(s: RevisionSchedule, today = dayKey()): DueState {
  if (s.completed) return "completed";
  const d = diffDays(s.nextDue, today);
  if (d < 0) return "overdue";
  if (d === 0) return "today";
  return "upcoming";
}

/** Average score of all attempts, or null if none yet. */
export function averageScore(s: RevisionSchedule): number | null {
  if (!s.history.length) return null;
  return s.history.reduce((a, h) => a + h.score, 0) / s.history.length;
}
