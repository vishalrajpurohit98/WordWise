import { useEffect, useState } from "react";
import { create } from "zustand";
import { toast } from "sonner";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import type {
  ActivityEvent,
  ActivitySummary,
  ActivityType,
  AIProfile,
  AISettings,
  ChatMessage,
  Conversation,
  DayTotals,
  GrammarLesson,
  GrammarProgress,
  GrammarTopic,
  InterviewAttempt,
  InterviewSet,
  ModelInfo,
  Phrase,
  Preferences,
  RevisionSchedule,
  SentenceCheckResult,
  VocabStatus,
  WordContent,
  WordEntry,
} from "@/lib/types";
import { dayKey, nowISO, uid } from "@/lib/utils";
import { applyRevisionResult, createSchedule, PASS_MARK } from "@/lib/learning/revision";
import { compactActivity, dayTotals } from "@/lib/learning/stats";
import { goalStatus } from "@/lib/learning/goals";
import { archiveOldChats } from "@/lib/chatArchive";

export interface DataState {
  words: Record<string, WordEntry>;
  dailyHistory: { day: string; wordId: string }[];
  knownWords: string[]; // lower-case words the learner already knows: never taught
  queuedWords: string[]; // lower-case words picked in "Sort new words" to learn next
  grammarLessons: Record<string, GrammarLesson>; // keyed by topicId
  customTopics: GrammarTopic[];
  grammarProgress: Record<string, GrammarProgress>;
  phraseBookmarks: string[];
  phrasesLearned: string[];
  customPhrases: Phrase[];
  interviewSets: Record<string, InterviewSet>;
  interviewAttempts: InterviewAttempt[];
  conversations: Record<string, Conversation>;
  archivedChats: Record<string, Conversation>; // old chats, kept on this device only (not synced)
  revisions: Record<string, RevisionSchedule>;
  activity: ActivityEvent[]; // recent events
  activitySummary: ActivitySummary; // older days, as daily totals
  sentenceHistory: (SentenceCheckResult & { id: string; at: string })[];
  settings: AISettings;
  preferences: Preferences;
}

interface Actions {
  log: (type: ActivityType, extra?: Partial<Pick<ActivityEvent, "refId" | "score" | "total">>) => void;
  // words
  addDailyWord: (content: WordContent, source: WordEntry["source"]) => WordEntry;
  setWordStatus: (id: string, status: VocabStatus) => void;
  toggleSaveWord: (id: string) => void;
  markWordLearned: (id: string) => void;
  recordSentenceAttempt: (id: string, sentence: string, correct: boolean) => void;
  recordWordQuiz: (id: string, score: number, total: number) => void;
  // known words
  markKnown: (word: string) => void;
  unmarkKnown: (word: string) => void;
  queueWord: (word: string) => void;
  unqueueWord: (word: string) => void;
  skipKnownWord: (id: string) => void;
  // grammar
  saveLesson: (lesson: GrammarLesson) => void;
  deleteLesson: (topicId: string) => void;
  addCustomTopic: (topic: GrammarTopic) => void;
  deleteCustomTopic: (topicId: string) => void;
  markGrammarOpened: (topicId: string) => void;
  recordGrammarQuiz: (topicId: string, score: number, total: number) => void;
  completeGrammar: (topicId: string) => void;
  // phrases
  toggleBookmark: (id: string) => void;
  togglePhraseLearned: (id: string) => void;
  addCustomPhrases: (phrases: Phrase[]) => void;
  // interview
  saveInterviewSet: (set: InterviewSet) => void;
  deleteInterviewSet: (topicKey: string) => void;
  addInterviewAttempt: (a: InterviewAttempt) => void;
  // chat
  openConversation: (opts: { topicKey: string; title: string; context?: string; suggestions?: string[]; fresh?: boolean; seed?: ChatMessage[] }) => string;
  appendMessage: (convId: string, msg: Omit<ChatMessage, "id" | "at">) => void;
  clearConversation: (convId: string) => void;
  deleteConversation: (convId: string) => void;
  restoreConversation: (convId: string) => void;
  deleteArchivedChat: (convId: string) => void;
  // revision
  completeRevision: (wordId: string, score: number) => void;
  // sentence tool
  addSentenceCheck: (r: SentenceCheckResult) => void;
  // settings
  setManualModel: (id: string | null) => void;
  setModels: (models: ModelInfo[], recommended: Partial<Record<AIProfile, string>>) => void;
  setRecommended: (profile: AIProfile, id: string) => void;
  setPreferences: (patch: Partial<Preferences>) => void;
  // data
  importData: (data: Partial<DataState>) => void;
  resetAll: () => void;
  /** Housekeeping: summarise old activity and archive old chats so saved data stays small. */
  tidyHistory: () => void;
}

