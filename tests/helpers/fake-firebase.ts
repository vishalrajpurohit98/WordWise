// A tiny in-memory stand-in for the Firebase SDK (app, auth and Firestore), used only by the tests.
export const net = { online: true };
export const docs = new Map<string, any>();
export const writes: string[] = [];
const listeners = new Map<string, Set<(s: any) => void>>();
let authCb: ((u: any) => void) | null = null;
const DEL = { __del: true };
const snap = (path: string) => ({ exists: () => docs.has(path), data: () => docs.get(path), metadata: { hasPendingWrites: false } });
const offline = () => Object.assign(new Error("client is offline"), { code: "unavailable" });
// app
export const initializeApp = () => ({});
// auth
export const getAuth = () => ({});
export const connectAuthEmulator = () => {};
export const getRedirectResult = async () => null;
export class GoogleAuthProvider { setCustomParameters() {} }
export const onAuthStateChanged = (_a: any, cb: any) => { authCb = cb; return () => {}; };
export const signInWithPopup = async () => {};
export const signInWithRedirect = async () => {};
export const signOut = async () => { authCb?.(null); };
export const fireAuth = (u: any) => authCb?.(u);
// firestore
export const getFirestore = () => ({});
export const connectFirestoreEmulator = () => {};
export const deleteField = () => DEL;
export const serverTimestamp = () => "ts";
export const doc = (_db: any, ...segs: string[]) => ({ path: segs.join("/") });
export const getDoc = async (ref: any) => { if (!net.online) throw offline(); return snap(ref.path); };
export const setDoc = async (ref: any, data: any, opts?: any) => {
  if (!net.online) throw offline();
  const next = opts?.merge ? { ...(docs.get(ref.path) ?? {}), ...data } : { ...data };
  for (const k of Object.keys(next)) if (next[k] === DEL) delete next[k];
  docs.set(ref.path, next); writes.push(ref.path);
};
export const onSnapshot = (ref: any, cb: any) => { if (!listeners.has(ref.path)) listeners.set(ref.path, new Set()); listeners.get(ref.path)!.add(cb); return () => listeners.get(ref.path)!.delete(cb); };
export const listenerCount = () => [...listeners.values()].reduce((a, s) => a + s.size, 0);
/** Simulates another device writing to the cloud. */
export const remoteWrite = (path: string, data: any) => { docs.set(path, data); listeners.get(path)?.forEach((cb) => cb(snap(path))); };
