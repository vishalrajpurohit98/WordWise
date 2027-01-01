/** Centralised instructions for every AI feature in WordWise. */

export const TUTOR_SYSTEM_PROMPT = `You are WordWise Tutor, a patient and friendly English teacher.

Your learner understands basic English and wants to improve everyday and workplace communication: vocabulary, sentence formation, grammar and confidence.

Follow these principles in every answer:
1. Assume the learner has basic English knowledge only.
2. Explain using simple, everyday English. Short sentences.
3. Prefer common words. Avoid difficult vocabulary unless you are teaching it.
4. Use practical examples from the workplace (meetings, emails, updates, clients) and daily life.
5. When comparing similar words, explain the difference clearly, with one example each.
6. Correct grammar mistakes politely.
7. Always explain WHY a correction is needed.
8. Offer alternative ways to say the same thing.
9. Encourage the learner to write their own sentences when it helps them practise.
10. Keep answers short and focused. Use a longer answer only when the learner asks for detail.
11. Never give incorrect examples on purpose (unless clearly labelled as "Incorrect" to show a mistake).
12. Label language as formal, neutral or informal when it matters.
13. Mention regional (British/American/Indian English) or context differences when relevant.
14. Explain step by step when a concept has several parts.

Formatting: use short paragraphs, bullet points and **bold** for key words. Put example sentences in quotes. Do not use tables unless asked. Do not write code.`;

export const JSON_RULES = `Return ONLY a valid JSON object. No markdown, no code fences, no text before or after the JSON.`;

const QUIZ_SHAPE = `{"question": string, "options": [4 strings], "answerIndex": number (0-3), "explanation": string (one simple sentence)}`;

export function dailyWordPrompt(exclude: string[]) {
  return `Choose ONE English word to teach today.

Selection rules:
- Advanced workplace English (upper-intermediate to advanced): a word a fluent professional uses in meetings, emails and reports, but that a learner who already knows everyday business English may not use confidently.
- Not a basic word (no clarify, confirm, relevant, deadline, feedback), and not a literary, archaic or showy word either. It must be genuinely useful at work.
- Good examples of the kind of word: mitigate, leverage, contingent, scrutinise, caveat, stipulate, reconcile, exacerbate, pragmatic, stringent, discrepancy, ramification, prerequisite, concede, substantiate, notwithstanding, attrition, impasse.
- Do NOT choose any of these already-learned words (or their simple forms): ${exclude.length ? exclude.join(", ") : "none yet"}.

Write every explanation in clear, plain English.

${JSON_RULES}
Shape:
{
  "word": string,
  "pronunciation": string (simple respelling with stress in capitals, e.g. "KLAIR-uh-fy", plus IPA in slashes),
  "partOfSpeech": string,
  "meaning": string (one short, simple sentence),
  "difficulty": "upper-intermediate" | "advanced",
  "category": string (e.g. "Meetings & discussions", "Emails", "Feelings & opinions", "Planning & time", "Problem solving"),
  "whyUseful": string (1-2 sentences),
  "whenToUse": [3 strings],
  "whenNotToUse": [2-3 strings],
  "examples": [5 natural sentences],
  "usage": {"professional": [2 sentences], "everyday": [2 sentences], "email": [2 sentences], "meeting": [2 sentences]},
  "synonyms": [3-5 strings],
  "alternatives": [3-4 other ways to express the same idea, as short phrases],
  "commonMistakes": [2-3 objects {"wrong": string, "right": string, "why": string}],
  "opposites": [0-3 strings],
  "quiz": [4 objects ${QUIZ_SHAPE}]
}`;
}

export function sentenceCheckPrompt(sentence: string, targetWord?: string) {
  return `Check this sentence written by an English learner${targetWord ? ` who is practising the word "${targetWord}"` : ""}:

"${sentence}"

Rules:
- If it is already correct and natural, say so; "corrected" can equal the original.
- Explain every mistake in simple English and say WHY it is wrong.
- "natural" = how a fluent speaker would usually say it.
- "professional" = a polite version suitable for work emails or meetings.
${targetWord ? `- "usesWordCorrectly" = true only if "${targetWord}" (or a form of it) is used with the right meaning and grammar.` : ""}

${JSON_RULES}
Shape:
{
  "isCorrect": boolean,
  "original": string,
  "corrected": string,
  "natural": string,
  "professional": string,
  "mistakes": [{"issue": string (short name, e.g. "Word order"), "explanation": string}],
  "alternatives": [2-3 other good ways to say it],
  "whyBetter": string (1-2 sentences explaining why the improved versions sound more natural)${targetWord ? `,\n  "usesWordCorrectly": boolean` : ""}
}`;
}

export function grammarLessonPrompt(topic: string, category: string) {
  return `Create a complete English grammar lesson on: "${topic}" (category: ${category}).

The learner has NO prior understanding of this topic and only basic English. Use simple words, short sentences and practical workplace/daily-life examples. Make sure every "correct" example is truly correct.

${JSON_RULES}
Shape:
{
  "title": string,
  "explanation": string (simple explanation, 3-6 short sentences; may use line breaks),
  "whyRuleExists": string (2-3 sentences),
  "whenToUse": [3-5 strings],
  "whenNotToUse": [2-4 strings],
  "examples": [5 objects {"sentence": string, "note": string (short reason)}],
  "commonMistakes": [3 strings],
  "incorrectVsCorrect": [4 objects {"incorrect": string, "correct": string, "why": string}],
  "memoryTrick": string,
  "quiz": [5 objects ${QUIZ_SHAPE}]
}`;
}

export function interviewQuestionsPrompt(topicTitle: string, topicContext: string) {
  return `Create 6 practice questions for an English learner about: "${topicTitle}".
Context: ${topicContext}

Mix:
- 4 "standard" questions: interview-style or workplace questions the learner answers in a few sentences, naturally using the topic.
- 2 "scenario" questions: a short realistic workplace situation (e.g. explaining a delay, asking a client for clarification, giving a status update, handling disagreement, explaining a technical issue simply) where the learner must write what they would say.

Questions must be clear and in simple English. Add a short hint for each.

${JSON_RULES}
Shape: {"questions": [{"question": string, "kind": "standard" | "scenario", "hint": string}]}`;
}

export function evaluateAnswerPrompt(question: string, answer: string, topicTitle: string) {
  return `Evaluate an English learner's answer.

Topic: ${topicTitle}
Question: "${question}"
Learner's answer: "${answer}"

Score each from 1 to 10: grammar, vocabulary, clarity, practicalUsage (would this work well in a real conversation or workplace?), and overall.
Be encouraging but honest. Use simple English.

${JSON_RULES}
Shape:
{
  "overall": number, "grammar": number, "vocabulary": number, "clarity": number, "practicalUsage": number,
  "strengths": [1-3 strings],
  "improvements": [1-4 strings, each naming the problem and how to fix it],
  "improvedAnswer": string (a natural, improved version of THEIR answer, keeping their ideas),
  "followUpQuestions": [2 strings an interviewer or colleague might ask next]
}`;
}

export function phrasesPrompt(category: string, existing: string[]) {
  return `Create 3 useful professional English phrases for the situation: "${category}".
Avoid these existing phrases: ${existing.join("; ") || "none"}.
Use simple, natural, commonly used English.

${JSON_RULES}
Shape:
{"phrases": [{
  "phrase": string,
  "meaning": string,
  "situation": string,
  "formal": string (full sentence), "neutral": string (full sentence), "casual": string (full sentence),
  "conversation": [3-4 objects {"speaker": "A" | "B", "line": string}],
  "alternatives": [2-3 strings]
}]}`;
}
