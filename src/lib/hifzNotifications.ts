// Local reminders for hifz review items that are due.
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { LocalNotificationSchema } from '@capacitor/local-notifications';
import { loadHifz } from './storage';
import type { HifzItem } from './storage';

export interface HifzNotificationSyncResult {
  supported: boolean;
  scheduled: number;
  permissionDenied?: boolean;
  exactAlarmDenied?: boolean;
  error?: boolean;
}

const CHANNEL_ID = 'hifz-review';
const ID_BASE = 840000;
const EXTRA_KIND = 'sakina-hifz';

export function hifzNotificationsSupported(): boolean {
  return Capacitor.getPlatform() === 'android';
}

export function getDueHifzItems(now: number = Date.now()): HifzItem[] {
  return loadHifz().filter((item) => item.due <= now);
}

export function getDueHifz(now: number = Date.now()): HifzItem[] {
  return getDueHifzItems(now);
}

let running: Promise<HifzNotificationSyncResult> | null = null;
let rerunRequested = false;

export function syncHifzNotifications(): Promise<HifzNotificationSyncResult> {
  return syncHifzDueNotifications();
}

export function syncHifzDueNotifications(): Promise<HifzNotificationSyncResult> {
  if (!hifzNotificationsSupported()) {
    return Promise.resolve({ supported: false, scheduled: 0 });
  }
  if (running) {
    rerunRequested = true;
    return running;
  }
  running = (async () => {
    let result: HifzNotificationSyncResult = { supported: true, scheduled: 0 };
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
      name: 'مراجعة الحفظ',
      description: 'إشعارات مراجعة الحفظ',
      importance: 4,
      visibility: 1,
      vibration: true,
    });
  } catch (err) {
    console.warn(err);
    // The channel may already exist.
  }
}

async function runSync(): Promise<HifzNotificationSyncResult> {
  const items = loadHifz();
  const now = Date.now();
  // Schedule every saved item at its own due time, including future ones.
  const due = items;
  try {
    const pending = await LocalNotifications.getPending();
    const ours = pending.notifications.filter(
      (item) => (item.extra as { kind?: string } | undefined)?.kind === EXTRA_KIND,
    );
    if (ours.length > 0) {
      await LocalNotifications.cancel({ notifications: ours.map((item) => ({ id: item.id })) });
    }

    if (due.length === 0) return { supported: true, scheduled: 0 };

    let permission = await LocalNotifications.checkPermissions();
    if (permission.display !== 'granted') {
      permission = await LocalNotifications.requestPermissions();
    }
    if (permission.display !== 'granted') {
      return { supported: true, scheduled: 0, permissionDenied: true };
    }

    // Check exact-alarm permission (Android 12+).
    let exactAlarmDenied = false;
    try {
      const exactSetting = await LocalNotifications.checkExactNotificationSetting();
      if (exactSetting.exact_alarm !== 'granted') {
        exactAlarmDenied = true;
      }
    } catch (err) {
      console.warn(err);
      // Older Android versions or plugin mismatch; assume granted.
    }

    await ensureChannel();

    const notifications: LocalNotificationSchema[] = due.map((item) => ({
      id: ID_BASE + item.surah * 1000 + item.ayah,
      title: 'مراجعة الحفظ',
      body: `آية ${item.ayah} من سورة ${item.surah} مستحقة للمراجعة`,
      channelId: CHANNEL_ID,
      autoCancel: true,
      schedule: { at: new Date(Math.max(item.due, now + 1000)), allowWhileIdle: true },
      extra: { kind: EXTRA_KIND, surah: item.surah, ayah: item.ayah },
    }));

    if (notifications.length > 0) {
      await LocalNotifications.schedule({ notifications });
    }
    return { supported: true, scheduled: notifications.length, exactAlarmDenied };
  } catch (err) {
    console.warn(err);
    return { supported: true, scheduled: 0, error: true };
  }
}

/** Returns true when the exact-alarm permission is denied (Android 12+). */
export async function checkHifzExactAlarmPermission(): Promise<boolean> {
  if (!hifzNotificationsSupported()) return false;
  try {
    const setting = await LocalNotifications.checkExactNotificationSetting();
    return setting.exact_alarm !== 'granted';
  } catch (err) {
    console.warn(err);
    return false;
  }
}

/** Opens the system settings page so the user can grant exact-alarm permission. */
export async function requestExactAlarmPermission(): Promise<void> {
  try {
    await LocalNotifications.changeExactNotificationSetting();
  } catch (err) {
    console.warn(err);
    // Ignore; the user may have cancelled or the platform may not support it.
  }
}
