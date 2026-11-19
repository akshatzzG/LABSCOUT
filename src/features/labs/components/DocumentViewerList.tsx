import { FileText, Loader2 } from 'lucide-react';
import { useState } from 'react';

import { Button, useToast } from '@/components/ui';
import type { LaboratoryDocument } from '@/shared/types/database';

import { createDocumentSignedUrl } from '../api/documents';
import { DOCUMENT_LABELS } from '../schemas';

/**
 * Evidence list for one submission.
 *
 * Downloads go through a five-minute signed URL. The tab is opened before the
 * URL is requested so a pop-up blocker does not treat it as background traffic.
 */
export function DocumentViewerList({
  documents,
  emptyMessage = 'No documents are attached to this version.',
}: {
  documents: LaboratoryDocument[];
  emptyMessage?: string;
}) {
  const { toast } = useToast();
  const [openingId, setOpeningId] = useState<string | null>(null);

  if (documents.length === 0) {
    return <p className="text-sm text-ink-600">{emptyMessage}</p>;
  }

  async function open(document: LaboratoryDocument) {
    const tab = window.open('', '_blank', 'noopener,noreferrer');
    setOpeningId(document.id);

    try {
      const url = await createDocumentSignedUrl(document.storage_path, document.file_name);
      if (tab) {
        tab.location.href = url;
      } else {
        window.location.assign(url);
      }
    } catch {
      tab?.close();
      toast({
        title: 'Could not open the document',
        description: 'The link may have expired. Reload and try again.',
        variant: 'error',
      });
    } finally {
      setOpeningId(null);
    }
  }

  return (
    <ul className="flex flex-col gap-1.5">
      {documents.map((document) => (
        <li
          key={document.id}
          className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-ink-50 px-2.5 py-1.5"
        >
          <span className="flex min-w-0 flex-col gap-0.5 text-xs text-ink-700">
            <span className="flex items-center gap-2">
              <FileText className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="font-medium">{DOCUMENT_LABELS[document.doc_type]}</span>
            </span>
            <span className="truncate pl-5 text-ink-500">
              {document.file_name} · {(document.size_bytes / 1024).toFixed(0)} KB
            </span>
          </span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={openingId === document.id}
            onClick={() => void open(document)}
          >
            {openingId === document.id ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            ) : null}
            Open
          </Button>
        </li>
      ))}
    </ul>
  );
}
