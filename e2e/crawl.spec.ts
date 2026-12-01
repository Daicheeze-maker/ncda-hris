import { test, expect } from '@playwright/test';
import { ROLE, ROUTES, as, watch } from './helpers';

// Opens every page for every role, then presses every enabled button in the page body one by one.
// Fails on crashes or console errors. Buttons with no visible effect are written to the report for a person to check.
for (const role of Object.keys(ROLE) as (keyof typeof ROLE)[]) {
  for (const route of ROUTES[role]) {
    test(`crawl ${role} ${route}`, async ({ page }, info) => {
      const errors = await watch(page);
      await as(page, role, route);
      await expect(page.getByText('You do not have access to this page')).toHaveCount(0);
      await expect(page.getByText('Page not found')).toHaveCount(0);
      const sel = 'main button:visible';
      const count = await page.locator(sel).count();
      const silent: string[] = [];
      for (let i = 0; i < count; i++) {
        await as(page, role, route); // fresh page for each button, so one click cannot hide the next button
        const b = page.locator(sel).nth(i);
        if (!(await b.count()) || !(await b.isEnabled())) continue;
        const label = ((await b.getAttribute('aria-label')) || (await b.innerText())).trim().replace(/\s+/g, ' ').slice(0, 40);
        if (/^sign out$/i.test(label)) continue;
        const before = await page.evaluate(() => location.href + '|' + document.body.innerHTML.length + '|' + (window as unknown as { __printed: number }).__printed);
        await b.click({ timeout: 3000 }).catch((e) => errors.push(`click failed "${label}": ${String(e).split('\n')[0]}`));
        await page.waitForTimeout(250);
        const after = await page.evaluate(() => location.href + '|' + document.body.innerHTML.length + '|' + (window as unknown as { __printed: number }).__printed);
        if (before === after) silent.push(label);
        await page.keyboard.press('Escape');
      }
      info.annotations.push({ type: 'buttons', description: String(count) });
      if (silent.length) info.annotations.push({ type: 'silent', description: silent.join(' ; ') });
      expect(errors, errors.join('\n')).toEqual([]);
    });
  }
}

test('crawl login page', async ({ page }) => {
  const errors = await watch(page);
  await page.goto('/login');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText(/incorrect|enter/i).first()).toBeVisible();
  expect(errors, errors.join('\n')).toEqual([]);
});
