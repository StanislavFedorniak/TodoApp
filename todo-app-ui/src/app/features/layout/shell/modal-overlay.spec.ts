import { DestroyRef, signal } from '@angular/core';
import { ModalOverlay } from './modal-overlay';

class FakeDestroyRef implements DestroyRef {
  private readonly callbacks: (() => void)[] = [];
  readonly destroyed = false;
  onDestroy(callback: () => void): () => void {
    this.callbacks.push(callback);
    return () => undefined;
  }
  destroy(): void {
    this.callbacks.forEach(callback => callback());
  }
}

describe('ModalOverlay', () => {
  it('should follow the registered signal', () => {
    const overlay = new ModalOverlay();
    const open = signal(false);

    overlay.register(open, new FakeDestroyRef());
    expect(overlay.open()).toBe(false);

    open.set(true);
    expect(overlay.open()).toBe(true);
  });

  // For example, the Back button leaves the page while its overlay is open.
  it('should close when the registering page is destroyed', () => {
    const overlay = new ModalOverlay();
    const page = new FakeDestroyRef();

    overlay.register(signal(true), page);
    page.destroy();

    expect(overlay.open()).toBe(false);
  });

  it('should keep a newer registration when an older page is destroyed', () => {
    const overlay = new ModalOverlay();
    const oldPage = new FakeDestroyRef();

    overlay.register(signal(false), oldPage);
    overlay.register(signal(true), new FakeDestroyRef());
    oldPage.destroy();

    expect(overlay.open()).toBe(true);
  });
});
