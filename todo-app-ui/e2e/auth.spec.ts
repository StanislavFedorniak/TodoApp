import { createCategory, deleteUserSignedInOnPage, expect, test, uniqueEmail } from './fixtures';

test.describe('auth screens', () => {
  for (const path of ['/login', '/register']) {
    test(`${path} is shown without the app shell`, async ({ page }) => {
      await page.goto(path);

      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.getByRole('navigation', { name: 'Lists' })).toHaveCount(0);
      await expect(page.getByRole('link', { name: 'Skip to main content' })).toHaveCount(0);
    });
  }

  test('categories of a previous user are not visible after logout', async ({ signedInPage: page, request, user }) => {
    const category = await createCategory(request, user, 'Previous user list');
    await page.goto('/tasks');
    const lists = page.getByRole('navigation', { name: 'Lists' });
    await expect(lists.getByRole('link', { name: category.name })).toBeVisible();

    await page.getByRole('button', { name: 'Log out' }).click();
    await expect(page).toHaveURL(/\/login$/);

    await page.getByRole('link', { name: 'Create one' }).click();
    const password = 'Second-user-pass';
    await page.getByLabel('Email').fill(uniqueEmail());
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Create account' }).click();

    try {
      await expect(page).toHaveURL(/\/tasks$/);
      await expect(lists.getByText('No categories yet.')).toBeVisible();
      await expect(lists.getByRole('link', { name: category.name })).toHaveCount(0);
    } finally {
      await deleteUserSignedInOnPage(page, request, password);
    }
  });
});
