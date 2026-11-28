"use client";
import Link from "@/lib/router/Link";
import { BookOpen, Brain, Check, Flame, GraduationCap, MessageCircle, PenLine, RotateCcw, Target, Trophy } from "lucide-react";
import { useStore } from "@/store/useStore";
import { useTodayWord } from "@/lib/useTodayWord";
import { countOf, currentStreak, didToday, quizAccuracy } from "@/lib/learning/stats";
import { dueState } from "@/lib/learning/revision";
import { capitalize, cn, pct } from "@/lib/utils";
import { Badge, Button, Card, CardHeader, Progress, Skeleton, Stat } from "@/components/ui";
import { SpeakButton } from "@/components/word/SpeakButton";
import { AIRequiredNotice } from "@/components/ai/AIRequired";

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default function Dashboard() {
  const { word, loading, error, exhausted, retry, configured } = useTodayWord();
  const activity = useStore((s) => s.activity);
  const words = useStore((s) => s.words);
  const revisions = useStore((s) => s.revisions);
  const grammarProgress = useStore((s) => s.grammarProgress);

  const streak = currentStreak(activity);
  const all = Object.values(words);
  const learned = all.filter((w) => w.status !== "new").length;
  const mastered = all.filter((w) => w.status === "mastered").length;
  const dueRevisions = Object.values(revisions).filter((r) => ["today", "overdue"].includes(dueState(r))).length;
  const grammarDone = Object.values(grammarProgress).filter((g) => g.completed).length;
  const acc = quizAccuracy(activity);
  const sentences = countOf(activity, "sentence_check") + countOf(activity, "word_practice");

  const tasks = [
    { label: "Today's word learned", done: !!word?.learnedAt },
    { label: "Grammar lesson completed", done: didToday(activity, ["grammar_completed"]) },
    { label: "Practice completed", done: didToday(activity, ["quiz", "word_practice", "sentence_check", "revision"]) },
    { label: "Interview practice", done: didToday(activity, ["interview_answer"]), optional: true },
  ];
  const required = tasks.filter((t) => !t.optional);
  const progress = pct(required.filter((t) => t.done).length, required.length);

  const today = new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });

  return (
    <div className="space-y-6">
      {/* Welcome */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm text-muted">{today}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">{greeting()}. Ready for today's word?</h1>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 text-sm">
            <Flame className={cn("h-5 w-5", streak ? "text-warn" : "text-muted")} aria-hidden />
            <span><span className="font-semibold">{streak}</span> day streak</span>
          </div>
          <div className="w-40">
            <div className="mb-1 flex justify-between text-xs text-muted"><span>Today</span><span>{progress}%</span></div>
            <Progress value={progress} />
          </div>
        </div>
      </div>

      {!configured && <AIRequiredNotice feature="A new word every day" />}

      <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        {/* Today's word */}
        <Card className="overflow-hidden">
          {loading && !word ? (
            <div className="space-y-3 p-6">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-14 w-56" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          ) : word ? (
            <div className="p-6 sm:p-7">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-sm font-medium text-muted">Today's word</span>
                <Badge tone="accent">{capitalize(word.partOfSpeech)}</Badge>
                <Badge>{capitalize(word.difficulty)}</Badge>
                <Badge>{word.category}</Badge>
                {word.source === "starter" && <Badge tone="warn">Built-in</Badge>}
              </div>
              <div className="mt-3 flex items-center gap-4">
                <h2 className="text-5xl font-bold tracking-tight text-primary dark:text-ink sm:text-6xl">{word.word}</h2>
                <SpeakButton text={word.word} />
              </div>
              <p className="mt-1 text-sm text-muted">{word.pronunciation}</p>
              <p className="mt-4 text-lg leading-snug">{word.meaning}</p>
              <p className="mt-2 max-w-xl text-sm text-muted">{word.whyUseful}</p>
              {word.examples[0] && <p className="mt-4 border-l-2 border-accent pl-3 text-[15px] italic text-ink/90">“{word.examples[0]}”</p>}
              <Link href="/daily-word" className="mt-6 inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-fg hover:opacity-90">
                <BookOpen className="h-4 w-4" /> {word.learnedAt ? "Review this word" : "Start learning"}
              </Link>
            </div>
          ) : (
            <div className="p-6">
              <p className="font-medium">{error ? "Today's word couldn't be loaded" : exhausted ? "You've used all built-in words" : "No word yet"}</p>
              <p className="mt-1 text-sm text-muted">
                {error ?? (exhausted ? "Connect Groq in AI Settings to get a new practical word every day." : "")}
              </p>
              <div className="mt-4 flex gap-2">
                <Button onClick={retry} loading={loading}>Try again</Button>
                {!configured && <Link href="/settings" className="inline-flex h-10 items-center rounded-lg border border-line px-4 text-sm font-medium hover:bg-subtle">AI Settings</Link>}
              </div>
            </div>
          )}
        </Card>

        {/* Today's progress */}
        <Card className="pb-4">
          <CardHeader title="Today's learning" description="Complete the first three to finish today's session." icon={<Target className="h-5 w-5" />} />
          <ul className="mt-3 space-y-1 px-3">
            {tasks.map((t) => (
              <li key={t.label} className="flex items-center gap-3 rounded-lg px-2 py-2.5">
                <span className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-full border", t.done ? "border-success bg-success text-white" : "border-line")}>
                  {t.done && <Check className="h-3.5 w-3.5" />}
                </span>
                <span className={cn("flex-1 text-sm", t.done && "text-muted line-through")}>{t.label}</span>
                {t.optional && <span className="text-xs text-muted">Optional</span>}
              </li>
            ))}
          </ul>
          {dueRevisions > 0 && (
            <Link href="/revision" className="mx-5 mt-2 flex items-center justify-between rounded-lg bg-accent-soft px-3 py-2.5 text-sm font-medium text-primary hover:opacity-90 dark:text-accent">
              <span className="flex items-center gap-2"><RotateCcw className="h-4 w-4" /> {dueRevisions} {dueRevisions === 1 ? "revision" : "revisions"} due</span>
              <span>Start</span>
            </Link>
          )}
        </Card>
      </div>

      {/* Stats */}
      <section aria-label="Learning statistics" className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        <Stat label="Words learned" value={learned} icon={<BookOpen className="h-4 w-4" />} />
        <Stat label="Mastered" value={mastered} icon={<Trophy className="h-4 w-4" />} />
        <Stat label="Pending revision" value={dueRevisions} icon={<RotateCcw className="h-4 w-4" />} />
        <Stat label="Grammar lessons" value={grammarDone} icon={<GraduationCap className="h-4 w-4" />} />
        <Stat label="Quiz accuracy" value={acc.total ? `${pct(acc.correct, acc.total)}%` : "—"} hint={acc.total ? `${acc.correct}/${acc.total} correct` : "No quizzes yet"} icon={<Brain className="h-4 w-4" />} />
        <Stat label="Sentences practised" value={sentences} hint={sentences === 1 ? "1 sentence checked" : `${sentences} sentences checked`} icon={<PenLine className="h-4 w-4" />} />
      </section>

      {/* Quick access */}
      <section>
        <h2 className="mb-3 text-sm font-medium text-muted">Quick access</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          {[
            { href: "/daily-word", label: "Continue learning", icon: BookOpen },
            { href: "/improve", label: "Practise a sentence", icon: PenLine },
            { href: "/tutor", label: "Ask AI Tutor", icon: MessageCircle },
            { href: "/grammar", label: "Grammar lessons", icon: GraduationCap },
            { href: "/vocabulary", label: "Review words", icon: RotateCcw },
          ].map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-4 text-sm font-medium shadow-card hover:border-accent/60">
              <Icon className="h-5 w-5 text-accent" aria-hidden /> {label}
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
