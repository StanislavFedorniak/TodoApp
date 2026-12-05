import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  OnInit,
  signal,
  viewChild
} from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { CategoryStore } from '../../../core/stores/category.store';
import { TaskStore } from '../../../core/stores/task.store';
import { SidebarComponent } from '../sidebar/sidebar.component';
import { ModalOverlay } from './modal-overlay';

// Matches Bootstrap's `lg` breakpoint, where `offcanvas-lg` stops being an overlay.
const LARGE_SCREEN_QUERY = '(min-width: 992px)';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, SidebarComponent],
  providers: [CategoryStore, TaskStore, ModalOverlay],
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.css',
  host: { '(document:keydown.escape)': 'closeSidebar()' }
})
export class ShellComponent implements OnInit {
  private readonly categoryStore = inject(CategoryStore);
  private readonly taskStore = inject(TaskStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly modalOverlay = inject(ModalOverlay);

  protected readonly sidebarOpen = signal<boolean>(false);

  // A modal inside <main> makes only the shell's own content inert: <main> holds the modal itself,
  // so it is made inert only for the sidebar.
  protected readonly backgroundInert = computed(() => this.sidebarOpen() || this.modalOverlay.open());

  private readonly toggleButton = viewChild.required<ElementRef<HTMLButtonElement>>('toggleButton');
  private readonly closeButton = viewChild.required<ElementRef<HTMLButtonElement>>('closeButton');
  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main');

  ngOnInit(): void {
    this.categoryStore.load();
    this.taskStore.load();

    // Without this, widening the window while the overlay is open would leave <main> inert.
    const largeScreen = window.matchMedia(LARGE_SCREEN_QUERY);
    const onChange = (event: MediaQueryListEvent) => {
      if (event.matches) {
        this.sidebarOpen.set(false);
      }
    };
    largeScreen.addEventListener('change', onChange);
    this.destroyRef.onDestroy(() => largeScreen.removeEventListener('change', onChange));
  }

  protected openSidebar(): void {
    this.sidebarOpen.set(true);
    afterNextRender(() => this.closeButton().nativeElement.focus(), { injector: this.injector });
  }

  protected closeSidebar(): void {
    if (!this.sidebarOpen()) return;

    this.sidebarOpen.set(false);
    // The toggle button is inert until the next render, so focus has to wait for it.
    afterNextRender(() => this.toggleButton().nativeElement.focus(), { injector: this.injector });
  }

  // A plain href="#main" would resolve against <base href="/"> and leave the current route.
  protected skipToMain(event: Event): void {
    event.preventDefault();
    this.main().nativeElement.focus();
  }
}
