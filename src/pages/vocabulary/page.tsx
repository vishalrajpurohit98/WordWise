"use client";
import Link from "@/lib/router/Link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Bookmark, BookmarkCheck, Download, Library, Search } from "lucide-react";
import { useStore } from "@/store/useStore";
import { dueState } from "@/lib/learning/revision";
import type { VocabStatus } from "@/lib/types";
import { capitalize, downloadFile, formatDay } from "@/lib/utils";
import { Badge, Button, Card, EmptyState, Input, PageHeader, Select, Tabs } from "@/components/ui";
import { STATUS_LABEL, STATUS_TONE } from "@/components/word/WordDetail";

type View = "all" | "saved" | "mastered" | "revision";

export default function VocabularyPage() {
  const words = useStore((s) => s.words);
  const revisions = useStore((s) => s.revisions);
  const toggleSave = useStore((s) => s.toggleSaveWord);
  const setStatus = useStore((s) => s.setWordStatus);

  const [view, setView] = useState<View>("all");
  const [q, setQ] = useState("");
  const [difficulty, setDifficulty] = useState("all");
  const [category, setCategory] = useState("all");
  const [status, setStatusFilter] = useState("all");
  const [sort, setSort] = useState("newest");

  const all = Object.values(words);
  const categories = [...new Set(all.map((w) => w.category))].sort();
  const pending = (id: string) => !!revisions[id] && ["today", "overdue"].includes(dueState(revisions[id]));

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    let r = all.filter((w) => {
      if (view === "saved" && !w.saved) return false;
      if (view === "mastered" && w.status !== "mastered") return false;
      if (view === "revision" && !pending(w.id)) return false;
      if (difficulty !== "all" && w.difficulty !== difficulty) return false;
      if (category !== "all" && w.category !== category) return false;
      if (status !== "all" && w.status !== status) return false;
      if (term && !(w.word.includes(term) || w.meaning.toLowerCase().includes(term) || w.synonyms.some((s) => s.toLowerCase().includes(term)))) return false;
      return true;
    });
    r = r.sort((a, b) =>
      sort === "az" ? a.word.localeCompare(b.word) : sort === "oldest" ? a.createdAt.localeCompare(b.createdAt) : b.createdAt.localeCompare(a.createdAt)
    );
    return r;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [words, revisions, view, q, difficulty, category, status, sort]);

  const exportCSV = () => {
    const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
    const rows = [["word", "meaning", "part_of_speech", "difficulty", "category", "status", "saved", "date"].join(",")];
    all.forEach((w) => rows.push([w.word, w.meaning, w.partOfSpeech, w.difficulty, w.category, w.status, String(w.saved), w.presentedOn].map(esc).join(",")));
    downloadFile(`wordwise-vocabulary-${new Date().toISOString().slice(0, 10)}.csv`, rows.join("\n"), "text/csv");
    toast.success("Vocabulary exported as CSV");
  };

  return (
    <div>
      <PageHeader
        title="My words"
        description="Every word you've studied. Search, filter and update your progress."
        action={<Button variant="secondary" onClick={exportCSV} disabled={!all.length}><Download className="h-4 w-4" /> Export CSV</Button>}
      />
      <Tabs
        value={view}
        onChange={setView}
        className="mb-4"
        items={[
          { value: "all", label: "All words", count: all.length },
          { value: "saved", label: "Saved", count: all.filter((w) => w.saved).length },
          { value: "mastered", label: "Mastered", count: all.filter((w) => w.status === "mastered").length },
          { value: "revision", label: "Pending revision", count: all.filter((w) => pending(w.id)).length },
        ]}
      />
      <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_auto_auto_auto_auto]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search words, meanings or synonyms" className="pl-9" aria-label="Search words" />
        </div>
        <Select value={difficulty} onChange={(e) => setDifficulty(e.target.value)} aria-label="Filter by difficulty">
          <option value="all">All levels</option>
          <option value="beginner">Beginner</option>
          <option value="intermediate">Intermediate</option>
          <option value="upper-intermediate">Upper-intermediate</option>
          <option value="advanced">Advanced</option>
        </Select>
        <Select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Filter by category">
          <option value="all">All categories</option>
          {categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </Select>
        <Select value={status} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter by status">
          <option value="all">Any status</option>
          {(Object.keys(STATUS_LABEL) as VocabStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </Select>
        <Select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="az">A to Z</option>
        </Select>
      </div>

      <Card>
        {list.length === 0 ? (
          <EmptyState
            icon={<Library className="h-5 w-5" />}
            title={all.length ? "No words match these filters" : "Your library is empty"}
            description={all.length ? "Try clearing the search or changing a filter." : "Each daily word you study is added here automatically."}
            action={!all.length && <Link href="/daily-word" className="text-sm font-medium text-accent hover:underline">Open today's word</Link>}
          />
        ) : (
          <ul className="divide-y divide-line">
            {list.map((w) => (
              <li key={w.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                <Link href={`/daily-word?id=${w.id}`} className="min-w-0 flex-1 group">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[17px] font-semibold group-hover:text-accent">{w.word}</span>
                    <span className="text-xs text-muted">{w.partOfSpeech}</span>
                    <Badge>{capitalize(w.difficulty)}</Badge>
                    {pending(w.id) && <Badge tone="warn">Revision due</Badge>}
                    {w.source === "ai" && <Badge tone="accent">AI word</Badge>}
                  </div>
                  <p className="mt-0.5 truncate text-sm text-muted">{w.meaning}</p>
                </Link>
                <div className="flex items-center gap-2">
                  <span className="hidden text-xs text-muted md:inline">{formatDay(w.presentedOn)}</span>
                  <Badge tone={STATUS_TONE[w.status]} className="hidden sm:inline-flex">{STATUS_LABEL[w.status]}</Badge>
                  <Select
                    value={w.status}
                    onChange={(e) => { setStatus(w.id, e.target.value as VocabStatus); toast.success(`"${w.word}" marked ${STATUS_LABEL[e.target.value as VocabStatus]}`); }}
                    className="h-9"
                    aria-label={`Status of ${w.word}`}
                  >
                    {(Object.keys(STATUS_LABEL) as VocabStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                  </Select>
                  <Button variant="ghost" size="icon" onClick={() => toggleSave(w.id)} aria-label={w.saved ? `Unsave ${w.word}` : `Save ${w.word}`}>
                    {w.saved ? <BookmarkCheck className="h-4 w-4 text-accent" /> : <Bookmark className="h-4 w-4" />}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
