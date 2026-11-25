import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { DiagnosticTestSearchResult } from '@/shared/types/database';

import { useSearchDiagnosticTests } from '../hooks';
import { TestSearchCombobox } from './TestSearchCombobox';

vi.mock('../hooks', () => ({
  useSearchDiagnosticTests: vi.fn(),
}));

const TEST: DiagnosticTestSearchResult = {
  id: 'test-1',
  slug: 'complete-blood-count-cbc',
  name: 'Complete Blood Count (CBC)',
  short_name: 'CBC',
  category_id: 'category-1',
  category_name: 'Haematology',
  sample_type: 'Blood',
  fasting_required: false,
  report_tat_hours: 24,
};

function mockResults(data: DiagnosticTestSearchResult[] = [TEST]) {
  vi.mocked(useSearchDiagnosticTests).mockReturnValue({
    data,
    isPending: false,
    isError: false,
  } as unknown as ReturnType<typeof useSearchDiagnosticTests>);
}

describe('TestSearchCombobox', () => {
  beforeEach(() => {
    mockResults();
  });

  it('connects the input, listbox and status as an ARIA combobox', async () => {
    const user = userEvent.setup();
    render(<TestSearchCombobox existingTestIds={new Set()} onSelect={vi.fn()} />);

    const input = screen.getByRole('combobox', { name: 'Add a test from the catalogue' });
    expect(input).toHaveAttribute('aria-expanded', 'false');
    expect(input).toHaveAttribute('aria-describedby', 'catalog-test-status');
    expect(screen.getByText('Type at least two characters.')).toBeVisible();

    await user.type(input, 'cb');

    const listbox = await screen.findByRole('listbox');
    expect(input).toHaveAttribute('aria-expanded', 'true');
    expect(input).toHaveAttribute('aria-controls', 'catalog-test-results');
    expect(within(listbox).getAllByRole('option')).toHaveLength(1);
    expect(screen.getByText(/1 matching test/)).toBeVisible();
  });

  it('supports Arrow keys and Enter without moving focus off the input', async () => {
    const onSelect = vi.fn();
    const user = userEvent.setup();
    render(<TestSearchCombobox existingTestIds={new Set()} onSelect={onSelect} />);

    const input = screen.getByRole('combobox', { name: 'Add a test from the catalogue' });
    await user.type(input, 'cb');
    await screen.findByRole('listbox');

    await user.keyboard('{ArrowDown}');
    expect(input).toHaveAttribute('aria-activedescendant', 'catalog-test-results-option-0');
    expect(input).toHaveFocus();
    expect(screen.getByRole('option')).toHaveAttribute('aria-selected', 'true');

    await user.keyboard('{Enter}');
    expect(onSelect).toHaveBeenCalledWith(TEST);
    expect(input).toHaveValue('');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('closes the listbox on Escape', async () => {
    const user = userEvent.setup();
    render(<TestSearchCombobox existingTestIds={new Set()} onSelect={vi.fn()} />);

    const input = screen.getByRole('combobox', { name: 'Add a test from the catalogue' });
    await user.type(input, 'cb');
    await screen.findByRole('listbox');

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(input).toHaveAttribute('aria-expanded', 'false');
  });
});
