import { Button, Textarea, TextField } from '@/components/ui';
import { formatPaise } from '@/lib/format';
import { useZodForm } from '@/lib/forms';
import type { Laboratory } from '@/shared/types/database';

import {
  labProfileSchema,
  paiseToRupeeInput,
  type LabProfileInput,
  type LabProfileValues,
} from '../schemas';

function initialValues(lab: Laboratory | null): LabProfileInput {
  return {
    name: lab?.name ?? '',
    legalName: lab?.legal_name ?? '',
    description: lab?.description ?? '',
    phone: lab?.phone ?? '',
    email: lab?.email ?? '',
    website: lab?.website ?? '',
    registrationNumber: lab?.registration_number ?? '',
    gstin: lab?.gstin ?? '',
    establishedYear: lab?.established_year?.toString() ?? '',
    nablAccredited: lab?.nabl_accredited ?? false,
    homeCollectionAvailable: lab?.home_collection_available ?? false,
    homeCollectionFeeRupees: lab ? paiseToRupeeInput(lab.home_collection_fee_paise) : '',
    homeCollectionRadiusKm: lab?.home_collection_radius_km?.toString() ?? '',
    dailyHomeCollectionCapacity: lab?.daily_home_collection_capacity?.toString() ?? '',
  };
}

export function LabProfileForm({
  laboratory,
  submitLabel,
  isSaving,
  onSave,
}: {
  laboratory: Laboratory | null;
  submitLabel: string;
  isSaving: boolean;
  onSave: (values: LabProfileValues) => Promise<void>;
}) {
  const form = useZodForm(labProfileSchema, initialValues(laboratory));

  return (
    <form
      className="flex flex-col gap-6"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit(onSave);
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

      <section className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Laboratory name"
          required
          value={form.values.name}
          error={form.errors.name}
          onChange={(event) => form.setValue('name', event.target.value)}
        />
        <TextField
          label="Legal name"
          hint="As printed on your registration certificate, if different."
          value={form.values.legalName ?? ''}
          error={form.errors.legalName}
          onChange={(event) => form.setValue('legalName', event.target.value)}
        />

        <TextField
          label="Contact number"
          type="tel"
          inputMode="tel"
          required
          value={form.values.phone}
          error={form.errors.phone}
          onChange={(event) => form.setValue('phone', event.target.value)}
        />
        <TextField
          label="Public email"
          type="email"
          inputMode="email"
          required
          value={form.values.email}
          error={form.errors.email}
          onChange={(event) => form.setValue('email', event.target.value)}
        />

        <TextField
          label="Website"
          inputMode="url"
          hint="Optional."
          value={form.values.website ?? ''}
          error={form.errors.website}
          onChange={(event) => form.setValue('website', event.target.value)}
        />
        <TextField
          label="Established year"
          inputMode="numeric"
          hint="Optional."
          value={form.values.establishedYear ?? ''}
          error={form.errors.establishedYear}
          onChange={(event) => form.setValue('establishedYear', event.target.value)}
        />

        <TextField
          label="Clinical Establishment registration number"
          hint="Optional here, but the certificate itself is mandatory at verification."
          value={form.values.registrationNumber ?? ''}
          error={form.errors.registrationNumber}
          onChange={(event) => form.setValue('registrationNumber', event.target.value)}
        />
        <TextField
          label="GSTIN"
          hint="Adding a GSTIN means a GST certificate becomes mandatory."
          value={form.values.gstin ?? ''}
          error={form.errors.gstin}
          onChange={(event) => form.setValue('gstin', event.target.value)}
        />
      </section>

      <Textarea
        label="About the laboratory"
        hint="Shown on your public profile. Do not include medical claims or guarantees."
        value={form.values.description ?? ''}
        error={form.errors.description}
        onChange={(event) => form.setValue('description', event.target.value)}
      />

      <label className="flex items-start gap-2 text-sm text-ink-800">
        <input
          type="checkbox"
          className="mt-0.5 size-4 accent-brand-700"
          checked={form.values.nablAccredited}
          onChange={(event) => form.setValue('nablAccredited', event.target.checked)}
        />
        <span>
          This laboratory is NABL accredited
          <span className="block text-xs text-ink-500">
            Shown as a badge only after an admin verifies your NABL certificate.
          </span>
        </span>
      </label>

      <fieldset className="flex flex-col gap-4 rounded-lg border border-ink-200 p-4">
        <legend className="px-1 text-sm font-medium text-ink-900">Home collection</legend>

        <label className="flex items-start gap-2 text-sm text-ink-800">
          <input
            type="checkbox"
            className="mt-0.5 size-4 accent-brand-700"
            checked={form.values.homeCollectionAvailable}
            onChange={(event) => form.setValue('homeCollectionAvailable', event.target.checked)}
          />
          <span>
            We collect samples from patients&apos; homes
            <span className="block text-xs text-ink-500">
              You will be able to set per-test availability later. This enables home bookings.
            </span>
          </span>
        </label>

        {form.values.homeCollectionAvailable ? (
          <div className="grid gap-4 sm:grid-cols-3">
            <TextField
              label="Collection fee (₹)"
              inputMode="decimal"
              value={form.values.homeCollectionFeeRupees}
              error={form.errors.homeCollectionFeeRupees}
              onChange={(event) => form.setValue('homeCollectionFeeRupees', event.target.value)}
            />
            <TextField
              label="Radius (km)"
              inputMode="decimal"
              required
              value={form.values.homeCollectionRadiusKm ?? ''}
              error={form.errors.homeCollectionRadiusKm}
              onChange={(event) => form.setValue('homeCollectionRadiusKm', event.target.value)}
            />
            <TextField
              label="Collections per day"
              inputMode="numeric"
              required
              value={form.values.dailyHomeCollectionCapacity ?? ''}
              error={form.errors.dailyHomeCollectionCapacity}
              onChange={(event) => form.setValue('dailyHomeCollectionCapacity', event.target.value)}
            />
          </div>
        ) : null}

        {laboratory ? (
          <p className="text-xs text-ink-500">
            Current fee: {formatPaise(laboratory.home_collection_fee_paise)}.
          </p>
        ) : null}
      </fieldset>

      <div className="flex items-center gap-3">
        <Button type="submit" isLoading={isSaving || form.isSubmitting}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
