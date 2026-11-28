"use client";
import type { GrammarLesson, InterviewEvaluation, WordEntry } from "@/lib/types";
import { useStore } from "@/store/useStore";

export const GENERAL_SUGGESTIONS = [
  "What's the difference between 'advice' and 'advise'?",
  "How can I say 'I want leave tomorrow' more professionally?",
  "Is this sentence correct: 'I am working here since 2 years'?",
  "Give me 5 useful phrases for a status update.",
  "Test my understanding of the present perfect.",
];

export const WORD_SUGGESTIONS = (w: string) => [
  `What are other ways to use "${w}"?`,
  `Can I use "${w}" in a professional email?`,
  "Give me five more examples.",
  "Explain this in simpler English.",
  `Create a short conversation using "${w}".`,
  "Give me alternative words.",
  "Test my understanding.",
];

export function wordContext(w: WordEntry) {
  return `The learner is studying the word "${w.word}" (${w.partOfSpeech}).
Meaning: ${w.meaning}
Examples: ${w.examples.slice(0, 5).join(" | ")}
Synonyms: ${w.synonyms.join(", ")}
Common mistakes: ${w.commonMistakes.map((m) => `${m.wrong} → ${m.right}`).join("; ")}
Focus your answers on this word unless the learner asks about something else.`;
}

export function grammarContext(l: GrammarLesson) {
  return `The learner is studying the grammar topic "${l.title}" (${l.category}).
Lesson summary: ${l.explanation.slice(0, 900)}
Memory trick: ${l.memoryTrick}
Focus your answers on this topic unless the learner asks about something else.`;
}

export function openWordTutor(w: WordEntry) {
  return useStore.getState().openConversation({
    topicKey: `word:${w.id}`,
    title: `Word: ${w.word}`,
    context: wordContext(w),
    suggestions: WORD_SUGGESTIONS(w.word),
  });
}

export function openGrammarTutor(l: GrammarLesson) {
  return useStore.getState().openConversation({
    topicKey: `grammar:${l.topicId}`,
    title: `Grammar: ${l.title}`,
    context: grammarContext(l),
    suggestions: [
      "Explain this in simpler English.",
      "Give me five more examples.",
      "What mistakes do learners make most?",
      "Give me a short practice exercise.",
      "Test my understanding.",
    ],
  });
}

/** Interview follow-ups reuse the normal tutor chat, seeded with the full context. */
export function openInterviewFollowUp(opts: { attemptId: string; topicTitle: string; question: string; answer: string; evaluation: InterviewEvaluation }) {
  const { question, answer, evaluation: e, topicTitle } = opts;
  const context = `The learner is practising for interviews/workplace conversations on "${topicTitle}".
Question: "${question}"
Learner's answer: "${answer}"
Your earlier evaluation: overall ${e.overall}/10 (grammar ${e.grammar}, vocabulary ${e.vocabulary}, clarity ${e.clarity}, practical usage ${e.practicalUsage}).
Strengths: ${e.strengths.join("; ")}
Improvements: ${e.improvements.join("; ")}
Suggested improved answer: "${e.improvedAnswer}"
Help the learner understand the feedback and improve further.`;
  return useStore.getState().openConversation({
    topicKey: `interview:${opts.attemptId}`,
    title: `Interview: ${question.slice(0, 60)}${question.length > 60 ? "…" : ""}`,
    context,
    suggestions: [
      "Why did I lose marks on grammar?",
      "Can you make my answer sound more confident?",
      "Give me a shorter version of the improved answer.",
      ...e.followUpQuestions.slice(0, 2).map((f) => `Help me answer: "${f}"`),
    ],
  });
}
