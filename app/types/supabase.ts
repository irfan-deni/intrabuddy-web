export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      coordinator_student_assignments: {
        Row: { student_id: string; semester_id: number; coordinator_id: string; assigned_by: string; assigned_at: string }
        Insert: { student_id: string; semester_id: number; coordinator_id: string; assigned_by: string; assigned_at?: string }
        Update: { coordinator_id?: string; assigned_by?: string; assigned_at?: string }
        Relationships: []
      }
      student_management_audit: {
        Row: { id: number; actor_id: string; student_id: string; semester_id: number; action: string; target_id: string; before_value: Json; after_value: Json; reason: string; created_at: string }
        Insert: { actor_id: string; student_id: string; semester_id: number; action: string; target_id: string; before_value?: Json; after_value?: Json; reason: string }
        Update: never
        Relationships: []
      }
      logbook_reviews: {
        Row: { logbook_id: number; status: string; feedback: string; reviewer_id: string; reviewed_at: string }
        Insert: { logbook_id: number; status: string; feedback: string; reviewer_id: string }
        Update: { status?: string; feedback?: string; reviewer_id?: string; reviewed_at?: string }
        Relationships: [{
          foreignKeyName: "logbook_reviews_logbook_id_fkey"
          columns: ["logbook_id"]
          isOneToOne: true
          referencedRelation: "weekly_logbook_tracking"
          referencedColumns: ["id"]
        }]
      }
      users: {
        Row: {
          id: string
          email: string | null
          full_name: string
          student_id: string | null
          phone_number: string | null
          institute: string | null
          programme_code: string | null
          programme_short_name: string | null
          level_of_study: string | null
          role: 'student' | 'coordinator'
          avatar_url: string | null
          created_at: string | null
          updated_at: string | null
        }
        Insert: {
          id: string
          email?: string | null
          full_name: string
          student_id?: string | null
          phone_number?: string | null
          institute?: string | null
          programme_code?: string | null
          programme_short_name?: string | null
          level_of_study?: string | null
          role: 'student' | 'coordinator'
          avatar_url?: string | null
          created_at?: string | null
          updated_at?: string | null
        }
        Update: {
          id?: string
          email?: string | null
          full_name?: string
          student_id?: string | null
          phone_number?: string | null
          institute?: string | null
          programme_code?: string | null
          programme_short_name?: string | null
          level_of_study?: string | null
          role?: 'student' | 'coordinator'
          avatar_url?: string | null
          created_at?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "users_id_fkey"
            columns: ["id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          }
        ]
      }
      academic_programmes: {
        Row: {
          id: number
          institute: string | null
          programme_code: string
          programme_short_name: string | null
          level_of_study: string | null
          intra_duration_weeks: number
          is_active: boolean
        }
        Insert: {
          id?: number
          institute?: string | null
          programme_code: string
          programme_short_name?: string | null
          level_of_study?: string | null
          intra_duration_weeks: number
          is_active?: boolean
        }
        Update: {
          id?: number
          institute?: string | null
          programme_code?: string
          programme_short_name?: string | null
          level_of_study?: string | null
          intra_duration_weeks?: number
          is_active?: boolean
        }
        Relationships: []
      }
      semesters: {
        Row: {
          id: number
          name: string
          start_date: string
          end_date: string
          is_active: boolean | null
          registration_open: boolean
          created_at: string | null
        }
        Insert: {
          id?: number
          name: string
          start_date: string
          end_date: string
          is_active?: boolean | null
          registration_open?: boolean
          created_at?: string | null
        }
        Update: {
          id?: number
          name?: string
          start_date?: string
          end_date?: string
          is_active?: boolean | null
          registration_open?: boolean
          created_at?: string | null
        }
        Relationships: []
      }
      student_semesters: {
        Row: {
          id: number
          student_id: string | null
          semester_id: number | null
          enrolled_at: string | null
          placement_start_date: string | null
          placement_end_date: string | null
          is_registered: boolean | null
          duration_weeks: number | null
        }
        Insert: {
          id?: number
          student_id?: string | null
          semester_id?: number | null
          enrolled_at?: string | null
          placement_start_date?: string | null
          placement_end_date?: string | null
          is_registered?: boolean | null
          duration_weeks?: number | null
        }
        Update: {
          id?: number
          student_id?: string | null
          semester_id?: number | null
          enrolled_at?: string | null
          placement_start_date?: string | null
          placement_end_date?: string | null
          is_registered?: boolean | null
          duration_weeks?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "student_semesters_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_semesters_semester_id_fkey"
            columns: ["semester_id"]
            isOneToOne: false
            referencedRelation: "semesters"
            referencedColumns: ["id"]
          }
        ]
      }
      checklist_templates: {
        Row: {
          id: number
          title: string
          description: string | null
          phase: string | null
          due_date: string | null
          required: boolean | null
          display_order: number | null
          semester_id: number | null
          created_at: string | null
        }
        Insert: {
          id?: number
          title: string
          description?: string | null
          phase?: string | null
          due_date?: string | null
          required?: boolean | null
          display_order?: number | null
          semester_id?: number | null
          created_at?: string | null
        }
        Update: {
          id?: number
          title?: string
          description?: string | null
          phase?: string | null
          due_date?: string | null
          required?: boolean | null
          display_order?: number | null
          semester_id?: number | null
          created_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "checklist_templates_semester_id_fkey"
            columns: ["semester_id"]
            isOneToOne: false
            referencedRelation: "semesters"
            referencedColumns: ["id"]
          }
        ]
      }
      student_checklists: {
        Row: {
          id: number
          student_id: string | null
          checklist_item_id: number | null
          is_completed: boolean | null
          completed_at: string | null
          due_date: string | null
          notes: string | null
          override_reason: string | null
          updated_by_admin: string | null
        }
        Insert: {
          id?: number
          student_id?: string | null
          checklist_item_id?: number | null
          is_completed?: boolean | null
          completed_at?: string | null
          due_date?: string | null
          notes?: string | null
          override_reason?: string | null
          updated_by_admin?: string | null
        }
        Update: {
          id?: number
          student_id?: string | null
          checklist_item_id?: number | null
          is_completed?: boolean | null
          completed_at?: string | null
          due_date?: string | null
          notes?: string | null
          override_reason?: string | null
          updated_by_admin?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "student_checklists_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_checklists_checklist_item_id_fkey"
            columns: ["checklist_item_id"]
            isOneToOne: false
            referencedRelation: "checklist_templates"
            referencedColumns: ["id"]
          }
        ]
      }
      job_applications: {
        Row: {
          id: number
          semester_id: number | null
          student_id: string | null
          company_name: string
          position: string | null
          application_date: string | null
          status: 'Pending' | 'Interview' | 'Accepted' | 'Rejected' | 'Offer Declined' | string | null
          notes: string | null
          created_at: string | null
          updated_at: string | null
          override_reason: string | null
          updated_by_admin: string | null
        }
        Insert: {
          id?: number
          semester_id?: number | null
          student_id?: string | null
          company_name: string
          position?: string | null
          application_date?: string | null
          status?: 'Pending' | 'Interview' | 'Accepted' | 'Rejected' | 'Offer Declined' | string | null
          notes?: string | null
          created_at?: string | null
          updated_at?: string | null
          override_reason?: string | null
          updated_by_admin?: string | null
        }
        Update: {
          id?: number
          semester_id?: number | null
          student_id?: string | null
          company_name?: string
          position?: string | null
          application_date?: string | null
          status?: 'Pending' | 'Interview' | 'Accepted' | 'Rejected' | 'Offer Declined' | string | null
          notes?: string | null
          created_at?: string | null
          updated_at?: string | null
          override_reason?: string | null
          updated_by_admin?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "job_applications_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          }
        ]
      }
      digital_wallet_items: {
        Row: {
          id: number
          student_id: string | null
          item_name: string
          file_path: string
          file_type: string | null
          uploaded_at: string | null
          notes: string | null
        }
        Insert: {
          id?: number
          student_id?: string | null
          item_name: string
          file_path: string
          file_type?: string | null
          uploaded_at?: string | null
          notes?: string | null
        }
        Update: {
          id?: number
          student_id?: string | null
          item_name?: string
          file_path?: string
          file_type?: string | null
          uploaded_at?: string | null
          notes?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "digital_wallet_items_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          }
        ]
      }
      broadcast_messages: {
        Row: {
          id: number
          image_paths: string[]
          coordinator_id: string | null
          title: string | null
          body: string | null
          target_roles: string[] | null
          sent_at: string | null
        }
        Insert: {
          id?: number
          image_paths?: string[]
          coordinator_id?: string | null
          title?: string | null
          body?: string | null
          target_roles?: string[] | null
          sent_at?: string | null
        }
        Update: {
          id?: number
          image_paths?: string[]
          coordinator_id?: string | null
          title?: string | null
          body?: string | null
          target_roles?: string[] | null
          sent_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "broadcast_messages_coordinator_id_fkey"
            columns: ["coordinator_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          }
        ]
      }
      notifications: {
        Row: {
          id: number
          recipient_id: string | null
          title: string | null
          body: string | null
          type: string | null
          is_read: boolean | null
          created_at: string | null
          scheduled_for: string | null
          broadcast_id: number | null
        }
        Insert: {
          id?: number
          recipient_id?: string | null
          title?: string | null
          body?: string | null
          type?: string | null
          is_read?: boolean | null
          created_at?: string | null
          scheduled_for?: string | null
          broadcast_id?: number | null
        }
        Update: {
          id?: number
          recipient_id?: string | null
          title?: string | null
          body?: string | null
          type?: string | null
          is_read?: boolean | null
          created_at?: string | null
          scheduled_for?: string | null
          broadcast_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "notifications_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_broadcast_id_fkey"
            columns: ["broadcast_id"]
            isOneToOne: false
            referencedRelation: "broadcast_messages"
            referencedColumns: ["id"]
          }
        ]
      }
      faq_categories: {
        Row: {
          id: number
          name: string
          description: string | null
          display_order: number | null
        }
        Insert: {
          id?: number
          name: string
          description?: string | null
          display_order?: number | null
        }
        Update: {
          id?: number
          name?: string
          description?: string | null
          display_order?: number | null
        }
        Relationships: []
      }
      faqs: {
        Row: {
          id: number
          category_id: number | null
          question: string
          answer: string
          keywords: string[] | null
          is_published: boolean | null
          created_by: string | null
          updated_at: string | null
        }
        Insert: {
          id?: number
          category_id?: number | null
          question: string
          answer: string
          keywords?: string[] | null
          is_published?: boolean | null
          created_by?: string | null
          updated_at?: string | null
        }
        Update: {
          id?: number
          category_id?: number | null
          question?: string
          answer?: string
          keywords?: string[] | null
          is_published?: boolean | null
          created_by?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "faqs_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "faq_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "faqs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          }
        ]
      }
      weekly_logbook_tracking: {
        Row: {
          id: number
          student_id: string | null
          semester_id: number | null
          week_number: number
          week_end_date: string
          is_submitted: boolean | null
          submitted_at: string | null
          reminder_sent: boolean | null
          created_at: string | null
          updated_at: string | null
        }
        Insert: {
          id?: number
          student_id?: string | null
          semester_id?: number | null
          week_number: number
          week_end_date: string
          is_submitted?: boolean | null
          submitted_at?: string | null
          reminder_sent?: boolean | null
          created_at?: string | null
          updated_at?: string | null
        }
        Update: {
          id?: number
          student_id?: string | null
          semester_id?: number | null
          week_number?: number
          week_end_date?: string
          is_submitted?: boolean | null
          submitted_at?: string | null
          reminder_sent?: boolean | null
          created_at?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "weekly_logbook_tracking_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "weekly_logbook_tracking_semester_id_fkey"
            columns: ["semester_id"]
            isOneToOne: false
            referencedRelation: "semesters"
            referencedColumns: ["id"]
          }
        ]
      }
      chatbot_conversations: {
        Row: {
          id: number
          student_id: string | null
          question: string | null
          answer: string | null
          matched_faq_id: number | null
          created_at: string | null
        }
        Insert: {
          id?: number
          student_id?: string | null
          question?: string | null
          answer?: string | null
          matched_faq_id?: number | null
          created_at?: string | null
        }
        Update: {
          id?: number
          student_id?: string | null
          question?: string | null
          answer?: string | null
          matched_faq_id?: number | null
          created_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chatbot_conversations_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chatbot_conversations_matched_faq_id_fkey"
            columns: ["matched_faq_id"]
            isOneToOne: false
            referencedRelation: "faqs"
            referencedColumns: ["id"]
          }
        ]
      }
    }
    Views: Record<string, never>
    Functions: {
      manage_portal_configuration: {
        Args: { p_action: string; p_payload: Json }
        Returns: Json
      }
      manage_student_record: {
        Args: { p_actor_id: string; p_super: boolean; p_student_id: string; p_semester_id: number; p_action: string; p_payload: Json; p_entry_id?: number }
        Returns: Json
      }
      get_coordinator_dashboard: {
        Args: Record<string, never>
        Returns: Json
      }
      get_academic_options: {
        Args: Record<string, never>
        Returns: {
          id: number
          institute: string | null
          programme_code: string
          programme_short_name: string | null
          level_of_study: string | null
          intra_duration_weeks: number
        }[]
      }
      complete_academic_profile: {
        Args: { p_programme_id: number; p_semester_id?: number }
        Returns: undefined
      }
    }
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}
