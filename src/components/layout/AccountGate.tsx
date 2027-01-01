"use client";
import { useEffect, useRef, useState } from "react";
import { LogIn, LogOut, Settings, UserRound } from "lucide-react";
import Link from "@/lib/router/Link";
import { continueAsGuest, resolveGuestImport, signInWithGoogle, signOutAccount, useAccount, type AccountUser } from "@/lib/account";
import { useSync } from "@/lib/sync/config";
import { cn } from "@/lib/utils";
import { Button, Dialog, Skeleton } from "@/components/ui";

function Avatar({ user, size = 32 }: { user: AccountUser; size?: number }) {
  const [broken, setBroken] = useState(false);
  const initial = (user.name || user.email || "?").trim()[0]?.toUpperCase();
  if (user.photo && !broken)
    return <img src={user.photo} alt="" width={size} height={size} referrerPolicy="no-referrer" onError={() => setBroken(true)} className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />;
  return (
    <span className="grid shrink-0 place-items-center rounded-full bg-primary text-sm font-semibold text-primary-fg" style={{ width: size, height: size }}>
      {initial}
    </span>
  );
}

function SignInScreen() {
  const [busy, setBusy] = useState(false);
  return (
    <main className="flex min-h-screen items-center justify-center bg-bg px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-2.5">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary text-lg font-bold text-primary-fg">W</span>
          <span className="text-xl font-semibold tracking-tight">WordWise</span>
        </div>
        <h1 className="mt-10 text-5xl font-bold tracking-tight text-primary dark:text-ink">clarify</h1>
        <p className="mt-1 text-sm text-muted">KLAIR-uh-fy · verb</p>
        <p className="mt-3 text-lg leading-snug">To make something easier to understand.</p>
        <p className="mt-8 text-[15px] text-muted">Learn one useful English word a day, with grammar lessons, workplace phrases and an AI tutor.</p>
        <div className="mt-6 space-y-2.5">
          <Button size="lg" className="w-full" loading={busy} onClick={async () => { setBusy(true); await signInWithGoogle(); setBusy(false); }}>
            <LogIn className="h-5 w-5" /> Continue with Google
          </Button>
          <Button size="lg" variant="ghost" className="w-full" onClick={continueAsGuest}>Use without an account</Button>
        </div>
        <p className="mt-6 text-xs leading-relaxed text-muted">
          Signing in keeps your progress private to your Google account and syncs it across your devices. Without an account, progress stays in this browser only.
        </p>
      </div>
    </main>
  );
}

function ImportDialog() {
  const [busy, setBusy] = useState(false);
  const run = async (copy: boolean) => {
    setBusy(true);
    await resolveGuestImport(copy);
    setBusy(false);
  };
  return (
    <Dialog open onClose={() => run(false)} title="Bring your progress into your account?">
      <p className="text-sm text-muted">This browser has progress from using WordWise without an account. You can add it to your new account so it syncs to your other devices.</p>
      <div className="mt-5 grid gap-2">
        <Button onClick={() => run(true)} loading={busy}>Add it to my account</Button>
        <Button variant="secondary" onClick={() => run(false)} disabled={busy}>Start fresh</Button>
      </div>
    </Dialog>
  );
}

export function SignOutDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [remove, setRemove] = useState(false);
  const [busy, setBusy] = useState(false);
  const [unsynced, setUnsynced] = useState(false);
  const close = () => { setUnsynced(false); onClose(); };
  const run = async (force = false) => {
    setBusy(true);
    const done = await signOutAccount(remove, force);
    setBusy(false);
    if (done) close();
    else setUnsynced(true); // the latest changes aren't in the account yet: don't delete them silently
  };
  return (
    <Dialog open={open} onClose={close} title="Sign out of WordWise?">
      <p className="text-sm text-muted">Your progress is saved in your account. Sign in again on any device to continue.</p>
      <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-lg border border-line p-3 text-sm">
        <input type="checkbox" checked={remove} onChange={(e) => { setRemove(e.target.checked); setUnsynced(false); }} className="mt-0.5 h-4 w-4 accent-[rgb(var(--accent))]" />
        <span><span className="font-medium">Also remove my data from this browser</span><span className="block text-xs text-muted">Recommended on shared or public computers.</span></span>
      </label>
      {unsynced && (
        <p role="alert" className="mt-3 rounded-lg border border-danger/30 bg-danger/5 p-3 text-sm text-danger">
          Your latest changes couldn't be uploaded to your account, so nothing was removed. Connect to the internet and try again. If you sign out and remove the data now, those changes will be lost.
        </p>
      )}
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={close}>Cancel</Button>
        {unsynced && <Button variant="ghost" className="text-danger hover:text-danger" disabled={busy} onClick={() => run(true)}>Sign out and lose changes</Button>}
        <Button loading={busy} onClick={() => run()}>{unsynced ? "Try again" : "Sign out"}</Button>
      </div>
    </Dialog>
  );
}

/** Top-bar account button: avatar menu when signed in, "Sign in" for guests. */
export function AccountMenu() {
  const { status, user } = useAccount();
  const sync = useSync();
  const [open, setOpen] = useState(false);
  const [signOut, setSignOut] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  if (status === "guest")
    return (
      <Button size="sm" variant="secondary" onClick={signInWithGoogle}>
        <UserRound className="h-4 w-4" /> <span className="hidden sm:inline">Sign in</span>
      </Button>
    );
  if (status !== "signedIn" || !user) return null;

  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} className="rounded-full ring-offset-2 ring-offset-bg hover:ring-2 hover:ring-line" aria-label={`Account: ${user.name}`} aria-expanded={open}>
        <Avatar user={user} />
      </button>
      {open && (
        <div className="absolute right-0 top-11 z-50 w-72 rounded-xl border border-line bg-surface p-2 shadow-pop">
          <div className="flex items-center gap-3 p-2">
            <Avatar user={user} size={40} />
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold">{user.name}</div>
              <div className="truncate text-xs text-muted">{user.email}</div>
            </div>
          </div>
          <div className={cn("mx-2 mb-1 rounded-md px-2 py-1.5 text-xs", sync.status === "error" ? "bg-danger/10 text-danger" : "bg-subtle text-muted")}>
            {sync.status === "synced" ? "Progress synced to your account" : sync.status === "error" ? sync.error : sync.status === "offline" ? "Offline: changes will sync later" : "Syncing…"}
          </div>
          <Link href="/settings" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-lg px-2 py-2 text-sm hover:bg-subtle"><Settings className="h-4 w-4" /> Settings</Link>
          <button onClick={() => { setOpen(false); setSignOut(true); }} className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm hover:bg-subtle"><LogOut className="h-4 w-4" /> Sign out</button>
        </div>
      )}
      <SignOutDialog open={signOut} onClose={() => setSignOut(false)} />
    </div>
  );
}

export { Avatar };

/** Shows the sign-in screen until the person signs in or chooses guest mode. */
export function AccountGate({ children }: { children: React.ReactNode }) {
  const { status } = useAccount();
  if (status === "loading")
    return (
      <div className="flex min-h-screen items-center justify-center" aria-busy="true" aria-label="Loading">
        <div className="w-64 space-y-3"><Skeleton className="h-10 w-10 rounded-xl" /><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-2/3" /></div>
      </div>
    );
  if (status === "signedOut") return <SignInScreen />;
  return (
    <>
      {children}
      {status === "askImport" && <ImportDialog />}
    </>
  );
}
