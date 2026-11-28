"use client";
import { useState } from "react";
import type { GrammarLesson } from "@/lib/types";
import { Button, Input, Label, Textarea } from "@/components/ui";

const lines = (s: string) => s.split("\n").map((l) => l.trim()).filter(Boolean);

/** Edit a lesson as plain text. Lists are one item per line. */
export function LessonEditor({ lesson, onSave, onCancel }: { lesson: GrammarLesson; onSave: (l: GrammarLesson) => void; onCancel: () => void }) {
  const [f, setF] = useState({
    title: lesson.title,
    explanation: lesson.explanation,
    whyRuleExists: lesson.whyRuleExists,
    whenToUse: lesson.whenToUse.join("\n"),
    whenNotToUse: lesson.whenNotToUse.join("\n"),
    examples: lesson.examples.map((e) => (e.note ? `${e.sentence} | ${e.note}` : e.sentence)).join("\n"),
    commonMistakes: lesson.commonMistakes.join("\n"),
    pairs: lesson.incorrectVsCorrect.map((p) => `${p.incorrect} | ${p.correct} | ${p.why}`).join("\n"),
    memoryTrick: lesson.memoryTrick,
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((p) => ({ ...p, [k]: e.target.value }));

  const save = () => {
    onSave({
      ...lesson,
      title: f.title.trim() || lesson.title,
      explanation: f.explanation.trim(),
      whyRuleExists: f.whyRuleExists.trim(),
      whenToUse: lines(f.whenToUse),
      whenNotToUse: lines(f.whenNotToUse),
      examples: lines(f.examples).map((l) => {
        const [sentence, note] = l.split("|").map((x) => x.trim());
        return { sentence, note };
      }),
      commonMistakes: lines(f.commonMistakes),
      incorrectVsCorrect: lines(f.pairs)
        .map((l) => {
          const [incorrect, correct, why = ""] = l.split("|").map((x) => x.trim());
          return { incorrect, correct, why };
        })
        .filter((p) => p.incorrect && p.correct),
      memoryTrick: f.memoryTrick.trim(),
      source: lesson.source === "builtin" ? "custom" : lesson.source,
      updatedAt: new Date().toISOString(),
    });
  };

  const field = (k: keyof typeof f, label: string, rows: number, hint?: string) => (
    <div>
      <Label htmlFor={`f-${k}`}>{label}</Label>
      {hint && <p className="-mt-1 mb-1.5 text-xs text-muted">{hint}</p>}
      <Textarea id={`f-${k}`} rows={rows} value={f[k]} onChange={set(k)} />
    </div>
  );

  return (
    <div className="space-y-4">
      <div>
        <Label htmlFor="f-title">Title</Label>
        <Input id="f-title" value={f.title} onChange={set("title")} />
      </div>
      {field("explanation", "Simple explanation", 6)}
      {field("whyRuleExists", "Why the rule exists", 3)}
      <div className="grid gap-4 md:grid-cols-2">
        {field("whenToUse", "When to use it", 4, "One point per line.")}
        {field("whenNotToUse", "When not to use it", 4, "One point per line.")}
      </div>
      {field("examples", "Examples", 5, "One per line. Optional note after a | character.")}
      {field("commonMistakes", "Common mistakes", 3, "One per line.")}
      {field("pairs", "Incorrect vs correct", 4, "Format: incorrect | correct | why")}
      {field("memoryTrick", "Memory trick", 2)}
      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <Button variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button onClick={save}>Save lesson</Button>
      </div>
    </div>
  );
}
