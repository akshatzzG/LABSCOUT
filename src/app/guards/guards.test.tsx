import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AuthContextValue } from '@/features/auth/auth-context';
import { RequireAuth } from './RequireAuth';
import { RequireRole } from './RequireRole';

let authState: AuthContextValue;
let identityState: {
  profile: null;
  roles: Array<'patient' | 'lab_owner'>;
  isLoading: boolean;
  isError: boolean;
  refetch: () => void;
};

vi.mock('@/features/auth/useAuth', () => ({
  useAuth: () => authState,
}));

vi.mock('@/features/auth/hooks/useIdentity', () => ({
  useIdentity: () => identityState,
}));

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{`${location.pathname}${location.search}`}</output>;
}

const anonymous: AuthContextValue = { status: 'anonymous', session: null };

beforeEach(() => {
  authState = anonymous;
  identityState = {
    profile: null,
    roles: [],
    isLoading: false,
    isError: false,
    refetch: () => undefined,
  };
});

describe('RequireAuth', () => {
  function renderGuard() {
    return render(
      <MemoryRouter initialEntries={['/account']}>
        <Routes>
          <Route path="/signin" element={<LocationProbe />} />
          <Route element={<RequireAuth />}>
            <Route path="/account" element={<p>secret account</p>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
  }

  it('sends anonymous visitors to sign in with a return path', () => {
    renderGuard();

    expect(screen.getByTestId('location')).toHaveTextContent('/signin?next=%2Faccount');
    expect(screen.queryByText('secret account')).not.toBeInTheDocument();
  });

  it('renders a loading state while the session resolves', () => {
    authState = { status: 'loading', session: null };
    renderGuard();

    expect(screen.getByText('Loading LabScout…')).toBeInTheDocument();
  });

  it('renders the route for an authenticated session', () => {
    authState = { status: 'authenticated', session: {} as AuthContextValue['session'] };
    renderGuard();

    expect(screen.getByText('secret account')).toBeInTheDocument();
  });
});

describe('RequireRole', () => {
  function renderGuard(roles: Array<'patient' | 'lab_owner'>) {
    return render(
      <MemoryRouter initialEntries={['/lab']}>
        <Routes>
          <Route path="/signin" element={<LocationProbe />} />
          <Route element={<RequireRole roles={roles} />}>
            <Route path="/lab" element={<p>lab dashboard</p>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
  }

  it('shows a 403 surface for the wrong role', () => {
    authState = { status: 'authenticated', session: {} as AuthContextValue['session'] };
    identityState = { ...identityState, roles: ['patient'] };

    renderGuard(['lab_owner']);

    expect(screen.getByText('You do not have access to this page')).toBeInTheDocument();
    expect(screen.queryByText('lab dashboard')).not.toBeInTheDocument();
  });

  it('renders the route when the role is held', () => {
    authState = { status: 'authenticated', session: {} as AuthContextValue['session'] };
    identityState = { ...identityState, roles: ['lab_owner'] };

    renderGuard(['lab_owner']);

    expect(screen.getByText('lab dashboard')).toBeInTheDocument();
  });

  it('waits for roles before deciding', () => {
    authState = { status: 'authenticated', session: {} as AuthContextValue['session'] };
    identityState = { ...identityState, isLoading: true };

    renderGuard(['lab_owner']);

    expect(screen.getByText('Loading LabScout…')).toBeInTheDocument();
  });
});
