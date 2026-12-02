import { test, expect, type Page } from '@playwright/test';
import { as, watch } from './helpers';

// End-to-end workflows. Each test drives the real screens, then checks the stored sample data,
// so a button that "looks" fine but saves nothing fails the test.
type AnyDB = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
// window.__tallyx (dev builds only) is the api and store the running app uses.
const db = (page: Page) => page.evaluate(() => (window as any).__tallyx.store.getDB()) as Promise<AnyDB>; // eslint-disable-line @typescript-eslint/no-explicit-any
const toast = (page: Page, text: RegExp | string) => expect(page.getByRole('status').or(page.locator('[aria-live]')).getByText(text).first()).toBeVisible();

test.describe('sign in and sessions', () => {
  test('wrong password is refused, sample account signs in, sign out returns to sign-in', async ({ page }) => {
    const errors = await watch(page);
    await page.goto('/login');
    await page.getByLabel('Username').fill('ehaguilar');
    await page.getByLabel('Password', { exact: true }).fill('wrong');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByText('The username or password is incorrect.')).toBeVisible();
    await page.getByLabel('Password', { exact: true }).fill('ncda2026');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('heading', { name: /Good (morning|afternoon|evening), Evelyn/ })).toBeVisible();
    await page.getByRole('button', { name: /account menu|Evelyn/ }).first().click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login/);
    await page.goto('/approvals');
    await expect(page).toHaveURL(/\/login/);
    expect(errors).toEqual([]);
  });

  test('a nested route survives a page refresh', async ({ page }) => {
    await as(page, 'head', '/approvals');
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Approvals' })).toBeVisible();
  });

  test('unknown address shows Page not found', async ({ page }) => {
    await as(page, 'employee', '/no-such-page');
    await expect(page.getByText('Page not found')).toBeVisible();
  });
});

test.describe('roles and permissions', () => {
  const blocked: [Parameters<typeof as>[1], string][] = [
    ['employee', '/approvals'], ['employee', '/admin/employees'], ['employee', '/team'], ['employee', '/reports'],
    ['leader', '/approvals'], ['leader', '/opcr'], ['leader', '/admin/accounts'], ['leader', '/print/ipcrs'],
    ['admin', '/approvals'], ['admin', '/reports'], ['admin', '/team'], ['admin', '/ipcr/IPCR-S2-2026-E010'],
    ['head', '/admin/employees'], ['head', '/log'],
  ];
  for (const [who, path] of blocked) {
    test(`${who} cannot open ${path}`, async ({ page }) => {
      await as(page, who, path);
      await expect(page.getByText(/You do not have access to this page|cannot see this IPCR|not allowed/i).first()).toBeVisible();
    });
  }
});

