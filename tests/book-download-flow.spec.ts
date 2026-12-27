import { test, expect } from '@playwright/test';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, normalize, sep } from 'node:path';

// Local fake server that serves the staged books-repo files instead of GitHub.
const BOOKS_ROOT = join(process.cwd(), 'books-repo', 'books');
const RAW_PREFIX =
  'https://raw.githubusercontent.com/Morshedov-AF/ElQuraanElKareem/main/books/';
const JSDELIVR_PREFIX =
  'https://cdn.jsdelivr.net/gh/Morshedov-AF/ElQuraanElKareem@main/books/';
const MIZAN_SURAH_1_URL =
  'https://raw.githubusercontent.com/Morshedov-AF/ElQuraanElKareem/main/books/tafsir/mizan/1.jsonz';
const MAFATIH_BOOK_URL =
  'https://raw.githubusercontent.com/Morshedov-AF/ElQuraanElKareem/main/books/mafatih/book.json';
const NAHJ_BOOK_URL =
  'https://raw.githubusercontent.com/Morshedov-AF/ElQuraanElKareem/main/books/nahj/book.json';

test('fake books server: first-use download, save, and offline reopen for Tafsir, Mafatih, and Nahj', async ({
  page,
  context,
}) => {
  // Start the fake books server.
  const serverHits: string[] = [];
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', 'http://127.0.0.1');
      serverHits.push(url.pathname);
      const rel = decodeURIComponent(url.pathname).replace(/^\/books\//, '');
      const filePath = normalize(join(BOOKS_ROOT, rel));
      if (filePath !== BOOKS_ROOT && !filePath.startsWith(BOOKS_ROOT + sep)) {
        res.writeHead(403);
        res.end();
        return;
      }
      const data = await readFile(filePath);
      const type = filePath.endsWith('.jsonz') ? 'application/octet-stream' : 'application/json';
      res.writeHead(200, {
        'content-type': type,
        'access-control-allow-origin': '*',
      });
      res.end(data);
    } catch {
      res.writeHead(404, { 'access-control-allow-origin': '*' });
      res.end('not found');
    }
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;

  // Track book-network requests made by the browser.
  let online = true;
  const bookRequests: string[] = [];
  context.on('request', (request) => {
    const url = request.url();
    if (url.startsWith(RAW_PREFIX) || url.startsWith(JSDELIVR_PREFIX)) {
      bookRequests.push(url);
    }
  });

  const handleRoute = async (route: import('@playwright/test').Route) => {
    if (!online) {
      await route.abort('internetdisconnected');
      return;
    }
    const url = route.request().url();
    const prefix = url.startsWith(RAW_PREFIX) ? RAW_PREFIX : JSDELIVR_PREFIX;
    const rel = url.slice(prefix.length);
    const response = await fetch(`http://127.0.0.1:${port}/books/${rel}`);
    const body = Buffer.from(await response.arrayBuffer());
    await route.fulfill({
      status: response.status,
      contentType: response.headers.get('content-type') || 'application/octet-stream',
      headers: { 'access-control-allow-origin': '*' },
      body,
    });
  };
  await context.route(`${RAW_PREFIX}**`, handleRoute);
  await context.route(`${JSDELIVR_PREFIX}**`, handleRoute);

  try {
    await page.addInitScript(() => {
      const now = new Date();
      const key = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
      try {
        window.localStorage.setItem('elquraanelkareem:ayah-of-day', key);
      } catch {
        // Ignore storage failures.
      }
    });

    // 1. Online first visit: install the service worker shell cache.
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await page.waitForFunction(
      async () => {
        if (!('serviceWorker' in navigator)) return false;
        const reg = await navigator.serviceWorker.getRegistration();
        return !!reg && !!reg.active;
      },
      null,
      { timeout: 120000 },
    );
    await page.waitForTimeout(2000);

    // 2. Tafsir (Mizan) surah 1 downloads on first use.
    await page.locator('button.nav-link:has-text("تفاسير")').click();
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('.tafsir-ayah-body').first()).toBeVisible({ timeout: 60000 });
    expect(serverHits).toContain('/books/tafsir/mizan/1.jsonz');
    await expect
      .poll(async () =>
        page.evaluate(async (url) => {
          const cache = await caches.open('elquraanelkareem-books-v1');
          return Boolean(await cache.match(url));
        }, MIZAN_SURAH_1_URL),
      )
      .toBe(true);

    // 3. Mafatih downloads on first use.
    await page.locator('button.nav-link:has-text("المكتبة")').click();
    await page.waitForLoadState('domcontentloaded');
    await page.locator('button.library-home-btn:has-text("مفاتيح الجنان")').click();
    await expect(page.locator('.mafatih-search-box').first()).toBeVisible({ timeout: 60000 });
    expect(serverHits).toContain('/books/mafatih/book.json');
    await expect
      .poll(async () =>
        page.evaluate(async (url) => {
          const cache = await caches.open('elquraanelkareem-books-v1');
          return Boolean(await cache.match(url));
        }, MAFATIH_BOOK_URL),
      )
      .toBe(true);

    // 4. Nahj downloads on first use.
    await page.locator('button.library-home-btn:has-text("نهج البلاغة")').click();
    await expect(page.locator('.mafatih-search-box').first()).toBeVisible({ timeout: 60000 });
    expect(serverHits).toContain('/books/nahj/book.json');
    await expect
      .poll(async () =>
        page.evaluate(async (url) => {
          const cache = await caches.open('elquraanelkareem-books-v1');
          return Boolean(await cache.match(url));
        }, NAHJ_BOOK_URL),
      )
      .toBe(true);

    // 5. Go offline, reload, and reopen each book from its saved copy.
    online = false;
    await context.setOffline(true);
    const serverHitsBeforeOffline = serverHits.length;
    const requestsBeforeOffline = bookRequests.length;

    await page.reload();
    await page.waitForLoadState('domcontentloaded');

    // Tafsir
    await page.locator('button.nav-link:has-text("تفاسير")').click();
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('.tafsir-ayah-body').first()).toBeVisible({ timeout: 60000 });

    // Mafatih
    await page.locator('button.nav-link:has-text("المكتبة")').click();
    await page.waitForLoadState('domcontentloaded');
    await page.locator('button.library-home-btn:has-text("مفاتيح الجنان")').click();
    await expect(page.locator('.mafatih-search-box').first()).toBeVisible({ timeout: 60000 });

    // Nahj
    await page.locator('button.library-home-btn:has-text("نهج البلاغة")').click();
    await expect(page.locator('.mafatih-search-box').first()).toBeVisible({ timeout: 60000 });

    // No new server hits and no network requests for saved books.
    expect(serverHits.length).toBe(serverHitsBeforeOffline);
    const offlineRequests = bookRequests.slice(requestsBeforeOffline);
    expect(offlineRequests).not.toContain(MIZAN_SURAH_1_URL);
    expect(offlineRequests).not.toContain(MAFATIH_BOOK_URL);
    expect(offlineRequests).not.toContain(NAHJ_BOOK_URL);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

// Offline from the start: no saved copies, so each book shows the offline error.
test('fake books server: offline error when no copy is saved', async ({ page, context }) => {
  const server = http.createServer(async (_req, res) => {
    res.writeHead(404, { 'access-control-allow-origin': '*' });
    res.end('not found');
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;

  let online = true;
  const handleRoute = async (route: import('@playwright/test').Route) => {
    if (!online) {
      await route.abort('internetdisconnected');
      return;
    }
    const url = route.request().url();
    const prefix = url.startsWith(RAW_PREFIX) ? RAW_PREFIX : JSDELIVR_PREFIX;
    const rel = url.slice(prefix.length);
    const response = await fetch(`http://127.0.0.1:${port}/books/${rel}`);
    const body = Buffer.from(await response.arrayBuffer());
    await route.fulfill({
      status: response.status,
      contentType: response.headers.get('content-type') || 'application/octet-stream',
      headers: { 'access-control-allow-origin': '*' },
      body,
    });
  };
  await context.route(`${RAW_PREFIX}**`, handleRoute);
  await context.route(`${JSDELIVR_PREFIX}**`, handleRoute);

  try {
    await page.addInitScript(() => {
      const now = new Date();
      const key = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
      try {
        window.localStorage.setItem('elquraanelkareem:ayah-of-day', key);
      } catch {
        // Ignore storage failures.
      }
    });

    // Install the app shell while online.
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await page.waitForFunction(
      async () => {
        if (!('serviceWorker' in navigator)) return false;
        const reg = await navigator.serviceWorker.getRegistration();
        return !!reg && !!reg.active;
      },
      null,
      { timeout: 120000 },
    );
    await page.waitForTimeout(2000);

    // Now go offline before opening any unsaved book.
    online = false;
    await context.setOffline(true);

    await page.goto('/');
    await page.waitForLoadState('domcontentloaded');

    // Tafsir (Muyassar) shows the offline message.
    await page.locator('button.nav-link:has-text("تفاسير")').click();
    await page.waitForLoadState('domcontentloaded');
    await page.locator('#tafsir-tab-muyassar').click();
    await expect(
      page.getByText('هذا الكتاب يحتاج إلى اتصال بالإنترنت للتنزيل أول مرة.').first(),
    ).toBeVisible({ timeout: 60000 });

    // Mafatih shows the offline message.
    await page.locator('button.nav-link:has-text("المكتبة")').click();
    await page.waitForLoadState('domcontentloaded');
    await page.locator('button.library-home-btn:has-text("مفاتيح الجنان")').click();
    await expect(
      page.getByText('هذا الكتاب يحتاج إلى اتصال بالإنترنت للتنزيل أول مرة.').first(),
    ).toBeVisible({ timeout: 60000 });

    // Nahj shows the offline message.
    await page.locator('button.library-home-btn:has-text("نهج البلاغة")').click();
    await expect(
      page.getByText('هذا الكتاب يحتاج إلى اتصال بالإنترنت للتنزيل أول مرة.').first(),
    ).toBeVisible({ timeout: 60000 });
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});