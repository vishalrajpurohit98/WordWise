/**
 * Firebase: Google sign-in and per-user cloud sync. Loaded on demand only when
 * a Firebase config exists.
 *
 * Firestore layout (each user can only access their own branch, see firestore.rules):
 *   users/{uid}                     profile: name, email, photo, lastLoginAt
 *   users/{uid}/sections/{section}  learning data: { json, device, clientAt, updatedAt }
 *   users/{uid}/private/settings    { groqKey }
 */
import { initializeApp, type FirebaseApp } from "firebase/app";
import {
  connectAuthEmulator,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type Auth,
} from "firebase/auth";
import { connectFirestoreEmulator, deleteField, doc, getDoc, getFirestore, onSnapshot, serverTimestamp, setDoc, type Firestore } from "firebase/firestore";
import { initialData, pickData, useStore, type DataState } from "@/store/useStore";
import { syncMetaKey } from "@/lib/namespace";
import { isStale } from "@/lib/chatArchive";
import { byteSize } from "@/lib/utils";
import { deviceId, SECTIONS, useSync, type FirebaseWebConfig } from "./config";

export interface AccountUser {
  uid: string;
  name: string;
  email: string;
  photo: string | null;
}

const MAX_BYTES = 950_000;
let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;

// ---------- Setup & auth ----------

export async function initFirebase(config: FirebaseWebConfig) {
  if (app) return;
  app = initializeApp(config, "wordwise");
  auth = getAuth(app);
  db = getFirestore(app);
  // Developer testing only: use the local Firebase emulators.
  if (localStorage.getItem("ww-firebase-emulator")) {
    connectAuthEmulator(auth, "http://localhost:9099", { disableWarnings: true });
    connectFirestoreEmulator(db, "localhost", 8080);
  }
  getRedirectResult(auth).catch(() => {});
}

export function watchAuth(cb: (u: AccountUser | null) => void) {
  return onAuthStateChanged(auth!, (u) =>
    cb(u ? { uid: u.uid, name: u.displayName || u.email || "WordWise user", email: u.email || "", photo: u.photoURL } : null)
  );
}

export function authErrorMessage(e: unknown): string | null {
  const code = (e as { code?: string })?.code ?? "";
  if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") return null;
  if (code === "auth/unauthorized-domain")
    return `This site (${location.hostname}) isn't allowed to sign in yet. In Firebase, open Authentication → Settings → Authorized domains and add it.`;
  if (code === "auth/operation-not-allowed") return "Google sign-in isn't turned on. In Firebase, open Authentication → Sign-in method and enable Google.";
  if (code === "auth/network-request-failed") return "You're offline. Connect to the internet to sign in.";
  if (code.includes("api-key")) return "The Firebase config's apiKey is invalid.";
  return e instanceof Error ? e.message : "Sign-in failed. Try again.";
}

export async function signInWithGoogle() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  try {
    await signInWithPopup(auth!, provider);
  } catch (e) {
    const code = (e as { code?: string })?.code ?? "";
    // Some browsers and installed apps block pop-ups: fall back to a full-page redirect.
    if (code === "auth/popup-blocked" || code === "auth/operation-not-supported-in-this-environment") await signInWithRedirect(auth!, provider);
    else throw e;
  }
}

export async function signOutUser() {
  await signOut(auth!);
}

export async function saveProfile(u: AccountUser) {
  await setDoc(doc(db!, "users", u.uid), { name: u.name, email: u.email, photo: u.photo, lastLoginAt: serverTimestamp() }, { merge: true });
}

/** The account's Groq key and when it was last set or removed (0 = never recorded). */
export async function loadGroqKey(uid: string): Promise<{ key: string | null; at: number }> {
  const snap = await getDoc(doc(db!, "users", uid, "private", "settings"));
  const d = snap.data();
  const k = d?.groqKey;
  return { key: typeof k === "string" && k ? k : null, at: typeof d?.groqKeyAt === "number" ? d.groqKeyAt : 0 };
}

export async function saveGroqKey(uid: string, key: string | null, at = Date.now()) {
  await setDoc(doc(db!, "users", uid, "private", "settings"), { groqKey: key ?? deleteField(), groqKeyAt: at }, { merge: true });
}

export async function remoteIsEmpty(uid: string) {
  const snaps = await Promise.all(Object.keys(SECTIONS).map((s) => getDoc(doc(db!, "users", uid, "sections", s))));
  return snaps.every((s) => !s.exists());
}

// ---------- Sync ----------

