export function migrateStoragePrefix() {
  const migrateArea = (area: Storage) => {
    const keys: string[] = [];
    for (let i = 0; i < area.length; i += 1) {
      const k = area.key(i);
      if (k) keys.push(k);
    }
    keys.forEach((key) => {
      if (!/^sakina(?=[:\-])/i.test(key)) return;
      const newKey = 'elquraanelkareem' + key.slice('sakina'.length);
      if (area.getItem(newKey) === null) {
        const value = area.getItem(key);
        if (value !== null) area.setItem(newKey, value);
      }
    });
  };
  const g = globalThis as any;
  try {
    if (g.localStorage) migrateArea(g.localStorage);
  } catch {
    // ignore
  }
  try {
    if (g.sessionStorage) migrateArea(g.sessionStorage);
  } catch {
    // ignore
  }
}

export async function migrateCaches() {
  const g = globalThis as any;
  if (!g.caches) return;
  try {
    const keys = await g.caches.keys();
    await Promise.all(keys.map(async (key: string) => {
      if (!/sakina/i.test(key)) return;
      const newKey = key.replace(/sakina/gi, 'elquraanelkareem');
      if (newKey === key) return;
      const existing = await g.caches.keys();
      if (existing.includes(newKey)) return;
      const oldCache = await g.caches.open(key);
      const requests = await oldCache.keys();
      const newCache = await g.caches.open(newKey);
      await Promise.all(requests.map(async (req: any) => {
        const res = await oldCache.match(req);
        if (res) await newCache.put(req, res);
      }));
      await g.caches.delete(key);
    }));
  } catch {
    // ignore
  }
}