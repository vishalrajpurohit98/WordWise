import type { GrammarTopic } from "@/lib/types";
import { slugify } from "@/lib/utils";

export const GRAMMAR_CATEGORIES: { name: string; description: string }[] = [
  { name: "Prepositions", description: "Small words like in, on and at that show place and time." },
  { name: "Punctuation", description: "Marks that make your writing clear and easy to read." },
  { name: "Commonly Confused Words", description: "Words that look or sound alike but mean different things." },
  { name: "Sentence Formation", description: "How to build clear questions, requests and sentences." },
  { name: "Tenses", description: "How to talk about the past, present and future." },
  { name: "Common English Phrases", description: "Everyday workplace phrases and how to use them." },
  { name: "My Topics", description: "Topics you added yourself." },
];

const raw: Record<string, string[]> = {
  Prepositions: ["In vs On vs At", "Above vs Over", "Below vs Under", "Before vs After", "Between vs Among", "Since vs For", "During vs While", "By vs Until", "Into vs Onto", "From vs To"],
  Punctuation: ["Full stop", "Comma", "Question mark", "Exclamation mark", "Colon", "Semicolon", "Apostrophe", "Quotation marks", "Hyphen", "Dash"],
  "Commonly Confused Words": ["Then vs Than", "Affect vs Effect", "Your vs You're", "Their vs There vs They're", "Its vs It's", "Advice vs Advise", "Accept vs Except", "Loose vs Lose", "Further vs Farther"],
  "Sentence Formation": ["How to frame questions", "How to form negative sentences", "How to make polite requests", "How to construct professional sentences", "How to connect two sentences", "How to avoid incomplete sentences", "Subject-verb agreement", "Articles: A, An and The"],
  Tenses: ["Simple present", "Present continuous", "Present perfect", "Simple past", "Past continuous", "Future tense", "Practical differences between tenses"],
  "Common English Phrases": ["Let's get started", "Moving forward", "As discussed", "On the other hand", "Having said that", "In case of", "As far as I know", "Just to confirm", "Please let me know", "Looking forward to hearing from you"],
};

export const BUILTIN_TOPICS: GrammarTopic[] = Object.entries(raw).flatMap(([category, titles]) =>
  titles.map((title) => ({ id: slugify(title), title, category }))
);

export function normalizeTopicName(s: string) {
  return s.toLowerCase().replace(/\bversus\b/g, "vs").replace(/[^a-z0-9]+/g, " ").trim();
}
