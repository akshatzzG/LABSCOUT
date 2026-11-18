import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import { ToastProvider } from '@/components/ui';

import { DeleteAccountPanel } from './DeleteAccountPanel';

const deleteMock = vi.fn<() => Promise<void>>();

vi.mock('../hooks/useAccount', () => ({
  useDeleteAccount: () => ({ mutateAsync: deleteMock, isPending: false }),
}));

describe('DeleteAccountPanel', () => {
  function renderPanel() {
    return render(
      <MemoryRouter initialEntries={['/account']}>
        <ToastProvider>
          <Routes>
            <Route path="/account" element={<DeleteAccountPanel />} />
            <Route path="/" element={<p>home page</p>} />
          </Routes>
        </ToastProvider>
      </MemoryRouter>,
    );
  }

  it('describes the consequence before doing anything', () => {
    renderPanel();

    expect(screen.getByText(/Booking records are kept for three years/i)).toBeInTheDocument();
    expect(screen.queryByLabelText('Type DELETE to confirm')).not.toBeInTheDocument();
  });

  it('will not submit until the confirmation word is typed', async () => {
    deleteMock.mockReset();
    const user = userEvent.setup();
    renderPanel();

    await user.click(screen.getByRole('button', { name: 'Delete my account' }));

    const submit = screen.getByRole('button', { name: 'Permanently delete account' });
    expect(submit).toBeDisabled();

    await user.type(screen.getByLabelText('Type DELETE to confirm'), 'delete');
    expect(submit).toBeEnabled();

    await user.click(submit);

    await waitFor(() => expect(deleteMock).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('home page')).toBeInTheDocument();
  });

  it('cancelling clears the typed confirmation', async () => {
    const user = userEvent.setup();
    renderPanel();

    await user.click(screen.getByRole('button', { name: 'Delete my account' }));
    await user.type(screen.getByLabelText('Type DELETE to confirm'), 'DEL');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByLabelText('Type DELETE to confirm')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Delete my account' }));
    expect(screen.getByLabelText('Type DELETE to confirm')).toHaveValue('');
  });
});
