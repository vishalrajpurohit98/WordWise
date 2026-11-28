"use client";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, Database, Download, Eye, EyeOff, KeyRound, RefreshCw, Trash2, Upload, Zap } from "lucide-react";
import { useAIStatus } from "@/store/aiStatus";
import { getExportData, initialData, useStore, type DataState } from "@/store/useStore";
import { PROFILE_INFO } from "@/lib/ai/modelSelection";
import type { AIProfile, ModelInfo } from "@/lib/types";
import { cn, downloadFile } from "@/lib/utils";
import { useSync } from "@/lib/sync/config";
import { AccountCard } from "./AccountCard";
import { useAccount } from "@/lib/account";
import { InstallCard } from "./InstallCard";
import { AppearanceCard, DailyWordsCard } from "@/components/settings/PreferenceCards";
import { ReminderSettings } from "@/components/settings/ReminderSettings";
import { Bell } from "lucide-react";
import { Badge, Button, Card, CardHeader, ConfirmDialog, Input, Label, PageHeader, Select } from "@/components/ui";

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, { ...init, headers: { "Content-Type": "application/json" } }).catch(() => {
    throw new Error("You appear to be offline.");
  });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error(j?.error?.message ?? `Request failed (${r.status}).`);
  return j as T;
}

function ConnectionCard() {
  const { configured, source, masked, refresh, loading } = useAIStatus();
  const setModels = useStore((s) => s.setModels);
  const manualModel = useStore((s) => s.settings.manualModel);
  const [key, setKey] = useState("");
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);
  const signedIn = useAccount((s) => s.status === "signedIn");
  const [confirmRemove, setConfirmRemove] = useState(false);

  const save = async () => {
    setSaving(true);
    setTestResult(null);
    try {
      const r = await api<{ models: ModelInfo[]; recommended: Partial<Record<AIProfile, string>> }>("/api/ai/settings", {
        method: "POST",
        body: JSON.stringify({ apiKey: key }),
      });
      setModels(r.models, r.recommended);
      setKey("");
      await refresh();
      toast.success(`Key validated and saved. ${r.models.length} models available.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save the key.");
    } finally {
      setSaving(false);
    }
  };

  const test = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const r = await api<{ model: string; ms: number }>("/api/ai/test", { method: "POST", body: JSON.stringify({ model: manualModel ?? useStore.getState().settings.recommended.tutor }) });
      setTestResult(`Connection works. ${r.model} replied in ${r.ms} ms.`);
      toast.success("Connection works");
    } catch (e) {
      setTestResult(null);
      toast.error(e instanceof Error ? e.message : "Test failed.");
    } finally {
      setTesting(false);
    }
  };

  const remove = async () => {
    try {
      await api("/api/ai/settings", { method: "DELETE" });
      await refresh();
      setTestResult(null);
      toast.success("Your Groq key was removed");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't remove the key.");
    }
  };

  return (
    <Card className="pb-5">
      <CardHeader title="AI (Groq)" description="Optional. Turns on the AI tutor, sentence checking, interview feedback and new grammar lessons." icon={<KeyRound className="h-5 w-5" />} />
      <div className="space-y-4 px-5 pt-4">
        <div className={cn("flex flex-wrap items-center gap-3 rounded-lg border p-3", configured ? "border-success/30 bg-success/5" : "border-warn/30 bg-warn/5")}>
          <span className={cn("h-2.5 w-2.5 rounded-full", configured ? "bg-success" : "bg-warn")} />
          <div className="flex-1 text-sm">
            {loading ? "Checking…" : configured ? (
              <><span className="font-medium">Connected</span> <span className="text-muted">{masked ? `with key ${masked}` : ""}</span></>
            ) : (
              <><span className="font-medium">Not connected.</span> <span className="text-muted">Daily words, lessons, phrases and revision still work. AI features are off.</span></>
            )}
          </div>
          {configured && (
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" onClick={test} loading={testing}><Zap className="h-3.5 w-3.5" /> Test connection</Button>
              {source === "cookie" && <Button size="sm" variant="ghost" onClick={() => setConfirmRemove(true)}><Trash2 className="h-3.5 w-3.5" /> Remove key</Button>}
            </div>
          )}
        </div>
        {testResult && <p className="flex items-center gap-1.5 text-sm text-success"><CheckCircle2 className="h-4 w-4" /> {testResult}</p>}

        <div>
          <Label htmlFor="groq-key">{configured && source === "cookie" ? "Replace API key" : "Groq API key"}</Label>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Input id="groq-key" type={show ? "text" : "password"} value={key} onChange={(e) => setKey(e.target.value)} placeholder="gsk_…" autoComplete="off" spellCheck={false} className="pr-10" />
              <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:text-ink" aria-label={show ? "Hide key" : "Show key"}>
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <Button onClick={save} loading={saving} disabled={!key.trim()}>Validate and save</Button>
          </div>
          <p className="mt-1.5 text-xs text-muted">Get a free key at <a href="https://console.groq.com/keys" target="_blank" rel="noreferrer" className="text-accent underline">console.groq.com/keys</a>. {signedIn ? "It's saved to your account, so it works on all your devices." : "It's saved in this browser, so you only enter it once on this device."}</p>
        </div>


      </div>
      <ConfirmDialog open={confirmRemove} onClose={() => setConfirmRemove(false)} title="Remove your Groq key?" message="AI features will stop working until you add a key again. Your learning data is not affected." confirmLabel="Remove key" danger onConfirm={remove} />
    </Card>
  );
}

function ModelsCard() {
  const { configured } = useAIStatus();
  const settings = useStore((s) => s.settings);
  const setModels = useStore((s) => s.setModels);
  const setManual = useStore((s) => s.setManualModel);
  const [loading, setLoading] = useState(false);

  const fetchModels = async (force: boolean) => {
    setLoading(true);
    try {
      const r = await api<{ models: ModelInfo[]; recommended: Partial<Record<AIProfile, string>> }>(`/api/ai/models${force ? "?refresh=1" : ""}`);
      setModels(r.models, r.recommended);
      toast.success(`${r.models.length} models loaded`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't load models.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="pb-5">
      <CardHeader
        title="AI model"
        description="WordWise picks the best available model for each task. You can override it."
        icon={<Zap className="h-5 w-5" />}
        action={configured && <Button variant="secondary" size="sm" onClick={() => fetchModels(true)} loading={loading}><RefreshCw className="h-3.5 w-3.5" /> {settings.models.length ? "Refresh list" : "Fetch models"}</Button>}
      />
      <div className="space-y-4 px-5 pt-4">
        {!configured ? (
          <p className="text-sm text-muted">Connect Groq above to see available models.</p>
        ) : !settings.models.length ? (
          <p className="text-sm text-muted">No model list yet. Fetch it to see what's available for your key.</p>
        ) : (
          <>
            <div>
              <Label htmlFor="model-select">Model for all AI features</Label>
              <Select id="model-select" className="w-full" value={settings.manualModel ?? ""} onChange={(e) => { setManual(e.target.value || null); toast.success(e.target.value ? `Using ${e.target.value} for everything` : "Automatic model selection turned on"); }}>
                <option value="">Automatic (recommended for each task)</option>
                {settings.models.map((m) => <option key={m.id} value={m.id}>{m.id}{m.contextWindow ? ` (${Math.round(m.contextWindow / 1000)}k context)` : ""}</option>)}
              </Select>
              {settings.manualModel && <p className="mt-1.5 text-xs text-warn">Manual override is on. If this model becomes unavailable, WordWise switches back to automatic.</p>}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-line text-left text-xs text-muted"><th className="py-2 pr-3 font-medium">Task</th><th className="py-2 pr-3 font-medium">Model in use</th></tr></thead>
                <tbody>
                  {(Object.keys(PROFILE_INFO) as AIProfile[]).map((p) => (
                    <tr key={p} className="border-b border-line last:border-0">
                      <td className="py-2.5 pr-3"><div className="font-medium">{PROFILE_INFO[p].label}</div><div className="text-xs text-muted">{PROFILE_INFO[p].why}</div></td>
                      <td className="py-2.5 pr-3"><code className="rounded bg-subtle px-1.5 py-0.5 text-xs">{settings.manualModel ?? settings.recommended[p] ?? "chosen by server"}</code>{!settings.manualModel && <Badge tone="accent" className="ml-2">Auto</Badge>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <details className="text-sm">
              <summary className="cursor-pointer text-muted">All available text models ({settings.models.length})</summary>
              <ul className="mt-2 grid gap-1 sm:grid-cols-2">
                {settings.models.map((m) => <li key={m.id} className="flex justify-between gap-2 rounded bg-subtle px-2 py-1 text-xs"><span className="truncate">{m.id}</span><span className="text-muted">{m.ownedBy}</span></li>)}
              </ul>
              {settings.modelsFetchedAt && <p className="mt-2 text-xs text-muted">Updated {new Date(settings.modelsFetchedAt).toLocaleString()}</p>}
            </details>
          </>
        )}
      </div>
    </Card>
  );
}

function DataCard() {
  const importData = useStore((s) => s.importData);
  const resetAll = useStore((s) => s.resetAll);
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<Partial<DataState> | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const syncOn = useSync((s) => s.status !== "off");

  const exportJSON = () => {
    const data = getExportData();
    downloadFile(`wordwise-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ app: "wordwise", version: 1, exportedAt: new Date().toISOString(), data }, null, 2), "application/json");
    toast.success("Backup downloaded");
  };

  const onFile = async (f: File) => {
    try {
      const j = JSON.parse(await f.text());
      const data = j?.app === "wordwise" ? j.data : j;
      if (!data || typeof data !== "object" || !("words" in data)) throw new Error();
      const clean: Partial<DataState> = {};
      (Object.keys(initialData) as (keyof DataState)[]).forEach((k) => { if (k in data) (clean as Record<string, unknown>)[k] = data[k]; });
      setPending(clean);
    } catch {
      toast.error("That file isn't a WordWise backup.");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <Card className="pb-5">
      <CardHeader title="Your learning data" description="Stored in this browser. Back it up or move it to another device." icon={<Database className="h-5 w-5" />} />
      <div className="flex flex-wrap gap-2 px-5 pt-4">
        <Button variant="secondary" onClick={exportJSON}><Download className="h-4 w-4" /> Export backup (JSON)</Button>
        <Button variant="secondary" onClick={() => fileRef.current?.click()}><Upload className="h-4 w-4" /> Import backup</Button>
        <Button variant="ghost" className="text-danger hover:text-danger" onClick={() => setConfirmReset(true)}><Trash2 className="h-4 w-4" /> Delete all data</Button>
        <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
      </div>
      <p className="px-5 pt-3 text-xs text-muted">Vocabulary can also be exported as CSV from the Vocabulary Library. Your Groq key is not included in exports.</p>
      <ConfirmDialog
        open={!!pending}
        onClose={() => setPending(null)}
        title="Replace your data with this backup?"
        message={`Your current data will be replaced by the backup (${Object.keys(pending?.words ?? {}).length} words, ${(pending?.activity ?? []).length} activities). Export a backup first if you want to keep it.`}
        confirmLabel="Import backup"
        onConfirm={() => { if (pending) { importData(pending); toast.success("Backup imported"); } }}
      />
      <ConfirmDialog open={confirmReset} onClose={() => setConfirmReset(false)} title="Delete all learning data?" message={`Every word, lesson, chat, revision and progress record in this browser will be permanently deleted.${syncOn ? " You're signed in, so your account's cloud copy will be cleared too." : ""}`} confirmLabel="Delete everything" danger onConfirm={() => { resetAll(); toast.success("All learning data deleted"); }} />
    </Card>
  );
}

export default function SettingsPage() {
  return (
    <div className="max-w-3xl space-y-5">
      <PageHeader title="Settings" description="Your account, daily words, reminders, AI and data." />
      <AccountCard />
      <DailyWordsCard />
      <Card className="pb-5">
        <CardHeader title="Reminders" description="Get a nudge at the same time every day." icon={<Bell className="h-5 w-5" />} />
        <div className="px-5 pt-4"><ReminderSettings /></div>
      </Card>
      <ConnectionCard />
      <ModelsCard />
      <InstallCard />
      <AppearanceCard />
      <DataCard />
    </div>
  );
}
