import { AlertTriangle } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';

import { Button, TextField, useToast } from '@/components/ui';
import { useZodForm } from '@/lib/forms';

import { useDeleteAccount } from '../hooks/useAccount';
import { deleteAccountSchema } from '../schemas';

/**
 * Erasure requires typing DELETE.
 *
 * This is not a security control — the RPC is authorised by the session — it is
 * the last chance to notice that a destructive, irreversible action was clicked
 * by accident.
 */
export function DeleteAccountPanel() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const deleteAccount = useDeleteAccount();
  const [expanded, setExpanded] = useState(false);

  const form = useZodForm(deleteAccountSchema, { confirmation: '' });

  if (!expanded) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm leading-relaxed text-ink-600">
          Deleting your account removes your name, phone number, photo and sign-in credentials.
          Booking records are kept for three years without your personal details, as required for
          financial traceability.
        </p>
        <div>
          <Button variant="secondary" onClick={() => setExpanded(true)}>
            Delete my account
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form
      className="flex flex-col gap-4 rounded-lg border border-danger-100 bg-danger-50 p-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit(async () => {
          await deleteAccount.mutateAsync();
          toast({
            title: 'Your account has been deleted',
            description: 'You have been signed out on every device.',
            variant: 'success',
          });
          void navigate('/', { replace: true });
        });
      }}
    >
      <p className="flex items-start gap-2 text-sm font-medium text-danger-700">
        <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        This cannot be undone.
      </p>

      <p className="text-sm leading-relaxed text-ink-700">
        Your email address is released and all sessions are revoked. Type{' '}
        <span className="font-mono font-semibold">DELETE</span> to confirm.
      </p>

      {form.formError ? (
        <p role="alert" className="text-sm font-medium text-danger-700">
          {form.formError}
        </p>
      ) : null}

      <TextField
        label="Type DELETE to confirm"
        autoComplete="off"
        value={form.values.confirmation}
        error={form.errors.confirmation}
        onChange={(event) => form.setValue('confirmation', event.target.value)}
      />

      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          variant="danger"
          isLoading={form.isSubmitting || deleteAccount.isPending}
          disabled={form.values.confirmation.trim().toUpperCase() !== 'DELETE'}
        >
          Permanently delete account
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            setExpanded(false);
            form.reset();
          }}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}
