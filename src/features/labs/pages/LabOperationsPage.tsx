import { useToast } from '@/components/ui';

import { useLabConsole } from '@/app/layouts/useLabConsole';
import { LabAddressForm } from '../components/LabAddressForm';
import { LabHoursForm } from '../components/LabHoursForm';
import { useLabAddress, useLabHours, useSaveAddress, useSaveHours } from '../hooks';

export function LabOperationsPage() {
  const { laboratory, role } = useLabConsole();
  const { toast } = useToast();
  const address = useLabAddress(laboratory.id);
  const hours = useLabHours(laboratory.id);
  const saveAddress = useSaveAddress(laboratory.id);
  const saveHours = useSaveHours(laboratory.id);

  if (role === 'staff') {
    return (
      <div className="container-page max-w-2xl py-8">
        <div className="rounded-card border border-ink-200 bg-surface p-5 text-sm leading-relaxed text-ink-700">
          <h2 className="text-base font-semibold text-ink-900">Address &amp; hours</h2>
          <p className="mt-2">
            {address.data
              ? [
                  address.data.line1,
                  address.data.line2,
                  address.data.locality,
                  address.data.city,
                  address.data.pincode,
                ]
                  .filter(Boolean)
                  .join(', ')
              : 'No address saved yet.'}
          </p>
          <p className="mt-3 text-xs text-ink-500">
            Only owners and managers can change the address or the weekly schedule.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="container-page flex max-w-3xl flex-col gap-6 py-8">
      <section className="rounded-card border border-ink-200 bg-surface p-5 shadow-card sm:p-6">
        <h2 className="text-lg font-semibold text-ink-900">Primary address</h2>
        <p className="mb-4 mt-1 text-sm leading-relaxed text-ink-600">
          The address patients will see. One primary address per laboratory for now; additional
          branches are a later milestone.
        </p>

        {address.isPending ? (
          <p className="text-sm text-ink-500">Loading the saved address…</p>
        ) : (
          <LabAddressForm
            key={address.data?.updated_at ?? 'new'}
            address={address.data ?? null}
            isSaving={saveAddress.isPending}
            onSave={async (values) => {
              await saveAddress.mutateAsync(values);
              toast({ title: 'Address saved', variant: 'success' });
            }}
          />
        )}
      </section>

      <section className="rounded-card border border-ink-200 bg-surface p-5 shadow-card sm:p-6">
        <h2 className="text-lg font-semibold text-ink-900">Opening hours</h2>
        <p className="mb-4 mt-1 text-sm leading-relaxed text-ink-600">
          When patients can visit. Home collection windows are configured separately, later.
        </p>

        {hours.isPending ? (
          <p className="text-sm text-ink-500">Loading the saved schedule…</p>
        ) : (
          <LabHoursForm
            hours={hours.data ?? []}
            isSaving={saveHours.isPending}
            onSave={async (days) => {
              await saveHours.mutateAsync(days);
              toast({ title: 'Schedule saved', variant: 'success' });
            }}
          />
        )}
      </section>

      <p className="text-xs leading-relaxed text-ink-500">
        Both the address and at least one open day are required before a verification submission is
        accepted.
      </p>
    </div>
  );
}
