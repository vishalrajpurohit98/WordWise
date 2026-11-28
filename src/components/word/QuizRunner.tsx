"use client";
import { useState } from "react";
import { CheckCircle2, RotateCcw, XCircle } from "lucide-react";
import type { QuizQuestion } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui";

export function QuizRunner({ questions, onComplete, submitLabel = "Check answers" }: { questions: QuizQuestion[]; onComplete: (score: number, total: number) => void; submitLabel?: string }) {
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitted, setSubmitted] = useState(false);

  if (!questions.length) return <p className="text-sm text-muted">No quiz questions are available for this item yet.</p>;

  const score = questions.filter((q) => answers[q.id] === q.answerIndex).length;
  const allAnswered = questions.every((q) => answers[q.id] !== undefined);

  return (
    <div className="space-y-5">
      {questions.map((q, i) => (
        <fieldset key={q.id} className="space-y-2">
          <legend className="text-sm font-medium text-ink">
            {i + 1}. {q.question}
          </legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {q.options.map((opt, oi) => {
              const chosen = answers[q.id] === oi;
              const correct = q.answerIndex === oi;
              return (
                <button
                  key={oi}
                  type="button"
                  disabled={submitted}
                  onClick={() => setAnswers((a) => ({ ...a, [q.id]: oi }))}
                  aria-pressed={chosen}
                  className={cn(
                    "flex min-h-[44px] items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors",
                    !submitted && (chosen ? "border-accent bg-accent-soft" : "border-line bg-surface hover:border-accent/60"),
                    submitted && correct && "border-success bg-success/10",
                    submitted && chosen && !correct && "border-danger bg-danger/10",
                    submitted && !chosen && !correct && "border-line opacity-60"
                  )}
                >
                  {submitted && correct && <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />}
                  {submitted && chosen && !correct && <XCircle className="h-4 w-4 shrink-0 text-danger" />}
                  <span>{opt}</span>
                </button>
              );
            })}
          </div>
          {submitted && <p className="text-sm text-muted">{q.explanation}</p>}
        </fieldset>
      ))}
      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
        {!submitted ? (
          <Button
            disabled={!allAnswered}
            onClick={() => {
              setSubmitted(true);
              onComplete(score, questions.length);
            }}
          >
            {submitLabel}
          </Button>
        ) : (
          <>
            <span className={cn("text-sm font-semibold", score / questions.length >= 0.7 ? "text-success" : "text-warn")}>
              You scored {score} out of {questions.length}
            </span>
            <Button variant="secondary" size="sm" onClick={() => { setAnswers({}); setSubmitted(false); }}>
              <RotateCcw className="h-3.5 w-3.5" /> Try again
            </Button>
          </>
        )}
        {!submitted && !allAnswered && <span className="text-xs text-muted">Answer every question to check.</span>}
      </div>
    </div>
  );
}
