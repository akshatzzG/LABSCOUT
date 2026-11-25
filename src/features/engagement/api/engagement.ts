import { AppError, toAppError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import type {
  AdminDashboard,
  Complaint,
  ComplaintStatus,
  Json,
  LabDashboard,
  LabMemberRole,
  LaboratoryMember,
  Notification,
  PatientDashboard,
  Profile,
  Review,
} from '@/shared/types/database';

import type { ComplaintFormValues } from '../schemas';

export type StaffMember = {
  membership: LaboratoryMember;
  profile: Pick<Profile, 'id' | 'full_name' | 'email' | 'deleted_at'> | null;
};

export type LabReview = Review & { authorName: string };

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Unexpected response';
}

/** Stable, user-safe detail for validation/conflict failures raised by an RPC. */
export function engagementErrorDetail(error: unknown): string | undefined {
  const normalized = toAppError(error);
  return normalized.code === 'INVALID_INPUT' || normalized.code === 'VALIDATION_FAILED'
    ? normalized.message
    : undefined;
}

export async function fetchPatientDashboard(): Promise<PatientDashboard> {
  const { data, error } = await supabase.rpc('get_patient_dashboard');
  if (error) throw toAppError(error);
  if (!data) throw new AppError('INTERNAL', undefined, 'get_patient_dashboard returned no row');
  return data;
}

export async function fetchLabDashboard(labId: string): Promise<LabDashboard> {
  const { data, error } = await supabase.rpc('get_lab_dashboard', { p_lab: labId });
  if (error) throw toAppError(error);
  if (!data) throw new AppError('INTERNAL', undefined, 'get_lab_dashboard returned no row');
  return data;
}

export async function fetchAdminDashboard(): Promise<AdminDashboard> {
  const { data, error } = await supabase.rpc('get_admin_dashboard');
  if (error) throw toAppError(error);
  if (!data) throw new AppError('INTERNAL', undefined, 'get_admin_dashboard returned no row');
  return data;
}

export async function fetchNotifications(): Promise<Notification[]> {
  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) throw toAppError(error);
  return data ?? [];
}

/**
 * Realtime is an optimisation. RLS remains the authority: a client can only
 * receive rows for its own user_id, and a dropped channel leaves the periodic
 * query cache intact. Callers must unsubscribe on unmount.
 */
