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
const EXTRA_KIND = 'elquraanelkareem-hifz';
const REMINDED_KEY = 'elquraanelkareem:hifz-reminded';

let memoryReminded: Record<string, number> = {};

/** Reads the map of overdue items that already got their reminder. */
function readReminded(): Record<string, number> {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(REMINDED_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, number>;
        if (parsed && typeof parsed === 'object') {
          memoryReminded = parsed;
          return parsed;
        }
      }
    }
  } catch (err) {
    console.warn(err);
  }
  return memoryReminded;
}

/** Stores which overdue items already got their reminder. */
function writeReminded(map: Record<string, number>) {
  memoryReminded = map;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(REMINDED_KEY, JSON.stringify(map));
    }
  } catch (err) {
    console.warn(err);
  }
}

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
  try {
    if (items.length === 0) {
      const pending = await LocalNotifications.getPending();
      const ours = pending.notifications.filter(
        (item) => (item.extra as { kind?: string } | undefined)?.kind === EXTRA_KIND,
      );
      if (ours.length > 0) {
        await LocalNotifications.cancel({ notifications: ours.map((item) => ({ id: item.id })) });
      }
      return { supported: true, scheduled: 0 };
    }

    const pending = await LocalNotifications.getPending();
    const ours = pending.notifications.filter(
      (item) => (item.extra as { kind?: string } | undefined)?.kind === EXTRA_KIND,
    );
    const reminded = readReminded();
    const desiredIds = new Set<number>();
    const notifications: LocalNotificationSchema[] = [];
    const newlyReminded: string[] = [];

    for (const item of items) {
      const id = ID_BASE + item.surah * 1000 + item.ayah;
      const overdue = item.due <= now;
      const key = `${item.surah}:${item.ayah}:${item.due}`;
      if (overdue && reminded[key]) {
        // Keep a still-pending reminder; never schedule the same overdue item again.
        if (ours.some((pendingItem) => pendingItem.id === id)) desiredIds.add(id);
        continue;
      }
      desiredIds.add(id);
      notifications.push({
        id,
        title: 'مراجعة الحفظ',
        body: `آية ${item.ayah} من سورة ${item.surah} مستحقة للمراجعة`,
        channelId: CHANNEL_ID,
        autoCancel: true,
        schedule: { at: new Date(overdue ? now + 1000 : item.due), allowWhileIdle: true },
        extra: { kind: EXTRA_KIND, surah: item.surah, ayah: item.ayah },
      });
      if (overdue) newlyReminded.push(key);
    }

    const toCancel = ours.filter((item) => !desiredIds.has(item.id));
    if (toCancel.length > 0) {
      await LocalNotifications.cancel({ notifications: toCancel.map((item) => ({ id: item.id })) });
    }

    if (notifications.length === 0) return { supported: true, scheduled: 0 };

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
    await LocalNotifications.schedule({ notifications });
    if (newlyReminded.length > 0) {
      const next = { ...reminded };
      for (const key of newlyReminded) next[key] = now;
      writeReminded(next);
    }
    return { supported: true, scheduled: notifications.length, exactAlarmDenied };
  } catch (err) {
    console.warn(err);
    return { supported: true, scheduled: 0, error: true };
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
