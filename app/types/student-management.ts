import type { Database } from './supabase'

export type StudentAcademicProfile = Pick<Database['public']['Tables']['users']['Row'],
  'institute' | 'programme_code' | 'programme_short_name' | 'level_of_study'>

export type StudentInternshipDetails = Pick<Database['public']['Tables']['student_semesters']['Row'],
  'placement_start_date' | 'placement_end_date' | 'is_registered' | 'duration_weeks'>

export type AcademicProgrammeOption = {
  id: number
  institute: string | null
  programme_code: string
  programme_short_name: string | null
  level_of_study: string | null
  intra_duration_weeks: number
  is_active: boolean
}

export type StudentCapabilities = {
  editContact: boolean
  correctRecords: boolean
  reviewLogbooks: boolean
  editProgramme: boolean
}

export type StudentManagement = {
  semesterId: number | null
  capabilities: StudentCapabilities
  semesters: Array<{ id: number; name: string; is_active: boolean | null }>
  programmes: AcademicProgrammeOption[]
  phoneNumber: string | null
  academicProfile: StudentAcademicProfile
  internshipDetails: StudentInternshipDetails | null
  logbooks: Array<{ id: number; week_number: number; week_end_date: string; is_submitted: boolean | null }>
  reviews: Array<{ logbook_id: number; status: string; feedback: string; reviewed_at: string }>
  history: Array<{ id: number; actor_id: string; action: string; target_id: string; reason: string; before_value: unknown; after_value: unknown; created_at: string }>
}
