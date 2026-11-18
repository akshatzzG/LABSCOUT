import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Session } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';

import { ToastProvider } from '@/components/ui';

import { resendVerificationEmail } from '../api/account';
import { AuthContext } from '../auth-context';
import { VerifyEmailBanner } from './VerifyEmailBanner';

vi.mock('../api/account', () => ({
  resendVerificationEmail: vi.fn(),
}));

const resendMock = vi.mocked(resendVerificationEmail);

function sessionWith(emailConfirmedAt: string | null): Session {
  return {
    access_token: 'test',
    refresh_token: 'test',
    expires_in: 3600,
    token_type: 'bearer',
    user: {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      email: 'anita@example.com',
      email_confirmed_at: emailConfirmedAt,
    },
  } as unknown as Session;
}

function renderBanner(session: Session | null) {
  return render(
    <AuthContext.Provider value={{ status: session ? 'authenticated' : 'anonymous', session }}>
      <ToastProvider>
        <VerifyEmailBanner />
      </ToastProvider>
    </AuthContext.Provider>,
  );
}

describe('VerifyEmailBanner', () => {
  it('stays hidden for verified accounts', () => {
    const { container } = renderBanner(sessionWith('2026-01-15T10:00:00.000Z'));
    expect(container).toBeEmptyDOMElement();
  });

  it('stays hidden for anonymous visitors', () => {
    const { container } = renderBanner(null);
    expect(container).toBeEmptyDOMElement();
  });

  it('names the unverified address and offers a resend', async () => {
    resendMock.mockResolvedValue(undefined);
    const user = userEvent.setup();

    renderBanner(sessionWith(null));

    expect(screen.getByText('anita@example.com')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Resend email' }));

    await waitFor(() => expect(resendMock).toHaveBeenCalledWith('anita@example.com'));
    expect(await screen.findByRole('button', { name: /Resend in \d+s/ })).toBeDisabled();
  });

  it('reports a rate limit instead of pretending the email was sent', async () => {
    resendMock.mockRejectedValue({ code: 'over_email_send_rate_limit', message: '' });
    const user = userEvent.setup();

    renderBanner(sessionWith(null));

    await user.click(screen.getByRole('button', { name: 'Resend email' }));

    expect(await screen.findByText(/Too many requests/i)).toBeInTheDocument();
  });
});
