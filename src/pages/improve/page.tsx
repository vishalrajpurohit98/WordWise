"use client";
import { useState } from "react";
import { toast } from "sonner";
import { History, PenLine } from "lucide-react";
import { useStore } from "@/store/useStore";
import { useAIStatus } from "@/store/aiStatus";
import { checkSentence } from "@/lib/ai/services";
import { errorMessage } from "@/lib/ai/client";
import type { SentenceCheckResult } from "@/lib/types";
import { Button, Card, CardHeader, PageHeader, Textarea } from "@/components/ui";
import { SentenceResult } from "@/components/word/SentenceResult";
import { AIRequiredNotice } from "@/components/ai/AIRequired";

const EXAMPLES = ["I want to know what is the status of this task.", "Please do the needful and revert back.", "I am working here since two years.", "Can you send me the details till evening?"];

export default function ImprovePage() {
  const { configured } = useAIStatus();
  const history = useStore((s) => s.sentenceHistory);
  const addCheck = useStore((s) => s.addSentenceCheck);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<SentenceCheckResult | null>(null);

  const run = async (input = text) => {
    const s = input.trim();
    if (!s) return;
    setLoading(true);
    setResult(null);
    try {
      const r = await checkSentence(s);
      setResult(r);
      addCheck(r);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-3xl">
      <PageHeader title="Improve My English" description="Write any sentence. Get a corrected version, a more natural one, a more professional one, and a clear explanation." />
      <AIRequiredNotice feature="Improve My English" className="mb-4" />
      <Card className="p-5">
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) run(); }}
          rows={4}
          placeholder="Type or paste a sentence or short message…"
          aria-label="Sentence to improve"
          maxLength={1500}
        />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button onClick={() => run()} loading={loading} disabled={!configured || !text.trim()}><PenLine className="h-4 w-4" /> Improve sentence</Button>
          <span className="text-xs text-muted">Ctrl + Enter to submit</span>
        </div>
        {!text && (
          <div className="mt-4">
            <div className="mb-1.5 text-xs text-muted">Try an example:</div>
            <div className="flex flex-wrap gap-1.5">
              {EXAMPLES.map((e) => (
                <button key={e} onClick={() => { setText(e); if (configured) run(e); }} className="rounded-full border border-line px-3 py-1 text-xs text-muted hover:border-accent hover:text-ink">{e}</button>
              ))}
            </div>
          </div>
        )}
      </Card>

      {result && <Card className="mt-5 p-5"><SentenceResult r={result} /></Card>}

      {history.length > 0 && (
        <Card className="mt-6 pb-2">
          <CardHeader title="Recent improvements" icon={<History className="h-5 w-5" />} description={`${history.length} saved`} />
          <ul className="mt-3 divide-y divide-line">
            {history.slice(0, 15).map((h) => (
              <li key={h.id}>
                <button onClick={() => setResult(h)} className="w-full px-5 py-3 text-left hover:bg-subtle/60">
                  <p className="truncate text-sm text-muted line-through decoration-danger/40">{h.original}</p>
                  <p className="truncate text-sm font-medium">{h.professional || h.corrected}</p>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
