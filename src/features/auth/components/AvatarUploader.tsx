import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';

import { Button, Skeleton, useToast } from '@/components/ui';
import { toAppError } from '@/lib/errors';

import {
  avatarFileError,
  createAvatarSignedUrl,
  removeAvatarObject,
  setAvatarPath,
  uploadAvatarFile,
} from '../api/avatar';

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean).slice(0, 2);
  if (parts.length === 0) return 'LS';
  return parts.map((part) => part[0]?.toUpperCase() ?? '').join('');
}

/**
 * Avatar upload for the signed-in user.
 *
 * The file lands at `avatars/<uid>/…`, which is the only prefix the storage
 * policy accepts. Upload and profile update are one operation: if the update
 * fails the new object is removed, so the profile never points at a file that
 * does not exist.
 */
export function AvatarUploader({
  userId,
  path,
  fullName,
  onChanged,
}: {
  userId: string;
  path: string | null;
  fullName: string;
  onChanged: () => void;
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);

  const signedUrl = useQuery({
    queryKey: ['avatar', path],
    queryFn: () => createAvatarSignedUrl(path!),
    enabled: Boolean(path),
    staleTime: 30 * 60_000,
  });

  const save = useMutation({
    mutationFn: async (file: File) => {
      const newPath = await uploadAvatarFile(userId, file);
      try {
        await setAvatarPath(userId, newPath);
      } catch (updateError) {
        await removeAvatarObject(newPath).catch(() => undefined);
        throw updateError;
      }
      return newPath;
    },
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['avatar'] });
      onChanged();
      toast({ title: 'Photo updated', variant: 'success' });
    },
    onError: (mutationError) => {
      const appError = toAppError(mutationError);
      setError(appError.message);
      toast({
        title: 'Could not update your photo',
        description: appError.message,
        variant: 'error',
      });
    },
  });

  const remove = useMutation({
    mutationFn: async () => {
      if (!path) return;
      await setAvatarPath(userId, null);
      await removeAvatarObject(path).catch(() => undefined);
    },
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['avatar'] });
      onChanged();
      toast({ title: 'Photo removed', variant: 'success' });
    },
    onError: (mutationError) => {
      const appError = toAppError(mutationError);
      setError(appError.message);
    },
  });

  function chooseFile(file: File | undefined) {
    if (!file) return;
    const reason = avatarFileError(file);
    if (reason) {
      setError(reason);
      return;
    }
    save.mutate(file);
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-50 text-lg font-semibold text-brand-700">
          {path && signedUrl.data ? (
            <img src={signedUrl.data} alt={fullName} className="size-16 object-cover" />
          ) : signedUrl.isPending && path ? (
            <Skeleton className="size-16 rounded-full" />
          ) : (
            <span aria-hidden="true">{initialsOf(fullName)}</span>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="secondary"
            isLoading={save.isPending}
            onClick={() => inputRef.current?.click()}
          >
            <Camera className="size-4" aria-hidden="true" />
            {path ? 'Change photo' : 'Upload photo'}
          </Button>

          {path ? (
            <Button
              size="sm"
              variant="ghost"
              isLoading={remove.isPending}
              onClick={() => remove.mutate()}
            >
              <Trash2 className="size-4" aria-hidden="true" />
              Remove
            </Button>
          ) : null}
        </div>

        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          aria-label="Choose a profile photo"
          onChange={(event) => {
            chooseFile(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
      </div>

      <p className="text-xs text-ink-500">JPEG, PNG or WebP, up to 2 MB.</p>

      {error ? (
        <p role="alert" className="text-xs font-medium text-danger-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}
