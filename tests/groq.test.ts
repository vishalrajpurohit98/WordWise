import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { AIError, chat, fetchModels, keyStatus, removeKey, saveKey } from "@/lib/ai/groq";
import { callAIJson, parseJSON } from "@/lib/ai/client";
import { pickModel } from "@/lib/ai/modelSelection";
import { accountHooks, groqKeyName } from "@/lib/namespace";

const KEY = "gsk_test_key_1234567890abcdef";
const MODELS = { data: [{ id: "llama-3.3-70b-versatile", context_window: 131072 }, { id: "llama-3.1-8b-instant", context_window: 131072 }, { id: "whisper-large-v3" }] };
const reply = (body: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });
const answer = (content: string) => reply({ choices: [{ message: { content } }] });
let calls: { url: string; body: any; auth: string }[] = [];
let respond: (url: string, body: any) => Response;

beforeEach(() => {
  calls = [];
  localStorage.clear();
  removeKey();
  respond = (url) => (url.endsWith("/models") ? reply(MODELS) : answer("Hello."));
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    calls.push({ url, body, auth: String((init?.headers as Record<string, string>)?.Authorization) });
    return respond(url, body);
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("Groq key", () => {
  test("a key is checked with Groq before it is saved, and only ever sent to Groq", async () => {
    const changed = vi.fn();
    accountHooks.onGroqKeyChange = changed;
    expect(keyStatus()).toEqual({ configured: false, masked: null });
    const r = await saveKey(`  ${KEY} `);
    expect(r.models.map((m) => m.id)).toEqual(["llama-3.1-8b-instant", "llama-3.3-70b-versatile"]); // speech model filtered out
    expect(localStorage.getItem(groqKeyName())).toBe(KEY);
    expect(keyStatus()).toEqual({ configured: true, masked: "gsk_••••••••cdef" });
    expect(changed).toHaveBeenCalledWith(KEY);
    expect(calls.every((c) => c.url.startsWith("https://api.groq.com/") && c.auth === `Bearer ${KEY}`)).toBe(true);
    removeKey();
    expect(keyStatus().configured).toBe(false);
    expect(changed).toHaveBeenLastCalledWith(null);
    accountHooks.onGroqKeyChange = undefined;
  });

  test("a rejected or badly formed key is not saved", async () => {
    await expect(saveKey("short")).rejects.toMatchObject({ code: "invalid_format" });
    respond = () => reply({ error: { message: "bad key" } }, 401);
    await expect(saveKey(KEY)).rejects.toMatchObject({ code: "invalid_key" });
    expect(keyStatus().configured).toBe(false);
    await expect(fetchModels()).rejects.toBeInstanceOf(AIError);
  });
});

describe("chat requests", () => {
  beforeEach(() => localStorage.setItem(groqKeyName(), KEY));

  test("uses the chosen model and returns the text without hidden reasoning", async () => {
    respond = (url) => (url.endsWith("/models") ? reply(MODELS) : answer("<think>plan</think>Use 'advice' as a noun."));
    const r = await chat({ profile: "tutor", model: "llama-3.1-8b-instant", messages: [{ role: "user", content: "hi" }], json: true });
    expect(r).toEqual({ content: "Use 'advice' as a noun.", model: "llama-3.1-8b-instant", fallback: false });
    expect(calls.at(-1)!.body).toMatchObject({ model: "llama-3.1-8b-instant", response_format: { type: "json_object" } });
  });

  test("switches to another model when the chosen one has been retired", async () => {
    respond = (url, body) => (url.endsWith("/models") ? reply(MODELS) : body.model === "old-model" ? reply({ error: { code: "model_decommissioned", message: "gone" } }, 400) : answer("ok"));
    const r = await chat({ profile: "tutor", model: "old-model", messages: [{ role: "user", content: "hi" }] });
    expect(r).toMatchObject({ content: "ok", fallback: true, model: "llama-3.3-70b-versatile" });
  });

  test("rate limits and missing keys give clear errors", async () => {
    respond = (url) => (url.endsWith("/models") ? reply(MODELS) : reply({ error: { message: "slow down" } }, 429, { "retry-after": "12" }));
    await expect(chat({ profile: "tutor", messages: [] })).rejects.toMatchObject({ code: "rate_limited", message: expect.stringContaining("12 seconds") });
    localStorage.clear();
    await expect(chat({ profile: "tutor", messages: [] })).rejects.toMatchObject({ code: "no_key" });
  });

  test("a reply that isn't valid JSON is asked for once more", async () => {
    let n = 0;
    respond = (url) => (url.endsWith("/models") ? reply(MODELS) : answer(n++ === 0 ? "sorry, no JSON here" : '```json\n{"word":"clarify"}\n```'));
    expect(await callAIJson<{ word: string }>("dailyWord", "system", "user")).toEqual({ word: "clarify" });
    expect(() => parseJSON("nothing")).toThrow(AIError);
  });
});

test("model choice prefers strong models and avoids excluded ones", () => {
  const models = [{ id: "llama-3.1-8b-instant" }, { id: "llama-3.3-70b-versatile" }, { id: "mystery-200b" }];
  expect(pickModel("grammar", models)).toBe("llama-3.3-70b-versatile");
  expect(pickModel("grammar", models, ["llama-3.3-70b-versatile"])).toBe("llama-3.1-8b-instant");
  expect(pickModel("grammar", [{ id: "tiny-2b" }, { id: "mystery-200b" }])).toBe("mystery-200b"); // unknown names: the bigger model
  expect(pickModel("tutor", [])).toBeNull();
});
