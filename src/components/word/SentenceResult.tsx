"use client";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import type { SentenceCheckResult } from "@/lib/types";
import { Badge } from "@/components/ui";

function Row({ label, text, tone }: { label: string; text: string; tone?: "muted" | "good" }) {
  if (!text) return null;
  return (
    <div className="rounded-lg border border-line bg-surface p-3">
      <div className="text-xs font-medium text-muted">{label}</div>
      <p className={tone === "muted" ? "mt-1 text-sm text-muted line-through decoration-danger/50" : "mt-1 text-[15px] text-ink"}>{text}</p>
    </div>
  );
}

export function SentenceResult({ r, targetWord }: { r: SentenceCheckResult; targetWord?: string }) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {r.isCorrect ? (
          <Badge tone="success"><CheckCircle2 className="h-3.5 w-3.5" /> Grammatically correct</Badge>
        ) : (
          <Badge tone="warn"><AlertCircle className="h-3.5 w-3.5" /> {r.mistakes.length || "Some"} {r.mistakes.length === 1 ? "issue" : "issues"} found</Badge>
        )}
        {targetWord && r.usesWordCorrectly !== undefined && (
          <Badge tone={r.usesWordCorrectly ? "success" : "danger"}>
            {r.usesWordCorrectly ? `"${targetWord}" used correctly` : `"${targetWord}" not used correctly`}
          </Badge>
        )}
      </div>
      <div className="grid gap-2 md:grid-cols-2">
        <Row label="Your sentence" text={r.original} tone={r.isCorrect ? undefined : "muted"} />
        <Row label="Corrected" text={r.corrected} />
        <Row label="More natural" text={r.natural} />
        <Row label="More professional" text={r.professional} />
      </div>
      {r.mistakes.length > 0 && (
        <div className="rounded-lg border border-line bg-subtle/60 p-3">
          <div className="mb-1.5 text-sm font-medium">What to fix and why</div>
          <ul className="space-y-1.5 text-sm">
            {r.mistakes.map((m, i) => (
              <li key={i}><span className="font-medium">{m.issue}:</span> <span className="text-muted">{m.explanation}</span></li>
            ))}
          </ul>
        </div>
      )}
      {r.whyBetter && <p className="text-sm text-muted"><span className="font-medium text-ink">Why the improved version sounds better: </span>{r.whyBetter}</p>}
      {r.alternatives.length > 0 && (
        <div>
          <div className="mb-1 text-sm font-medium">Other ways to say it</div>
          <ul className="list-disc space-y-0.5 pl-5 text-sm text-muted">{r.alternatives.map((a) => <li key={a}>{a}</li>)}</ul>
        </div>
      )}
    </div>
  );
}
