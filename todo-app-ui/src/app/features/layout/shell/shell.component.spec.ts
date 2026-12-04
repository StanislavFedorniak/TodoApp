import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { API_URL } from '../../../core/tokens/api-url.token';
import { ShellComponent } from './shell.component';

describe('ShellComponent', () => {
  let httpTesting: HttpTestingController;

  beforeEach(async () => {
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

  afterEach(() => httpTesting.verify());

  it('should show navigation, a log out button and the main landmark', async () => {
    const fixture = TestBed.createComponent(ShellComponent);
    fixture.detectChanges();
    httpTesting.expectOne('http://localhost/api/Category').flush([]);
    await fixture.whenStable();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('nav')).not.toBeNull();
    expect(compiled.querySelector('button')?.textContent).toContain('Log out');
    expect(compiled.querySelector('main#main')).not.toBeNull();
  });

  it('should show an error when categories fail to load', async () => {
    const fixture = TestBed.createComponent(ShellComponent);
    fixture.detectChanges();
    httpTesting
      .expectOne('http://localhost/api/Category')
      .flush(null, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();

    const alert = (fixture.nativeElement as HTMLElement).querySelector('.alert-danger');
    expect(alert?.textContent).toContain('Failed to load categories.');
  });
});
