import { useToast } from '@/components/ui';

import { useLabConsole } from '@/app/layouts/useLabConsole';
import { LabProfileForm } from '../components/LabProfileForm';
import { useUpdateLaboratory } from '../hooks';

export function LabProfilePage() {
  const { laboratory, role } = useLabConsole();
  const { toast } = useToast();
  const updateLaboratory = useUpdateLaboratory(laboratory.id);

  if (role === 'staff') {
    return (
      <div className="container-page max-w-2xl py-8">
        <div className="rounded-card border border-ink-200 bg-surface p-5 text-sm leading-relaxed text-ink-700">
          <h2 className="text-base font-semibold text-ink-900">{laboratory.name}</h2>
          <p className="mt-2">{laboratory.description ?? 'No description.'}</p>
          <p className="mt-2 text-ink-600">
            {laboratory.phone} · {laboratory.email}
          </p>
          <p className="mt-3 text-xs text-ink-500">
            Only owners and managers can edit the laboratory profile. Ask an owner if something
            needs changing.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="container-page max-w-3xl py-8">
      <div className="mb-4">
        <h2 className="text-lg font-semibold text-ink-900">Laboratory profile</h2>
        <p className="mt-1 text-sm text-ink-600">
          This information appears on the public profile once the laboratory is verified.
        </p>
      </div>

      <div className="rounded-card border border-ink-200 bg-surface p-5 shadow-card sm:p-6">
        <LabProfileForm
          key={laboratory.updated_at}
          laboratory={laboratory}
          submitLabel="Save profile"
          isSaving={updateLaboratory.isPending}
          onSave={async (values) => {
            await updateLaboratory.mutateAsync(values);
            toast({ title: 'Profile saved', variant: 'success' });
          }}
        />
      </div>
    </div>
  );
}
