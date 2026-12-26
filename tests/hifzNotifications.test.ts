import { test, mock } from 'node:test';
import assert from 'node:assert/strict';

let platform = 'android';
const storageState: { hifz: any[] } = { hifz: [] };

const mockState = {
  pending: [] as any[],
  permission: 'granted' as string,
  requestPermission: 'granted' as string,
  cancelCalls: [] as any[],
  scheduleCalls: [] as any[],
  createChannelCalls: [] as any[],
};

function resetMockState() {
  mockState.pending = [];
  mockState.permission = 'granted';
  mockState.requestPermission = 'granted';
  mockState.cancelCalls = [];
  mockState.scheduleCalls = [];
  mockState.createChannelCalls = [];
}

mock.module('@capacitor/core', {
  exports: { Capacitor: { getPlatform: () => platform } },
});

mock.module('@capacitor/local-notifications', {
  exports: {
    LocalNotifications: {
      getPending: async () => ({ notifications: mockState.pending }),
      cancel: async (arg: any) => {
        mockState.cancelCalls.push(arg);
      },
      checkPermissions: async () => ({ display: mockState.permission }),
      requestPermissions: async () => ({ display: mockState.requestPermission }),
      createChannel: async (arg: any) => {
        mockState.createChannelCalls.push(arg);
      },
      schedule: async (arg: any) => {
        mockState.scheduleCalls.push(arg);
      },
    },
  },
});

mock.module('../src/lib/storage.js', {
  exports: {
    loadHifz: () => storageState.hifz,
  },
});

test('hifzNotificationsSupported: true on android', async () => {
  platform = 'android';
  const { hifzNotificationsSupported } = await import('../src/lib/hifzNotifications.js');
  assert.equal(hifzNotificationsSupported(), true);
});

test('hifzNotificationsSupported: false on web', async () => {
  platform = 'web';
  const { hifzNotificationsSupported } = await import('../src/lib/hifzNotifications.js');
  assert.equal(hifzNotificationsSupported(), false);
  platform = 'android';
});

test('sync returns unsupported on non-android', async () => {
  platform = 'web';
  resetMockState();
  storageState.hifz = [{ surah: 1, ayah: 1, step: 0, due: Date.now() + 10000 }];
  const { syncHifzDueNotifications } = await import('../src/lib/hifzNotifications.js');
  const res = await syncHifzDueNotifications();
  assert.deepEqual(res, { supported: false, scheduled: 0 });
  platform = 'android';
});

test('sync schedules nothing when no hifz items', async () => {
  platform = 'android';
  resetMockState();
  storageState.hifz = [];
  const { syncHifzDueNotifications } = await import('../src/lib/hifzNotifications.js');
  const res = await syncHifzDueNotifications();
  assert.equal(res.supported, true);
  assert.equal(res.scheduled, 0);
  assert.equal(mockState.scheduleCalls.length, 0);
});

test('sync schedules future due item at its due time', async () => {
  platform = 'android';
  resetMockState();
  const due = Date.now() + 60_000;
  storageState.hifz = [{ surah: 2, ayah: 255, step: 0, due }];
  const { syncHifzDueNotifications } = await import('../src/lib/hifzNotifications.js');
  const res = await syncHifzDueNotifications();
  assert.equal(res.scheduled, 1);
  assert.equal(mockState.scheduleCalls.length, 1);
  const notif = mockState.scheduleCalls[0].notifications[0];
  assert.equal(notif.id, 840000 + 2 * 1000 + 255);
  assert.equal(notif.schedule.at.getTime(), due);
});

test('sync schedules overdue item at now+1000', async () => {
  platform = 'android';
  resetMockState();
  const due = Date.now() - 10000;
  storageState.hifz = [{ surah: 1, ayah: 1, step: 0, due }];
  const { syncHifzDueNotifications } = await import('../src/lib/hifzNotifications.js');
  const before = Date.now();
  const res = await syncHifzDueNotifications();
  const after = Date.now();
  assert.equal(res.scheduled, 1);
  const at = mockState.scheduleCalls[0].notifications[0].schedule.at.getTime();
  assert.ok(at >= before + 1000 && at <= after + 1000 + 50);
});

test('sync returns permissionDenied when permission not granted', async () => {
  platform = 'android';
  resetMockState();
  mockState.permission = 'denied';
  mockState.requestPermission = 'denied';
  storageState.hifz = [{ surah: 1, ayah: 1, step: 0, due: Date.now() + 10000 }];
  const { syncHifzDueNotifications } = await import('../src/lib/hifzNotifications.js');
  const res = await syncHifzDueNotifications();
  assert.equal(res.permissionDenied, true);
  assert.equal(res.scheduled, 0);
  assert.equal(mockState.scheduleCalls.length, 0);
});

test('sync cancels previously scheduled notifications', async () => {
  platform = 'android';
  resetMockState();
  mockState.pending = [{ id: 999, extra: { kind: 'elquraanelkareem-hifz' } }];
  storageState.hifz = [{ surah: 1, ayah: 1, step: 0, due: Date.now() + 10000 }];
  const { syncHifzDueNotifications } = await import('../src/lib/hifzNotifications.js');
  await syncHifzDueNotifications();
  assert.equal(mockState.cancelCalls.length, 1);
  assert.deepEqual(mockState.cancelCalls[0].notifications, [{ id: 999 }]);
});

test('reschedules when hifz data changes', async () => {
  platform = 'android';
  resetMockState();
  storageState.hifz = [{ surah: 1, ayah: 1, step: 0, due: Date.now() + 10000 }];
  const { syncHifzDueNotifications } = await import('../src/lib/hifzNotifications.js');
  const r1 = await syncHifzDueNotifications();
  assert.equal(r1.scheduled, 1);
  const firstId = mockState.scheduleCalls[0].notifications[0].id;
  mockState.pending = [{ id: firstId, extra: { kind: 'elquraanelkareem-hifz' } }];
  mockState.cancelCalls = [];
  mockState.scheduleCalls = [];
  storageState.hifz = [{ surah: 2, ayah: 2, step: 0, due: Date.now() + 20000 }];
  const r2 = await syncHifzDueNotifications();
  assert.equal(r2.scheduled, 1);
  assert.equal(mockState.cancelCalls.length, 1);
  assert.equal(mockState.cancelCalls[0].notifications[0].id, firstId);
  assert.equal(mockState.scheduleCalls[0].notifications[0].id, 840000 + 2 * 1000 + 2);
});

test('getDueHifzItems returns items with due <= now', async () => {
  const now = Date.now();
  storageState.hifz = [
    { surah: 1, ayah: 1, step: 0, due: now - 1 },
    { surah: 1, ayah: 2, step: 0, due: now + 100000 },
  ];
  const { getDueHifzItems } = await import('../src/lib/hifzNotifications.js');
  const due = getDueHifzItems(now);
  assert.equal(due.length, 1);
  assert.equal(due[0].ayah, 1);
});
