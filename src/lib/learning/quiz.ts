import type { QuizQuestion, WordEntry } from "@/lib/types";
import { shuffle, uid } from "@/lib/utils";

const FALLBACK_DISTRACTORS = [
  "To stop something from happening",
  "To feel very tired after work",
  "To make something more expensive",
  "To leave without telling anyone",
  "To repeat the same mistake",
  "To arrive later than planned",
];

/** The first `n` distractors that differ from the answer and from each other. */
function distinct(answer: string, candidates: string[], n = 3): string[] {
  const seen = new Set([answer.trim().toLowerCase()]);
  const out: string[] = [];
  for (const c of candidates) {
    const k = c.trim().toLowerCase();
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(c);
    if (out.length === n) break;
  }
  return out;
}

/** Build a meaning question from local data (no AI needed). */
export function meaningQuestion(word: WordEntry, others: WordEntry[]): QuizQuestion {
  const pool = shuffle(others.filter((o) => o.id !== word.id).map((o) => o.meaning));
  const distractors = distinct(word.meaning, [...pool, ...shuffle(FALLBACK_DISTRACTORS)]);
  const options = shuffle([word.meaning, ...distractors]);
  return {
    id: uid("q"),
    question: `What does "${word.word}" mean?`,
    options,
    answerIndex: options.indexOf(word.meaning),
    explanation: `"${word.word}" means: ${word.meaning}`,
  };
}

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Fill-in-the-blank questions built from the word's own example sentences. */
export function clozeQuestions(word: WordEntry, others: WordEntry[], count = 3): QuizQuestion[] {
  const stem = word.word.toLowerCase().slice(0, Math.max(4, word.word.length - 2));
  const re = new RegExp(`\\b${escapeRe(stem)}[a-z]*\\b`, "i");
  const sentences = shuffle(
    [...word.examples, ...word.usage.professional, ...word.usage.meeting, ...word.usage.email].filter((s) => re.test(s))
  );
  const otherWords = shuffle(others.filter((o) => o.id !== word.id).map((o) => o.word));
  const fillers = ["postpone", "ignore", "celebrate", "borrow", "decorate", "complain"];
  return sentences.slice(0, count).map((s) => {
    const match = s.match(re)![0];
    const blanked = s.replace(re, "_____");
    const distractors = distinct(match, [...otherWords, ...shuffle(fillers)]);
    const options = shuffle([match, ...distractors]);
    return {
      id: uid("q"),
      question: `Choose the word that fits: "${blanked}"`,
      options,
      answerIndex: options.indexOf(match),
      explanation: `The full sentence is: "${s}"`,
    };
  });
}

export function buildRevisionQuiz(word: WordEntry, others: WordEntry[], kind: "quiz" | "review" | "retention"): QuizQuestion[] {
  if (kind === "review") {
    const cloze = clozeQuestions(word, others, 4);
    return cloze.length ? cloze : [meaningQuestion(word, others)];
  }
  const fromWord = shuffle(word.quiz ?? []).slice(0, kind === "retention" ? 3 : 2);
  const extra = kind === "retention" ? clozeQuestions(word, others, 2) : clozeQuestions(word, others, 1);
  return shuffle([meaningQuestion(word, others), ...fromWord, ...extra]);
}
