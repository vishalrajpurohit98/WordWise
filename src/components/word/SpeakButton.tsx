"use client";
import { Volume2 } from "lucide-react";
import { toast } from "sonner";
import { speak } from "@/lib/utils";
import { cn } from "@/lib/utils";

export function SpeakButton({ text, className, label = "Play pronunciation" }: { text: string; className?: string; label?: string }) {
  return (
    <button
      onClick={() => { if (!speak(text)) toast.error("Audio isn't supported in this browser."); }}
      className={cn("grid h-10 w-10 place-items-center rounded-full border border-line bg-surface text-primary hover:bg-accent-soft dark:text-accent", className)}
      aria-label={label}
      title={label}
    >
      <Volume2 className="h-[18px] w-[18px]" />
    </button>
  );
}