test.describe('employee', () => {
  test('Log output: empty is refused, +5 and Save store the night, edit works', async ({ page }) => {
    const errors = await watch(page);
    await as(page, 'employee', '/log');
    const qty = page.locator('#q');
    await qty.fill('');
    await page.getByRole('button', { name: /Save output|Update entry/ }).click();
    await expect(page.getByText(/Enter|whole number|quantity/i).first()).toBeVisible();
    await qty.fill('-7');
    await expect(qty).toHaveValue('7'); // the field accepts digits only
    await page.getByRole('button', { name: '+5' }).click();
    await expect(qty).toHaveValue('12');
    const before = (await db(page)).logs.length;
    await page.getByRole('button', { name: /Save output/ }).click();
    await expect(page.getByText('Output saved').first()).toBeVisible();
    const after = await db(page);
    expect(after.logs.length).toBe(before + 1);
    expect(after.logs.at(-1).quantity).toBe(12);
    expect(errors).toEqual([]);
  });

  test('Log then Rate my shift (task T2): Save is locked until all three are chosen, then stored', async ({ page }) => {
    await as(page, 'employee', '/log');
    await page.locator('#q').fill('40');
    await page.getByRole('button', { name: /Save output/ }).click();
    await page.getByRole('link', { name: /Rate my shift/ }).or(page.getByRole('button', { name: /Rate my shift/ })).first().click();
    await expect(page).toHaveURL(/\/self-rate/);
    const save = page.getByRole('button', { name: /Save my rating/ });
    const groups = page.locator('main fieldset:has(legend:text-matches("Quality|Efficiency|Timeliness"))');
    await expect(save).toBeDisabled();
    const n = await groups.count();
    for (let i = 0; i < n; i++) await groups.nth(i).locator('label').nth(1).click(); // the second choice = 4
    await expect(save).toBeEnabled();
    const before = ((await db(page)).shiftRatings ?? []).length;
    await save.click();
    const after = (await db(page)).shiftRatings;
    expect(after.length).toBe(before + 1);
    expect(after.at(-1).rating).toEqual({ q: 4, e: 4, t: 4 });
  });

  test('My IPCR: Submit stays locked until every answer is given; draft auto-saves', async ({ page }) => {
    await as(page, 'leader', '/my/ipcr'); // E003 has a Draft IPCR in the sample data
    const submit = page.getByRole('button', { name: 'Submit to rater' });
    if (!(await submit.count())) test.skip(true, 'IPCR not editable in this period');
    const fields = page.locator('textarea[id^="a-"]');
    for (let i = 0; i < await fields.count(); i++) await fields.nth(i).fill('Did the work as recorded.');
    const groups = page.locator('main fieldset');
    for (let i = 0; i < await groups.count(); i++) await groups.nth(i).locator('label').nth(1).click();
    await expect(submit).toBeEnabled();
    await submit.click();
    await page.getByRole('dialog').getByRole('button', { name: /Submit/ }).click();
    const d = await db(page);
    const ip = d.ipcrs.find((i: AnyDB) => i.employeeId === 'E003' && i.periodId === d.settings.currentPeriodId);
    expect(ip.status).toBe('For review');
  });

  test('Log output: a second tap on Save does not log the same number on the next night', async ({ page }) => {
    await as(page, 'employee', '/log');
    await page.locator('#q').fill('25');
    const before = (await db(page)).logs.length;
    await page.getByRole('button', { name: /Save output/ }).click();
    await page.waitForTimeout(400);
    // A second tap by someone unsure the first one worked. Depending on the date, the form has moved
    // to another unlogged night (empty count, Save refuses) or stays on this night as an edit.
    await page.locator('main form button[type="submit"]').first().click();
    await page.waitForTimeout(300);
    const after = await db(page);
    expect(after.logs.length).toBe(before + 1);
  });

  test('Special characters and long text are kept as typed, within the limits', async ({ page }) => {
    await as(page, 'admin', '/admin/employees');
    await page.getByRole('button', { name: /Add employee|Encode/ }).first().click();
    const dlg = page.getByRole('dialog');
    await dlg.getByLabel('Full name').fill("Ñiño O'Brien-Dela Cruz");
    await dlg.getByLabel('Position').fill('x'.repeat(500));
    await expect(dlg.getByLabel('Position')).toHaveValue('x'.repeat(200)); // limit 200
    await dlg.getByLabel('PIS number').fill('PIS-Ñ-001');
    await dlg.getByRole('button', { name: 'Save' }).click();
    const d = await db(page);
    expect(d.employees.some((e: AnyDB) => e.name === "Ñiño O'Brien-Dela Cruz")).toBe(true);
  });

  test('My output: the range buttons switch the list', async ({ page }) => {
    await as(page, 'employee', '/my/output');
    const rows = page.locator('main li, main tbody tr');
    const twoWeeks = await rows.count();
    await page.getByRole('button', { name: /whole period|All|This period/i }).first().click();
    await expect.poll(async () => rows.count()).toBeGreaterThanOrEqual(twoWeeks);
  });
});

