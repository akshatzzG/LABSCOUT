import { FileText, Loader2, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';

import { Button, useToast } from '@/components/ui';
import { toAppError } from '@/lib/errors';
import type { DocumentType } from '@/shared/types/database';

import { labDocumentFileError, removeDraftDocument, uploadLabDocument } from '../api/documents';
import { DOCUMENT_DESCRIPTIONS, DOCUMENT_LABELS, DOCUMENT_TYPES } from '../schemas';

export type UploadedDocument = {
  docType: DocumentType;
  path: string;
  fileName: string;
};

/**
 * Upload slots for verification evidence.
 *
 * Files are uploaded as soon as they are chosen, so the submit step only sends
 * storage paths. Removing a file before submission deletes the object again;
 * after submission the object is referenced and the bucket refuses deletion.
 */
export function DocumentUploader({
  labId,
  uploaded,
  requiredTypes,
  disabled = false,
  onAdd,
  onRemove,
  onBusyChange,
}: {
  labId: string;
  uploaded: UploadedDocument[];
  requiredTypes: DocumentType[];
  disabled?: boolean;
  onAdd: (document: UploadedDocument) => void;
  onRemove: (path: string) => void;
  onBusyChange: (delta: 1 | -1) => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      {DOCUMENT_TYPES.map((docType) => (
        <DocumentRow
          key={docType}
          labId={labId}
          docType={docType}
          required={requiredTypes.includes(docType)}
          files={uploaded.filter((document) => document.docType === docType)}
          disabled={disabled}
          onAdd={onAdd}
          onRemove={onRemove}
          onBusyChange={onBusyChange}
        />
      ))}
    </div>
  );
}

function DocumentRow({
  labId,
  docType,
  required,
  files,
  disabled,
  onAdd,
  onRemove,
  onBusyChange,
}: {
  labId: string;
  docType: DocumentType;
  required: boolean;
  files: UploadedDocument[];
  disabled: boolean;
  onAdd: (document: UploadedDocument) => void;
  onRemove: (path: string) => void;
  onBusyChange: (delta: 1 | -1) => void;
}) {
  const { toast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isRemoving, setIsRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const satisfied = files.length > 0;

  async function handleFile(file: File | undefined) {
    if (!file) return;

    const reason = labDocumentFileError(file);
    if (reason) {
      setError(reason);
      return;
    }

    setError(null);
    setIsUploading(true);
    onBusyChange(1);

    try {
      const { path, fileName } = await uploadLabDocument(labId, file);
      onAdd({ docType, path, fileName });
    } catch (uploadError) {
      setError(toAppError(uploadError).message);
    } finally {
      setIsUploading(false);
      onBusyChange(-1);
    }
  }

  async function handleRemove(path: string) {
    setIsRemoving(true);
    try {
      await removeDraftDocument(path);
      onRemove(path);
    } catch (removeError) {
      toast({
        title: 'Could not remove the file',
        description: toAppError(removeError).message,
        variant: 'error',
      });
    } finally {
      setIsRemoving(false);
    }
  }

  return (
    <div className="rounded-lg border border-ink-200 bg-surface p-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink-900">
            {DOCUMENT_LABELS[docType]}
            {required ? (
              <span className="rounded-full bg-warning-50 px-2 py-0.5 text-xs font-medium text-warning-700 ring-1 ring-inset ring-warning-100">
                Required
              </span>
            ) : (
              <span className="text-xs font-normal text-ink-500">Optional</span>
            )}
            {satisfied ? (
              <span className="text-xs font-medium text-success-700">Uploaded</span>
            ) : null}
          </p>
          <p className="text-xs leading-relaxed text-ink-500">{DOCUMENT_DESCRIPTIONS[docType]}</p>
        </div>

        <div>
          <input
            ref={inputRef}
            type="file"
            accept="application/pdf,image/jpeg,image/png"
            className="sr-only"
            aria-label={`Upload ${DOCUMENT_LABELS[docType]}`}
            disabled={disabled || isUploading}
            onChange={(event) => {
              void handleFile(event.target.files?.[0]);
              event.target.value = '';
            }}
          />
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={disabled || isUploading}
            onClick={() => inputRef.current?.click()}
          >
            {isUploading ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Upload className="size-4" aria-hidden="true" />
            )}
            {isUploading ? 'Uploading…' : 'Choose file'}
          </Button>
        </div>
      </div>

      {files.length > 0 ? (
        <ul className="mt-3 flex flex-col gap-1.5">
          {files.map((file) => (
            <li
              key={file.path}
              className="flex items-center justify-between gap-3 rounded-md bg-ink-50 px-2.5 py-1.5"
            >
              <span className="flex min-w-0 items-center gap-2 text-xs text-ink-700">
                <FileText className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{file.fileName}</span>
              </span>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                aria-label={`Remove ${file.fileName}`}
                disabled={disabled || isRemoving}
                onClick={() => void handleRemove(file.path)}
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}

      {error ? (
        <p role="alert" className="mt-2 text-xs font-medium text-danger-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}
