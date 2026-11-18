import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';

import { Button, PasswordField, TextField } from '@/components/ui';
import { toAppError } from '@/lib/errors';
import { useZodForm } from '@/lib/forms';
import { safeRedirectPath } from '@/lib/redirect';

import { signIn } from '../api/account';
import { AuthCard } from '../components/AuthCard';
import { FormAlert } from '../components/FormAlert';
import { signInSchema } from '../schemas';
import { useAuth } from '../useAuth';

export function SignInPage() {
  const { status } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const next = safeRedirectPath(searchParams.get('next'));
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);

  const form = useZodForm(signInSchema, { email: '', password: '' });

  if (status === 'authenticated') {
    return <Navigate to={next} replace />;
  }

  return (
    <AuthCard
      title="Sign in"
      description="Use the email address you registered with."
      footer={
        <div className="flex flex-col gap-2 text-sm">
          <p className="text-ink-600">
            New to LabScout?{' '}
            <Link
              to="/signup"
              className="font-medium text-brand-700 underline-offset-4 hover:underline"
            >
              Create an account
            </Link>
          </p>
          <p>
            <Link
              to="/forgot-password"
              className="font-medium text-brand-700 underline-offset-4 hover:underline"
            >
              Forgot your password?
            </Link>
          </p>
        </div>
      }
    >
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void form.handleSubmit(async (values) => {
            try {
              await signIn(values);
            } catch (error) {
              if (toAppError(error).code === 'EMAIL_UNVERIFIED') {
                setUnverifiedEmail(values.email);
                return;
              }
              throw error;
            }
            void navigate(next, { replace: true });
          });
        }}
      >
        {form.formError ? <FormAlert>{form.formError}</FormAlert> : null}

        {unverifiedEmail ? (
          <FormAlert variant="info">
            <p>
              <span className="font-medium">{unverifiedEmail}</span> has not been verified yet. Open
              the link in the email we sent, or resend it.
            </p>
            <Link
              to={`/verify-email?email=${encodeURIComponent(unverifiedEmail)}`}
              className="mt-1 inline-block font-medium underline underline-offset-4"
            >
              Resend verification email
            </Link>
          </FormAlert>
        ) : null}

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

        <PasswordField
          label="Password"
          autoComplete="current-password"
          required
          value={form.values.password}
          error={form.errors.password}
          onChange={(event) => form.setValue('password', event.target.value)}
        />

        <Button type="submit" fullWidth size="lg" isLoading={form.isSubmitting}>
          {form.isSubmitting ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
    </AuthCard>
  );
}
