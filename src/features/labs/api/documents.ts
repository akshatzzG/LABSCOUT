import { AppError, toAppError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

export const LAB_DOCUMENT_BUCKET = 'lab-documents';
export const LAB_DOCUMENT_MAX_BYTES = 5 * 1024 * 1024;
export const LAB_DOCUMENT_MIME_TYPES = ['application/pdf', 'image/jpeg', 'image/png'] as const;

const EXTENSIONS: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
};

/** Friendly pre-check. The bucket and the submission RPC enforce the same limits. */
export function labDocumentFileError(file: File): string | null {
  if (!LAB_DOCUMENT_MIME_TYPES.includes(file.type as (typeof LAB_DOCUMENT_MIME_TYPES)[number])) {
    return 'Upload a PDF, JPEG or PNG file.';
  }

  if (file.size < 1) {
    return 'That file is empty.';
  }

  if (file.size > LAB_DOCUMENT_MAX_BYTES) {
    return 'Choose a file smaller than 5 MB.';
  }

  return null;
}

export async function uploadLabDocument(
  labId: string,
  file: File,
): Promise<{ path: string; fileName: string }> {
  const reason = labDocumentFileError(file);
  if (reason) throw new AppError('INVALID_INPUT', reason);

  const extension = EXTENSIONS[file.type] ?? 'pdf';
  const path = `${labId}/draft/${crypto.randomUUID()}.${extension}`;

  const { error } = await supabase.storage.from(LAB_DOCUMENT_BUCKET).upload(path, file, {
    contentType: file.type,
    cacheControl: '3600',
    upsert: false,
  });

  if (error) throw toAppError(error);

  return { path, fileName: file.name.slice(0, 255) };
}

export async function createDocumentSignedUrl(path: string, fileName?: string): Promise<string> {
  const { data, error } = await supabase.storage
    .from(LAB_DOCUMENT_BUCKET)
    .createSignedUrl(path, 5 * 60, fileName ? { download: fileName } : undefined);

  if (error) throw toAppError(error);
  return data.signedUrl;
}

/** Only objects that no submission references can be deleted; the bucket policy enforces it. */
export async function removeDraftDocument(path: string): Promise<void> {
  const { error } = await supabase.storage.from(LAB_DOCUMENT_BUCKET).remove([path]);
  if (error) throw toAppError(error);
}