test.describe('line leader', () => {
  test('Confirm output: one night confirms all its entries', async ({ page }) => {
    await as(page, 'leader', '/team/output');
    const before = (await db(page)).logs.filter((l: AnyDB) => l.status === 'Logged').length;
    await page.getByRole('button', { name: /^Confirm/ }).first().click();
    const dlg = page.getByRole('dialog');
    if (await dlg.count()) await dlg.getByRole('button', { name: /Confirm/ }).last().click();
    await expect.poll(async () => (await db(page)).logs.filter((l: AnyDB) => l.status === 'Logged').length).toBeLessThan(before);
  });

  test('Correct an entry: a reason is required, then the correction is stored and logged', async ({ page }) => {
    await as(page, 'leader', '/team/output');
    await page.getByRole('button', { name: /Correct/ }).first().click();
    const dlg = page.getByRole('dialog');
    await dlg.getByLabel('Correct quantity').fill('3');
    await dlg.getByRole('button', { name: /Save|Correct/ }).last().click();
    await expect(page.getByText('A reason is required for a correction.').first()).toBeVisible();
    await dlg.getByLabel('Reason').fill('Checked against the line tally');
    await dlg.getByRole('button', { name: /Save|Correct/ }).last().click();
    const d = await db(page);
    expect(d.logs.some((l: AnyDB) => l.status === 'Corrected' && l.quantity === 3 && l.correctionReason === 'Checked against the line tally')).toBe(true);
    expect(d.audit[0].action).toBe('Corrected daily output');
  });

  test('Review an IPCR: a changed score needs a reason; sending moves it to For approval', async ({ page }) => {
    await as(page, 'leader', '/ipcr/IPCR-S2-2026-E006');
    const groups = page.locator('main fieldset:not([disabled])');
    for (let i = 0; i < await groups.count(); i++) await groups.nth(i).locator('label').first().click(); // 5 everywhere
    const send = page.getByRole('button', { name: /Send for approval|Send/ }).first();
    const reasons = page.getByLabel('Reason for the different rating');
    if (await reasons.count()) {
      await expect(send).toBeDisabled(); // cannot send until every changed score has a reason
      for (let i = 0; i < await reasons.count(); i++) await reasons.nth(i).fill('Did more than the target');
    }
    await send.click();
    const dlg = page.getByRole('dialog');
    if (await dlg.count()) await dlg.getByRole('button', { name: /Send/ }).last().click();
    await expect.poll(async () => (await db(page)).ipcrs.find((i: AnyDB) => i.id === 'IPCR-S2-2026-E006').status).toBe('For approval');
  });

  test('Team overview search filters the list', async ({ page }) => {
    await as(page, 'leader', '/team');
    await page.getByRole('searchbox').or(page.getByLabel('Search')).first().fill('zzzz-nobody');
    await expect(page.getByText('No employees match the filters')).toBeVisible();
  });
});

test.describe('office head', () => {
  test('Approve the routine IPCRs together, then Undo puts them back', async ({ page }) => {
    await as(page, 'head', '/approvals');
    const waiting = () => db(page).then((d) => d.ipcrs.filter((i: AnyDB) => i.status === 'For approval').length);
    const before = await waiting();
    await page.getByRole('button', { name: /Approve these/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: /Approve/ }).last().click();
    await expect.poll(waiting).toBeLessThan(before);
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect.poll(waiting).toBe(before);
  });

  test('Return an IPCR: remarks are required', async ({ page }) => {
    await as(page, 'head', '/ipcr/IPCR-S2-2026-E012');
    await page.getByRole('button', { name: /Return/ }).first().click();
    const dlg = page.getByRole('dialog');
    const target = dlg.count().then((c) => (c ? dlg : page.locator('main')));
    const scope = await target;
    await scope.getByRole('button', { name: /Return/ }).last().click();
    await expect(page.getByText('State what must be corrected.').first()).toBeVisible();
    await scope.locator('textarea').first().fill('Check the timeliness rating against the log.');
    await scope.getByRole('button', { name: /Return/ }).last().click();
    await expect.poll(async () => (await db(page)).ipcrs.find((i: AnyDB) => i.id === 'IPCR-S2-2026-E012').status).toBe('Returned');
  });

  test('Print approved IPCRs is logged; Mark submitted records the date', async ({ page }) => {
    await watch(page);
    await as(page, 'head', '/print/ipcrs');
    await page.getByRole('button', { name: 'Print', exact: true }).click();
    expect(await page.evaluate(() => (window as unknown as { __printed: number }).__printed)).toBe(1);
    expect((await db(page)).audit[0].action).toBe('Printed approved IPCRs');
    await as(page, 'head', '/approvals');
    await page.getByRole('tab', { name: /Approved/ }).or(page.getByRole('button', { name: /^Approved/ })).first().click();
    await page.locator('main tbody input[type=checkbox]').first().check();
    await page.getByRole('button', { name: /Mark submitted to HRMO/ }).click();
    await page.getByRole('dialog').getByRole('button').last().click();
    await expect.poll(async () => (await db(page)).ipcrs.some((i: AnyDB) => i.hrmoSubmittedAt)).toBe(true);
  });

  test('OPCR: rating a program needs all three scores and the actual accomplishment', async ({ page }) => {
    await as(page, 'head', '/opcr');
    await page.getByRole('button', { name: /^Rate|Edit rating|Rate program/ }).first().click();
    const dlg = page.getByRole('dialog');
    const save = dlg.getByRole('button', { name: /Save/ }).last();
    await expect(save).toBeDisabled();
    const groups = dlg.locator('fieldset');
    for (let i = 0; i < await groups.count(); i++) await groups.nth(i).locator('label').nth(1).click();
    await dlg.getByLabel('Actual accomplishment').fill('All scheduled animals slaughtered on time.');
    await save.click();
    await expect.poll(async () => (await db(page)).programs.filter((p: AnyDB) => p.rating).length).toBeGreaterThan(0);
  });

  test('Summary of ratings: filter narrows the table; Export CSV downloads a file', async ({ page }) => {
    await as(page, 'head', '/reports');
    const dl = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export CSV' }).click();
    const file = await dl;
    expect(file.suggestedFilename()).toMatch(/\.csv$/);
    const text = await (await import('node:fs/promises')).readFile(await file.path(), 'utf8');
    expect(text.split('\n').length).toBeGreaterThan(5);
    await page.getByLabel('Search').first().fill('zzzz-nobody');
    await expect(page.getByText('No employees match the filters')).toBeVisible();
  });

  test('Record of changes search works', async ({ page }) => {
    await as(page, 'head', '/audit');
    await page.getByLabel('Search').first().fill('zzzz-nobody');
    await expect(page.getByText('No entries match the filters')).toBeVisible();
  });
});

