import { useInfiniteQuery, useQuery } from '@tanstack/react-query';

import {
  fetchActiveTestCategories,
  fetchPublicLabCatalogue,
  fetchPublicLabPackages,
  fetchTestBySlug,
  searchLaboratories,
  searchTestOffers,
  searchTestSummaries,
  type LaboratoryQuery,
  type OfferQuery,
} from './api/discovery';

const PAGE_SIZE = 20;

export function useTestCategories() {
  return useQuery({
    queryKey: ['discovery', 'categories'],
    queryFn: fetchActiveTestCategories,
    staleTime: 10 * 60_000,
  });
}

export function useTestSummaries(query: string, limit = 24, enabled = true) {
  return useQuery({
    queryKey: ['discovery', 'tests', query, limit],
    queryFn: () => searchTestSummaries(query, { limit }),
    enabled,
    staleTime: 60_000,
  });
}

export function useInfiniteTestSummaries(query: string, categoryId = '') {
  return useInfiniteQuery({
    queryKey: ['discovery', 'tests', 'infinite', query, categoryId],
    queryFn: ({ pageParam }) =>
      searchTestSummaries(query, {
        categoryId: categoryId || undefined,
        limit: PAGE_SIZE,
        offset: pageParam,
      }),
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) => {
      const total = lastPage[0]?.total_count ?? 0;
      const loaded = allPages.reduce((sum, page) => sum + page.length, 0);
      return loaded < total ? loaded : undefined;
    },
    staleTime: 60_000,
  });
}

export function useInfiniteTestOffers(query: OfferQuery, options: { enabled?: boolean } = {}) {
  return useInfiniteQuery({
    queryKey: ['discovery', 'offers', query],
    queryFn: ({ pageParam }) => searchTestOffers({ ...query, limit: PAGE_SIZE, offset: pageParam }),
    enabled: options.enabled ?? true,
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) => {
      const total = lastPage[0]?.total_count ?? 0;
      const loaded = allPages.reduce((sum, page) => sum + page.length, 0);
      return loaded < total ? loaded : undefined;
    },
    staleTime: 30_000,
  });
}

export function useInfiniteLaboratories(query: LaboratoryQuery) {
  return useInfiniteQuery({
    queryKey: ['discovery', 'laboratories', query],
    queryFn: ({ pageParam }) =>
      searchLaboratories({ ...query, limit: PAGE_SIZE, offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) => {
      const total = lastPage[0]?.total_count ?? 0;
      const loaded = allPages.reduce((sum, page) => sum + page.length, 0);
      return loaded < total ? loaded : undefined;
    },
    staleTime: 60_000,
  });
}

export function useLaboratorySearch(query: LaboratoryQuery) {
  return useQuery({
    queryKey: ['discovery', 'laboratories', 'search', query],
    queryFn: () => searchLaboratories(query),
    enabled: Boolean(query.query?.trim()),
    staleTime: 60_000,
  });
}

export function useTestDetail(slug: string | undefined) {
  return useQuery({
    queryKey: ['discovery', 'test', slug],
    queryFn: () => fetchTestBySlug(slug!),
    enabled: Boolean(slug),
    staleTime: 60_000,
  });
}

export function usePublicLabCatalogue(labId: string | undefined) {
  return useQuery({
    queryKey: ['discovery', 'lab', labId, 'catalogue'],
    queryFn: () => fetchPublicLabCatalogue(labId!),
    enabled: Boolean(labId),
    staleTime: 60_000,
  });
}

export function usePublicLabPackages(labId: string | undefined) {
  return useQuery({
    queryKey: ['discovery', 'lab', labId, 'packages'],
    queryFn: () => fetchPublicLabPackages(labId!),
    enabled: Boolean(labId),
    staleTime: 60_000,
  });
}