export function subscribeToNotifications(userId: string, onChange: () => void): () => void {
  const channel = supabase
    .channel(`notifications:${userId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
      onChange,
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}

export async function markAllNotificationsRead(): Promise<number> {
  const { data, error } = await supabase.rpc('mark_all_notifications_read');
  if (error) throw toAppError(error);
  return data ?? 0;
}

export async function markNotificationRead(id: string): Promise<void> {
  const { error } = await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('id', id)
    .is('read_at', null);

  if (error) throw toAppError(error);
}

export async function submitReview(
  bookingId: string,
  rating: number,
  comment: string,
): Promise<string> {
  const { data, error } = await supabase.rpc('submit_review', {
    p_booking_id: bookingId,
    p_rating: rating,
    p_comment: comment.trim() || null,
  });
  if (error) throw toAppError(error);
  if (!data) throw new AppError('INTERNAL', undefined, 'submit_review returned no id');
  return data;
}

export async function moderateReview(
  reviewId: string,
  visible: boolean,
  note: string,
): Promise<void> {
  const { error } = await supabase.rpc('moderate_review', {
    p_review_id: reviewId,
    p_visible: visible,
    p_note: note.trim() || null,
  });
  if (error) throw toAppError(error);
}

export async function fetchPublicLabReviews(
  labId: string,
): Promise<Array<{ id: string; rating: number; comment: string | null; created_at: string }>> {
  const { data, error } = await supabase.rpc('get_lab_reviews', { p_lab: labId, p_limit: 20 });
  if (error) throw toAppError(error);
  return data ?? [];
}

export async function fetchBookingReview(bookingId: string): Promise<Review | null> {
  const { data, error } = await supabase
    .from('reviews')
    .select('*')
    .eq('booking_id', bookingId)
    .maybeSingle();

  if (error) throw toAppError(error);
  return data ?? null;
}

export async function fetchLabReviews(labId: string): Promise<LabReview[]> {
  const { data, error } = await supabase
    .from('reviews')
    .select('*')
    .eq('laboratory_id', labId)
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) throw toAppError(error);

  const ids = [...new Set((data ?? []).map((row) => row.patient_id))];
  let names = new Map<string, string>();
  if (ids.length > 0) {
    const profiles = await supabase.from('profiles').select('id, full_name').in('id', ids);
    if (profiles.error) throw toAppError(profiles.error);
    names = new Map((profiles.data ?? []).map((row) => [row.id, row.full_name]));
  }

  return (data ?? []).map((review) => ({
    ...review,
    authorName: names.get(review.patient_id) ?? 'Patient',
  }));
}

export async function fetchComplaints(): Promise<Complaint[]> {
  const { data, error } = await supabase
    .from('complaints')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200);

  if (error) throw toAppError(error);
  return data ?? [];
}

export async function submitComplaint(values: ComplaintFormValues): Promise<string> {
  const { data, error } = await supabase.rpc('submit_complaint', {
    p_payload: {
      subject: values.subject,
      description: values.description,
      laboratory_id: values.laboratoryId || null,
      booking_id: values.bookingId || null,
    } satisfies Json,
  });
  if (error) throw toAppError(error);
  if (!data) throw new AppError('INTERNAL', undefined, 'submit_complaint returned no id');
  return data;
}

export async function assignComplaint(complaintId: string, assignee: string): Promise<void> {
  const { error } = await supabase.rpc('assign_complaint', {
    p_complaint_id: complaintId,
    p_assignee: assignee,
  });
  if (error) throw toAppError(error);
}

export async function setComplaintStatus(
  complaintId: string,
  status: ComplaintStatus,
  resolution: string,
): Promise<void> {
  const { error } = await supabase.rpc('set_complaint_status', {
    p_complaint_id: complaintId,
    p_resolution: resolution.trim() || null,
    p_status: status,
  });
  if (error) throw toAppError(error);
}

export async function fetchAdminUsers(): Promise<Array<{ id: string; full_name: string }>> {
  const { data, error } = await supabase.from('user_roles').select('user_id').eq('role', 'admin');

  if (error) throw toAppError(error);
  const ids = [...new Set((data ?? []).map((row) => row.user_id))];
  if (ids.length === 0) return [];

  const profiles = await supabase.from('profiles').select('id, full_name').in('id', ids);
  if (profiles.error) throw toAppError(profiles.error);

  return (profiles.data ?? []).map((row) => ({ id: row.id, full_name: row.full_name }));
}

export async function fetchStaff(labId: string): Promise<StaffMember[]> {
  const { data, error } = await supabase
    .from('laboratory_members')
    .select('*')
    .eq('laboratory_id', labId)
    .order('role', { ascending: true });

  if (error) throw toAppError(error);
  const ids = (data ?? []).map((row) => row.user_id);
  let profiles = new Map<string, Pick<Profile, 'id' | 'full_name' | 'email' | 'deleted_at'>>();
  if (ids.length > 0) {
    const result = await supabase
      .from('profiles')
      .select('id, full_name, email, deleted_at')
      .in('id', ids);
    if (result.error) throw toAppError(result.error);
    profiles = new Map((result.data ?? []).map((row) => [row.id, row] as const));
  }

  return (data ?? []).map((membership) => ({
    membership,
    profile: profiles.get(membership.user_id) ?? null,
  }));
}

export async function inviteLabMember(
  labId: string,
  email: string,
  role: Exclude<LabMemberRole, 'owner'>,
): Promise<void> {
  const { error } = await supabase.rpc('invite_lab_member', {
    p_lab: labId,
    p_email: email.trim(),
    p_role: role,
  });
  if (error) throw toAppError(error);
}

export async function setLabMemberRole(
  labId: string,
  user: string,
  role: Exclude<LabMemberRole, 'owner'>,
): Promise<void> {
  const { error } = await supabase.rpc('set_lab_member_role', {
    p_lab: labId,
    p_user: user,
    p_role: role,
  });
  if (error) throw toAppError(error);
}

export async function setLabMemberActive(
  labId: string,
  user: string,
  active: boolean,
): Promise<void> {
  const { error } = await supabase.rpc('set_lab_member_active', {
    p_lab: labId,
    p_user: user,
    p_active: active,
  });
  if (error) throw toAppError(error);
}

export type MfaEnrollment = {
  factorId: string;
  qrCodeSvg: string;
  secret: string;
  uri: string;
};

export type MfaStatus = {
  factors: Array<{ id: string; status: 'unverified' | 'verified'; factorType: string }>;
  aal: 'aal1' | 'aal2' | null;
  nextAal: 'aal1' | 'aal2' | null;
  needsChallenge: boolean;
};

export async function fetchMfaStatus(): Promise<MfaStatus> {
  const [factors, assurance] = await Promise.all([
    supabase.auth.mfa.listFactors(),
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
  ]);
  if (factors.error) throw toAppError(factors.error);
  if (assurance.error) throw toAppError(assurance.error);

  const aal = (assurance.data?.currentLevel ?? null) as 'aal1' | 'aal2' | null;
  const nextAal = (assurance.data?.nextLevel ?? null) as 'aal1' | 'aal2' | null;

  return {
    factors: (factors.data?.totp ?? []).map((factor) => ({
      id: factor.id,
      status: factor.status,
      factorType: factor.factor_type,
    })),
    aal,
    nextAal,
    needsChallenge: nextAal === 'aal2' && aal !== 'aal2',
  };
}

export async function enrollMfa(friendlyName = 'LabScout admin'): Promise<MfaEnrollment> {
  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: 'totp',
    friendlyName,
  });
  if (error) throw toAppError(error);
  if (!data) throw new AppError('INTERNAL', undefined, 'MFA enrolment returned no factor');

  return {
    factorId: data.id,
    qrCodeSvg: data.totp.qr_code,
    secret: data.totp.secret,
    uri: data.totp.uri,
  };
}

export async function verifyMfaEnrollment(factorId: string, code: string): Promise<void> {
  // Enrolment uses the same challenge/verify pair as sign-in. A failed code
  // leaves the factor unverified, so the caller can create a fresh challenge.
  const challengeId = await challengeMfa(factorId);
  await verifyMfaChallenge(factorId, challengeId, code);
  await refreshAssurance();
}

export async function challengeMfa(factorId: string): Promise<string> {
  const { data, error } = await supabase.auth.mfa.challenge({ factorId });
  if (error) throw toAppError(error);
  if (!data) throw new AppError('INTERNAL', undefined, 'MFA challenge returned no id');
  return data.id;
}

/**
 * Verification upgrades the session's AAL. Refresh explicitly so the very next
 * admin RPC carries the aal2 claim instead of racing the SDK's background
 * refresh.
 */
async function refreshAssurance(): Promise<void> {
  const { error } = await supabase.auth.refreshSession();
  if (error) throw toAppError(error);
}

export async function verifyMfaChallenge(
  factorId: string,
  challengeId: string,
  code: string,
): Promise<void> {
  const { error } = await supabase.auth.mfa.verify({ factorId, challengeId, code });
  if (error) throw toAppError(error);
  await refreshAssurance();
}

export async function unenrollMfa(factorId: string): Promise<void> {
  const { error } = await supabase.auth.mfa.unenroll({ factorId });
  if (error) throw toAppError(error);
}

export { errorMessage };
