import { HttpClient, HttpContext, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ToastService } from '../../shared/toast/toast.service';
import { API_URL } from '../tokens/api-url.token';
import { skipGlobalErrorToast } from '../tokens/skip-global-error-toast.token';
import { errorInterceptor } from './error.interceptor';

const API = 'http://localhost/api';

describe('errorInterceptor', () => {
  let http: HttpClient;
  let httpTesting: HttpTestingController;
  let toast: ToastService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        { provide: API_URL, useValue: API }
      ]
    });

    http = TestBed.inject(HttpClient);
    httpTesting = TestBed.inject(HttpTestingController);
    toast = TestBed.inject(ToastService);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => httpTesting.verify());

  function fail(url: string, status: number, context?: HttpContext): unknown {
    let received: unknown;
    http.get(url, { context }).subscribe({ error: (err: unknown) => (received = err) });
    const req = httpTesting.expectOne(url);
    if (status === 0) {
      req.error(new ProgressEvent('error'));
    } else {
      req.flush(null, { status, statusText: 'Error' });
    }
    return received;
  }

  function messages(): string[] {
    return toast.toasts().map(t => t.message);
  }

  it('should report an unreachable server and still pass the error on', () => {
    const error = fail(`${API}/TodoTask`, 0);

    expect(messages()).toEqual(['Cannot reach the server. Check your connection and try again.']);
    expect(error).toBeDefined();
  });

  it('should report a server error', () => {
    fail(`${API}/TodoTask`, 500);

    expect(messages()).toEqual(['Something went wrong on the server. Try again later.']);
  });

  it.each([400, 404])('should leave a %i response to the caller', status => {
    fail(`${API}/TodoTask/1`, status);

    expect(messages()).toEqual([]);
  });

  it('should leave auth endpoints to their forms', () => {
    fail(`${API}/auth/login`, 0);

    expect(messages()).toEqual([]);
  });

  it('should skip requests that report their own failure', () => {
    fail(`${API}/TodoTask`, 500, skipGlobalErrorToast());

    expect(messages()).toEqual([]);
  });

  it('should ignore requests outside the API', () => {
    fail('http://other.example/data', 500);

    expect(messages()).toEqual([]);
  });
});
