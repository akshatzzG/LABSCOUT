import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  bulkUpsertLabTests,
  createCanonicalTest,
  createCategory,
  deleteLabTest,
  fetchCanonicalTests,
  fetchCategories,
  fetchLabOffers,
  fetchLabPackages,
  mergeDiagnosticTests,
  saveTestPackage,
  searchDiagnosticTests,
  updateCanonicalTest,
  updateCategory,
} from './api/catalog';
import type {
  CanonicalTestFormValues,
  CategoryFormValues,
  LabTestPayload,
  PackageFormValues,
} from './schemas';

export function useLabOffers(labId: string | undefined) {
  return useQuery({
    queryKey: ['lab', labId, 'offers'],
    queryFn: () => fetchLabOffers(labId!),
    enabled: Boolean(labId),
  });
}

export function useLabPackages(labId: string | undefined) {
  return useQuery({
    queryKey: ['lab', labId, 'packages'],
    queryFn: () => fetchLabPackages(labId!),
    enabled: Boolean(labId),
  });
}

export function useSearchDiagnosticTests(query: string) {
  const trimmed = query.trim();

  return useQuery({
    queryKey: ['catalog', 'search', trimmed],
    queryFn: () => searchDiagnosticTests(trimmed),
    enabled: trimmed.length >= 2,
    staleTime: 30_000,
  });
}

function useInvalidateLabCatalog(labId: string) {
  const queryClient = useQueryClient();

  return () => {
    void queryClient.invalidateQueries({ queryKey: ['lab', labId] });
    void queryClient.invalidateQueries({ queryKey: ['public'] });
  };
}

export function useBulkUpsertLabTests(labId: string) {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateLabCatalog(labId);

  return useMutation({
    mutationFn: (items: LabTestPayload[]) => bulkUpsertLabTests(labId, items),
    onSuccess: () => {
      invalidate();
      void queryClient.invalidateQueries({ queryKey: ['lab', labId, 'offers'] });
    },
  });
}

export function useDeleteLabTest(labId: string) {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateLabCatalog(labId);

  return useMutation({
    mutationFn: (offerId: string) => deleteLabTest(labId, offerId),
    onSuccess: () => {
      invalidate();
      void queryClient.invalidateQueries({ queryKey: ['lab', labId, 'offers'] });
      void queryClient.invalidateQueries({ queryKey: ['lab', labId, 'packages'] });
    },
  });
}

export function useSavePackage(labId: string) {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateLabCatalog(labId);

  return useMutation({
    mutationFn: ({ packageId, values }: { packageId: string | null; values: PackageFormValues }) =>
      saveTestPackage(labId, packageId, values),
    onSuccess: () => {
      invalidate();
      void queryClient.invalidateQueries({ queryKey: ['lab', labId, 'packages'] });
    },
  });
}

// -----------------------------------------------------------------------------
// Admin canonical catalog
// -----------------------------------------------------------------------------
function useInvalidateCatalog() {
  const queryClient = useQueryClient();

  return () => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'catalog'] });
    void queryClient.invalidateQueries({ queryKey: ['catalog'] });
    void queryClient.invalidateQueries({ queryKey: ['lab'] });
    void queryClient.invalidateQueries({ queryKey: ['public'] });
  };
}

export function useCategories() {
  return useQuery({
    queryKey: ['admin', 'catalog', 'categories'],
    queryFn: fetchCategories,
  });
}

export function useCanonicalTests() {
  return useQuery({
    queryKey: ['admin', 'catalog', 'tests'],
    queryFn: fetchCanonicalTests,
  });
}

export function useCreateCategory() {
  const invalidate = useInvalidateCatalog();

  return useMutation({
    mutationFn: (values: CategoryFormValues) => createCategory(values),
    onSuccess: invalidate,
  });
}

export function useUpdateCategory() {
  const invalidate = useInvalidateCatalog();

  return useMutation({
    mutationFn: ({ id, values }: { id: string; values: CategoryFormValues }) =>
      updateCategory(id, values),
    onSuccess: invalidate,
  });
}

export function useCreateCanonicalTest() {
  const invalidate = useInvalidateCatalog();

  return useMutation({
    mutationFn: (values: CanonicalTestFormValues) => createCanonicalTest(values),
    onSuccess: invalidate,
  });
}

export function useUpdateCanonicalTest() {
  const invalidate = useInvalidateCatalog();

  return useMutation({
    mutationFn: ({ id, values }: { id: string; values: CanonicalTestFormValues }) =>
      updateCanonicalTest(id, values),
    onSuccess: invalidate,
  });
}

export function useMergeDiagnosticTests() {
  const invalidate = useInvalidateCatalog();

  return useMutation({
    mutationFn: ({ source, target }: { source: string; target: string }) =>
      mergeDiagnosticTests(source, target),
    onSuccess: invalidate,
  });
}
