"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";

interface AIStatus {
  loading: boolean;
  configured: boolean;
  source: "env" | "cookie" | null;
  masked: string | null;
  refresh: () => Promise<void>;
}

const Ctx = createContext<AIStatus>({ loading: true, configured: false, source: null, masked: null, refresh: async () => {} });

export function AIStatusProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<Omit<AIStatus, "refresh">>({ loading: true, configured: false, source: null, masked: null });
  const refresh = useCallback(async () => {
    try {
      const r = await fetch("/api/ai/settings", { cache: "no-store" });
      const j = await r.json();
      setState({ loading: false, configured: !!j.configured, source: j.source, masked: j.masked });
    } catch {
      setState((s) => ({ ...s, loading: false }));
    }
  }, []);
  useEffect(() => {
    refresh();
    window.addEventListener("ww-account-changed", refresh);
    return () => window.removeEventListener("ww-account-changed", refresh);
  }, [refresh]);
  return <Ctx.Provider value={{ ...state, refresh }}>{children}</Ctx.Provider>;
}

export const useAIStatus = () => useContext(Ctx);
