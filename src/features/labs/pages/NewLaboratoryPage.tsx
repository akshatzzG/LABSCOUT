import { ArrowLeft } from 'lucide-react';
import { Link, useNavigate } from 'react-router';

import { useToast } from '@/components/ui';

import { LabProfileForm } from '../components/LabProfileForm';
import { useCreateLaboratory } from '../hooks';

export function NewLaboratoryPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const createLaboratory = useCreateLaboratory();

  return (
    <div className="container-page flex max-w-3xl flex-col gap-6 py-10">
      <div>
        <Link
          to="/lab"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-500 hover:text-ink-800"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Your laboratories
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Add a laboratory</h1>
        <p className="mt-1 text-sm leading-relaxed text-ink-600">
          This saves a private draft. Nothing is public until an admin verifies the laboratory. You
          can edit every field later.
        </p>
      </div>

      <div className="rounded-card border border-ink-200 bg-surface p-5 shadow-card sm:p-6">
        <LabProfileForm
          laboratory={null}
          submitLabel="Create draft"
          isSaving={createLaboratory.isPending}
          onSave={async (values) => {
            const labId = await createLaboratory.mutateAsync(values);
            toast({
              title: 'Laboratory draft created',
              description: 'Add the address and opening hours next.',
              variant: 'success',
            });
            void navigate(`/lab/${labId}/operations`, { replace: true });
          }}
        />
      </div>
    </div>
  );
}
