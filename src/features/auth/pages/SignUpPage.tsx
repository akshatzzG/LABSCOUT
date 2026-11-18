import { Link, Navigate, useNavigate } from 'react-router';

import { Button, PasswordField, TextField } from '@/components/ui';
import { useZodForm } from '@/lib/forms';

import { signUp } from '../api/account';
import { AuthCard } from '../components/AuthCard';
import { ConsentField } from '../components/ConsentField';
import { FormAlert } from '../components/FormAlert';
import { PasswordStrengthMeter } from '../components/PasswordStrengthMeter';
import { signUpSchema, type AccountType } from '../schemas';
import { useAuth } from '../useAuth';

const ACCOUNT_TYPES: Array<{
  value: AccountType;
  title: string;
  description: string;
}> = [
  {
    value: 'patient',
    title: 'I am booking tests',
    description: 'Compare prices and request a booking at a laboratory in Indore.',
  },
  {
    value: 'lab_owner',
    title: 'I run a laboratory',
    description: 'Create a laboratory profile. Onboarding is not open yet.',
  },
];

export function SignUpPage() {
  const { status } = useAuth();
  const navigate = useNavigate();

  const form = useZodForm(signUpSchema, {
    fullName: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    accountType: 'patient',
    consent: false,
  });

  if (status === 'authenticated') {
    return <Navigate to="/account" replace />;
  }

  return (
    <AuthCard
      title="Create your account"
      description="Patients and laboratory owners use the same account. You can add a laboratory after verification."
      footer={
        <p className="text-sm text-ink-600">
          Already have an account?{' '}
          <Link
            to="/signin"
            className="font-medium text-brand-700 underline-offset-4 hover:underline"
          >
            Sign in
          </Link>
        </p>
      }
    >
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void form.handleSubmit(async (values) => {
            const result = await signUp(values);

            if (result.needsEmailConfirmation) {
              void navigate('/verify-email', {
                replace: true,
                state: { email: values.email },
              });
              return;
            }

            // Confirmation disabled in this environment: the session already exists.
            void navigate('/account', { replace: true });
          });
        }}
      >
        {form.formError ? <FormAlert>{form.formError}</FormAlert> : null}

        <TextField
          label="Full name"
          autoComplete="name"
          required
          value={form.values.fullName}
          error={form.errors.fullName}
          onChange={(event) => form.setValue('fullName', event.target.value)}
        />

        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          inputMode="email"
          hint="We send a verification link and booking updates here."
          required
          value={form.values.email}
          error={form.errors.email}
          onChange={(event) => form.setValue('email', event.target.value)}
        />

        <TextField
          label="Mobile number"
          type="tel"
          autoComplete="tel"
          inputMode="tel"
          hint="Optional. Used only to coordinate a booking."
          value={form.values.phone ?? ''}
          error={form.errors.phone}
          onChange={(event) => form.setValue('phone', event.target.value)}
        />

        <div className="flex flex-col gap-2">
          <PasswordField
            label="Password"
            autoComplete="new-password"
            required
            value={form.values.password}
            error={form.errors.password}
            onChange={(event) => form.setValue('password', event.target.value)}
          />
          <PasswordStrengthMeter password={form.values.password} />
        </div>

        <PasswordField
          label="Confirm password"
          autoComplete="new-password"
          required
          value={form.values.confirmPassword}
          error={form.errors.confirmPassword}
          onChange={(event) => form.setValue('confirmPassword', event.target.value)}
        />

        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-medium text-ink-800">How will you use LabScout?</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {ACCOUNT_TYPES.map((option) => {
              const checked = form.values.accountType === option.value;
              return (
                <label
                  key={option.value}
                  className={
                    checked
                      ? 'flex cursor-pointer flex-col gap-1 rounded-lg border border-brand-600 bg-brand-50 p-3 ring-2 ring-brand-600/15'
                      : 'flex cursor-pointer flex-col gap-1 rounded-lg border border-ink-200 bg-surface p-3 hover:bg-ink-50'
                  }
                >
                  <span className="flex items-center gap-2 text-sm font-medium text-ink-900">
                    <input
                      type="radio"
                      name="accountType"
                      value={option.value}
                      checked={checked}
                      onChange={() => form.setValue('accountType', option.value)}
                      className="size-4 accent-brand-700"
                    />
                    {option.title}
                  </span>
                  <span className="text-xs leading-relaxed text-ink-600">{option.description}</span>
                </label>
              );
            })}
          </div>
          {form.errors.accountType ? (
            <p role="alert" className="text-xs font-medium text-danger-700">
              {form.errors.accountType}
            </p>
          ) : null}
        </fieldset>

        <ConsentField
          checked={form.values.consent}
          onChange={(checked) => form.setValue('consent', checked)}
          error={form.errors.consent}
        />

        <Button type="submit" fullWidth size="lg" isLoading={form.isSubmitting}>
          {form.isSubmitting ? 'Creating account…' : 'Create account'}
        </Button>

        <p className="text-xs leading-relaxed text-ink-500">
          We will email you a verification link. Laboratory accounts are reviewed before a
          laboratory profile becomes visible to patients.
        </p>
      </form>
    </AuthCard>
  );
}
