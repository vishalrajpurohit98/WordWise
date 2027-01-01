"use client";
import { useCallback, useEffect, useState } from "react";
import { useStore } from "@/store/useStore";
import { useAIStatus } from "@/store/aiStatus";
import { ensureTodayWord } from "@/store/dailyWord";
import { errorMessage } from "@/lib/ai/client";
import { dayKey } from "@/lib/utils";
import { useDayKey } from "@/lib/useDayKey";

/** Loads (or creates) today's word. Returns loading/error state for the UI. */
export function useTodayWord() {
  const { configured, loading: statusLoading } = useAIStatus();
  const day = useDayKey(); // changes at midnight, so an app left open gets the new day's word
  const word = useStore((s) => {
    const h = s.dailyHistory.find((x) => x.day === day);
    return h ? s.words[h.wordId] ?? null : null;
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exhausted, setExhausted] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const w = await ensureTodayWord(configured);
      setExhausted(!w && !useStore.getState().dailyHistory.some((h) => h.day === dayKey()));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [configured]);

  useEffect(() => {
    if (!statusLoading && !word) load();
  }, [statusLoading, word, load]);

  return { word, loading: loading || (statusLoading && !word), error, exhausted, retry: load, configured };
}
