"use client";
import Link from "@/lib/router/Link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { CalendarClock, CheckCircle2, Eye, RotateCcw } from "lucide-react";
import { useStore } from "@/store/useStore";
import { useAIStatus } from "@/store/aiStatus";
import { averageScore, dueState, REVISION_STAGES, type DueState } from "@/lib/learning/revision";
import { buildRevisionQuiz } from "@/lib/learning/quiz";
import { checkSentence } from "@/lib/ai/services";
import { errorMessage } from "@/lib/ai/client";
import type { RevisionSchedule, SentenceCheckResult, WordEntry } from "@/lib/types";
import { cn, dayKey, diffDays, formatDay } from "@/lib/utils";
import { Badge, Button, Card, Dialog, EmptyState, PageHeader, Tabs, Textarea } from "@/components/ui";
import { QuizRunner } from "@/components/word/QuizRunner";
import { SentenceResult } from "@/components/word/SentenceResult";
import { SpeakButton } from "@/components/word/SpeakButton";

function SelfRate({ onRate }: { onRate: (score: number) => void }) {
  return (
    <div className="grid gap-2 sm:grid-cols-3">
      <Button variant="secondary" onClick={() => onRate(0.2)}>I forgot</Button>
      <Button variant="secondary" onClick={() => onRate(0.6)}>I partly remembered</Button>
      <Button onClick={() => onRate(1)}>I remembered</Button>
    </div>
  );
}

function QuickTask({ w, onDone }: { w: WordEntry; onDone: (s: number) => void }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="space-y-5 text-center">
      <div className="flex items-center justify-center gap-3">
        <span className="text-4xl font-bold tracking-tight text-primary dark:text-ink">{w.word}</span>
        <SpeakButton text={w.word} />
      </div>
      {!shown ? (
        <>
          <p className="text-sm text-muted">Say the meaning in your own words, then check.</p>
          <Button onClick={() => setShown(true)}><Eye className="h-4 w-4" /> Show meaning</Button>
        </>
      ) : (
        <>
          <div className="rounded-lg bg-subtle p-4 text-left">
            <p className="font-medium">{w.meaning}</p>
            <p className="mt-2 text-sm text-muted">“{w.examples[0]}”</p>
          </div>
          <p className="text-sm text-muted">How well did you remember?</p>
          <SelfRate onRate={onDone} />
        </>
      )}
    </div>
  );
}

function SentenceTask({ w, onDone }: { w: WordEntry; onDone: (s: number) => void }) {
  const { configured } = useAIStatus();
  const record = useStore((s) => s.recordSentenceAttempt);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<SentenceCheckResult | null>(null);
  const [selfCheck, setSelfCheck] = useState(false);

  const check = async () => {
    setLoading(true);
    try {
      const r = await checkSentence(text.trim(), w.word);
      setResult(r);
      record(w.id, text.trim(), r.isCorrect && r.usesWordCorrectly !== false);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setLoading(false);
    }
  };
  const score = result ? (result.usesWordCorrectly === false ? 0.3 : result.isCorrect ? 1 : 0.7) : 0;

  return (
    <div className="space-y-4">
      <p className="text-sm">Write a sentence using <strong>{w.word}</strong> <span className="text-muted">({w.meaning.toLowerCase()})</span>.</p>
      <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} disabled={!!result || selfCheck} placeholder={`Your sentence with "${w.word}"…`} />
      {!result && !selfCheck && (
        <div className="flex flex-wrap gap-2">
          {configured ? (
            <Button onClick={check} loading={loading} disabled={text.trim().split(/\s+/).length < 3}>Check with AI</Button>
          ) : (
            <Button onClick={() => setSelfCheck(true)} disabled={text.trim().split(/\s+/).length < 3}>Compare with examples</Button>
          )}
        </div>
      )}
      {result && (
        <>
          <SentenceResult r={result} targetWord={w.word} />
          <Button className="w-full" onClick={() => onDone(score)}>Finish revision</Button>
        </>
      )}
      {selfCheck && (
        <>
          <div className="rounded-lg bg-subtle p-4 text-sm">
            <div className="mb-1 font-medium">Compare with these correct examples:</div>
            <ul className="list-disc space-y-1 pl-5 text-muted">{w.examples.slice(0, 3).map((e) => <li key={e}>{e}</li>)}</ul>
          </div>
          <p className="text-sm text-muted">Was your sentence correct?</p>
          <div className="grid gap-2 sm:grid-cols-3">
            <Button variant="secondary" onClick={() => { record(w.id, text.trim(), false); onDone(0.3); }}>Probably not</Button>
            <Button variant="secondary" onClick={() => { record(w.id, text.trim(), false); onDone(0.7); }}>Mostly</Button>
            <Button onClick={() => { record(w.id, text.trim(), true); onDone(1); }}>Yes</Button>
          </div>
        </>
      )}
    </div>
  );
}

function QuizTask({ w, kind, onDone }: { w: WordEntry; kind: "quiz" | "review" | "retention"; onDone: (s: number) => void }) {
  const words = useStore((s) => s.words);
  const log = useStore((s) => s.log);
  const questions = useMemo(() => buildRevisionQuiz(w, Object.values(words), kind), [w.id, kind]); // eslint-disable-line react-hooks/exhaustive-deps
  const [score, setScore] = useState<number | null>(null);
  return (
    <div className="space-y-4">
      <QuizRunner
        questions={questions}
        onComplete={(s, t) => { setScore(s / t); log("quiz", { refId: w.id, score: s, total: t }); }}
      />
      {score !== null && <Button className="w-full" onClick={() => onDone(score)}>Finish revision</Button>}
    </div>
  );
}

