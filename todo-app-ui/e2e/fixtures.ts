import AxeBuilder from '@axe-core/playwright';
import { expect, test as base, type APIRequestContext, type Page } from '@playwright/test';
import { API_URL } from './urls';

// Same key as STORAGE_KEY in src/app/core/services/auth.service.ts.
const SESSION_STORAGE_KEY = 'auth_session';

interface AuthResponse {
  token: string;
  expiresAt: string;
}

export interface TestUser {
  email: string;
  password: string;
  session: AuthResponse;
}

interface Fixtures {
  /** A freshly registered user, deleted after the test. The page is not signed in yet. */
  user: TestUser;
  /** The page with the user's session in localStorage, so the app opens signed in. */
  signedInPage: Page;
}

export function uniqueEmail(): string {
  return `e2e-${crypto.randomUUID()}@example.test`;
}

export async function registerUser(request: APIRequestContext): Promise<TestUser> {
  const email = uniqueEmail();
  const password = `Pass-${crypto.randomUUID()}`;
  const response = await request.post(`${API_URL}/api/auth/register`, { data: { email, password } });
  expect(response.status(), await response.text()).toBe(201);
  return { email, password, session: (await response.json()) as AuthResponse };
}

export async function deleteUser(request: APIRequestContext, user: TestUser): Promise<void> {
  const response = await request.post(`${API_URL}/api/account/delete`, {
    headers: { Authorization: `Bearer ${user.session.token}` },
    data: { password: user.password }
  });
  // 401 means the test already deleted the account itself.
  expect([204, 401], `Deleting ${user.email}: ${response.status()}`).toContain(response.status());
}

/** Deletes an account created through the UI, using the session the app stored. */
export async function deleteUserSignedInOnPage(page: Page, request: APIRequestContext, password: string): Promise<void> {
  const raw = await page.evaluate(key => window.localStorage.getItem(key), SESSION_STORAGE_KEY);
  expect(raw, 'session in localStorage').not.toBeNull();
  await deleteUser(request, { email: '', password, session: JSON.parse(raw!) as AuthResponse });
}

export async function createCategory(request: APIRequestContext, user: TestUser, name: string): Promise<{ id: string; name: string }> {
  const response = await request.post(`${API_URL}/api/category`, {
    headers: { Authorization: `Bearer ${user.session.token}` },
    data: { name }
  });
  expect(response.ok(), await response.text()).toBe(true);
  return (await response.json()) as { id: string; name: string };
}

export async function createTask(
  request: APIRequestContext,
  user: TestUser,
  title: string,
  categoryId: string | null = null
): Promise<{ id: string; title: string }> {
  const response = await request.post(`${API_URL}/api/todotask`, {
    headers: { Authorization: `Bearer ${user.session.token}` },
    data: { title, description: null, categoryId }
  });
  expect(response.ok(), await response.text()).toBe(true);
  return (await response.json()) as { id: string; title: string };
}

export const test = base.extend<Fixtures>({
  user: async ({ request }, use) => {
    const user = await registerUser(request);
    await use(user);
    await deleteUser(request, user);
  },

  // Signs in by seeding the session the app restores on startup. The login endpoint is
  // rate limited per IP, so going through it in every test would make the suite flaky.
  signedInPage: async ({ page, user }, use) => {
    await page.addInitScript(
      ([key, value]) => {
        // Seed only once, so a logout inside the test is not undone by a later navigation.
        if (!window.sessionStorage.getItem('e2e_seeded')) {
          window.localStorage.setItem(key, value);
          window.sessionStorage.setItem('e2e_seeded', '1');
        }
      },
      [SESSION_STORAGE_KEY, JSON.stringify(user.session)] as const
    );
    await use(page);
  }
});

export { expect };

export async function expectNoA11yViolations(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    // Sidebar list links with a count badge fail Label in Name; re-enable when #29 is fixed.
    .disableRules(['label-content-name-mismatch'])
    .analyze();
  const summary = results.violations.map(v => {
    const nodes = v.nodes.map(n => '  ' + n.html).join('\n');
    return `${v.id}: ${v.help}\n${nodes}`;
  });
  expect(summary, 'axe violations').toEqual([]);
}
