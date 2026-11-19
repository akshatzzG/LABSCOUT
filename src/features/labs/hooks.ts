import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { AppError } from '@/lib/errors';

import {
  createLaboratory,
  fetchAllLaboratories,
  fetchLabAddress,
  fetchLabHours,
  fetchLaboratory,
  fetchLatestVerification,
  fetchMyLaboratories,
  fetchPublicLaboratories,
  fetchPublicLaboratoryBySlug,
  fetchVerification,
  fetchVerificationDocuments,
  fetchVerificationGaps,
  fetchVerificationHistory,
  fetchVerificationQueue,
  reviewLaboratoryVerification,
  saveLabOperatingHours,
  saveLaboratoryAddress,
  setLaboratoryStatus,
  submitLaboratoryForVerification,
  updateLaboratory,
  type DocumentInput,
} from './api/labs';
import type { LabAddressValues, LabProfileValues, OperatingDay } from './schemas';
import { useAuth } from '@/features/auth/useAuth';

function useUserId(): string | null {
  const { session } = useAuth();
  return session?.user.id ?? null;
}

export function useMyLaboratories() {
  const userId = useUserId();

  return useQuery({
    queryKey: ['labs', 'mine', userId],
    queryFn: () => fetchMyLaboratories(userId!),
    enabled: userId !== null,
  });
}

export function useLaboratory(labId: string | undefined) {
  return useQuery({
    queryKey: ['lab', labId],
    queryFn: () => fetchLaboratory(labId!),
    enabled: Boolean(labId),
  });
}

export function useLabAddress(labId: string | undefined) {
  return useQuery({
    queryKey: ['lab', labId, 'address'],
    queryFn: () => fetchLabAddress(labId!),
    enabled: Boolean(labId),
  });
}

export function useLabHours(labId: string | undefined) {
  return useQuery({
    queryKey: ['lab', labId, 'hours'],
    queryFn: () => fetchLabHours(labId!),
    enabled: Boolean(labId),
  });
}

export function useLatestVerification(labId: string | undefined) {
  return useQuery({
    queryKey: ['lab', labId, 'latest-verification'],
    queryFn: () => fetchLatestVerification(labId!),
    enabled: Boolean(labId),
  });
}

export function useVerificationHistory(labId: string | undefined) {
  return useQuery({
    queryKey: ['lab', labId, 'verifications'],
    queryFn: () => fetchVerificationHistory(labId!),
    enabled: Boolean(labId),
  });
}

export function useVerificationDocuments(verificationId: string | undefined) {
  return useQuery({
    queryKey: ['verification', verificationId, 'documents'],
    queryFn: () => fetchVerificationDocuments(verificationId!),
    enabled: Boolean(verificationId),
  });
}

export function useVerification(verificationId: string | undefined) {
  return useQuery({
    queryKey: ['verification', verificationId],
    queryFn: () => fetchVerification(verificationId!),
    enabled: Boolean(verificationId),
  });
}

export function useVerificationGaps(labId: string | undefined) {
  return useQuery({
    queryKey: ['lab', labId, 'gaps'],
    queryFn: () => fetchVerificationGaps(labId!),
    enabled: Boolean(labId),
  });
}

function useInvalidateLab() {
  const queryClient = useQueryClient();

  return (labId: string) => {
    void queryClient.invalidateQueries({ queryKey: ['lab', labId] });
    void queryClient.invalidateQueries({ queryKey: ['labs', 'mine'] });
    void queryClient.invalidateQueries({ queryKey: ['admin'] });
  };
}

export function useCreateLaboratory() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (values: LabProfileValues) => createLaboratory(values),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['labs', 'mine'] }),
  });
}

export function useUpdateLaboratory(labId: string) {
  const invalidate = useInvalidateLab();

  return useMutation({
    mutationFn: (values: LabProfileValues) => updateLaboratory(labId, values),
    onSuccess: () => invalidate(labId),
  });
}

export function useSaveAddress(labId: string) {
  const invalidate = useInvalidateLab();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (values: LabAddressValues) => saveLaboratoryAddress(labId, values),
    onSuccess: () => {
      invalidate(labId);
      void queryClient.invalidateQueries({ queryKey: ['lab', labId, 'gaps'] });
    },
  });
}

export function useSaveHours(labId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (days: OperatingDay[]) => saveLabOperatingHours(labId, days),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['lab', labId] });
    },
  });
}

export function useSubmitVerification(labId: string) {
  const invalidate = useInvalidateLab();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (documents: DocumentInput[]) => submitLaboratoryForVerification(labId, documents),
    onSuccess: () => {
      invalidate(labId);
      void queryClient.invalidateQueries({ queryKey: ['lab', labId, 'gaps'] });
    },
  });
}

export function useVerificationQueue() {
  return useQuery({
    queryKey: ['admin', 'verifications'],
    queryFn: fetchVerificationQueue,
  });
}

export function useAllLaboratories() {
  return useQuery({
    queryKey: ['admin', 'labs'],
    queryFn: fetchAllLaboratories,
  });
}

export function usePublicLaboratories() {
  return useQuery({
    queryKey: ['public', 'labs'],
    queryFn: fetchPublicLaboratories,
    staleTime: 60_000,
  });
}

export function usePublicLaboratory(slug: string | undefined) {
  return useQuery({
    queryKey: ['public', 'labs', slug],
    queryFn: () => fetchPublicLaboratoryBySlug(slug!),
    enabled: Boolean(slug),
    staleTime: 60_000,
  });
}

export function useReviewVerification() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      verificationId,
      decision,
      note,
    }: {
      verificationId: string;
      decision: 'approved' | 'rejected' | 'changes_requested';
      note: string;
    }) => reviewLaboratoryVerification(verificationId, decision, note),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin'] });
      void queryClient.invalidateQueries({ queryKey: ['lab'] });
    },
  });
}

export function useSetLaboratoryStatus(labId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      status,
      note,
    }: {
      status: 'verified' | 'suspended' | 'archived';
      note?: string;
    }) => {
      if (!note && status !== 'verified') {
        throw new AppError('VALIDATION_FAILED', 'Give a reason for this action.');
      }
      return setLaboratoryStatus(labId, status, note);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin'] });
      void queryClient.invalidateQueries({ queryKey: ['lab', labId] });
    },
  });
}
