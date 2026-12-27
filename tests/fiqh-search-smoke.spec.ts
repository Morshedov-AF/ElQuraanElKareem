import { test, expect } from '@playwright/test';

test('Fiqh search navigates and highlights', async ({ page }) => {
  await page.goto('http://127.0.0.1:3000/');
  // open library
  await page.getByRole('button', { name: 'المكتبة' }).click();
  // open fiqh tab
  await page.getByRole('button', { name: 'فقه' }).click();
  // type a query
  const input = page.locator('input[aria-label*="بحث"]').first();
  await input.fill('الصلاة');
  await page.waitForTimeout(400);
  // click next
  await page.getByRole('button', { name: 'النتيجة التالية' }).click();
  // a section should be visible
  await expect(page.locator('.mafatih-match').first()).toBeVisible();
});
