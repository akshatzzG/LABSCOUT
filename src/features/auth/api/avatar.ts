import { AppError, toAppError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

export const AVATAR_BUCKET = 'avatars';
export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
export const AVATAR_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

/**
 * Client-side pre-check for a friendly message. The bucket enforces the same
 * limits server-side; this function is a convenience, never the control.
 */
export function avatarFileError(file: File): string | null {
  if (!AVATAR_MIME_TYPES.includes(file.type as (typeof AVATAR_MIME_TYPES)[number])) {
    return 'Choose a JPEG, PNG or WebP image.';
  }
  if (file.size > AVATAR_MAX_BYTES) {
    return 'Choose an image smaller than 2 MB.';
  }
  return null;
}

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export async function uploadAvatarFile(userId: string, file: File): Promise<string> {
  const reason = avatarFileError(file);
  if (reason) throw new AppError('INVALID_INPUT', reason);

  const path = `${userId}/avatar-${Date.now()}.${EXTENSIONS[file.type] ?? 'jpg'}`;

  const { error } = await supabase.storage.from(AVATAR_BUCKET).upload(path, file, {
    contentType: file.type,
    cacheControl: '3600',
    upsert: false,
  });

  if (error) throw toAppError(error);
  return path;
}

export async function setAvatarPath(userId: string, path: string | null): Promise<void> {
  const { error } = await supabase.from('profiles').update({ avatar_path: path }).eq('id', userId);
  if (error) throw toAppError(error);
}

/** Best effort: an orphaned object is a cleanup task, not a failed save. */
export async function removeAvatarObject(path: string): Promise<void> {
  const { error } = await supabase.storage.from(AVATAR_BUCKET).remove([path]);
  if (error) throw toAppError(error);
}

export async function createAvatarSignedUrl(path: string): Promise<string> {
  const { data, error } = await supabase.storage.from(AVATAR_BUCKET).createSignedUrl(path, 60 * 60);

  if (error) throw toAppError(error);
  return data.signedUrl;
}
