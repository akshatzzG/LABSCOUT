import { useMutation, useQueryClient } from '@tanstack/react-query';

import { AppError } from '@/lib/errors';

import { reauthenticateAndDelete, updateProfile } from '../api/account';
import type { DeleteAccountValues, ProfileValues } from '../schemas';
import { useAuth } from '../useAuth';

function useOptionalUserId(): string | null {
  const { session } = useAuth();
  return session?.user.id ?? null;
}

export function useUpdateProfile() {
  const userId = useOptionalUserId();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (values: ProfileValues) => {
      if (!userId) throw new AppError('AUTH_REQUIRED');
      return updateProfile(userId, values);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['identity'] }),
  });
}

/**
 * Erasure invalidates every cached query: the local session is gone and any
 * stale profile in the cache would describe an account that no longer exists.
 */
export function useDeleteAccount() {
  const queryClient = useQueryClient();
  const { session } = useAuth();

  return useMutation({
    mutationFn: (values: DeleteAccountValues) => {
      if (!session?.user.email) throw new AppError('AUTH_REQUIRED');
      return reauthenticateAndDelete(session.user.email, values.password);
    },
    onSuccess: () => {
      queryClient.clear();
    },
  });
}