export const initialData: DataState = {
  words: {},
  dailyHistory: [],
  knownWords: [],
  queuedWords: [],
  grammarLessons: {},
  customTopics: [],
  grammarProgress: {},
  phraseBookmarks: [],
  phrasesLearned: [],
  customPhrases: [],
  interviewSets: {},
  interviewAttempts: [],
  conversations: {},
  archivedChats: {},
  revisions: {},
  activity: [],
  activitySummary: { through: "", days: {} },
  sentenceHistory: [],
  settings: { manualModel: null, models: [], recommended: {} },
  preferences: {
    onboarded: false,
    reminder: { enabled: false, time: "19:00", days: [0, 1, 2, 3, 4, 5, 6] },
    dailySource: "library",
  },
};

const statusRank: Record<VocabStatus, number> = { new: 0, learning: 1, practising: 2, mastered: 3 };

function withStatus(w: WordEntry, status: VocabStatus): WordEntry {
  if (w.status === status) return w;
  const at = nowISO();
  return {
    ...w,
    status,
    updatedAt: at,
    statusHistory: [...w.statusHistory, { status, at }], // history is never deleted
    masteredAt: status === "mastered" ? at : w.masteredAt,
  };
}

/** Only move a word forward automatically, never backward. */
function promote(w: WordEntry, status: VocabStatus) {
  return statusRank[status] > statusRank[w.status] ? withStatus(w, status) : w;
}

// Writes can be paused while switching between users' data (see switchDataNamespace).
let writesPaused = false;
let storageWarnedAt = 0;
const pausableStorage: StateStorage = {
  getItem: (k) => localStorage.getItem(k),
  setItem: (k, v) => {
    if (writesPaused) return;
    try {
      localStorage.setItem(k, v);
    } catch {
      // The browser's storage is full (or blocked). Keep the app running and tell the person once a minute at most.
      if (Date.now() - storageWarnedAt > 60_000) {
        storageWarnedAt = Date.now();
        toast.error("This browser's storage is full, so your latest changes couldn't be saved here. Export a backup in Settings, then delete old chats to free space.", { duration: 12000 });
      }
    }
  },
  removeItem: (k) => localStorage.removeItem(k),
};

