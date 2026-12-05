import {NgTemplateOutlet} from '@angular/common';
import {afterNextRender, Component, computed, DestroyRef, effect, ElementRef, inject, Injector, input, signal, viewChild} from '@angular/core';
import {Router, RouterLink} from '@angular/router';
import {TodoTask, TodoTaskUpdateDto} from '../../../core/models/task.model';
import {CategoryStore} from '../../../core/stores/category.store';
import {TaskStore} from '../../../core/stores/task.store';
import {LARGE_SCREEN_QUERY, mediaQuerySignal} from '../../../core/utils/media-query';
import {notifyActionError} from '../../../core/utils/notify-action-error';
import {ToastService} from '../../../shared/toast/toast.service';
import {finalize} from 'rxjs';
import {ModalOverlay} from '../../layout/shell/modal-overlay';
import {TaskDetailsComponent} from '../task-details/task-details.component';
import {TaskFormComponent} from '../task-form/task-form.component';

@Component ({
  selector: 'app-task-list',
  imports: [NgTemplateOutlet, RouterLink, TaskDetailsComponent, TaskFormComponent],
  templateUrl: './task-list.component.html',
  styleUrl: './task-list.component.css'
})
export class TaskListComponent {
  private readonly taskStore = inject(TaskStore);
  private readonly categoryStore = inject(CategoryStore);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  private readonly heading = viewChild.required<ElementRef<HTMLHeadingElement>>('heading');

  // Bound from the :categoryId route parameter; undefined on /tasks.
  readonly categoryId = input<string>();
  // Bound from the ?taskId query parameter, so the open task survives a reload and the Back button.
  readonly taskId = input<string>();

  readonly tasks = this.taskStore.tasks;
  readonly categories = this.categoryStore.categories;

  readonly currentCategory = computed(() => {
    const id = this.categoryId();
    return id ? this.categories().find(c => c.id === id) ?? null : null;
  });

  readonly categoryNotFound = computed(() =>
    !!this.categoryId() && this.categoryStore.loaded() && !this.currentCategory()
  );

  readonly title = computed(() => {
    if (!this.categoryId()) return 'All tasks';
    if (this.categoryNotFound()) return 'List not found';
    return this.currentCategory()?.name ?? '';
  });

  readonly visibleTasks = computed(() => {
    const id = this.categoryId();
    return id ? this.tasks().filter(t => t.categoryId === id) : this.tasks();
  });

  readonly activeTasks = computed(() => this.visibleTasks().filter(t => !t.isCompleted));
  readonly completedTasks = computed(() => this.visibleTasks().filter(t => t.isCompleted));
  readonly completedOpen = signal<boolean>(true);

  readonly emptyMessage = computed(() => {
    if (this.tasks().length === 0) return 'No tasks yet. Create one above!';
    if (this.visibleTasks().length === 0) return 'No tasks in this list yet.';
    return 'All tasks here are completed.';
  });

  readonly loading = this.taskStore.loading;
  readonly loadError = this.taskStore.loadError;
  readonly trackingTaskId = signal<string | null>(null);

  readonly selectedTask = computed(() => {
    const id = this.taskId();
    return id ? this.tasks().find(t => t.id === id) ?? null : null;
  });

  private readonly largeScreen = mediaQuerySignal(LARGE_SCREEN_QUERY);

  // Below the lg breakpoint the open panel covers the list, so the list is made inert.
  readonly detailsOverlay = computed(() => !!this.selectedTask() && !this.largeScreen());

  constructor() {
    // The list can only make itself inert; the shell's top bar and skip link sit outside this component.
    inject(ModalOverlay).register(this.detailsOverlay, inject(DestroyRef));

    // A deleted task or a stale link: drop the id instead of keeping an empty panel in the URL.
    effect(() => {
      if (this.taskId() && this.taskStore.loaded() && !this.selectedTask()) {
        void this.router.navigate([], { queryParams: { taskId: null }, queryParamsHandling: 'merge', replaceUrl: true });
      }
    });
  }

  categoryName(categoryId: string | null): string | null {
     if (!categoryId) return null;
     return this.categoryStore.names().get(categoryId) ?? null;
  }

  // The Retry button disappears while the list reloads, so focus goes to the list's heading.
  retryLoad(): void {
    this.taskStore.load();
    this.heading().nativeElement.focus();
  }

  toggleStatus(task: TodoTask): void {
    this.trackingTaskId.set(task.id);

    const updateDto: TodoTaskUpdateDto = {
      title: task.title,
      description: task.description,
      categoryId: task.categoryId,
      isCompleted: !task.isCompleted,
    };

    this.taskStore.update(task.id, updateDto)
      .pipe(finalize(() => this.trackingTaskId.set(null)))
      .subscribe({
        next: () => this.focusTaskCheckbox(task.id),
        error: (err: unknown) => notifyActionError(this.toast, err, 'Failed to update task status.')
      });
  }

  // Focus goes back to the link that opened the panel; if the task left this list
  // (its category was changed), to the list's heading.
  closeDetails(): void {
    const id = this.taskId();
    void this.router.navigate([], { queryParams: { taskId: null }, queryParamsHandling: 'merge' }).then(() =>
      afterNextRender(() => {
        const link = id && this.host.nativeElement.querySelector<HTMLAnchorElement>(`#open-${id}`);
        (link || this.heading().nativeElement).focus();
      }, { injector: this.injector })
    );
  }

  // No confirmation: the deletion can be undone from the toast for a few seconds.
  deleteTask(task: TodoTask): void {
    const section = task.isCompleted ? this.completedTasks() : this.activeTasks();
    const position = section.findIndex(t => t.id === task.id);
    const neighbour = position === -1 ? undefined : section[position + 1] ?? section[position - 1];

    // The task leaves the store at once, which closes the panel; the effect above clears ?taskId.
    void this.taskStore.deleteWithUndo(task).then(outcome => {
      if (outcome === 'undone') {
        this.focusTaskCheckbox(task.id);
      }
    });

    // The deleted task's link is gone, so focus moves to the next task in the same section.
    afterNextRender(() => {
      const next = neighbour && this.host.nativeElement.querySelector<HTMLAnchorElement>(`#open-${neighbour.id}`);
      (next || this.heading().nativeElement).focus();
    }, { injector: this.injector });
  }

  // Toggling moves the task to the other section and re-creates its checkbox, so focus would drop to the body.
  private focusTaskCheckbox(taskId: string): void {
    this.completedOpen.set(true);
    afterNextRender(
      () => this.host.nativeElement.querySelector<HTMLInputElement>(`#check-${taskId}`)?.focus(),
      { injector: this.injector }
    );
  }
}
