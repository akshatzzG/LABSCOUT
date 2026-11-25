import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { StarRating } from './StarRating';

describe('StarRating', () => {
  it('renders the input as one labelled radio group with a single tab stop', () => {
    render(
      <>
        <p id="rating-label">How was your visit?</p>
        <StarRating value={0} onChange={vi.fn()} labelledBy="rating-label" />
      </>,
    );

    const group = screen.getByRole('radiogroup', { name: 'How was your visit?' });
    const stars = screen.getAllByRole('radio');

    expect(stars).toHaveLength(5);
    expect(group).toContainElement(stars[0]!);
    expect(stars.map((star) => star.getAttribute('tabindex'))).toEqual([
      '0',
      '-1',
      '-1',
      '-1',
      '-1',
    ]);
  });

  it('moves selection and focus with arrow, Home and End keys', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<StarRating value={0} onChange={onChange} />);

    const stars = screen.getAllByRole('radio');
    stars[0]!.focus();
    await user.keyboard('{ArrowRight}');

    expect(onChange).toHaveBeenCalledWith(2);
    expect(stars[1]!).toHaveFocus();

    await user.keyboard('{End}');
    expect(onChange).toHaveBeenCalledWith(5);
    expect(stars[4]!).toHaveFocus();

    await user.keyboard('{Home}');
    expect(onChange).toHaveBeenCalledWith(1);
    expect(stars[0]!).toHaveFocus();

    await user.keyboard('[Space]');
    expect(onChange).toHaveBeenCalledWith(1);
  });
});
