// Local prayer reminders for the Android app. Every run cancels the reminders
// it scheduled before, then schedules the next days with the active settings,
// margins and per-prayer switches.
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { LocalNotificationSchema } from '@capacitor/local-notifications';
import { PRAYER_KEYS, PRAYER_NAMES_AR } from './prayerTimes';
import { computeSettingsDay, getPrayerSettings } from './prayerSettings';
import { addDays, formatClock, locationToday } from './prayerFormat';

export interface NotificationSyncResult {
  supported: boolean;
  scheduled: number;
  permissionDenied?: boolean;
  error?: boolean;
}

const CHANNEL_ID = 'prayer-reminders';
const ID_BASE = 730000;
const DAYS_AHEAD = 8;
const EXTRA_KIND = 'sakina-prayer';

export function notificationsSupported(): boolean {
  return Capacitor.getPlatform() === 'android';
}

let running: Promise<NotificationSyncResult> | null = null;
let rerunRequested = false;

/** Schedules (or clears) prayer reminders. Calls during a run coalesce into one extra run. */
export function syncPrayerNotifications(): Promise<NotificationSyncResult> {
  if (!notificationsSupported()) {
    return Promise.resolve({ supported: false, scheduled: 0 });
  }
  if (running) {
    rerunRequested = true;
    return running;
  }
  running = (async () => {
    let result: NotificationSyncResult = { supported: true, scheduled: 0 };
    do {
      rerunRequested = false;
      result = await runSync();
    } while (rerunRequested);
    return result;
  })().finally(() => {
    running = null;
  });
  return running;
}

async function ensureChannel() {
  try {
    await LocalNotifications.createChannel({
      id: CHANNEL_ID,
      name: 'تذكير الصلوات',
      description: 'إشعارات أوقات الصلاة',
      importance: 4,
      visibility: 1,
      vibration: true,
    });
  } catch {
    // The channel may already exist.
  }
}

async function runSync(): Promise<NotificationSyncResult> {
  const settings = getPrayerSettings();
  try {
    const pending = await LocalNotifications.getPending();
    const ours = pending.notifications.filter(
      (item) => (item.extra as { kind?: string } | undefined)?.kind === EXTRA_KIND,
    );
    if (ours.length > 0) {
      await LocalNotifications.cancel({ notifications: ours.map((item) => ({ id: item.id })) });
    }

    const anyEnabled = PRAYER_KEYS.some((key) => settings.notifications[key]);
    if (!anyEnabled) return { supported: true, scheduled: 0 };

    let permission = await LocalNotifications.checkPermissions();
    if (permission.display !== 'granted') {
      permission = await LocalNotifications.requestPermissions();
    }
    if (permission.display !== 'granted') {
      return { supported: true, scheduled: 0, permissionDenied: true };
    }

    await ensureChannel();

    const now = Date.now();
    const today = locationToday(settings);
    const notifications: LocalNotificationSchema[] = [];

    for (let dayOffset = 0; dayOffset < DAYS_AHEAD; dayOffset += 1) {
      const date = addDays(today, dayOffset);
      const day = computeSettingsDay(settings, date);
      PRAYER_KEYS.forEach((key, index) => {
        if (!settings.notifications[key]) return;
        const entry = day.entries[key];
        if (entry.instantMs === null || entry.finalMinutes === null) return;
        // Skip times that already passed or are about to pass.
        if (entry.instantMs <= now + 5000) return;
        const name = PRAYER_NAMES_AR[key];
        const timeText = formatClock(entry.finalMinutes, false, false);
        const title = key === 'sunrise' ? name : `صلاة ${name}`;
        const body =
          key === 'sunrise' ? `موعد الشروق — ${timeText}` : `حان وقت صلاة ${name} — ${timeText}`;
        notifications.push({
          id: ID_BASE + dayOffset * 10 + index,
          title,
          body,
          channelId: CHANNEL_ID,
          autoCancel: true,
          schedule: { at: new Date(entry.instantMs), allowWhileIdle: true },
          extra: { kind: EXTRA_KIND, prayer: key, dateKey: day.dateKey },
        });
      });
    }

    if (notifications.length > 0) {
      await LocalNotifications.schedule({ notifications });
    }
    return { supported: true, scheduled: notifications.length };
  } catch {
    return { supported: true, scheduled: 0, error: true };
  }
}
