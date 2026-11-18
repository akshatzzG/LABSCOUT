import { Button, TextField, useToast } from '@/components/ui';
import { useZodForm } from '@/lib/forms';

import { useUpdateProfile } from '../hooks/useAccount';
import { profileSchema } from '../schemas';

/**
 * Remounting is the parent's job when server values change (`key` on the
 * component), so this form never needs a sync effect.
 */
export function ProfileForm({
  fullName,
  phone,
  city,
}: {
  fullName: string;
  phone: string | null;
  city: string | null;
}) {
  const { toast } = useToast();
  const updateProfile = useUpdateProfile();

  const form = useZodForm(profileSchema, {
    fullName,
    phone: phone ?? '',
    city: city ?? '',
  });

  const isDirty =
    form.values.fullName !== fullName ||
    (form.values.phone ?? '') !== (phone ?? '') ||
    (form.values.city ?? '') !== (city ?? '');

  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit(async (values) => {
          await updateProfile.mutateAsync(values);
          toast({ title: 'Profile saved', variant: 'success' });
        });
      }}
    >
      {form.formError ? (
        <p
          role="alert"
          className="rounded-lg border border-danger-100 bg-danger-50 p-3 text-sm text-danger-700"
        >
          {form.formError}
        </p>
      ) : null}

      <TextField
        label="Full name"
        autoComplete="name"
        required
        value={form.values.fullName}
        error={form.errors.fullName}
        onChange={(event) => form.setValue('fullName', event.target.value)}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Mobile number"
          type="tel"
          autoComplete="tel"
          inputMode="tel"
          hint="Optional, used to coordinate bookings."
          value={form.values.phone ?? ''}
          error={form.errors.phone}
          onChange={(event) => form.setValue('phone', event.target.value)}
        />

        <TextField
          label="City"
          autoComplete="address-level2"
          value={form.values.city ?? ''}
          error={form.errors.city}
          onChange={(event) => form.setValue('city', event.target.value)}
        />
      </div>

      <div className="flex items-center gap-3">
        <Button type="submit" isLoading={form.isSubmitting} disabled={!isDirty}>
          Save changes
        </Button>
        {!isDirty ? <span className="text-xs text-ink-500">No unsaved changes.</span> : null}
      </div>
    </form>
  );
}
