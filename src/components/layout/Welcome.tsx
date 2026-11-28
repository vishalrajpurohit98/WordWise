"use client";
import { useState } from "react";
import { BookOpen, Brain, MessageCircle, PenLine, RotateCcw } from "lucide-react";
import { useStore } from "@/store/useStore";
import { useAccount } from "@/lib/account";
import { useSync } from "@/lib/sync/config";
import { Button, Dialog } from "@/components/ui";
import { ReminderSettings } from "@/components/settings/ReminderSettings";

const STEPS = [
  { icon: BookOpen, title: "Learn", text: "One useful word a day, with simple meanings." },
  { icon: Brain, title: "Understand", text: "See how it's used at work, in emails and in daily life." },
  { icon: PenLine, title: "Practise", text: "Write your own sentence and take a short quiz." },
  { icon: MessageCircle, title: "Apply", text: "Use it in interview and workplace practice." },
  { icon: RotateCcw, title: "Revise", text: "Quick reviews on day 2, 4, 7, 14 and 30 so you never forget." },
];

/** First-run welcome: how WordWise works, then an optional daily reminder. */
export function Welcome() {
  const onboarded = useStore((s) => s.preferences.onboarded);
  const setPreferences = useStore((s) => s.setPreferences);
  const accountStatus = useAccount((s) => s.status);
  const syncStatus = useSync((s) => s.status);
  const [step, setStep] = useState(0);
  // Wait for "bring your progress?" to be answered, and for a signed-in account to finish
  // its first sync (the person may have seen the welcome on another device already).
  if (onboarded || accountStatus === "askImport" || accountStatus === "loading" || syncStatus === "connecting") return null;
  const finish = () => setPreferences({ onboarded: true });

  return (
    <Dialog open onClose={finish} title={step === 0 ? "Welcome to WordWise" : "When should we remind you?"}>
      {step === 0 ? (
        <>
          <p className="text-sm text-muted">Five minutes a day is enough. Here's how each day works:</p>
          <ol className="mt-4 space-y-3">
            {STEPS.map(({ icon: Icon, title, text }, i) => (
              <li key={title} className="flex gap-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-accent-soft text-primary dark:text-accent"><Icon className="h-4 w-4" /></span>
                <span className="text-sm"><span className="font-medium">{i + 1}. {title}</span><span className="block text-muted">{text}</span></span>
              </li>
            ))}
          </ol>
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="ghost" onClick={finish}>Skip</Button>
            <Button onClick={() => setStep(1)}>Next</Button>
          </div>
        </>
      ) : (
        <>
          <p className="mb-4 text-sm text-muted">People who study at the same time every day learn faster. Pick a time that suits you; you can change it later in Settings.</p>
          <ReminderSettings compact />
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="ghost" onClick={finish}>Not now</Button>
            <Button onClick={finish}>Start learning</Button>
          </div>
        </>
      )}
    </Dialog>
  );
}
