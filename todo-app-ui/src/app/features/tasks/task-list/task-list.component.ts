import {FormControl, FormGroup, ReactiveFormsModule} from '@angular/forms';
import {Component, computed, inject, input, signal} from '@angular/core';
import {RouterLink} from '@angular/router';
import {TodoTask, TodoTaskUpdateDto} from '../../../core/models/task.model';
import {CategoryStore} from '../../../core/stores/category.store';
import {TaskStore} from '../../../core/stores/task.store';
import {finalize} from 'rxjs';
import {TaskFormComponent} from '../task-form/task-form.component';
import {TITLE_VALIDATORS} from '../task-title.validators';

@Component ({
  selector: 'app-task-list',
  imports: [ReactiveFormsModule, RouterLink, TaskFormComponent],
  templateUrl: './task-list.component.html'
})
export class TaskListComponent {
  private readonly taskStore = inject(TaskStore);
  private readonly categoryStore = inject(CategoryStore);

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

  readonly loading = this.taskStore.loading;
  readonly loadError = this.taskStore.loadError;
  readonly error = signal<string | null>(null);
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

  toggleStatus(task: TodoTask): void {
    this.trackingTaskId.set(task.id);
    this.error.set(null);

    const updateDto: TodoTaskUpdateDto = {
      title: task.title,
      description: task.description,
      categoryId: task.categoryId,
      isCompleted: !task.isCompleted,
    };

    this.taskStore.update(task.id, updateDto)
      .pipe(finalize(() => this.trackingTaskId.set(null)))
      .subscribe({
        error: (err: unknown) => {
          this.error.set('Failed to update task status');
          console.error('Error updating task status', err);
        }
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
    this.error.set(null);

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
        error: (err: unknown) => {
          this.error.set('Failed to update task');
          console.error('Error updating task', err);
        }
      })
  }

  deleteTask(taskId: string) : void {
    if (!confirm('Delete this task?')) return;

    this.trackingTaskId.set(taskId);
    this.error.set(null);

    this.taskStore.delete(taskId)
      .pipe(finalize(() => this.trackingTaskId.set(null)))
      .subscribe({
        error: (err: unknown)=> {
          this.error.set('Failed to delete task.');
          console.error('Error deleting task', err);
        }
      });
  }
}