export const useStore = create<DataState & Actions>()(
  persist(
    (set, get) => ({
      ...initialData,

      log: (type, extra = {}) =>
        set((s) => {
          const at = nowISO();
          const day = dayKey();
          const activity: ActivityEvent[] = [...s.activity, { id: uid("ev"), type, at, day, ...extra }];
          // Mark the day once the daily goal (one word, one revision, one sentence) is complete.
          const totals = dayTotals(activity.filter((e) => e.day === day));
          if (!totals[day]?.t.goal_met && goalStatus(totals, s.revisions, day).complete) activity.push({ id: uid("ev"), type: "goal_met", at, day });
          return { activity };
        }),

      addDailyWord: (content, source) => {
        const at = nowISO();
        const entry: WordEntry = {
          ...content,
          id: uid("w"),
          source,
          createdAt: at,
          updatedAt: at,
          presentedOn: dayKey(),
          status: "new",
          saved: false,
          statusHistory: [{ status: "new", at }],
          sentenceAttempts: [],
          quizAttempts: [],
        };
        set((s) => ({
          words: { ...s.words, [entry.id]: entry },
          dailyHistory: [...s.dailyHistory.filter((h) => h.day !== entry.presentedOn), { day: entry.presentedOn, wordId: entry.id }],
        }));
        return entry;
      },

      setWordStatus: (id, status) =>
        set((s) => {
          const w = s.words[id];
          if (!w) return s;
          let revisions = s.revisions;
          let updated = withStatus(w, status);
          if (status !== "new" && !w.learnedAt) {
            updated = { ...updated, learnedAt: nowISO() };
            if (!revisions[id]) revisions = { ...revisions, [id]: createSchedule(id) };
          }
          return { words: { ...s.words, [id]: updated }, revisions };
        }),

      toggleSaveWord: (id) =>
        set((s) => (s.words[id] ? { words: { ...s.words, [id]: { ...s.words[id], saved: !s.words[id].saved, updatedAt: nowISO() } } } : s)),

      markWordLearned: (id) => {
        const w = get().words[id];
        if (!w || w.learnedAt) return;
        set((s) => ({
          words: { ...s.words, [id]: { ...promote(w, "learning"), learnedAt: nowISO() } },
          revisions: s.revisions[id] ? s.revisions : { ...s.revisions, [id]: createSchedule(id) },
        }));
        get().log("word_learned", { refId: id });
      },

      recordSentenceAttempt: (id, sentence, correct) => {
        set((s) => {
          const w = s.words[id];
          if (!w) return s;
          const next = { ...w, sentenceAttempts: [...w.sentenceAttempts, { sentence, correct, at: nowISO() }] };
          return { words: { ...s.words, [id]: correct && w.learnedAt ? promote(next, "practising") : next } };
        });
        get().log("word_practice", { refId: id, score: correct ? 1 : 0, total: 1 });
      },

      recordWordQuiz: (id, score, total) => {
        set((s) => {
          const w = s.words[id];
          if (!w) return s;
          const next = { ...w, quizAttempts: [...w.quizAttempts, { score, total, at: nowISO() }] };
          return { words: { ...s.words, [id]: score / total >= PASS_MARK && w.learnedAt ? promote(next, "practising") : next } };
        });
        get().log("quiz", { refId: id, score, total });
      },

      markKnown: (word) => {
        const k = word.toLowerCase();
        set((s) => ({ knownWords: s.knownWords.includes(k) ? s.knownWords : [...s.knownWords, k], queuedWords: s.queuedWords.filter((x) => x !== k) }));
      },
      unmarkKnown: (word) => {
        const k = word.toLowerCase();
        set((s) => ({ knownWords: s.knownWords.filter((x) => x !== k) }));
      },
      queueWord: (word) => {
        const k = word.toLowerCase();
        set((s) => ({ queuedWords: s.queuedWords.includes(k) ? s.queuedWords : [...s.queuedWords, k], knownWords: s.knownWords.filter((x) => x !== k) }));
      },
      unqueueWord: (word) => {
        const k = word.toLowerCase();
        set((s) => ({ queuedWords: s.queuedWords.filter((x) => x !== k) }));
      },
      /** "I already know this": drop the word from the learner's list and never teach it again. */
      skipKnownWord: (id) =>
        set((s) => {
          const w = s.words[id];
          if (!w) return s;
          const k = w.word.toLowerCase();
          const { [id]: _w, ...words } = s.words;
          const { [id]: _r, ...revisions } = s.revisions;
          return {
            words,
            revisions,
            dailyHistory: s.dailyHistory.filter((h) => h.wordId !== id),
            knownWords: s.knownWords.includes(k) ? s.knownWords : [...s.knownWords, k],
            queuedWords: s.queuedWords.filter((x) => x !== k),
          };
        }),

      saveLesson: (lesson) => set((s) => ({ grammarLessons: { ...s.grammarLessons, [lesson.topicId]: lesson } })),
      deleteLesson: (topicId) =>
        set((s) => {
          const { [topicId]: _, ...rest } = s.grammarLessons;
          return { grammarLessons: rest };
        }),
      addCustomTopic: (topic) => set((s) => ({ customTopics: [...s.customTopics, topic] })),
      deleteCustomTopic: (topicId) =>
        set((s) => {
          const { [topicId]: _, ...rest } = s.grammarLessons;
          return { customTopics: s.customTopics.filter((t) => t.id !== topicId), grammarLessons: rest };
        }),
      markGrammarOpened: (topicId) =>
        set((s) =>
          s.grammarProgress[topicId]?.opened ? s : { grammarProgress: { ...s.grammarProgress, [topicId]: { ...(s.grammarProgress[topicId] ?? { completed: false }), opened: true } } }
        ),
      recordGrammarQuiz: (topicId, score, total) => {
        set((s) => {
          const prev = s.grammarProgress[topicId] ?? { opened: true, completed: false };
          const best = !prev.bestQuiz || score / total > prev.bestQuiz.score / prev.bestQuiz.total ? { score, total } : prev.bestQuiz;
          return { grammarProgress: { ...s.grammarProgress, [topicId]: { ...prev, bestQuiz: best } } };
        });
        get().log("quiz", { refId: `grammar:${topicId}`, score, total });
      },
      completeGrammar: (topicId) => {
        if (get().grammarProgress[topicId]?.completed) return;
        set((s) => ({
          grammarProgress: { ...s.grammarProgress, [topicId]: { ...(s.grammarProgress[topicId] ?? {}), opened: true, completed: true, completedAt: nowISO() } },
        }));
        get().log("grammar_completed", { refId: topicId });
      },

      toggleBookmark: (id) =>
        set((s) => ({ phraseBookmarks: s.phraseBookmarks.includes(id) ? s.phraseBookmarks.filter((x) => x !== id) : [...s.phraseBookmarks, id] })),
      togglePhraseLearned: (id) => {
        const learned = get().phrasesLearned.includes(id);
        set((s) => ({ phrasesLearned: learned ? s.phrasesLearned.filter((x) => x !== id) : [...s.phrasesLearned, id] }));
        if (!learned) get().log("phrase_learned", { refId: id });
      },
      addCustomPhrases: (phrases) => set((s) => ({ customPhrases: [...s.customPhrases, ...phrases] })),

      saveInterviewSet: (iset) => set((s) => ({ interviewSets: { ...s.interviewSets, [iset.topicKey]: iset } })),
      deleteInterviewSet: (topicKey) =>
        set((s) => {
          const { [topicKey]: removed, ...rest } = s.interviewSets;
          const ids = new Set(removed?.questions.map((q) => q.id) ?? []);
          return { interviewSets: rest, interviewAttempts: s.interviewAttempts.filter((a) => !ids.has(a.questionId)) };
        }),
      addInterviewAttempt: (a) => {
        set((s) => ({ interviewAttempts: [...s.interviewAttempts, a] }));
        get().log("interview_answer", { refId: a.questionId, score: a.evaluation.overall, total: 10 });
      },

      openConversation: ({ topicKey, title, context, suggestions, fresh, seed }) => {
        const existing = Object.values(get().conversations)
          .filter((c) => c.topicKey === topicKey)
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
        if (existing && !fresh) {
          // Keep context up to date (e.g. the lesson was edited).
          if (context && context !== existing.context) {
            set((s) => ({ conversations: { ...s.conversations, [existing.id]: { ...existing, context, suggestions: suggestions ?? existing.suggestions } } }));
          }
          return existing.id;
        }
        const at = nowISO();
        // A chat about this word or lesson was archived earlier: bring it back instead of starting again.
        const archived = fresh || topicKey === "general" ? undefined : Object.values(get().archivedChats).filter((c) => c.topicKey === topicKey).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
        if (archived) {
          set((s) => {
            const { [archived.id]: _, ...rest } = s.archivedChats;
            return { archivedChats: rest, conversations: { ...s.conversations, [archived.id]: { ...archived, context: context ?? archived.context, suggestions: suggestions ?? archived.suggestions, updatedAt: at } } };
          });
          return archived.id;
        }
        const conv: Conversation = { id: uid("c"), topicKey, title, context, suggestions, messages: seed ?? [], createdAt: at, updatedAt: at };
        set((s) => ({ conversations: { ...s.conversations, [conv.id]: conv } }));
        return conv.id;
      },
      appendMessage: (convId, msg) => {
        set((s) => {
          const c = s.conversations[convId];
          if (!c) return s;
          const at = nowISO();
          return { conversations: { ...s.conversations, [convId]: { ...c, updatedAt: at, messages: [...c.messages, { ...msg, id: uid("m"), at }] } } };
        });
        if (msg.role === "user") get().log("tutor_message", { refId: convId });
      },
      clearConversation: (convId) =>
        set((s) => (s.conversations[convId] ? { conversations: { ...s.conversations, [convId]: { ...s.conversations[convId], messages: [], updatedAt: nowISO() } } } : s)),
      deleteConversation: (convId) =>
        set((s) => {
          const { [convId]: _, ...rest } = s.conversations;
          return { conversations: rest };
        }),
      restoreConversation: (convId) =>
        set((s) => {
          const c = s.archivedChats[convId];
          if (!c) return s;
          const { [convId]: _, ...rest } = s.archivedChats;
          // A fresh "last used" time keeps it from being archived again straight away.
          return { archivedChats: rest, conversations: { ...s.conversations, [convId]: { ...c, updatedAt: nowISO() } } };
        }),
      deleteArchivedChat: (convId) =>
        set((s) => {
          const { [convId]: _, ...rest } = s.archivedChats;
          return { archivedChats: rest };
        }),

      completeRevision: (wordId, score) => {
        const sched = get().revisions[wordId];
        if (!sched) return;
        const updated = applyRevisionResult(sched, score);
        set((s) => {
          let w = s.words[wordId];
          if (w) {
            const passedStage = updated.stage > sched.stage;
            if (updated.completed) w = promote(w, "mastered");
            else if (passedStage && updated.stage >= 3) w = promote(w, "practising");
          }
          return { revisions: { ...s.revisions, [wordId]: updated }, words: w ? { ...s.words, [wordId]: w } : s.words };
        });
        get().log("revision", { refId: wordId, score: Math.round(score * 100), total: 100 });
      },

      addSentenceCheck: (r) => {
        set((s) => ({ sentenceHistory: [{ ...r, id: uid("sc"), at: nowISO() }, ...s.sentenceHistory].slice(0, 50) }));
        get().log("sentence_check");
      },

      setManualModel: (id) => set((s) => ({ settings: { ...s.settings, manualModel: id } })),
      setModels: (models, recommended) =>
        set((s) => {
          const manual = s.settings.manualModel && models.some((m) => m.id === s.settings.manualModel) ? s.settings.manualModel : null;
          return { settings: { ...s.settings, models, recommended, manualModel: manual, modelsFetchedAt: nowISO() } };
        }),
      setRecommended: (profile, id) => set((s) => ({ settings: { ...s.settings, recommended: { ...s.settings.recommended, [profile]: id } } })),

      setPreferences: (patch) => set((s) => ({ preferences: { ...s.preferences, ...patch } })),

      importData: (data) => set(() => ({ ...initialData, ...sanitizeData(data) })),
      resetAll: () => set(() => ({ ...initialData })),

      tidyHistory: () =>
        set((s) => {
          const act = compactActivity(s.activity, s.activitySummary);
          const chats = archiveOldChats(s.conversations, s.archivedChats);
          return act || chats ? { ...(act ?? {}), ...(chats ?? {}) } : s;
        }),
    }),
    {
      name: "wordwise-data",
      version: 1,
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<DataState>;
        return { ...current, ...p, knownWords: p.knownWords ?? [], queuedWords: p.queuedWords ?? [], archivedChats: p.archivedChats ?? {}, activitySummary: p.activitySummary ?? initialData.activitySummary, preferences: { ...initialData.preferences, ...(p.preferences ?? {}) } };
      },
      storage: createJSONStorage(() => pausableStorage),
      partialize: (s) => {
        const out: Partial<DataState> = {};
        (Object.keys(initialData) as (keyof DataState)[]).forEach((k) => {
          (out as Record<string, unknown>)[k] = s[k];
        });
        return out as DataState;
      },
    }
  )
);

