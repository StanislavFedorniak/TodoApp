import type { Page } from '@playwright/test';
import { createCategory, createTask, expect, expectNoA11yViolations, test } from './fixtures';

interface FocusStop {
  name: string;
  focusVisible: boolean;
}

async function pressTab(page: Page): Promise<FocusStop> {
  await page.keyboard.press('Tab');
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement;
    const style = getComputedStyle(el);
    const hasOutline = style.outlineStyle !== 'none' && Number.parseFloat(style.outlineWidth) > 0;
    const hasRing = style.boxShadow !== 'none';
    const label = el.getAttribute('aria-label')
      ?? (el.id ? document.querySelector(`label[for="${el.id}"]`)?.textContent : null)
      ?? el.textContent;
    return {
      name: (label ?? '').replaceAll(/\s+/g, ' ').trim(),
      focusVisible: el.matches(':focus-visible') && (hasOutline || hasRing)
    };
  });
}

test('keyboard: tab order follows the layout and every stop shows focus', async ({ signedInPage: page, request, user }) => {
  const work = await createCategory(request, user, 'Work');
  await createTask(request, user, 'Write report', work.id);
  await page.goto('/tasks');
  await expect(page.getByRole('link', { name: 'Write report' })).toBeVisible();
  const stops: FocusStop[] = [];
  for (let i = 0; i < 11; i++) {
    stops.push(await pressTab(page));
  }

  // Empty-field submit buttons ("Add", "Add task") are disabled and correctly skipped.
  expect(stops.map(s => s.name)).toEqual([
    'Skip to main content',
    'All tasks, 1 active',
    'Work, 1 active',
    'Rename category Work',
    'Delete category Work',
    'New category name',
    'Account',
    'Log out',
    'Add a task',
    'Completed: Write report',
    'Write report'
  ]);
  expect(stops.filter(s => !s.focusVisible).map(s => s.name), 'stops without a visible focus indicator').toEqual([]);
});

test.describe('axe', () => {
  test('login', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test('register', async ({ page }) => {
    await page.goto('/register');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test('task list with active and completed tasks', async ({ signedInPage: page, request, user }) => {
    const work = await createCategory(request, user, 'Work');
    await createTask(request, user, 'Write report', work.id);
    const done = await createTask(request, user, 'Send invoice');
    await page.goto('/tasks');
    // Completing a task opens the Completed section, so both sections are checked.
    await page.getByRole('switch', { name: `Completed: ${done.title}` }).check();
    await expect(page.getByRole('switch', { name: `Completed: ${done.title}` })).toBeChecked();

    await expectNoA11yViolations(page);
  });

  test('task details panel', async ({ signedInPage: page, request, user }) => {
    const task = await createTask(request, user, 'Buy milk');
    await page.goto(`/tasks?taskId=${task.id}`);
    await expect(page.getByRole('complementary', { name: 'Task details' })).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test('account', async ({ signedInPage: page }) => {
    await page.goto('/account');
    await expect(page.getByRole('heading', { level: 2 }).first()).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test.describe('on a narrow screen', () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test('open sidebar', async ({ signedInPage: page }) => {
      await page.goto('/tasks');
      await page.getByRole('button', { name: 'Open navigation' }).click();
      await expect(page.getByRole('dialog', { name: 'TodoApp' })).toBeVisible();
      await expectNoA11yViolations(page);
    });

    test('task details overlay', async ({ signedInPage: page, request, user }) => {
      const task = await createTask(request, user, 'Buy milk');
      await page.goto(`/tasks?taskId=${task.id}`);
      await expect(page.getByRole('dialog', { name: 'Task details' })).toBeVisible();
      await expectNoA11yViolations(page);
    });
  });
});
