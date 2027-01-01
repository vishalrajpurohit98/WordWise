"use client";
import { useState } from "react";
import { toast } from "sonner";
import { RefreshCw, UserRound } from "lucide-react";
import { signInWithGoogle, syncNow, useAccount } from "@/lib/account";
import { activeConfig, builtInConfig, parseFirebaseConfig, saveConfig, savedConfig, useSync } from "@/lib/sync/config";
import { cn } from "@/lib/utils";
import { Button, Card, CardHeader, Label, Textarea } from "@/components/ui";
import { Avatar, SignOutDialog } from "@/components/layout/AccountGate";

export function AccountCard() {
  const { status, user, error: accountError } = useAccount();
  const sync = useSync();
  const [configText, setConfigText] = useState("");
  const [signOut, setSignOut] = useState(false);
  const config = activeConfig();

  const save = () => {
    try {
      const cfg = parseFirebaseConfig(configText);
      saveConfig(cfg);
      toast.success(`Firebase project "${cfg.projectId}" saved. Reloading…`);
      setTimeout(() => location.reload(), 600);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't read that config.");
    }
  };

  return (
    <Card className="pb-5">
      <CardHeader title="Account and cloud sync" description="Sign in with Google to keep your progress private to you and synced across your devices." icon={<UserRound className="h-5 w-5" />} />
      <div className="space-y-4 px-5 pt-4">
        {!config ? (
          <div>
            <p className="mb-3 text-sm text-muted">To turn on Google sign-in, connect your Firebase project. The README explains how to create one (it's free).</p>
            <Label htmlFor="fb-config">Firebase config</Label>
            <Textarea id="fb-config" rows={6} value={configText} onChange={(e) => setConfigText(e.target.value)} placeholder={'const firebaseConfig = {\n  apiKey: "…",\n  authDomain: "…",\n  projectId: "…",\n  appId: "…"\n};'} className="font-mono text-xs" />
            <p className="mt-1.5 text-xs text-muted">Firebase console → Project settings → Your apps → Web app → SDK setup and configuration.</p>
            <Button className="mt-2" onClick={save} disabled={!configText.trim()}>Save config</Button>
            {accountError && <p className="mt-2 text-sm text-danger">{accountError}</p>}
          </div>
        ) : status === "signedIn" && user ? (
          <>
            <div className="flex items-center gap-3">
              <Avatar user={user} size={44} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{user.name}</div>
                <div className="truncate text-sm text-muted">{user.email}</div>
              </div>
              <Button variant="secondary" size="sm" onClick={() => setSignOut(true)}>Sign out</Button>
            </div>
            <div className={cn("flex flex-wrap items-center gap-3 rounded-lg border p-3", sync.status === "error" ? "border-danger/30 bg-danger/5" : "border-success/30 bg-success/5")}>
              <span className={cn("h-2.5 w-2.5 rounded-full", sync.status === "error" ? "bg-danger" : sync.status === "offline" ? "bg-warn" : "bg-success")} />
              <div className="flex-1 text-sm">
                {sync.status === "error" ? <span className="text-danger">{sync.error}</span>
                  : sync.status === "offline" ? "Offline. Changes will upload when you're back online."
                  : sync.status === "synced" ? <>Synced{sync.lastSyncedAt ? ` at ${new Date(sync.lastSyncedAt).toLocaleTimeString()}` : ""}. Changes upload automatically.</>
                  : "Syncing…"}
              </div>
              <Button size="sm" variant="secondary" onClick={() => syncNow().then((ok) => (ok ? toast.success("Synced") : toast.error("Couldn't sync right now. Your changes are safe on this device and will upload when the connection is back.")))}><RefreshCw className="h-3.5 w-3.5" /> Sync now</Button>
            </div>
            <p className="text-xs text-muted">Your words, lessons, chats, progress and Groq key are saved to your account. Only you can see them.</p>
          </>
        ) : (
          <>
            <p className="text-sm text-muted">You're using WordWise without an account, so progress stays in this browser only.</p>
            <Button onClick={signInWithGoogle}>Sign in with Google</Button>
          </>
        )}
        {config && status !== "signedIn" && (
          <p className="text-xs text-muted">
            Firebase project: <span className="font-medium text-ink">{config.projectId}</span>
            {builtInConfig() && !savedConfig() ? " (built into this site)" : ""}
            {savedConfig() && <button className="ml-2 text-accent hover:underline" onClick={() => { saveConfig(null); location.reload(); }}>Remove</button>}
          </p>
        )}
      </div>
      <SignOutDialog open={signOut} onClose={() => setSignOut(false)} />
    </Card>
  );
}
