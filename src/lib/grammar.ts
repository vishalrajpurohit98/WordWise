"use client";
import { BUILTIN_TOPICS, normalizeTopicName } from "@/data/grammarCatalog";
import { BUILTIN_LESSONS } from "@/data/grammarLessons";
import type { GrammarLesson, GrammarTopic } from "@/lib/types";
import { useStore } from "@/store/useStore";

const EPOCH = "2026-01-01T00:00:00.000Z";

export function allTopics(custom: GrammarTopic[]): GrammarTopic[] {
  return [...BUILTIN_TOPICS, ...custom];
}

/** Saved lesson (edited/AI) wins over the built-in one. */
export function getLesson(topicId: string, saved: Record<string, GrammarLesson>): GrammarLesson | null {
  if (saved[topicId]) return saved[topicId];
  const b = BUILTIN_LESSONS.find((l) => l.topicId === topicId);
  return b ? { ...b, source: "builtin", createdAt: EPOCH, updatedAt: EPOCH } : null;
}

export function findDuplicateTopic(name: string): GrammarTopic | undefined {
  const n = normalizeTopicName(name);
  return allTopics(useStore.getState().customTopics).find((t) => normalizeTopicName(t.title) === n);
}
