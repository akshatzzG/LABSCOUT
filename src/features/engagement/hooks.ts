import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { useAuth } from '@/features/auth/useAuth';

import {
  assignComplaint,
  challengeMfa,
  enrollMfa,
  fetchAdminDashboard,
  fetchAdminUsers,
  fetchBookingReview,
  fetchComplaints,
  fetchLabDashboard,
  fetchLabReviews,
  fetchMfaStatus,
  fetchNotifications,
  fetchPatientDashboard,
  fetchPublicLabReviews,
  fetchStaff,
  inviteLabMember,
  markAllNotificationsRead,
  markNotificationRead,
  moderateReview,
  setComplaintStatus,
  setLabMemberActive,
  setLabMemberRole,
  submitComplaint,
  submitReview,
  subscribeToNotifications,
  unenrollMfa,
  verifyMfaChallenge,
  verifyMfaEnrollment,
} from './api/engagement';
import type { ComplaintFormValues, ComplaintResolutionValues } from './schemas';

const DASHBOARD_KEY = ['dashboard'] as const;
const NOTIFICATIONS_KEY = ['notifications'] as const;
const COMPLAINTS_KEY = ['complaints'] as const;
const REVIEWS_KEY = ['reviews'] as const;
const STAFF_KEY = ['staff'] as const;
const MFA_KEY = ['mfa'] as const;

function useInvalidateEngagement() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: DASHBOARD_KEY });
    void queryClient.invalidateQueries({ queryKey: COMPLAINTS_KEY });
    void queryClient.invalidateQueries({ queryKey: REVIEWS_KEY });
    void queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_KEY });
  };
}

/**
 * Reviews write through to the laboratory's denormalised rating. Refresh the
 * public and console lab rows too, or a stale rating can outlive moderation.
 */
function useInvalidateLabRatings() {
  const queryClient = useQueryClient();
  const invalidateEngagement = useInvalidateEngagement();
  return () => {
    invalidateEngagement();
    void queryClient.invalidateQueries({ queryKey: ['public', 'labs'] });
    void queryClient.invalidateQueries({ queryKey: ['lab'] });
    void queryClient.invalidateQueries({ queryKey: ['admin'] });
  };
}

export function usePatientDashboard() {
  const { status } = useAuth();
  return useQuery({
    queryKey: [...DASHBOARD_KEY, 'patient'],
    queryFn: fetchPatientDashboard,
    enabled: status === 'authenticated',
    staleTime: 30_000,
  });
}

export function useLabDashboard(labId: string | undefined) {
  return useQuery({
    queryKey: [...DASHBOARD_KEY, 'lab', labId],
    queryFn: () => fetchLabDashboard(labId!),
    enabled: Boolean(labId),
    staleTime: 30_000,
  });
}

export function useAdminDashboard() {
  return useQuery({
    queryKey: [...DASHBOARD_KEY, 'admin'],
    queryFn: fetchAdminDashboard,
    staleTime: 30_000,
  });
}

export function useNotifications() {
  const { session, status } = useAuth();
  const queryClient = useQueryClient();
  const userId = session?.user.id;

  const query = useQuery({
    queryKey: [...NOTIFICATIONS_KEY, userId],
    queryFn: fetchNotifications,
    enabled: status === 'authenticated' && Boolean(userId),
    staleTime: 15_000,
  });

  useEffect(() => {
    if (!userId || status !== 'authenticated') return;

    return subscribeToNotifications(userId, () => {
      void queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_KEY });
      void queryClient.invalidateQueries({ queryKey: DASHBOARD_KEY });
    });
  }, [queryClient, status, userId]);

  return query;
}

export function useMarkAllNotificationsRead() {
  const invalidate = useInvalidateEngagement();
  return useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: invalidate,
  });
}

export function useMarkNotificationRead() {
  const invalidate = useInvalidateEngagement();
  return useMutation({
    mutationFn: (id: string) => markNotificationRead(id),
    onSuccess: invalidate,
  });
}

export function usePublicLabReviews(labId: string | undefined) {
  return useQuery({
    queryKey: [...REVIEWS_KEY, 'public', labId],
    queryFn: () => fetchPublicLabReviews(labId!),
    enabled: Boolean(labId),
    staleTime: 60_000,
  });
}

export function useBookingReview(bookingId: string | undefined) {
  return useQuery({
    queryKey: [...REVIEWS_KEY, 'booking', bookingId],
    queryFn: () => fetchBookingReview(bookingId!),
    enabled: Boolean(bookingId),
    staleTime: 60_000,
  });
}

