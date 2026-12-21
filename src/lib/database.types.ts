export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export interface Database {
  public: {
    Tables: {
      user_profiles: {
        Row: {
          user_id: string
          default_currency: string
          default_due_soon_km: number
          default_due_soon_days: number
          reminders_enabled: boolean
          browser_notifications_enabled: boolean
          plan_tier: 'free' | 'pro'
          created_at: string
          updated_at: string
        }
        Insert: {
          user_id: string
          default_currency?: string
          default_due_soon_km?: number
          default_due_soon_days?: number
          reminders_enabled?: boolean
          browser_notifications_enabled?: boolean
          plan_tier?: 'free' | 'pro'
          created_at?: string
          updated_at?: string
        }
        Update: {
          user_id?: string
          default_currency?: string
          default_due_soon_km?: number
          default_due_soon_days?: number
          reminders_enabled?: boolean
          browser_notifications_enabled?: boolean
          plan_tier?: 'free' | 'pro'
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      vehicles: {
        Row: {
          id: string
          owner_id: string
          make: string
          model: string
          model_year: number | null
          nickname: string | null
          license_plate: string | null
          variant: string | null
          engine: string | null
          transmission: string | null
          fuel_type: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          owner_id?: string
          make: string
          model: string
          model_year?: number | null
          nickname?: string | null
          license_plate?: string | null
          variant?: string | null
          engine?: string | null
          transmission?: string | null
          fuel_type?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          make?: string
          model?: string
          model_year?: number | null
          nickname?: string | null
          license_plate?: string | null
          variant?: string | null
          engine?: string | null
          transmission?: string | null
          fuel_type?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      odometer_readings: {
        Row: {
          id: string
          owner_id: string
          vehicle_id: string
          maintenance_record_id: string | null
          reading_date: string
          odometer_km: number
          source: 'manual' | 'service_record' | 'import'
          notes: string | null
          created_at: string
        }
        Insert: {
          id?: string
          owner_id?: string
          vehicle_id: string
          maintenance_record_id?: string | null
          reading_date: string
          odometer_km: number
          source?: 'manual' | 'service_record' | 'import'
          notes?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          vehicle_id?: string
          maintenance_record_id?: string | null
          reading_date?: string
          odometer_km?: number
          source?: 'manual' | 'service_record' | 'import'
          notes?: string | null
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'odometer_readings_vehicle_id_owner_id_fkey'
            columns: ['vehicle_id', 'owner_id']
            isOneToOne: false
            referencedRelation: 'vehicles'
            referencedColumns: ['id', 'owner_id']
          },
        ]
      }
      maintenance_schedules: {
        Row: {
          id: string
          owner_id: string
          vehicle_id: string
          item_name: string
          category: string | null
          interval_km: number | null
          interval_months: number | null
          due_soon_threshold_km: number | null
          due_soon_threshold_days: number | null
          baseline_last_service_date: string | null
          baseline_last_service_odometer_km: number | null
          schedule_source_note: string | null
          is_active: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          owner_id?: string
          vehicle_id: string
          item_name: string
          category?: string | null
          interval_km?: number | null
          interval_months?: number | null
          due_soon_threshold_km?: number | null
          due_soon_threshold_days?: number | null
          baseline_last_service_date?: string | null
          baseline_last_service_odometer_km?: number | null
          schedule_source_note?: string | null
          is_active?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          vehicle_id?: string
          item_name?: string
          category?: string | null
          interval_km?: number | null
          interval_months?: number | null
          due_soon_threshold_km?: number | null
          due_soon_threshold_days?: number | null
          baseline_last_service_date?: string | null
          baseline_last_service_odometer_km?: number | null
          schedule_source_note?: string | null
          is_active?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'maintenance_schedules_vehicle_id_owner_id_fkey'
            columns: ['vehicle_id', 'owner_id']
            isOneToOne: false
            referencedRelation: 'vehicles'
            referencedColumns: ['id', 'owner_id']
          },
        ]
      }
      maintenance_records: {
        Row: {
          id: string
          owner_id: string
          vehicle_id: string
          maintenance_schedule_id: string | null
          service_date: string
          odometer_km: number | null
          title: string
          category: string | null
          description: string | null
          workshop_name: string | null
          cost_amount: number | null
          currency_code: string | null
          is_completed: boolean
          receipt_path: string | null
          notes: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          owner_id?: string
          vehicle_id: string
          maintenance_schedule_id?: string | null
          service_date: string
          odometer_km?: number | null
          title: string
          category?: string | null
          description?: string | null
          workshop_name?: string | null
          cost_amount?: number | null
          currency_code?: string | null
          is_completed?: boolean
          receipt_path?: string | null
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          vehicle_id?: string
          maintenance_schedule_id?: string | null
          service_date?: string
          odometer_km?: number | null
          title?: string
          category?: string | null
          description?: string | null
          workshop_name?: string | null
          cost_amount?: number | null
          currency_code?: string | null
          is_completed?: boolean
          receipt_path?: string | null
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'maintenance_records_vehicle_id_owner_id_fkey'
            columns: ['vehicle_id', 'owner_id']
            isOneToOne: false
            referencedRelation: 'vehicles'
            referencedColumns: ['id', 'owner_id']
          },
        ]
      }
      obd_import_sessions: {
        Row: {
          id: string
          owner_id: string
          vehicle_id: string
          file_name: string
          source_app: string | null
          recorded_at: string
          row_count: number
          dtc_codes: string[]
          summary_metrics: Json
          samples: Json
          notes: string | null
          created_at: string
        }
        Insert: {
          id?: string
          owner_id?: string
          vehicle_id: string
          file_name: string
          source_app?: string | null
          recorded_at: string
          row_count: number
          dtc_codes?: string[]
          summary_metrics?: Json
          samples?: Json
          notes?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          vehicle_id?: string
          file_name?: string
          source_app?: string | null
          recorded_at?: string
          row_count?: number
          dtc_codes?: string[]
          summary_metrics?: Json
          samples?: Json
          notes?: string | null
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'obd_import_sessions_vehicle_owner_fkey'
            columns: ['vehicle_id', 'owner_id']
            isOneToOne: false
            referencedRelation: 'vehicles'
            referencedColumns: ['id', 'owner_id']
          },
        ]
      }
      maintenance_templates: {
        Row: {
          id: string
          owner_id: string
          name: string
          vehicle_make: string | null
          vehicle_model: string | null
          year_range: string | null
          engine_notes: string | null
          source_reference: string
          items: Json
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          owner_id?: string
          name: string
          vehicle_make?: string | null
          vehicle_model?: string | null
          year_range?: string | null
          engine_notes?: string | null
          source_reference: string
          items?: Json
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          name?: string
          vehicle_make?: string | null
          vehicle_model?: string | null
          year_range?: string | null
          engine_notes?: string | null
          source_reference?: string
          items?: Json
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      diagnostic_sessions: {
        Row: {
          id: string
          owner_id: string
          vehicle_id: string
          linked_obd_session_id: string | null
          symptoms: string
          symptom_tags: string[]
          driving_context: string | null
          safety_triage: 'stop_driving_now' | 'inspect_soon' | 'monitor_and_plan'
          dtc_codes: string[]
          deterministic_flags: Json
          ai_result: Json
          model_used: string | null
          created_at: string
        }
        Insert: {
          id?: string
          owner_id?: string
          vehicle_id: string
          linked_obd_session_id?: string | null
          symptoms: string
          symptom_tags?: string[]
          driving_context?: string | null
          safety_triage: 'stop_driving_now' | 'inspect_soon' | 'monitor_and_plan'
          dtc_codes?: string[]
          deterministic_flags?: Json
          ai_result?: Json
          model_used?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          vehicle_id?: string
          linked_obd_session_id?: string | null
          symptoms?: string
          symptom_tags?: string[]
          driving_context?: string | null
          safety_triage?: 'stop_driving_now' | 'inspect_soon' | 'monitor_and_plan'
          dtc_codes?: string[]
          deterministic_flags?: Json
          ai_result?: Json
          model_used?: string | null
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'diagnostic_sessions_vehicle_owner_fkey'
            columns: ['vehicle_id', 'owner_id']
            isOneToOne: false
            referencedRelation: 'vehicles'
            referencedColumns: ['id', 'owner_id']
          },
        ]
      }
      ai_usage_logs: {
        Row: {
          id: string
          owner_id: string
          feature:
            | 'smart_service_entry'
            | 'extract_receipt'
            | 'maintenance_insights'
            | 'vehicle_diagnostics'
          model_used: string | null
          created_at: string
        }
        Insert: {
          id?: string
          owner_id?: string
          feature:
            | 'smart_service_entry'
            | 'extract_receipt'
            | 'maintenance_insights'
            | 'vehicle_diagnostics'
          model_used?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          feature?:
            | 'smart_service_entry'
            | 'extract_receipt'
            | 'maintenance_insights'
            | 'vehicle_diagnostics'
          model_used?: string | null
          created_at?: string
        }
        Relationships: []
      }
      notification_preferences: {
        Row: {
          user_id: string
          web_push_enabled: boolean
          email_enabled: boolean
          notify_days_before: number[]
          notify_km_before: number
          preferred_hour_wib: number
          preferred_language: 'en' | 'id'
          created_at: string
          updated_at: string
        }
        Insert: {
          user_id?: string
          web_push_enabled?: boolean
          email_enabled?: boolean
          notify_days_before?: number[]
          notify_km_before?: number
          preferred_hour_wib?: number
          preferred_language?: 'en' | 'id'
          created_at?: string
          updated_at?: string
        }
        Update: {
          user_id?: string
          web_push_enabled?: boolean
          email_enabled?: boolean
          notify_days_before?: number[]
          notify_km_before?: number
          preferred_hour_wib?: number
          preferred_language?: 'en' | 'id'
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          id: string
          user_id: string
          endpoint: string
          p256dh: string
          auth: string
          user_agent: string | null
          created_at: string
          last_used_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          endpoint: string
          p256dh: string
          auth: string
          user_agent?: string | null
          created_at?: string
          last_used_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          endpoint?: string
          p256dh?: string
          auth?: string
          user_agent?: string | null
          created_at?: string
          last_used_at?: string
        }
        Relationships: []
      }
      notification_delivery_logs: {
        Row: {
          id: string
          user_id: string
          vehicle_id: string | null
          schedule_id: string | null
          reminder_key: string | null
          channel: 'web_push' | 'email'
          trigger_type: 'h-7' | 'h-1' | 'km_threshold' | 'test'
          dedupe_key: string
          status: 'sent' | 'failed' | 'skipped'
          error_message: string | null
          sent_at: string
        }
        Insert: {
          id?: string
          user_id: string
          vehicle_id?: string | null
          schedule_id?: string | null
          reminder_key?: string | null
          channel: 'web_push' | 'email'
          trigger_type: 'h-7' | 'h-1' | 'km_threshold' | 'test'
          dedupe_key: string
          status: 'sent' | 'failed' | 'skipped'
          error_message?: string | null
          sent_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          vehicle_id?: string | null
          schedule_id?: string | null
          reminder_key?: string | null
          channel?: 'web_push' | 'email'
          trigger_type?: 'h-7' | 'h-1' | 'km_threshold' | 'test'
          dedupe_key?: string
          status?: 'sent' | 'failed' | 'skipped'
          error_message?: string | null
          sent_at?: string
        }
        Relationships: []
      }
      part_purchases: {
        Row: {
          id: string
          user_id: string
          vehicle_id: string
          item_name: string
          category: 'spare_part' | 'consumable' | 'accessory' | 'tires_wheels' | 'other'
          purchase_date: string
          quantity: number
          unit_price: number
          total_cost: number
          currency_code: string
          vendor_or_store: string | null
          brand_or_part_number: string | null
          notes: string | null
          receipt_url: string | null
          linked_service_record_id: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          vehicle_id: string
          item_name: string
          category?: 'spare_part' | 'consumable' | 'accessory' | 'tires_wheels' | 'other'
          purchase_date: string
          quantity?: number
          unit_price: number
          total_cost: number
          currency_code?: string
          vendor_or_store?: string | null
          brand_or_part_number?: string | null
          notes?: string | null
          receipt_url?: string | null
          linked_service_record_id?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          vehicle_id?: string
          item_name?: string
          category?: 'spare_part' | 'consumable' | 'accessory' | 'tires_wheels' | 'other'
          purchase_date?: string
          quantity?: number
          unit_price?: number
          total_cost?: number
          currency_code?: string
          vendor_or_store?: string | null
          brand_or_part_number?: string | null
          notes?: string | null
          receipt_url?: string | null
          linked_service_record_id?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'part_purchases_vehicle_owner_fkey'
            columns: ['vehicle_id', 'user_id']
            isOneToOne: false
            referencedRelation: 'vehicles'
            referencedColumns: ['id', 'owner_id']
          },
          {
            foreignKeyName: 'part_purchases_linked_service_record_id_fkey'
            columns: ['linked_service_record_id']
            isOneToOne: false
            referencedRelation: 'maintenance_records'
            referencedColumns: ['id']
          },
        ]
      }
    }
    Views: Record<string, never>
    Functions: Record<string, never>
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}
