import Link from "@/lib/router/Link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ArrowRight, Bell, BookOpen, Brain, Check, Flame, GraduationCap, MessageCircle, MessagesSquare, PenLine, RotateCcw, Trophy } from "lucide-react";
import { useStore } from "@/store/useStore";
import { useTodayWord } from "@/lib/useTodayWord";
import { activeDays, currentStreak, longestStreak, quizAccuracy } from "@/lib/learning/stats";
import { useTotals } from "@/lib/learning/useTotals";
import { goalStatus, streakTarget } from "@/lib/learning/goals";
import { WeekGlance, WeeklyRecapDialog } from "@/components/progress/WeeklySummary";
import { allTopics, getLesson } from "@/lib/grammar";
import { describeDays, formatTime } from "@/lib/reminders";
import { useAIStatus } from "@/store/aiStatus";
import { addDays, capitalize, cn, dayKey, parseDay, pct } from "@/lib/utils";
import { Badge, Button, Card, Dialog, Skeleton } from "@/components/ui";
import { SpeakButton } from "@/components/word/SpeakButton";
import { ReminderSettings } from "@/components/settings/ReminderSettings";

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

/** Monday-to-Sunday strip showing which days this week had learning activity. */
function WeekStrip() {
  const activity = useTotals();
  const days = activeDays(activity);
  const today = dayKey();
  const offset = (new Date().getDay() + 6) % 7; // days since Monday
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - offset));
  return (
    <div className="flex items-center gap-1.5" aria-label="This week's activity">
      {week.map((d) => {
        const active = days.has(d);
        const future = d > today;
        return (
          <div key={d} className="flex flex-col items-center gap-1">
            <span className="text-[10px] font-medium text-muted">{parseDay(d).toLocaleDateString(undefined, { weekday: "narrow" })}</span>
            <span
              title={`${parseDay(d).toLocaleDateString(undefined, { weekday: "long" })}${active ? ": studied" : ""}`}
              className={cn(
                "grid h-7 w-7 place-items-center rounded-full text-[11px]",
                active ? "bg-primary text-primary-fg" : future ? "border border-dashed border-line" : "bg-subtle",
                d === today && !active && "ring-2 ring-accent ring-offset-1 ring-offset-bg"
              )}
            >
              {active ? <Check className="h-3.5 w-3.5" /> : ""}
            </span>
          </div>
        );
      })}
    </div>
  );
}

interface Step {
  title: string;
  detail: string;
  done: boolean;
  href: string;
  action: string;
  icon: typeof BookOpen;
}

