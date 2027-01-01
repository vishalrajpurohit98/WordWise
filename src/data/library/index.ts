/**
 * The built-in word library: 1,000 workplace words, one for each day (enough for nearly three years).
 * The first 366 are the original advanced set; words7 onwards add everyday professional vocabulary.
 * Compact entries are expanded here into full lessons, with quizzes generated from the
 * word's own content.
 */
import type { CommonMistake, Difficulty, QuizQuestion, WordContent } from "@/lib/types";
import w1 from "./words1";
import w2 from "./words2";
import w3 from "./words3";
import w4 from "./words4";
import w5 from "./words5";
import w6 from "./words6";
import w7 from "./words7";
import w8 from "./words8";
import w9 from "./words9";
import w10 from "./words10";
import w11 from "./words11";
import w12 from "./words12";
import w13 from "./words13";
import w14 from "./words14";
import w15 from "./words15";
import w16 from "./words16";

export const CATEGORY_NAMES: Record<string, string> = {
  M: "Meetings & discussions",
  E: "Emails & writing",
  P: "Planning & time",
  S: "Problem solving",
  F: "Feelings & opinions",
  T: "Teamwork & people",
  C: "Customers & clients",
  G: "Everyday conversation",
  L: "Linking words",
  W: "Work & tasks",
};
const LEVELS: Record<string, Difficulty> = { b: "beginner", i: "intermediate", u: "upper-intermediate", a: "advanced" };

interface Raw {
  word: string; pos: string; pron: string; level: Difficulty; category: string; meaning: string;
  use: string; avoid: string; synonyms: string[]; opposites: string[]; sentences: string[]; mistake?: CommonMistake;
}

const list = (s: string) => (s && s !== "-" ? s.split(",").map((x) => x.trim()).filter(Boolean) : []);

function parse(block: string): Raw[] {
  return block.split("\n").map((l) => l.trim().replace(/\s*\|\s*$/, "")).filter(Boolean).map((line) => {
    const p = line.split(" | ").map((x) => x.trim());
    const [wrong, right, why] = (p[15] || "").split(" > ");
    return {
      word: p[0], pos: p[1], pron: p[2], level: LEVELS[p[3]] ?? "intermediate", category: CATEGORY_NAMES[p[4]] ?? "General",
      meaning: p[5], use: p[6], avoid: p[7], synonyms: list(p[8]), opposites: list(p[9]), sentences: p.slice(10, 15),
      mistake: wrong && right ? { wrong, right, why: why ?? "" } : undefined,
    };
  });
}

// Small seeded random generator so each word's quiz is the same every time (and on every device).
function seeded(word: string) {
  let h = 2166136261;
  for (const c of word) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}
function pick<T>(arr: T[], n: number, rnd: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, n);
}
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const mainPos = (pos: string) => pos.split("/")[0].replace("phrasal verb", "verb");

