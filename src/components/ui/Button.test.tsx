import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { Button } from './Button';

describe('Button', () => {
  it('renders an accessible button', () => {
    render(<Button>Save changes</Button>);

    const button = screen.getByRole('button', { name: 'Save changes' });
    expect(button).toBeEnabled();
    expect(button).toHaveAttribute('type', 'button');
  });

  it('blocks interaction and reports busy state while loading', async () => {
    const onClick = vi.fn();
    const user = userEvent.setup();

    render(
      <Button isLoading onClick={onClick}>
        Save changes
      </Button>,
    );

    const button = screen.getByRole('button', { name: 'Save changes' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');

    await user.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('keeps the visible label while loading', () => {
    render(<Button isLoading>Save changes</Button>);
    expect(screen.getByText('Save changes')).toBeVisible();
  });

  it('forwards click events when enabled', async () => {
    const onClick = vi.fn();
    const user = userEvent.setup();

    render(<Button onClick={onClick}>Confirm</Button>);
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
