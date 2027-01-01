"use client";
import type {
  GrammarLesson,
  InterviewEvaluation,
  InterviewQuestion,
  Phrase,
  QuizQuestion,
  SentenceCheckResult,
  WordContent,
} from "@/lib/types";
import { uid } from "@/lib/utils";
import { callAIJson, ClientAIError } from "./client";
import {
  dailyWordPrompt,
  evaluateAnswerPrompt,
  grammarLessonPrompt,
  interviewQuestionsPrompt,
  phrasesPrompt,
  sentenceCheckPrompt,
  TUTOR_SYSTEM_PROMPT,
} from "./prompts";

const arr = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x) => typeof x === "string" && x.trim()).map(String) : []);
const str = (v: unknown, d = ""): string => (typeof v === "string" ? v.trim() : d);
const num = (v: unknown, d = 0) => (typeof v === "number" && isFinite(v) ? v : Number(v) || d);

function normalizeQuiz(v: unknown): QuizQuestion[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((q: any) => ({
      id: uid("q"),
      question: str(q?.question),
      options: arr(q?.options).slice(0, 4),
      answerIndex: num(q?.answerIndex, -1),
      explanation: str(q?.explanation),
    }))
    .filter((q) => q.question && q.options.length >= 2 && q.answerIndex >= 0 && q.answerIndex < q.options.length);
}

export async function generateDailyWord(exclude: string[]): Promise<WordContent> {
  const excluded = new Set(exclude.map((w) => w.toLowerCase()));
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await callAIJson<any>("dailyWord", TUTOR_SYSTEM_PROMPT, dailyWordPrompt(exclude), {
      temperature: 0.9 + attempt * 0.1,
      maxTokens: 3000,
    });
    const word = str(r.word).toLowerCase();
    if (!word || excluded.has(word)) continue; // repeated word: ask again
    const content: WordContent = {
      word,
      pronunciation: str(r.pronunciation),
      partOfSpeech: str(r.partOfSpeech, "word"),
      meaning: str(r.meaning),
      difficulty: ["beginner", "intermediate", "upper-intermediate", "advanced"].includes(r.difficulty) ? r.difficulty : "upper-intermediate",
      category: str(r.category, "General"),
      whyUseful: str(r.whyUseful),
      whenToUse: arr(r.whenToUse),
      whenNotToUse: arr(r.whenNotToUse),
      examples: arr(r.examples).slice(0, 5),
      usage: {
        professional: arr(r.usage?.professional),
        everyday: arr(r.usage?.everyday),
        email: arr(r.usage?.email),
        meeting: arr(r.usage?.meeting),
      },
      synonyms: arr(r.synonyms),
      alternatives: arr(r.alternatives),
      commonMistakes: Array.isArray(r.commonMistakes)
        ? r.commonMistakes.map((m: any) => ({ wrong: str(m?.wrong), right: str(m?.right), why: str(m?.why) })).filter((m: any) => m.wrong && m.right)
        : [],
      opposites: arr(r.opposites),
      quiz: normalizeQuiz(r.quiz),
    };
    if (!content.meaning || content.examples.length < 3) continue;
    return content;
  }
  throw new ClientAIError("generation_failed", "Couldn't generate a new word right now. Try again in a moment.");
}

export async function checkSentence(sentence: string, targetWord?: string): Promise<SentenceCheckResult> {
  const r = await callAIJson<any>("sentence", TUTOR_SYSTEM_PROMPT, sentenceCheckPrompt(sentence, targetWord), { temperature: 0.3 });
  return {
    isCorrect: !!r.isCorrect,
    original: str(r.original, sentence),
    corrected: str(r.corrected, sentence),
    natural: str(r.natural),
    professional: str(r.professional),
    mistakes: Array.isArray(r.mistakes)
      ? r.mistakes.map((m: any) => ({ issue: str(m?.issue), explanation: str(m?.explanation) })).filter((m: any) => m.explanation)
      : [],
    alternatives: arr(r.alternatives),
    whyBetter: str(r.whyBetter),
    usesWordCorrectly: typeof r.usesWordCorrectly === "boolean" ? r.usesWordCorrectly : undefined,
  };
}

