import { useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BookOpen, Brain, Briefcase, ChevronLeft, ChevronRight, Flame, GraduationCap, MessagesSquare, PenLine, Target, Trophy } from "lucide-react";
import { useStore } from "@/store/useStore";
import { activeDays, countOf, currentStreak, dailySeries, longestStreak, quizAccuracy } from "@/lib/learning/stats";
import { cn, dayKey, parseDay, pct } from "@/lib/utils";
import { useTotals } from "@/lib/learning/useTotals";
import { goalDays, goalStreak, streakTarget } from "@/lib/learning/goals";
import { WeeklySummaryCard } from "@/components/progress/WeeklySummary";
import { Card, CardHeader, EmptyState, PageHeader, Stat } from "@/components/ui";

const axis = { fontSize: 12, fill: "rgb(var(--muted))" };

function Calendar() {
  const activity = useTotals();
  const [cursor, setCursor] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const counts = Object.fromEntries(Object.entries(activity).map(([day, d]) => [day, d.n]));
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const first = (new Date(year, month, 1).getDay() + 6) % 7; // Monday first
  const days = new Date(year, month + 1, 0).getDate();
  const today = dayKey();
  const cells = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => dayKey(new Date(year, month, i + 1)))];
  const activeInMonth = cells.filter((d) => d && counts[d]).length;

  return (
    <Card className="pb-5">
      <CardHeader
        title="Learning calendar"
        description={`${activeInMonth} active ${activeInMonth === 1 ? "day" : "days"} this month`}
        action={
          <div className="flex items-center gap-1">
            <button onClick={() => setCursor(new Date(year, month - 1, 1))} className="rounded-md p-1.5 hover:bg-subtle" aria-label="Previous month"><ChevronLeft className="h-4 w-4" /></button>
            <span className="w-32 text-center text-sm font-medium">{cursor.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</span>
            <button onClick={() => setCursor(new Date(year, month + 1, 1))} className="rounded-md p-1.5 hover:bg-subtle" aria-label="Next month"><ChevronRight className="h-4 w-4" /></button>
          </div>
        }
      />
      <div className="mt-4 grid grid-cols-7 gap-1.5 px-5 text-center">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="pb-1 text-xs text-muted">{d}</div>)}
        {cells.map((d, i) => {
          if (!d) return <div key={`e${i}`} />;
          const n = counts[d] ?? 0;
          const level = n === 0 ? 0 : n < 3 ? 1 : n < 7 ? 2 : 3;
          return (
            <div
              key={d}
              title={`${parseDay(d).toLocaleDateString()}: ${n} ${n === 1 ? "activity" : "activities"}`}
              className={cn(
                "grid aspect-square place-items-center rounded-md text-xs",
                level === 0 && "bg-subtle text-muted",
                level === 1 && "bg-accent/25",
                level === 2 && "bg-accent/55 text-white",
                level === 3 && "bg-accent text-white",
                d === today && "ring-2 ring-primary"
              )}
            >
              {parseDay(d).getDate()}
            </div>
          );
        })}
      </div>
    </Card>
  );
}

export default function ProgressPage() {
  const activity = useTotals();
  const streak = currentStreak(activity);
  const target = streakTarget(streak);
  const words = useStore((s) => s.words);
  const grammar = useStore((s) => s.grammarProgress);
  const phrasesLearned = useStore((s) => s.phrasesLearned);
  const all = Object.values(words);
  const acc = quizAccuracy(activity);
  const week = dailySeries(activity, 7).map((d) => ({ ...d, label: parseDay(d.day).toLocaleDateString(undefined, { weekday: "short" }) }));
  const month = dailySeries(activity, 30).map((d) => ({ ...d, label: parseDay(d.day).toLocaleDateString(undefined, { day: "numeric", month: "short" }) }));

  return (
    <div className="space-y-6">
      <PageHeader title="Progress" description="Everything here is calculated from what you've actually done in WordWise." />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Words learned" value={all.filter((w) => w.status !== "new").length} hint={`${all.length} words seen`} icon={<BookOpen className="h-4 w-4" />} />
        <Stat label="Words mastered" value={all.filter((w) => w.status === "mastered").length} icon={<Trophy className="h-4 w-4" />} />
        <Stat label="Grammar completed" value={Object.values(grammar).filter((g) => g.completed).length} icon={<GraduationCap className="h-4 w-4" />} />
        <Stat label="Phrases learned" value={phrasesLearned.length} icon={<MessagesSquare className="h-4 w-4" />} />
        <Stat label="Interview answers" value={countOf(activity, "interview_answer")} icon={<Briefcase className="h-4 w-4" />} />
        <Stat label="Sentence corrections" value={countOf(activity, "sentence_check") + countOf(activity, "word_practice")} icon={<PenLine className="h-4 w-4" />} />
        <Stat label="Quiz accuracy" value={acc.total ? `${pct(acc.correct, acc.total)}%` : "—"} hint={acc.total ? `${acc.correct} of ${acc.total} answers correct` : "No quizzes yet"} icon={<Brain className="h-4 w-4" />} />
        <Stat label="Current streak" value={`${streak} ${streak === 1 ? "day" : "days"}`} hint={`Target: ${target.target} days (${target.remaining} to go). Longest: ${longestStreak(activity)} days, ${activeDays(activity).size} active days in total`} icon={<Flame className="h-4 w-4" />} />
        <Stat label="Daily goal met" value={`${goalDays(activity).size} ${goalDays(activity).size === 1 ? "day" : "days"}`} hint={`${goalStreak(activity)} in a row. The goal is one word, one sentence and one revision a day.`} icon={<Target className="h-4 w-4" />} />
      </div>

      <WeeklySummaryCard />

      {Object.keys(activity).length === 0 ? (
        <Card><EmptyState title="No activity yet" description="Learn today's word, take a quiz or open a grammar lesson. Your charts will appear here." /></Card>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card className="pb-4">
            <CardHeader title="This week" description="What you did each day" />
            <div className="mt-4 h-64 px-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={week}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--line))" vertical={false} />
                  <XAxis dataKey="label" tick={axis} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={axis} axisLine={false} tickLine={false} width={28} />
                  <Tooltip contentStyle={{ background: "rgb(var(--surface))", border: "1px solid rgb(var(--line))", borderRadius: 8, fontSize: 13 }} cursor={{ fill: "rgb(var(--subtle))" }} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="words" name="Words" stackId="a" fill="rgb(var(--primary))" />
                  <Bar dataKey="grammar" name="Grammar" stackId="a" fill="rgb(var(--accent))" />
                  <Bar dataKey="practice" name="Practice" stackId="a" fill="rgb(var(--success))" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
          <Card className="pb-4">
            <CardHeader title="Last 30 days" description="Total learning activities per day" />
            <div className="mt-4 h-64 px-2">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={month}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--line))" vertical={false} />
                  <XAxis dataKey="label" tick={axis} axisLine={false} tickLine={false} interval={6} />
                  <YAxis allowDecimals={false} tick={axis} axisLine={false} tickLine={false} width={28} />
                  <Tooltip contentStyle={{ background: "rgb(var(--surface))", border: "1px solid rgb(var(--line))", borderRadius: 8, fontSize: 13 }} />
                  <Area type="monotone" dataKey="count" name="Activities" stroke="rgb(var(--accent))" fill="rgb(var(--accent) / 0.2)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>
      )}

      <Calendar />
    </div>
  );
}