/** Fast string hash (cyrb53) to detect changes without storing whole copies. */
function hash(str: string) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

type Meta = Record<string, { synced?: string; localAt?: number }>;
const NAMES = Object.keys(SECTIONS);
const RETRY_MS = 30_000;
let uid = "";
let meta: Meta = {};
let unsubs: (() => void)[] = []; // removed when sync stops
let liveUnsubs: (() => void)[] = []; // cloud listeners, attached once connected
let timer: ReturnType<typeof setTimeout> | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let session = 0; // changes whenever sync starts or stops, so stale async work can bail out
let connected = false; // the first comparison with the cloud has finished
let connecting = false;
let tracking = false; // local edits are being time-stamped

const sectionJson = (s: string, state: Partial<DataState> = useStore.getState()) =>
  JSON.stringify(Object.fromEntries(SECTIONS[s].map((k) => [k, state[k]])));
const emptyJson: Record<string, string> = Object.fromEntries(NAMES.map((s) => [s, sectionJson(s, initialData)]));
const saveMeta = () => {
  try {
    localStorage.setItem(syncMetaKey(uid), JSON.stringify(meta));
  } catch {
    /* storage full: sync still works from memory for this session */
  }
};

function friendly(e: unknown): string {
  const c = (e as { code?: string })?.code ?? "";
  if (c.includes("permission-denied")) return "Firebase refused access. Check that your Firestore rules match firestore.rules in the README.";
  if (c.includes("not-found")) return "No Firestore database was found. Create one in the Firebase console (Build → Firestore Database).";
  if (c.includes("unavailable")) return "You're offline. Changes will sync when you're back online.";
  return e instanceof Error ? e.message : "Cloud sync failed.";
}

function setStatus(status: ReturnType<typeof useSync.getState>["status"], error: string | null = null) {
  useSync.setState({ status, error, ...(status === "synced" ? { lastSyncedAt: new Date().toISOString() } : {}) });
}

async function upload(s: string, json: string) {
  if (byteSize(json) > MAX_BYTES) throw new Error(`Your ${s} data is too large to sync (over 1 MB). Delete some old chats, or export a backup and start fresh.`);
  const h = hash(json);
  const target = uid;
  await setDoc(doc(db!, "users", target, "sections", s), { json, device: deviceId(), clientAt: Date.now(), updatedAt: serverTimestamp() });
  if (uid !== target) return; // signed out or switched account while uploading
  meta[s] = { ...meta[s], synced: h };
  saveMeta();
}

function apply(s: string, json: string) {
  let data: Partial<DataState>;
  try {
    const parsed = JSON.parse(json);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return;
    data = pickData(parsed);
  } catch {
    return; // ignore a corrupt section
  }
  meta[s] = { synced: hash(json), localAt: 0 }; // set first, so applying isn't seen as a local change
  saveMeta();
  if (data.conversations) {
    // Another device archived (or removed) old chats. Keep this device's copies in its own archive.
    const local = useStore.getState();
    const gone = Object.values(local.conversations).filter((c) => !(c.id in data.conversations!) && c.messages.length && isStale(c));
    if (gone.length) data = { ...data, archivedChats: { ...local.archivedChats, ...Object.fromEntries(gone.map((c) => [c.id, c])) } };
  }
  useStore.setState(data);
}

/** A section differs from the last copy known to be in the cloud. */
function isPending(s: string, state: Partial<DataState> = useStore.getState()) {
  const json = sectionJson(s, state);
  const base = meta[s]?.synced;
  return base === undefined ? json !== emptyJson[s] : hash(json) !== base;
}

/** True when this device has changes that haven't reached the cloud yet. */
export function hasUnsyncedChanges() {
  return !!uid && NAMES.some((s) => isPending(s));
}

/** Uploads local changes. Resolves to true when everything is in the cloud. */
export async function pushChanges(): Promise<boolean> {
  if (!uid || !db) return true;
  if (!connected) {
    // The first comparison with the cloud hasn't happened (e.g. the app started offline).
    await connect();
    return connected && !hasUnsyncedChanges();
  }
  const state = useStore.getState();
  const changed = NAMES.filter((s) => hash(sectionJson(s, state)) !== meta[s]?.synced);
  if (!changed.length) {
    setStatus("synced");
    return true;
  }
  setStatus("syncing");
  try {
    await Promise.all(changed.map((s) => upload(s, sectionJson(s, state))));
    setStatus("synced");
    return !hasUnsyncedChanges();
  } catch (e) {
    setStatus(navigator.onLine ? "error" : "offline", friendly(e));
    return false;
  }
}

