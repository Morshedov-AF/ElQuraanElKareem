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
const VERSION_URL =
  'https://raw.githubusercontent.com/Morshedov-AF/ElQuraanElKareem/main/books/version.json';
const MIZAN_SURAH_1_URL =
  'https://raw.githubusercontent.com/Morshedov-AF/ElQuraanElKareem/main/books/tafsir/mizan/1.jsonz';

test('fake books server: surah download, offline saved copy, and offline error', async ({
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

  // Redirect GitHub requests to the fake local server. When the test is
  // offline, fail them so the app must use its saved copy.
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
        window.localStorage.setItem('sakina:ayah-of-day', key);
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

    // 2. Open tafsir (Mizan) surah 1. It downloads from the fake server.
    await page.locator('button.nav-link:has-text("تفاسير")').click();
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('.tafsir-ayah-body').first()).toBeVisible({ timeout: 60000 });

    // The fake server served the surah file, and the copy is in Cache Storage.
    expect(serverHits).toContain('/books/tafsir/mizan/1.jsonz');
    await expect
      .poll(async () =>
        page.evaluate(async (url) => {
          const cache = await caches.open('sakina-books-v1');
          return Boolean(await cache.match(url));
        }, MIZAN_SURAH_1_URL),
      )
      .toBe(true);

    // 3. Go offline, reload, and open tafsir again. The saved copy must load.
    online = false;
    await context.setOffline(true);
    const serverHitsBeforeOffline = serverHits.length;
    const requestsBeforeOffline = bookRequests.length;

    await page.reload();
    await page.waitForLoadState('domcontentloaded');
    await page.locator('button.nav-link:has-text("تفاسير")').click();
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('.tafsir-ayah-body').first()).toBeVisible({ timeout: 60000 });

    // No new server hit and no network request for the saved surah.
    expect(serverHits.length).toBe(serverHitsBeforeOffline);
    expect(bookRequests.slice(requestsBeforeOffline)).not.toContain(MIZAN_SURAH_1_URL);

    // 4. Switch to an unsaved book (Muyassar) while offline. It must show the
    //    offline message because no saved copy exists.
    await page.locator('#tafsir-tab-muyassar').click();
    await expect(
      page.getByText('هذا الكتاب يحتاج إلى اتصال بالإنترنت للتنزيل أول مرة.').first(),
    ).toBeVisible({ timeout: 60000 });
    expect(serverHits.length).toBe(serverHitsBeforeOffline);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
