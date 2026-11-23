import { AppError, toAppError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import type {
  DiagnosticTest,
  LaboratorySearchResult,
  PublicLabTest,
  TestCategory,
  TestOffer,
  TestPackage,
  TestSummarySearchResult,
} from '@/shared/types/database';

import type { LaboratorySort, OfferSort } from '../searchParams';

export type OfferQuery = {
  query?: string;
  testId?: string;
  locality?: string;
  minPricePaise?: number | null;
  maxPricePaise?: number | null;
  homeCollection?: boolean;
  sort?: OfferSort;
  lat?: number | null;
  lng?: number | null;
  limit?: number;
  offset?: number;
};

export type LaboratoryQuery = {
  query?: string;
  locality?: string;
  homeCollection?: boolean;
  sort?: LaboratorySort;
  lat?: number | null;
  lng?: number | null;
  limit?: number;
  offset?: number;
};

export type TestDetail = {
  test: DiagnosticTest;
  categoryName: string;
};

export type PublicPackageRow = {
  package: TestPackage;
  testIds: string[];
};

function blankToNull(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export async function searchTestOffers(query: OfferQuery): Promise<TestOffer[]> {
  const { data, error } = await supabase.rpc('search_test_offers', {
    p_query: blankToNull(query.query),
    p_test: query.testId ?? null,
    p_locality: blankToNull(query.locality),
    p_min_price: query.minPricePaise ?? null,
    p_max_price: query.maxPricePaise ?? null,
    p_home_collection: query.homeCollection === true ? true : null,
    p_sort: query.sort ?? 'price_asc',
    p_lat: query.lat ?? null,
    p_lng: query.lng ?? null,
    p_limit: query.limit ?? 20,
    p_offset: query.offset ?? 0,
  });

  if (error) throw toAppError(error);
  return data ?? [];
}

export async function searchTestSummaries(
  query: string,
  options: { categoryId?: string; limit?: number; offset?: number } = {},
): Promise<TestSummarySearchResult[]> {
  const { data, error } = await supabase.rpc('search_test_summaries', {
    p_query: blankToNull(query),
    p_category: options.categoryId ?? null,
    p_limit: options.limit ?? 24,
    p_offset: options.offset ?? 0,
  });

  if (error) throw toAppError(error);
  return data ?? [];
}

export async function searchLaboratories(
  query: LaboratoryQuery,
): Promise<LaboratorySearchResult[]> {
  const { data, error } = await supabase.rpc('search_laboratories', {
    p_query: blankToNull(query.query),
    p_locality: blankToNull(query.locality),
    p_home_collection: query.homeCollection === true ? true : null,
    p_sort: query.sort ?? 'rating',
    p_lat: query.lat ?? null,
    p_lng: query.lng ?? null,
    p_limit: query.limit ?? 20,
    p_offset: query.offset ?? 0,
  });

  if (error) throw toAppError(error);
  return data ?? [];
}

export async function fetchActiveTestCategories(): Promise<TestCategory[]> {
  const { data, error } = await supabase
    .from('test_categories')
    .select('*')
    .eq('is_active', true)
    .order('sort_order')
    .order('name');

  if (error) throw toAppError(error);
  return data ?? [];
}

export async function fetchTestBySlug(slug: string): Promise<TestDetail> {
  const { data, error } = await supabase
    .from('diagnostic_tests')
    .select('*')
    .eq('slug', slug)
    .maybeSingle();

  if (error) throw toAppError(error);
  // Signed-in users may read deactivated canonical rows; the public page must
  // still treat them as absent so a deactivated test does not resurface.
  if (!data || !data.is_active) throw new AppError('NOT_FOUND');

  const { data: category, error: categoryError } = await supabase
    .from('test_categories')
    .select('name')
    .eq('id', data.category_id)
    .maybeSingle();

  if (categoryError) throw toAppError(categoryError);

  return { test: data, categoryName: category?.name ?? 'Uncategorised' };
}

export async function fetchPublicLabCatalogue(labId: string): Promise<PublicLabTest[]> {
  const { data, error } = await supabase
    .from('v_public_lab_tests')
    .select('*')
    .eq('laboratory_id', labId)
    .order('price_paise');

  if (error) throw toAppError(error);
  return data ?? [];
}

export async function fetchPublicLabPackages(labId: string): Promise<PublicPackageRow[]> {
  const packages = await supabase
    .from('test_packages')
    .select('*')
    .eq('laboratory_id', labId)
    .eq('is_active', true)
    .order('price_paise');

  if (packages.error) throw toAppError(packages.error);
  if (!packages.data || packages.data.length === 0) return [];

  const links = await supabase
    .from('package_tests')
    .select('package_id, diagnostic_test_id')
    .eq('laboratory_id', labId);

  if (links.error) throw toAppError(links.error);

  const byPackage = new Map<string, string[]>();
  for (const link of links.data ?? []) {
    const current = byPackage.get(link.package_id) ?? [];
    current.push(link.diagnostic_test_id);
    byPackage.set(link.package_id, current);
  }

  return packages.data.map((row) => ({
    package: row,
    testIds: byPackage.get(row.id) ?? [],
  }));
}
