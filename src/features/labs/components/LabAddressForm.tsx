import { Button, TextField } from '@/components/ui';
import { useZodForm } from '@/lib/forms';
import type { LaboratoryAddress } from '@/shared/types/database';

import { labAddressSchema, type LabAddressInput, type LabAddressValues } from '../schemas';

function initialValues(address: LaboratoryAddress | null): LabAddressInput {
  return {
    label: address?.label ?? 'Main',
    line1: address?.line1 ?? '',
    line2: address?.line2 ?? '',
    locality: address?.locality ?? '',
    city: address?.city ?? 'Indore',
    state: address?.state ?? 'Madhya Pradesh',
    pincode: address?.pincode ?? '',
    landmark: address?.landmark ?? '',
    latitude: address?.latitude?.toString() ?? '',
    longitude: address?.longitude?.toString() ?? '',
  };
}

export function LabAddressForm({
  address,
  isSaving,
  onSave,
}: {
  address: LaboratoryAddress | null;
  isSaving: boolean;
  onSave: (values: LabAddressValues) => Promise<void>;
}) {
  const form = useZodForm(labAddressSchema, initialValues(address));

  return (
    <form
      className="flex flex-col gap-4"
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

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Building and street"
          required
          value={form.values.line1}
          error={form.errors.line1}
          onChange={(event) => form.setValue('line1', event.target.value)}
        />
        <TextField
          label="Area or landmark line"
          hint="Optional."
          value={form.values.line2 ?? ''}
          error={form.errors.line2}
          onChange={(event) => form.setValue('line2', event.target.value)}
        />
        <TextField
          label="Locality"
          required
          value={form.values.locality}
          error={form.errors.locality}
          onChange={(event) => form.setValue('locality', event.target.value)}
        />
        <TextField
          label="Landmark"
          hint="Optional, for example “opposite the district court”."
          value={form.values.landmark ?? ''}
          error={form.errors.landmark}
          onChange={(event) => form.setValue('landmark', event.target.value)}
        />
        <TextField
          label="City"
          required
          value={form.values.city}
          error={form.errors.city}
          onChange={(event) => form.setValue('city', event.target.value)}
        />
        <TextField
          label="State"
          required
          value={form.values.state}
          error={form.errors.state}
          onChange={(event) => form.setValue('state', event.target.value)}
        />
        <TextField
          label="PIN code"
          inputMode="numeric"
          required
          value={form.values.pincode}
          error={form.errors.pincode}
          onChange={(event) => form.setValue('pincode', event.target.value)}
        />
        <TextField
          label="Label"
          hint="Internal name, for example “Main branch”."
          value={form.values.label ?? ''}
          error={form.errors.label}
          onChange={(event) => form.setValue('label', event.target.value)}
        />
      </div>

      <details className="rounded-lg border border-ink-200 p-4">
        <summary className="cursor-pointer text-sm font-medium text-ink-800">
          Map coordinates (optional)
        </summary>
        <p className="mt-2 text-xs leading-relaxed text-ink-500">
          Copy latitude and longitude from a map pin. Used for distance sorting and home collection
          limits from M5; leaving them blank is fine today.
        </p>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <TextField
            label="Latitude"
            inputMode="decimal"
            value={form.values.latitude ?? ''}
            error={form.errors.latitude}
            onChange={(event) => form.setValue('latitude', event.target.value)}
          />
          <TextField
            label="Longitude"
            inputMode="decimal"
            value={form.values.longitude ?? ''}
            error={form.errors.longitude}
            onChange={(event) => form.setValue('longitude', event.target.value)}
          />
        </div>
      </details>

      <div>
        <Button type="submit" isLoading={isSaving || form.isSubmitting}>
          Save address
        </Button>
      </div>
    </form>
  );
}
