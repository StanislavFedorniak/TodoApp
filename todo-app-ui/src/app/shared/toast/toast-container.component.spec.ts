import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ToastContainerComponent } from './toast-container.component';
import { ToastService } from './toast.service';

describe('ToastContainerComponent', () => {
  let fixture: ComponentFixture<ToastContainerComponent>;
  let service: ToastService;
  let element: HTMLElement;

  beforeEach(async () => {
    fixture = TestBed.createComponent(ToastContainerComponent);
    service = TestBed.inject(ToastService);
    element = fixture.nativeElement as HTMLElement;
    document.body.appendChild(element);
    await fixture.whenStable();
  });

  afterEach(() => element.remove());

  function region(politeness: 'polite' | 'assertive'): HTMLElement {
    return element.querySelector<HTMLElement>(`[aria-live="${politeness}"]`)!;
  }

  it('should announce errors assertively and other messages politely', async () => {
    service.error('Failed to save');
    service.success('Saved');
    await fixture.whenStable();

    expect(region('assertive').textContent).toContain('Failed to save');
    expect(region('polite').textContent).toContain('Saved');
    expect(region('polite').textContent).not.toContain('Failed to save');
  });

  it('should pause the timer while a toast has focus', async () => {
    service.show({ message: 'Task deleted', actionLabel: 'Undo' });
    await fixture.whenStable();
    const pause = vi.spyOn(service, 'pause');

    element.querySelector<HTMLButtonElement>('.toast .btn-link')!.focus();

    expect(pause).toHaveBeenCalled();
  });

  it('should return focus to where it was when a toast is dismissed', async () => {
    const opener = document.createElement('button');
    document.body.appendChild(opener);
    opener.focus();

    service.show({ message: 'Saved' });
    await fixture.whenStable();

    const close = element.querySelector<HTMLButtonElement>('.btn-close')!;
    close.focus();
    close.click();

    expect(service.toasts()).toEqual([]);
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });
});
