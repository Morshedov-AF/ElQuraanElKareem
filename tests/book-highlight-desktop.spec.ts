import { test, expect, type Page } from '@playwright/test';

function luminance(color: string): number {
  const nums = color.match(/[\d.]+/g)!.slice(0, 3).map(Number);
  const [r, g, b] = nums.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(a: string, b: string): number {
  const l1 = luminance(a);
  const l2 = luminance(b);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

async function checkBookHighlight(page: Page, tab: string, query: string) {
  await page.locator(`button.misc-tab:has-text("${tab}")`).click();

  const search = page.locator('#mafatih-search-input');
  await expect(search).toBeVisible({ timeout: 30000 });
  await search.fill(query);

  // Pick a text result so the body page contains highlighted text.
  const textResult = page
    .locator('.mafatih-search-item')
    .filter({ has: page.locator('.mafatih-search-kind', { hasText: /^نص$/ }) })
    .first();
  await expect(textResult).toBeVisible({ timeout: 30000 });
  await textResult.click();

  const mark = page.locator('.mafatih-body .mafatih-match').first();
  await expect(mark).toBeVisible({ timeout: 30000 });

  const info = await page.evaluate(() => {
    const m = document.querySelector('.mafatih-body .mafatih-match') as HTMLElement;
    const s = getComputedStyle(m);
    const r = m.getBoundingClientRect();
    const body = m.closest('.mafatih-body') as HTMLElement;
    const br = body.getBoundingClientRect();
    return {
      bg: s.backgroundColor,
      color: s.color,
      paddingTop: s.paddingTop,
      paddingLeft: s.paddingLeft,
      radius: s.borderRadius,
      boxDecorationBreak: s.boxDecorationBreak,
      markLeft: r.left,
      markRight: r.right,
      bodyLeft: br.left,
      bodyRight: br.right,
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      innerWidth: window.innerWidth,
    };
  });

  // Desktop layout check.
  expect(info.innerWidth).toBe(1280);
  expect(info.markLeft).toBeGreaterThanOrEqual(info.bodyLeft - 1);
  expect(info.markRight).toBeLessThanOrEqual(info.bodyRight + 1);
  expect(info.scrollWidth).toBeLessThanOrEqual(info.clientWidth + 1);

  // Visible mark styling.
  expect(info.paddingTop).toBe('1px');
  expect(info.paddingLeft).toBe('2px');
  expect(info.radius).toBe('4px');
  expect(info.boxDecorationBreak).toBe('clone');

  // Light-theme contrast.
  expect(contrastRatio(info.bg, info.color)).toBeGreaterThanOrEqual(4.5);

  // Night-theme contrast.
  const night = await page.evaluate(() => {
    document.documentElement.setAttribute('data-theme', 'night');
    const m = document.querySelector('.mafatih-body .mafatih-match') as HTMLElement;
    const s = getComputedStyle(m);
    const result = { bg: s.backgroundColor, color: s.color };
    document.documentElement.removeAttribute('data-theme');
    return result;
  });
  expect(contrastRatio(night.bg, night.color)).toBeGreaterThanOrEqual(4.5);
}

test('desktop 1280px highlight styling in Mafatih and Nahj', async ({ page }) => {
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

  await page.goto('/', { waitUntil: 'networkidle' });
  await page.locator('button.nav-link:has-text("متفرقات")').click();

  await checkBookHighlight(page, 'مفاتيح الجنان', 'رجب');
  await checkBookHighlight(page, 'نهج البلاغة', 'الله');
});
