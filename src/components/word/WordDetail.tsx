"use client";
import Link from "@/lib/router/Link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Bookmark, BookmarkCheck, Briefcase, Check, CheckCircle2, Coffee, Mail, MessageCircle, Users, X } from "lucide-react";
import type { VocabStatus, WordEntry } from "@/lib/types";
import { useStore } from "@/store/useStore";
import { useAIStatus } from "@/store/aiStatus";
import { checkSentence } from "@/lib/ai/services";
import { errorMessage } from "@/lib/ai/client";
import { cn, capitalize, formatDay } from "@/lib/utils";
import { Badge, Button, Card, CardHeader, Select, Textarea } from "@/components/ui";
import { QuizRunner } from "./QuizRunner";
import { SentenceResult } from "./SentenceResult";
import { SpeakButton } from "./SpeakButton";
import type { SentenceCheckResult } from "@/lib/types";

export const STATUS_LABEL: Record<VocabStatus, string> = { new: "New", learning: "Learning", practising: "Practising", mastered: "Mastered" };
export const STATUS_TONE: Record<VocabStatus, "neutral" | "accent" | "warn" | "success"> = { new: "neutral", learning: "accent", practising: "warn", mastered: "success" };

const STEPS = ["Learn", "Understand", "Practise", "Apply", "Revise"];

function stepIndex(w: WordEntry, hasRevision: boolean) {
  if (w.status === "mastered") return 5;
  if (hasRevision && w.learnedAt) return w.sentenceAttempts.some((a) => a.correct) ? 4 : 3;
  if (w.quizAttempts.length || w.sentenceAttempts.length) return 2;
  return 1;
}

