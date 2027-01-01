import { useEffect, useState } from "react";
import { ArrowDown, ArrowRight, ArrowUp, CalendarCheck, Target } from "lucide-react";
import Link from "@/lib/router/Link";
import { useTotals } from "@/lib/learning/useTotals";
import { recapHeadline, weeklyRecap, type WeekSummary } from "@/lib/learning/weekly";
import { getNamespace } from "@/lib/namespace";
import { useDayKey } from "@/lib/useDayKey";
import { cn, formatDay, pct } from "@/lib/utils";
import { Button, Card, CardHeader, Dialog } from "@/components/ui";

const range = (w: WeekSummary) => `${formatDay(w.start, { day: "numeric", month: "short" })} to ${formatDay(w.end, { day: "numeric", month: "short" })}`;
const accuracy = (w: WeekSummary) => (w.quizTotal ? pct(w.quizCorrect, w.quizTotal) : null);

function rows(week: WeekSummary, before: WeekSummary) {
  const a = accuracy(week);
  const b = accuracy(before);
  return [
    { label: "Daily goal met", now: week.goalDays, then: before.goalDays, unit: " of 7 days" },
    { label: "Days studied", now: week.activeDays, then: before.activeDays, unit: " of 7" },
    { label: "Words learned", now: week.words, then: before.words, unit: "" },
    { label: "Revisions done", now: week.revisions, then: before.revisions, unit: "" },
    { label: "Sentences written", now: week.sentences, then: before.sentences, unit: "" },
    { label: "Quiz accuracy", now: a, then: b, unit: "%" },
  ];
}

function Trend({ now, then }: { now: number | null; then: number | null }) {
  if (now === null || then === null || now === then) return <span className="w-4" aria-hidden />;
  const up = now > then;
  const Icon = up ? ArrowUp : ArrowDown;
  return <Icon className={cn("h-4 w-4", up ? "text-success" : "text-muted")} aria-label={up ? "Up on the week before" : "Down on the week before"} />;
}

function Comparison({ week, before, nowLabel, thenLabel }: { week: WeekSummary; before: WeekSummary; nowLabel: string; thenLabel: string }) {
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b border-line text-left text-xs text-muted">
          <th className="py-2 pr-3 font-medium"><span className="sr-only">Measure</span></th>
          <th className="py-2 pr-3 text-right font-medium">{nowLabel}</th>
          <th className="w-6" />
          <th className="py-2 text-right font-medium">{thenLabel}</th>
        </tr>
      </thead>
      <tbody>
        {rows(week, before).map((r) => (
          <tr key={r.label} className="border-b border-line last:border-0">
            <td className="py-2.5 pr-3 text-muted">{r.label}</td>
            <td className="py-2.5 pr-3 text-right font-semibold tabular-nums">{r.now === null ? "—" : `${r.now}${r.unit}`}</td>
            <td className="py-2.5"><Trend now={r.now} then={r.then} /></td>
            <td className="py-2.5 text-right tabular-nums text-muted">{r.then === null ? "—" : `${r.then}${r.unit === " of 7 days" ? " of 7" : r.unit}`}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Progress page: this week so far next to last week. */
export function WeeklySummaryCard() {
  const totals = useTotals();
  const today = useDayKey();
  const { thisWeek, lastWeek } = weeklyRecap(totals, today);
  return (
    <Card className="pb-4">
      <CardHeader title="Weekly summary" description={`This week (${range(thisWeek)}) compared with last week`} icon={<CalendarCheck className="h-5 w-5" />} />
      <div className="px-5 pt-2"><Comparison week={thisWeek} before={lastWeek} nowLabel="This week" thenLabel="Last week" /></div>
    </Card>
  );
}

/** Dashboard: the week at a glance, with a link to the full summary. */
export function WeekGlance() {
  const totals = useTotals();
  const today = useDayKey();
  const { thisWeek, lastWeek } = weeklyRecap(totals, today);
  const items = [
    { label: "Goal met", value: `${thisWeek.goalDays} of 7 days` },
    { label: "Words", value: thisWeek.words },
    { label: "Revisions", value: thisWeek.revisions },
    { label: "Sentences", value: thisWeek.sentences },
  ];
  return (
    <Link href="/progress" className="block rounded-xl border border-line bg-surface p-4 shadow-card hover:border-accent/50">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold"><Target className="h-4 w-4 text-accent" aria-hidden /> This week</h2>
        <span className="flex items-center gap-1 text-xs text-muted">
          {lastWeek.activities > 0 ? `Last week: goal met on ${lastWeek.goalDays} ${lastWeek.goalDays === 1 ? "day" : "days"}` : "Weekly summary"} <ArrowRight className="h-3.5 w-3.5" />
        </span>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {items.map((i) => (
          <div key={i.label}>
            <dt className="text-xs text-muted">{i.label}</dt>
            <dd className="text-lg font-semibold tracking-tight">{i.value}</dd>
          </div>
        ))}
      </dl>
    </Link>
  );
}

/** Shown once at the start of a new week: how last week went. */
export function WeeklyRecapDialog() {
  const totals = useTotals();
  const today = useDayKey();
  const { thisWeek, lastWeek } = weeklyRecap(totals, today);
  const before = weeklyRecap(totals, lastWeek.start).lastWeek;
  const prefix = `ww-recap-${getNamespace()}-`;
  const flag = prefix + thisWeek.start;
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      if (lastWeek.activities > 0 && !localStorage.getItem(flag)) setOpen(true);
    } catch {}
  }, [flag, lastWeek.activities]);

  const close = () => {
    setOpen(false);
    try {
      Object.keys(localStorage).filter((k) => k.startsWith(prefix) && k !== flag).forEach((k) => localStorage.removeItem(k));
      localStorage.setItem(flag, "1");
    } catch {}
  };

  return (
    <Dialog open={open} onClose={close} title="Your week in review">
      <p className="text-xs text-muted">{range(lastWeek)}</p>
      <p className="mt-1 text-[15px] font-medium">{recapHeadline(lastWeek, before)}</p>
      <div className="mt-3"><Comparison week={lastWeek} before={before} nowLabel="Last week" thenLabel="Week before" /></div>
      <Button className="mt-5 w-full" onClick={close}>Start this week</Button>
    </Dialog>
  );
}
