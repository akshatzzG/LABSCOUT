import { AppError, toAppError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import type {
  DiagnosticTest,
  DiagnosticTestSearchResult,
  Json,
  LaboratoryTest,
  TestCategory,
  TestPackage,
} from '@/shared/types/database';

import {
  aliasesToArray,
  rupeesToPaise,
  type CanonicalTestFormValues,
  type CategoryFormValues,
  type LabTestPayload,
  type PackageFormValues,
} from '../schemas';

export type LabOfferRow = {
  offer: LaboratoryTest;
  test: DiagnosticTest;
  categoryName: string;
};

export type LabPackageRow = {
  package: TestPackage;
  testIds: string[];
};

export type CanonicalTestRow = DiagnosticTest & {
  categoryName: string;
};

// -----------------------------------------------------------------------------
// Laboratory price book
// -----------------------------------------------------------------------------
export async function fetchLabOffers(labId: string): Promise<LabOfferRow[]> {
  const offers = await supabase
    .from('laboratory_tests')
    .select('*')
    .eq('laboratory_id', labId)
    .order('created_at');

  if (offers.error) throw toAppError(offers.error);
  if (!offers.data || offers.data.length === 0) return [];

  const testIds = [...new Set(offers.data.map((row) => row.diagnostic_test_id))];

  const tests = await supabase.from('diagnostic_tests').select('*').in('id', testIds);
  if (tests.error) throw toAppError(tests.error);

  const categoryIds = [...new Set((tests.data ?? []).map((row) => row.category_id))];

  const categories = await supabase
    .from('test_categories')
    .select('id, name')
    .in('id', categoryIds);
  if (categories.error) throw toAppError(categories.error);

  const testById = new Map((tests.data ?? []).map((row) => [row.id, row]));
  const categoryById = new Map((categories.data ?? []).map((row) => [row.id, row.name]));

  return offers.data.flatMap((offer) => {
    const test = testById.get(offer.diagnostic_test_id);
    if (!test) return [];
    return [
      {
        offer,
        test,
        categoryName: categoryById.get(test.category_id) ?? 'Uncategorised',
      },
    ];
  });
}

export async function bulkUpsertLabTests(labId: string, items: LabTestPayload[]): Promise<number> {
  const { data, error } = await supabase.rpc('bulk_upsert_lab_tests', {
    p_lab: labId,
    p_items: items as unknown as Json,
  });

  if (error) throw toAppError(error);
  return data;
}

export async function deleteLabTest(labId: string, offerId: string): Promise<void> {
  const { error } = await supabase.rpc('delete_lab_test', {
    p_lab: labId,
    p_offer: offerId,
  });

  if (error) throw toAppError(error);
}

export async function searchDiagnosticTests(query: string): Promise<DiagnosticTestSearchResult[]> {
  const { data, error } = await supabase.rpc('search_diagnostic_tests', {
    p_query: query,
    p_limit: 20,
  });

  if (error) throw toAppError(error);
  return data ?? [];
}

// -----------------------------------------------------------------------------
// Packages
// -----------------------------------------------------------------------------
export async function fetchLabPackages(labId: string): Promise<LabPackageRow[]> {
  const packages = await supabase
    .from('test_packages')
    .select('*')
    .eq('laboratory_id', labId)
    .order('name');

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

export async function saveTestPackage(
  labId: string,
  packageId: string | null,
  values: PackageFormValues,
): Promise<string> {
  const pricePaise = rupeesToPaise(values.price);
  if (pricePaise === null) throw new AppError('VALIDATION_FAILED', 'Enter a valid package price.');

  const { data, error } = await supabase.rpc('save_test_package', {
    p_lab: labId,
    p_package: packageId,
    p_payload: {
      name: values.name,
      description: values.description === '' ? null : values.description,
      price_paise: pricePaise,
      list_price_paise: values.mrp === '' ? null : rupeesToPaise(values.mrp),
      is_active: values.isActive,
      home_collection_available: values.homeCollectionAvailable,
      test_ids: values.testIds,
    } as unknown as Json,
  });

  if (error) throw toAppError(error);
  return data;
}

// -----------------------------------------------------------------------------
// Admin canonical catalog
// -----------------------------------------------------------------------------
export async function fetchCategories(): Promise<TestCategory[]> {
  const { data, error } = await supabase
    .from('test_categories')
    .select('*')
    .order('sort_order')
    .order('name');

  if (error) throw toAppError(error);
  return data ?? [];
}

export async function fetchCanonicalTests(): Promise<CanonicalTestRow[]> {
  const tests = await supabase.from('diagnostic_tests').select('*').order('name');
  if (tests.error) throw toAppError(tests.error);

  const categories = await supabase.from('test_categories').select('id, name');
  if (categories.error) throw toAppError(categories.error);

  const categoryById = new Map((categories.data ?? []).map((row) => [row.id, row.name]));

  return (tests.data ?? []).map((test) => ({
    ...test,
    categoryName: categoryById.get(test.category_id) ?? 'Uncategorised',
  }));
}

function categoryPayload(values: CategoryFormValues) {
  return {
    name: values.name,
    description: values.description === '' ? null : values.description,
    sort_order: Number(values.sortOrder),
    is_active: values.isActive,
  };
}

function canonicalTestPayload(values: CanonicalTestFormValues) {
  return {
    category_id: values.categoryId,
    name: values.name,
    short_name: values.shortName === '' ? null : values.shortName,
    aliases: aliasesToArray(values.aliases),
    description: values.description === '' ? null : values.description,
    sample_type: values.sampleType === '' ? null : values.sampleType,
    container: values.container === '' ? null : values.container,
    fasting_required: values.fastingRequired,
    fasting_hours: values.fastingRequired ? Number(values.fastingHours) : null,
    report_tat_hours: values.reportTatHours === '' ? null : Number(values.reportTatHours),
    is_active: values.isActive,
  };
}

export async function createCategory(values: CategoryFormValues): Promise<void> {
  const { error } = await supabase.from('test_categories').insert(categoryPayload(values));
  if (error) throw toAppError(error);
}

export async function updateCategory(id: string, values: CategoryFormValues): Promise<void> {
  const { error } = await supabase
    .from('test_categories')
    .update(categoryPayload(values))
    .eq('id', id);
  if (error) throw toAppError(error);
}

export async function createCanonicalTest(values: CanonicalTestFormValues): Promise<void> {
  const { error } = await supabase.from('diagnostic_tests').insert(canonicalTestPayload(values));
  if (error) throw toAppError(error);
}

export async function updateCanonicalTest(
  id: string,
  values: CanonicalTestFormValues,
): Promise<void> {
  const { error } = await supabase
    .from('diagnostic_tests')
    .update(canonicalTestPayload(values))
    .eq('id', id);
  if (error) throw toAppError(error);
}

export async function mergeDiagnosticTests(source: string, target: string): Promise<void> {
  const { error } = await supabase.rpc('merge_diagnostic_tests', {
    p_source: source,
    p_target: target,
  });

  if (error) throw toAppError(error);
}
