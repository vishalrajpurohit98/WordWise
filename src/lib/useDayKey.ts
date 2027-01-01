// Today's date as a value that updates itself, so screens left open overnight move on to the new day.
import { useSyncExternalStore } from "react";
import { dayKey } from "@/lib/utils";

let current = dayKey();
const listeners = new Set<() => void>();
let stop: (() => void) | null = null;

function check() {
  const now = dayKey();
  if (now === current) return;
  current = now;
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  if (!stop) {
    check();
    // A timer alone is not enough: browsers pause timers in background tabs and sleeping devices.
    const id = setInterval(check, 30_000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    stop = () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }
  return () => {
    listeners.delete(cb);
    if (!listeners.size && stop) {
      stop();
      stop = null;
    }
  };
}

/** The local calendar day (YYYY-MM-DD). Components using it re-render when the day changes. */
export function useDayKey(): string {
  return useSyncExternalStore(subscribe, () => current, () => current);
}
