/**
 * Database types.
 *
 * GENERATED FILE — regenerate with `npm run db:types` once the local Supabase
 * stack is running. Do not hand-edit shape changes: edit the migration instead.
 *
 * Until Docker is available on the development machine, this file mirrors
 * migrations 0001–0007 exactly.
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
      test_categories: {
        Row: {
          id: string;
          slug: string;
          name: string;
          description: string | null;
          icon: string | null;
          sort_order: number;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          slug?: string;
          name: string;
          description?: string | null;
          icon?: string | null;
          sort_order?: number;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          slug?: string;
          name?: string;
          description?: string | null;
          icon?: string | null;
          sort_order?: number;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      diagnostic_tests: {
        Row: {
          id: string;
          category_id: string;
          slug: string;
          name: string;
          short_name: string | null;
          aliases: string[];
          description: string | null;
          sample_type: string | null;
          container: string | null;
          fasting_required: boolean;
          fasting_hours: number | null;
          report_tat_hours: number | null;
          is_active: boolean;
          search_vector: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          category_id: string;
          slug?: string;
          name: string;
          short_name?: string | null;
          aliases?: string[];
          description?: string | null;
          sample_type?: string | null;
          container?: string | null;
          fasting_required?: boolean;
          fasting_hours?: number | null;
          report_tat_hours?: number | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          category_id?: string;
          slug?: string;
          name?: string;
          short_name?: string | null;
          aliases?: string[];
          description?: string | null;
          sample_type?: string | null;
          container?: string | null;
          fasting_required?: boolean;
          fasting_hours?: number | null;
          report_tat_hours?: number | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      laboratory_tests: {
        Row: {
          id: string;
          laboratory_id: string;
          diagnostic_test_id: string;
          price_paise: number;
          list_price_paise: number | null;
          is_available: boolean;
          home_collection_available: boolean;
          report_tat_hours: number | null;
          preparation_notes: string | null;
          updated_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          laboratory_id: string;
          diagnostic_test_id: string;
          price_paise: number;
          list_price_paise?: number | null;
          is_available?: boolean;
          home_collection_available?: boolean;
          report_tat_hours?: number | null;
          preparation_notes?: string | null;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          laboratory_id?: string;
          diagnostic_test_id?: string;
          price_paise?: number;
          list_price_paise?: number | null;
          is_available?: boolean;
          home_collection_available?: boolean;
          report_tat_hours?: number | null;
          preparation_notes?: string | null;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      test_packages: {
        Row: {
          id: string;
          laboratory_id: string;
          name: string;
          description: string | null;
          price_paise: number;
          list_price_paise: number | null;
          is_active: boolean;
          home_collection_available: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          laboratory_id: string;
          name: string;
          description?: string | null;
          price_paise: number;
          list_price_paise?: number | null;
          is_active?: boolean;
          home_collection_available?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          laboratory_id?: string;
          name?: string;
          description?: string | null;
          price_paise?: number;
          list_price_paise?: number | null;
          is_active?: boolean;
          home_collection_available?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      package_tests: {
        Row: {
          package_id: string;
          laboratory_id: string;
          diagnostic_test_id: string;
        };
        Insert: {
          package_id: string;
          laboratory_id: string;
          diagnostic_test_id: string;
        };
        Update: {
          package_id?: string;
          laboratory_id?: string;
          diagnostic_test_id?: string;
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
      app_settings: {
        Row: {
          key: string;
          value: Json;
          is_public: boolean;
          updated_by: string | null;
          updated_at: string;
        };
        Insert: {
          key: string;
          value: Json;
          is_public?: boolean;
          updated_by?: string | null;
          updated_at?: string;
        };
        Update: {
          key?: string;
          value?: Json;
          is_public?: boolean;
          updated_by?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      notifications: {
        Row: {
          id: string;
          user_id: string;
          type: string;
          title: string;
          body: string;
          data: Json;
          read_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          type: string;
          title: string;
          body: string;
          data?: Json;
          read_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          type?: string;
          title?: string;
          body?: string;
          data?: Json;
          read_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      notification_outbox: {
        Row: {
          id: number;
          notification_id: string | null;
          channel: Database['public']['Enums']['notification_channel'];
          recipient: string;
          subject: string | null;
          payload: Json;
          status: Database['public']['Enums']['outbox_status'];
          attempts: number;
          last_error: string | null;
          scheduled_at: string;
          sent_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: never;
          notification_id?: string | null;
          channel: Database['public']['Enums']['notification_channel'];
          recipient: string;
          subject?: string | null;
          payload?: Json;
          status?: Database['public']['Enums']['outbox_status'];
          attempts?: number;
          last_error?: string | null;
          scheduled_at?: string;
          sent_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: never;
          notification_id?: string | null;
          channel?: Database['public']['Enums']['notification_channel'];
          recipient?: string;
          subject?: string | null;
          payload?: Json;
          status?: Database['public']['Enums']['outbox_status'];
          attempts?: number;
          last_error?: string | null;
          scheduled_at?: string;
          sent_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      bookings: {
        Row: {
          id: string;
          booking_number: string;
          patient_id: string;
          laboratory_id: string;
          status: Database['public']['Enums']['booking_status'];
          collection_type: Database['public']['Enums']['collection_type'];
          scheduled_date: string;
          scheduled_slot: string;
          patient_name: string;
          patient_phone: string;
          patient_email: string | null;
          address_line: string | null;
          address_locality: string | null;
          address_city: string | null;
          address_pincode: string | null;
          address_latitude: number | null;
          address_longitude: number | null;
          notes: string | null;
          subtotal_paise: number;
          discount_paise: number;
          home_collection_fee_paise: number;
          total_paise: number;
          payment_mode: string;
          payment_status: Database['public']['Enums']['payment_status'];
          client_request_id: string;
          cancellation_reason: string | null;
          cancelled_by: string | null;
          created_at: string;
          updated_at: string;
          confirmed_at: string | null;
          completed_at: string | null;
          closed_at: string | null;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };
      booking_items: {
        Row: {
          id: string;
          booking_id: string;
          item_type: Database['public']['Enums']['item_type'];
          diagnostic_test_id: string | null;
          package_id: string | null;
          name_snapshot: string;
          unit_price_paise: number;
          quantity: number;
          line_total_paise: number;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };
      booking_status_history: {
        Row: {
          id: number;
          booking_id: string;
          from_status: Database['public']['Enums']['booking_status'] | null;
          to_status: Database['public']['Enums']['booking_status'];
          actor_id: string | null;
          actor_kind: 'patient' | 'lab_member' | 'admin' | 'system';
          reason: string | null;
          created_at: string;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };
      reviews: {
        Row: {
          id: string;
          booking_id: string;
          laboratory_id: string;
          patient_id: string;
          rating: number;
          comment: string | null;
          is_visible: boolean;
          moderated_by: string | null;
          moderated_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };
      complaints: {
        Row: {
          id: string;
          complainant_id: string;
          laboratory_id: string | null;
          booking_id: string | null;
          subject: string;
          description: string;
          status: Database['public']['Enums']['complaint_status'];
          assigned_to: string | null;
          resolution: string | null;
          created_at: string;
          updated_at: string;
          resolved_at: string | null;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };
    };
    Views: {
      v_public_lab_tests: {
        Row: {
          offer_id: string;
          laboratory_id: string;
          laboratory_slug: string;
          laboratory_name: string;
          rating_avg: number;
          rating_count: number;
          locality: string | null;
          pincode: string | null;
          latitude: number | null;
          longitude: number | null;
          diagnostic_test_id: string;
          test_slug: string;
          test_name: string;
          short_name: string | null;
          category_name: string;
          price_paise: number;
          list_price_paise: number | null;
          home_collection_available: boolean;
          report_tat_hours: number | null;
          price_updated_at: string;
        };
        Relationships: [];
      };
      v_public_laboratory_cards: {
        Row: {
          id: string;
          slug: string;
          name: string;
          description: string | null;
          nabl_accredited: boolean;
          home_collection_available: boolean;
          home_collection_fee_paise: number;
          rating_avg: number;
          rating_count: number;
          locality: string | null;
          city: string | null;
          pincode: string | null;
          latitude: number | null;
          longitude: number | null;
          test_count: number;
          min_price_paise: number | null;
        };
        Relationships: [];
      };
      v_public_test_summaries: {
        Row: {
          diagnostic_test_id: string;
          test_slug: string;
          test_name: string;
          short_name: string | null;
          category_id: string;
          category_name: string;
          sample_type: string | null;
          fasting_required: boolean;
          report_tat_hours: number | null;
          laboratory_count: number;
          min_price_paise: number;
          max_price_paise: number;
        };
        Relationships: [];
      };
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
      bulk_upsert_lab_tests: {
        Args: { p_lab: string; p_items: Json };
        Returns: number;
      };
      delete_lab_test: {
        Args: { p_lab: string; p_offer: string };
        Returns: undefined;
      };
      save_test_package: {
        Args: { p_lab: string; p_package: string | null; p_payload: Json };
        Returns: string;
      };
      merge_diagnostic_tests: {
        Args: { p_source: string; p_target: string };
        Returns: undefined;
      };
      search_diagnostic_tests: {
        Args: { p_query?: string | null; p_limit?: number };
        Returns: Array<{
          id: string;
          slug: string;
          name: string;
          short_name: string | null;
          category_id: string;
          category_name: string;
          sample_type: string | null;
          fasting_required: boolean;
          report_tat_hours: number | null;
        }>;
      };
      search_test_summaries: {
        Args: {
          p_query?: string | null;
          p_category?: string | null;
          p_limit?: number;
          p_offset?: number;
        };
        Returns: Array<{
          diagnostic_test_id: string;
          test_slug: string;
          test_name: string;
          short_name: string | null;
          category_id: string;
          category_name: string;
          sample_type: string | null;
          fasting_required: boolean;
          report_tat_hours: number | null;
          laboratory_count: number;
          min_price_paise: number;
          max_price_paise: number;
          total_count: number;
        }>;
      };
      search_test_offers: {
        Args: {
          p_query?: string | null;
          p_test?: string | null;
          p_locality?: string | null;
          p_min_price?: number | null;
          p_max_price?: number | null;
          p_home_collection?: boolean | null;
          p_sort?: string;
          p_lat?: number | null;
          p_lng?: number | null;
          p_limit?: number;
          p_offset?: number;
        };
        Returns: Array<{
          offer_id: string;
          laboratory_id: string;
          laboratory_slug: string;
          laboratory_name: string;
          rating_avg: number;
          rating_count: number;
          locality: string | null;
          pincode: string | null;
          latitude: number | null;
          longitude: number | null;
          diagnostic_test_id: string;
          test_slug: string;
          test_name: string;
          short_name: string | null;
          category_name: string;
          price_paise: number;
          list_price_paise: number | null;
          home_collection_available: boolean;
          report_tat_hours: number | null;
          price_updated_at: string;
          distance_km: number | null;
          total_count: number;
        }>;
      };
      search_laboratories: {
        Args: {
          p_query?: string | null;
          p_locality?: string | null;
          p_home_collection?: boolean | null;
          p_sort?: string;
          p_lat?: number | null;
          p_lng?: number | null;
          p_limit?: number;
          p_offset?: number;
        };
        Returns: Array<{
          id: string;
          slug: string;
          name: string;
          description: string | null;
          nabl_accredited: boolean;
          home_collection_available: boolean;
          home_collection_fee_paise: number;
          rating_avg: number;
          rating_count: number;
          locality: string | null;
          city: string | null;
          pincode: string | null;
          latitude: number | null;
          longitude: number | null;
          test_count: number;
          min_price_paise: number | null;
          distance_km: number | null;
          total_count: number;
        }>;
      };
      create_booking: {
        Args: { p_payload: Json };
        Returns: {
          booking_id: string;
          booking_number: string;
          total_paise: number;
          duplicate: boolean;
        };
      };
      transition_booking: {
        Args: {
          p_booking_id: string;
          p_next: Database['public']['Enums']['booking_status'];
          p_reason?: string | null;
        };
        Returns: {
          booking_id: string;
          booking_number: string;
          status: Database['public']['Enums']['booking_status'];
          actor_kind: string;
        };
      };
      submit_review: {
        Args: { p_booking_id: string; p_rating: number; p_comment?: string | null };
        Returns: string;
      };
      moderate_review: {
        Args: { p_review_id: string; p_visible: boolean; p_note?: string | null };
        Returns: undefined;
      };
      submit_complaint: { Args: { p_payload: Json }; Returns: string };
      assign_complaint: {
        Args: { p_complaint_id: string; p_assignee: string };
        Returns: undefined;
      };
      set_complaint_status: {
        Args: {
          p_complaint_id: string;
          p_status: Database['public']['Enums']['complaint_status'];
          p_resolution?: string | null;
        };
        Returns: undefined;
      };
      invite_lab_member: {
        Args: {
          p_lab: string;
          p_email: string;
          p_role: Database['public']['Enums']['lab_member_role'];
        };
        Returns: undefined;
      };
      set_lab_member_role: {
        Args: {
          p_lab: string;
          p_user: string;
          p_role: Database['public']['Enums']['lab_member_role'];
        };
        Returns: undefined;
      };
      set_lab_member_active: {
        Args: { p_lab: string; p_user: string; p_active: boolean };
        Returns: undefined;
      };
      mark_all_notifications_read: {
        Args: Record<string, never>;
        Returns: number;
      };
      get_patient_dashboard: {
        Args: Record<string, never>;
        Returns: {
          upcoming_count: number;
          past_count: number;
          reviewable_count: number;
          unread_count: number;
          open_complaints: number;
          next_booking: {
            id: string;
            booking_number: string;
            status: Database['public']['Enums']['booking_status'];
            scheduled_date: string;
            scheduled_slot: string;
            laboratory_name: string;
          } | null;
        };
      };
      get_lab_dashboard: {
        Args: { p_lab: string };
        Returns: {
          today_count: number;
          pending_count: number;
          avg_response_hours: number;
          stale_price_count: number;
          open_complaints: number;
          unread_reviews: number;
          volume_30d: Array<{
            date: string;
            bookings: number;
            estimated_revenue_paise: number;
          }>;
        };
      };
      get_admin_dashboard: {
        Args: Record<string, never>;
        Returns: {
          labs_by_status: Record<string, number>;
          booking_funnel: Record<string, number>;
          verification_queue: number;
          open_complaints: number;
          complaints_over_sla: number;
          reviews_pending_moderation: number;
        };
      };
      get_lab_reviews: {
        Args: { p_lab: string; p_limit?: number };
        Returns: Array<{
          id: string;
          rating: number;
          comment: string | null;
          created_at: string;
        }>;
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
      booking_status:
        'pending' | 'confirmed' | 'completed' | 'rejected' | 'cancelled' | 'no_show' | 'expired';
      collection_type: 'walk_in' | 'home_collection';
      payment_status: 'unpaid' | 'paid' | 'refunded' | 'waived';
      item_type: 'test' | 'package';
      notification_channel: 'in_app' | 'email';
      outbox_status: 'pending' | 'processing' | 'sent' | 'failed' | 'dead';
      complaint_status: 'open' | 'under_review' | 'resolved' | 'dismissed';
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

export type TestCategory = Tables<'test_categories'>;
export type DiagnosticTest = Tables<'diagnostic_tests'>;
export type LaboratoryTest = Tables<'laboratory_tests'>;
export type TestPackage = Tables<'test_packages'>;
export type PackageTest = Tables<'package_tests'>;

export type PublicLabTest = Database['public']['Views']['v_public_lab_tests']['Row'];
export type PublicLaboratoryCard = Database['public']['Views']['v_public_laboratory_cards']['Row'];
export type PublicTestSummary = Database['public']['Views']['v_public_test_summaries']['Row'];
export type TestSummarySearchResult =
  Database['public']['Functions']['search_test_summaries']['Returns'][number];
export type DiagnosticTestSearchResult =
  Database['public']['Functions']['search_diagnostic_tests']['Returns'][number];
export type TestOffer = Database['public']['Functions']['search_test_offers']['Returns'][number];
export type LaboratorySearchResult =
  Database['public']['Functions']['search_laboratories']['Returns'][number];

export type LabMemberRole = Database['public']['Enums']['lab_member_role'];
export type LaboratoryStatus = Database['public']['Enums']['laboratory_status'];
export type VerificationStatus = Database['public']['Enums']['verification_status'];
export type DocumentType = Database['public']['Enums']['document_type'];

export type Booking = Tables<'bookings'>;
export type BookingItem = Tables<'booking_items'>;
export type BookingStatusHistory = Tables<'booking_status_history'>;
export type Notification = Tables<'notifications'>;
export type NotificationOutbox = Tables<'notification_outbox'>;
export type BookingStatus = Database['public']['Enums']['booking_status'];
export type CollectionType = Database['public']['Enums']['collection_type'];
export type ItemType = Database['public']['Enums']['item_type'];
export type CreateBookingResult = Database['public']['Functions']['create_booking']['Returns'];
export type TransitionBookingResult =
  Database['public']['Functions']['transition_booking']['Returns'];

export type Review = Tables<'reviews'>;
export type Complaint = Tables<'complaints'>;
export type ComplaintStatus = Database['public']['Enums']['complaint_status'];
export type PatientDashboard = Database['public']['Functions']['get_patient_dashboard']['Returns'];
export type LabDashboard = Database['public']['Functions']['get_lab_dashboard']['Returns'];
export type AdminDashboard = Database['public']['Functions']['get_admin_dashboard']['Returns'];
export type LabReview = Database['public']['Functions']['get_lab_reviews']['Returns'][number];
