"use client";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { BellRing, CalendarPlus, Download } from "lucide-react";
import { useStore } from "@/store/useStore";
import {
  calendarFile, DAY_NAMES, describeDays, formatTime, googleCalendarUrl, notificationPermission,
  requestNotificationPermission, showStudyNotification,
} from "@/lib/reminders";
import { cn, downloadFile } from "@/lib/utils";
import { Button } from "@/components/ui";

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors", checked ? "bg-primary" : "bg-line")}
    >
      <span className={cn("absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform", checked ? "translate-x-[22px]" : "translate-x-0.5")} />
    </button>
  );
}

/** Reminder controls, used in Settings and in the first-run welcome. */
export function ReminderSettings({ compact }: { compact?: boolean }) {
  const reminder = useStore((s) => s.preferences.reminder);
  const setPreferences = useStore((s) => s.setPreferences);
  const [permission, setPermission] = useState(notificationPermission());
  useEffect(() => setPermission(notificationPermission()), []);

  const update = (patch: Partial<typeof reminder>) => setPreferences({ reminder: { ...reminder, ...patch } });

  const enable = async (on: boolean) => {
    update({ enabled: on });
    if (on && permission === "default") {
      const p = await requestNotificationPermission();
      setPermission(p);
      if (p === "denied") toast.message("Notifications are blocked. Add a calendar reminder below instead, or allow notifications in your browser settings.");
    }
    if (on) toast.success(`Reminder set for ${formatTime(reminder.time)} ${describeDays(reminder.days)}`);
  };

  const toggleDay = (d: number) => {
    const days = reminder.days.includes(d) ? reminder.days.filter((x) => x !== d) : [...reminder.days, d].sort();
    if (days.length) update({ days });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <div className="font-medium">Daily reminder</div>
          <div className="text-sm text-muted">{reminder.enabled ? `${formatTime(reminder.time)}, ${describeDays(reminder.days)}` : "Off"}</div>
        </div>
        <Switch checked={reminder.enabled} onChange={enable} label="Daily reminder" />
      </div>

      <div className={cn("space-y-4", !reminder.enabled && "opacity-60")}>
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="reminder-time" className="text-sm font-medium">Time</label>
          <input
            id="reminder-time"
            type="time"
            value={reminder.time}
            onChange={(e) => e.target.value && update({ time: e.target.value })}
            className="h-10 rounded-lg border border-line bg-surface px-3 text-sm text-ink focus:border-accent"
          />
          <div className="flex gap-1.5" role="group" aria-label="Quick times">
            {["08:00", "13:00", "19:00", "21:00"].map((t) => (
              <button key={t} onClick={() => update({ time: t })} className={cn("rounded-full border px-2.5 py-1 text-xs", reminder.time === t ? "border-accent bg-accent-soft text-primary dark:text-accent" : "border-line text-muted hover:text-ink")}>
                {formatTime(t)}
              </button>
            ))}
          </div>
        </div>
        <div>
          <div className="mb-1.5 text-sm font-medium">Days</div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Reminder days">
            {[1, 2, 3, 4, 5, 6, 0].map((d) => (
              <button
                key={d}
                onClick={() => toggleDay(d)}
                aria-pressed={reminder.days.includes(d)}
                className={cn("h-9 w-11 rounded-lg border text-sm font-medium", reminder.days.includes(d) ? "border-primary bg-primary text-primary-fg" : "border-line text-muted hover:text-ink")}
              >
                {DAY_NAMES[d]}
              </button>
            ))}
          </div>
        </div>

        {!compact && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {permission === "granted" && <span className="text-success">Notifications allowed on this device.</span>}
            {permission === "denied" && <span className="text-warn">Notifications are blocked on this device. Allow them in your browser's site settings, or use a calendar reminder.</span>}
            {permission === "default" && (
              <Button size="sm" variant="secondary" onClick={async () => setPermission(await requestNotificationPermission())}>
                <BellRing className="h-3.5 w-3.5" /> Allow notifications
              </Button>
            )}
            {permission === "unsupported" && <span className="text-muted">This browser doesn't support notifications. Use a calendar reminder.</span>}
            {permission === "granted" && (
              <Button size="sm" variant="ghost" onClick={() => showStudyNotification(true).catch(() => toast.error("Couldn't show a notification."))}>Send a test</Button>
            )}
          </div>
        )}
      </div>

      <div className="rounded-lg bg-subtle p-3">
        <div className="text-sm font-medium">Never miss it: add it to your calendar</div>
        <p className="mt-0.5 text-xs text-muted">
          Notifications arrive while WordWise is open or running in the background. A calendar reminder alerts you at {formatTime(reminder.time)} even when the app is closed.
        </p>
        <div className="mt-2.5 flex flex-wrap gap-2">
          <a href={googleCalendarUrl(reminder)} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-sm font-medium hover:bg-subtle">
            <CalendarPlus className="h-3.5 w-3.5" /> Google Calendar
          </a>
          <Button size="sm" variant="secondary" onClick={() => { downloadFile("wordwise-reminder.ics", calendarFile(reminder), "text/calendar"); toast.success("Open the downloaded file to add the reminder to your calendar"); }}>
            <Download className="h-3.5 w-3.5" /> Apple / Outlook (.ics)
          </Button>
        </div>
      </div>
    </div>
  );
}