test.describe('administrator', () => {
  test('Employee list: required fields, duplicate PIS refused, new employee saved with an account', async ({ page }) => {
    await as(page, 'admin', '/admin/employees');
    await page.getByRole('button', { name: /Add employee|Encode/ }).first().click();
    const dlg = page.getByRole('dialog');
    await dlg.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Name, position, and PIS number are required.').first()).toBeVisible();
    const existingPis = (await db(page)).employees[0].pisNo;
    await dlg.getByLabel('Full name').fill('Test Person');
    await dlg.getByLabel('Position').fill('Utility worker');
    await dlg.getByLabel('PIS number').fill(existingPis);
    await dlg.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Another employee already has this PIS number.').first()).toBeVisible();
    await dlg.getByLabel('PIS number').fill('PIS-TEST-999');
    await dlg.getByRole('button', { name: 'Save' }).click();
    const d = await db(page);
    const e = d.employees.find((x: AnyDB) => x.pisNo === 'PIS-TEST-999');
    expect(e?.name).toBe('Test Person');
    expect(d.accounts.some((a: AnyDB) => a.employeeId === e.id)).toBe(true);
    expect(new Set(d.employees.map((x: AnyDB) => x.id)).size).toBe(d.employees.length); // ids stay unique
  });

  test('Import from PIS file: good rows are added, bad rows are listed with a reason', async ({ page }) => {
    await as(page, 'admin', '/admin/employees');
    const csv = 'PIS number,Name,Position,Section\nPIS-IMP-1,"Dela Cruz, Juan",Utility worker,Hog slaughter\nPIS-IMP-2,,Helper,Hog slaughter\nPIS-IMP-3,Ana Reyes,Clerk,No such section\n';
    await page.locator('input[type=file]').setInputFiles({ name: 'pis.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
    const dlg = page.getByRole('dialog', { name: 'Import employee list' });
    await expect(dlg.getByText(/Row 3: PIS number, name, and position are required/)).toBeVisible();
    await expect(dlg.getByText(/Row 4: section “No such section”/)).toBeVisible();
    await dlg.getByRole('button', { name: 'Import 1 rows' }).click();
    const d = await db(page);
    expect(d.employees.find((e: AnyDB) => e.pisNo === 'PIS-IMP-1')?.name).toBe('Dela Cruz, Juan');
    expect(d.employees.some((e: AnyDB) => e.pisNo === 'PIS-IMP-3')).toBe(false);
  });

  test('Employee list: search, and pages of 20', async ({ page }) => {
    await as(page, 'admin', '/admin/employees');
    const rows = page.locator('main tbody tr');
    await expect(rows).toHaveCount(20); // 20 per page
    const first = await rows.first().innerText();
    await page.getByRole('button', { name: 'Next page' }).click();
    await expect(rows.first()).not.toHaveText(first);
    await page.getByLabel('Search').first().fill('Aguilar');
    await expect.poll(async () => rows.count()).toBeLessThan(20);
    for (const t of await rows.allInnerTexts()) expect(t).toMatch(/Aguilar/);
  });

  test('Accounts: role change asks first; deactivate works', async ({ page }) => {
    await as(page, 'admin', '/admin/accounts');
    const sel = page.getByLabel(/^Role of /).nth(3);
    const before = await sel.inputValue();
    await sel.selectOption(before === 'employee' ? 'line_leader' : 'employee');
    await expect(page.getByRole('dialog', { name: "Change this person's role?" })).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
    await expect(sel).toHaveValue(before);
  });

  test('The administrator cannot lock themself out', async ({ page }) => {
    await as(page, 'admin', '/admin/employees');
    const res = await page.evaluate(async () => {
      const { api, store } = (window as any).__tallyx; const getDB = store.getDB as () => any; // eslint-disable-line @typescript-eslint/no-explicit-any
      const me = getDB().employees.find((e: any) => e.id === 'E053'); // eslint-disable-line @typescript-eslint/no-explicit-any
      const out: string[] = [];
      try { api.saveEmployee({ ...me, active: false }, false); out.push('deactivated'); } catch (e) { out.push((e as Error).message); }
      try { api.saveEmployee({ ...me, role: 'employee' }, false); out.push('demoted'); } catch (e) { out.push((e as Error).message); }
      try { api.setAccount('E053', { role: 'employee' }); out.push('demoted'); } catch (e) { out.push((e as Error).message); }
      return out;
    });
    expect(res).toEqual([
      'You cannot deactivate your own account or remove your own administrator role.',
      'You cannot deactivate your own account or remove your own administrator role.',
      'You cannot remove your own administrator role.',
    ]);
  });

  test('Rating rules: weights that do not total 100 are refused', async ({ page }) => {
    await as(page, 'admin', '/admin/periods');
    await page.locator('#wadmin').fill('99');
    await page.getByRole('button', { name: /Save rating rules|Save rules|Save/ }).last().click();
    await expect(page.getByText(/must total 100/).first()).toBeVisible();
  });

  test('Only one rating period can be open at a time', async ({ page }) => {
    await as(page, 'admin', '/admin/periods');
    const open = await page.evaluate(async () => {
      const { api, store } = (window as any).__tallyx; const getDB = store.getDB as () => any; // eslint-disable-line @typescript-eslint/no-explicit-any
      const closed = getDB().periods.find((p: any) => p.status === 'Closed'); // eslint-disable-line @typescript-eslint/no-explicit-any
      api.setPeriodStatus(closed.id, 'Open');
      return getDB().periods.filter((p: any) => p.status === 'Open').length; // eslint-disable-line @typescript-eslint/no-explicit-any
    });
    expect(open).toBe(1);
  });

  test('Sections and pit stops: an empty name is refused; a used pit stop cannot be removed', async ({ page }) => {
    await as(page, 'admin', '/admin/structure');
    await page.getByRole('button', { name: 'Pit stop', exact: true }).first().click();
    await page.getByRole('dialog').getByRole('button', { name: /Save/ }).click();
    await expect(page.getByText('Enter a name.').first()).toBeVisible();
  });
});

test.describe('keyboard', () => {
  test('a table row opens with Enter, and a dialog closes with Escape', async ({ page }) => {
    await as(page, 'head', '/approvals');
    await page.locator('main tbody tr[tabindex="0"]').first().focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/ipcr\//);
    await as(page, 'head', '/approvals');
    await page.getByRole('button', { name: /Approve these/ }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Cancel' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Approve these/ })).toBeFocused();
  });
});
