import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TodoTask } from '../models/task.model';
import { API_URL } from '../tokens/api-url.token';
import { TaskStore } from './task.store';

const ENDPOINT = 'http://localhost/api/TodoTask';

describe('TaskStore', () => {
  let store: TaskStore;
  let httpTesting: HttpTestingController;

  const report: TodoTask = { id: '1', title: 'Report', description: null, isCompleted: false, categoryId: 'work' };
  const milk: TodoTask = { id: '2', title: 'Buy milk', description: null, isCompleted: true, categoryId: null };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        TaskStore,
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_URL, useValue: 'http://localhost/api' }
      ]
    });

    store = TestBed.inject(TaskStore);
    httpTesting = TestBed.inject(HttpTestingController);

    store.load();
    httpTesting.expectOne(ENDPOINT).flush([report, milk]);
  });

  afterEach(() => httpTesting.verify());

  it('should load tasks', () => {
    expect(store.tasks()).toEqual([report, milk]);
    expect(store.loading()).toBe(false);
    expect(store.loadError()).toBeNull();
  });

  it('should report a failed load', () => {
    store.load();
    httpTesting.expectOne(ENDPOINT).flush(null, { status: 500, statusText: 'Server Error' });

    expect(store.loadError()).toBe('Failed to load tasks.');
  });

  it('should append a created task', () => {
    const created: TodoTask = { id: '3', title: 'Call mom', description: null, isCompleted: false, categoryId: null };

    store.create({ title: 'Call mom', description: null, categoryId: null }).subscribe();
    httpTesting.expectOne({ method: 'POST', url: ENDPOINT }).flush(created);

    expect(store.tasks()).toEqual([report, milk, created]);
  });

  it('should update a task in place', () => {
    store.update('1', { title: 'Report', description: 'Q4', isCompleted: true, categoryId: 'work' }).subscribe();
    httpTesting.expectOne({ method: 'PUT', url: `${ENDPOINT}/1` }).flush(null);

    expect(store.tasks()).toEqual([{ ...report, description: 'Q4', isCompleted: true }, milk]);
  });

  it('should remove a deleted task', () => {
    store.delete('1').subscribe();
    httpTesting.expectOne({ method: 'DELETE', url: `${ENDPOINT}/1` }).flush(null);

    expect(store.tasks()).toEqual([milk]);
  });

  it('should count active tasks in total and per category', () => {
    const draft: TodoTask = { id: '3', title: 'Draft', description: null, isCompleted: false, categoryId: 'work' };
    store.create({ title: 'Draft', categoryId: 'work' }).subscribe();
    httpTesting.expectOne({ method: 'POST', url: ENDPOINT }).flush(draft);

    expect(store.activeCount()).toBe(2);
    expect(store.activeCountByCategory().get('work')).toBe(2);
    expect(store.activeCountByCategory().has('home')).toBe(false);
  });

  it('should clear a deleted category from its tasks', () => {
    store.detachCategory('work');

    expect(store.tasks()).toEqual([{ ...report, categoryId: null }, milk]);
  });

  it('should keep the list unchanged when a request fails', () => {
    store.update('1', { title: 'Report', isCompleted: true, categoryId: 'work' }).subscribe({ error: () => undefined });
    httpTesting
      .expectOne({ method: 'PUT', url: `${ENDPOINT}/1` })
      .flush(null, { status: 404, statusText: 'Not Found' });

    expect(store.tasks()).toEqual([report, milk]);
  });
});