function List({ items, icon }: { items: string[]; icon: "yes" | "no" }) {
  return (
    <ul className="space-y-2">
      {items.map((t) => (
        <li key={t} className="flex gap-2 text-sm">
          {icon === "yes" ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" /> : <X className="mt-0.5 h-4 w-4 shrink-0 text-danger" />}
          <span>{t}</span>
        </li>
      ))}
    </ul>
  );
}

function Chips({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div>
      <div className="mb-2 text-sm font-medium text-muted">{title}</div>
      <div className="flex flex-wrap gap-1.5">
        {items.map((s) => <span key={s} className="rounded-md border border-line bg-subtle px-2.5 py-1 text-sm">{s}</span>)}
      </div>
    </div>
  );
}

function highlight(sentence: string, word: string) {
  const stem = word.slice(0, Math.max(4, word.length - 2));
  const re = new RegExp(`(\\b${stem.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[a-z]*\\b)`, "i");
  const parts = sentence.split(re);
  return parts.map((p, i) => (re.test(p) ? <strong key={i} className="font-semibold text-primary dark:text-accent">{p}</strong> : <span key={i}>{p}</span>));
}

function WordPractice({ w }: { w: WordEntry }) {
  const { configured } = useAIStatus();
  const record = useStore((s) => s.recordSentenceAttempt);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<SentenceCheckResult | null>(null);

  const check = async () => {
    setLoading(true);
    setResult(null);
    try {
      const r = await checkSentence(text.trim(), w.word);
      setResult(r);
      const ok = r.isCorrect && r.usesWordCorrectly !== false;
      record(w.id, text.trim(), ok);
      toast[ok ? "success" : "message"](ok ? "Nice sentence! Practice recorded." : "Practice recorded. Check the corrections below.");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-3">
      {!configured && (
        <p className="rounded-lg bg-subtle p-3 text-sm text-muted">
          Write your sentence, then compare it with the examples above. Add a free Groq key in Settings to get instant AI corrections.
        </p>
      )}
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={3}
        placeholder={`Write your own sentence using "${w.word}"…`}
        aria-label="Your sentence"
      />
      <div className="flex flex-wrap items-center gap-2">
        {configured ? (
          <Button onClick={check} loading={loading} disabled={text.trim().split(/\s+/).length < 3}>Check my sentence</Button>
        ) : (
          <Button
            variant="secondary"
            disabled={text.trim().split(/\s+/).length < 3 || !new RegExp(w.word.split(" ")[0].slice(0, 4), "i").test(text)}
            onClick={() => { record(w.id, text.trim(), true); setText(""); toast.success("Sentence saved to your practice"); }}
          >
            Save my sentence
          </Button>
        )}
        {!new RegExp(w.word.slice(0, 4), "i").test(text) && text.length > 10 && <span className="text-xs text-warn">Tip: include the word "{w.word}".</span>}
      </div>
      {result && <SentenceResult r={result} targetWord={w.word} />}
      {w.sentenceAttempts.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-muted">Your previous sentences ({w.sentenceAttempts.length})</summary>
          <ul className="mt-2 space-y-1">
            {[...w.sentenceAttempts].reverse().map((a) => (
              <li key={a.at} className="flex gap-2">
                {a.correct ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" /> : <X className="mt-0.5 h-4 w-4 shrink-0 text-warn" />}
                <span>{a.sentence}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

const SECTIONS = [
  { id: "meaning", label: "Meaning" },
  { id: "examples", label: "Examples" },
  { id: "situations", label: "Situations" },
  { id: "mistakes", label: "Mistakes" },
  { id: "practice", label: "Practise" },
  { id: "quiz", label: "Quiz" },
];

/** Sticky chips that jump to each part of the lesson and highlight the current one. */
function SectionNav({ hasMistakes }: { hasMistakes: boolean }) {
  const items = SECTIONS.filter((x) => x.id !== "mistakes" || hasMistakes);
  const [active, setActive] = useState("meaning");
  useEffect(() => {
    const obs = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (visible) setActive(visible.target.id);
      },
      { rootMargin: "-120px 0px -60% 0px" }
    );
    items.forEach((x) => {
      const el = document.getElementById(x.id);
      if (el) obs.observe(el);
    });
    return () => obs.disconnect();
  }, [hasMistakes]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <nav aria-label="Lesson sections" className="sticky top-14 z-20 -mx-4 border-b border-line bg-bg px-4 py-2 lg:-mx-1 lg:px-1">
      <div className="flex gap-1.5 overflow-x-auto scrollbar-thin">
        {items.map((x) => (
          <button
            key={x.id}
            onClick={() => document.getElementById(x.id)?.scrollIntoView({ behavior: "smooth", block: "start" })}
            aria-current={active === x.id ? "true" : undefined}
            className={cn("shrink-0 rounded-full px-3 py-1.5 text-sm font-medium transition-colors", active === x.id ? "bg-primary text-primary-fg" : "text-muted hover:bg-subtle hover:text-ink")}
          >
            {x.label}
          </button>
        ))}
      </div>
    </nav>
  );
}

export function WordDetail({ w, onAskTutor }: { w: WordEntry; onAskTutor?: () => void }) {
  const toggleSave = useStore((s) => s.toggleSaveWord);
  const setStatus = useStore((s) => s.setWordStatus);
  const markLearned = useStore((s) => s.markWordLearned);
  const recordQuiz = useStore((s) => s.recordWordQuiz);
  const hasRevision = useStore((s) => !!s.revisions[w.id]);
  const step = stepIndex(w, hasRevision);

  const usage = [
    { key: "professional", label: "Professional", icon: Briefcase, items: w.usage.professional },
    { key: "meeting", label: "In meetings", icon: Users, items: w.usage.meeting },
    { key: "email", label: "In emails", icon: Mail, items: w.usage.email },
    { key: "everyday", label: "Everyday conversation", icon: Coffee, items: w.usage.everyday },
  ];

  return (
    <div className="space-y-5">
      {/* Hero */}
      <Card id="meaning" className="scroll-mt-32 overflow-hidden">
        <div className="border-b border-line bg-accent-soft/40 px-5 pb-5 pt-6 sm:px-7">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Badge tone="accent">{capitalize(w.partOfSpeech)}</Badge>
            <Badge>{capitalize(w.difficulty)}</Badge>
            <Badge>{w.category}</Badge>
            <Badge tone={STATUS_TONE[w.status]}>{STATUS_LABEL[w.status]}</Badge>
            
            <span className="text-muted">Word of {formatDay(w.presentedOn)}</span>
          </div>
          <div className="mt-4 flex items-center gap-4">
            <h1 className="break-words text-5xl font-bold tracking-tight text-primary dark:text-ink sm:text-6xl">{w.word}</h1>
            <SpeakButton text={w.word} />
          </div>
          <p className="mt-1 text-sm text-muted">{w.pronunciation}</p>
          <p className="mt-4 max-w-2xl text-lg leading-snug text-ink">{w.meaning}</p>
          {w.whyUseful && <p className="mt-2 max-w-2xl text-sm text-muted">{w.whyUseful}</p>}
          <div className="mt-5 flex flex-wrap gap-2">
            <Button variant={w.saved ? "soft" : "secondary"} onClick={() => { toggleSave(w.id); toast.success(w.saved ? "Removed from saved words" : "Word saved"); }}>
              {w.saved ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
              {w.saved ? "Saved" : "Save word"}
            </Button>
            {onAskTutor && (
              <Button variant="secondary" onClick={onAskTutor}>
                <MessageCircle className="h-4 w-4" /> Ask the tutor
              </Button>
            )}
            <label className="flex items-center gap-2 text-sm text-muted">
              <span className="sr-only sm:not-sr-only">Status</span>
              <Select
                value={w.status}
                onChange={(e) => { setStatus(w.id, e.target.value as VocabStatus); toast.success(`Status changed to ${STATUS_LABEL[e.target.value as VocabStatus]}`); }}
                aria-label="Learning status"
              >
                {(Object.keys(STATUS_LABEL) as VocabStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
              </Select>
            </label>
          </div>
        </div>
        {/* Learning path — a real sequence, so it's numbered */}
        <ol className="grid grid-cols-5 text-center text-xs">
          {STEPS.map((s, i) => (
            <li key={s} className={cn("border-r border-line px-1 py-2.5 last:border-r-0", i < step ? "font-medium text-primary dark:text-accent" : "text-muted")}>
              <span className={cn("mr-1 inline-grid h-5 w-5 place-items-center rounded-full text-[11px]", i < step ? "bg-primary text-primary-fg" : "bg-subtle")}>{i < step ? "✓" : i + 1}</span>
              <span className="hidden sm:inline">{s}</span>
            </li>
          ))}
        </ol>
      </Card>

      <SectionNav hasMistakes={w.commonMistakes.length > 0} />

      {/* When to use */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="pb-5">
          <CardHeader title="When to use it" />
          <div className="px-5 pt-3"><List items={w.whenToUse} icon="yes" /></div>
        </Card>
        <Card className="pb-5">
          <CardHeader title="When not to use it" />
          <div className="px-5 pt-3"><List items={w.whenNotToUse} icon="no" /></div>
        </Card>
      </div>

      {/* Examples */}
      <section id="examples" className="scroll-mt-32">
        <h2 className="mb-3 text-lg font-semibold">Five practical examples</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {w.examples.map((ex) => (
            <div key={ex} className="flex items-start justify-between gap-2 rounded-xl border border-line bg-surface p-4 shadow-card">
              <p className="text-[15px] leading-relaxed">{highlight(ex, w.word)}</p>
              <SpeakButton text={ex} className="h-8 w-8 shrink-0 border-0" label="Listen to this sentence" />
            </div>
          ))}
        </div>
      </section>

      {/* Usage contexts */}
      <section id="situations" className="scroll-mt-32">
        <h2 className="mb-3 text-lg font-semibold">How to use it in different situations</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {usage.filter((u) => u.items.length).map(({ key, label, icon: Icon, items }) => (
            <Card key={key} className="p-4">
              <div className="mb-2 flex items-center gap-2 text-sm font-medium"><Icon className="h-4 w-4 text-accent" /> {label}</div>
              <ul className="space-y-1.5">
                {items.map((s) => <li key={s} className="text-[15px] leading-relaxed">“{highlight(s, w.word)}”</li>)}
              </ul>
            </Card>
          ))}
        </div>
      </section>

      {/* Related words */}
      <Card className="space-y-4 p-5">
        <Chips title="Synonyms" items={w.synonyms} />
        <Chips title="Other ways to say the same idea" items={w.alternatives} />
        <Chips title="Opposites" items={w.opposites} />
      </Card>

      {/* Mistakes */}
      {w.commonMistakes.length > 0 && (
        <section id="mistakes" className="scroll-mt-32">
          <h2 className="mb-3 text-lg font-semibold">Common mistakes</h2>
          <div className="space-y-2">
            {w.commonMistakes.map((m) => (
              <Card key={m.wrong} className="grid gap-2 p-4 sm:grid-cols-2">
                <p className="flex gap-2 text-sm"><X className="mt-0.5 h-4 w-4 shrink-0 text-danger" /><span className="line-through decoration-danger/40">{m.wrong}</span></p>
                <p className="flex gap-2 text-sm"><Check className="mt-0.5 h-4 w-4 shrink-0 text-success" /><span className="font-medium">{m.right}</span></p>
                <p className="text-sm text-muted sm:col-span-2">{m.why}</p>
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* Practice */}
      <Card id="practice" className="scroll-mt-32 pb-5">
        <CardHeader title="Practise: write your own sentence" description="The AI checks grammar, explains mistakes and suggests a more natural version." />
        <div className="px-5 pt-4"><WordPractice w={w} /></div>
      </Card>

      <Card id="quiz" className="scroll-mt-32 pb-5">
        <CardHeader title="Quick quiz" description={w.quizAttempts.length ? `Best score: ${Math.max(...w.quizAttempts.map((a) => a.score))}/${w.quizAttempts[0].total}` : "Check your understanding."} />
        <div className="px-5 pt-4">
          <QuizRunner
            key={w.id}
            questions={w.quiz}
            onComplete={(score, total) => {
              recordQuiz(w.id, score, total);
              toast.success(`Quiz saved: ${score}/${total}`);
            }}
          />
        </div>
      </Card>

      {/* Finish */}
      <Card className="flex flex-col items-start gap-3 p-5 sm:flex-row sm:items-center">
        <div className="flex-1">
          <div className="font-semibold">{w.learnedAt ? "You've learned this word" : "Finished studying?"}</div>
          <p className="text-sm text-muted">
            {w.learnedAt
              ? "It's in your revision plan. Revise it on day 2, 4, 7, 14 and 30 to master it."
              : "Mark it as learned to add it to your spaced revision plan. It becomes Mastered only after you pass the revisions."}
          </p>
        </div>
        {w.learnedAt ? (
          <Link href="/revision" className="inline-flex h-10 items-center rounded-lg border border-line px-4 text-sm font-medium hover:bg-subtle">Open Revision Centre</Link>
        ) : (
          <Button onClick={() => { markLearned(w.id); toast.success(`"${w.word}" added to your revision plan`); }}>
            <CheckCircle2 className="h-4 w-4" /> Mark as learned
          </Button>
        )}
      </Card>
    </div>
  );
}
