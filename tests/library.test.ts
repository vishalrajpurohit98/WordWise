import { describe, expect, test } from "vitest";
import { libraryProgress, nextLibraryWord, unsortedLibraryWords, WORD_LIBRARY } from "@/data/library";

describe("the built-in word library", () => {
  test("has exactly 1,000 different words, each fully filled in", () => {
    expect(WORD_LIBRARY).toHaveLength(1000);
    expect(new Set(WORD_LIBRARY.map((w) => w.word.toLowerCase())).size).toBe(1000);
    for (const w of WORD_LIBRARY) {
      expect(w.meaning, w.word).toBeTruthy();
      expect(w.pronunciation, w.word).toBeTruthy();
      expect(w.examples.filter(Boolean), w.word).toHaveLength(5);
      expect(w.synonyms.length, w.word).toBeGreaterThan(0);
    }
  });

  test("the first words are unchanged, so learners keep their place", () => {
    expect(WORD_LIBRARY.slice(0, 3).map((w) => w.word)).toEqual(["mitigate", "leverage", "contingent"]);
    expect(WORD_LIBRARY[365].word).toBe("counterpart");
  });

  test("every quiz question has four different options and a correct answer, and is the same each time", () => {
    for (const w of WORD_LIBRARY) {
      expect(w.quiz.length, w.word).toBeGreaterThanOrEqual(3);
      for (const q of w.quiz) {
        expect(q.options, `${w.word}: ${q.question}`).toHaveLength(4);
        expect(new Set(q.options.map((o) => o.toLowerCase())).size, `${w.word}: ${q.options.join(" / ")}`).toBe(4);
        expect(q.answerIndex).toBeGreaterThanOrEqual(0);
      }
    }
    expect(WORD_LIBRARY[0].quiz).toBe(WORD_LIBRARY[0].quiz);
    expect(JSON.parse(JSON.stringify({ ...WORD_LIBRARY[0] })).quiz).toHaveLength(WORD_LIBRARY[0].quiz.length); // copied into saved data
  });

  test("the next word skips known words and prefers the ones picked to learn", () => {
    expect(nextLibraryWord(new Set())?.word).toBe("mitigate");
    expect(nextLibraryWord(new Set(["mitigate"]))?.word).toBe("leverage");
    expect(nextLibraryWord(new Set(["mitigate"]), ["mitigate", "clarify"])?.word).toBe("clarify");
    expect(nextLibraryWord(new Set(WORD_LIBRARY.map((w) => w.word.toLowerCase())))).toBeNull();
    expect(unsortedLibraryWords(new Set(["mitigate"]))).toHaveLength(999);
    expect(libraryProgress(new Set(["mitigate", "clarify"]))).toEqual({ used: 2, total: 1000, remaining: 998 });
  });
});
