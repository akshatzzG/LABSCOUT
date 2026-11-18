import { renderHook, act } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { useZodForm } from './forms';

const schema = z.object({
  name: z.string().min(2, 'Too short.'),
  age: z.number().min(18, 'Must be an adult.'),
});

function setup(initial = { name: '', age: 0 }) {
  return renderHook(() => useZodForm(schema, initial));
}

describe('useZodForm', () => {
  it('shows field errors and does not call the handler for invalid input', async () => {
    const { result } = setup();
    const onValid = vi.fn();

    let outcome: boolean | undefined;
    await act(async () => {
      outcome = await result.current.handleSubmit(onValid);
    });

    expect(outcome).toBe(false);
    expect(onValid).not.toHaveBeenCalled();
    expect(result.current.errors).toEqual({ name: 'Too short.', age: 'Must be an adult.' });
  });

  it('parses and submits valid values', async () => {
    const { result } = setup({ name: 'Anita Rao', age: 34 });
    const onValid = vi.fn();

    await act(async () => {
      await result.current.handleSubmit(onValid);
    });

    expect(onValid).toHaveBeenCalledWith({ name: 'Anita Rao', age: 34 });
    expect(result.current.errors).toEqual({});
  });

  it('clears a field error as soon as the value changes', async () => {
    const { result } = setup();

    await act(async () => {
      await result.current.handleSubmit(() => undefined);
    });
    expect(result.current.errors.name).toBe('Too short.');

    act(() => result.current.setValue('name', 'Anita'));
    expect(result.current.errors.name).toBeUndefined();
  });

  it('surfaces a thrown AppError message as a form-level error', async () => {
    const { result } = setup({ name: 'Anita Rao', age: 34 });

    await act(async () => {
      const ok = await result.current.handleSubmit(async () => {
        const { AppError } = await import('./errors');
        throw new AppError('RATE_LIMITED');
      });
      expect(ok).toBe(false);
    });

    expect(result.current.formError).toBe('Too many requests. Please wait a moment and try again.');
    expect(result.current.isSubmitting).toBe(false);
  });

  it('collapses unknown throws to the internal message', async () => {
    const { result } = setup({ name: 'Anita Rao', age: 34 });

    await act(async () => {
      await result.current.handleSubmit(() => {
        throw new Error('connection reset by 10.0.0.4');
      });
    });

    expect(result.current.formError).toBe('Something went wrong on our side. Please try again.');
    expect(result.current.formError).not.toContain('10.0.0.4');
  });

  it('reset clears values and errors', async () => {
    const { result } = setup();

    await act(async () => {
      await result.current.handleSubmit(() => undefined);
    });
    act(() => result.current.reset());

    expect(result.current.errors).toEqual({});
    expect(result.current.formError).toBeNull();
    expect(result.current.values).toEqual({ name: '', age: 0 });
  });
});
