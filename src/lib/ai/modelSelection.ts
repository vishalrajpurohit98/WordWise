import type { AIProfile, ModelInfo } from "@/lib/types";

/** Models that are not general text chat models (speech, safety, tools-only, embeddings). */
const NOT_TEXT = /(whisper|tts|playai|orpheus|guard|safeguard|embed|distil|compound|vision-preview|-audio)/i;

export function filterTextModels(models: { id: string; active?: boolean; context_window?: number; owned_by?: string }[]): ModelInfo[] {
  return models
    .filter((m) => m.active !== false && !NOT_TEXT.test(m.id))
    .filter((m) => !m.context_window || m.context_window >= 8000)
    .map((m) => ({ id: m.id, ownedBy: m.owned_by, contextWindow: m.context_window }))
    .sort((a, b) => a.id.localeCompare(b.id));
}

// Ordered preference patterns. Earlier = better for that profile.
// Patterns, not exact IDs, so new point releases still match.
const QUALITY = [/llama-3\.3-70b/, /gpt-oss-120b/, /kimi-k2/, /llama-4-maverick/, /qwen3-32b/, /llama-4-scout/, /gpt-oss-20b/, /70b/, /gemma2?-9b/, /llama-3\.1-8b/];
const CONVERSATIONAL = [/llama-3\.3-70b/, /llama-4-maverick/, /gpt-oss-120b/, /kimi-k2/, /llama-4-scout/, /qwen3-32b/, /gpt-oss-20b/, /70b/, /llama-3\.1-8b/];
const FAST = [/llama-3\.3-70b/, /llama-4-scout/, /gpt-oss-20b/, /llama-3\.1-8b-instant/, /gpt-oss-120b/, /qwen3-32b/, /70b/];

export const PROFILE_INFO: Record<AIProfile, { label: string; why: string; prefs: RegExp[] }> = {
  dailyWord: { label: "Daily word generation", why: "Needs accuracy and well-structured output.", prefs: QUALITY },
  grammar: { label: "Grammar explanations", why: "Needs careful, correct explanations.", prefs: QUALITY },
  tutor: { label: "Conversational tutoring", why: "Needs natural, friendly replies.", prefs: CONVERSATIONAL },
  sentence: { label: "Sentence correction", why: "Needs speed and reliable corrections.", prefs: FAST },
  quiz: { label: "Quiz and interview questions", why: "Needs reliable structured output.", prefs: QUALITY },
};

function sizeScore(id: string): number {
  const m = id.match(/(\d+)b\b/i);
  return m ? Math.min(Number(m[1]), 200) : 10;
}

export function pickModel(profile: AIProfile, models: ModelInfo[], exclude: string[] = []): string | null {
  const pool = models.filter((m) => !exclude.includes(m.id));
  if (!pool.length) return null;
  for (const re of PROFILE_INFO[profile].prefs) {
    const hit = pool.find((m) => re.test(m.id) && !/preview/.test(m.id)) ?? pool.find((m) => re.test(m.id));
    if (hit) return hit.id;
  }
  // Unknown catalogue: prefer bigger models with longer context.
  return [...pool].sort((a, b) => sizeScore(b.id) - sizeScore(a.id) || (b.contextWindow ?? 0) - (a.contextWindow ?? 0))[0].id;
}

export function recommendAll(models: ModelInfo[]): Partial<Record<AIProfile, string>> {
  const out: Partial<Record<AIProfile, string>> = {};
  (Object.keys(PROFILE_INFO) as AIProfile[]).forEach((p) => {
    const id = pickModel(p, models);
    if (id) out[p] = id;
  });
  return out;
}
