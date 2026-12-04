import { Component, inject, input, signal } from '@angular/core';
import { apply, form, FormField, FormRoot, schema } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { TaskStore } from '../../../core/stores/task.store';
import { notifyActionError } from '../../../core/utils/notify-action-error';
import { ToastService } from '../../../shared/toast/toast.service';
import { taskTitleSchema } from '../task-title.validators';

interface NewTask {
  title: string;
}

// Only the title is asked for up front; description and category are set in the details panel.
@Component({
  selector: 'app-task-form',
  imports: [FormField, FormRoot],
  templateUrl: './task-form.component.html'
})
export class TaskFormComponent {
  private readonly taskStore = inject(TaskStore);
  private readonly toast = inject(ToastService);

  // The list the user is looking at; the new task lands there.
  readonly defaultCategoryId = input<string | null>(null);

  private readonly model = signal<NewTask>({ title: '' });

  readonly taskForm = form(
    this.model,
    schema<NewTask>(path => apply(path.title, taskTitleSchema)),
    {
      submission: {
        action: async () => {
          try {
            await firstValueFrom(this.taskStore.create({
              title: this.model().title.trim(),
              description: null,
              categoryId: this.defaultCategoryId()
            }));
          } catch (err: unknown) {
            notifyActionError(this.toast, err, 'Failed to create task.');
            return;
          }
          this.taskForm().reset({ title: '' });
        }
      }
    }
  );

  // Tabbing through the empty field should not flag it; the Add button is disabled anyway.
  showTitleError(): boolean {
    const title = this.taskForm.title();
    return title.dirty() && title.invalid();
  }
}
