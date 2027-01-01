import { create } from "zustand";
import type { DataState } from "@/store/useStore";

/** Firestore stores learning data as a few "section" documents per user, each under 1 MB. */
export const SECTIONS: Record<string, (keyof DataState)[]> = {
  vocab: ["words", "dailyHistory", "revisions", "knownWords", "queuedWords"],
  grammar: ["grammarLessons", "customTopics", "grammarProgress"],
  phrases: ["phraseBookmarks", "phrasesLearned", "customPhrases"],
  interview: ["interviewSets", "interviewAttempts"],
  chats: ["conversations"],
  activity: ["activity", "activitySummary", "sentenceHistory"],
  // archivedChats is deliberately not listed: the archive stays on the device.
  settings: ["settings", "preferences"],
};

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain?: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
}

const LS_KEY = "ww-firebase-config";

// Optional config baked in at build time (GitHub secret FIREBASE_CONFIG).
declare const __FIREBASE_CONFIG__: string;
export function builtInConfig(): FirebaseWebConfig | null {
  try {
    return typeof __FIREBASE_CONFIG__ === "string" && __FIREBASE_CONFIG__ ? JSON.parse(__FIREBASE_CONFIG__) : null;
  } catch {
    return null;
  }
}

export function savedConfig(): FirebaseWebConfig | null {
  try {
    return JSON.parse(localStorage.getItem(LS_KEY) || "null");
  } catch {
    return null;
  }
}
export function saveConfig(cfg: FirebaseWebConfig | null) {
  if (cfg) localStorage.setItem(LS_KEY, JSON.stringify(cfg));
  else localStorage.removeItem(LS_KEY);
}
export function activeConfig(): FirebaseWebConfig | null {
  return savedConfig() ?? builtInConfig();
}

/** Accepts the JSON or the `const firebaseConfig = {...}` snippet from the Firebase console. */
export function parseFirebaseConfig(text: string): FirebaseWebConfig {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end < 0) throw new Error("Paste the firebaseConfig object from the Firebase console.");
  const body = text
    .slice(start, end + 1)
    .replace(/("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|\/\/.*$|\/\*[\s\S]*?\*\//gm, (_m: string, str?: string) => str ?? "") // remove comments, but not "//" inside a value such as a URL
    .replace(/([{,]\s*)([A-Za-z_$][\w$]*)\s*:/g, '$1"$2":')
    .replace(/'([^']*)'/g, '"$1"')
    .replace(/,\s*}/g, "}");
  let obj: Record<string, string>;
  try {
    obj = JSON.parse(body);
  } catch {
    throw new Error("That config couldn't be read. Copy the whole firebaseConfig = { … } block.");
  }
  if (!obj.apiKey || !obj.projectId || !obj.appId) throw new Error("The config must include apiKey, projectId and appId.");
  return obj as unknown as FirebaseWebConfig;
}

export function deviceId(): string {
  let id = localStorage.getItem("ww-device");
  if (!id) {
    id = crypto.getRandomValues(new Uint32Array(2)).join("-");
    localStorage.setItem("ww-device", id);
  }
  return id;
}

export type SyncStatus = "off" | "connecting" | "synced" | "syncing" | "offline" | "error";

export const useSync = create<{ status: SyncStatus; lastSyncedAt: string | null; error: string | null }>(() => ({
  status: "off",
  lastSyncedAt: null,
  error: null,
}));
