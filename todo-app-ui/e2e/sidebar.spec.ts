import { createCategory, createTask, expect, test } from './fixtures';

test.describe('sidebar', () => {
  test('created and deleted categories update the sidebar and the task details', async ({ signedInPage: page, request, user }) => {
    const task = await createTask(request, user, 'Pay rent');
    await page.goto('/tasks');
    const lists = page.getByRole('navigation', { name: 'Lists' });

    await page.getByLabel('New category name').fill('Home');
    await page.getByRole('button', { name: 'Add category' }).click();
    await expect(lists.getByRole('link', { name: 'Home' })).toBeVisible();

    await page.getByRole('link', { name: task.title }).click();
    const category = page.getByLabel('Category', { exact: true });
    const taskRow = page.getByRole('listitem').filter({ has: page.getByRole('link', { name: task.title }) });
    await category.selectOption({ label: 'Home' });
    await expect(taskRow.getByText('Home')).toBeVisible();

    await lists.getByRole('button', { name: 'Delete category Home' }).click();
    await page.getByRole('dialog', { name: 'Delete category?' }).getByRole('button', { name: 'Delete' }).click();

    await expect(lists.getByRole('link', { name: /^Home/ })).toHaveCount(0);
    await expect(category.getByRole('option', { name: 'Home' })).toHaveCount(0);
    await expect(category).toHaveValue('');
    await expect(taskRow.getByText('Home')).toHaveCount(0);
  });

  test('a new task in a category view goes into that category', async ({ signedInPage: page, request, user }) => {
    const work = await createCategory(request, user, 'Work');
    await page.goto(`/tasks/category/${work.id}`);

    await page.getByLabel('Add a task').fill('Write report');
    await page.getByRole('button', { name: 'Add task' }).click();

    await page.getByRole('link', { name: 'Write report' }).click();
    await expect(page.getByLabel('Category', { exact: true })).toHaveValue(work.id);
  });

  test('the active list is marked with aria-current', async ({ signedInPage: page, request, user }) => {
    const work = await createCategory(request, user, 'Work');
    await page.goto('/tasks');
    const lists = page.getByRole('navigation', { name: 'Lists' });
    const allTasks = lists.getByRole('link', { name: 'All tasks' });
    const workLink = lists.getByRole('link', { name: work.name });

    await expect(allTasks).toHaveAttribute('aria-current', 'page');
    await expect(workLink).not.toHaveAttribute('aria-current');

    await workLink.click();
    await expect(page.getByRole('heading', { level: 2, name: work.name })).toBeVisible();
    await expect(workLink).toHaveAttribute('aria-current', 'page');
    await expect(allTasks).not.toHaveAttribute('aria-current');
  });

  test('list links announce their active task count after the visible name', async ({ signedInPage: page, request, user }) => {
    const work = await createCategory(request, user, 'Work');
    const task = await createTask(request, user, 'Write report', work.id);
    await page.goto('/tasks');
    const lists = page.getByRole('navigation', { name: 'Lists' });
    const allTasks = lists.getByRole('link', { name: /^All tasks/ });
    const workLink = lists.getByRole('link', { name: /^Work/ });

    await expect(allTasks).toHaveAccessibleName('All tasks 1 active');
    await expect(workLink).toHaveAccessibleName('Work 1 active');

    await page.getByRole('checkbox', { name: `Completed: ${task.title}` }).check();
    await expect(allTasks).toHaveAccessibleName('All tasks');
    await expect(workLink).toHaveAccessibleName('Work');
  });

  test('category actions have at least 24×24 targets and a visible hover', async ({ signedInPage: page, request, user }) => {
    const work = await createCategory(request, user, 'Work');
    await page.goto('/tasks');
    const lists = page.getByRole('navigation', { name: 'Lists' });

    for (const name of [`Rename category ${work.name}`, `Delete category ${work.name}`]) {
      const button = lists.getByRole('button', { name });
      const box = await button.boundingBox();
      expect(box?.width, `${name} width`).toBeGreaterThanOrEqual(24);
      expect(box?.height, `${name} height`).toBeGreaterThanOrEqual(24);

      const background = () => button.evaluate(el => getComputedStyle(el).backgroundColor);
      const idle = await background();
      await button.hover();
      await expect.poll(background, { message: `${name} hover background` }).not.toBe(idle);
    }
  });

  test('the skip link is the first tab stop and moves focus to the main content', async ({ signedInPage: page }) => {
    await page.goto('/tasks');
    await expect(page.getByRole('heading', { level: 2, name: 'All tasks' })).toBeVisible();

    await page.keyboard.press('Tab');
    const skipLink = page.getByRole('link', { name: 'Skip to main content' });
    await expect(skipLink).toBeFocused();
    await expect(skipLink).toBeInViewport();

    await page.keyboard.press('Enter');
    await expect(page.getByRole('main')).toBeFocused();
  });
});
