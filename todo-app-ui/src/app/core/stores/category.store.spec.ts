import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Category } from '../models/category.model';
import { TodoTask } from '../models/task.model';
import { API_URL } from '../tokens/api-url.token';
import { CategoryStore } from './category.store';
import { TaskStore } from './task.store';

const ENDPOINT = 'http://localhost/api/Category';
const TASKS_ENDPOINT = 'http://localhost/api/TodoTask';

describe('CategoryStore', () => {
  let store: CategoryStore;
  let taskStore: TaskStore;
  let httpTesting: HttpTestingController;

  const work: Category = { id: '1', name: 'Work' };
  const home: Category = { id: '2', name: 'Home' };
  const report: TodoTask = { id: 't1', title: 'Report', description: null, isCompleted: false, categoryId: '1' };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        CategoryStore,
        TaskStore,
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_URL, useValue: 'http://localhost/api' }
      ]
    });

    store = TestBed.inject(CategoryStore);
    httpTesting = TestBed.inject(HttpTestingController);

    store.load();
    httpTesting.expectOne(ENDPOINT).flush([work, home]);

    taskStore = TestBed.inject(TaskStore);
    taskStore.load();
    httpTesting.expectOne(TASKS_ENDPOINT).flush([report]);
  });

  afterEach(() => httpTesting.verify());

  it('should load categories and build the name lookup', () => {
    expect(store.categories()).toEqual([work, home]);
    expect(store.names().get('2')).toBe('Home');
    expect(store.loading()).toBe(false);
    expect(store.loaded()).toBe(true);
  });

  it('should append a created category', () => {
    const created: Category = { id: '3', name: 'Shopping' };

    store.create({ name: 'Shopping' }).subscribe();
    httpTesting.expectOne({ method: 'POST', url: ENDPOINT }).flush(created);

    expect(store.categories()).toEqual([work, home, created]);
  });

  it('should rename a category in place', () => {
    store.rename('1', 'Office').subscribe();
    httpTesting.expectOne({ method: 'PUT', url: `${ENDPOINT}/1` }).flush(null);

    expect(store.categories()).toEqual([{ id: '1', name: 'Office' }, home]);
  });

  it('should remove a deleted category and detach it from its tasks', () => {
    store.delete('1').subscribe();
    httpTesting.expectOne({ method: 'DELETE', url: `${ENDPOINT}/1` }).flush(null);

    expect(store.categories()).toEqual([home]);
    expect(taskStore.tasks()).toEqual([{ ...report, categoryId: null }]);
  });

  it('should keep categories and tasks unchanged when a delete fails', () => {
    store.delete('1').subscribe({ error: () => undefined });
    httpTesting
      .expectOne({ method: 'DELETE', url: `${ENDPOINT}/1` })
      .flush(null, { status: 500, statusText: 'Server Error' });

    expect(store.categories()).toEqual([work, home]);
    expect(taskStore.tasks()).toEqual([report]);
  });
});