export function useHydrated() {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    const unsub = useStore.persist.onFinishHydration(() => setHydrated(true));
    setHydrated(useStore.persist.hasHydrated());
    return unsub;
  }, []);
  return hydrated;
}

/** Swap the in-memory data for another user's saved data, without mixing the two. */
export async function switchDataNamespace(storageKey: string) {
  writesPaused = true;
  useStore.setState({ ...initialData });
  useStore.persist.setOptions({ name: storageKey });
  writesPaused = false;
  await useStore.persist.rehydrate();
}

export function pickData(src: Partial<DataState>): Partial<DataState> {
  const out: Partial<DataState> = {};
  (Object.keys(initialData) as (keyof DataState)[]).forEach((k) => {
    if (k in src) (out as Record<string, unknown>)[k] = src[k];
  });
  return out;
}

// ---------- Checking imported data ----------

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const text = (v: unknown, d = "") => (typeof v === "string" ? v : d);
const texts = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const objects = <T,>(v: unknown, ok: (o: Obj) => boolean = () => true) => (Array.isArray(v) ? (v.filter((x) => isObj(x) && ok(x)) as T[]) : []);
const record = <T,>(v: unknown, clean: (o: Obj, key: string) => T | null) => {
  const out: Record<string, T> = {};
  if (isObj(v)) for (const [k, x] of Object.entries(v)) {
    const c = isObj(x) ? clean(x, k) : null;
    if (c) out[k] = c;
  }
  return out;
};
const STATUSES: VocabStatus[] = ["new", "learning", "practising", "mastered"];

