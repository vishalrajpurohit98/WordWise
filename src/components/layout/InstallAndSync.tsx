"use client";
import { useState } from "react";
import { Cloud, CloudOff, Download, Loader2, Share, SquarePlus } from "lucide-react";
import Link from "@/lib/router/Link";
import { promptInstall, usePWA } from "@/lib/pwa";
import { useSync } from "@/lib/sync/config";
import { cn } from "@/lib/utils";
import { Button, Dialog } from "@/components/ui";

export function IOSInstallSteps() {
  return (
    <ol className="space-y-3 text-sm">
      <li className="flex gap-3"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent-soft text-xs font-semibold">1</span><span>Tap the <Share className="inline h-4 w-4" aria-label="Share" /> Share button in Safari's toolbar.</span></li>
      <li className="flex gap-3"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent-soft text-xs font-semibold">2</span><span>Scroll down and tap <span className="font-medium"><SquarePlus className="inline h-4 w-4" /> Add to Home Screen</span>.</span></li>
      <li className="flex gap-3"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent-soft text-xs font-semibold">3</span><span>Tap <span className="font-medium">Add</span>. WordWise opens full screen from your home screen.</span></li>
    </ol>
  );
}

/** Top-bar button: shown only when the browser can install the app. */
export function InstallButton() {
  const { canPrompt, installed, ios } = usePWA();
  const [iosOpen, setIosOpen] = useState(false);
  if (installed || (!canPrompt && !ios)) return null;
  return (
    <>
      <Button size="sm" variant="soft" onClick={() => (canPrompt ? promptInstall() : setIosOpen(true))} aria-label="Install WordWise app">
        <Download className="h-4 w-4" /> <span className="hidden sm:inline">Install app</span>
      </Button>
      <Dialog open={iosOpen} onClose={() => setIosOpen(false)} title="Install WordWise on iPhone or iPad">
        <IOSInstallSteps />
      </Dialog>
    </>
  );
}

export function SyncIndicator() {
  const { status, error, lastSyncedAt } = useSync();
  if (status === "off") return null;
  const label =
    status === "synced" ? `Synced${lastSyncedAt ? ` at ${new Date(lastSyncedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : ""}`
    : status === "syncing" || status === "connecting" ? "Syncing…"
    : status === "offline" ? "Offline: changes will sync later"
    : error ?? "Sync problem";
  const Icon = status === "syncing" || status === "connecting" ? Loader2 : status === "error" || status === "offline" ? CloudOff : Cloud;
  return (
    <Link href="/settings" title={label} aria-label={`Cloud sync: ${label}`} className={cn("grid h-9 w-9 place-items-center rounded-lg hover:bg-subtle", status === "error" ? "text-danger" : status === "offline" ? "text-warn" : "text-muted")}>
      <Icon className={cn("h-[18px] w-[18px]", Icon === Loader2 && "animate-spin")} />
    </Link>
  );
}
