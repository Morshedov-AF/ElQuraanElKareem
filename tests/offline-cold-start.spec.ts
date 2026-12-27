import { test, expect } from '@playwright/test';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, normalize, sep } from 'node:path';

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

test('offline cold start: Quran, Tafsir, Mafatih, and Nahj open from saved copies', async ({
  page,
  context,
}) => {
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', 'http://127.0.0.1');
      const rel = decodeURIComponent(url.pathname).replace(/^\/books\//, '');
      const filePath = normalize(join(BOOKS_ROOT, rel));
      if (filePath !== BOOKS_ROOT && !filePath.startsWith(BOOKS_ROOT + sep)) {
        res.writeHead(403);
        res.end();
        return;
      }
      const data = await readFile(filePath);
      const type = filePath.endsWith('.jsonz') ? 'application/octet-stream' : 'application/json';
      res.writeHead(200, { 'content-type': type, 'access-control-allow-origin': '*' });
      res.end(data);
    } catch {
      res.writeHead(404, { 'access-control-allow-origin': '*' });
      res.end('not found');
    }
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

    // 1. Online first visit: install and activate the service worker.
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

    // 2. While online, open Tafsir so its book downloads and is saved.
    await page.locator('button.nav-link:has-text("تفاسير")').click();
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('.tafsir-ayah-body').first()).toBeVisible({ timeout: 120000 });

    // 3. While online, open Mafatih so its book downloads and is saved.
    await page.locator('button.nav-link:has-text("المكتبة")').click();
    await page.waitForLoadState('domcontentloaded');
    await page.locator('button.library-home-btn:has-text("مفاتيح الجنان")').click();
    await expect(page.locator('.mafatih-search-box, .mafatih-page-count, .mafatih-body').first()).toBeVisible({
      timeout: 120000,
    });

    // 4. While online, open Nahj so its book downloads and is saved.
    await page.locator('button.library-home-btn:has-text("نهج البلاغة")').click();
    await expect(page.locator('.mafatih-search-box, .mafatih-body').first()).toBeVisible({ timeout: 120000 });

    // 5. Go offline and reload (cold start from cache).
    online = false;
    await context.setOffline(true);
    await page.reload();
    await page.waitForLoadState('domcontentloaded');

    // 6. Quran opens from cache.
    await expect(page.getByText(/بِسْمِ/).first()).toBeVisible({ timeout: 30000 });

    // 7. Tafsir opens from the saved copy.
    await page.locator('button.nav-link:has-text("تفاسير")').click();
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('.tafsir-ayah-body').first()).toBeVisible({ timeout: 30000 });

    // 8. Mafatih opens from the saved copy.
    await page.locator('button.nav-link:has-text("المكتبة")').click();
    await page.waitForLoadState('domcontentloaded');
    await page.locator('button.library-home-btn:has-text("مفاتيح الجنان")').click();
    await expect(page.locator('.mafatih-search-box, .mafatih-page-count, .mafatih-body').first()).toBeVisible({
      timeout: 30000,
    });

    // 9. Nahj opens from the saved copy.
    await page.locator('button.library-home-btn:has-text("نهج البلاغة")').click();
    await expect(page.locator('.mafatih-search-box, .mafatih-body').first()).toBeVisible({ timeout: 30000 });
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});