"use client";
import Link from "@/lib/router/Link";
import { MessageCircle } from "lucide-react";
import { Button, Card, EmptyState } from "@/components/ui";
import { ChatPanel } from "./ChatPanel";

/** Sticky right-hand tutor panel for large screens. */
export function TutorAside({ convId, onOpen, title, subtitle }: { convId: string | null; onOpen: () => void; title: string; subtitle: string }) {
  return (
    <aside className="hidden xl:block">
      <Card className="sticky top-20 flex h-[calc(100vh-7rem)] flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold">{title}</div>
            <div className="text-xs text-muted">{subtitle}</div>
          </div>
          {convId && <Link href={`/tutor?c=${convId}`} className="text-xs text-accent hover:underline">Full screen</Link>}
        </div>
        {convId ? (
          <ChatPanel conversationId={convId} compact className="min-h-0 flex-1" />
        ) : (
          <EmptyState icon={<MessageCircle className="h-5 w-5" />} title="Have a question?" description="The tutor already knows what this lesson is about." action={<Button onClick={onOpen}>Open tutor</Button>} />
        )}
      </Card>
    </aside>
  );
}
