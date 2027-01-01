/**
 * Groq access. WordWise has no backend: these functions call Groq straight from the browser
 * (Groq allows cross-origin requests) with the key the person saved in Settings.
 * The key is kept in this browser (per account) and, when signed in, in the user's own Firestore data.
 */
import { filterTextModels, pickModel, recommendAll } from "@/lib/ai/modelSelection";
import type { AIProfile, ModelInfo } from "@/lib/types";
import { accountHooks, groqKeyName } from "@/lib/namespace";

const BASE = "https://api.groq.com/openai/v1";

function getKey(): string | null {
  return localStorage.getItem(groqKeyName());
}
function mask(k: string) {
  return k.length < 10 ? "••••" : `${k.slice(0, 4)}••••••••${k.slice(-4)}`;
}

export class AIError extends Error {
  constructor(public code: string, message: string, public status = 500) {
    super(message);
  }
}

async function groq(path: string, key: string, init?: RequestInit) {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(60_000),
    });
  } catch (e) {
    const t = e instanceof Error && e.name === "TimeoutError";
    throw new AIError(t ? "timeout" : "network", t ? "Groq took too long to respond. Try again." : "Couldn't reach Groq. Check your internet connection and try again.", 504);
  }
  if (res.ok) return res;
  let msg = "", code = "";
  try { const j = await res.json(); msg = j?.error?.message ?? ""; code = j?.error?.code ?? ""; } catch {}
  if (res.status === 401) throw new AIError("invalid_key", "Your Groq API key was rejected. Check it in Settings.", 401);
  if (res.status === 429) {
    const ra = Number(res.headers.get("retry-after")) || 0;
    throw new AIError("rate_limited", `Groq's rate limit was reached.${ra ? ` Try again in about ${Math.ceil(ra)} seconds.` : " Wait a moment and try again."}`, 429);
  }
  if (code === "model_not_found" || code === "model_decommissioned" || /model.*(not exist|decommission|not found)/i.test(msg))
    throw new AIError("model_unavailable", "The selected model is no longer available.", 404);
  if (res.status === 400 && /response_format|json/i.test(msg)) throw new AIError("json_unsupported", msg, 400);
  if (res.status >= 500) throw new AIError("upstream", "Groq is having problems right now. Try again shortly.", 502);
  throw new AIError("bad_request", msg || `Groq returned an error (${res.status}).`, res.status);
}

let modelCache: { key: string; at: number; models: ModelInfo[] } | null = null;
async function listModels(key: string, force = false) {
  if (!force && modelCache && modelCache.key === key && Date.now() - modelCache.at < 600_000) return modelCache.models;
  const j = await (await groq("/models", key)).json();
  const models = filterTextModels(j?.data ?? []);
  modelCache = { key, at: Date.now(), models };
  return models;
}

async function complete(key: string, p: { model: string; messages: unknown[]; temperature?: number; maxTokens?: number; json?: boolean }) {
  const body: Record<string, unknown> = { model: p.model, messages: p.messages, temperature: p.temperature ?? 0.6, max_tokens: Math.min(p.maxTokens ?? 2048, 4096) };
  if (p.json) body.response_format = { type: "json_object" };
  let res: Response;
  try {
    res = await groq("/chat/completions", key, { method: "POST", body: JSON.stringify(body) });
  } catch (e) {
    if (!(e instanceof AIError) || e.code !== "json_unsupported") throw e;
    delete body.response_format;
    res = await groq("/chat/completions", key, { method: "POST", body: JSON.stringify(body) });
  }
  const j = await res.json();
  const content = String(j?.choices?.[0]?.message?.content ?? "").replace(/<think>[\s\S]*?<\/think>/g, "").trim();
  if (!content) throw new AIError("empty", "The AI returned an empty answer. Try again.", 502);
  return content;
}

type Recommended = Partial<Record<AIProfile, string>>;
export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

/** Whether a Groq key is saved on this device (for the current account). */
export function keyStatus(): { configured: boolean; masked: string | null } {
  const k = getKey();
  return { configured: !!k, masked: k ? mask(k) : null };
}

/** Checks the key with Groq, then saves it. */
export async function saveKey(apiKey: string): Promise<{ masked: string; models: ModelInfo[]; recommended: Recommended }> {
  const key = String(apiKey ?? "").trim();
  if (key.length < 20 || /\s/.test(key)) throw new AIError("invalid_format", "That doesn't look like a Groq API key. It usually starts with gsk_.", 400);
  const models = await listModels(key, true);
  localStorage.setItem(groqKeyName(), key);
  accountHooks.onGroqKeyChange?.(key);
  return { masked: mask(key), models, recommended: recommendAll(models) };
}

export function removeKey() {
  localStorage.removeItem(groqKeyName());
  accountHooks.onGroqKeyChange?.(null);
  modelCache = null;
}

function requireKey(): string {
  const key = getKey();
  if (!key) throw new AIError("no_key", "No Groq API key is set. Add one in Settings.", 401);
  return key;
}

export async function fetchModels(force = false): Promise<{ models: ModelInfo[]; recommended: Recommended }> {
  const models = await listModels(requireKey(), force);
  if (!models.length) throw new AIError("no_models", "Groq returned no text models for this key.", 404);
  return { models, recommended: recommendAll(models) };
}

export async function testConnection(preferred?: string | null): Promise<{ model: string; reply: string; ms: number }> {
  const key = requireKey();
  const model = preferred || pickModel("tutor", await listModels(key));
  if (!model) throw new AIError("no_models", "No suitable model found.", 404);
  const t = Date.now();
  const reply = await complete(key, { model, messages: [{ role: "user", content: 'Reply with exactly: "Connection works."' }], maxTokens: 20, temperature: 0 });
  return { model, reply, ms: Date.now() - t };
}

/** One chat completion. If the chosen model has been retired, another suitable one is used (`fallback` is then true). */
export async function chat(p: { profile: AIProfile; model?: string | null; messages: ChatMessage[]; temperature?: number; maxTokens?: number; json?: boolean }): Promise<{ content: string; model: string; fallback: boolean }> {
  const key = requireKey();
  let model = p.model || pickModel(p.profile, await listModels(key));
  if (!model) throw new AIError("no_models", "No suitable AI model is available for your key.", 404);
  const params = { messages: p.messages, temperature: p.temperature, maxTokens: p.maxTokens, json: p.json };
  try {
    return { content: await complete(key, { ...params, model }), model, fallback: false };
  } catch (e) {
    if (!(e instanceof AIError) || e.code !== "model_unavailable") throw e;
    const alt = pickModel(p.profile, await listModels(key, true), [model]);
    if (!alt) throw new AIError("no_models", "The selected model is unavailable and no alternative was found.", 404);
    model = alt;
    return { content: await complete(key, { ...params, model }), model, fallback: true };
  }
}
