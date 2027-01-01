import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { keyStatus } from "@/lib/ai/groq";

interface AIStatus {
  loading: boolean;
  configured: boolean;
  masked: string | null;
  refresh: () => Promise<void>;
}

const Ctx = createContext<AIStatus>({ loading: true, configured: false, masked: null, refresh: async () => {} });

export function AIStatusProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<Omit<AIStatus, "refresh">>({ loading: true, configured: false, masked: null });
  const refresh = useCallback(async () => {
    setState({ loading: false, ...keyStatus() });
  }, []);
  useEffect(() => {
    refresh();
    window.addEventListener("ww-account-changed", refresh);
    return () => window.removeEventListener("ww-account-changed", refresh);
  }, [refresh]);
  return <Ctx.Provider value={{ ...state, refresh }}>{children}</Ctx.Provider>;
}

export const useAIStatus = () => useContext(Ctx);
