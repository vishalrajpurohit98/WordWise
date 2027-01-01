import type { AIProfile } from "@/lib/types";
import { useStore } from "@/store/useStore";
import { AIError, chat, type ChatMessage } from "./groq";

/** Errors from AI calls carry a short `code` (e.g. "rate_limited", "bad_json") and a message that is safe to show. */
export { AIError as ClientAIError };

type Msg = ChatMessage;

interface CallOptions {
  temperature?: number;
  maxTokens?: number;
  json?: boolean;
}

/** Sends a chat request to Groq using the model chosen for this kind of task. */
export async function callAI(profile: AIProfile, messages: Msg[], opts: CallOptions = {}): Promise<string> {
  const { settings, setRecommended } = useStore.getState();
  const model = settings.manualModel || settings.recommended[profile] || null;
  const res = await chat({ profile, model, messages, ...opts });
  if (res.fallback) {
    // The chosen model disappeared; remember the replacement.
    setRecommended(profile, res.model);
    if (settings.manualModel) useStore.getState().setManualModel(null);
  }
  return res.content;
}

export function parseJSON<T>(raw: string): T {
  const cleaned = raw.replace(/```json|```/g, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1) throw new AIError("bad_json", "The AI response wasn't in the expected format. Try again.");
  try {
    return JSON.parse(cleaned.slice(start, end + 1)) as T;
  } catch {
    throw new AIError("bad_json", "The AI response wasn't in the expected format. Try again.");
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
    if (e instanceof AIError && e.code === "bad_json") return run(); // one retry
    throw e;
  }
}

export function errorMessage(e: unknown): string {
  if (e instanceof Error) return e.message;
  return "Something went wrong. Try again.";
}