function scheduleRetry(mine: number) {
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = setTimeout(() => {
    retryTimer = null;
    if (mine === session && !connected) connect();
  }, RETRY_MS);
}

/**
 * Compare this device with the cloud and start listening for changes. For each section,
 * whichever side changed since the last sync wins; if both changed (e.g. offline edits on
 * two devices), the newer one wins. Safe to call again: it retries until it succeeds.
 */
async function connect() {
  if (!uid || !db || connected || connecting) return;
  const mine = session;
  connecting = true;
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
  try {
    const snaps = await Promise.all(NAMES.map((s) => getDoc(doc(db!, "users", uid, "sections", s))));
    if (mine !== session) return;
    const state = useStore.getState();
    for (let i = 0; i < NAMES.length; i++) {
      const s = NAMES[i];
      const remote = snaps[i].data() as { json?: string; clientAt?: number } | undefined;
      const local = sectionJson(s, state);
      const lh = hash(local);
      const base = meta[s]?.synced;
      const localChanged = base === undefined ? local !== emptyJson[s] : lh !== base;
      if (!remote?.json) continue; // nothing in the cloud: pushChanges uploads it
      const rh = hash(remote.json);
      if (rh === lh) {
        meta[s] = { synced: rh };
        continue;
      }
      const remoteChanged = rh !== base;
      if (!localChanged || (remoteChanged && (remote.clientAt ?? 0) > (meta[s]?.localAt ?? 0))) apply(s, remote.json);
    }
    saveMeta();
    connected = true;
    tracking = true;

    for (const s of NAMES) {
      liveUnsubs.push(
        onSnapshot(
          doc(db!, "users", uid, "sections", s),
          (snap) => {
            const d = snap.data() as { json?: string; device?: string; clientAt?: number } | undefined;
            if (!d?.json || snap.metadata.hasPendingWrites || d.device === deviceId()) return;
            if (hash(d.json) === meta[s]?.synced) return;
            const localPending = hash(sectionJson(s)) !== meta[s]?.synced;
            if (localPending && (meta[s]?.localAt ?? 0) > (d.clientAt ?? 0)) return; // our newer change will upload
            apply(s, d.json);
            setStatus("synced");
          },
          (e) => setStatus("error", friendly(e))
        )
      );
    }
    connecting = false;
    await pushChanges();
  } catch (e) {
    if (mine !== session) return;
    // Couldn't reach the cloud. Keep working locally, time-stamp edits from now on, and try again.
    tracking = true;
    setStatus(navigator.onLine ? "error" : "offline", friendly(e));
    scheduleRetry(mine);
  } finally {
    if (mine === session) connecting = false;
  }
}

/** Start syncing the signed-in user's data. Works when the app starts offline too. */
export async function startSync(userId: string) {
  await stopSync();
  uid = userId;
  try {
    meta = JSON.parse(localStorage.getItem(syncMetaKey(uid)) || "{}") || {};
  } catch {
    meta = {};
  }
  setStatus("connecting");

  // Listen for local edits straight away, so they're kept and uploaded even if the first
  // connection fails. Until the first attempt has finished, edits aren't time-stamped:
  // the automatic "today's word" must not beat newer progress that is waiting in the cloud.
  unsubs.push(
    useStore.subscribe((state, prev) => {
      if (!tracking) return;
      let dirty = false;
      for (const s of NAMES) {
        if (!SECTIONS[s].some((k) => state[k] !== prev[k])) continue; // this section didn't change
        if (hash(sectionJson(s, state)) !== meta[s]?.synced) {
          meta[s] = { ...meta[s], localAt: Date.now() };
          dirty = true;
        }
      }
      if (!dirty) return;
      saveMeta();
      if (!connected) return; // uploaded as soon as the cloud can be reached
      if (timer) clearTimeout(timer);
      timer = setTimeout(pushChanges, 1500);
    })
  );
  const online = () => void pushChanges();
  window.addEventListener("online", online);
  unsubs.push(() => window.removeEventListener("online", online));

  await connect();
}

export async function stopSync() {
  session++;
  [...unsubs, ...liveUnsubs].forEach((u) => u());
  unsubs = [];
  liveUnsubs = [];
  if (timer) clearTimeout(timer);
  if (retryTimer) clearTimeout(retryTimer);
  timer = null;
  retryTimer = null;
  connected = false;
  connecting = false;
  tracking = false;
  uid = "";
  meta = {};
  setStatus("off");
}