export default function Dashboard() {
  const { word, loading, error, exhausted, retry } = useTodayWord();
  const { configured } = useAIStatus();
  const activity = useTotals();
  const words = useStore((s) => s.words);
  const history = useStore((s) => s.dailyHistory);
  const revisions = useStore((s) => s.revisions);
  const grammarProgress = useStore((s) => s.grammarProgress);
  const customTopics = useStore((s) => s.customTopics);
  const savedLessons = useStore((s) => s.grammarLessons);
  const reminder = useStore((s) => s.preferences.reminder);
  const skipKnownWord = useStore((s) => s.skipKnownWord);
  const [reminderOpen, setReminderOpen] = useState(false);

  const streak = currentStreak(activity);
  const best = longestStreak(activity);
  const target = streakTarget(streak);
  const goal = goalStatus(activity, revisions);
  const all = Object.values(words);
  const learned = all.filter((w) => w.status !== "new").length;
  const mastered = all.filter((w) => w.status === "mastered").length;
  const acc = quizAccuracy(activity);
  const dayNumber = word ? [...history].sort((a, b) => a.day.localeCompare(b.day)).findIndex((h) => h.wordId === word.id) + 1 : 0;

  // Next grammar lesson: first unfinished topic that can be opened right now.
  const nextTopic = allTopics(customTopics).find((t) => !grammarProgress[t.id]?.completed && (configured || getLesson(t.id, savedLessons)));

  // The daily goal: one word, one sentence, one revision.
  const steps: Step[] = [
    { title: "Learn one word", detail: word ? `Today's word: "${word.word}"` : "Your word for today", done: goal.word, href: "/daily-word", action: word?.learnedAt ? "Review" : "Start", icon: BookOpen },
    { title: "Write one sentence", detail: word ? `Use "${word.word}" in a sentence of your own` : "Write a sentence of your own", done: goal.sentence, href: "/daily-word?section=practice", action: "Write", icon: PenLine },
    {
      title: "Do one revision",
      detail: goal.revisionsDue ? `${goal.revisionsDue} ${goal.revisionsDue === 1 ? "word is" : "words are"} ${goal.revisedToday ? "still " : ""}waiting` : goal.revisedToday ? "Done for today" : "Nothing is due today",
      done: goal.revision,
      href: "/revision",
      action: "Revise",
      icon: RotateCcw,
    },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  const complete = doneCount === steps.length;
  const nextStep = steps.find((s) => !s.done);

  // One small celebration per day when the session is finished.
  useEffect(() => {
    const key = `ww-celebrated-${dayKey()}`;
    if (complete && word && !localStorage.getItem(key)) {
      localStorage.setItem(key, "1");
      toast.success("Daily goal complete: one word, one sentence, one revision. Great work!");
    }
  }, [complete, word]);

  const today = new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm text-muted">{today}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">{greeting()}{complete ? ". You've met today's goal." : ". Ready for today's word?"}</h1>
        </div>
        <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
          <div className="min-w-[9.5rem] pb-0.5" title={`Days in a row with learning activity. Your longest streak is ${best} ${best === 1 ? "day" : "days"}.`}>
            <div className="flex items-center gap-1.5 text-sm">
              <Flame className={cn("h-5 w-5", streak ? "text-warn" : "text-muted")} aria-hidden />
              <span><span className="font-semibold">{streak}</span> day{streak === 1 ? "" : "s"} in a row</span>
            </div>
            {/* Streak target: the next milestone to aim for */}
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-subtle" role="progressbar" aria-label={`Progress to a ${target.target}-day streak`} aria-valuemin={target.previous} aria-valuemax={target.target} aria-valuenow={streak}>
              <div className="h-full rounded-full bg-warn transition-all" style={{ width: `${Math.round(target.progress * 100)}%` }} />
            </div>
            <p className="mt-1 text-xs text-muted">Target: {target.target} days. {target.remaining} to go.</p>
          </div>
          <WeekStrip />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.5fr_1fr]">
        {/* Today's word */}
        <Card className="overflow-hidden">
          {loading && !word ? (
            <div className="space-y-3 p-6"><Skeleton className="h-4 w-32" /><Skeleton className="h-14 w-56" /><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-2/3" /></div>
          ) : word ? (
            <div className="flex h-full flex-col p-6 sm:p-7">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-sm font-medium text-muted">Word {dayNumber > 0 ? dayNumber : ""}</span>
                <Badge tone="accent">{capitalize(word.partOfSpeech)}</Badge>
                <Badge>{capitalize(word.difficulty)}</Badge>
                <Badge>{word.category}</Badge>
              </div>
              <div className="mt-3 flex items-center gap-4">
                <h2 className="break-words text-5xl font-bold tracking-tight text-primary dark:text-ink sm:text-6xl">{word.word}</h2>
                <SpeakButton text={word.word} />
              </div>
              <p className="mt-1 text-sm text-muted">{word.pronunciation}</p>
              <p className="mt-4 text-lg leading-snug">{word.meaning}</p>
              {word.examples[0] && <p className="mt-4 border-l-2 border-accent pl-3 text-[15px] italic text-ink/90">“{word.examples[0]}”</p>}
              <div className="mt-auto pt-6">
                <div className="flex flex-wrap items-center gap-2">
                  <Link href="/daily-word" className="inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-fg hover:opacity-90">
                    <BookOpen className="h-4 w-4" /> {word.learnedAt ? "Review this word" : "Start learning"}
                  </Link>
                  {!word.learnedAt && !word.sentenceAttempts.length && !word.quizAttempts.length && (
                    <Button
                      variant="secondary"
                      className="h-11"
                      onClick={() => {
                        skipKnownWord(word.id);
                        toast.success(`"${word.word}" marked as known. Here is another word.`);
                      }}
                    >
                      <Check className="h-4 w-4" /> I know this word
                    </Button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="p-6">
              <p className="font-medium">{error ? "Today's word couldn't be loaded" : exhausted ? "You've finished the whole library!" : "No word yet"}</p>
              <p className="mt-1 text-sm text-muted">{error ?? (exhausted ? "Amazing work. Connect Groq in Settings to keep getting new AI-chosen words." : "")}</p>
              <div className="mt-4 flex gap-2">
                <Button onClick={retry} loading={loading}>Try again</Button>
                {exhausted && <Link href="/settings" className="inline-flex h-10 items-center rounded-lg border border-line px-4 text-sm font-medium hover:bg-subtle">Settings</Link>}
              </div>
            </div>
          )}
        </Card>

        {/* Today's session */}
        <Card className="flex flex-col p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-semibold">Today's goal</h2>
              <p className="text-xs text-muted">One word, one sentence, one revision</p>
            </div>
            <span className="text-sm text-muted">{doneCount} of {steps.length} done</span>
          </div>
          <div className="mt-3 flex gap-1.5" aria-hidden>
            {steps.map((s, i) => <span key={i} className={cn("h-1.5 flex-1 rounded-full", s.done ? "bg-success" : "bg-subtle")} />)}
          </div>
          {complete ? (
            <div className="mt-5 flex flex-1 flex-col items-center justify-center rounded-lg bg-success/10 p-5 text-center">
              <span className="grid h-10 w-10 place-items-center rounded-full bg-success text-white"><Check className="h-5 w-5" /></span>
              <p className="mt-3 font-semibold">Goal complete</p>
              <p className="mt-1 text-sm text-muted">Come back tomorrow for a new word{reminder.enabled ? ` at ${formatTime(reminder.time)}` : ""}.</p>
            </div>
          ) : (
            <ol className="mt-4 space-y-2">
              {steps.map((s, i) => (
                <li key={s.title}>
                  <Link href={s.href} className={cn("flex items-center gap-3 rounded-lg border p-3 transition-colors", s === nextStep ? "border-accent bg-accent-soft/40" : "border-line hover:bg-subtle")}>
                    <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-semibold", s.done ? "bg-success text-white" : s === nextStep ? "bg-primary text-primary-fg" : "bg-subtle text-muted")}>
                      {s.done ? <Check className="h-4 w-4" /> : i + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={cn("block text-sm font-medium", s.done && "text-muted line-through")}>{s.title}</span>
                      <span className="block truncate text-xs text-muted">{s.detail}</span>
                    </span>
                    {!s.done && <span className="flex items-center gap-1 text-sm font-medium text-primary dark:text-accent">{s.action} <ArrowRight className="h-3.5 w-3.5" /></span>}
                  </Link>
                </li>
              ))}
            </ol>
          )}
          {nextTopic && (
            <Link href={`/grammar/${nextTopic.id}`} className="mt-3 flex items-center gap-2 rounded-lg px-1 py-1 text-sm text-muted hover:text-ink">
              <GraduationCap className="h-4 w-4 shrink-0" />
              <span className="min-w-0 truncate">Extra: grammar lesson, <span className="font-medium text-ink">{nextTopic.title}</span></span>
            </Link>
          )}
          {/* Reminder */}
          <button onClick={() => setReminderOpen(true)} className="mt-4 flex items-center gap-2 rounded-lg px-1 py-1 text-left text-sm text-muted hover:text-ink">
            <Bell className="h-4 w-4 shrink-0" />
            {reminder.enabled ? <span>Reminder at {formatTime(reminder.time)}, {describeDays(reminder.days)}. <span className="text-accent">Change</span></span> : <span><span className="font-medium text-ink">Set a daily reminder</span> to build the habit</span>}
          </button>
        </Card>
      </div>

      <WeekGlance />

      {/* Progress */}
      <section aria-label="Your progress" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { label: "Words learned", value: learned, icon: BookOpen },
          { label: "Mastered", value: mastered, icon: Trophy },
          { label: "Grammar lessons", value: Object.values(grammarProgress).filter((g) => g.completed).length, icon: GraduationCap },
          { label: "Quiz accuracy", value: acc.total ? `${pct(acc.correct, acc.total)}%` : "—", icon: Brain },
        ].map(({ label, value, icon: Icon }) => (
          <Link key={label} href="/progress" className="rounded-xl border border-line bg-surface p-4 shadow-card hover:border-accent/50">
            <div className="flex items-center justify-between text-muted"><span className="text-sm">{label}</span><Icon className="h-4 w-4" /></div>
            <div className="mt-2 text-2xl font-semibold tracking-tight">{value}</div>
          </Link>
        ))}
      </section>

      {/* More to explore */}
      <section>
        <h2 className="mb-3 text-sm font-medium text-muted">Keep going</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            { href: "/phrases", label: "Workplace phrases", sub: "Formal, neutral and casual", icon: MessagesSquare },
            { href: "/improve", label: "Improve my English", sub: "Fix any sentence", icon: PenLine },
            { href: "/tutor", label: "Ask the tutor", sub: "Any English question", icon: MessageCircle },
            { href: "/interview", label: "Interview practice", sub: "Real workplace scenarios", icon: GraduationCap },
          ].map(({ href, label, sub, icon: Icon }) => (
            <Link key={href} href={href} className="flex items-start gap-3 rounded-xl border border-line bg-surface p-4 shadow-card hover:border-accent/50">
              <Icon className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden />
              <span><span className="block text-sm font-medium">{label}</span><span className="block text-xs text-muted">{sub}</span></span>
            </Link>
          ))}
        </div>
      </section>

      <Dialog open={reminderOpen} onClose={() => setReminderOpen(false)} title="Daily reminder">
        <ReminderSettings />
      </Dialog>
      <WeeklyRecapDialog />
    </div>
  );
}
