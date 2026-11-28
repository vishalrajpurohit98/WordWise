"use client";
import { useStore } from "./useStore";
import { STARTER_WORDS } from "@/data/starterWords";
import { generateDailyWord } from "@/lib/ai/services";
import { getNamespace } from "@/lib/namespace";
import { dayKey } from "@/lib/utils";
import type { WordEntry } from "@/lib/types";

let inflight: { ns: string; promise: Promise<WordEntry | null> } | null = null;

export function getTodayWord(): WordEntry | null {
  const s = useStore.getState();
  const today = s.dailyHistory.find((h) => h.day === dayKey());
  return today ? s.words[today.wordId] ?? null : null;
}

/**
 * Ensures today has a word. Uses AI when connected; otherwise falls back to an
 * unused built-in starter word. Never repeats a word already in the library.
 */
export function ensureTodayWord(aiConfigured: boolean): Promise<WordEntry | null> {
  const existing = getTodayWord();
  if (existing) return Promise.resolve(existing);
  const ns = getNamespace();
  if (inflight && inflight.ns === ns) return inflight.promise;

  const promise = (async () => {
    const known = Object.values(useStore.getState().words).map((w) => w.word.toLowerCase());
    if (aiConfigured) {
      const content = await generateDailyWord(known);
      // The user may have signed out or switched accounts while we waited.
      if (getNamespace() !== ns) return null;
      return getTodayWord() ?? useStore.getState().addDailyWord(content, "ai");
    }
    const starter = STARTER_WORDS.find((w) => !known.includes(w.word.toLowerCase()));
    return starter ? useStore.getState().addDailyWord(starter, "starter") : null;
  })();

  // Clear the in-flight marker only after it has been stored (the starter path finishes synchronously).
  const entry = { ns, promise };
  inflight = entry;
  promise.finally(() => {
    if (inflight === entry) inflight = null;
  }).catch(() => {});
  return promise;
}
