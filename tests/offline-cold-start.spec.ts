import { test, expect } from '@playwright/test';

test('offline cold start: Quran, tafsir, and Mafatih open from cache', async ({ page, context }) => {
  // Avoid the "ayah of the day" popup blocking interactions.
  await page.addInitScript(() => {
    const now = new Date();
    const key = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
    try {
      window.localStorage.setItem('sakina:ayah-of-day', key);
    } catch {
      // Ignore storage failures.
    }
  });

  // 1. Online first visit: install and activate the service worker (precache).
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
  // Let the install's waitUntil (precache) finish.
  await page.waitForTimeout(2000);

  // 2. Go offline and reload (cold start from cache).
  await context.setOffline(true);
  await page.reload();
  await page.waitForLoadState('domcontentloaded');

  // 3. Quran opens from cache.
  await expect(page.getByText(/بِسْمِ/).first()).toBeVisible({ timeout: 30000 });

  // 4. Tafsir opens from cache.
  await page.locator('button.nav-link:has-text("تفاسير")').click();
  await page.waitForLoadState('domcontentloaded');
  // Default book (Mizan) first surah is open; wait for its tafsir body.
  await expect(page.locator('.tafsir-ayah-body').first()).toBeVisible({ timeout: 30000 });

  // 5. Mafatih opens from cache.
  await page.locator('button.nav-link:has-text("متفرقات")').click();
  await page.waitForLoadState('domcontentloaded');
  await page.locator('button.misc-tab:has-text("مفاتيح الجنان")').click();
  await expect(
    page.locator('.mafatih-book-title, .mafatih-page-count, .mafatih-body').first(),
  ).toBeVisible({ timeout: 30000 });

  // Open one book page to confirm page text also comes from cache.
  const firstToc = page.locator('.mafatih-toc-link').first();
  if (await firstToc.count()) {
    await firstToc.click();
    await expect(page.locator('.mafatih-body').first()).toBeVisible({ timeout: 30000 });
  }
});