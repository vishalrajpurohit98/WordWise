// ---------- Shared data models ----------

export type Difficulty = "beginner" | "intermediate" | "upper-intermediate" | "advanced";
export type VocabStatus = "new" | "learning" | "practising" | "mastered";
export type AIProfile = "dailyWord" | "grammar" | "tutor" | "sentence" | "quiz";

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  answerIndex: number;
  explanation: string;
}

export interface CommonMistake {
  wrong: string;
  right: string;
  why: string;
}

export interface WordContent {
  word: string;
  pronunciation: string;
  partOfSpeech: string;
  meaning: string;
  difficulty: Difficulty;
  category: string;
  whyUseful: string;
  whenToUse: string[];
  whenNotToUse: string[];
  examples: string[];
  usage: {
    professional: string[];
    everyday: string[];
    email: string[];
    meeting: string[];
  };
  synonyms: string[];
  alternatives: string[];
  commonMistakes: CommonMistake[];
  opposites: string[];
  quiz: QuizQuestion[];
}

export interface SentenceAttempt {
  sentence: string;
  correct: boolean;
  at: string;
}

export interface WordEntry extends WordContent {
  id: string;
  source: "ai" | "starter";
  createdAt: string;
  updatedAt: string;
  presentedOn: string; // YYYY-MM-DD it was the daily word
  status: VocabStatus;
  saved: boolean;
  statusHistory: { status: VocabStatus; at: string }[];
  learnedAt?: string;
  masteredAt?: string;
  sentenceAttempts: SentenceAttempt[];
  quizAttempts: { score: number; total: number; at: string }[];
}

// ---------- Grammar ----------

export interface GrammarExample {
  sentence: string;
  note?: string;
}

export interface GrammarLesson {
  id: string;
  topicId: string;
  title: string;
  category: string;
  explanation: string;
  whyRuleExists: string;
  whenToUse: string[];
  whenNotToUse: string[];
  examples: GrammarExample[];
  commonMistakes: string[];
  incorrectVsCorrect: { incorrect: string; correct: string; why: string }[];
  memoryTrick: string;
  quiz: QuizQuestion[];
  source: "builtin" | "ai" | "custom";
  createdAt: string;
  updatedAt: string;
}

export interface GrammarTopic {
  id: string;
  title: string;
  category: string;
  custom?: boolean;
}

export interface GrammarProgress {
  opened: boolean;
  completed: boolean;
  completedAt?: string;
  bestQuiz?: { score: number; total: number };
}

// ---------- Phrases ----------

export interface Phrase {
  id: string;
  phrase: string;
  category: string;
  meaning: string;
  situation: string;
  formal: string;
  neutral: string;
  casual: string;
  conversation: { speaker: string; line: string }[];
  alternatives: string[];
  source?: "builtin" | "ai";
}

// ---------- Interview ----------

export interface InterviewQuestion {
  id: string;
  question: string;
  kind: "standard" | "scenario";
  hint?: string;
}

export interface InterviewEvaluation {
  overall: number; // 1-10
  grammar: number;
  vocabulary: number;
  clarity: number;
  practicalUsage: number;
  strengths: string[];
  improvements: string[];
  improvedAnswer: string;
  followUpQuestions: string[];
}

export interface InterviewAttempt {
  id: string;
  questionId: string;
  answer: string;
  evaluation: InterviewEvaluation;
  at: string;
}

export interface InterviewSet {
  topicKey: string; // e.g. word:abc, grammar:in-on-at, scenario:delay
  topicTitle: string;
  questions: InterviewQuestion[];
  createdAt: string;
}

// ---------- Chat ----------

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  at: string;
}

export interface Conversation {
  id: string;
  topicKey: string; // "general", "word:<id>", "grammar:<id>", "interview:<id>"
  title: string;
  context?: string; // extra context added to the system prompt
  suggestions?: string[];
  messages: ChatMessage[];
  createdAt: string;
  updatedAt: string;
}

// ---------- Revision ----------

export type RevisionTaskType = "quick" | "sentence" | "quiz" | "review" | "retention";

export interface RevisionRecord {
  stage: number;
  type: RevisionTaskType;
  date: string;
  score: number; // 0..1
  passed: boolean;
}

export interface RevisionSchedule {
  wordId: string;
  startedOn: string; // day 1
  stage: number; // index of next task in REVISION_STAGES
  nextDue: string; // YYYY-MM-DD
  history: RevisionRecord[];
  completed: boolean;
}

// ---------- Activity & settings ----------

export type ActivityType =
  | "word_learned"
  | "word_practice"
  | "quiz"
  | "grammar_completed"
  | "phrase_learned"
  | "interview_answer"
  | "sentence_check"
  | "revision"
  | "tutor_message"
  | "goal_met"; // logged once on a day when the daily goal is completed

export interface ActivityEvent {
  id: string;
  type: ActivityType;
  at: string; // ISO
  day: string; // YYYY-MM-DD local
  refId?: string;
  score?: number;
  total?: number;
}

/** One day's activity added up: how many events, how many of each type, and quiz marks. */
export interface DayTotals {
  n: number; // learning activities that day ("goal_met" markers are not counted)
  t: Partial<Record<ActivityType, number>>;
  qs?: number; // quiz answers correct
  qt?: number; // quiz answers in total
}

/**
 * Old activity kept as daily totals instead of single events, so history can't grow without limit.
 * Every day up to and including `through` lives here; later days are still single events.
 */
export interface ActivitySummary {
  through: string; // YYYY-MM-DD, or "" when nothing has been summarised yet
  days: Record<string, DayTotals>;
}

export interface Reminder {
  enabled: boolean;
  time: string; // "HH:MM" 24-hour, local time
  days: number[]; // 0 = Sunday … 6 = Saturday
}

export interface Preferences {
  onboarded: boolean;
  reminder: Reminder;
  dailySource: "library" | "ai"; // where new daily words come from
}

export interface ModelInfo {
  id: string;
  ownedBy?: string;
  contextWindow?: number;
}

export interface AISettings {
  manualModel: string | null;
  models: ModelInfo[];
  recommended: Partial<Record<AIProfile, string>>;
  modelsFetchedAt?: string;
}

export interface SentenceCheckResult {
  isCorrect: boolean;
  original: string;
  corrected: string;
  natural: string;
  professional: string;
  mistakes: { issue: string; explanation: string }[];
  alternatives: string[];
  whyBetter: string;
  usesWordCorrectly?: boolean;
}
