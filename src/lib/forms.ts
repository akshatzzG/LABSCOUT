import { useCallback, useState } from 'react';
import type { z } from 'zod';

import { toAppError } from './errors';

type FieldErrors<T> = Partial<Record<keyof T & string, string>>;

export type ZodForm<Schema extends z.ZodType> = {
  values: z.input<Schema>;
  errors: FieldErrors<z.input<Schema>>;
  formError: string | null;
  isSubmitting: boolean;
  setValue: <K extends keyof z.input<Schema> & string>(name: K, value: z.input<Schema>[K]) => void;
  setFormError: (message: string | null) => void;
  reset: (next?: z.input<Schema>) => void;
  /** Parses, runs the handler, and converts any throw into a safe message. */
  handleSubmit: (onValid: (data: z.output<Schema>) => Promise<void> | void) => Promise<boolean>;
};

/**
 * Minimal form state on top of Zod.
 *
 * Deliberately not a form library: every form in M2 is a handful of fields, and
 * a shared hook keeps validation identical while avoiding another dependency.
 * Field errors come from `issue.path[0]`, so the schema stays the single source
 * of truth for what is valid and what the message says.
 */
export function useZodForm<Schema extends z.ZodType>(
  schema: Schema,
  initialValues: z.input<Schema>,
): ZodForm<Schema> {
  type Input = z.input<Schema>;
  type Field = keyof Input & string;

  const [values, setValues] = useState<Input>(initialValues);
  const [errors, setErrors] = useState<FieldErrors<Input>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const setValue = useCallback(
    <K extends Field>(name: K, value: Input[K]) => {
      setValues((current) => ({ ...(current as Record<string, unknown>), [name]: value }) as Input);
      setErrors((current) => {
        if (!(name in current)) return current;
        const next = { ...current };
        delete next[name];
        return next;
      });
      setFormError(null);
    },
    [setValues],
  );

  const reset = useCallback(
    (next?: Input) => {
      setValues(next ?? initialValues);
      setErrors({});
      setFormError(null);
      setIsSubmitting(false);
    },
    [initialValues],
  );

  const handleSubmit = useCallback(
    async (onValid: (data: z.output<Schema>) => Promise<void> | void) => {
      const parsed = schema.safeParse(values);

      if (!parsed.success) {
        const next: FieldErrors<Input> = {};
        for (const issue of parsed.error.issues) {
          const key = issue.path[0];
          if (typeof key === 'string' && !(key in next)) {
            next[key as Field] = issue.message;
          }
        }
        setErrors(next);
        setFormError(null);
        return false;
      }

      setErrors({});
      setFormError(null);
      setIsSubmitting(true);

      try {
        await onValid(parsed.data);
        return true;
      } catch (error) {
        // AppError messages are written for humans; anything else has already
        // been collapsed to a safe INTERNAL message by toAppError.
        setFormError(toAppError(error).message);
        return false;
      } finally {
        setIsSubmitting(false);
      }
    },
    [schema, values],
  );

  return { values, errors, formError, isSubmitting, setValue, setFormError, reset, handleSubmit };
}
