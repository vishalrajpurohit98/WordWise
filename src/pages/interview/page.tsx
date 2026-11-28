"use client";
import Link from "@/lib/router/Link";
import { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "@/lib/router";
import { toast } from "sonner";
import { ArrowLeft, Briefcase, ChevronRight, Lightbulb, MessageCircle, RefreshCw, Wand2 } from "lucide-react";
import { useStore } from "@/store/useStore";
import { useAIStatus } from "@/store/aiStatus";
import { WORKPLACE_SCENARIOS } from "@/data/scenarios";
import { allTopics, getLesson } from "@/lib/grammar";
import { evaluateAnswer, generateInterviewQuestions } from "@/lib/ai/services";
import { errorMessage } from "@/lib/ai/client";
import { openInterviewFollowUp } from "@/lib/tutor";
import type { InterviewAttempt, InterviewQuestion } from "@/lib/types";
import { cn, nowISO, uid } from "@/lib/utils";
import { Badge, Button, Card, ConfirmDialog, EmptyState, PageHeader, Skeleton, Textarea } from "@/components/ui";
import { AIRequiredNotice } from "@/components/ai/AIRequired";

interface Topic { key: string; title: string; context: string; group: string }

function useTopics(): Topic[] {
  const words = useStore((s) => s.words);
  const custom = useStore((s) => s.customTopics);
  const progress = useStore((s) => s.grammarProgress);
  const lessons = useStore((s) => s.grammarLessons);
  return useMemo(() => {
    const out: Topic[] = WORKPLACE_SCENARIOS.map((s) => ({ key: `scenario:${s.id}`, title: s.title, context: s.context, group: "Workplace scenarios" }));
    Object.values(words)
      .filter((w) => w.status !== "new")
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .forEach((w) => out.push({ key: `word:${w.id}`, title: `Using "${w.word}"`, context: `Practise using the word "${w.word}" (${w.meaning}) naturally in interview and workplace answers.`, group: "Words you've learned" }));
    allTopics(custom)
      .filter((t) => progress[t.id]?.opened && getLesson(t.id, lessons))
      .forEach((t) => out.push({ key: `grammar:${t.id}`, title: t.title, context: `Practise using "${t.title}" (${t.category}) correctly in workplace communication.`, group: "Grammar you've studied" }));
    return out;
  }, [words, custom, progress, lessons]);
}

function scoreTone(n: number) {
  return n >= 8 ? "text-success" : n >= 5 ? "text-warn" : "text-danger";
}

function QuestionCard({ q, index, topic }: { q: InterviewQuestion; index: number; topic: Topic }) {
  const router = useRouter();
  const { configured } = useAIStatus();
  const allAttempts = useStore((s) => s.interviewAttempts);
  const attempts = allAttempts.filter((a) => a.questionId === q.id);
  const addAttempt = useStore((s) => s.addInterviewAttempt);
  const [answer, setAnswer] = useState("");
  const [loading, setLoading] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const latest: InterviewAttempt | undefined = attempts.at(-1);

  const evaluate = async () => {
    setLoading(true);
    try {
      const evaluation = await evaluateAnswer(q.question, answer.trim(), topic.title);
      addAttempt({ id: uid("att"), questionId: q.id, answer: answer.trim(), evaluation, at: nowISO() });
      setAnswer("");
      toast.success(`Scored ${evaluation.overall}/10`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  const followUp = () => {
    if (!latest) return;
    const id = openInterviewFollowUp({ attemptId: latest.id, topicTitle: topic.title, question: q.question, answer: latest.answer, evaluation: latest.evaluation });
    router.push(`/tutor?c=${id}`);
  };

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium text-muted">Question {index + 1}</span>
        {q.kind === "scenario" && <Badge tone="accent">Scenario</Badge>}
        {attempts.length > 0 && <Badge tone="success">{attempts.length} {attempts.length === 1 ? "attempt" : "attempts"}</Badge>}
      </div>
      <p className="mt-2 text-[16px] font-medium leading-snug">{q.question}</p>
      {q.hint && (
        <button onClick={() => setShowHint((h) => !h)} className="mt-2 inline-flex items-center gap-1 text-xs text-muted hover:text-ink">
          <Lightbulb className="h-3.5 w-3.5" /> {showHint ? q.hint : "Show hint"}
        </button>
      )}

      <Textarea value={answer} onChange={(e) => setAnswer(e.target.value)} rows={4} className="mt-3" placeholder={latest ? "Try again with an improved answer…" : "Write your answer in a few sentences…"} aria-label={`Answer to question ${index + 1}`} />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button onClick={evaluate} loading={loading} disabled={!configured || answer.trim().split(/\s+/).length < 4}>{latest ? "Evaluate new answer" : "Evaluate my answer"}</Button>
        {answer && answer.trim().split(/\s+/).length < 4 && <span className="text-xs text-muted">Write at least a full sentence.</span>}
      </div>

      {latest && (
        <div className="mt-5 space-y-4 rounded-xl border border-line bg-subtle/40 p-4">
          <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
            <div><span className={cn("text-3xl font-bold", scoreTone(latest.evaluation.overall))}>{latest.evaluation.overall}</span><span className="text-muted">/10 overall</span></div>
            {([["Grammar", latest.evaluation.grammar], ["Vocabulary", latest.evaluation.vocabulary], ["Clarity", latest.evaluation.clarity], ["Practical use", latest.evaluation.practicalUsage]] as const).map(([l, v]) => (
              <div key={l} className="text-sm"><span className="text-muted">{l} </span><span className={cn("font-semibold", scoreTone(v))}>{v}</span></div>
            ))}
          </div>
          <div className="text-sm"><span className="font-medium">Your answer: </span><span className="text-muted">{latest.answer}</span></div>
          <div className="grid gap-3 md:grid-cols-2">
            {latest.evaluation.strengths.length > 0 && (
              <div><div className="mb-1 text-sm font-medium text-success">What went well</div><ul className="list-disc space-y-1 pl-5 text-sm">{latest.evaluation.strengths.map((s) => <li key={s}>{s}</li>)}</ul></div>
            )}
            {latest.evaluation.improvements.length > 0 && (
              <div><div className="mb-1 text-sm font-medium text-warn">What to improve</div><ul className="list-disc space-y-1 pl-5 text-sm">{latest.evaluation.improvements.map((s) => <li key={s}>{s}</li>)}</ul></div>
            )}
          </div>
          <div className="rounded-lg border border-line bg-surface p-3">
            <div className="text-xs font-medium text-muted">Suggested improved answer</div>
            <p className="mt-1 text-[15px]">{latest.evaluation.improvedAnswer}</p>
          </div>
          {latest.evaluation.followUpQuestions.length > 0 && (
            <div>
              <div className="mb-1 text-sm font-medium">Possible follow-up questions</div>
              <ul className="space-y-1 text-sm text-muted">{latest.evaluation.followUpQuestions.map((f) => <li key={f} className="flex gap-1.5"><ChevronRight className="mt-0.5 h-4 w-4 shrink-0" />{f}</li>)}</ul>
            </div>
          )}
          <Button variant="soft" onClick={followUp}><MessageCircle className="h-4 w-4" /> Ask follow-up</Button>
        </div>
      )}
    </Card>
  );
}

function TopicView({ topic }: { topic: Topic }) {
  const { configured } = useAIStatus();
  const set = useStore((s) => s.interviewSets[topic.key]);
  const { saveInterviewSet, deleteInterviewSet } = useStore.getState();
  const [loading, setLoading] = useState(false);
  const [confirm, setConfirm] = useState(false);

  const generate = async () => {
    setLoading(true);
    try {
      const questions = await generateInterviewQuestions(topic.title, topic.context);
      if (set) deleteInterviewSet(topic.key);
      saveInterviewSet({ topicKey: topic.key, topicTitle: topic.title, questions, createdAt: nowISO() });
      toast.success(`${questions.length} questions ready`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <Link href="/interview" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"><ArrowLeft className="h-4 w-4" /> All topics</Link>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-sm text-muted">{topic.group}</p>
          <h1 className="text-2xl font-semibold tracking-tight">{topic.title}</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">{topic.context}</p>
        </div>
        {set && configured && <Button variant="secondary" onClick={() => setConfirm(true)} loading={loading}><RefreshCw className="h-4 w-4" /> New questions</Button>}
      </div>
      <AIRequiredNotice feature="Interview practice" className="mb-4" />
      {loading && !set ? (
        <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-40 w-full" />)}</div>
      ) : !set ? (
        <Card>
          <EmptyState
            icon={<Wand2 className="h-5 w-5" />}
            title="No questions yet for this topic"
            description="Generate 6 questions, including 2 workplace scenarios. They're saved so you can come back to them."
            action={<Button onClick={generate} loading={loading} disabled={!configured}>Generate questions</Button>}
          />
        </Card>
      ) : (
        <div className="space-y-4">{set.questions.map((q, i) => <QuestionCard key={q.id} q={q} index={i} topic={topic} />)}</div>
      )}
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} title="Replace these questions?" message="You'll get a new set of questions. Answers to the current questions will be removed (your progress statistics are kept)." confirmLabel="Replace" onConfirm={generate} />
    </div>
  );
}

function Inner() {
  const params = useSearchParams();
  const topics = useTopics();
  const sets = useStore((s) => s.interviewSets);
  const attempts = useStore((s) => s.interviewAttempts);
  const key = params.get("topic");

  if (key) {
    const t = topics.find((x) => x.key === key);
    // A grammar topic opened directly from its lesson may not be in the list yet.
    if (!t && key.startsWith("grammar:")) {
      const id = key.slice(8);
      const g = allTopics(useStore.getState().customTopics).find((x) => x.id === id);
      if (g) return <TopicView topic={{ key, title: g.title, context: `Practise using "${g.title}" correctly in workplace communication.`, group: "Grammar" }} />;
    }
    if (t) return <TopicView topic={t} />;
    return <Card><EmptyState title="Topic not found" action={<Link href="/interview" className="text-accent hover:underline">See all topics</Link>} /></Card>;
  }

  const groups = [...new Set(topics.map((t) => t.group))];
  return (
    <div>
      <PageHeader title="Interview Practice" description="Answer job-interview and workplace questions, get scored feedback and an improved answer, then ask the tutor follow-up questions." />
      {groups.map((g) => (
        <section key={g} className="mb-6">
          <h2 className="mb-3 text-sm font-medium text-muted">{g}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {topics.filter((t) => t.group === g).map((t) => {
              const s = sets[t.key];
              const answered = s ? s.questions.filter((q) => attempts.some((a) => a.questionId === q.id)).length : 0;
              return (
                <Link key={t.key} href={`/interview?topic=${encodeURIComponent(t.key)}`} className="rounded-xl border border-line bg-surface p-4 shadow-card hover:border-accent/60">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-medium">{t.title}</span>
                    <Briefcase className="h-4 w-4 shrink-0 text-accent" />
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm text-muted">{t.context}</p>
                  <p className="mt-3 text-xs text-muted">{s ? `${answered}/${s.questions.length} answered` : "Not started"}</p>
                </Link>
              );
            })}
          </div>
        </section>
      ))}
      {topics.length === WORKPLACE_SCENARIOS.length && (
        <p className="text-sm text-muted">Words you mark as learned and grammar lessons you open will also appear here as practice topics.</p>
      )}
    </div>
  );
}

export default function InterviewPage() {
  return <Suspense fallback={<Skeleton className="h-64 w-full" />}><Inner /></Suspense>;
}
