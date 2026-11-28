/**
 * WordWise has no backend. The UI talks to these local "/api/ai/*" handlers,
 * which call Groq directly from the browser (Groq allows cross-origin requests).
 * The Groq key is saved in this browser (per account) and, when signed in, in the user's own Firestore data.
 */
import { filterTextModels, pickModel, recommendAll } from "@/lib/ai/modelSelection";
import type { AIProfile, ModelInfo } from "@/lib/types";
import { accountHooks, groqKeyName } from "@/lib/namespace";

const base = () => localStorage.getItem("ww-groq-base") || "https://api.groq.com/openai/v1";

function getKey(): string | null {
  return localStorage.getItem(groqKeyName());
}
function mask(k: string) {
  return k.length < 10 ? "••••" : `${k.slice(0, 4)}••••••••${k.slice(-4)}`;
}

class AIError extends Error {
  constructor(public code: string, message: string, public status = 500) {
    super(message);
  }
}

const json = (obj: unknown, status = 200) => new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json" } });
const fail = (e: unknown) =>
  e instanceof AIError ? json({ error: { code: e.code, message: e.message } }, e.status) : json({ error: { code: "internal", message: "Something went wrong." } }, 500);

async function groq(path: string, key: string, init?: RequestInit) {
  let res: Response;
  try {
    res = await realFetch(`${base()}${path}`, {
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
  if (res.status === 401) throw new AIError("invalid_key", "Your Groq API key was rejected. Check it in AI Settings.", 401);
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

async function handle(path: string, method: string, body: any, search: URLSearchParams): Promise<Response> {
  try {
    if (path === "/api/ai/settings") {
      if (method === "GET") {
        const k = getKey();
        // "cookie" keeps the shared settings UI behaving as "user-provided key".
        return json({ configured: !!k, source: k ? "cookie" : null, masked: k ? mask(k) : null });
      }
      if (method === "DELETE") {
        localStorage.removeItem(groqKeyName());
        accountHooks.onGroqKeyChange?.(null);
        modelCache = null;
        return json({ ok: true });
      }
      const key = String(body?.apiKey ?? "").trim();
      if (key.length < 20 || /\s/.test(key)) throw new AIError("invalid_format", "That doesn't look like a Groq API key. It usually starts with gsk_.", 400);
      const models = await listModels(key, true);
      localStorage.setItem(groqKeyName(), key);
      accountHooks.onGroqKeyChange?.(key);
      return json({ ok: true, masked: mask(key), models, recommended: recommendAll(models) });
    }

    const key = getKey();
    if (!key) throw new AIError("no_key", "No Groq API key is set. Add one in AI Settings.", 401);

    if (path === "/api/ai/models") {
      const models = await listModels(key, search.get("refresh") === "1");
      if (!models.length) throw new AIError("no_models", "Groq returned no text models for this key.", 404);
      return json({ models, recommended: recommendAll(models) });
    }

    if (path === "/api/ai/test") {
      const model = body?.model || pickModel("tutor", await listModels(key));
      if (!model) throw new AIError("no_models", "No suitable model found.", 404);
      const t = Date.now();
      const reply = await complete(key, { model, messages: [{ role: "user", content: 'Reply with exactly: "Connection works."' }], maxTokens: 20, temperature: 0 });
      return json({ ok: true, model, reply, ms: Date.now() - t });
    }

    if (path === "/api/ai/chat") {
      const profile = body.profile as AIProfile;
      let model: string | null = body.model ?? null;
      let fallback = false;
      if (!model) model = pickModel(profile, await listModels(key));
      if (!model) throw new AIError("no_models", "No suitable AI model is available for your key.", 404);
      const params = { messages: body.messages, temperature: body.temperature, maxTokens: body.maxTokens, json: body.json };
      let content: string;
      try {
        content = await complete(key, { ...params, model });
      } catch (e) {
        if (!(e instanceof AIError) || e.code !== "model_unavailable") throw e;
        const alt = pickModel(profile, await listModels(key, true), [model]);
        if (!alt) throw new AIError("no_models", "The selected model is unavailable and no alternative was found.", 404);
        model = alt;
        fallback = true;
        content = await complete(key, { ...params, model });
      }
      return json({ content, model, fallback });
    }
    return json({ error: { code: "not_found", message: "Unknown request." } }, 404);
  } catch (e) {
    return fail(e);
  }
}

const realFetch: typeof fetch = window.fetch.bind(window);

export function installBrowserApi() {
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url.startsWith("/api/ai/")) {
      const [path, q = ""] = url.split("?");
      let body: unknown = null;
      try { body = init?.body ? JSON.parse(String(init.body)) : null; } catch {}
      return handle(path, (init?.method ?? "GET").toUpperCase(), body, new URLSearchParams(q));
    }
    return realFetch(input, init);
  };
}
