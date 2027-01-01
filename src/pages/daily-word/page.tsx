"use client";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "@/lib/router";
import Link from "@/lib/router/Link";
import { toast } from "sonner";
import { ArrowLeft, Check, ChevronLeft, ChevronRight, MessageCircle, X } from "lucide-react";
import { useStore } from "@/store/useStore";
import { useTodayWord } from "@/lib/useTodayWord";
import { openWordTutor } from "@/lib/tutor";
import { Button, Card, EmptyState, Skeleton } from "@/components/ui";
import { WordDetail } from "@/components/word/WordDetail";
import { ChatPanel } from "@/components/chat/ChatPanel";
import type { WordEntry } from "@/lib/types";

/** Previous / next buttons through the words you've had, in date order. */
function WordPager({ w }: { w: WordEntry }) {
  const history = useStore((s) => s.dailyHistory);
  const sorted = [...history].sort((a, b) => a.day.localeCompare(b.day));
  const i = sorted.findIndex((h) => h.wordId === w.id);
  if (i < 0 || sorted.length < 2) return null;
  const prev = sorted[i - 1];
  const next = sorted[i + 1];
  const btn = "inline-flex h-9 items-center gap-1 rounded-lg border border-line px-3 text-sm font-medium hover:bg-subtle";
  return (
    <div className="mb-4 flex items-center justify-between gap-2">
      {prev ? <Link href={`/daily-word?id=${prev.wordId}`} className={btn}><ChevronLeft className="h-4 w-4" /> Previous word</Link> : <span />}
      <span className="text-sm text-muted">Word {i + 1} of {sorted.length}</span>
      {next ? <Link href={i + 1 === sorted.length - 1 ? "/daily-word" : `/daily-word?id=${next.wordId}`} className={btn}>{i + 1 === sorted.length - 1 ? "Today's word" : "Next word"} <ChevronRight className="h-4 w-4" /></Link> : <span />}
    </div>
  );
}

function WordWithTutor({ w, backLink }: { w: WordEntry; backLink?: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const section = params.get("section");
  useEffect(() => {
    if (section) setTimeout(() => document.getElementById(section)?.scrollIntoView({ behavior: "smooth", block: "start" }), 150);
  }, [section, w.id]);
  const [convId, setConvId] = useState<string | null>(null);
  const [mobileChat, setMobileChat] = useState(false);

  useEffect(() => {
    setConvId(null);
  }, [w.id]);
  const ensureConv = () => {
    const id = convId ?? openWordTutor(w);
    setConvId(id);
    return id;
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0">
        {backLink && (
          <Link href="/vocabulary" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
            <ArrowLeft className="h-4 w-4" /> My words
          </Link>
        )}
        <WordPager w={w} />
        <WordDetail
          w={w}
          onAskTutor={() => {
            const id = ensureConv();
            if (window.matchMedia("(min-width: 1280px)").matches) return;
            if (window.matchMedia("(min-width: 768px)").matches) router.push(`/tutor?c=${id}`);
            else setMobileChat(true);
          }}
        />
      </div>

      {/* Contextual tutor panel (desktop) */}
      <aside className="hidden xl:block">
        <Card className="sticky top-20 flex h-[calc(100vh-7rem)] flex-col overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <div>
              <div className="text-sm font-semibold">Tutor: {w.word}</div>
              <div className="text-xs text-muted">Already knows this word's details</div>
            </div>
            {convId && <Link href={`/tutor?c=${convId}`} className="text-xs text-accent hover:underline">Full screen</Link>}
          </div>
          {convId ? (
            <ChatPanel conversationId={convId} compact className="flex-1" />
          ) : (
            <EmptyState
              icon={<MessageCircle className="h-5 w-5" />}
              title={`Questions about "${w.word}"?`}
              description="Ask for more examples, simpler explanations or a practice conversation."
              action={<Button onClick={ensureConv}>Open tutor</Button>}
            />
          )}
        </Card>
      </aside>

      {/* Mobile chat sheet */}
      {mobileChat && convId && (
        <div className="fixed inset-0 z-50 flex flex-col bg-surface xl:hidden">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <span className="font-semibold">Tutor: {w.word}</span>
            <button onClick={() => setMobileChat(false)} className="rounded-md p-1.5 hover:bg-subtle" aria-label="Close tutor"><X className="h-5 w-5" /></button>
          </div>
          <ChatPanel conversationId={convId} compact className="min-h-0 flex-1" />
        </div>
      )}
    </div>
  );
}

/** Shown above a word that has not been studied yet: skip it for good and get another one. */
function KnowItBar({ w }: { w: WordEntry }) {
  const skip = useStore((s) => s.skipKnownWord);
  if (w.learnedAt || w.sentenceAttempts.length || w.quizAttempts.length) return null;
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface px-4 py-3">
      <p className="text-sm text-muted">Already know <span className="font-medium text-ink">{w.word}</span>? Skip it and get a different word today.</p>
      <div className="flex items-center gap-3">
        <Link href="/sort" className="text-sm text-accent hover:underline">Sort many at once</Link>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            skip(w.id);
            toast.success(`"${w.word}" marked as known. Here is another word.`);
          }}
        >
          <Check className="h-4 w-4" /> I know this word
        </Button>
      </div>
    </div>
  );
}

function TodayWord() {
  const { word, loading, error, exhausted, retry, configured } = useTodayWord();
  if (word) return <><KnowItBar w={word} /><WordWithTutor key={word.id} w={word} /></>;
  if (loading)
    return (
      <div className="space-y-4">
        <Skeleton className="h-64 w-full" />
        <div className="grid gap-4 md:grid-cols-2"><Skeleton className="h-40" /><Skeleton className="h-40" /></div>
        <p className="text-center text-sm text-muted">Choosing a useful word for today…</p>
      </div>
    );
  return (
    <Card>
      <EmptyState
        title={error ? "Today's word couldn't be created" : exhausted ? "You've finished the whole library!" : "No word yet"}
        description={error ?? (exhausted ? "There are no library words left for you. Connect Groq in Settings to keep getting new AI-chosen words." : "")}
        action={
          <div className="flex gap-2">
            <Button onClick={retry}>Try again</Button>
            {!configured && <Link href="/settings" className="inline-flex h-10 items-center rounded-lg border border-line px-4 text-sm font-medium hover:bg-subtle">Settings</Link>}
          </div>
        }
      />
    </Card>
  );
}

function Inner() {
  const params = useSearchParams();
  const id = params.get("id");
  const w = useStore((s) => (id ? s.words[id] : undefined));
  if (id) {
    return w ? <WordWithTutor w={w} backLink /> : <Card><EmptyState title="Word not found" description="It may have been removed by a data import." action={<Link href="/vocabulary" className="text-accent hover:underline">Back to My words</Link>} /></Card>;
  }
  return <TodayWord />;
}

export default function DailyWordPage() {
  return (
    <Suspense fallback={<Skeleton className="h-64 w-full" />}>
      <Inner />
    </Suspense>
  );
}
