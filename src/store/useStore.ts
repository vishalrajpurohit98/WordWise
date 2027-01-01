"use client";
import { useEffect, useState } from "react";
import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import type {
  ActivityEvent,
  ActivityType,
  AIProfile,
  AISettings,
  ChatMessage,
  Conversation,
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
  revisions: Record<string, RevisionSchedule>;
  activity: ActivityEvent[];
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
  revisions: {},
  activity: [],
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
const pausableStorage: StateStorage = {
  getItem: (k) => localStorage.getItem(k),
  setItem: (k, v) => {
    if (!writesPaused) localStorage.setItem(k, v);
  },
  removeItem: (k) => localStorage.removeItem(k),
};

export const useStore = create<DataState & Actions>()(
  persist(
    (set, get) => ({
      ...initialData,

      log: (type, extra = {}) =>
        set((s) => ({ activity: [...s.activity, { id: uid("ev"), type, at: nowISO(), day: dayKey(), ...extra }] })),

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

      importData: (data) =>
        set(() => ({
          ...initialData,
          ...data,
          settings: { ...initialData.settings, ...(data.settings ?? {}) },
          preferences: { ...initialData.preferences, ...(data.preferences ?? {}) },
        })),
      resetAll: () => set(() => ({ ...initialData })),
    }),
    {
      name: "wordwise-data",
      version: 1,
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<DataState>;
        return { ...current, ...p, knownWords: p.knownWords ?? [], queuedWords: p.queuedWords ?? [], preferences: { ...initialData.preferences, ...(p.preferences ?? {}) } };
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

export const hasLearningData = (s: Partial<DataState>) => Object.keys(s.words ?? {}).length > 0 || (s.activity ?? []).length > 0;

export function getExportData(): DataState {
  const s = useStore.getState();
  const out = {} as DataState;
  (Object.keys(initialData) as (keyof DataState)[]).forEach((k) => {
    (out as unknown as Record<string, unknown>)[k] = s[k];
  });
  return out;
}
