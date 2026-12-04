import {FormControl, FormGroup, ReactiveFormsModule} from '@angular/forms';
import {NgTemplateOutlet} from '@angular/common';
import {afterNextRender, Component, computed, ElementRef, inject, Injector, input, signal, viewChild} from '@angular/core';
import {RouterLink} from '@angular/router';
import {TodoTask, TodoTaskUpdateDto} from '../../../core/models/task.model';
import {CategoryStore} from '../../../core/stores/category.store';
import {TaskStore} from '../../../core/stores/task.store';
import {notifyActionError} from '../../../core/utils/notify-action-error';
import {ToastService} from '../../../shared/toast/toast.service';
import {finalize} from 'rxjs';
import {TaskFormComponent} from '../task-form/task-form.component';
import {TITLE_VALIDATORS} from '../task-title.validators';

@Component ({
  selector: 'app-task-list',
  imports: [NgTemplateOutlet, ReactiveFormsModule, RouterLink, TaskFormComponent],
  templateUrl: './task-list.component.html'
})
export class TaskListComponent {
  private readonly taskStore = inject(TaskStore);
  private readonly categoryStore = inject(CategoryStore);
  private readonly toast = inject(ToastService);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  private readonly heading = viewChild.required<ElementRef<HTMLHeadingElement>>('heading');

  // Bound from the :categoryId route parameter; undefined on /tasks.
  readonly categoryId = input<string>();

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
  readonly editingTaskId = signal<string | null>(null);

  readonly editForm = new FormGroup({
    title: new FormControl('', { nonNullable: true, validators: TITLE_VALIDATORS}),
    description: new FormControl<string | null>(null),
    categoryId: new FormControl<string | null>(null)
  });

  // The edit form starts valid, so the error is shown as soon as the user empties the title, not only on blur.
  showEditTitleError(): boolean {
    const title = this.editForm.controls.title;
    return title.invalid && (title.dirty || title.touched);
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
        next: () => this.focusTaskSwitch(task.id),
        error: (err: unknown) => notifyActionError(this.toast, err, 'Failed to update task status.')
      });
  }

  startEdit(task: TodoTask): void {
    this.editingTaskId.set(task.id);
    this.editForm.setValue({
      title: task.title,
      description: task.description || null,
      categoryId: task.categoryId || null
    });
  }

  cancelEdit(): void {
    this.editingTaskId.set(null);
    this.editForm.reset();
  }

  saveEdit(task: TodoTask): void {
    if (this.editForm.invalid) return;

    this.trackingTaskId.set(task.id);

    const formValue = this.editForm.getRawValue();
    const updateDto: TodoTaskUpdateDto = {
      title: formValue.title.trim(),
      description: formValue.description?.trim() || null,
      isCompleted: task.isCompleted,
      categoryId: formValue.categoryId
    };

    this.taskStore.update(task.id, updateDto)
      .pipe(finalize(() => this.trackingTaskId.set(null)))
      .subscribe({
        next: () => this.cancelEdit(),
        error: (err: unknown) => notifyActionError(this.toast, err, 'Failed to update task.')
      });
  }

  // No confirmation: the deletion can be undone from the toast for a few seconds.
  deleteTask(task: TodoTask): void {
    const section = task.isCompleted ? this.completedTasks() : this.activeTasks();
    const position = section.findIndex(t => t.id === task.id);
    const neighbour = section[position + 1] ?? section[position - 1];

    void this.taskStore.deleteWithUndo(task).then(outcome => {
      if (outcome === 'undone') {
        this.focusTaskSwitch(task.id);
      }
    });

    // The deleted card's button is gone, so focus moves to the next task in the same section.
    afterNextRender(() => {
      const next = neighbour && this.host.nativeElement.querySelector<HTMLButtonElement>(`#delete-${neighbour.id}`);
      (next ?? this.heading().nativeElement).focus();
    }, { injector: this.injector });
  }

  // Toggling moves the task to the other section and re-creates its switch, so focus would drop to the body.
  private focusTaskSwitch(taskId: string): void {
    this.completedOpen.set(true);
    afterNextRender(
      () => this.host.nativeElement.querySelector<HTMLInputElement>(`#check-${taskId}`)?.focus(),
      { injector: this.injector }
    );
  }
}
