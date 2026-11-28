"use client";
import Link from "@/lib/router/Link";
import { useParams, useRouter, useSearchParams } from "@/lib/router";
import { Suspense, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, Briefcase, CheckCircle2, MessageCircle, Pencil, RefreshCw, Sparkles, Trash2, Undo2, Wand2 } from "lucide-react";
import { useStore } from "@/store/useStore";
import { useAIStatus } from "@/store/aiStatus";
import { allTopics, getLesson } from "@/lib/grammar";
import { BUILTIN_LESSONS } from "@/data/grammarLessons";
import { generateGrammarLesson, generateQuiz } from "@/lib/ai/services";
import { errorMessage } from "@/lib/ai/client";
import { openGrammarTutor } from "@/lib/tutor";
import type { GrammarLesson } from "@/lib/types";
import { nowISO, uid } from "@/lib/utils";
import { Badge, Button, Card, CardHeader, ConfirmDialog, EmptyState, Skeleton } from "@/components/ui";
import { LessonView } from "@/components/grammar/LessonView";
import { LessonEditor } from "@/components/grammar/LessonEditor";
import { QuizRunner } from "@/components/word/QuizRunner";
import { TutorAside } from "@/components/chat/TutorAside";
import { AIRequiredNotice } from "@/components/ai/AIRequired";

