import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  createBooking,
  fetchBookingDetail,
  fetchBookingLab,
  fetchBookingSettings,
  fetchLabBookings,
  fetchMyBookings,
  transitionBooking,
} from './api/bookings';
import type { CreateBookingPayload } from './schemas';

const BOOKINGS_KEY = ['bookings'] as const;

export function useBookingLab(labId: string | undefined) {
  return useQuery({
    queryKey: ['bookings', 'lab', labId],
    queryFn: () => fetchBookingLab(labId!),
    enabled: Boolean(labId),
    staleTime: 60_000,
  });
}

export function useBookingSettings() {
  return useQuery({
    queryKey: [...BOOKINGS_KEY, 'settings'],
    queryFn: fetchBookingSettings,
    staleTime: 10 * 60_000,
  });
}

export function useMyBookings() {
  return useQuery({
    queryKey: [...BOOKINGS_KEY, 'mine'],
    queryFn: fetchMyBookings,
    staleTime: 30_000,
  });
}

export function useBookingDetail(bookingId: string | undefined) {
  return useQuery({
    queryKey: [...BOOKINGS_KEY, 'detail', bookingId],
    queryFn: () => fetchBookingDetail(bookingId!),
    enabled: Boolean(bookingId),
    staleTime: 15_000,
  });
}

export function useLabBookings(labId: string | undefined) {
  return useQuery({
    queryKey: [...BOOKINGS_KEY, 'lab', labId, 'inbox'],
    queryFn: () => fetchLabBookings(labId!),
    enabled: Boolean(labId),
    staleTime: 15_000,
  });
}

export function useCreateBooking() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateBookingPayload) => createBooking(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [...BOOKINGS_KEY, 'mine'] });
      void queryClient.invalidateQueries({ queryKey: [...BOOKINGS_KEY, 'lab'] });
    },
  });
}

export function useTransitionBooking() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      bookingId,
      next,
      reason,
    }: {
      bookingId: string;
      next: Parameters<typeof transitionBooking>[1];
      reason?: string;
    }) => transitionBooking(bookingId, next, reason),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: BOOKINGS_KEY });
    },
  });
}
