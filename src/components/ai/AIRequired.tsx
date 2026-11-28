"use client";
import Link from "@/lib/router/Link";
import { KeyRound } from "lucide-react";
import { useAIStatus } from "@/store/aiStatus";
import { cn } from "@/lib/utils";

/** Shown wherever a feature needs AI and no Groq key is connected. */
export function AIRequiredNotice({ feature, className }: { feature: string; className?: string }) {
  const { configured, loading } = useAIStatus();
  if (loading || configured) return null;
  return (
    <div className={cn("flex flex-col gap-3 rounded-xl border border-warn/30 bg-warn/5 p-4 sm:flex-row sm:items-center", className)}>
      <KeyRound className="h-5 w-5 shrink-0 text-warn" aria-hidden />
      <p className="flex-1 text-sm text-ink">
        <span className="font-medium">{feature} needs AI.</span> <span className="text-muted">Add a free Groq key in Settings to turn it on. Daily words, lessons, phrases and revision work without it.</span>
      </p>
      <Link href="/settings" className="inline-flex h-9 shrink-0 items-center rounded-lg bg-primary px-3 text-sm font-medium text-primary-fg hover:opacity-90">
        Connect Groq
      </Link>
    </div>
  );
}
