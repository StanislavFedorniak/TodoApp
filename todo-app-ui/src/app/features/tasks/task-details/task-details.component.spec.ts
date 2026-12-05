import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Category } from '../../../core/models/category.model';
import { TodoTask } from '../../../core/models/task.model';
import { TaskStore } from '../../../core/stores/task.store';
import { API_URL } from '../../../core/tokens/api-url.token';
import { ToastService } from '../../../shared/toast/toast.service';
import { TaskDetailsComponent } from './task-details.component';

const API = 'http://localhost/api';

describe('TaskDetailsComponent', () => {
  let httpTesting: HttpTestingController;
  let fixture: ComponentFixture<TaskDetailsComponent>;
  let element: HTMLElement;

  const work: Category = { id: 'c1', name: 'Work' };
  const home: Category = { id: 'c2', name: 'Home' };
  const report: TodoTask = { id: 't1', title: 'Report', description: 'Q4 numbers', isCompleted: false, categoryId: 'c1' };

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        TaskStore,
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_URL, useValue: API }
      ]
    });
    httpTesting = TestBed.inject(HttpTestingController);

    fixture = TestBed.createComponent(TaskDetailsComponent);
    fixture.componentRef.setInput('task', report);
    fixture.componentRef.setInput('categories', [work, home]);
    element = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  afterEach(() => httpTesting.verify());

  const titleInput = () => element.querySelector<HTMLInputElement>('#taskDetailsTitle')!;
  const descriptionInput = () => element.querySelector<HTMLTextAreaElement>('#taskDetailsDescription')!;
  const categorySelect = () => element.querySelector<HTMLSelectElement>('#taskDetailsCategory')!;

  async function type(field: HTMLInputElement | HTMLTextAreaElement, value: string) {
    field.value = value;
    field.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }

  async function blur(field: HTMLElement) {
    field.dispatchEvent(new Event('blur'));
    await fixture.whenStable();
  }

  it('should show the task in the fields', () => {
    expect(titleInput().value).toBe('Report');
    expect(descriptionInput().value).toBe('Q4 numbers');
    expect(categorySelect().selectedOptions[0].textContent?.trim()).toBe('Work');
  });

  it('should save a changed title on blur with the whole task', async () => {
    await type(titleInput(), '  Annual report ');
    await blur(titleInput());

    const request = httpTesting.expectOne({ method: 'PUT', url: `${API}/TodoTask/t1` });
    expect(request.request.body).toEqual({
      title: 'Annual report',
      description: 'Q4 numbers',
      categoryId: 'c1',
      isCompleted: false
    });
    request.flush(null);
  });

  it('should save the title on Enter', async () => {
    await type(titleInput(), 'Annual report');
    element.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await fixture.whenStable();

    httpTesting.expectOne({ method: 'PUT', url: `${API}/TodoTask/t1` }).flush(null);
  });

  it('should not send anything when nothing changed', async () => {
    await blur(titleInput());
    await blur(descriptionInput());

    httpTesting.expectNone({ method: 'PUT' });
  });

  it('should bring the previous title back instead of saving an empty one', async () => {
    await type(titleInput(), '   ');
    await blur(titleInput());

    httpTesting.expectNone({ method: 'PUT' });
    expect(titleInput().value).toBe('Report');
  });

  it('should save an emptied description as null on blur', async () => {
    await type(descriptionInput(), '  ');
    await blur(descriptionInput());

    const request = httpTesting.expectOne({ method: 'PUT', url: `${API}/TodoTask/t1` });
    expect(request.request.body.description).toBeNull();
    request.flush(null);
  });

  it('should save the category as soon as it changes', async () => {
    categorySelect().value = 'c2';
    categorySelect().dispatchEvent(new Event('change'));
    await fixture.whenStable();
    httpTesting.expectOne({ method: 'PUT', url: `${API}/TodoTask/t1` }).flush(null);

    categorySelect().value = '';
    categorySelect().dispatchEvent(new Event('change'));
    await fixture.whenStable();
    const request = httpTesting.expectOne({ method: 'PUT', url: `${API}/TodoTask/t1` });
    expect(request.request.body.categoryId).toBeNull();
    request.flush(null);
  });

  it('should report a failed save and bring the saved values back', async () => {
    await type(titleInput(), 'Annual report');
    await blur(titleInput());

    httpTesting
      .expectOne({ method: 'PUT', url: `${API}/TodoTask/t1` })
      .flush({ detail: 'Task not found.' }, { status: 404, statusText: 'Not Found' });
    await fixture.whenStable();

    expect(TestBed.inject(ToastService).toasts().map(t => t.message)).toEqual(['Task not found.']);
    expect(titleInput().value).toBe('Report');
  });

  it('should keep unsaved text when the same task is updated elsewhere', async () => {
    await type(descriptionInput(), 'Draft');
    fixture.componentRef.setInput('task', { ...report, isCompleted: true });
    await fixture.whenStable();

    expect(descriptionInput().value).toBe('Draft');
  });

  it('should show another task when the selection changes', async () => {
    await type(descriptionInput(), 'Draft');
    fixture.componentRef.setInput('task', { id: 't2', title: 'Buy milk', description: null, isCompleted: false, categoryId: null });
    await fixture.whenStable();

    expect(titleInput().value).toBe('Buy milk');
    expect(descriptionInput().value).toBe('');
    expect(categorySelect().selectedOptions[0].textContent?.trim()).toBe('No category');
  });

  it('should ask to close on Escape', async () => {
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);

    titleInput().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    expect(closed).toHaveBeenCalledOnce();
  });
});