function buildQuiz(r: Raw, all: Raw[]): QuizQuestion[] {
  const rnd = seeded(r.word);
  const q: QuizQuestion[] = [];
  const mk = (question: string, correct: string, wrong: string[], explanation: string) => {
    // Drop repeated options (two words can share a synonym) and anything equal to the answer.
    const seen = new Set([correct.toLowerCase()]);
    const distinct = wrong.filter((w) => w && !seen.has(w.toLowerCase()) && !!seen.add(w.toLowerCase()));
    const options = pick([correct, ...distinct.slice(0, 3)], 4, rnd);
    q.push({ id: `lib-${r.word}-${q.length}`, question, options, answerIndex: options.indexOf(correct), explanation });
  };
  const samePos = all.filter((o) => o.word !== r.word && mainPos(o.pos) === mainPos(r.pos));
  const pool = samePos.length >= 3 ? samePos : all.filter((o) => o.word !== r.word);

  // 1. Meaning
  mk(`What does "${r.word}" mean?`, r.meaning, pick(pool, 8, rnd).map((o) => o.meaning), `"${r.word}" means: ${r.meaning}`);

  // 2. Fill in the blank (two different example sentences)
  const first = r.word.split(" ")[0];
  const stem = first.toLowerCase().slice(0, Math.max(4, first.length - 2));
  const re = new RegExp(`\\b${escapeRe(stem)}[a-z]*(\\s+(up|out|back to|forward to|base|late|track))?\\b`, "i");
  const usable = r.sentences.filter((s) => re.test(s));
  for (const s of pick(usable, 2, rnd)) {
    const answer = s.match(re)![0];
    const others = pick(pool, 8, rnd).map((o) => o.word);
    mk(`Choose the word that fits: "${s.replace(re, "_____")}"`, answer, others, `The full sentence is: "${s}"`);
  }

  // 3. Closest meaning
  if (r.synonyms.length) {
    const syn = r.synonyms[0];
    const wrong = pick(pool.filter((o) => o.synonyms.length && !r.synonyms.includes(o.synonyms[0])), 8, rnd).map((o) => o.synonyms[0]);
    mk(`Which is closest in meaning to "${r.word}"?`, syn, wrong, `"${syn}" is a synonym of "${r.word}". Others: ${r.synonyms.slice(1).join(", ") || "none"}.`);
  }
  return q;
}

function toContent(r: Raw, all: Raw[]): WordContent {
  const [pro, meeting, email, everyday, extra] = r.sentences;
  const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
  return {
    word: r.word,
    pronunciation: r.pron,
    partOfSpeech: r.pos,
    meaning: r.meaning,
    difficulty: r.level,
    category: r.category,
    whyUseful: `Use it ${lowerFirst(r.use)}`,
    whenToUse: [r.use],
    whenNotToUse: r.avoid && r.avoid !== "-" ? [r.avoid] : [],
    examples: [pro, meeting, email, everyday, extra],
    usage: { professional: [pro], meeting: [meeting], email: [email], everyday: [everyday, extra] },
    synonyms: r.synonyms,
    alternatives: [],
    commonMistakes: r.mistake ? [r.mistake] : [],
    opposites: r.opposites,
    quiz: [], // replaced below by a quiz that is built the first time it's needed
  };
}

/** Building 1,000 quizzes up front would slow the app's start, so each is made on first use. */
function withLazyQuiz(content: WordContent, r: Raw, all: Raw[]): WordContent {
  let quiz: QuizQuestion[] | null = null;
  Object.defineProperty(content, "quiz", { enumerable: true, configurable: true, get: () => (quiz ??= buildQuiz(r, all)) });
  return content;
}

const raw = [w1, w2, w3, w4, w5, w6, w7, w8, w9, w10, w11, w12, w13, w14, w15, w16].flatMap(parse);

/** All built-in words in learning order (one per day). */
export const WORD_LIBRARY: WordContent[] = raw.map((r) => withLazyQuiz(toContent(r, raw), r, raw));

/**
 * The next word to teach. `known` holds every word already studied or marked as known.
 * Words the learner picked out in "Sort new words" come first, in the order they were picked.
 */
export function nextLibraryWord(known: Set<string>, preferred: string[] = []): WordContent | null {
  for (const p of preferred) {
    if (known.has(p)) continue;
    const hit = WORD_LIBRARY.find((w) => w.word.toLowerCase() === p);
    if (hit) return hit;
  }
  return WORD_LIBRARY.find((w) => !known.has(w.word.toLowerCase())) ?? null;
}

/** Library words not yet studied, marked as known, or picked to learn: the ones still to sort. */
export function unsortedLibraryWords(seen: Set<string>): WordContent[] {
  return WORD_LIBRARY.filter((w) => !seen.has(w.word.toLowerCase()));
}

export function libraryProgress(known: Set<string>) {
  const used = WORD_LIBRARY.filter((w) => known.has(w.word.toLowerCase())).length;
  return { used, total: WORD_LIBRARY.length, remaining: WORD_LIBRARY.length - used };
}
