/**
 * Database types.
 *
 * GENERATED FILE — regenerate with `npm run db:types` once the local Supabase
 * stack is running. Do not hand-edit shape changes: edit the migration instead.
 *
 * Until Docker is available on the development machine, this file mirrors
 * migrations 0001–0005 exactly.
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          email: string;
          full_name: string;
          phone: string | null;
          avatar_path: string | null;
          preferred_city: string | null;
          consent_version: string | null;
          consent_at: string | null;
          deleted_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          email: string;
          full_name: string;
          phone?: string | null;
          avatar_path?: string | null;
          preferred_city?: string | null;
          consent_version?: string | null;
          consent_at?: string | null;
          deleted_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          email?: string;
          full_name?: string;
          phone?: string | null;
          avatar_path?: string | null;
          preferred_city?: string | null;
          consent_version?: string | null;
          consent_at?: string | null;
          deleted_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      user_roles: {
        Row: {
          id: string;
          user_id: string;
          role: Database['public']['Enums']['app_role'];
          granted_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          role: Database['public']['Enums']['app_role'];
          granted_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          role?: Database['public']['Enums']['app_role'];
          granted_by?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      laboratories: {
        Row: {
          id: string;
          slug: string;
          name: string;
          legal_name: string | null;
          description: string | null;
          logo_path: string | null;
          status: Database['public']['Enums']['laboratory_status'];
          phone: string;
          email: string;
          website: string | null;
          registration_number: string | null;
          gstin: string | null;
          nabl_accredited: boolean;
          established_year: number | null;
          home_collection_available: boolean;
          home_collection_fee_paise: number;
          home_collection_radius_km: number | null;
          daily_home_collection_capacity: number | null;
          rating_avg: number;
          rating_count: number;
          created_by: string;
          verified_at: string | null;
          suspended_at: string | null;
          archived_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          slug: string;
          name: string;
          legal_name?: string | null;
          description?: string | null;
          logo_path?: string | null;
          status?: Database['public']['Enums']['laboratory_status'];
          phone: string;
          email: string;
          website?: string | null;
          registration_number?: string | null;
          gstin?: string | null;
          nabl_accredited?: boolean;
          established_year?: number | null;
          home_collection_available?: boolean;
          home_collection_fee_paise?: number;
          home_collection_radius_km?: number | null;
          daily_home_collection_capacity?: number | null;
          rating_avg?: number;
          rating_count?: number;
          created_by: string;
          verified_at?: string | null;
          suspended_at?: string | null;
          archived_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          slug?: string;
          name?: string;
          legal_name?: string | null;
          description?: string | null;
          logo_path?: string | null;
          status?: Database['public']['Enums']['laboratory_status'];
          phone?: string;
          email?: string;
          website?: string | null;
          registration_number?: string | null;
          gstin?: string | null;
          nabl_accredited?: boolean;
          established_year?: number | null;
          home_collection_available?: boolean;
          home_collection_fee_paise?: number;
          home_collection_radius_km?: number | null;
          daily_home_collection_capacity?: number | null;
          rating_avg?: number;
          rating_count?: number;
          created_by?: string;
          verified_at?: string | null;
          suspended_at?: string | null;
          archived_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      laboratory_members: {
        Row: {
          laboratory_id: string;
          user_id: string;
          role: Database['public']['Enums']['lab_member_role'];
          is_active: boolean;
          invited_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          laboratory_id: string;
          user_id: string;
          role: Database['public']['Enums']['lab_member_role'];
          is_active?: boolean;
          invited_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          laboratory_id?: string;
          user_id?: string;
          role?: Database['public']['Enums']['lab_member_role'];
          is_active?: boolean;
          invited_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      laboratory_addresses: {
        Row: {
          id: string;
          laboratory_id: string;
          label: string;
          line1: string;
          line2: string | null;
          locality: string;
          city: string;
          state: string;
          pincode: string;
          landmark: string | null;
          latitude: number | null;
          longitude: number | null;
          is_primary: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          laboratory_id: string;
          label?: string;
          line1: string;
          line2?: string | null;
          locality: string;
          city?: string;
          state?: string;
          pincode: string;
          landmark?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          is_primary?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          laboratory_id?: string;
          label?: string;
          line1?: string;
          line2?: string | null;
          locality?: string;
          city?: string;
          state?: string;
          pincode?: string;
          landmark?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          is_primary?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      lab_operating_hours: {
        Row: {
          laboratory_id: string;
          day_of_week: number;
          opens_at: string | null;
          closes_at: string | null;
          is_closed: boolean;
        };
        Insert: {
          laboratory_id: string;
          day_of_week: number;
          opens_at?: string | null;
          closes_at?: string | null;
          is_closed?: boolean;
        };
        Update: {
          laboratory_id?: string;
          day_of_week?: number;
          opens_at?: string | null;
          closes_at?: string | null;
          is_closed?: boolean;
        };
        Relationships: [];
      };
      laboratory_verifications: {
        Row: {
          id: string;
          laboratory_id: string;
          version: number;
          status: Database['public']['Enums']['verification_status'];
          submitted_by: string;
          submitted_at: string;
          reviewed_by: string | null;
          reviewed_at: string | null;
          decision_note: string | null;
        };
        Insert: {
          id?: string;
          laboratory_id: string;
          version: number;
          status?: Database['public']['Enums']['verification_status'];
          submitted_by: string;
          submitted_at?: string;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          decision_note?: string | null;
        };
        Update: {
          id?: string;
          laboratory_id?: string;
          version?: number;
          status?: Database['public']['Enums']['verification_status'];
          submitted_by?: string;
          submitted_at?: string;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          decision_note?: string | null;
        };
        Relationships: [];
      };
      laboratory_documents: {
        Row: {
          id: string;
          verification_id: string;
          laboratory_id: string;
          doc_type: Database['public']['Enums']['document_type'];
          storage_path: string;
          file_name: string;
          mime_type: string;
          size_bytes: number;
          uploaded_by: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          verification_id: string;
          laboratory_id: string;
          doc_type: Database['public']['Enums']['document_type'];
          storage_path: string;
          file_name: string;
          mime_type: string;
          size_bytes: number;
          uploaded_by: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          verification_id?: string;
          laboratory_id?: string;
          doc_type?: Database['public']['Enums']['document_type'];
          storage_path?: string;
          file_name?: string;
          mime_type?: string;
          size_bytes?: number;
          uploaded_by?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      audit_logs: {
        Row: {
          id: number;
          actor_id: string | null;
          actor_role: Database['public']['Enums']['app_role'] | null;
          action: string;
          entity_type: string;
          entity_id: string | null;
          before: Json | null;
          after: Json | null;
          ip: string | null;
          user_agent: string | null;
          created_at: string;
        };
        Insert: {
          id?: never;
          actor_id?: string | null;
          actor_role?: Database['public']['Enums']['app_role'] | null;
          action: string;
          entity_type: string;
          entity_id?: string | null;
          before?: Json | null;
          after?: Json | null;
          ip?: string | null;
          user_agent?: string | null;
          created_at?: string;
        };
        Update: {
          id?: never;
          actor_id?: string | null;
          actor_role?: Database['public']['Enums']['app_role'] | null;
          action?: string;
          entity_type?: string;
          entity_id?: string | null;
          before?: Json | null;
          after?: Json | null;
          ip?: string | null;
          user_agent?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      health_check: {
        Args: Record<string, never>;
        Returns: Json;
      };
      delete_my_account: {
        Args: Record<string, never>;
        Returns: undefined;
      };
      create_laboratory: {
        Args: { p_payload: Json };
        Returns: string;
      };
      laboratory_verification_gaps: {
        Args: { p_lab: string };
        Returns: string[];
      };
      submit_laboratory_for_verification: {
        Args: { p_lab: string; p_documents?: Json };
        Returns: string;
      };
      review_laboratory_verification: {
        Args: {
          p_verification: string;
          p_decision: Database['public']['Enums']['verification_status'];
          p_note: string;
        };
        Returns: undefined;
      };
      admin_set_laboratory_status: {
        Args: {
          p_lab: string;
          p_status: Database['public']['Enums']['laboratory_status'];
          p_note?: string | null;
        };
        Returns: undefined;
      };
      save_laboratory_address: {
        Args: { p_lab: string; p_payload: Json };
        Returns: string;
      };
      save_lab_operating_hours: {
        Args: { p_lab: string; p_hours: Json };
        Returns: undefined;
      };
    };
    Enums: {
      app_role: 'patient' | 'lab_owner' | 'lab_staff' | 'admin';
      lab_member_role: 'owner' | 'manager' | 'staff';
      laboratory_status:
        'draft' | 'pending_verification' | 'verified' | 'rejected' | 'suspended' | 'archived';
      verification_status:
        'submitted' | 'under_review' | 'approved' | 'rejected' | 'changes_requested';
      document_type:
        | 'clinical_establishment_registration'
        | 'nabl_certificate'
        | 'gst_certificate'
        | 'owner_id_proof'
        | 'lab_license'
        | 'other';
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

export type Tables<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Row'];

export type Profile = Tables<'profiles'>;
export type UserRole = Tables<'user_roles'>;
export type AppRole = Database['public']['Enums']['app_role'];

export type Laboratory = Tables<'laboratories'>;
export type LaboratoryMember = Tables<'laboratory_members'>;
export type LaboratoryAddress = Tables<'laboratory_addresses'>;
export type LabOperatingHours = Tables<'lab_operating_hours'>;
export type LaboratoryVerification = Tables<'laboratory_verifications'>;
export type LaboratoryDocument = Tables<'laboratory_documents'>;
export type AuditLog = Tables<'audit_logs'>;

export type LabMemberRole = Database['public']['Enums']['lab_member_role'];
export type LaboratoryStatus = Database['public']['Enums']['laboratory_status'];
export type VerificationStatus = Database['public']['Enums']['verification_status'];
export type DocumentType = Database['public']['Enums']['document_type'];