function Inner() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const search = useSearchParams();
  const { configured, loading: statusLoading } = useAIStatus();
  const custom = useStore((s) => s.customTopics);
  const saved = useStore((s) => s.grammarLessons);
  const progress = useStore((s) => s.grammarProgress[id]);
  const { saveLesson, deleteLesson, deleteCustomTopic, markGrammarOpened, recordGrammarQuiz, completeGrammar } = useStore.getState();

  const topic = allTopics(custom).find((t) => t.id === id);
  const lesson = getLesson(id, saved);
  const [generating, setGenerating] = useState(false);
  const [quizLoading, setQuizLoading] = useState(false);
  const [editing, setEditing] = useState(false);
  const [convId, setConvId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<null | "regenerate" | "delete" | "reset">(null);
  const autoRan = useRef(false);

  useEffect(() => {
    if (lesson) markGrammarOpened(id);
  }, [id, !!lesson]); // eslint-disable-line react-hooks/exhaustive-deps

  const generate = async () => {
    if (!topic) return;
    setGenerating(true);
    try {
      const g = await generateGrammarLesson(topic.title, topic.category);
      const at = nowISO();
      saveLesson({ ...g, id: lesson?.id ?? uid("lesson"), topicId: id, source: "ai", createdAt: lesson?.createdAt ?? at, updatedAt: at });
      toast.success("Lesson generated and saved");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setGenerating(false);
    }
  };

  useEffect(() => {
    if (!autoRan.current && !statusLoading && configured && !lesson && topic && search.get("generate") === "1") {
      autoRan.current = true;
      generate();
    }
  }, [statusLoading, configured]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!topic) return <Card><EmptyState title="Topic not found" action={<Link href="/grammar" className="text-accent hover:underline">Back to Grammar School</Link>} /></Card>;

  const blank = (): GrammarLesson => ({
    id: uid("lesson"), topicId: id, title: topic.title, category: topic.category, explanation: "", whyRuleExists: "", whenToUse: [], whenNotToUse: [],
    examples: [], commonMistakes: [], incorrectVsCorrect: [], memoryTrick: "", quiz: [], source: "custom", createdAt: nowISO(), updatedAt: nowISO(),
  });

  const newQuiz = async () => {
    if (!lesson) return;
    setQuizLoading(true);
    try {
      const material = `${lesson.explanation}\nExamples: ${lesson.examples.map((e) => e.sentence).join(" | ")}\nRules: ${lesson.whenToUse.join("; ")}`;
      const quiz = await generateQuiz(lesson.title, material, 5);
      saveLesson({ ...lesson, quiz, source: lesson.source === "builtin" ? "custom" : lesson.source, updatedAt: nowISO() });
      toast.success("New quiz questions ready");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setQuizLoading(false);
    }
  };

  const openTutor = () => {
    if (!lesson) return;
    const cid = convId ?? openGrammarTutor(lesson);
    setConvId(cid);
    if (!window.matchMedia("(min-width: 1280px)").matches) router.push(`/tutor?c=${cid}`);
  };

  const isBuiltinEdited = !!saved[id] && BUILTIN_LESSONS.some((b) => b.topicId === id);

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0">
        <Link href="/grammar" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"><ArrowLeft className="h-4 w-4" /> Grammar School</Link>
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge>{topic.category}</Badge>
              {lesson?.source === "ai" && <Badge tone="accent">AI-generated</Badge>}
              {lesson?.source === "custom" && <Badge tone="accent">Edited</Badge>}
              {progress?.completed && <Badge tone="success"><CheckCircle2 className="h-3.5 w-3.5" /> Completed</Badge>}
            </div>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight">{lesson?.title ?? topic.title}</h1>
          </div>
          {lesson && !editing && (
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={openTutor}><MessageCircle className="h-4 w-4" /> Ask tutor</Button>
              <Button variant="secondary" size="sm" onClick={() => setEditing(true)}><Pencil className="h-4 w-4" /> Edit</Button>
              {configured && <Button variant="secondary" size="sm" onClick={() => setConfirm("regenerate")} loading={generating}><RefreshCw className="h-4 w-4" /> Regenerate</Button>}
            </div>
          )}
        </div>

        {generating && !lesson ? (
          <div className="space-y-4">
            <Skeleton className="h-48 w-full" />
            <div className="grid gap-4 md:grid-cols-2"><Skeleton className="h-32" /><Skeleton className="h-32" /></div>
            <p className="text-center text-sm text-muted">Writing a lesson on "{topic.title}" in simple English…</p>
          </div>
        ) : editing ? (
          <Card className="p-5">
            <LessonEditor
              lesson={lesson ?? blank()}
              onCancel={() => setEditing(false)}
              onSave={(l) => { saveLesson(l); setEditing(false); toast.success("Lesson saved"); }}
            />
          </Card>
        ) : !lesson ? (
          <Card>
            <EmptyState
              icon={<Sparkles className="h-5 w-5" />}
              title="This lesson hasn't been created yet"
              description={configured ? "Generate a full lesson with examples, common mistakes, a memory trick and a quiz. It's saved so you can revisit it any time." : "Connect Groq to generate it, or write the lesson yourself."}
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  {configured && <Button onClick={generate} loading={generating}><Wand2 className="h-4 w-4" /> Generate lesson</Button>}
                  <Button variant="secondary" onClick={() => setEditing(true)}><Pencil className="h-4 w-4" /> Write it myself</Button>
                </div>
              }
            />
            {!configured && <div className="px-5 pb-5"><AIRequiredNotice feature="Lesson generation" /></div>}
          </Card>
        ) : (
          <div className="space-y-5">
            <LessonView lesson={lesson} />

            <Card className="pb-5">
              <CardHeader
                title="Short quiz"
                description={progress?.bestQuiz ? `Best score: ${progress.bestQuiz.score}/${progress.bestQuiz.total}. Score 70% or more to complete the lesson.` : "Score 70% or more to complete the lesson."}
                action={configured && <Button variant="ghost" size="sm" onClick={newQuiz} loading={quizLoading}><RefreshCw className="h-3.5 w-3.5" /> New questions</Button>}
              />
              <div className="px-5 pt-4">
                <QuizRunner
                  key={lesson.quiz.map((q) => q.id).join()}
                  questions={lesson.quiz}
                  onComplete={(score, total) => {
                    recordGrammarQuiz(id, score, total);
                    if (score / total >= 0.7) {
                      completeGrammar(id);
                      toast.success("Lesson completed!");
                    } else toast.message(`${score}/${total}. Review the lesson and try again.`);
                  }}
                />
                {!lesson.quiz.length && configured && <Button className="mt-3" onClick={newQuiz} loading={quizLoading}>Generate quiz</Button>}
              </div>
            </Card>

            <Card className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center">
              <div className="flex-1">
                <div className="font-semibold">Practise this in real situations</div>
                <p className="text-sm text-muted">Answer scenario-based questions that use this grammar, and get feedback.</p>
              </div>
              <Link href={`/interview?topic=${encodeURIComponent(`grammar:${id}`)}`} className="inline-flex h-10 items-center gap-2 rounded-lg border border-line px-4 text-sm font-medium hover:bg-subtle">
                <Briefcase className="h-4 w-4" /> Scenario practice
              </Link>
              {!progress?.completed && (
                <Button variant="secondary" disabled={!progress?.bestQuiz} onClick={() => { completeGrammar(id); toast.success("Lesson marked complete"); }} title={progress?.bestQuiz ? undefined : "Try the quiz first"}>
                  Mark complete
                </Button>
              )}
            </Card>

            <div className="flex flex-wrap gap-3 text-sm">
              {isBuiltinEdited && <button onClick={() => setConfirm("reset")} className="inline-flex items-center gap-1.5 text-muted hover:text-ink"><Undo2 className="h-4 w-4" /> Restore original lesson</button>}
              {topic.custom && <button onClick={() => setConfirm("delete")} className="inline-flex items-center gap-1.5 text-muted hover:text-danger"><Trash2 className="h-4 w-4" /> Delete topic</button>}
            </div>
          </div>
        )}
      </div>

      {lesson && <TutorAside convId={convId} onOpen={openTutor} title={`Tutor: ${lesson.title}`} subtitle="Knows this lesson" />}

      <ConfirmDialog open={confirm === "regenerate"} onClose={() => setConfirm(null)} title="Regenerate this lesson?" message="The current lesson, including any edits, will be replaced with a new AI-generated version." confirmLabel="Regenerate" onConfirm={generate} />
      <ConfirmDialog open={confirm === "reset"} onClose={() => setConfirm(null)} title="Restore the original lesson?" message="Your edits to this lesson will be removed." confirmLabel="Restore" onConfirm={() => { deleteLesson(id); toast.success("Original lesson restored"); }} />
      <ConfirmDialog open={confirm === "delete"} onClose={() => setConfirm(null)} title="Delete this topic?" message="The topic and its lesson will be deleted. Your past activity stays in your progress history." confirmLabel="Delete" danger onConfirm={() => { deleteCustomTopic(id); toast.success("Topic deleted"); router.push("/grammar"); }} />
    </div>
  );
}

export default function GrammarLessonPage() {
  return <Suspense fallback={<Skeleton className="h-64 w-full" />}><Inner /></Suspense>;
}
