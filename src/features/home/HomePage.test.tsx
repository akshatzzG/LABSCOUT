import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { HomePage } from './HomePage';

describe('HomePage', () => {
  it('presents the value proposition and the in-page journey', () => {
    render(<HomePage />);

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Compare diagnostic test prices before you book.',
    );
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(2);
    expect(screen.getByRole('heading', { name: 'Search a test' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Compare laboratories' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Request a booking' })).toBeInTheDocument();
  });

  it('labels illustrative pricing so it cannot be mistaken for live listings', () => {
    render(<HomePage />);

    expect(screen.getByText('Illustrative')).toBeInTheDocument();
    expect(screen.getByText(/not real listings/i)).toBeInTheDocument();
  });

  it('states that onboarding is not open yet', () => {
    render(<HomePage />);

    expect(screen.getByText(/does not accept laboratory registrations/i)).toBeInTheDocument();
  });
});
