import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthContext } from '../auth-context';
import { signIn } from '../api/account';
import { SignInPage } from './SignInPage';

vi.mock('../api/account', () => ({
  signIn: vi.fn(),
}));

const signInMock = vi.mocked(signIn);

function renderAt(url: string) {
  return render(
    <AuthContext.Provider value={{ status: 'anonymous', session: null }}>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path="/signin" element={<SignInPage />} />
          <Route path="/account" element={<p>account page</p>} />
          <Route path="/lab/bookings" element={<p>bookings page</p>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe('SignInPage', () => {
  beforeEach(() => {
    signInMock.mockReset();
  });

  it('reports both empty fields without calling the API', async () => {
    const user = userEvent.setup();
    renderAt('/signin');

    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Enter your email address.')).toBeInTheDocument();
    expect(screen.getByText('Enter your password.')).toBeInTheDocument();
    expect(signInMock).not.toHaveBeenCalled();
  });

  it('shows the mapped message for wrong credentials', async () => {
    signInMock.mockRejectedValue(new Error('Invalid login credentials'));
    const user = userEvent.setup();
    renderAt('/signin');

    await user.type(screen.getByLabelText('Email'), 'anita@example.com');
    await user.type(screen.getByLabelText('Password'), 'wrong-password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Email or password is incorrect.')).toBeInTheDocument();
    expect(screen.queryByText(/invalid login credentials/i)).not.toBeInTheDocument();
  });

  it('offers a resend path when the address is unverified', async () => {
    signInMock.mockRejectedValue(new Error('Email not confirmed'));
    const user = userEvent.setup();
    renderAt('/signin');

    await user.type(screen.getByLabelText('Email'), 'anita@example.com');
    await user.type(screen.getByLabelText('Password'), 'corvid-harbour-42');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    const link = await screen.findByRole('link', { name: 'Resend verification email' });
    expect(link).toHaveAttribute('href', '/verify-email?email=anita%40example.com');
  });

  it('returns to the requested page after signing in', async () => {
    signInMock.mockResolvedValue(undefined);
    const user = userEvent.setup();
    renderAt('/signin?next=%2Flab%2Fbookings');

    await user.type(screen.getByLabelText('Email'), 'anita@example.com');
    await user.type(screen.getByLabelText('Password'), 'corvid-harbour-42');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('bookings page')).toBeInTheDocument();
  });

  it('ignores an off-site next parameter', async () => {
    signInMock.mockResolvedValue(undefined);
    const user = userEvent.setup();
    renderAt('/signin?next=https%3A%2F%2Fevil.example');

    await user.type(screen.getByLabelText('Email'), 'anita@example.com');
    await user.type(screen.getByLabelText('Password'), 'corvid-harbour-42');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => expect(screen.getByText('account page')).toBeInTheDocument());
  });
});