function cleanQuiz(v: unknown): WordEntry["quiz"] {
  return objects<Obj>(v)
    .map((q) => ({ ...q, id: text(q.id, uid("q")), question: text(q.question), options: texts(q.options), answerIndex: Number(q.answerIndex), explanation: text(q.explanation) }))
    .filter((q) => q.question && q.options.length >= 2 && Number.isInteger(q.answerIndex) && q.answerIndex >= 0 && q.answerIndex < q.options.length);
}

function cleanWord(w: Obj, id: string): WordEntry | null {
  if (typeof w.word !== "string" || !w.word.trim()) return null;
  const usage = isObj(w.usage) ? w.usage : {};
  const at = text(w.createdAt, nowISO());
  const status = STATUSES.includes(w.status as VocabStatus) ? (w.status as VocabStatus) : "new";
  return {
    ...(w as unknown as WordEntry),
    id,
    pronunciation: text(w.pronunciation),
    partOfSpeech: text(w.partOfSpeech, "word"),
    meaning: text(w.meaning),
    difficulty: (["beginner", "intermediate", "upper-intermediate", "advanced"].includes(w.difficulty as string) ? w.difficulty : "intermediate") as WordEntry["difficulty"],
    category: text(w.category, "General"),
    whyUseful: text(w.whyUseful),
    whenToUse: texts(w.whenToUse),
    whenNotToUse: texts(w.whenNotToUse),
    examples: texts(w.examples),
    usage: { professional: texts(usage.professional), everyday: texts(usage.everyday), email: texts(usage.email), meeting: texts(usage.meeting) },
    synonyms: texts(w.synonyms),
    alternatives: texts(w.alternatives),
    commonMistakes: objects<Obj>(w.commonMistakes).map((m) => ({ wrong: text(m.wrong), right: text(m.right), why: text(m.why) })).filter((m) => m.wrong && m.right),
    opposites: texts(w.opposites),
    quiz: cleanQuiz(w.quiz),
    source: w.source === "ai" ? "ai" : "starter",
    createdAt: at,
    updatedAt: text(w.updatedAt, at),
    presentedOn: text(w.presentedOn, at.slice(0, 10)),
    status,
    saved: w.saved === true,
    statusHistory: objects<WordEntry["statusHistory"][number]>(w.statusHistory, (h) => STATUSES.includes(h.status as VocabStatus) && typeof h.at === "string"),
    sentenceAttempts: objects<WordEntry["sentenceAttempts"][number]>(w.sentenceAttempts, (a) => typeof a.sentence === "string"),
    quizAttempts: objects<WordEntry["quizAttempts"][number]>(w.quizAttempts, (a) => typeof a.score === "number" && typeof a.total === "number"),
  };
}

