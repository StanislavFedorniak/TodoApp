import {Component, effect, inject, input, signal} from '@angular/core';
import {FormControl, FormGroup, ReactiveFormsModule} from '@angular/forms';
import {finalize} from 'rxjs';
import {TaskStore} from '../../../core/stores/task.store';
import {notifyActionError} from '../../../core/utils/notify-action-error';
import {ToastService} from '../../../shared/toast/toast.service';
import {TodoTaskCreateDto} from '../../../core/models/task.model';
import {Category} from '../../../core/models/category.model';
import {TITLE_VALIDATORS} from '../task-title.validators';

@Component({
  selector: 'app-task-form',
  imports: [ReactiveFormsModule],
  templateUrl: './task-form.component.html'
})
export class TaskFormComponent {
  private readonly taskStore = inject(TaskStore);
  private readonly toast = inject(ToastService);

  readonly categories = input.required<Category[]>();
  // The list the user is looking at; a new task lands there unless they pick another category.
  readonly defaultCategoryId = input<string | null>(null);

  readonly isSubmitting = signal<boolean>(false);

  readonly taskForm = new FormGroup({
    title: new FormControl('', { nonNullable: true, validators: TITLE_VALIDATORS }),
    description: new FormControl<string | null>(null),
    categoryId: new FormControl<string | null>(null)
  });

  constructor() {
    effect(() => this.taskForm.controls.categoryId.setValue(this.defaultCategoryId()));
  }

  showTitleError(): boolean {
    const tasks = this.taskForm.controls.title;
    return tasks.invalid && tasks.touched;
  }

  addTask(): void {
    if (this.taskForm.invalid) return;

    this.isSubmitting.set(true);

    const formValue = this.taskForm.getRawValue();
    const newTask: TodoTaskCreateDto = {
      title: formValue.title.trim(),
      description: formValue.description?.trim() || null,
      categoryId: formValue.categoryId
    };

    this.taskStore.create(newTask)
      .pipe(finalize(() => this.isSubmitting.set(false)))
      .subscribe({
        next: () => this.taskForm.reset({ title: '', description: null, categoryId: this.defaultCategoryId() }),
        error: (err: unknown) => notifyActionError(this.toast, err, 'Failed to create task.')
      });
  }
}
