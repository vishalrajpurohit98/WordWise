import { beforeAll, beforeEach, describe, expect, test } from "vitest";
import * as cloud from "./helpers/fake-firebase";
import { initialData, useStore } from "@/store/useStore";
import * as sync from "@/lib/sync/firebase";
import { SECTIONS, useSync } from "@/lib/sync/config";
import { WORD_LIBRARY } from "@/data/library";

const wait = (ms = 20) => new Promise((r) => setTimeout(r, ms));
async function setOnline(v: boolean) {
  cloud.net.online = v;
  (navigator as any).onLine = v;
  if (v) {
    window.dispatchEvent(new Event("online"));
    await wait(50);
  }
}
const path = (uid: string, section = "vocab") => `users/${uid}/sections/${section}`;
const inCloud = (uid: string, section = "vocab") => JSON.parse(cloud.docs.get(path(uid, section))?.json ?? "{}");
/** What another device would have uploaded for a section. */
const fromOtherDevice = (state: Record<string, unknown>, section: string, clientAt: number) => ({
  json: JSON.stringify(Object.fromEntries(SECTIONS[section].map((k) => [k, state[k]]))),
  device: "another-device",
  clientAt,
  updatedAt: "ts",
});
/** Gives an account a synced starting point, then stops sync (as if the app was closed). */
async function syncedBase(uid: string) {
  await sync.startSync(uid);
  useStore.getState().markKnown("alpha");
  expect(await sync.pushChanges()).toBe(true);
  await sync.stopSync();
}

beforeAll(() => sync.initFirebase({ apiKey: "k", projectId: "p", appId: "a" }));
beforeEach(async () => {
  await sync.stopSync();
  cloud.docs.clear();
  localStorage.clear();
  useStore.setState({ ...initialData });
  await setOnline(true);
});

describe("starting offline", () => {
  test("edits made offline upload when the connection returns, in the same session", async () => {
    await setOnline(false);
    await sync.startSync("u1");
    expect(useSync.getState().status).toBe("offline");

    useStore.getState().markKnown("mitigate");
    expect(sync.hasUnsyncedChanges()).toBe(true);

    await setOnline(true);
    expect(inCloud("u1").knownWords).toContain("mitigate");
    expect(cloud.listenerCount()).toBe(Object.keys(SECTIONS).length);
    expect(useSync.getState().status).toBe("synced");
    expect(sync.hasUnsyncedChanges()).toBe(false);
  });

  test("later edits keep uploading automatically", async () => {
    await sync.startSync("u1");
    useStore.getState().markKnown("leverage");
    await wait(1700); // changes upload about 1.5 seconds after they are made
    expect(inCloud("u1").knownWords).toContain("leverage");
  });
});

describe("two devices changed the same data", () => {
  test("an edit from an offline session beats an older change in the cloud", async () => {
    await syncedBase("u2");
    await setOnline(false);
    await sync.startSync("u2");
    cloud.docs.set(path("u2"), fromOtherDevice({ ...initialData, knownWords: ["alpha", "other-device"] }, "vocab", Date.now() - 60_000));
    await wait(5);
    useStore.getState().markKnown("offline-edit");
    await sync.stopSync(); // the app is closed while still offline

    await setOnline(true);
    await sync.startSync("u2");
    expect(useStore.getState().knownWords).toContain("offline-edit");
    expect(inCloud("u2").knownWords).toContain("offline-edit");
  });

  test("a newer change from the other device still wins", async () => {
    await syncedBase("u3");
    await setOnline(false);
    await sync.startSync("u3");
    useStore.getState().markKnown("offline-edit");
    cloud.docs.set(path("u3"), fromOtherDevice({ ...initialData, knownWords: ["alpha", "newer"] }, "vocab", Date.now() + 60_000));
    await setOnline(true);
    expect(useStore.getState().knownWords).toEqual(["alpha", "newer"]);
  });

  test("the automatic daily word added during start-up doesn't overwrite cloud progress", async () => {
    await syncedBase("u4");
    cloud.docs.set(path("u4"), fromOtherDevice({ ...initialData, knownWords: ["alpha", "progress-on-phone"] }, "vocab", Date.now() + 5)); // changed on the phone after this device last synced
    const starting = sync.startSync("u4");
    useStore.getState().addDailyWord(WORD_LIBRARY[0], "starter"); // happens while the first fetch is in flight
    await starting;
    await wait(50);
    expect(useStore.getState().knownWords).toContain("progress-on-phone");
  });

  test("a live change from another device is applied", async () => {
    await sync.startSync("u5");
    cloud.remoteWrite(path("u5"), fromOtherDevice({ ...initialData, knownWords: ["live"] }, "vocab", Date.now() + 1000));
    expect(useStore.getState().knownWords).toEqual(["live"]);
  });
});

describe("limits", () => {
  test("the 1 MB limit is measured in bytes, so long non-English text is stopped with a clear message", async () => {
    await sync.startSync("u6");
    const hindi = "नमस्ते".repeat(70_000); // 420,000 characters, about 1.26 MB as UTF-8
    useStore.setState({ conversations: { c1: { id: "c1", topicKey: "general", title: "t", messages: [{ id: "m", role: "user", content: hindi, at: "x" }], createdAt: "x", updatedAt: new Date().toISOString() } } });
    expect(await sync.pushChanges()).toBe(false);
    expect(useSync.getState().status).toBe("error");
    expect(useSync.getState().error).toMatch(/too large/);
    expect(cloud.docs.get(path("u6", "chats"))?.json ?? "").not.toContain("नमस्ते");
  });

  test("archived chats stay on the device and old chats removed elsewhere are archived here", async () => {
    const old = new Date(Date.now() - 90 * 86_400_000).toISOString();
    const chat = { id: "c-old", topicKey: "general", title: "Old chat", messages: [{ id: "m", role: "user" as const, content: "hello", at: old }], createdAt: old, updatedAt: old };
    useStore.setState({ conversations: { "c-old": chat } });
    await sync.startSync("u7");
    expect(Object.keys(inCloud("u7", "chats").conversations)).toEqual(["c-old"]);

    // Another device tidied its history and uploaded the chats without the old one.
    cloud.remoteWrite(path("u7", "chats"), fromOtherDevice({ conversations: {} }, "chats", Date.now() + 1000));
    expect(useStore.getState().conversations).toEqual({});
    expect(Object.keys(useStore.getState().archivedChats)).toEqual(["c-old"]);
    expect(JSON.stringify([...cloud.docs.values()])).not.toContain("archivedChats");
  });

  test("the Groq key is stored with the time it was changed, including a removal", async () => {
    await sync.saveGroqKey("u8", "gsk_one", 100);
    expect(await sync.loadGroqKey("u8")).toEqual({ key: "gsk_one", at: 100 });
    await sync.saveGroqKey("u8", null, 200);
    expect(await sync.loadGroqKey("u8")).toEqual({ key: null, at: 200 });
  });
});
