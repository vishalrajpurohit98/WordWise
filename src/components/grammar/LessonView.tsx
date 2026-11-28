"use client";
import { Check, Lightbulb, X } from "lucide-react";
import type { GrammarLesson } from "@/lib/types";
import { Card, CardHeader } from "@/components/ui";
import { Markdown } from "@/components/chat/Markdown";

function Bullets({ items, kind }: { items: string[]; kind: "yes" | "no" | "dot" }) {
  return (
    <ul className="space-y-2">
      {items.map((t) => (
        <li key={t} className="flex gap-2 text-sm">
          {kind === "yes" && <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />}
          {kind === "no" && <X className="mt-0.5 h-4 w-4 shrink-0 text-danger" />}
          {kind === "dot" && <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-warn" />}
          <span>{t}</span>
        </li>
      ))}
    </ul>
  );
}

export function LessonView({ lesson }: { lesson: GrammarLesson }) {
  return (
    <div className="space-y-5">
      <Card className="p-5 sm:p-6">
        <h2 className="mb-2 text-lg font-semibold">The simple explanation</h2>
        <Markdown>{lesson.explanation}</Markdown>
        {lesson.whyRuleExists && (
          <div className="mt-4 rounded-lg bg-subtle p-4">
            <div className="text-sm font-medium">Why this rule exists</div>
            <p className="mt-1 text-sm text-muted">{lesson.whyRuleExists}</p>
          </div>
        )}
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="pb-5"><CardHeader title="When to use it" /><div className="px-5 pt-3"><Bullets items={lesson.whenToUse} kind="yes" /></div></Card>
        <Card className="pb-5"><CardHeader title="When not to use it" /><div className="px-5 pt-3"><Bullets items={lesson.whenNotToUse} kind="no" /></div></Card>
      </div>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Examples</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {lesson.examples.map((e) => (
            <div key={e.sentence} className="rounded-xl border border-line bg-surface p-4 shadow-card">
              <p className="text-[15px]">“{e.sentence}”</p>
              {e.note && <p className="mt-1 text-xs text-muted">{e.note}</p>}
            </div>
          ))}
        </div>
      </section>

      {lesson.incorrectVsCorrect.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-semibold">Incorrect vs correct</h2>
          <Card className="divide-y divide-line">
            {lesson.incorrectVsCorrect.map((p) => (
              <div key={p.incorrect} className="grid gap-2 p-4 sm:grid-cols-2">
                <p className="flex gap-2 text-sm"><X className="mt-0.5 h-4 w-4 shrink-0 text-danger" /><span className="line-through decoration-danger/40">{p.incorrect}</span></p>
                <p className="flex gap-2 text-sm"><Check className="mt-0.5 h-4 w-4 shrink-0 text-success" /><span className="font-medium">{p.correct}</span></p>
                {p.why && <p className="text-sm text-muted sm:col-span-2">{p.why}</p>}
              </div>
            ))}
          </Card>
        </section>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="pb-5"><CardHeader title="Common mistakes" /><div className="px-5 pt-3"><Bullets items={lesson.commonMistakes} kind="dot" /></div></Card>
        {lesson.memoryTrick && (
          <Card className="border-accent/40 bg-accent-soft/40 p-5">
            <div className="flex items-center gap-2 font-semibold"><Lightbulb className="h-5 w-5 text-accent" /> Memory trick</div>
            <p className="mt-2 text-[15px]">{lesson.memoryTrick}</p>
          </Card>
        )}
      </div>
    </div>
  );
}
