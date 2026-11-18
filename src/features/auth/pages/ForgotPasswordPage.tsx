import { useState } from 'react';
import { Link } from 'react-router';

import { Button, TextField } from '@/components/ui';
import { useZodForm } from '@/lib/forms';

import { requestPasswordReset } from '../api/account';
import { AuthCard } from '../components/AuthCard';
import { FormAlert } from '../components/FormAlert';
import { forgotPasswordSchema } from '../schemas';

export function ForgotPasswordPage() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const form = useZodForm(forgotPasswordSchema, { email: '' });

  return (
    <AuthCard
      title="Reset your password"
      description="We will email you a single-use link that expires in one hour."
      footer={
        <p className="text-sm text-ink-600">
          Remembered it?{' '}
          <Link
            to="/signin"
            className="font-medium text-brand-700 underline-offset-4 hover:underline"
          >
            Back to sign in
          </Link>
        </p>
      }
    >
      {sentTo ? (
        <div className="flex flex-col gap-4">
          <FormAlert variant="success">
            If an account exists for <span className="font-medium">{sentTo}</span>, a reset link is
            on its way. The same message is shown for every address so this page cannot be used to
            discover who has an account.
          </FormAlert>

          <Button
            variant="secondary"
            fullWidth
            onClick={() => {
              setSentTo(null);
              form.reset({ email: '' });
            }}
          >
            Use a different email
          </Button>
        </div>
      ) : (
        <form
          className="flex flex-col gap-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit(async (values) => {
              await requestPasswordReset(values.email);
              setSentTo(values.email);
            });
          }}
        >
          {form.formError ? <FormAlert>{form.formError}</FormAlert> : null}

          <TextField
            label="Email"
            type="email"
            autoComplete="email"
            inputMode="email"
            required
            value={form.values.email}
            error={form.errors.email}
            onChange={(event) => form.setValue('email', event.target.value)}
          />

          <Button type="submit" fullWidth size="lg" isLoading={form.isSubmitting}>
            {form.isSubmitting ? 'Sending…' : 'Send reset link'}
          </Button>
        </form>
      )}
    </AuthCard>
  );
}
