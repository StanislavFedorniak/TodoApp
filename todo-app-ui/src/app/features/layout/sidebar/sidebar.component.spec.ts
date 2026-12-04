import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Category } from '../../../core/models/category.model';
import { CategoryStore } from '../../../core/stores/category.store';
import { API_URL } from '../../../core/tokens/api-url.token';
import { SidebarComponent } from './sidebar.component';

const ENDPOINT = 'http://localhost/api/Category';

@Component({ template: '' })
class EmptyPage {}

describe('SidebarComponent', () => {
  let httpTesting: HttpTestingController;
  const work: Category = { id: 'c1', name: 'Work' };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SidebarComponent],
      providers: [
        CategoryStore,
        provideRouter([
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
  });

  afterEach(() => httpTesting.verify());

  async function render() {
    const fixture = TestBed.createComponent(SidebarComponent);
    await fixture.whenStable();
    return { fixture, element: fixture.nativeElement as HTMLElement };
  }

  it('should list categories as links to their task routes', async () => {
    const { element } = await render();

    const link = Array.from(element.querySelectorAll('a')).find(a => a.textContent?.trim() === 'Work');
    expect(link?.getAttribute('href')).toBe('/tasks/category/c1');
    expect(element.querySelector('button[aria-label="Delete category Work"]')).not.toBeNull();
  });

  it('should mark the active category with aria-current', async () => {
    const { fixture, element } = await render();

    await TestBed.inject(Router).navigateByUrl('/tasks/category/c1');
    await fixture.whenStable();

    const current = element.querySelector('a[aria-current="page"]');
    expect(current?.textContent?.trim()).toBe('Work');
  });

  it('should add a created category to the list', async () => {
    const { fixture, element } = await render();
    const input = element.querySelector<HTMLInputElement>('#newCategoryName')!;

    input.value = 'Home';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    element.querySelector<HTMLButtonElement>('button[aria-label="Add category"]')!.click();

    httpTesting
      .expectOne({ method: 'POST', url: ENDPOINT })
      .flush({ id: 'c2', name: 'Home' });
    await fixture.whenStable();

    const names = Array.from(element.querySelectorAll('nav a')).map(a => a.textContent?.trim());
    expect(names).toEqual(['All tasks', 'Work', 'Home']);
    expect(input.value).toBe('');
  });
});