export async function generateGrammarLesson(topic: string, category: string): Promise<Omit<GrammarLesson, "id" | "topicId" | "source" | "createdAt" | "updatedAt">> {
  const r = await callAIJson<any>("grammar", TUTOR_SYSTEM_PROMPT, grammarLessonPrompt(topic, category), { temperature: 0.4, maxTokens: 3500 });
  const lesson = {
    title: str(r.title, topic),
    category,
    explanation: str(r.explanation),
    whyRuleExists: str(r.whyRuleExists),
    whenToUse: arr(r.whenToUse),
    whenNotToUse: arr(r.whenNotToUse),
    examples: Array.isArray(r.examples)
      ? r.examples.map((e: any) => (typeof e === "string" ? { sentence: e } : { sentence: str(e?.sentence), note: str(e?.note) })).filter((e: any) => e.sentence)
      : [],
    commonMistakes: arr(r.commonMistakes),
    incorrectVsCorrect: Array.isArray(r.incorrectVsCorrect)
      ? r.incorrectVsCorrect.map((p: any) => ({ incorrect: str(p?.incorrect), correct: str(p?.correct), why: str(p?.why) })).filter((p: any) => p.incorrect && p.correct)
      : [],
    memoryTrick: str(r.memoryTrick),
    quiz: normalizeQuiz(r.quiz),
  };
  if (!lesson.explanation) throw new ClientAIError("generation_failed", "The lesson came back empty. Try again.");
  return lesson;
}

export async function generateQuiz(topic: string, material: string, count = 5): Promise<QuizQuestion[]> {
  const r = await callAIJson<any>(
    "quiz",
    TUTOR_SYSTEM_PROMPT,
    `Create ${count} multiple-choice questions to test understanding of "${topic}".\nMaterial:\n${material.slice(0, 4000)}\n\nReturn ONLY JSON: {"questions": [{"question": string, "options": [4 strings], "answerIndex": number, "explanation": string}]}`,
    { temperature: 0.6 }
  );
  const quiz = normalizeQuiz(r.questions);
  if (!quiz.length) throw new ClientAIError("generation_failed", "No quiz questions were generated. Try again.");
  return quiz;
}

export async function generateInterviewQuestions(topicTitle: string, context: string): Promise<InterviewQuestion[]> {
  const r = await callAIJson<any>("quiz", TUTOR_SYSTEM_PROMPT, interviewQuestionsPrompt(topicTitle, context), { temperature: 0.8 });
  const qs: InterviewQuestion[] = (Array.isArray(r.questions) ? r.questions : [])
    .map((q: any) => ({ id: uid("iq"), question: str(q?.question), kind: q?.kind === "scenario" ? "scenario" : "standard", hint: str(q?.hint) }))
    .filter((q: InterviewQuestion) => q.question);
  if (qs.length < 3) throw new ClientAIError("generation_failed", "Not enough questions were generated. Try again.");
  return qs.slice(0, 6);
}

export async function evaluateAnswer(question: string, answer: string, topicTitle: string): Promise<InterviewEvaluation> {
  const r = await callAIJson<any>("sentence", TUTOR_SYSTEM_PROMPT, evaluateAnswerPrompt(question, answer, topicTitle), { temperature: 0.3 });
  const clamp = (n: unknown) => Math.max(1, Math.min(10, Math.round(num(n, 5))));
  return {
    overall: clamp(r.overall),
    grammar: clamp(r.grammar),
    vocabulary: clamp(r.vocabulary),
    clarity: clamp(r.clarity),
    practicalUsage: clamp(r.practicalUsage),
    strengths: arr(r.strengths),
    improvements: arr(r.improvements),
    improvedAnswer: str(r.improvedAnswer),
    followUpQuestions: arr(r.followUpQuestions),
  };
}

export async function generatePhrases(category: string, existing: string[]): Promise<Phrase[]> {
  const r = await callAIJson<any>("quiz", TUTOR_SYSTEM_PROMPT, phrasesPrompt(category, existing), { temperature: 0.8 });
  return (Array.isArray(r.phrases) ? r.phrases : [])
    .map((p: any) => ({
      id: uid("ph"),
      phrase: str(p?.phrase),
      category,
      meaning: str(p?.meaning),
      situation: str(p?.situation),
      formal: str(p?.formal),
      neutral: str(p?.neutral),
      casual: str(p?.casual),
      conversation: Array.isArray(p?.conversation)
        ? p.conversation.map((c: any) => ({ speaker: str(c?.speaker, "A"), line: str(c?.line) })).filter((c: any) => c.line)
        : [],
      alternatives: arr(p?.alternatives),
      source: "ai" as const,
    }))
    .filter((p: Phrase) => p.phrase && p.meaning);
}
