import { useMemo } from "react";
import { useStore } from "@/store/useStore";
import { dayTotals, type Totals } from "./stats";

/** Activity per day for the current learner, combining recent events with the summary of older days. */
export function useTotals(): Totals {
  const activity = useStore((s) => s.activity);
  const summary = useStore((s) => s.activitySummary);
  return useMemo(() => dayTotals(activity, summary), [activity, summary]);
}
