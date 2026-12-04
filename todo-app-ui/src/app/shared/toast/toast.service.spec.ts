import { TestBed } from '@angular/core/testing';
import { ToastResult, ToastService } from './toast.service';

describe('ToastService', () => {
  let service: ToastService;

  beforeEach(() => {
    vi.useFakeTimers();
    service = TestBed.inject(ToastService);
  });

  afterEach(() => vi.useRealTimers());

  async function settle(result: Promise<ToastResult>): Promise<ToastResult | 'pending'> {
    return Promise.race([result, Promise.resolve('pending' as const)]);
  }

  it('should close a toast after its duration', async () => {
    const ref = service.show({ message: 'Saved', duration: 1000 });
    expect(service.toasts().length).toBe(1);

    vi.advanceTimersByTime(1000);

    expect(service.toasts()).toEqual([]);
    expect(await ref.result).toBe('timeout');
  });

  it('should keep an error until it is dismissed', async () => {
    const ref = service.error('Failed');

    vi.advanceTimersByTime(60_000);
    expect(service.toasts().length).toBe(1);

    service.dismiss(service.toasts()[0].id);
    expect(await ref.result).toBe('dismissed');
  });

  it('should not time out while paused and continue with the remaining time', async () => {
    const ref = service.show({ message: 'Task deleted', actionLabel: 'Undo', duration: 5000 });
    const id = service.toasts()[0].id;

    vi.advanceTimersByTime(3000);
    service.pause(id);
    vi.advanceTimersByTime(10_000);
    expect(await settle(ref.result)).toBe('pending');

    service.resume(id);
    vi.advanceTimersByTime(1999);
    expect(await settle(ref.result)).toBe('pending');
    vi.advanceTimersByTime(1);
    expect(await ref.result).toBe('timeout');
  });

  it('should resolve with action when its button is used', async () => {
    const ref = service.show({ message: 'Task deleted', actionLabel: 'Undo' });

    service.act(service.toasts()[0].id);

    expect(service.toasts()).toEqual([]);
    expect(await ref.result).toBe('action');
  });

  it('should not stack identical messages', () => {
    const first = service.error('Cannot reach the server.');
    const second = service.error('Cannot reach the server.');

    expect(second).toBe(first);
    expect(service.toasts().length).toBe(1);
  });

  it('should evict the oldest toast beyond the visible limit', async () => {
    const oldest = service.show({ message: 'Task deleted', actionLabel: 'Undo' });
    service.show({ message: 'Two' });
    service.show({ message: 'Three' });
    service.show({ message: 'Four' });

    expect(service.toasts().map(t => t.message)).toEqual(['Two', 'Three', 'Four']);
    expect(await oldest.result).toBe('dismissed');
  });
});
