import type { Page } from '@playwright/test';

export const ROLE = { employee: 'E006', leader: 'E003', master: 'E002', head: 'E001', admin: 'E053' } as const;

/** Every route each role can open from its menu (from App.tsx and Layout.tsx). */
export const ROUTES: Record<keyof typeof ROLE, string[]> = {
  employee: ['/', '/log', '/self-rate', '/my/output', '/my/targets', '/my/ipcr', '/profile'],
  leader: ['/', '/team', '/team/output', '/team/reviews', '/targets', '/my/targets', '/my/ipcr', '/profile'],
  master: ['/', '/team', '/team/reviews', '/targets', '/my/targets', '/my/ipcr', '/profile'],
  head: ['/', '/approvals', '/targets', '/opcr', '/audit', '/team', '/team/reviews', '/reports', '/print/ipcrs', '/profile'],
  admin: ['/', '/admin/employees', '/admin/accounts', '/admin/structure', '/admin/periods', '/admin/audit', '/print/ipcrs', '/my/targets', '/my/ipcr', '/profile'],
};

/** Collects uncaught errors and console errors; window.print is stubbed so it never blocks. */
export async function watch(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  // A request cut off by our own fast reloads (net::ERR_ABORTED) is not an app error; any other failure is.
  page.on('requestfailed', (r) => { const why = r.failure()?.errorText ?? ''; if (!why.includes('ERR_ABORTED')) errors.push(`requestfailed: ${r.url()} (${why})`); });
  await page.addInitScript(() => { (window as unknown as { __printed: number }).__printed = 0; window.print = () => { (window as unknown as { __printed: number }).__printed++; }; });
  return errors;
}

/** Signs in a sample account through the dev-only ?as= helper. */
export async function as(page: Page, who: keyof typeof ROLE, path = '/') {
  await page.goto(`${path}${path.includes('?') ? '&' : '?'}as=${ROLE[who]}`);
  await page.locator('main').first().waitFor();
}
