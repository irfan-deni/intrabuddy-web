import type { Database } from '~/types/supabase'
import type { StudentManagement } from '~/types/student-management'
import { serverSupabaseServiceRole } from '~~/server/utils/supabase-server'
import { managementError } from '~~/server/utils/student-management'

export default defineEventHandler(async (event): Promise<StudentManagement> => {
  const actor = await requireCoordinator(event)
  const studentId = getRouterParam(event, 'id')
  if (!studentId) throw createError({ statusCode: 400, statusMessage: 'Student ID required' })
  await requireStudentTarget(event, studentId)
  const db = serverSupabaseServiceRole<Database>(event)
  const { data: semesters, error } = await db.from('semesters').select('id, name, is_active').order('start_date', { ascending: false })
  if (error) throw managementError(error)
  const query = getQuery(event)
  const semesterId = query.semester_id ? positiveId(query.semester_id, 'semester ID') : semesters?.find(s => s.is_active)?.id ?? null
  const superAccess = isSuperCoordinator(event, actor)
  if (semesterId && !semesters?.some(s => s.id === semesterId)) throw createError({ statusCode: 404, statusMessage: 'Semester not found' })
  const [logbooks, profile, enrollment, programmes] = await Promise.all([
    semesterId ? db.from('weekly_logbook_tracking').select('id, week_number, week_end_date, is_submitted').eq('student_id', studentId).eq('semester_id', semesterId).order('week_number') : { data: [], error: null },
    db.from('users').select('phone_number, institute, programme_code, programme_short_name, level_of_study').eq('id', studentId).single(),
    semesterId ? db.from('student_semesters').select('placement_start_date, placement_end_date, is_registered, duration_weeks')
      .eq('student_id', studentId).eq('semester_id', semesterId).maybeSingle() : { data: null, error: null },
    superAccess ? db.from('academic_programmes')
      .select('id, institute, programme_code, programme_short_name, level_of_study, intra_duration_weeks, is_active')
      .eq('is_active', true).order('programme_short_name').order('programme_code') : { data: [], error: null }
  ])
  if (logbooks.error || profile.error || enrollment.error || programmes.error) {
    throw managementError(logbooks.error || profile.error || enrollment.error || programmes.error!)
  }
  const { phone_number, ...academicProfile } = profile.data
  const ids = logbooks.data?.map(l => l.id) || []
  const [reviews, history] = await Promise.all([
    ids.length ? db.from('logbook_reviews').select('logbook_id, status, feedback, reviewed_at').in('logbook_id', ids) : { data: [], error: null },
    superAccess && semesterId ? db.from('student_management_audit').select('id, actor_id, action, target_id, reason, before_value, after_value, created_at')
      .eq('student_id', studentId).eq('semester_id', semesterId!).order('id', { ascending: false }).limit(100) : { data: [], error: null }
  ])
  if (reviews.error || history.error) throw managementError(reviews.error || history.error!)
  return {
    semesterId, semesters: semesters || [], programmes: programmes.data || [],
    capabilities: { editContact: superAccess && !!semesterId,
      correctRecords: superAccess && !!semesterId, reviewLogbooks: superAccess && !!semesterId,
      editProgramme: superAccess && !!semesterId },
    phoneNumber: phone_number || null, academicProfile, internshipDetails: enrollment.data,
    logbooks: logbooks.data || [],
    reviews: reviews.data || [], history: history.data || []
  }
})
