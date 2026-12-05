import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DestroyRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { API_URL } from '../../../core/tokens/api-url.token';
import { ModalOverlay } from './modal-overlay';
import { ShellComponent } from './shell.component';

describe('ShellComponent', () => {
  let httpTesting: HttpTestingController;

  beforeEach(async () => {
    // jsdom does not implement matchMedia; the tests run as on a narrow screen.
    vi.stubGlobal('matchMedia', vi.fn(() => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn()
    })));

    await TestBed.configureTestingModule({
      imports: [ShellComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_URL, useValue: 'http://localhost/api' }
      ]
    })
      .compileComponents();

    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
    vi.unstubAllGlobals();
  });

  async function render() {
    const fixture = TestBed.createComponent(ShellComponent);
    fixture.detectChanges();
    httpTesting.expectOne('http://localhost/api/Category').flush([]);
    httpTesting.expectOne('http://localhost/api/TodoTask').flush([]);
    await fixture.whenStable();
    return { fixture, element: fixture.nativeElement as HTMLElement };
  }

  it('should render the skip link, sidebar navigation and main landmark', async () => {
    const { element } = await render();

    expect(element.querySelector('a[href="#main"]')?.textContent).toContain('Skip to main content');
    expect(element.querySelector('nav[aria-label="Lists"]')).not.toBeNull();
    expect(element.querySelector('main#main')).not.toBeNull();
  });

  it('should open the sidebar as a modal and make the main area inert', async () => {
    const { fixture, element } = await render();
    const toggle = element.querySelector<HTMLButtonElement>('button[aria-controls="appSidebar"]')!;

    toggle.click();
    await fixture.whenStable();

    const sidebar = element.querySelector('#appSidebar')!;
    expect(sidebar.classList).toContain('show');
    expect(sidebar.getAttribute('aria-modal')).toBe('true');
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(element.querySelector('main')!.hasAttribute('inert')).toBe(true);
  });

  it('should make the skip link and top bar inert, but not main, while a page modal is open', async () => {
    const { fixture, element } = await render();
    const overlayOpen = signal(true);
    fixture.debugElement.injector.get(ModalOverlay).register(overlayOpen, fixture.componentRef.injector.get(DestroyRef));
    await fixture.whenStable();

    expect(element.querySelector('a[href="#main"]')!.hasAttribute('inert')).toBe(true);
    expect(element.querySelector('header')!.hasAttribute('inert')).toBe(true);
    expect(element.querySelector('main')!.hasAttribute('inert')).toBe(false);

    overlayOpen.set(false);
    await fixture.whenStable();

    expect(element.querySelector('a[href="#main"]')!.hasAttribute('inert')).toBe(false);
    expect(element.querySelector('header')!.hasAttribute('inert')).toBe(false);
  });

  it('should close the sidebar on Escape and return focus to the toggle button', async () => {
    const { fixture, element } = await render();
    const toggle = element.querySelector<HTMLButtonElement>('button[aria-controls="appSidebar"]')!;

    toggle.click();
    await fixture.whenStable();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();

    expect(element.querySelector('#appSidebar')!.classList).not.toContain('show');
    expect(element.querySelector('main')!.hasAttribute('inert')).toBe(false);
    expect(document.activeElement).toBe(toggle);
  });
});
