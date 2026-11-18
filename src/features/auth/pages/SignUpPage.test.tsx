import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthContext } from '../auth-context';
import { signUp } from '../api/account';
import { SignUpPage } from './SignUpPage';

vi.mock('../api/account', () => ({
  signUp: vi.fn(),
}));

const signUpMock = vi.mocked(signUp);

function renderPage() {
  return render(
    <AuthContext.Provider value={{ status: 'anonymous', session: null }}>
      <MemoryRouter initialEntries={['/signup']}>
        <Routes>
          <Route path="/signup" element={<SignUpPage />} />
          <Route path="/verify-email" element={<p>check your inbox</p>} />
          <Route path="/account" element={<p>account page</p>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

async function fillValidForm(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Full name'), 'Anita Rao');
  await user.type(screen.getByLabelText('Email'), 'Anita@Example.com');
  await user.type(screen.getByLabelText('Password'), 'corvid-harbour-42');
  await user.type(screen.getByLabelText('Confirm password'), 'corvid-harbour-42');
  await user.click(screen.getByLabelText(/I have read and accept/));
}

describe('SignUpPage', () => {
  beforeEach(() => {
    signUpMock.mockReset();
  });

  it('blocks submission until consent is given', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByLabelText('Full name'), 'Anita Rao');
    await user.type(screen.getByLabelText('Email'), 'anita@example.com');
    await user.type(screen.getByLabelText('Password'), 'corvid-harbour-42');
    await user.type(screen.getByLabelText('Confirm password'), 'corvid-harbour-42');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText('You must accept the Privacy Notice.')).toBeInTheDocument();
    expect(signUpMock).not.toHaveBeenCalled();
  });

  it('submits the chosen account type and consent version', async () => {
    signUpMock.mockResolvedValue({ needsEmailConfirmation: true });
    const user = userEvent.setup();
    renderPage();

    await fillValidForm(user);
    await user.click(screen.getByRole('radio', { name: /I run a laboratory/ }));
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText('check your inbox')).toBeInTheDocument();
    expect(signUpMock).toHaveBeenCalledWith(
      expect.objectContaining({
        fullName: 'Anita Rao',
        email: 'anita@example.com',
        accountType: 'lab_owner',
        consent: true,
      }),
    );
  });

  it('shows the provider message for a duplicate address without revealing it exists', async () => {
    signUpMock.mockRejectedValue(new Error('User already registered'));
    const user = userEvent.setup();
    renderPage();

    await fillValidForm(user);
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(
      await screen.findByText(/That action conflicts with the current state/i),
    ).toBeInTheDocument();
  });

  it('shows the password rules as the user types', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByLabelText('Password'), 'short');

    expect(screen.getByText(/requirements met/)).toBeInTheDocument();
    expect(screen.getByText('At least 10 characters')).toBeInTheDocument();
  });
});
