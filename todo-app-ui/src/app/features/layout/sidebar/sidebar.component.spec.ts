import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Category } from '../../../core/models/category.model';
import { TodoTask } from '../../../core/models/task.model';
import { AuthService } from '../../../core/services/auth.service';
import { CategoryStore } from '../../../core/stores/category.store';
import { TaskStore } from '../../../core/stores/task.store';
import { API_URL } from '../../../core/tokens/api-url.token';
import { ConfirmDialogService } from '../../../shared/confirm-dialog/confirm-dialog.service';
import { ToastService } from '../../../shared/toast/toast.service';
import { SidebarComponent } from './sidebar.component';

const ENDPOINT = 'http://localhost/api/Category';
const TASKS_ENDPOINT = 'http://localhost/api/TodoTask';

@Component({ template: '' })
class EmptyPage {}

describe('SidebarComponent', () => {
  let httpTesting: HttpTestingController;
  const work: Category = { id: 'c1', name: 'Work' };
  const report: TodoTask = { id: 't1', title: 'Report', description: null, isCompleted: false, categoryId: 'c1' };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SidebarComponent],
      providers: [
        CategoryStore,
        TaskStore,
        provideRouter([
          { path: 'login', component: EmptyPage },
          { path: 'tasks', component: EmptyPage },
          { path: 'tasks/category/:categoryId', component: EmptyPage }
        ]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_URL, useValue: 'http://localhost/api' }
      ]
    })
      .compileComponents();

    httpTesting = TestBed.inject(HttpTestingController);
    TestBed.inject(CategoryStore).load();
    httpTesting.expectOne(ENDPOINT).flush([work]);
    TestBed.inject(TaskStore).load();
    httpTesting.expectOne(TASKS_ENDPOINT).flush([report]);
  });

  afterEach(() => httpTesting.verify());

  async function render() {
    const fixture = TestBed.createComponent(SidebarComponent);
    await fixture.whenStable();
    return { fixture, element: fixture.nativeElement as HTMLElement };
  }

  // The first span holds the list's name; the rest of the link is its active-task count.
  const listName = (link: Element | null | undefined) => link?.querySelector('span')?.textContent?.trim();
  const addCategoryButton = (element: HTMLElement) =>
    Array.from(element.querySelectorAll<HTMLButtonElement>('button[type="submit"]'))
      .find(b => b.textContent?.replaceAll(/\s+/g, ' ').trim() === 'Add category')!;
  const findList = (element: HTMLElement, name: string) =>
    Array.from(element.querySelectorAll('nav a')).find(a => listName(a) === name);

  it('should list categories as links to their task routes', async () => {
    const { element } = await render();

    const link = findList(element, 'Work');
    expect(link?.getAttribute('href')).toBe('/tasks/category/c1');
    expect(element.querySelector('button[aria-label="Delete category Work"]')).not.toBeNull();
  });

  it('should mark the active category with aria-current', async () => {
    const { fixture, element } = await render();

    await TestBed.inject(Router).navigateByUrl('/tasks/category/c1');
    await fixture.whenStable();

    const current = element.querySelector('a[aria-current="page"]');
    expect(listName(current)).toBe('Work');
  });

  it('should add a created category to the list', async () => {
    const { fixture, element } = await render();
    const input = element.querySelector<HTMLInputElement>('#newCategoryName')!;

    input.value = 'Home';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    addCategoryButton(element).click();

    httpTesting
      .expectOne({ method: 'POST', url: ENDPOINT })
      .flush({ id: 'c2', name: 'Home' });
    await fixture.whenStable();

    const names = Array.from(element.querySelectorAll('nav a')).map(listName);
    expect(names).toEqual(['All tasks', 'Work', 'Home']);
    expect(input.value).toBe('');
  });

  it('should rename a category inline and return focus to its rename button', async () => {
    const { fixture, element } = await render();

    element.querySelector<HTMLButtonElement>('button[aria-label="Rename category Work"]')!.click();
    await fixture.whenStable();

    const input = element.querySelector<HTMLInputElement>('#renameCategory-c1')!;
    expect(input.value).toBe('Work');
    expect(document.activeElement).toBe(input);

    input.value = '  Office  ';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    element.querySelector<HTMLButtonElement>('button[aria-label="Save name of category Work"]')!.click();

    const request = httpTesting.expectOne({ method: 'PUT', url: `${ENDPOINT}/c1` });
    expect(request.request.body).toEqual({ name: 'Office' });
    request.flush(null);
    await fixture.whenStable();

    expect(element.querySelector('#renameCategory-c1')).toBeNull();
    const renameButton = element.querySelector('button[aria-label="Rename category Office"]');
    expect(renameButton).not.toBeNull();
    expect(document.activeElement).toBe(renameButton);
  });

  it('should report a rejected rename in a toast and keep the field open', async () => {
    const { fixture, element } = await render();

    element.querySelector<HTMLButtonElement>('button[aria-label="Rename category Work"]')!.click();
    await fixture.whenStable();
    const input = element.querySelector<HTMLInputElement>('#renameCategory-c1')!;
    input.value = 'Home';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    element.querySelector<HTMLButtonElement>('button[aria-label="Save name of category Work"]')!.click();

    httpTesting
      .expectOne({ method: 'PUT', url: `${ENDPOINT}/c1` })
      .flush({ detail: 'A category with this name already exists.' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();

    expect(TestBed.inject(ToastService).toasts().map(t => t.message))
      .toEqual(['A category with this name already exists.']);
    expect(element.querySelector('#renameCategory-c1')).not.toBeNull();
  });

  it('should cancel renaming on Escape without a request', async () => {
    const { fixture, element } = await render();

    element.querySelector<HTMLButtonElement>('button[aria-label="Rename category Work"]')!.click();
    await fixture.whenStable();

    const input = element.querySelector<HTMLInputElement>('#renameCategory-c1')!;
    input.value = 'Changed';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();

    expect(element.querySelector('#renameCategory-c1')).toBeNull();
    expect(findList(element, 'Work')).toBeDefined();
  });

  it('should clear a deleted category from its tasks after confirmation', async () => {
    const { fixture, element } = await render();
    const confirm = vi.spyOn(TestBed.inject(ConfirmDialogService), 'confirm').mockResolvedValue(true);

    element.querySelector<HTMLButtonElement>('button[aria-label="Delete category Work"]')!.click();
    await fixture.whenStable();

    expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ title: 'Delete category?' }));
    httpTesting.expectOne({ method: 'DELETE', url: `${ENDPOINT}/c1` }).flush(null);
    await fixture.whenStable();

    expect(TestBed.inject(TaskStore).tasks()).toEqual([{ ...report, categoryId: null }]);
  });

  it('should show a spinner in the disabled delete button while the category is being deleted', async () => {
    const { fixture, element } = await render();
    vi.spyOn(TestBed.inject(ConfirmDialogService), 'confirm').mockResolvedValue(true);
    const deleteButton = element.querySelector<HTMLButtonElement>('button[aria-label="Delete category Work"]')!;

    deleteButton.click();
    await fixture.whenStable();
    const request = httpTesting.expectOne({ method: 'DELETE', url: `${ENDPOINT}/c1` });

    expect(deleteButton.disabled).toBe(true);
    expect(deleteButton.querySelector('.spinner-border')).not.toBeNull();
    expect(deleteButton.querySelector('.bi-trash')).toBeNull();

    request.flush(null);
    await fixture.whenStable();
  });

  it('should keep a category when deletion is not confirmed', async () => {
    const { fixture, element } = await render();
    vi.spyOn(TestBed.inject(ConfirmDialogService), 'confirm').mockResolvedValue(false);

    element.querySelector<HTMLButtonElement>('button[aria-label="Delete category Work"]')!.click();
    await fixture.whenStable();

    httpTesting.expectNone({ method: 'DELETE', url: `${ENDPOINT}/c1` });
    expect(findList(element, 'Work')).toBeDefined();
  });

  it('should send pending task deletions with the token before logging out', async () => {
    const { element } = await render();
    const taskStore = TestBed.inject(TaskStore);
    void taskStore.deleteWithUndo(report);
    let sentBeforeLogout: TestRequest[] = [];
    vi.spyOn(TestBed.inject(AuthService), 'logout').mockImplementation(() => {
      sentBeforeLogout = httpTesting.match({ method: 'DELETE', url: `${TASKS_ENDPOINT}/t1` });
    });

    Array.from(element.querySelectorAll('button')).find(b => b.textContent?.trim() === 'Log out')!.click();

    expect(sentBeforeLogout).toHaveLength(1);
    sentBeforeLogout[0].flush(null);
  });

  it('should show active task counts and update them when a task is completed', async () => {
    const { fixture, element } = await render();

    // The accessible name itself depends on layout, so it is checked in e2e.
    for (const name of ['All tasks', 'Work']) {
      const link = findList(element, name);
      expect(link?.hasAttribute('aria-label')).toBe(false);
      expect(link?.querySelector('.badge')?.textContent).toBe('1 active');
    }

    TestBed.inject(TaskStore).update('t1', { ...report, isCompleted: true }).subscribe();
    httpTesting.expectOne({ method: 'PUT', url: `${TASKS_ENDPOINT}/t1` }).flush(null);
    await fixture.whenStable();

    for (const name of ['All tasks', 'Work']) {
      expect(findList(element, name)?.querySelector('.badge')).toBeNull();
    }
  });
});
