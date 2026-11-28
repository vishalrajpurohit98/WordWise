"use client";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Bot, Check, Copy, RotateCcw, SendHorizontal, Trash2, User } from "lucide-react";
import { useStore } from "@/store/useStore";
import { useAIStatus } from "@/store/aiStatus";
import { callAI, errorMessage } from "@/lib/ai/client";
import { TUTOR_SYSTEM_PROMPT } from "@/lib/ai/prompts";
import { GENERAL_SUGGESTIONS } from "@/lib/tutor";
import { cn } from "@/lib/utils";
import { Button, ConfirmDialog, Textarea } from "@/components/ui";
import { AIRequiredNotice } from "@/components/ai/AIRequired";
import { Markdown } from "./Markdown";

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {
          toast.error("Couldn't copy. Your browser blocked clipboard access.");
        }
      }}
      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs text-muted hover:bg-subtle hover:text-ink"
      aria-label="Copy answer"
    >
      {done ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      {done ? "Copied" : "Copy"}
    </button>
  );
}

export function ChatPanel({ conversationId, compact, className }: { conversationId: string; compact?: boolean; className?: string }) {
  const conv = useStore((s) => s.conversations[conversationId]);
  const appendMessage = useStore((s) => s.appendMessage);
  const clearConversation = useStore((s) => s.clearConversation);
  const { configured } = useAIStatus();
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [conv?.messages.length, pending]);

  if (!conv) return null;

  const send = async (text?: string) => {
    const content = (text ?? input).trim();
    if (!content || pending) return;
    if (!configured) return toast.error("Connect Groq in AI Settings to chat with the tutor.");
    setError(null);
    appendMessage(conversationId, { role: "user", content });
    if (!text) setInput("");
    await respond();
  };

  const respond = async () => {
    setPending(true);
    try {
      const latest = useStore.getState().conversations[conversationId];
      const history = latest.messages.slice(-20).map((m) => ({ role: m.role, content: m.content }));
      const system = TUTOR_SYSTEM_PROMPT + (latest.context ? `\n\nCurrent learning context:\n${latest.context}` : "");
      const reply = await callAI("tutor", [{ role: "system", content: system }, ...history], { temperature: 0.6, maxTokens: 1200 });
      appendMessage(conversationId, { role: "assistant", content: reply });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setPending(false);
    }
  };

  const lastIsUser = conv.messages.at(-1)?.role === "user";
  const suggestions = conv.suggestions?.length ? conv.suggestions : GENERAL_SUGGESTIONS;

  return (
    <div className={cn("flex min-h-0 flex-col", className)}>
      {!compact && (
        <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold">{conv.title}</div>
            <div className="text-xs text-muted">{conv.messages.length} messages</div>
          </div>
          <Button variant="ghost" size="sm" onClick={() => setConfirmClear(true)} disabled={!conv.messages.length}>
            <Trash2 className="h-4 w-4" /> Clear
          </Button>
        </div>
      )}

      <div ref={scrollRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 scrollbar-thin" aria-live="polite">
        {!configured && <AIRequiredNotice feature="The AI Tutor" />}
        {conv.messages.length === 0 && configured && (
          <div className="py-4 text-center">
            <Bot className="mx-auto h-8 w-8 text-accent" aria-hidden />
            <p className="mt-2 text-sm font-medium">Ask me anything about English.</p>
            <p className="text-xs text-muted">I'll keep it simple and give you examples.</p>
          </div>
        )}
        {conv.messages.map((m) => (
          <div key={m.id} className={cn("flex gap-2.5", m.role === "user" && "flex-row-reverse")}>
            <div className={cn("mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full", m.role === "user" ? "bg-primary text-primary-fg" : "bg-accent-soft text-primary dark:text-accent")}>
              {m.role === "user" ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
            </div>
            <div className={cn("max-w-[85%] rounded-2xl px-3.5 py-2.5", m.role === "user" ? "bg-primary text-primary-fg" : "border border-line bg-surface")}>
              {m.role === "user" ? <p className="whitespace-pre-wrap text-[15px]">{m.content}</p> : <Markdown>{m.content}</Markdown>}
              {m.role === "assistant" && (
                <div className="mt-1 flex justify-end">
                  <CopyButton text={m.content} />
                </div>
              )}
            </div>
          </div>
        ))}
        {pending && (
          <div className="flex gap-2.5">
            <div className="grid h-7 w-7 place-items-center rounded-full bg-accent-soft text-primary dark:text-accent"><Bot className="h-4 w-4" /></div>
            <div className="flex items-center gap-1 rounded-2xl border border-line bg-surface px-4 py-3" aria-label="Tutor is typing">
              {[0, 1, 2].map((i) => <span key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted" style={{ animationDelay: `${i * 120}ms` }} />)}
            </div>
          </div>
        )}
        {error && (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-danger/30 bg-danger/5 px-3 py-2 text-sm text-danger">
            <span>{error}</span>
            {lastIsUser && (
              <Button size="sm" variant="secondary" onClick={() => { setError(null); respond(); }}>
                <RotateCcw className="h-3.5 w-3.5" /> Retry
              </Button>
            )}
          </div>
        )}
      </div>

      <div className="border-t border-line p-3">
        <div className="mb-2 flex gap-1.5 overflow-x-auto pb-1 scrollbar-thin">
          {suggestions.map((s) => (
            <button
              key={s}
              onClick={() => send(s)}
              disabled={pending || !configured}
              className="shrink-0 rounded-full border border-line bg-surface px-3 py-1 text-xs text-muted hover:border-accent hover:text-ink disabled:opacity-50"
            >
              {s}
            </button>
          ))}
        </div>
        <div className="flex items-end gap-2">
          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            rows={compact ? 1 : 2}
            placeholder={configured ? (compact ? "Ask a question…" : "Type your question… (Enter to send, Shift+Enter for a new line)") : "Connect Groq to chat"}
            disabled={!configured}
            className="max-h-40 min-h-[44px] resize-none"
            aria-label="Message the tutor"
          />
          <Button size="icon" onClick={() => send()} disabled={!input.trim() || pending || !configured} aria-label="Send message">
            <SendHorizontal className="h-4 w-4" />
          </Button>
        </div>
        {compact && conv.messages.length > 0 && (
          <button onClick={() => setConfirmClear(true)} className="mt-2 text-xs text-muted hover:text-danger">Clear this chat</button>
        )}
      </div>

      <ConfirmDialog
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        title="Clear this chat?"
        message="All messages in this conversation will be deleted. This can't be undone."
        confirmLabel="Clear chat"
        danger
        onConfirm={() => { clearConversation(conversationId); toast.success("Chat cleared"); }}
      />
    </div>
  );
}
