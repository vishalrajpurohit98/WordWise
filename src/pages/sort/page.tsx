"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "@/lib/router/Link";
import { Check, GraduationCap, RotateCcw, Undo2 } from "lucide-react";
import { useStore } from "@/store/useStore";
import { WORD_LIBRARY, unsortedLibraryWords } from "@/data/library";
import { capitalize } from "@/lib/utils";
import { Badge, Button, Card, PageHeader, Progress } from "@/components/ui";
import { SpeakButton } from "@/components/word/SpeakButton";

type Choice = { word: string; as: "known" | "learn" };

/**
 * Sort new words: go through the library quickly and say, for each word, "I know it" or
 * "Teach me". Known words are never shown as a daily word. Words to learn are taught first.
 */
export default function SortPage() {
  const words = useStore((s) => s.words);
  const knownWords = useStore((s) => s.knownWords);
  const queuedWords = useStore((s) => s.queuedWords);
  const markKnown = useStore((s) => s.markKnown);
  const unmarkKnown = useStore((s) => s.unmarkKnown);
  const queueWord = useStore((s) => s.queueWord);
  const unqueueWord = useStore((s) => s.unqueueWord);
  const [history, setHistory] = useState<Choice[]>([]);
  const [showKnown, setShowKnown] = useState(false);

  const studied = useMemo(() => new Set(Object.values(words).map((w) => w.word.toLowerCase())), [words]);
  const left = useMemo(() => unsortedLibraryWords(new Set([...studied, ...knownWords, ...queuedWords])), [studied, knownWords, queuedWords]);
  const current = left[0];
  const total = WORD_LIBRARY.length;
  const done = total - left.length;

  const choose = useCallback(
    (as: Choice["as"]) => {
      if (!current) return;
      if (as === "known") markKnown(current.word);
      else queueWord(current.word);
      setHistory((h) => [...h.slice(-49), { word: current.word, as }]);
    },
    [current, markKnown, queueWord]
  );
  const undo = useCallback(() => {
    setHistory((h) => {
      const last = h[h.length - 1];
      if (!last) return h;
      if (last.as === "known") unmarkKnown(last.word);
      else unqueueWord(last.word);
      return h.slice(0, -1);
    });
  }, [unmarkKnown, unqueueWord]);

  // Keyboard: K or right arrow = I know it, L or left arrow = teach me, Z or Backspace = undo.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && /INPUT|TEXTAREA|SELECT/.test(t.tagName)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === "k" || k === "arrowright") choose("known");
      else if (k === "l" || k === "arrowleft") choose("learn");
      else if (k === "z" || k === "backspace") undo();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [choose, undo]);

  const knownInLibrary = WORD_LIBRARY.filter((w) => knownWords.includes(w.word.toLowerCase()));
  const otherKnown = knownWords.filter((k) => !knownInLibrary.some((w) => w.word.toLowerCase() === k));

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Sort new words" description="Say which words you already know. Those are never given to you as a daily word. The rest are taught first." />

      <div className="mb-4">
        <div className="mb-1 flex justify-between text-xs text-muted">
          <span>{done} of {total} sorted</span>
          <span>{knownWords.length} known · {queuedWords.length} to learn</span>
        </div>
        <Progress value={(done / total) * 100} />
      </div>

      {current ? (
        <Card className="p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Badge tone="accent">{capitalize(current.partOfSpeech)}</Badge>
            <Badge>{current.category}</Badge>
          </div>
          <div className="mt-4 flex items-center gap-3">
            <h2 className="break-words text-4xl font-bold tracking-tight text-primary dark:text-ink sm:text-5xl">{current.word}</h2>
            <SpeakButton text={current.word} />
          </div>
          <p className="mt-1 text-sm text-muted">{current.pronunciation}</p>
          <p className="mt-4 text-lg leading-snug">{current.meaning}</p>
          {current.examples[0] && <p className="mt-3 border-l-2 border-accent pl-3 text-[15px] italic text-ink/90">“{current.examples[0]}”</p>}

          <div className="mt-7 grid grid-cols-2 gap-3">
            <Button variant="secondary" className="h-12" onClick={() => choose("learn")}><GraduationCap className="h-4 w-4" /> Teach me</Button>
            <Button className="h-12" onClick={() => choose("known")}><Check className="h-4 w-4" /> I know it</Button>
          </div>
          <div className="mt-3 flex items-center justify-between text-xs text-muted">
            <button onClick={undo} disabled={!history.length} className="inline-flex items-center gap-1 rounded px-1 py-1 hover:text-ink disabled:opacity-40"><Undo2 className="h-3.5 w-3.5" /> Undo</button>
            <span className="hidden sm:inline">Keys: K = I know it · L = teach me · Z = undo</span>
          </div>
        </Card>
      ) : (
        <Card className="p-8 text-center">
          <span className="mx-auto grid h-10 w-10 place-items-center rounded-full bg-success text-white"><Check className="h-5 w-5" /></span>
          <p className="mt-3 font-semibold">Every library word is sorted</p>
          <p className="mt-1 text-sm text-muted">{queuedWords.length} to learn, {knownWords.length} you already know.</p>
          <div className="mt-5 flex justify-center gap-2">
            {history.length > 0 && <Button variant="secondary" onClick={undo}><Undo2 className="h-4 w-4" /> Undo last</Button>}
            <Link href="/daily-word" className="inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-fg hover:opacity-90">Go to today's word</Link>
          </div>
        </Card>
      )}

      {knownWords.length > 0 && (
        <div className="mt-6">
          <button onClick={() => setShowKnown((v) => !v)} className="text-sm font-medium text-muted hover:text-ink" aria-expanded={showKnown}>
            {showKnown ? "Hide" : "Show"} the {knownWords.length} {knownWords.length === 1 ? "word" : "words"} you know
          </button>
          {showKnown && (
            <Card className="mt-3 p-4">
              <p className="mb-3 text-xs text-muted">Marked one by mistake? Bring it back and it will be taught like any other word.</p>
              <ul className="flex flex-wrap gap-2">
                {[...knownInLibrary.map((w) => w.word), ...otherKnown].map((w) => (
                  <li key={w}>
                    <button onClick={() => unmarkKnown(w)} title={`Bring back "${w}"`} className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1 text-sm hover:bg-subtle">
                      {w} <RotateCcw className="h-3 w-3 text-muted" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
