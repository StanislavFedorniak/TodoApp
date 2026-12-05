import { createTask, expect, test } from './fixtures';

test.describe('task details panel', () => {
  test('opens from the task link and Escape returns focus to it', async ({ signedInPage: page, request, user }) => {
    const task = await createTask(request, user, 'Buy milk');
    await page.goto('/tasks');
    const link = page.getByRole('link', { name: task.title });

    await link.click();

    const panel = page.getByRole('complementary', { name: 'Task details' });
    await expect(panel).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`taskId=${task.id}`));
    await expect(panel.getByLabel('Title')).toBeFocused();
    await expect(panel.getByLabel('Title')).toHaveValue(task.title);

    await page.keyboard.press('Escape');

    await expect(panel).toBeHidden();
    await expect(page).not.toHaveURL(/taskId=/);
    await expect(link).toBeFocused();
  });

  test('saves an edited title', async ({ signedInPage: page, request, user }) => {
    const task = await createTask(request, user, 'Buy milk');
    await page.goto(`/tasks?taskId=${task.id}`);
    const title = page.getByRole('complementary', { name: 'Task details' }).getByLabel('Title');

    await title.fill('Buy oat milk');
    await title.press('Enter');

    await expect(page.getByRole('link', { name: 'Buy oat milk' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('link', { name: 'Buy oat milk' })).toBeVisible();
  });

  test('deletes a task and brings it back on undo', async ({ signedInPage: page, request, user }) => {
    const first = await createTask(request, user, 'First task');
    const second = await createTask(request, user, 'Second task');
    await page.goto(`/tasks?taskId=${first.id}`);

    await page.getByRole('button', { name: 'Delete task' }).click();

    await expect(page.getByRole('link', { name: first.title })).toHaveCount(0);
    await expect(page.getByRole('complementary', { name: 'Task details' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: second.title })).toBeFocused();

    await page.getByRole('button', { name: `Undo deleting ${first.title}` }).click();

    await expect(page.getByRole('link', { name: first.title })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('link', { name: first.title })).toBeVisible();
  });

  test.describe('on a narrow screen', () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test('is a modal dialog over an inert list', async ({ signedInPage: page, request, user }) => {
      const task = await createTask(request, user, 'Buy milk');
      await page.goto('/tasks');
      const link = page.getByRole('link', { name: task.title });

      await link.click();

      const dialog = page.getByRole('dialog', { name: 'Task details' });
      await expect(dialog).toBeVisible();
      await expect(dialog).toHaveAttribute('aria-modal', 'true');
      await expect(page.locator('app-task-list > div > .container')).toHaveAttribute('inert', '');
      // Role locators ignore `inert`, so check its effect directly: the list cannot take focus.
      const linkTakesFocus = await link.evaluate(el => {
        (el as HTMLElement).focus();
        return document.activeElement === el;
      });
      expect(linkTakesFocus).toBe(false);

      await dialog.getByRole('button', { name: 'Close task details' }).click();

      await expect(dialog).toBeHidden();
      await expect(link).toBeFocused();
    });
  });
});
