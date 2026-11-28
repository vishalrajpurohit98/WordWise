"use client";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "@/lib/router";
import Link from "@/lib/router/Link";
import { ArrowLeft, MessageCircle, X } from "lucide-react";
import { useStore } from "@/store/useStore";
import { useTodayWord } from "@/lib/useTodayWord";
import { openWordTutor } from "@/lib/tutor";
import { Button, Card, EmptyState, Skeleton } from "@/components/ui";
import { WordDetail } from "@/components/word/WordDetail";
import { ChatPanel } from "@/components/chat/ChatPanel";
import type { WordEntry } from "@/lib/types";

function WordWithTutor({ w, backLink }: { w: WordEntry; backLink?: boolean }) {
  const router = useRouter();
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
            <ArrowLeft className="h-4 w-4" /> Vocabulary Library
          </Link>
        )}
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

function TodayWord() {
  const { word, loading, error, exhausted, retry, configured } = useTodayWord();
  if (word) return <WordWithTutor w={word} />;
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
        title={error ? "Today's word couldn't be created" : exhausted ? "All built-in words are used" : "No word yet"}
        description={error ?? "Connect Groq in AI Settings to get a fresh, practical word every day."}
        action={
          <div className="flex gap-2">
            <Button onClick={retry}>Try again</Button>
            {!configured && <Link href="/settings" className="inline-flex h-10 items-center rounded-lg border border-line px-4 text-sm font-medium hover:bg-subtle">AI Settings</Link>}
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
    return w ? <WordWithTutor w={w} backLink /> : <Card><EmptyState title="Word not found" description="It may have been removed by a data import." action={<Link href="/vocabulary" className="text-accent hover:underline">Back to Vocabulary Library</Link>} /></Card>;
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
