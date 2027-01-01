/**
 * Keeps chat history small enough to sync. Old conversations move to an archive that stays on
 * this device (it is saved and included in backups, but not uploaded), and can be brought back.
 */
import type { Conversation } from "@/lib/types";
import { byteSize } from "@/lib/utils";

export const ARCHIVE_AFTER_DAYS = 60; // no messages for this long: archive
export const EMPTY_CHAT_DAYS = 7; // opened but never used: remove after this long
export const CHAT_SYNC_BUDGET = 600_000; // bytes of chat history kept in the synced section (the limit is 1 MB)
export const ARCHIVE_BUDGET = 1_500_000; // bytes of archived chats kept on the device

type Chats = Record<string, Conversation>;
const DAY = 86_400_000;
const age = (c: Conversation, now: number) => now - (Date.parse(c.updatedAt) || 0);
const size = (c: Conversation) => byteSize(JSON.stringify(c)) + c.id.length + 4;

/** True when a conversation has been quiet long enough to be archived. */
export const isStale = (c: Conversation, now = Date.now()) => age(c, now) >= ARCHIVE_AFTER_DAYS * DAY;

/** Drops the oldest archived chats when the archive itself gets too big for the browser's storage. */
export function trimArchive(archived: Chats): Chats {
  const list = Object.values(archived).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  let total = 0;
  const out: Chats = {};
  for (const c of list) {
    total += size(c);
    if (total > ARCHIVE_BUDGET && Object.keys(out).length) break;
    out[c.id] = c;
  }
  return Object.keys(out).length === list.length ? archived : out;
}

/** Decides which conversations to archive. Returns null when nothing needs to change. */
export function archiveOldChats(conversations: Chats, archived: Chats, now = Date.now()): { conversations: Chats; archivedChats: Chats } | null {
  const keep: Chats = {};
  const moved: Conversation[] = [];
  let changed = false;
  for (const c of Object.values(conversations)) {
    if (!c.messages.length && age(c, now) >= EMPTY_CHAT_DAYS * DAY) changed = true; // never used: just remove
    else if (c.messages.length && isStale(c, now)) moved.push(c);
    else keep[c.id] = c;
  }
  // Still too big to sync comfortably? Archive the least recently used, but always keep the latest one.
  const byOldest = Object.values(keep).sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));
  let total = byOldest.reduce((a, c) => a + size(c), 0);
  while (total > CHAT_SYNC_BUDGET && byOldest.length > 1) {
    const c = byOldest.shift()!;
    total -= size(c);
    delete keep[c.id];
    if (c.messages.length) moved.push(c);
  }
  if (!moved.length && !changed) {
    const trimmed = trimArchive(archived);
    return trimmed === archived ? null : { conversations, archivedChats: trimmed };
  }
  const next = { ...archived };
  for (const c of moved) next[c.id] = c;
  return { conversations: keep, archivedChats: trimArchive(next) };
}
