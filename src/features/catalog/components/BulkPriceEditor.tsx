import { ClipboardPaste, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { Badge, Button, Input, Textarea } from '@/components/ui';
import { formatPaise } from '@/lib/format';

import { applyPriceCsv, parsePriceCsv, rupeesToPaise, type OfferDraft } from '../schemas';

type Props = {
  drafts: OfferDraft[];
  error: string | null;
  isSaving: boolean;
  onChange: (next: OfferDraft[]) => void;
  onRemove: (draft: OfferDraft) => void;
  onSave: () => void;
};

const HEADER = 'text-left text-xs font-semibold uppercase tracking-wide text-ink-500';

export function BulkPriceEditor({ drafts, error, isSaving, onChange, onRemove, onSave }: Props) {
  const [showPaste, setShowPaste] = useState(false);
  const [pasteValue, setPasteValue] = useState('');
  const [pasteMessage, setPasteMessage] = useState<string | null>(null);

  function update(index: number, patch: Partial<OfferDraft>) {
    onChange(
      drafts.map((draft, position) => (position === index ? { ...draft, ...patch } : draft)),
    );
  }

  function applyPaste() {
    const lines = parsePriceCsv(pasteValue);
    const result = applyPriceCsv(drafts, lines);

    if (lines.length === 0) {
      setPasteMessage('Paste at least one row.');
      return;
    }

    onChange(result.drafts);

    const parts: string[] = [];
    if (result.applied.length > 0) parts.push(`${result.applied.length} row(s) updated`);
    if (result.unmatched.length > 0) parts.push(`not found: ${result.unmatched.join(', ')}`);
    if (result.invalid.length > 0) parts.push(`invalid: ${result.invalid.join(', ')}`);
    setPasteMessage(parts.join(' · '));
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-ink-600">
          {drafts.length} {drafts.length === 1 ? 'test' : 'tests'} in the price book
        </p>

        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => setShowPaste((current) => !current)}>
            <ClipboardPaste className="size-4" aria-hidden="true" />
            Paste prices
          </Button>
          <Button size="sm" isLoading={isSaving} onClick={onSave}>
            Save all changes
          </Button>
        </div>
      </div>

      {showPaste ? (
        <div className="rounded-card border border-ink-200 bg-surface p-4">
          <Textarea
            label="Paste rows"
            rows={4}
            value={pasteValue}
            hint="One test per line: name, price, MRP, TAT hours. MRP and TAT are optional."
            onChange={(event) => {
              setPasteValue(event.target.value);
              setPasteMessage(null);
            }}
          />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" onClick={applyPaste}>
              Apply to the table
            </Button>
            {pasteMessage ? <p className="text-xs text-ink-600">{pasteMessage}</p> : null}
          </div>
        </div>
      ) : null}

      {error ? (
        <p
          role="alert"
          className="rounded-lg border border-danger-200 bg-danger-50 px-3 py-2 text-sm text-danger-800"
        >
          {error}
        </p>
      ) : null}

      <div className="overflow-x-auto rounded-card border border-ink-200 bg-surface">
        <table className="w-full min-w-[820px] border-collapse text-sm">
          <caption className="sr-only">Editable price book rows</caption>
          <thead className="border-b border-ink-200 bg-ink-50">
            <tr>
              <th scope="col" className={`${HEADER} px-3 py-2`}>
                Test
              </th>
              <th scope="col" className={`${HEADER} px-3 py-2`}>
                Price (₹)
              </th>
              <th scope="col" className={`${HEADER} px-3 py-2`}>
                MRP (₹)
              </th>
              <th scope="col" className={`${HEADER} px-3 py-2`}>
                TAT (h)
              </th>
              <th scope="col" className={`${HEADER} px-3 py-2`}>
                Home
              </th>
              <th scope="col" className={`${HEADER} px-3 py-2`}>
                Listed
              </th>
              <th scope="col" className={`${HEADER} px-3 py-2`}>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {drafts.map((draft, index) => {
              const price = rupeesToPaise(draft.price);
              const list = draft.mrp === '' ? null : rupeesToPaise(draft.mrp);
              const saving = price !== null && list !== null && list > price ? list - price : null;

              return (
                <tr
                  key={`${draft.offerId ?? 'new'}-${draft.diagnosticTestId}`}
                  className="border-b border-ink-100 last:border-b-0"
                >
                  <td className="px-3 py-2 align-top">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-ink-900">{draft.testName}</span>
                      {draft.offerId === null ? <Badge tone="info">New</Badge> : null}
                    </div>
                    <p className="text-xs text-ink-500">
                      {draft.categoryName}
                      {saving !== null ? ` · saves ${formatPaise(saving)} off MRP` : ''}
                    </p>
                  </td>

                  <td className="px-3 py-2 align-top">
                    <Input
                      aria-label={`Price for ${draft.testName}`}
                      className="h-9 w-24"
                      inputMode="decimal"
                      value={draft.price}
                      onChange={(event) => update(index, { price: event.target.value })}
                    />
                  </td>

                  <td className="px-3 py-2 align-top">
                    <Input
                      aria-label={`MRP for ${draft.testName}`}
                      className="h-9 w-24"
                      inputMode="decimal"
                      value={draft.mrp}
                      onChange={(event) => update(index, { mrp: event.target.value })}
                    />
                  </td>

                  <td className="px-3 py-2 align-top">
                    <Input
                      aria-label={`Turnaround hours for ${draft.testName}`}
                      className="h-9 w-20"
                      inputMode="numeric"
                      value={draft.tat}
                      onChange={(event) => update(index, { tat: event.target.value })}
                    />
                  </td>

                  <td className="px-3 py-2 align-top">
                    <input
                      type="checkbox"
                      aria-label={`Home collection for ${draft.testName}`}
                      className="mt-2 size-4 rounded border-ink-300"
                      checked={draft.homeCollectionAvailable}
                      onChange={(event) =>
                        update(index, { homeCollectionAvailable: event.target.checked })
                      }
                    />
                  </td>

                  <td className="px-3 py-2 align-top">
                    <input
                      type="checkbox"
                      aria-label={`List ${draft.testName} publicly`}
                      className="mt-2 size-4 rounded border-ink-300"
                      checked={draft.isAvailable}
                      onChange={(event) => update(index, { isAvailable: event.target.checked })}
                    />
                  </td>

                  <td className="px-3 py-2 align-top">
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Remove ${draft.testName}`}
                      onClick={() => onRemove(draft)}
                    >
                      <Trash2 className="size-4 text-danger-700" aria-hidden="true" />
                    </Button>
                  </td>
                </tr>
              );
            })}

            {drafts.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-3 py-8 text-center text-sm text-ink-500">
                  No tests in the price book yet. Search the catalogue above to add the first one.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="flex justify-end">
        <Button isLoading={isSaving} onClick={onSave}>
          Save all changes
        </Button>
      </div>
    </div>
  );
}
