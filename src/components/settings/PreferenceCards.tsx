import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { BookOpenCheck, Monitor, Moon, Palette, Sun } from "lucide-react";
import { useStore } from "@/store/useStore";
import { useAIStatus } from "@/store/aiStatus";
import { libraryProgress } from "@/data/library";
import { cn } from "@/lib/utils";
import { Card, CardHeader, Progress } from "@/components/ui";

export function DailyWordsCard() {
  const words = useStore((s) => s.words);
  const knownWords = useStore((s) => s.knownWords);
  const source = useStore((s) => s.preferences.dailySource);
  const setPreferences = useStore((s) => s.setPreferences);
  const { configured } = useAIStatus();
  const prog = libraryProgress(new Set([...Object.values(words).map((w) => w.word.toLowerCase()), ...knownWords]));

  const options = [
    { value: "library" as const, title: "WordWise library", text: `${prog.total.toLocaleString()} workplace words in a planned order. Works without AI. Words you mark as known are skipped.` },
    { value: "ai" as const, title: "AI-chosen words", text: configured ? "Groq picks a new useful word each day, never repeating one you've seen." : "Needs a Groq key (add one below). Until then, the library is used." },
  ];
  return (
    <Card className="pb-5">
      <CardHeader title="Daily words" description="Where your new word comes from each day." icon={<BookOpenCheck className="h-5 w-5" />} />
      <div className="space-y-3 px-5 pt-4">
        <div className="grid gap-2 sm:grid-cols-2">
          {options.map((o) => (
            <label key={o.value} className={cn("flex cursor-pointer gap-3 rounded-lg border p-3", source === o.value ? "border-accent bg-accent-soft/40" : "border-line")}>
              <input
                type="radio"
                name="daily-source"
                checked={source === o.value}
                onChange={() => { setPreferences({ dailySource: o.value }); toast.success(o.value === "library" ? "New words will come from the WordWise library" : "New words will be chosen by AI"); }}
                className="mt-1 accent-[rgb(var(--accent))]"
              />
              <span>
                <span className="block text-sm font-medium">{o.title}</span>
                <span className="text-xs text-muted">{o.text}</span>
              </span>
            </label>
          ))}
        </div>
        <div>
          <div className="mb-1 flex justify-between text-xs text-muted"><span>Library progress</span><span>{prog.used} of {prog.total} words</span></div>
          <Progress value={(prog.used / prog.total) * 100} className="h-1.5" />
          <p className="mt-1.5 text-xs text-muted">Today's word changes at midnight. Changing this setting affects tomorrow's word.</p>
        </div>
      </div>
    </Card>
  );
}

export function AppearanceCard() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);
  const opts = [
    { value: "light", label: "Light", icon: Sun },
    { value: "dark", label: "Dark", icon: Moon },
    { value: "system", label: "Match device", icon: Monitor },
  ];
  return (
    <Card className="pb-5">
      <CardHeader title="Appearance" icon={<Palette className="h-5 w-5" />} />
      <div className="grid grid-cols-3 gap-2 px-5 pt-4" role="radiogroup" aria-label="Theme">
        {opts.map(({ value, label, icon: Icon }) => (
          <button
            key={value}
            role="radio"
            aria-checked={mounted && theme === value}
            onClick={() => setTheme(value)}
            className={cn("flex flex-col items-center gap-1.5 rounded-lg border p-3 text-sm", mounted && theme === value ? "border-accent bg-accent-soft/40 font-medium" : "border-line text-muted hover:text-ink")}
          >
            <Icon className="h-5 w-5" /> {label}
          </button>
        ))}
      </div>
    </Card>
  );
}
