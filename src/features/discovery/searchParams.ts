import { rupeesToPaise } from '@/lib/money';

export const OFFER_SORTS = ['price_asc', 'price_desc', 'rating', 'distance'] as const;

export type OfferSort = (typeof OFFER_SORTS)[number];

export const OFFER_SORT_LABELS: Record<OfferSort, string> = {
  price_asc: 'Price: low to high',
  price_desc: 'Price: high to low',
  rating: 'Highest rated',
  distance: 'Nearest first',
};

export const LABORATORY_SORTS = ['rating', 'distance', 'name'] as const;

export type LaboratorySort = (typeof LABORATORY_SORTS)[number];

export const LABORATORY_SORT_LABELS: Record<LaboratorySort, string> = {
  rating: 'Highest rated',
  distance: 'Nearest first',
  name: 'Name A–Z',
};

export type DiscoveryFilters = {
  q: string;
  locality: string;
  minPrice: string;
  maxPrice: string;
  homeCollection: boolean;
  sort: OfferSort;
};

export const EMPTY_FILTERS: DiscoveryFilters = {
  q: '',
  locality: '',
  minPrice: '',
  maxPrice: '',
  homeCollection: false,
  sort: 'price_asc',
};

export type TestFilters = {
  q: string;
  category: string;
};

export type LaboratoryFilters = {
  q: string;
  locality: string;
  homeCollection: boolean;
  sort: LaboratorySort;
};

export const EMPTY_LABORATORY_FILTERS: LaboratoryFilters = {
  q: '',
  locality: '',
  homeCollection: false,
  sort: 'rating',
};

function isOneOf<T extends string>(value: string | null, values: readonly T[]): value is T {
  return value !== null && (values as readonly string[]).includes(value);
}

/** Parse a shareable offer-comparison URL. Unknown sort values fall back to price ascending. */
export function parseDiscoveryFilters(params: URLSearchParams): DiscoveryFilters {
  const sort = params.get('sort');

  return {
    q: params.get('q')?.trim() ?? '',
    locality: params.get('locality')?.trim() ?? '',
    minPrice: params.get('min')?.trim() ?? '',
    maxPrice: params.get('max')?.trim() ?? '',
    homeCollection: params.get('home') === '1' || params.get('home') === 'true',
    sort: isOneOf(sort, OFFER_SORTS) ? sort : 'price_asc',
  };
}

/** Empty values are omitted so the URL stays short and shareable. */
export function toDiscoveryParams(filters: DiscoveryFilters): URLSearchParams {
  const params = new URLSearchParams();

  if (filters.q.trim()) params.set('q', filters.q.trim());
  if (filters.locality.trim()) params.set('locality', filters.locality.trim());
  if (filters.minPrice.trim()) params.set('min', filters.minPrice.trim());
  if (filters.maxPrice.trim()) params.set('max', filters.maxPrice.trim());
  if (filters.homeCollection) params.set('home', '1');
  if (filters.sort !== 'price_asc') params.set('sort', filters.sort);

  return params;
}

export function parseTestFilters(params: URLSearchParams): TestFilters {
  return {
    q: params.get('q')?.trim() ?? '',
    category: params.get('category')?.trim() ?? '',
  };
}

export function toTestParams(filters: TestFilters): URLSearchParams {
  const params = new URLSearchParams();

  if (filters.q.trim()) params.set('q', filters.q.trim());
  if (filters.category.trim()) params.set('category', filters.category.trim());

  return params;
}

export function parseLaboratoryFilters(params: URLSearchParams): LaboratoryFilters {
  const sort = params.get('sort');

  return {
    q: params.get('q')?.trim() ?? '',
    locality: params.get('locality')?.trim() ?? '',
    homeCollection: params.get('home') === '1' || params.get('home') === 'true',
    sort: isOneOf(sort, LABORATORY_SORTS) ? sort : 'rating',
  };
}

export function toLaboratoryParams(filters: LaboratoryFilters): URLSearchParams {
  const params = new URLSearchParams();

  if (filters.q.trim()) params.set('q', filters.q.trim());
  if (filters.locality.trim()) params.set('locality', filters.locality.trim());
  if (filters.homeCollection) params.set('home', '1');
  if (filters.sort !== 'rating') params.set('sort', filters.sort);

  return params;
}

/** Invalid or non-positive input is treated as "no bound" rather than an error. */
export function priceBoundaryPaise(value: string): number | null {
  const paise = rupeesToPaise(value);
  return paise !== null && paise > 0 ? paise : null;
}
