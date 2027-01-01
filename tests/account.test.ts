import { beforeAll, expect, test } from "vitest";
import * as cloud from "./helpers/fake-firebase";
import { useStore } from "@/store/useStore";
import { bootAccount, signOutAccount, useAccount } from "@/lib/account";
import { accountHooks, dataKey, groqKeyAtName, groqKeyName } from "@/lib/namespace";

const wait = (ms = 60) => new Promise((r) => setTimeout(r, ms));
const keyDoc = (uid: string) => `users/${uid}/private/settings`;
const signIn = async (uid: string) => {
  cloud.fireAuth({ uid, displayName: "Test", email: "t@example.com", photoURL: null });
  await wait();
};
const signedOut = async () => {
  cloud.fireAuth(null);
  await wait();
};
const setOnline = (v: boolean) => {
  cloud.net.online = v;
  (navigator as any).onLine = v;
};

beforeAll(async () => {
  await bootAccount();
  await wait();
});

test("a Groq key removed on another device is removed here too, not uploaded again", async () => {
  localStorage.setItem(groqKeyName("a"), "gsk_old_local");
  cloud.docs.set(keyDoc("a"), { groqKeyAt: 5000 }); // removed elsewhere
  await signIn("a");
  expect(localStorage.getItem(groqKeyName("a"))).toBeNull();
  expect(cloud.docs.get(keyDoc("a")).groqKey).toBeUndefined();
  await signedOut();
});

test("the newest key wins, and changes made here are uploaded with their time", async () => {
  localStorage.setItem(groqKeyName("b"), "gsk_old");
  localStorage.setItem(groqKeyAtName("b"), "100");
  cloud.docs.set(keyDoc("b"), { groqKey: "gsk_new", groqKeyAt: 200 });
  await signIn("b");
  expect(localStorage.getItem(groqKeyName("b"))).toBe("gsk_new");

  localStorage.setItem(groqKeyName("b"), "gsk_newest");
  accountHooks.onGroqKeyChange?.("gsk_newest");
  await wait();
  expect(cloud.docs.get(keyDoc("b"))).toMatchObject({ groqKey: "gsk_newest" });
  expect(cloud.docs.get(keyDoc("b")).groqKeyAt).toBe(Number(localStorage.getItem(groqKeyAtName("b"))));

  localStorage.removeItem(groqKeyName("b"));
  accountHooks.onGroqKeyChange?.(null);
  await wait();
  expect("groqKey" in cloud.docs.get(keyDoc("b"))).toBe(false);
  await signedOut();
});

test("accounts from before change times were saved still share their key", async () => {
  cloud.docs.set(keyDoc("c"), { groqKey: "gsk_cloud" });
  await signIn("c");
  expect(localStorage.getItem(groqKeyName("c"))).toBe("gsk_cloud");
  await signedOut();

  localStorage.setItem(groqKeyName("d"), "gsk_local");
  await signIn("d");
  expect(cloud.docs.get(keyDoc("d"))).toMatchObject({ groqKey: "gsk_local" });
});

test("signing out with 'remove my data' is refused while changes haven't uploaded", async () => {
  setOnline(false);
  useStore.getState().markKnown("unsynced-word");
  await wait();
  expect(await signOutAccount(true)).toBe(false);
  expect(useAccount.getState().status).toBe("signedIn");
  expect(localStorage.getItem(dataKey("d"))).toContain("unsynced-word");

  setOnline(true);
  expect(await signOutAccount(true)).toBe(true);
  await wait();
  expect(JSON.parse(cloud.docs.get("users/d/sections/vocab").json).knownWords).toContain("unsynced-word");
  expect(localStorage.getItem(dataKey("d"))).toBeNull();
  expect(localStorage.getItem(groqKeyName("d"))).toBeNull();
  expect(useAccount.getState().status).toBe("signedOut");
});

test("the person can still choose to sign out and lose unsynced changes", async () => {
  await signIn("e");
  setOnline(false);
  useStore.getState().markKnown("will-be-lost");
  await wait();
  expect(await signOutAccount(true)).toBe(false);
  expect(await signOutAccount(true, true)).toBe(true);
  await wait();
  expect(localStorage.getItem(dataKey("e"))).toBeNull();
  setOnline(true);
});

test("an ordinary sign-out is never blocked and keeps unsynced changes on the device", async () => {
  await signIn("f");
  setOnline(false);
  useStore.getState().markKnown("kept");
  await wait();
  expect(await signOutAccount(false)).toBe(true);
  await wait();
  expect(localStorage.getItem(dataKey("f"))).toContain("kept");
  setOnline(true);
});
