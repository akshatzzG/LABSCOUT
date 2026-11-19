import { AppError, toAppError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import type {
  Json,
  LabMemberRole,
  LabOperatingHours,
  Laboratory,
  LaboratoryAddress,
  LaboratoryDocument,
  LaboratoryVerification,
  LaboratoryStatus,
  VerificationStatus,
} from '@/shared/types/database';

import type { LabAddressValues, LabProfileValues, OperatingDay } from '../schemas';

export type MembershipWithLaboratory = {
  role: LabMemberRole;
  laboratory: Laboratory;
};

export type PublicLaboratory = {
  laboratory: Laboratory;
  address: LaboratoryAddress | null;
  hours: LabOperatingHours[];
};

/**
 * Memberships and laboratories are fetched separately rather than through a
 * PostgREST embed: the embedded shape is not in the hand-written types yet, and
 * two indexed queries are cheap at this size.
 */
export async function fetchMyLaboratories(userId: string): Promise<MembershipWithLaboratory[]> {
  const memberships = await supabase
    .from('laboratory_members')
    .select('laboratory_id, role')
    .eq('user_id', userId)
    .eq('is_active', true);

  if (memberships.error) throw toAppError(memberships.error);
  if (!memberships.data || memberships.data.length === 0) return [];

  const ids = memberships.data.map((row) => row.laboratory_id);

  const labs = await supabase.from('laboratories').select('*').in('id', ids);

  if (labs.error) throw toAppError(labs.error);

  const byId = new Map((labs.data ?? []).map((lab) => [lab.id, lab]));

  return memberships.data.flatMap((membership) => {
    const laboratory = byId.get(membership.laboratory_id);
    return laboratory ? [{ role: membership.role, laboratory }] : [];
  });
}

export async function fetchLaboratory(id: string): Promise<Laboratory> {
  const { data, error } = await supabase
    .from('laboratories')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (error) throw toAppError(error);
  if (!data) throw new AppError('NOT_FOUND');
  return data;
}

export async function fetchPublicLaboratoryBySlug(slug: string): Promise<PublicLaboratory> {
  const { data, error } = await supabase
    .from('laboratories')
    .select('*')
    .eq('slug', slug)
    .eq('status', 'verified')
    .is('archived_at', null)
    .maybeSingle();

  if (error) throw toAppError(error);
  if (!data) throw new AppError('NOT_FOUND');

  const [address, hours] = await Promise.all([
    supabase
      .from('laboratory_addresses')
      .select('*')
      .eq('laboratory_id', data.id)
      .eq('is_primary', true)
      .maybeSingle(),
    supabase
      .from('lab_operating_hours')
      .select('*')
      .eq('laboratory_id', data.id)
      .order('day_of_week'),
  ]);

  if (address.error) throw toAppError(address.error);
  if (hours.error) throw toAppError(hours.error);

  return { laboratory: data, address: address.data ?? null, hours: hours.data ?? [] };
}

export async function fetchPublicLaboratories(): Promise<
  Array<{ laboratory: Laboratory; locality: string | null }>
> {
  const labs = await supabase
    .from('laboratories')
    .select('*')
    .eq('status', 'verified')
    .is('archived_at', null)
    .order('name');

  if (labs.error) throw toAppError(labs.error);
  if (!labs.data || labs.data.length === 0) return [];

  const addresses = await supabase
    .from('laboratory_addresses')
    .select('laboratory_id, locality')
    .in(
      'laboratory_id',
      labs.data.map((lab) => lab.id),
    )
    .eq('is_primary', true);

  if (addresses.error) throw toAppError(addresses.error);

  const localityById = new Map(
    (addresses.data ?? []).map((row) => [row.laboratory_id, row.locality]),
  );

  return labs.data.map((laboratory) => ({
    laboratory,
    locality: localityById.get(laboratory.id) ?? null,
  }));
}

export async function fetchLabAddress(labId: string): Promise<LaboratoryAddress | null> {
  const { data, error } = await supabase
    .from('laboratory_addresses')
    .select('*')
    .eq('laboratory_id', labId)
    .eq('is_primary', true)
    .maybeSingle();

  if (error) throw toAppError(error);
  return data ?? null;
}

export async function fetchLabHours(labId: string): Promise<LabOperatingHours[]> {
  const { data, error } = await supabase
    .from('lab_operating_hours')
    .select('*')
    .eq('laboratory_id', labId)
    .order('day_of_week');

  if (error) throw toAppError(error);
  return data ?? [];
}

export async function fetchLatestVerification(
  labId: string,
): Promise<LaboratoryVerification | null> {
  const { data, error } = await supabase
    .from('laboratory_verifications')
    .select('*')
    .eq('laboratory_id', labId)
    .order('version', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw toAppError(error);
  return data ?? null;
}

export async function fetchVerificationHistory(labId: string): Promise<LaboratoryVerification[]> {
  const { data, error } = await supabase
    .from('laboratory_verifications')
    .select('*')
    .eq('laboratory_id', labId)
    .order('version', { ascending: false });

  if (error) throw toAppError(error);
  return data ?? [];
}

export async function fetchVerification(verificationId: string): Promise<LaboratoryVerification> {
  const { data, error } = await supabase
    .from('laboratory_verifications')
    .select('*')
    .eq('id', verificationId)
    .maybeSingle();

  if (error) throw toAppError(error);
  if (!data) throw new AppError('NOT_FOUND');
  return data;
}

export async function fetchVerificationDocuments(
  verificationId: string,
): Promise<LaboratoryDocument[]> {
  const { data, error } = await supabase
    .from('laboratory_documents')
    .select('*')
    .eq('verification_id', verificationId)
    .order('created_at');

  if (error) throw toAppError(error);
  return data ?? [];
}

export async function fetchVerificationGaps(labId: string): Promise<string[]> {
  const { data, error } = await supabase.rpc('laboratory_verification_gaps', { p_lab: labId });
  if (error) throw toAppError(error);
  return data ?? [];
}

function profilePayload(values: LabProfileValues): Record<string, Json> {
  return {
    name: values.name,
    legal_name: values.legalName ?? null,
    description: values.description ?? null,
    phone: values.phone,
    email: values.email,
    website: values.website ?? null,
    registration_number: values.registrationNumber ?? null,
    gstin: values.gstin ?? null,
    established_year: values.establishedYear ?? null,
    nabl_accredited: values.nablAccredited,
    home_collection_available: values.homeCollectionAvailable,
    home_collection_fee_paise: values.homeCollectionFeeRupees,
    home_collection_radius_km: values.homeCollectionRadiusKm ?? null,
    daily_home_collection_capacity: values.dailyHomeCollectionCapacity ?? null,
  };
}

export async function createLaboratory(values: LabProfileValues): Promise<string> {
  const { data, error } = await supabase.rpc('create_laboratory', {
    p_payload: profilePayload(values),
  });

  if (error) throw toAppError(error);
  return data;
}

export async function updateLaboratory(labId: string, values: LabProfileValues): Promise<void> {
  const { error } = await supabase
    .from('laboratories')
    .update({
      name: values.name,
      legal_name: values.legalName ?? null,
      description: values.description ?? null,
      phone: values.phone,
      email: values.email,
      website: values.website ?? null,
      registration_number: values.registrationNumber ?? null,
      gstin: values.gstin ?? null,
      established_year: values.establishedYear ?? null,
      nabl_accredited: values.nablAccredited,
      home_collection_available: values.homeCollectionAvailable,
      home_collection_fee_paise: values.homeCollectionFeeRupees,
      home_collection_radius_km: values.homeCollectionRadiusKm ?? null,
      daily_home_collection_capacity: values.dailyHomeCollectionCapacity ?? null,
    })
    .eq('id', labId);

  if (error) throw toAppError(error);
}

export async function saveLaboratoryAddress(
  labId: string,
  values: LabAddressValues,
): Promise<string> {
  const { data, error } = await supabase.rpc('save_laboratory_address', {
    p_lab: labId,
    p_payload: {
      label: values.label ?? null,
      line1: values.line1,
      line2: values.line2 ?? null,
      locality: values.locality,
      city: values.city,
      state: values.state,
      pincode: values.pincode,
      landmark: values.landmark ?? null,
      latitude: values.latitude ?? null,
      longitude: values.longitude ?? null,
    },
  });

  if (error) throw toAppError(error);
  return data;
}

export async function saveLabOperatingHours(labId: string, days: OperatingDay[]): Promise<void> {
  const p_hours: Json = days.map((day) => ({
    day_of_week: day.dayOfWeek,
    opens_at: day.isClosed ? null : day.opensAt,
    closes_at: day.isClosed ? null : day.closesAt,
    is_closed: day.isClosed,
  }));

  const { error } = await supabase.rpc('save_lab_operating_hours', {
    p_lab: labId,
    p_hours,
  });

  if (error) throw toAppError(error);
}

export type DocumentInput = {
  doc_type: LaboratoryDocument['doc_type'];
  storage_path: string;
  file_name: string;
};

export async function submitLaboratoryForVerification(
  labId: string,
  documents: DocumentInput[],
): Promise<string> {
  const { data, error } = await supabase.rpc('submit_laboratory_for_verification', {
    p_lab: labId,
    p_documents: documents as unknown as Json,
  });

  if (error) throw toAppError(error);
  return data;
}

// -----------------------------------------------------------------------------
// Admin
// -----------------------------------------------------------------------------
export type VerificationQueueRow = {
  verification: LaboratoryVerification;
  laboratory: Laboratory;
};

export async function fetchVerificationQueue(): Promise<VerificationQueueRow[]> {
  const verifications = await supabase
    .from('laboratory_verifications')
    .select('*')
    .in('status', ['submitted', 'under_review'])
    .order('submitted_at');

  if (verifications.error) throw toAppError(verifications.error);
  if (!verifications.data || verifications.data.length === 0) return [];

  const labs = await supabase
    .from('laboratories')
    .select('*')
    .in(
      'id',
      verifications.data.map((row) => row.laboratory_id),
    );

  if (labs.error) throw toAppError(labs.error);

  const byId = new Map((labs.data ?? []).map((lab) => [lab.id, lab]));

  return verifications.data.flatMap((verification) => {
    const laboratory = byId.get(verification.laboratory_id);
    return laboratory ? [{ verification, laboratory }] : [];
  });
}

export async function fetchAllLaboratories(): Promise<Laboratory[]> {
  const { data, error } = await supabase
    .from('laboratories')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) throw toAppError(error);
  return data ?? [];
}

export async function reviewLaboratoryVerification(
  verificationId: string,
  decision: Extract<VerificationStatus, 'approved' | 'rejected' | 'changes_requested'>,
  note: string,
): Promise<void> {
  const { error } = await supabase.rpc('review_laboratory_verification', {
    p_verification: verificationId,
    p_decision: decision,
    p_note: note,
  });

  if (error) throw toAppError(error);
}

export async function setLaboratoryStatus(
  labId: string,
  status: Extract<LaboratoryStatus, 'verified' | 'suspended' | 'archived'>,
  note?: string,
): Promise<void> {
  const { error } = await supabase.rpc('admin_set_laboratory_status', {
    p_lab: labId,
    p_status: status,
    p_note: note ?? null,
  });

  if (error) throw toAppError(error);
}
