/**
 * Daily study reminders.
 *
 * 1. Notifications: while WordWise is open or running in the background (tab or installed app),
 *    it checks every 30 seconds and shows a notification at the chosen time if today's word
 *    isn't learned yet. Browsers can't wake a closed web app at an exact time without a server.
 * 2. Calendar reminders: a repeating event with an alert that the phone/computer calendar
 *    delivers reliably, even when WordWise is closed.
 */
import { useEffect } from "react";
import type { Reminder } from "@/lib/types";
import { useStore } from "@/store/useStore";
import { dayKey } from "@/lib/utils";

export const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const ICS_DAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
const APP_URL = () => location.href.split("#")[0];

export const notificationsSupported = () => typeof window !== "undefined" && "Notification" in window;
export const notificationPermission = (): NotificationPermission | "unsupported" =>
  notificationsSupported() ? Notification.permission : "unsupported";

export async function requestNotificationPermission(): Promise<NotificationPermission | "unsupported"> {
  if (!notificationsSupported()) return "unsupported";
  if (Notification.permission !== "default") return Notification.permission;
  return Notification.requestPermission();
}

export function formatTime(t: string) {
  const [h, m] = t.split(":").map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export function describeDays(days: number[]) {
  const d = [...days].sort();
  if (d.length === 7) return "every day";
  if (d.join() === "1,2,3,4,5") return "on weekdays";
  if (d.join() === "0,6") return "on weekends";
  return "on " + d.map((x) => DAY_NAMES[x]).join(", ");
}

export async function showStudyNotification(test = false) {
  const word = (() => {
    const s = useStore.getState();
    const h = s.dailyHistory.find((x) => x.day === dayKey());
    return h ? s.words[h.wordId] : null;
  })();
  const title = test ? "Reminders are working" : "Time for today's word";
  const body = test
    ? "This is how your daily WordWise reminder will look."
    : word
      ? `Today's word is "${word.word}". Five minutes is enough.`
      : "Your new word is ready. Five minutes is enough.";
  const options: NotificationOptions = {
    body,
    icon: "icons/icon-192.png",
    badge: "icons/favicon-32.png",
    tag: "wordwise-daily",
    data: { url: "./#/daily-word" },
  };
  try {
    const reg = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
    if (reg) return void (await reg.showNotification(title, options));
  } catch {}
  const n = new Notification(title, options);
  n.onclick = () => {
    window.focus();
    location.hash = "#/daily-word";
    n.close();
  };
}

function studiedToday() {
  const s = useStore.getState();
  const h = s.dailyHistory.find((x) => x.day === dayKey());
  return !!(h && s.words[h.wordId]?.learnedAt);
}

/** True when the reminder time has passed today and today's word isn't learned yet. */
export function reminderDueNow(r: Reminder, now = new Date()) {
  if (!r.enabled || !r.days.includes(now.getDay())) return false;
  const [h, m] = r.time.split(":").map(Number);
  return now.getHours() * 60 + now.getMinutes() >= h * 60 + m && !studiedToday();
}

/** Runs inside the app: shows the notification once per day at the chosen time. */
export function useReminderScheduler() {
  useEffect(() => {
    const tick = () => {
      const r = useStore.getState().preferences.reminder;
      const key = `ww-reminded-${dayKey()}`;
      if (!reminderDueNow(r) || localStorage.getItem(key)) return;
      // Only notify close to the chosen time, not hours later when the app is opened.
      const [h, m] = r.time.split(":").map(Number);
      const now = new Date();
      const late = now.getHours() * 60 + now.getMinutes() - (h * 60 + m);
      // Forget the flags from earlier days, so they don't pile up in storage.
      Object.keys(localStorage).filter((k) => k.startsWith("ww-reminded-") && k !== key).forEach((k) => localStorage.removeItem(k));
      localStorage.setItem(key, "1");
      if (late <= 90 && notificationPermission() === "granted") showStudyNotification().catch(() => {});
    };
    tick();
    const id = setInterval(tick, 30_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
}

// ---------- Calendar reminders ----------

function nextStart(r: Reminder) {
  const [h, m] = r.time.split(":").map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  if (d < new Date()) d.setDate(d.getDate() + 1);
  while (!r.days.includes(d.getDay())) d.setDate(d.getDate() + 1);
  return d;
}
const stamp = (d: Date) =>
  `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}T${String(d.getHours()).padStart(2, "0")}${String(d.getMinutes()).padStart(2, "0")}00`;
const rrule = (r: Reminder) => (r.days.length === 7 ? "FREQ=DAILY" : `FREQ=WEEKLY;BYDAY=${[...r.days].sort().map((d) => ICS_DAYS[d]).join(",")}`);

/** An .ics file: works with Apple Calendar (iPhone/Mac), Outlook and most calendar apps. */
export function calendarFile(r: Reminder): string {
  const start = nextStart(r);
  const end = new Date(start.getTime() + 10 * 60_000);
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//WordWise//Daily reminder//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:wordwise-daily-${Date.now()}@wordwise`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`, // must be UTC
    `DTSTART;TZID=${tz}:${stamp(start)}`,
    `DTEND;TZID=${tz}:${stamp(end)}`,
    `RRULE:${rrule(r)}`,
    "SUMMARY:WordWise: learn today's word",
    `DESCRIPTION:Five minutes of English practice. Open WordWise: ${APP_URL()}`,
    `URL:${APP_URL()}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "DESCRIPTION:Time for today's WordWise word",
    "TRIGGER:PT0M",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}

/** Opens Google Calendar with a repeating event already filled in. */
export function googleCalendarUrl(r: Reminder): string {
  const start = nextStart(r);
  const end = new Date(start.getTime() + 10 * 60_000);
  const p = new URLSearchParams({
    action: "TEMPLATE",
    text: "WordWise: learn today's word",
    details: `Five minutes of English practice. Open WordWise: ${APP_URL()}`,
    dates: `${stamp(start)}/${stamp(end)}`,
    ctz: Intl.DateTimeFormat().resolvedOptions().timeZone,
    recur: `RRULE:${rrule(r)}`,
  });
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}
