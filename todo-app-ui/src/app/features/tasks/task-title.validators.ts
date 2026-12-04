import { Validators } from '@angular/forms';
import { maxLength, requiredError, schema, validate } from '@angular/forms/signals';

export const TITLE_VALIDATORS = [Validators.required, Validators.pattern(/\S/)];

// Applied with apply() to the title field of both the quick add and the details form.
export const taskTitleSchema = schema<string>(title => {
  // A whitespace-only title passes `required` but is rejected by the API after trimming.
  validate(title, ({ value }) =>
    value().trim() ? undefined : requiredError({ message: 'Title is required.' })
  );
  maxLength(title, 200, { message: 'Title must be at most 200 characters.' });
});
