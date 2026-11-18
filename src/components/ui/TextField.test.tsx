import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { TextField } from './TextField';

describe('TextField', () => {
  it('associates the label with the input', () => {
    render(<TextField label="Full name" />);
    expect(screen.getByLabelText('Full name')).toBeInTheDocument();
  });

  it('marks a required field', () => {
    render(<TextField label="Pincode" required />);
    expect(screen.getByLabelText(/Pincode/)).toBeRequired();
  });

  it('links the hint through aria-describedby', () => {
    render(<TextField label="Phone" hint="Used only for this booking." />);

    const input = screen.getByLabelText('Phone');
    const hint = screen.getByText('Used only for this booking.');

    expect(input).toHaveAttribute('aria-describedby', hint.id);
    expect(input).not.toHaveAttribute('aria-invalid');
  });

  it('links the error, marks the field invalid and announces it', () => {
    render(<TextField label="Pincode" error="Enter a valid 6-digit pincode." />);

    const input = screen.getByLabelText('Pincode');
    const error = screen.getByRole('alert');

    expect(error).toHaveTextContent('Enter a valid 6-digit pincode.');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAttribute('aria-describedby', error.id);
  });

  it('hides the hint while an error is present', () => {
    render(<TextField label="Pincode" hint="6 digits" error="Invalid pincode." />);

    expect(screen.queryByText('6 digits')).not.toBeInTheDocument();
  });
});
