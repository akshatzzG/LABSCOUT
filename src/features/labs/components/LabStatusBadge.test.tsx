import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { LabStatusBadge, VerificationStatusBadge } from './LabStatusBadge';

describe('LabStatusBadge', () => {
  it('uses a human label instead of the database value', () => {
    render(<LabStatusBadge status="pending_verification" />);
    expect(screen.getByText('Pending verification')).toBeInTheDocument();
  });

  it('renders every status the database can store', () => {
    const statuses = [
      'draft',
      'pending_verification',
      'verified',
      'rejected',
      'suspended',
      'archived',
    ] as const;

    for (const status of statuses) {
      const { unmount } = render(<LabStatusBadge status={status} />);
      expect(screen.getByText(new RegExp(status.split('_')[0]!, 'i'))).toBeInTheDocument();
      unmount();
    }
  });
});

describe('VerificationStatusBadge', () => {
  it('names a change request in the words the owner saw in the note', () => {
    render(<VerificationStatusBadge status="changes_requested" />);
    expect(screen.getByText('Changes requested')).toBeInTheDocument();
  });
});
