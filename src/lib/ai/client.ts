"use client";
import type { AIProfile } from "@/lib/types";
import { useStore } from "@/store/useStore";

export class ClientAIError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

type Msg = { role: "system" | "user" | "assistant"; content: string };

interface CallOptions {
  temperature?: number;
  maxTokens?: number;
  json?: boolean;
}

/** All AI requests go through the in-browser handlers in localApi.ts, which call Groq with the key saved on this device. */
export async function callAI(profile: AIProfile, messages: Msg[], opts: CallOptions = {}): Promise<string> {
  const { settings, setRecommended } = useStore.getState();
  const model = settings.manualModel || settings.recommended[profile] || null;
  let res: Response;
  try {
    res = await fetch("/api/ai/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ profile, model, messages, ...opts }),
    });
  } catch {
    throw new ClientAIError("network", "You appear to be offline. Check your connection and try again.");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    throw new ClientAIError(data?.error?.code ?? "unknown", data?.error?.message ?? `Request failed (${res.status}).`);
  }
  if (data.fallback && data.model) {
    // The chosen model disappeared; remember the replacement.
    setRecommended(profile, data.model);
    if (settings.manualModel) useStore.getState().setManualModel(null);
  }
  return data.content as string;
}

export function parseJSON<T>(raw: string): T {
  const cleaned = raw.replace(/```json|```/g, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1) throw new ClientAIError("bad_json", "The AI response wasn't in the expected format. Try again.");
  try {
    return JSON.parse(cleaned.slice(start, end + 1)) as T;
  } catch {
    throw new ClientAIError("bad_json", "The AI response wasn't in the expected format. Try again.");
  }
}

export async function callAIJson<T>(profile: AIProfile, system: string, user: string, opts: CallOptions = {}): Promise<T> {
  const run = async () =>
    parseJSON<T>(
      await callAI(
        profile,
        [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        { ...opts, json: true }
      )
    );
  try {
    return await run();
  } catch (e) {
    if (e instanceof ClientAIError && e.code === "bad_json") return run(); // one retry
    throw e;
  }
}

export function errorMessage(e: unknown): string {
  if (e instanceof Error) return e.message;
  return "Something went wrong. Try again.";
}
