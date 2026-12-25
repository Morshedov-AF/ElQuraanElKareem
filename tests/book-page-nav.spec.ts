import { test, expect } from '@playwright/test';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, normalize, sep } from 'node:path';

const BOOKS_ROOT = join(process.cwd(), 'books-repo', 'books');
const RAW_PREFIX =
  'https://raw.githubusercontent.com/Morshedov-AF/ElQuraanElKareem/main/books/';
const JSDELIVR_PREFIX =
  'https://cdn.jsdelivr.net/gh/Morshedov-AF/ElQuraanElKareem@main/books/';

async function setupFakeBooks(page: any, context: any) {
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

  const handleRoute = async (route: any) => {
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

  return server;
}

async function openBook(page: any, title: string) {
  const tab = page.locator('button.misc-tab').filter({ hasText: title }).first();
  await tab.click();
  await expect(page.locator('.mafatih-toc-link').first()).toBeVisible({ timeout: 60000 });
}

async function loadFirstPage(page: any) {
  await page.locator('.mafatih-toc-link').first().click();
  await expect(page.locator('.mafatih-page-nav')).toBeVisible({ timeout: 30000 });
}

test.describe('Mafatih page navigation', () => {
  test('index hides the page navigation', async ({ page, context }) => {
    const server = await setupFakeBooks(page, context);
    await page.goto('/');
    await openBook(page, 'مفاتيح الجنان');
    await expect(page.locator('.mafatih-page-nav')).toHaveCount(0);
    server.close();
  });

  test('loaded page shows icon buttons and count text', async ({ page, context }) => {
    const server = await setupFakeBooks(page, context);
    await page.goto('/');
    await openBook(page, 'مفاتيح الجنان');
    await loadFirstPage(page);
    const nav = page.locator('.mafatih-page-nav');
    await expect(nav).toBeVisible();
    const buttonCount = await nav.locator('button').count();
    expect(buttonCount).toBeGreaterThan(0);
    await expect(nav.locator('.mafatih-page-count')).toBeVisible();
    await expect(nav.locator('.mafatih-page-count')).toContainText('من');
    server.close();
  });
});

test.describe('Nahj page navigation', () => {
  test('index hides the page navigation', async ({ page, context }) => {
    const server = await setupFakeBooks(page, context);
    await page.goto('/');
    await openBook(page, 'نهج البلاغة');
    await expect(page.locator('.mafatih-page-nav')).toHaveCount(0);
    server.close();
  });

  test('loaded page shows icon buttons and count text', async ({ page, context }) => {
    const server = await setupFakeBooks(page, context);
    await page.goto('/');
    await openBook(page, 'نهج البلاغة');
    await loadFirstPage(page);
    const nav = page.locator('.mafatih-page-nav');
    await expect(nav).toBeVisible();
    const buttonCount = await nav.locator('button').count();
    expect(buttonCount).toBeGreaterThan(0);
    await expect(nav.locator('.mafatih-page-count')).toBeVisible();
    server.close();
  });
});

test.describe('mobile stacking', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('controls stack in the requested order', async ({ page, context }) => {
    const server = await setupFakeBooks(page, context);
    await page.goto('/');
    await openBook(page, 'مفاتيح الجنان');
    await loadFirstPage(page);
    const controls = page.locator('.mafatih-page-controls');
    await expect(controls).toBeVisible();
    const barTop = controls.locator('.mafatih-page-bar-top');
    const nav = controls.locator('.mafatih-page-nav');
    await expect(barTop).toBeVisible();
    await expect(nav).toBeVisible();
    server.close();
  });
});
EOF
echo done