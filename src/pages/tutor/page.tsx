"use client";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "@/lib/router";
import { toast } from "sonner";
import { MessageSquarePlus, PanelLeft, Trash2 } from "lucide-react";
import { useStore } from "@/store/useStore";
import { GENERAL_SUGGESTIONS } from "@/lib/tutor";
import { cn } from "@/lib/utils";
import { Button, Card, ConfirmDialog, Skeleton } from "@/components/ui";
import { ChatPanel } from "@/components/chat/ChatPanel";

function Inner() {
  const router = useRouter();
  const params = useSearchParams();
  const conversations = useStore((s) => s.conversations);
  const openConversation = useStore((s) => s.openConversation);
  const deleteConversation = useStore((s) => s.deleteConversation);
  const [toDelete, setToDelete] = useState<string | null>(null);
  const [showList, setShowList] = useState(false);

  const requested = params.get("c");
  const list = Object.values(conversations)
    .filter((c) => c.messages.length > 0 || c.id === requested)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const activeId = requested && conversations[requested] ? requested : list[0]?.id ?? null;

  useEffect(() => {
    if (!activeId) {
      const id = openConversation({ topicKey: "general", title: "General English questions", suggestions: GENERAL_SUGGESTIONS });
      router.replace(`/tutor?c=${id}`);
    }
  }, [activeId, openConversation, router]);

  const newChat = () => {
    const id = openConversation({ topicKey: "general", title: "General English questions", suggestions: GENERAL_SUGGESTIONS, fresh: true });
    router.push(`/tutor?c=${id}`);
    setShowList(false);
  };

  return (
    <div className="-mx-4 -mt-6 flex h-[calc(100dvh-3.5rem-3.5rem)] lg:mx-0 lg:mt-0 lg:h-[calc(100dvh-3.5rem-4rem)] lg:gap-4">
      <aside className={cn("fixed inset-y-14 left-0 z-40 w-72 border-r border-line bg-surface lg:static lg:block lg:rounded-xl lg:border", showList ? "block" : "hidden")}>
        <div className="flex h-full flex-col">
          <div className="border-b border-line p-3">
            <Button className="w-full" onClick={newChat}><MessageSquarePlus className="h-4 w-4" /> New conversation</Button>
          </div>
          <ul className="flex-1 space-y-0.5 overflow-y-auto p-2 scrollbar-thin">
            {list.map((c) => (
              <li key={c.id} className="group flex items-center">
                <button
                  onClick={() => { router.push(`/tutor?c=${c.id}`); setShowList(false); }}
                  className={cn("min-w-0 flex-1 rounded-lg px-3 py-2 text-left", c.id === activeId ? "bg-accent-soft" : "hover:bg-subtle")}
                >
                  <div className="truncate text-sm font-medium">{c.title}</div>
                  <div className="truncate text-xs text-muted">{c.messages.at(-1)?.content.slice(0, 60) ?? "No messages yet"}</div>
                </button>
                <button onClick={() => setToDelete(c.id)} className="ml-1 rounded p-1.5 text-muted opacity-100 hover:text-danger lg:opacity-0 lg:group-hover:opacity-100" aria-label={`Delete ${c.title}`}>
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      </aside>

      <Card className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-none border-x-0 lg:rounded-xl lg:border-x">
        <button onClick={() => setShowList((s) => !s)} className="flex items-center gap-2 border-b border-line px-4 py-2 text-sm text-muted lg:hidden">
          <PanelLeft className="h-4 w-4" /> {showList ? "Hide conversations" : `Conversations (${list.length})`}
        </button>
        {activeId ? <ChatPanel conversationId={activeId} className="min-h-0 flex-1" /> : <Skeleton className="m-4 h-40" />}
      </Card>

      <ConfirmDialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        title="Delete this conversation?"
        message="The whole conversation will be removed. This can't be undone."
        confirmLabel="Delete"
        danger
        onConfirm={() => {
          if (!toDelete) return;
          deleteConversation(toDelete);
          toast.success("Conversation deleted");
          if (toDelete === activeId) router.replace("/tutor");
        }}
      />
    </div>
  );
}

export default function TutorPage() {
  return <Suspense fallback={<Skeleton className="h-96 w-full" />}><Inner /></Suspense>;
}