/**
 * Makes data from a backup file safe to load: keeps only known sections, drops entries that
 * aren't in the expected shape and fills in missing fields, so a damaged or hand-edited file
 * can't crash the app.
 */
export function sanitizeData(input: unknown): Partial<DataState> {
  const src = isObj(input) ? input : {};
  const out: Partial<DataState> = {};
  const has = (k: keyof DataState) => k in src;

  if (has("words")) out.words = record(src.words, cleanWord);
  const words = out.words ?? {};
  if (has("dailyHistory")) out.dailyHistory = objects<DataState["dailyHistory"][number]>(src.dailyHistory, (h) => typeof h.day === "string" && typeof h.wordId === "string" && (!has("words") || h.wordId in words));
  if (has("knownWords")) out.knownWords = texts(src.knownWords).map((w) => w.toLowerCase());
  if (has("queuedWords")) out.queuedWords = texts(src.queuedWords).map((w) => w.toLowerCase());
  if (has("revisions"))
    out.revisions = record(src.revisions, (r, id) =>
      typeof r.nextDue === "string" && typeof r.stage === "number" && (!has("words") || id in words)
        ? ({ ...r, wordId: id, startedOn: text(r.startedOn, r.nextDue as string), history: objects(r.history, (h) => typeof h.score === "number"), completed: r.completed === true } as unknown as RevisionSchedule)
        : null
    );
  if (has("grammarLessons"))
    out.grammarLessons = record(src.grammarLessons, (l, topicId) =>
      typeof l.title === "string"
        ? ({
            ...l,
            id: text(l.id, uid("l")),
            topicId,
            category: text(l.category, "General"),
            explanation: text(l.explanation),
            whyRuleExists: text(l.whyRuleExists),
            whenToUse: texts(l.whenToUse),
            whenNotToUse: texts(l.whenNotToUse),
            examples: objects(l.examples, (e) => typeof e.sentence === "string"),
            commonMistakes: texts(l.commonMistakes),
            incorrectVsCorrect: objects(l.incorrectVsCorrect, (x) => typeof x.incorrect === "string" && typeof x.correct === "string"),
            memoryTrick: text(l.memoryTrick),
            quiz: cleanQuiz(l.quiz),
          } as unknown as GrammarLesson)
        : null
    );
  if (has("customTopics")) out.customTopics = objects<GrammarTopic>(src.customTopics, (t) => typeof t.id === "string" && typeof t.title === "string");
  if (has("grammarProgress")) out.grammarProgress = record(src.grammarProgress, (g) => ({ ...g, opened: g.opened === true, completed: g.completed === true }) as GrammarProgress);
  if (has("phraseBookmarks")) out.phraseBookmarks = texts(src.phraseBookmarks);
  if (has("phrasesLearned")) out.phrasesLearned = texts(src.phrasesLearned);
  if (has("customPhrases"))
    out.customPhrases = objects<Obj>(src.customPhrases, (p) => typeof p.id === "string" && typeof p.phrase === "string").map(
      (p) =>
        ({
          ...p,
          category: text(p.category, "General"),
          meaning: text(p.meaning),
          situation: text(p.situation),
          formal: text(p.formal),
          neutral: text(p.neutral),
          casual: text(p.casual),
          conversation: objects(p.conversation, (c) => typeof c.line === "string"),
          alternatives: texts(p.alternatives),
        }) as unknown as Phrase
    );
  if (has("interviewSets")) out.interviewSets = record(src.interviewSets, (s, topicKey) => ({ ...s, topicKey, questions: objects(s.questions, (q) => typeof q.id === "string" && typeof q.question === "string") }) as unknown as InterviewSet);
  if (has("interviewAttempts")) out.interviewAttempts = objects<InterviewAttempt>(src.interviewAttempts, (a) => typeof a.questionId === "string" && isObj(a.evaluation));
  const cleanChat = (c: Obj, id: string) =>
    typeof c.topicKey === "string"
      ? ({
          ...c,
          id,
          title: text(c.title, "Chat"),
          messages: objects<Obj>(c.messages, (m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string").map((m) => ({ ...m, id: text(m.id, uid("m")), at: text(m.at, nowISO()) })),
          suggestions: c.suggestions === undefined ? undefined : texts(c.suggestions),
          createdAt: text(c.createdAt, nowISO()),
          updatedAt: text(c.updatedAt, nowISO()),
        } as unknown as Conversation)
      : null;
  if (has("conversations")) out.conversations = record(src.conversations, cleanChat);
  if (has("archivedChats")) out.archivedChats = record(src.archivedChats, cleanChat);
  if (has("activitySummary") && isObj(src.activitySummary)) {
    const count = (v: unknown) => (typeof v === "number" && isFinite(v) && v > 0 ? v : 0);
    out.activitySummary = {
      through: text(src.activitySummary.through),
      days: record(src.activitySummary.days, (d) => ({
        n: count(d.n),
        t: Object.fromEntries(Object.entries(isObj(d.t) ? d.t : {}).filter(([, v]) => count(v) > 0)) as DayTotals["t"],
        ...(count(d.qt) ? { qs: count(d.qs), qt: count(d.qt) } : {}),
      })),
    };
  }
  if (has("activity")) out.activity = objects<ActivityEvent>(src.activity, (e) => typeof e.type === "string" && typeof e.day === "string");
  if (has("sentenceHistory")) out.sentenceHistory = objects<DataState["sentenceHistory"][number]>(src.sentenceHistory, (r) => typeof r.original === "string" && typeof r.corrected === "string").map((r) => ({ ...r, natural: text(r.natural), professional: text(r.professional), whyBetter: text(r.whyBetter), mistakes: objects(r.mistakes), alternatives: texts(r.alternatives) }));
  if (has("settings") && isObj(src.settings)) {
    const st = src.settings;
    out.settings = {
      ...initialData.settings,
      manualModel: typeof st.manualModel === "string" ? st.manualModel : null,
      models: objects<ModelInfo>(st.models, (m) => typeof m.id === "string"),
      recommended: isObj(st.recommended) ? (st.recommended as DataState["settings"]["recommended"]) : {},
      ...(typeof st.modelsFetchedAt === "string" ? { modelsFetchedAt: st.modelsFetchedAt } : {}),
    };
  }
  if (has("preferences") && isObj(src.preferences)) {
    const pr = src.preferences;
    const rem = isObj(pr.reminder) ? pr.reminder : {};
    const def = initialData.preferences;
    out.preferences = {
      ...def,
      ...(pr as Partial<Preferences>),
      onboarded: pr.onboarded === true,
      dailySource: pr.dailySource === "ai" ? "ai" : "library",
      reminder: {
        enabled: rem.enabled === true,
        time: typeof rem.time === "string" && /^\d{1,2}:\d{2}$/.test(rem.time) ? rem.time : def.reminder.time,
        days: Array.isArray(rem.days) ? [...new Set(rem.days.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6))] : def.reminder.days,
      },
    };
  }
  return out;
}

export const hasLearningData = (s: Partial<DataState>) => Object.keys(s.words ?? {}).length > 0 || (s.activity ?? []).length > 0 || Object.keys(s.activitySummary?.days ?? {}).length > 0;

export function getExportData(): DataState {
  const s = useStore.getState();
  const out = {} as DataState;
  (Object.keys(initialData) as (keyof DataState)[]).forEach((k) => {
    (out as unknown as Record<string, unknown>)[k] = s[k];
  });
  return out;
}
