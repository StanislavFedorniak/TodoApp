import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Category } from '../models/category.model';
import { API_URL } from '../tokens/api-url.token';
import { CategoryStore } from './category.store';

const ENDPOINT = 'http://localhost/api/Category';

describe('CategoryStore', () => {
  let store: CategoryStore;
  let httpTesting: HttpTestingController;

  const work: Category = { id: '1', name: 'Work' };
  const home: Category = { id: '2', name: 'Home' };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        CategoryStore,
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_URL, useValue: 'http://localhost/api' }
      ]
    });

    store = TestBed.inject(CategoryStore);
    httpTesting = TestBed.inject(HttpTestingController);

    store.load();
    httpTesting.expectOne(ENDPOINT).flush([work, home]);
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

  it('should remove a deleted category', () => {
    store.delete('1').subscribe();
    httpTesting.expectOne({ method: 'DELETE', url: `${ENDPOINT}/1` }).flush(null);

    expect(store.categories()).toEqual([home]);
  });

  it('should keep the list unchanged when a request fails', () => {
    store.delete('1').subscribe({ error: () => undefined });
    httpTesting
      .expectOne({ method: 'DELETE', url: `${ENDPOINT}/1` })
      .flush(null, { status: 500, statusText: 'Server Error' });

    expect(store.categories()).toEqual([work, home]);
  });
});
