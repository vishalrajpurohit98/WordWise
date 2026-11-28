/**
 * Account controller: Google sign-in through Firebase, switching to the signed-in
 * user's own data, and starting cloud sync. Firebase code is loaded only when configured.
 */
import { create } from "zustand";
import { toast } from "sonner";
import { activeConfig } from "@/lib/sync/config";
import type { AccountUser } from "@/lib/sync/firebase";
import { accountHooks, dataKey, emitAccountChanged, getNamespace, groqKeyName, setNamespace, syncMetaKey } from "@/lib/namespace";
import { hasLearningData, pickData, switchDataNamespace, useStore } from "@/store/useStore";

export type { AccountUser };
export type AccountStatus = "loading" | "disabled" | "signedOut" | "guest" | "askImport" | "signedIn";

export const useAccount = create<{ status: AccountStatus; user: AccountUser | null; error: string | null }>(() => ({
  status: "loading",
  user: null,
  error: null,
}));

const fb = () => import("@/lib/sync/firebase");
const GUEST_FLAG = "ww-guest";
let currentUid: string | null = null;
let removeLocalFor: string | null = null;

export async function bootAccount() {
  const config = activeConfig();
  if (!config) {
    useAccount.setState({ status: "disabled", user: null, error: null });
    return;
  }
  try {
    const m = await fb();
    await m.initFirebase(config);
    accountHooks.onGroqKeyChange = (key) => {
      if (currentUid) m.saveGroqKey(currentUid, key).catch(() => {});
    };
    m.watchAuth((u) => {
      handleUser(u).catch((e) => useAccount.setState({ error: e instanceof Error ? e.message : String(e) }));
    });
  } catch (e) {
    // Firebase couldn't start (bad config, offline on first load): keep the app usable.
    useAccount.setState({ status: "disabled", error: e instanceof Error ? e.message : "Firebase couldn't start." });
  }
}

async function handleUser(u: AccountUser | null) {
  const m = await fb();
  if (!u) {
    await m.stopSync();
    const leaving = currentUid;
    currentUid = null;
    if (getNamespace() !== "guest") {
      setNamespace("guest");
      await switchDataNamespace(dataKey("guest"));
      emitAccountChanged();
    }
    if (leaving && removeLocalFor === leaving) {
      [dataKey(leaving), groqKeyName(leaving), syncMetaKey(leaving)].forEach((k) => localStorage.removeItem(k));
      removeLocalFor = null;
    }
    useAccount.setState({ status: localStorage.getItem(GUEST_FLAG) === "1" ? "guest" : "signedOut", user: null });
    return;
  }
  if (currentUid === u.uid) return;
  currentUid = u.uid;
  localStorage.removeItem(GUEST_FLAG);
  useAccount.setState({ status: "loading", user: u });

  // Read guest data before switching away from it.
  let guest: Record<string, unknown> | null = null;
  try {
    guest = JSON.parse(localStorage.getItem(dataKey("guest")) || "null")?.state ?? null;
  } catch {}

  setNamespace(u.uid);
  await switchDataNamespace(dataKey(u.uid));

  // The Groq key follows the account: download it, or upload this device's key.
  try {
    const cloudKey = await m.loadGroqKey(u.uid);
    const localKey = localStorage.getItem(groqKeyName());
    if (cloudKey && !localKey) localStorage.setItem(groqKeyName(), cloudKey);
    else if (!cloudKey && localKey) await m.saveGroqKey(u.uid, localKey);
  } catch {}
  emitAccountChanged();
  m.saveProfile(u).catch(() => {});

  // First sign-in with guest progress on this device: offer to bring it along.
  if (!hasLearningData(useStore.getState()) && guest && hasLearningData(guest)) {
    const empty = await m.remoteIsEmpty(u.uid).catch(() => false);
    if (empty) {
      pendingGuest = guest;
      useAccount.setState({ status: "askImport", user: u });
      return;
    }
  }
  await finishSignIn(u);
}

let pendingGuest: Record<string, unknown> | null = null;

export async function resolveGuestImport(copy: boolean) {
  const u = useAccount.getState().user;
  if (!u) return;
  if (copy && pendingGuest) {
    useStore.setState(pickData(pendingGuest));
    // Bring the guest's Groq key along too, if the account doesn't have one.
    const guestKey = localStorage.getItem(groqKeyName("guest"));
    if (guestKey && !localStorage.getItem(groqKeyName())) {
      localStorage.setItem(groqKeyName(), guestKey);
      accountHooks.onGroqKeyChange?.(guestKey);
      emitAccountChanged();
    }
  }
  pendingGuest = null;
  await finishSignIn(u);
  if (copy) toast.success("Your progress was added to your account");
}

async function finishSignIn(u: AccountUser) {
  useAccount.setState({ status: "signedIn", user: u, error: null });
  const m = await fb();
  await m.startSync(u.uid);
}

export async function signInWithGoogle() {
  try {
    const m = await fb();
    await m.signInWithGoogle();
  } catch (e) {
    const m = await fb();
    const msg = m.authErrorMessage(e);
    if (msg) toast.error(msg, { duration: 10000 });
  }
}

export async function signOutAccount(removeLocalData: boolean) {
  const m = await fb();
  await m.pushChanges().catch(() => {});
  removeLocalFor = removeLocalData ? currentUid : null;
  localStorage.removeItem(GUEST_FLAG);
  await m.signOutUser();
}

export function continueAsGuest() {
  localStorage.setItem(GUEST_FLAG, "1");
  useAccount.setState({ status: "guest" });
}

export async function syncNow() {
  await (await fb()).pushChanges();
}