function TaskDialog({ sched, onClose }: { sched: RevisionSchedule; onClose: () => void }) {
  const w = useStore((s) => s.words[sched.wordId]);
  const complete = useStore((s) => s.completeRevision);
  const stage = REVISION_STAGES[sched.stage];
  if (!w || !stage) return null;

  const done = (score: number) => {
    complete(w.id, score);
    const next = useStore.getState().revisions[w.id];
    if (next.completed) toast.success(`"${w.word}" is now mastered!`);
    else if (score >= 0.7) toast.success(`Well done. Next revision: ${formatDay(next.nextDue)}`);
    else toast.message(`Keep practising. We'll ask again on ${formatDay(next.nextDue)}.`);
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title={`Day ${stage.day}: ${stage.label}`} wide={stage.type !== "quick"}>
      <p className="mb-4 text-sm text-muted">{stage.description}</p>
      {stage.type === "quick" && <QuickTask w={w} onDone={done} />}
      {stage.type === "sentence" && <SentenceTask w={w} onDone={done} />}
      {(stage.type === "quiz" || stage.type === "review" || stage.type === "retention") && <QuizTask w={w} kind={stage.type} onDone={done} />}
    </Dialog>
  );
}

export default function RevisionPage() {
  const revisions = useStore((s) => s.revisions);
  const words = useStore((s) => s.words);
  const [tab, setTab] = useState<DueState>("today");
  const [active, setActive] = useState<RevisionSchedule | null>(null);
  const today = dayKey();

  const all = Object.values(revisions).filter((r) => words[r.wordId]);
  const by = (st: DueState) => all.filter((r) => dueState(r) === st).sort((a, b) => a.nextDue.localeCompare(b.nextDue));
  const list = tab === "today" ? [...by("overdue"), ...by("today")] : by(tab);
  const weak = all.filter((r) => { const a = averageScore(r); return a !== null && a < 0.7 && !r.completed; });

  return (
    <div>
      <PageHeader title="Revision Centre" description="Spaced repetition: revise each word on day 2, 4, 7, 14 and 30 after learning it. Pass every stage to master the word." />

      {weak.length > 0 && (
        <Card className="mb-5 border-warn/40 p-4">
          <div className="text-sm font-medium">Needs more practice</div>
          <p className="text-sm text-muted">These words scored below 70% in recent revisions:</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {weak.map((r) => <Link key={r.wordId} href={`/daily-word?id=${r.wordId}`} className="rounded-md border border-line bg-surface px-2.5 py-1 text-sm hover:border-accent">{words[r.wordId].word}</Link>)}
          </div>
        </Card>
      )}

      <Tabs value={tab} onChange={setTab} className="mb-4" items={[
        { value: "today", label: "Due today", count: by("today").length + by("overdue").length },
        { value: "overdue", label: "Overdue", count: by("overdue").length },
        { value: "upcoming", label: "Upcoming", count: by("upcoming").length },
        { value: "completed", label: "Completed", count: by("completed").length },
      ]} />

      <Card>
        {list.length === 0 ? (
          <EmptyState
            icon={tab === "completed" ? <CheckCircle2 className="h-5 w-5" /> : <RotateCcw className="h-5 w-5" />}
            title={all.length === 0 ? "No words in your revision plan yet" : tab === "today" ? "Nothing due today" : tab === "completed" ? "No completed revisions yet" : "Nothing here"}
            description={all.length === 0 ? "Mark a word as learned on its page to start its revision plan." : tab === "today" ? "Nice work. Check Upcoming to see what's next." : undefined}
            action={all.length === 0 && <Link href="/daily-word" className="text-sm font-medium text-accent hover:underline">Go to today's word</Link>}
          />
        ) : (
          <ul className="divide-y divide-line">
            {list.map((r) => {
              const w = words[r.wordId];
              const st = dueState(r);
              const stage = REVISION_STAGES[r.stage];
              const late = diffDays(today, r.nextDue);
              const lastFail = r.history.at(-1) && !r.history.at(-1)!.passed;
              return (
                <li key={r.wordId} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/daily-word?id=${w.id}`} className="text-[16px] font-semibold hover:text-accent">{w.word}</Link>
                      {st === "overdue" && <Badge tone="danger">{late} {late === 1 ? "day" : "days"} overdue</Badge>}
                      {st === "today" && <Badge tone="accent">Due today</Badge>}
                      {lastFail && <Badge tone="warn">Retry</Badge>}
                    </div>
                    <p className="mt-0.5 text-sm text-muted">
                      {r.completed ? `Mastered after ${r.history.length} attempts` : `${stage.label} (day ${stage.day})${st === "upcoming" ? `, due ${formatDay(r.nextDue)}` : ""}`}
                    </p>
                    {/* Stage track: a real sequence */}
                    <div className="mt-2 flex items-center gap-1" aria-label={`Stage ${Math.min(r.stage, 5)} of 5`}>
                      {REVISION_STAGES.map((s, i) => (
                        <span key={s.day} title={`Day ${s.day}: ${s.label}`} className={cn("h-1.5 w-8 rounded-full", i < r.stage ? "bg-success" : i === r.stage && !r.completed ? "bg-accent" : "bg-subtle")} />
                      ))}
                    </div>
                  </div>
                  {!r.completed && (
                    <Button variant={st === "upcoming" ? "secondary" : "primary"} onClick={() => setActive(r)}>
                      {st === "upcoming" ? <><CalendarClock className="h-4 w-4" /> Revise early</> : "Start revision"}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {active && <TaskDialog sched={active} onClose={() => setActive(null)} />}
    </div>
  );
}
