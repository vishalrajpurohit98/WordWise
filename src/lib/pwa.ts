"use client";
import { create } from "zustand";
import { toast } from "sonner";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const isStandalone = () =>
  typeof window !== "undefined" &&
  (window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true);

const isIOS = () => typeof navigator !== "undefined" && /iphone|ipad|ipod/i.test(navigator.userAgent) && !/crios|fxios/i.test(navigator.userAgent);

declare const __DEV__: boolean;
let deferred: BeforeInstallPromptEvent | null = null;

export const usePWA = create<{ canPrompt: boolean; installed: boolean; ios: boolean }>(() => ({
  canPrompt: false,
  installed: false,
  ios: false,
}));

export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false;
  await deferred.prompt();
  const { outcome } = await deferred.userChoice;
  deferred = null;
  usePWA.setState({ canPrompt: false });
  return outcome === "accepted";
}

export function initPWA() {
  usePWA.setState({ installed: isStandalone(), ios: isIOS() && !isStandalone() });

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as BeforeInstallPromptEvent;
    usePWA.setState({ canPrompt: true });
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    usePWA.setState({ canPrompt: false, installed: true });
    toast.success("WordWise is installed. Open it from your home screen or app list.");
  });

  // Service worker: offline support + update notice. Needs https or localhost.
  if (__DEV__ || !("serviceWorker" in navigator) || !window.isSecureContext) return;
  window.addEventListener("load", async () => {
    try {
      const reg = await navigator.serviceWorker.register("./sw.js");
      const offerUpdate = (w: ServiceWorker) =>
        toast("A new version of WordWise is ready.", {
          duration: Infinity,
          action: { label: "Update", onClick: () => w.postMessage("SKIP_WAITING") },
        });
      if (reg.waiting && navigator.serviceWorker.controller) offerUpdate(reg.waiting);
      reg.addEventListener("updatefound", () => {
        const w = reg.installing;
        w?.addEventListener("statechange", () => {
          if (w.state === "installed" && navigator.serviceWorker.controller) offerUpdate(w);
        });
      });
      let reloading = false;
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (!reloading) {
          reloading = true;
          location.reload();
        }
      });
    } catch {
      /* offline support unavailable; the app still works */
    }
  });
}
