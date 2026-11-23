import { describe, expect, it } from 'vitest';

import {
  EMPTY_LABORATORY_FILTERS,
  LABORATORY_SORTS,
  parseDiscoveryFilters,
  parseLaboratoryFilters,
  parseTestFilters,
  priceBoundaryPaise,
  toDiscoveryParams,
  toLaboratoryParams,
  toTestParams,
} from './searchParams';

describe('parseDiscoveryFilters', () => {
  it('reads shareable URL values', () => {
    const params = new URLSearchParams(
      'q=cbc&locality=Vijay+Nagar&min=300&max=800&home=1&sort=rating',
    );

    expect(parseDiscoveryFilters(params)).toEqual({
      q: 'cbc',
      locality: 'Vijay Nagar',
      minPrice: '300',
      maxPrice: '800',
      homeCollection: true,
      sort: 'rating',
    });
  });

  it('falls back to price ascending for an unknown sort', () => {
    expect(parseDiscoveryFilters(new URLSearchParams('sort=cheapest')).sort).toBe('price_asc');
  });

  it('treats home=true as the same filter as home=1', () => {
    expect(parseDiscoveryFilters(new URLSearchParams('home=true')).homeCollection).toBe(true);
  });
});

describe('toDiscoveryParams', () => {
  it('omits defaults so the URL stays short', () => {
    const params = toDiscoveryParams({
      q: '',
      locality: '',
      minPrice: '',
      maxPrice: '',
      homeCollection: false,
      sort: 'price_asc',
    });

    expect(params.toString()).toBe('');
  });

  it('round-trips every non-default filter', () => {
    const original = {
      q: 'thyroid',
      locality: 'Palasia',
      minPrice: '400',
      maxPrice: '900',
      homeCollection: true,
      sort: 'distance' as const,
    };

    expect(parseDiscoveryFilters(toDiscoveryParams(original))).toEqual(original);
  });
});

describe('test filters', () => {
  it('round-trips a category and query', () => {
    const params = toTestParams({ q: 'cbc', category: 'abc' });
    expect(parseTestFilters(params)).toEqual({ q: 'cbc', category: 'abc' });
  });

  it('ignores empty values', () => {
    expect(parseTestFilters(new URLSearchParams())).toEqual({ q: '', category: '' });
  });
});

describe('laboratory filters', () => {
  it('uses rating as the default sort', () => {
    expect(parseLaboratoryFilters(new URLSearchParams()).sort).toBe('rating');
  });

  it('accepts every declared sort and rejects the rest', () => {
    for (const sort of LABORATORY_SORTS) {
      expect(parseLaboratoryFilters(new URLSearchParams({ sort })).sort).toBe(sort);
    }

    expect(parseLaboratoryFilters(new URLSearchParams({ sort: 'price' })).sort).toBe('rating');
  });

  it('omits defaults when serialising', () => {
    expect(toLaboratoryParams(EMPTY_LABORATORY_FILTERS).toString()).toBe('');
  });
});

describe('priceBoundaryPaise', () => {
  it('converts rupees and paise exactly', () => {
    expect(priceBoundaryPaise('450.50')).toBe(45050);
    expect(priceBoundaryPaise('450.5')).toBe(45050);
  });

  it('treats invalid, zero and negative input as no bound', () => {
    expect(priceBoundaryPaise('')).toBeNull();
    expect(priceBoundaryPaise('0')).toBeNull();
    expect(priceBoundaryPaise('-10')).toBeNull();
    expect(priceBoundaryPaise('10.005')).toBeNull();
    expect(priceBoundaryPaise('abc')).toBeNull();
  });
});
