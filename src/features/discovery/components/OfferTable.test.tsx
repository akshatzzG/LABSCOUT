import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';

import type { TestOffer } from '@/shared/types/database';

import { OfferTable } from './OfferTable';

function offer(overrides: Partial<TestOffer>): TestOffer {
  return {
    offer_id: 'offer-1',
    laboratory_id: 'lab-1',
    laboratory_slug: 'demo-diagnostics',
    laboratory_name: 'Demo Diagnostics',
    rating_avg: 4.6,
    rating_count: 18,
    locality: 'Vijay Nagar',
    pincode: '452010',
    latitude: 22.7533,
    longitude: 75.8937,
    diagnostic_test_id: 'test-1',
    test_slug: 'complete-blood-count-cbc',
    test_name: 'Complete Blood Count (CBC)',
    short_name: 'CBC',
    category_name: 'Hematology',
    price_paise: 45050,
    list_price_paise: 60000,
    home_collection_available: true,
    report_tat_hours: 24,
    price_updated_at: '2026-11-20T10:00:00.000Z',
    distance_km: null,
    total_count: 2,
    ...overrides,
  };
}

function renderTable(offers: TestOffer[], showDistance = false) {
  return render(
    <MemoryRouter>
      <OfferTable
        testName="Complete Blood Count (CBC)"
        offers={offers}
        showDistance={showDistance}
      />
    </MemoryRouter>,
  );
}

describe('OfferTable', () => {
  it('renders the server-provided order and formats paise exactly', () => {
    renderTable([
      offer({}),
      offer({
        offer_id: 'offer-2',
        laboratory_id: 'lab-2',
        laboratory_slug: 'city-care-pathology',
        laboratory_name: 'City Care Pathology',
        locality: 'Palasia',
        price_paise: 52000,
        list_price_paise: 65000,
        rating_avg: 4.8,
        rating_count: 9,
        home_collection_available: false,
      }),
    ]);

    const table = screen.getByRole('table', {
      name: 'Laboratory price comparison for Complete Blood Count (CBC)',
    });
    const rows = within(table).getAllByRole('row');

    expect(rows).toHaveLength(3);
    expect(within(rows[1]!).getByRole('link', { name: 'Demo Diagnostics' })).toBeInTheDocument();
    expect(within(rows[1]!).getByText('₹450.50')).toBeInTheDocument();
    expect(within(rows[1]!).getByText('₹600')).toBeInTheDocument();
    expect(within(rows[1]!).getByText('Lowest')).toBeInTheDocument();
    expect(within(rows[2]!).getByRole('link', { name: 'City Care Pathology' })).toBeInTheDocument();
    expect(within(rows[2]!).getByText('₹520')).toBeInTheDocument();
    expect(within(rows[2]!).getByText('Walk-in only')).toBeInTheDocument();
  });

  it('shows distance only when the visitor supplied coordinates', () => {
    const { unmount } = renderTable([offer({ distance_km: 1.24 })], true);
    expect(screen.getAllByText(/1\.2 km away/).length).toBeGreaterThan(0);
    unmount();

    renderTable([offer({ distance_km: 1.24 })], false);
    expect(screen.queryByText(/1\.2 km away/)).not.toBeInTheDocument();
  });

  it('marks a laboratory with no ratings honestly', () => {
    renderTable([offer({ rating_count: 0, rating_avg: 0 })]);
    expect(screen.getAllByText('No ratings yet').length).toBeGreaterThan(0);
  });
});
