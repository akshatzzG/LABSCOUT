import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { PasswordStrengthMeter } from './PasswordStrengthMeter';

describe('PasswordStrengthMeter', () => {
  it('renders nothing until typing starts', () => {
    const { container } = render(<PasswordStrengthMeter password="" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('counts unmet rules instead of showing a meaningless score', () => {
    render(<PasswordStrengthMeter password="abc" />);

    expect(screen.getByText('2 of 5 requirements met.')).toBeInTheDocument();
    expect(screen.getByText('At least 10 characters')).toBeInTheDocument();
  });

  it('confirms when every rule passes', () => {
    render(<PasswordStrengthMeter password="corvid-harbour-42" />);

    expect(screen.getByText('Password meets the requirements.')).toBeInTheDocument();
  });

  it('exposes met state to screen readers, not only colour', () => {
    render(<PasswordStrengthMeter password="abc" />);

    const items = screen.getAllByRole('listitem').map((item) => item.textContent ?? '');

    expect(items.some((text) => text.includes('Contains a letter — met'))).toBe(true);
    expect(items.some((text) => text.includes('At least 10 characters — not met'))).toBe(true);
  });
});
