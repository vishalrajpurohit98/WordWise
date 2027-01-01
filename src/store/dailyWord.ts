import { useStore } from "./useStore";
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
 * Ensures today has a word. By default it comes from the built-in 1,000-word library
 * (no AI needed). If the person chose AI words and Groq is connected, the AI picks one
 * instead. Words never repeat, and words marked "I know this" are never chosen.
 */
export function ensureTodayWord(aiConfigured: boolean): Promise<WordEntry | null> {
  const existing = getTodayWord();
  if (existing) return Promise.resolve(existing);
  const ns = getNamespace();
  if (inflight && inflight.ns === ns) return inflight.promise;

  const promise = (async () => {
    const state = useStore.getState();
    const known = new Set([...Object.values(state.words).map((w) => w.word.toLowerCase()), ...state.knownWords]);
    const fromLibrary = async () => {
      // The library is large, so it is only downloaded when a new word is actually needed.
      const { nextLibraryWord } = await import("@/data/library");
      if (getNamespace() !== ns) return null; // signed out / switched account while loading
      const next = nextLibraryWord(known, state.queuedWords);
      return next ? getTodayWord() ?? useStore.getState().addDailyWord(next, "starter") : null;
    };
    const fromAI = async () => {
      const content = await generateDailyWord([...known]);
      if (getNamespace() !== ns) return null; // signed out / switched account while waiting
      return getTodayWord() ?? useStore.getState().addDailyWord(content, "ai");
    };

    if (state.preferences.dailySource === "ai" && aiConfigured) return fromAI();
    // Library first; when every library word is used, continue with AI if it's connected.
    return (await fromLibrary()) ?? (aiConfigured ? fromAI() : null);
  })();

  const entry = { ns, promise };
  inflight = entry;
  promise.finally(() => {
    if (inflight === entry) inflight = null;
  }).catch(() => {});
  return promise;
}
