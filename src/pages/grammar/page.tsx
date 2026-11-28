"use client";
import Link from "@/lib/router/Link";
import { useRouter } from "@/lib/router";
import { useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, Circle, Plus, Search } from "lucide-react";
import { useStore } from "@/store/useStore";
import { useAIStatus } from "@/store/aiStatus";
import { GRAMMAR_CATEGORIES } from "@/data/grammarCatalog";
import { allTopics, findDuplicateTopic, getLesson } from "@/lib/grammar";
import { cn, pct, slugify, uid } from "@/lib/utils";
import { Badge, Button, Card, Dialog, Input, Label, PageHeader, Progress, Select } from "@/components/ui";

export default function GrammarPage() {
  const router = useRouter();
  const custom = useStore((s) => s.customTopics);
  const progress = useStore((s) => s.grammarProgress);
  const saved = useStore((s) => s.grammarLessons);
  const addTopic = useStore((s) => s.addCustomTopic);
  const { configured } = useAIStatus();
  const [active, setActive] = useState(GRAMMAR_CATEGORIES[0].name);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [cat, setCat] = useState("My Topics");

  const topics = allTopics(custom);
  const term = q.trim().toLowerCase();
  const visible = term ? topics.filter((t) => t.title.toLowerCase().includes(term)) : topics.filter((t) => t.category === active);

  const create = () => {
    const title = name.trim();
    if (title.length < 3) return toast.error("Enter a topic name of at least 3 characters.");
    const dup = findDuplicateTopic(title);
    if (dup) {
      toast.message(`"${dup.title}" already exists. Opening it.`);
      setOpen(false);
      return router.push(`/grammar/${dup.id}`);
    }
    const id = `${slugify(title)}-${uid().slice(0, 4)}`;
    addTopic({ id, title, category: cat, custom: true });
    setOpen(false);
    setName("");
    router.push(`/grammar/${id}?generate=1`);
  };

  return (
    <div>
      <PageHeader
        title="Grammar School"
        description="Short lessons in simple English, each with examples, a memory trick and a quiz."
        action={<Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> Add a topic</Button>}
      />

      <div className="relative mb-5">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search all grammar topics" className="pl-9" aria-label="Search grammar topics" />
      </div>

      {!term && (
        <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {GRAMMAR_CATEGORIES.map((c) => {
            const ts = topics.filter((t) => t.category === c.name);
            if (c.name === "My Topics" && !ts.length) return null;
            const done = ts.filter((t) => progress[t.id]?.completed).length;
            return (
              <button
                key={c.name}
                onClick={() => setActive(c.name)}
                aria-pressed={active === c.name}
                className={cn("rounded-xl border bg-surface p-4 text-left shadow-card transition-colors", active === c.name ? "border-accent ring-1 ring-accent" : "border-line hover:border-accent/50")}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{c.name}</span>
                  <span className="text-xs text-muted">{done}/{ts.length}</span>
                </div>
                <p className="mt-1 text-sm text-muted">{c.description}</p>
                <Progress value={pct(done, ts.length)} className="mt-3 h-1.5" />
              </button>
            );
          })}
        </div>
      )}

      <h2 className="mb-3 text-lg font-semibold">{term ? `Results for "${q}"` : active}</h2>
      <Card>
        {visible.length === 0 ? (
          <div className="p-6 text-center text-sm text-muted">
            No topics found.{" "}
            <button className="font-medium text-accent hover:underline" onClick={() => { setName(q); setOpen(true); }}>Create "{q}" with AI</button>
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {visible.map((t) => {
              const p = progress[t.id];
              const hasLesson = !!getLesson(t.id, saved);
              return (
                <li key={t.id}>
                  <Link href={`/grammar/${t.id}`} className="flex items-center gap-3 px-4 py-3.5 hover:bg-subtle/60">
                    {p?.completed ? <CheckCircle2 className="h-5 w-5 shrink-0 text-success" /> : <Circle className="h-5 w-5 shrink-0 text-line" />}
                    <span className="flex-1 font-medium">{t.title}</span>
                    {term && <span className="hidden text-xs text-muted sm:inline">{t.category}</span>}
                    {p?.bestQuiz && <span className="text-xs text-muted">Quiz {p.bestQuiz.score}/{p.bestQuiz.total}</span>}
                    {!hasLesson && <Badge tone={configured ? "accent" : "neutral"}>{configured ? "Generate with AI" : "Needs AI"}</Badge>}
                    {t.custom && <Badge>My topic</Badge>}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Dialog open={open} onClose={() => setOpen(false)} title="Add a grammar topic">
        <div className="space-y-4">
          <div>
            <Label htmlFor="topic-name">Topic name</Label>
            <Input id="topic-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Used to vs Be used to" onKeyDown={(e) => e.key === "Enter" && create()} autoFocus />
          </div>
          <div>
            <Label htmlFor="topic-cat">Category</Label>
            <Select id="topic-cat" value={cat} onChange={(e) => setCat(e.target.value)} className="w-full">
              {GRAMMAR_CATEGORIES.map((c) => <option key={c.name}>{c.name}</option>)}
            </Select>
          </div>
          {!configured && <p className="text-sm text-warn">AI isn't connected. You can still create the topic and write the lesson yourself.</p>}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={create}>{configured ? "Create and generate lesson" : "Create topic"}</Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
