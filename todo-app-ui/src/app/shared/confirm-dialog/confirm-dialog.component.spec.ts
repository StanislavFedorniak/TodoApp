import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ConfirmDialogComponent } from './confirm-dialog.component';
import { ConfirmDialogService } from './confirm-dialog.service';

describe('ConfirmDialogComponent', () => {
  let fixture: ComponentFixture<ConfirmDialogComponent>;
  let service: ConfirmDialogService;
  let element: HTMLElement;

  // jsdom has no modal dialog; the stubs mirror what the browser does with open and returnValue.
  beforeAll(() => {
    HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function (this: HTMLDialogElement, returnValue?: string) {
      if (returnValue !== undefined) this.returnValue = returnValue;
      this.open = false;
      this.dispatchEvent(new Event('close'));
    };
  });

  beforeEach(async () => {
    fixture = TestBed.createComponent(ConfirmDialogComponent);
    service = TestBed.inject(ConfirmDialogService);
    element = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  async function ask(): Promise<{ answer: Promise<boolean>; dialog: HTMLDialogElement }> {
    const answer = service.confirm({ title: 'Delete category?', message: 'Tasks are kept.', confirmLabel: 'Delete' });
    await fixture.whenStable();
    return { answer, dialog: element.querySelector('dialog')! };
  }

  it('should open with the question and its accessible name and description', async () => {
    const { dialog } = await ask();

    expect(dialog.open).toBe(true);
    expect(element.querySelector(`#${dialog.getAttribute('aria-labelledby')}`)?.textContent).toBe('Delete category?');
    expect(element.querySelector(`#${dialog.getAttribute('aria-describedby')}`)?.textContent).toBe('Tasks are kept.');
  });

  it('should resolve true when confirmed', async () => {
    const { answer, dialog } = await ask();

    dialog.close('confirm');

    expect(await answer).toBe(true);
    expect(service.request()).toBeNull();
  });

  it('should resolve false when cancelled or closed with Escape', async () => {
    const { answer, dialog } = await ask();

    dialog.close();

    expect(await answer).toBe(false);
  });

  it('should keep Escape from reaching document listeners', async () => {
    const { dialog } = await ask();
    const listener = vi.fn();
    document.addEventListener('keydown', listener);
    document.body.appendChild(element);

    dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    expect(listener).not.toHaveBeenCalled();
    document.removeEventListener('keydown', listener);
    element.remove();
  });
});
