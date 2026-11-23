import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';

import { HomePage } from './HomePage';

function renderPage() {
  return render(
    <MemoryRouter>
      <HomePage />
    </MemoryRouter>,
  );
}

describe('HomePage', () => {
  it('presents the value proposition and the in-page journey', () => {
    renderPage();

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Compare diagnostic test prices before you book.',
    );
    expect(screen.getByRole('heading', { name: 'Search a test' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Compare laboratories' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Request a booking' })).toBeInTheDocument();
  });

  it('offers a real search entry point instead of illustrative prices', () => {
    renderPage();

    expect(screen.getByRole('search')).toBeInTheDocument();
    expect(screen.getByLabelText('Search a diagnostic test')).toBeInTheDocument();
    expect(screen.getByText('Live prices')).toBeInTheDocument();
    expect(screen.queryByText('Illustrative')).not.toBeInTheDocument();
  });

  it('states the current onboarding and booking position', () => {
    renderPage();

    expect(screen.getByText(/invitation-led during the private preview/i)).toBeInTheDocument();
    expect(screen.getByText(/patient booking requests are not open yet/i)).toBeInTheDocument();
  });
});
