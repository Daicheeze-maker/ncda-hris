import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { ROLE, ROUTES, as, watch } from './helpers';

// Every page, every role, at the four sizes from the QA brief.
// Checks: no sideways scroll, no console errors, and axe-core finds no WCAG 2.2 A/AA violations.
const SIZES = { desktop: [1920, 1080], laptop: [1366, 768], tablet: [768, 1024], mobile: [390, 844] } as const;
const AXE = readFileSync('node_modules/axe-core/axe.min.js', 'utf8');
// The print preview is an A4 page layout; on a phone it scrolls sideways on purpose.
const A4 = '/print/ipcrs';

for (const [size, [w, h]] of Object.entries(SIZES)) {
  for (const role of Object.keys(ROLE) as (keyof typeof ROLE)[]) {
    test(`${size} · ${role}`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      const errors = await watch(page);
      const problems: string[] = [];
      for (const route of ROUTES[role]) {
        await as(page, role, route);
        const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        if (over > 1 && !(route === A4 && w < 800)) problems.push(`${route}: ${over}px sideways scroll`);
        await page.addScriptTag({ content: AXE });
        const v = await page.evaluate(async () => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const r = await (window as any).axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } });
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          return r.violations.map((x: any) => `${x.id} (${x.nodes.length}): ${x.nodes[0]?.target}`);
        });
        v.forEach((x: string) => problems.push(`${route}: axe ${x}`));
      }
      expect([...problems, ...errors], [...problems, ...errors].join('\n')).toEqual([]);
    });
  }
}