export function useLabReviews(labId: string | undefined) {
  return useQuery({
    queryKey: [...REVIEWS_KEY, 'lab', labId],
    queryFn: () => fetchLabReviews(labId!),
    enabled: Boolean(labId),
    staleTime: 30_000,
  });
}

export function useSubmitReview() {
  const invalidateRatings = useInvalidateLabRatings();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      bookingId,
      rating,
      comment,
    }: {
      bookingId: string;
      rating: number;
      comment: string;
    }) => submitReview(bookingId, rating, comment),
    onSuccess: () => {
      invalidateRatings();
      void queryClient.invalidateQueries({ queryKey: ['bookings'] });
    },
  });
}

export function useModerateReview() {
  const invalidateRatings = useInvalidateLabRatings();
  return useMutation({
    mutationFn: ({
      reviewId,
      visible,
      note,
    }: {
      reviewId: string;
      visible: boolean;
      note: string;
    }) => moderateReview(reviewId, visible, note),
    onSuccess: invalidateRatings,
  });
}

export function useComplaints() {
  return useQuery({
    queryKey: COMPLAINTS_KEY,
    queryFn: fetchComplaints,
    staleTime: 15_000,
  });
}

export function useSubmitComplaint() {
  const invalidate = useInvalidateEngagement();
  return useMutation({
    mutationFn: (values: ComplaintFormValues) => submitComplaint(values),
    onSuccess: invalidate,
  });
}

export function useAdminUsers() {
  return useQuery({
    queryKey: ['admin', 'users'],
    queryFn: fetchAdminUsers,
    staleTime: 5 * 60_000,
  });
}

export function useAssignComplaint() {
  const invalidate = useInvalidateEngagement();
  return useMutation({
    mutationFn: ({ complaintId, assignee }: { complaintId: string; assignee: string }) =>
      assignComplaint(complaintId, assignee),
    onSuccess: invalidate,
  });
}

export function useSetComplaintStatus() {
  const invalidate = useInvalidateEngagement();
  return useMutation({
    mutationFn: (values: ComplaintResolutionValues & { complaintId: string }) =>
      setComplaintStatus(values.complaintId, values.status, values.resolution),
    onSuccess: invalidate,
  });
}

export function useStaff(labId: string | undefined) {
  return useQuery({
    queryKey: [...STAFF_KEY, labId],
    queryFn: () => fetchStaff(labId!),
    enabled: Boolean(labId),
    staleTime: 30_000,
  });
}

function useInvalidateStaff() {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateEngagement();
  return (labId: string) => {
    void queryClient.invalidateQueries({ queryKey: [...STAFF_KEY, labId] });
    void queryClient.invalidateQueries({ queryKey: ['labs', 'mine'] });
    invalidate();
  };
}

export function useInviteLabMember(labId: string) {
  const invalidate = useInvalidateStaff();
  return useMutation({
    mutationFn: ({ email, role }: { email: string; role: 'manager' | 'staff' }) =>
      inviteLabMember(labId, email, role),
    onSuccess: () => invalidate(labId),
  });
}

export function useSetLabMemberRole(labId: string) {
  const invalidate = useInvalidateStaff();
  return useMutation({
    mutationFn: ({ user, role }: { user: string; role: 'manager' | 'staff' }) =>
      setLabMemberRole(labId, user, role),
    onSuccess: () => invalidate(labId),
  });
}

export function useSetLabMemberActive(labId: string) {
  const invalidate = useInvalidateStaff();
  return useMutation({
    mutationFn: ({ user, active }: { user: string; active: boolean }) =>
      setLabMemberActive(labId, user, active),
    onSuccess: () => invalidate(labId),
  });
}

export function useMfaStatus() {
  const { status } = useAuth();
  return useQuery({
    queryKey: MFA_KEY,
    queryFn: fetchMfaStatus,
    enabled: status === 'authenticated',
    staleTime: 30_000,
  });
}

export function useEnrollMfa() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => enrollMfa(),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: MFA_KEY }),
  });
}

export function useVerifyMfaEnrollment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ factorId, code }: { factorId: string; code: string }) =>
      verifyMfaEnrollment(factorId, code),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: MFA_KEY }),
  });
}

export function useChallengeMfa() {
  return useMutation({
    mutationFn: (factorId: string) => challengeMfa(factorId),
  });
}

export function useVerifyMfaChallenge() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      factorId,
      challengeId,
      code,
    }: {
      factorId: string;
      challengeId: string;
      code: string;
    }) => verifyMfaChallenge(factorId, challengeId, code),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: MFA_KEY }),
  });
}

export function useUnenrollMfa() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (factorId: string) => unenrollMfa(factorId),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: MFA_KEY }),
  });
}
