import { createCategory, expect, test } from './fixtures';
import type { Page } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 } });

async function openSidebar(page: Page) {
  await page.goto('/tasks');
  const toggle = page.getByRole('button', { name: 'Open navigation' });
  await toggle.click();
  const sidebar = page.getByRole('dialog', { name: 'TodoApp' });
  await expect(sidebar).toBeVisible();
  return { toggle, sidebar };
}

test.describe('sidebar offcanvas on a narrow screen', () => {
  test('is hidden until opened and covers only part of the screen', async ({ signedInPage: page }) => {
    await page.goto('/tasks');
    await expect(page.getByRole('navigation', { name: 'Lists' })).toBeHidden();

    const { toggle, sidebar } = await openSidebar(page);

    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const box = (await sidebar.boundingBox())!;
    expect(box.width).toBeLessThan(390);
  });

  test('moves focus in on open and back to the toggle on Escape', async ({ signedInPage: page }) => {
    const { toggle, sidebar } = await openSidebar(page);
    await expect(sidebar.getByRole('button', { name: 'Close navigation' })).toBeFocused();

    await page.keyboard.press('Escape');

    await expect(sidebar).toBeHidden();
    await expect(toggle).toBeFocused();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });

  test('closes on a backdrop click', async ({ signedInPage: page }) => {
    const { toggle, sidebar } = await openSidebar(page);

    // The backdrop is aria-hidden; click it where the sidebar does not cover it.
    await page.mouse.click(380, 400);

    await expect(sidebar).toBeHidden();
    await expect(toggle).toBeFocused();
  });

  test('closes after choosing a list', async ({ signedInPage: page, request, user }) => {
    const work = await createCategory(request, user, 'Work');
    const { sidebar } = await openSidebar(page);

    await sidebar.getByRole('link', { name: work.name }).click();

    await expect(sidebar).toBeHidden();
    await expect(page.getByRole('heading', { level: 2, name: work.name })).toBeVisible();
  });

  test('keeps Tab inside the open sidebar', async ({ signedInPage: page }) => {
    await openSidebar(page);
    const focusables = await page.locator('#appSidebar').locator('a[href], button:not([disabled]), input').count();

    for (let i = 0; i < focusables * 2 + 2; i++) {
      await page.keyboard.press('Tab');
      // Leaving the document (into the browser UI) is allowed; landing on page content behind the overlay is not.
      const where = await page.evaluate(() => {
        const active = document.activeElement;
        if (!active || active === document.body) return 'outside-page';
        return active.closest('#appSidebar') ? 'sidebar' : active.outerHTML.slice(0, 120);
      });
      expect(['sidebar', 'outside-page']).toContain(where);
    }
  });
});
