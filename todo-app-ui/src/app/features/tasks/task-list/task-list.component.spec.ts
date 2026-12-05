import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Category } from '../../../core/models/category.model';
import { TodoTask } from '../../../core/models/task.model';
import { CategoryStore } from '../../../core/stores/category.store';
import { TaskStore } from '../../../core/stores/task.store';
import { API_URL } from '../../../core/tokens/api-url.token';
import { ToastService } from '../../../shared/toast/toast.service';
import { ModalOverlay } from '../../layout/shell/modal-overlay';
import { TaskListComponent } from './task-list.component';

const API = 'http://localhost/api';

describe('TaskListComponent', () => {
  let httpTesting: HttpTestingController;
  let largeScreen: boolean;

  const work: Category = { id: 'c1', name: 'Work' };
  const home: Category = { id: 'c2', name: 'Home' };
  const report: TodoTask = { id: 't1', title: 'Report', description: null, isCompleted: false, categoryId: 'c1' };
  const milk: TodoTask = { id: 't2', title: 'Buy milk', description: null, isCompleted: false, categoryId: null };

  beforeEach(() => {
    // jsdom does not implement matchMedia; the tests run as on a wide screen unless a test says otherwise.
    largeScreen = true;
    vi.stubGlobal('matchMedia', vi.fn(() => ({
      matches: largeScreen,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn()
    })));

    TestBed.configureTestingModule({
      providers: [
        CategoryStore,
        TaskStore,
        ModalOverlay,
        provideRouter([
          { path: 'tasks', component: TaskListComponent },
          { path: 'tasks/category/:categoryId', component: TaskListComponent }
        ], withComponentInputBinding()),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_URL, useValue: API }
      ]
    });

    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
    vi.unstubAllGlobals();
  });

  function loadStores(categories: Category[], tasks: TodoTask[]) {
    TestBed.inject(CategoryStore).load();
    httpTesting.expectOne(`${API}/Category`).flush(categories);
    TestBed.inject(TaskStore).load();
    httpTesting.expectOne(`${API}/TodoTask`).flush(tasks);
  }

  async function open(url: string) {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url, TaskListComponent);
    return { harness, element: harness.routeNativeElement as HTMLElement };
  }

  const titles = (element: HTMLElement) =>
    Array.from(element.querySelectorAll('a[id^="open-"]')).map(a => a.textContent?.trim());

  const panel = (element: HTMLElement) => element.querySelector<HTMLElement>('app-task-details');

  const deleteButton = (element: HTMLElement) =>
    Array.from(panel(element)!.querySelectorAll('button')).find(b => b.textContent?.trim() === 'Delete task')!;

  it('should show every task under the All tasks title', async () => {
    loadStores([work, home], [report, milk]);
    const { element } = await open('/tasks');

    expect(element.querySelector('h2')?.textContent?.trim()).toBe('All tasks');
    expect(titles(element)).toEqual(['Report', 'Buy milk']);
  });

  it('should show only the tasks of the category in the route', async () => {
    loadStores([work, home], [report, milk]);
    const { element } = await open('/tasks/category/c1');

    expect(element.querySelector('h2')?.textContent?.trim()).toBe('Work');
    expect(titles(element)).toEqual(['Report']);
  });

  it('should follow the route when switching between categories', async () => {
    loadStores([work, home], [report, milk]);
    const { harness, element } = await open('/tasks/category/c1');

    await harness.navigateByUrl('/tasks/category/c2');

    expect(element.querySelector('h2')?.textContent?.trim()).toBe('Home');
    expect(element.textContent).toContain('No tasks in this list yet.');
  });

  it('should tell an empty account apart from an empty category', async () => {
    loadStores([work], []);
    const { element } = await open('/tasks');

    expect(element.textContent).toContain('No tasks yet. Create one above!');
  });

  it('should show a not found state for an unknown category', async () => {
    loadStores([work], [report]);
    const { element } = await open('/tasks/category/missing');

    expect(element.querySelector('h2')?.textContent?.trim()).toBe('List not found');
    expect(element.querySelector('a[href="/tasks"]')).not.toBeNull();
    expect(element.querySelector('app-task-form')).toBeNull();
  });

  it('should not report a category as missing before categories have loaded', async () => {
    const { element } = await open('/tasks/category/c1');

    expect(element.textContent).not.toContain('List not found');
  });

  it('should create a task in the current category from the single quick add field', async () => {
    loadStores([work, home], []);
    const { harness, element } = await open('/tasks/category/c1');

    const title = element.querySelector<HTMLInputElement>('#newTaskTitle')!;
    title.value = '  Report  ';
    title.dispatchEvent(new Event('input'));
    harness.detectChanges();
    element.querySelector<HTMLFormElement>('app-task-form form')!
      .dispatchEvent(new Event('submit', { cancelable: true }));

    const request = httpTesting.expectOne({ method: 'POST', url: `${API}/TodoTask` });
    expect(request.request.body).toEqual({ title: 'Report', description: null, categoryId: 'c1' });
    request.flush(report);
    await harness.fixture.whenStable();

    expect(titles(element)).toEqual(['Report']);
    expect(title.value).toBe('');
  });

  it('should not submit a whitespace-only title', async () => {
    loadStores([work], []);
    const { harness, element } = await open('/tasks');

    const title = element.querySelector<HTMLInputElement>('#newTaskTitle')!;
    title.value = '   ';
    title.dispatchEvent(new Event('input'));
    harness.detectChanges();

    expect(element.querySelector<HTMLButtonElement>('app-task-form button[type="submit"]')!.disabled).toBe(true);
    expect(element.querySelector('#newTaskTitleError')?.textContent).toContain('Title is required.');
    httpTesting.expectNone({ method: 'POST' });
  });

  it('should render each task as a list row with a plain checkbox and a title link stretched over the row', async () => {
    loadStores([work], [report]);
    const { element } = await open('/tasks');

    const row = element.querySelector('#open-t1')!.closest('li')!;
    expect(row.parentElement!.classList).toContain('list-group');
    const checkbox = row.querySelector<HTMLInputElement>('#check-t1')!;
    expect(checkbox.type).toBe('checkbox');
    expect(checkbox.hasAttribute('role')).toBe(false);
    expect(checkbox.getAttribute('aria-label')).toBe('Completed: Report');
    expect(checkbox.closest('a')).toBeNull();
    expect(row.querySelector('#open-t1')!.classList).toContain('stretched-link');
  });

  it('should move a completed task into the collapsible Completed section', async () => {
    loadStores([work], [report, milk]);
    const { harness, element } = await open('/tasks');
    const completedSection = () => element.querySelector<HTMLElement>('#completedTasks');

    expect(completedSection()).toBeNull();

    element.querySelector<HTMLInputElement>('#check-t2')!.click();
    httpTesting.expectOne({ method: 'PUT', url: `${API}/TodoTask/t2` }).flush(null);
    await harness.fixture.whenStable();

    const toggle = element.querySelector<HTMLButtonElement>('button[aria-controls="completedTasks"]')!;
    expect(toggle.textContent).toContain('Completed');
    expect(toggle.textContent).toContain('1');
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(completedSection()!.textContent).toContain('Buy milk');
    expect(document.activeElement?.id).toBe('check-t2');

    toggle.click();
    await harness.fixture.whenStable();

    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(completedSection()!.hidden).toBe(true);
  });

  it('should offer to retry a failed load and move focus to the heading', async () => {
    TestBed.inject(CategoryStore).load();
    httpTesting.expectOne(`${API}/Category`).flush([work]);
    TestBed.inject(TaskStore).load();
    httpTesting.expectOne(`${API}/TodoTask`).flush(null, { status: 500, statusText: 'Server Error' });
    const { harness, element } = await open('/tasks');

    expect(element.querySelector('[role="alert"]')?.textContent).toContain('Failed to load tasks.');
    expect(element.textContent).not.toContain('No tasks yet');

    const retry = Array.from(element.querySelectorAll('button')).find(b => b.textContent?.trim() === 'Retry')!;
    retry.click();
    expect(document.activeElement).toBe(element.querySelector('h2'));

    httpTesting.expectOne(`${API}/TodoTask`).flush([report]);
    await harness.fixture.whenStable();

    expect(element.querySelector('[role="alert"]')).toBeNull();
    expect(titles(element)).toEqual(['Report']);
  });

  it('should report a failed action in a toast', async () => {
    loadStores([work], [report]);
    const { harness, element } = await open('/tasks');

    element.querySelector<HTMLInputElement>('#check-t1')!.click();
    httpTesting
      .expectOne({ method: 'PUT', url: `${API}/TodoTask/t1` })
      .flush({ detail: 'Task not found.' }, { status: 404, statusText: 'Not Found' });
    await harness.fixture.whenStable();

    expect(TestBed.inject(ToastService).toasts().map(t => t.message)).toEqual(['Task not found.']);
    expect(element.querySelector('[role="alert"]')).toBeNull();
  });

  it('should open the details panel from the task link and keep the open task in the URL', async () => {
    loadStores([work], [report, milk]);
    const { harness, element } = await open('/tasks/category/c1');
    document.body.appendChild(element);

    expect(panel(element)).toBeNull();

    element.querySelector<HTMLAnchorElement>('#open-t1')!.click();
    await harness.fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/tasks/category/c1?taskId=t1');
    expect(panel(element)!.getAttribute('role')).toBe('complementary');
    expect(element.querySelector('#open-t1')!.getAttribute('aria-current')).toBe('true');
    expect(document.activeElement?.id).toBe('taskDetailsTitle');
    expect((document.activeElement as HTMLInputElement).value).toBe('Report');
    element.remove();
  });

  it('should close the panel on Escape and return focus to the task link', async () => {
    loadStores([work], [report, milk]);
    const { harness, element } = await open('/tasks?taskId=t1');
    document.body.appendChild(element);

    panel(element)!.querySelector('input')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await harness.fixture.whenStable();

    expect(panel(element)).toBeNull();
    expect(TestBed.inject(Router).url).toBe('/tasks');
    expect(document.activeElement?.id).toBe('open-t1');
    element.remove();
  });

  it('should close the panel with the Close button', async () => {
    loadStores([work], [report]);
    const { harness, element } = await open('/tasks?taskId=t1');
    document.body.appendChild(element);

    panel(element)!.querySelector<HTMLButtonElement>('button[aria-label="Close task details"]')!.click();
    await harness.fixture.whenStable();

    expect(panel(element)).toBeNull();
    expect(document.activeElement?.id).toBe('open-t1');
    element.remove();
  });

  it('should show the panel as a modal overlay on a narrow screen and make the list inert', async () => {
    largeScreen = false;
    loadStores([work], [report]);
    const { harness, element } = await open('/tasks?taskId=t1');

    expect(panel(element)!.getAttribute('role')).toBe('dialog');
    expect(panel(element)!.getAttribute('aria-modal')).toBe('true');
    expect(panel(element)!.classList).toContain('show');
    expect(element.querySelector('.container')!.hasAttribute('inert')).toBe(true);
    expect(TestBed.inject(ModalOverlay).open()).toBe(true);

    element.querySelector<HTMLElement>('.offcanvas-backdrop')!.click();
    await harness.fixture.whenStable();

    expect(panel(element)).toBeNull();
    expect(element.querySelector('.container')!.hasAttribute('inert')).toBe(false);
    expect(TestBed.inject(ModalOverlay).open()).toBe(false);
  });

  it('should not report a modal overlay for the side panel on a wide screen', async () => {
    loadStores([work], [report]);
    await open('/tasks?taskId=t1');

    expect(TestBed.inject(ModalOverlay).open()).toBe(false);
  });

  it('should drop an unknown task id from the URL', async () => {
    loadStores([work], [report]);
    const { harness, element } = await open('/tasks?taskId=missing');
    await harness.fixture.whenStable();

    expect(panel(element)).toBeNull();
    expect(TestBed.inject(Router).url).toBe('/tasks');
  });

  it('should delete from the panel without confirmation, focus the next task and bring the task back on undo', async () => {
    loadStores([work], [report, milk]);
    const { harness, element } = await open('/tasks?taskId=t1');
    document.body.appendChild(element);
    const toasts = TestBed.inject(ToastService);

    deleteButton(element).click();
    await harness.fixture.whenStable();

    expect(panel(element)).toBeNull();
    expect(TestBed.inject(Router).url).toBe('/tasks');
    expect(titles(element)).toEqual(['Buy milk']);
    expect(document.activeElement?.id).toBe('open-t2');
    httpTesting.expectNone({ method: 'DELETE' });

    toasts.act(toasts.toasts()[0].id);
    // The store restores the task from the toast's result promise, a few microtasks later.
    await new Promise(resolve => setTimeout(resolve));
    await harness.fixture.whenStable();

    expect(titles(element)).toEqual(['Report', 'Buy milk']);
    expect(document.activeElement?.id).toBe('check-t1');
    element.remove();
  });

  it('should focus the heading after deleting the last task', async () => {
    loadStores([work], [report]);
    const { harness, element } = await open('/tasks?taskId=t1');
    document.body.appendChild(element);

    deleteButton(element).click();
    await harness.fixture.whenStable();

    expect(document.activeElement).toBe(element.querySelector('h2'));
    TestBed.inject(TaskStore).flushPendingDeletes();
    httpTesting.expectOne({ method: 'DELETE', url: `${API}/TodoTask/t1` }).flush(null);
    element.remove();
  });

  it('should say when every task in the list is completed', async () => {
    loadStores([work], [{ ...report, isCompleted: true }]);
    const { element } = await open('/tasks/category/c1');

    expect(element.textContent).toContain('All tasks here are completed.');
  });
});
