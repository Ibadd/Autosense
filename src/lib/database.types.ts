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
    }
    Views: Record<string, never>
    Functions: Record<string, never>
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}
