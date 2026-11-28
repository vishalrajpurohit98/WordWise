"use client";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Bookmark, BookmarkCheck, CheckCircle2, ChevronDown, Circle, Search, Wand2 } from "lucide-react";
import { useStore } from "@/store/useStore";
import { useAIStatus } from "@/store/aiStatus";
import { BUILTIN_PHRASES, PHRASE_CATEGORIES } from "@/data/phrases";
import { generatePhrases } from "@/lib/ai/services";
import { errorMessage } from "@/lib/ai/client";
import type { Phrase } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Badge, Button, Card, EmptyState, Input, PageHeader, Select, Tabs } from "@/components/ui";
import { SpeakButton } from "@/components/word/SpeakButton";

function PhraseCard({ p }: { p: Phrase }) {
  const [open, setOpen] = useState(false);
  const bookmarked = useStore((s) => s.phraseBookmarks.includes(p.id));
  const learned = useStore((s) => s.phrasesLearned.includes(p.id));
  const { toggleBookmark, togglePhraseLearned } = useStore.getState();

  return (
    <Card className="overflow-hidden">
      <div className="flex items-start gap-3 p-4">
        <button onClick={() => setOpen((o) => !o)} className="min-w-0 flex-1 text-left" aria-expanded={open}>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[16px] font-semibold">{p.phrase}</span>
            {p.source === "ai" && <Badge tone="accent">AI</Badge>}
          </div>
          <p className="mt-0.5 text-sm text-muted">{p.meaning}</p>
          <p className="mt-1 text-xs text-muted">{p.category}</p>
        </button>
        <div className="flex shrink-0 items-center gap-1">
          <Button variant="ghost" size="icon" onClick={() => { togglePhraseLearned(p.id); toast.success(learned ? "Marked as not learned" : "Phrase marked as learned"); }} aria-label={learned ? "Mark as not learned" : "Mark as learned"} title={learned ? "Learned" : "Mark as learned"}>
            {learned ? <CheckCircle2 className="h-[18px] w-[18px] text-success" /> : <Circle className="h-[18px] w-[18px]" />}
          </Button>
          <Button variant="ghost" size="icon" onClick={() => { toggleBookmark(p.id); toast.success(bookmarked ? "Bookmark removed" : "Phrase bookmarked"); }} aria-label={bookmarked ? "Remove bookmark" : "Bookmark phrase"}>
            {bookmarked ? <BookmarkCheck className="h-[18px] w-[18px] text-accent" /> : <Bookmark className="h-[18px] w-[18px]" />}
          </Button>
          <Button variant="ghost" size="icon" onClick={() => setOpen((o) => !o)} aria-label={open ? "Hide details" : "Show details"}>
            <ChevronDown className={cn("h-[18px] w-[18px] transition-transform", open && "rotate-180")} />
          </Button>
        </div>
      </div>
      {open && (
        <div className="space-y-4 border-t border-line bg-subtle/40 p-4">
          <p className="text-sm"><span className="font-medium">When to use it: </span><span className="text-muted">{p.situation}</span></p>
          <div className="grid gap-2 md:grid-cols-3">
            {([["Formal", p.formal], ["Neutral", p.neutral], ["Casual", p.casual]] as const).map(([label, text]) => (
              <div key={label} className="rounded-lg border border-line bg-surface p-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-muted">{label}</span>
                  <SpeakButton text={text} className="h-7 w-7 border-0" label={`Listen to the ${label.toLowerCase()} version`} />
                </div>
                <p className="mt-1 text-sm">{text}</p>
              </div>
            ))}
          </div>
          {p.conversation.length > 0 && (
            <div>
              <div className="mb-2 text-sm font-medium">Example conversation</div>
              <div className="space-y-1.5">
                {p.conversation.map((c, i) => (
                  <div key={i} className={cn("flex", c.speaker === "B" && "justify-end")}>
                    <p className={cn("max-w-[85%] rounded-2xl px-3 py-1.5 text-sm", c.speaker === "B" ? "bg-primary text-primary-fg" : "border border-line bg-surface")}>{c.line}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
          {p.alternatives.length > 0 && (
            <div>
              <div className="mb-1.5 text-sm font-medium">Alternative expressions</div>
              <div className="flex flex-wrap gap-1.5">{p.alternatives.map((a) => <span key={a} className="rounded-md border border-line bg-surface px-2.5 py-1 text-sm">{a}</span>)}</div>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

export default function PhrasesPage() {
  const custom = useStore((s) => s.customPhrases);
  const bookmarks = useStore((s) => s.phraseBookmarks);
  const learned = useStore((s) => s.phrasesLearned);
  const addCustom = useStore((s) => s.addCustomPhrases);
  const { configured } = useAIStatus();
  const [view, setView] = useState<"all" | "bookmarks" | "learned">("all");
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const [loading, setLoading] = useState(false);

  const all = useMemo(() => [...BUILTIN_PHRASES, ...custom], [custom]);
  const list = all.filter((p) => {
    if (view === "bookmarks" && !bookmarks.includes(p.id)) return false;
    if (view === "learned" && !learned.includes(p.id)) return false;
    if (cat !== "all" && p.category !== cat) return false;
    const t = q.trim().toLowerCase();
    if (t && ![p.phrase, p.meaning, p.situation, ...p.alternatives].some((s) => s.toLowerCase().includes(t))) return false;
    return true;
  });

  const more = async () => {
    if (cat === "all") return toast.message("Choose a category first, then generate more phrases for it.");
    setLoading(true);
    try {
      const existing = all.filter((p) => p.category === cat).map((p) => p.phrase);
      const fresh = (await generatePhrases(cat, existing)).filter((p) => !existing.some((e) => e.toLowerCase() === p.phrase.toLowerCase()));
      if (!fresh.length) return toast.message("No new phrases this time. Try again.");
      addCustom(fresh);
      toast.success(`${fresh.length} new phrases added to "${cat}"`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Professional Phrases"
        description="Ready-to-use workplace English, each in formal, neutral and casual versions."
        action={configured && <Button variant="secondary" onClick={more} loading={loading}><Wand2 className="h-4 w-4" /> More phrases with AI</Button>}
      />
      <Tabs value={view} onChange={setView} className="mb-4" items={[
        { value: "all", label: "All phrases", count: all.length },
        { value: "bookmarks", label: "Bookmarked", count: bookmarks.length },
        { value: "learned", label: "Learned", count: learned.length },
      ]} />
      <div className="mb-4 grid gap-2 sm:grid-cols-[1fr_260px]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search phrases" className="pl-9" aria-label="Search phrases" />
        </div>
        <Select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Filter by situation">
          <option value="all">All situations</option>
          {PHRASE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </Select>
      </div>
      {list.length === 0 ? (
        <Card><EmptyState title={view === "bookmarks" ? "No bookmarked phrases yet" : view === "learned" ? "No learned phrases yet" : "No phrases match"} description={view === "all" ? "Try another search or situation." : "Use the icons on any phrase to bookmark it or mark it as learned."} /></Card>
      ) : (
        <div className="space-y-3">{list.map((p) => <PhraseCard key={p.id} p={p} />)}</div>
      )}
    </div>
  );
}
