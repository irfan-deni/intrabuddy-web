import type { Database } from '~/types/supabase'
import { serverSupabaseServiceRole } from '~~/server/utils/supabase-server'
import { getSemesterCounts, getSemesterDeletionRule } from '~~/server/utils/semester-management'
import { campusDate, registrationBlockReason } from '~~/shared/utils/semester-registration'
import { intraEndDate } from '~~/shared/utils/intra-duration'

export default defineEventHandler(async (event) => {
  await requireCoordinator(event)

  try {
    const db = serverSupabaseServiceRole<Database>(event)
    const { data: semesters, error } = await db
      .from('semesters')
      .select('id, name, start_date, end_date, is_active, registration_open, created_at')
      .order('start_date', { ascending: false })

    if (error) throw error

    const today = campusDate()
    const overview = await Promise.all((semesters || []).map(async semester => {
      const counts = await getSemesterCounts(db, semester.id)
      return {
        ...semester,
        registration_open: semester.registration_open && !registrationBlockReason(semester.end_date, today),
        counts,
        durationEndDates: {
          weeks18: intraEndDate(semester.start_date, 18),
          weeks24: intraEndDate(semester.start_date, 24)
        },
        deletion: getSemesterDeletionRule(semester, counts)
      }
    }))

    return { semesters: overview }
  } catch (error: any) {
    if (error.statusCode) throw error
    console.error('[Semesters API Error]:', error)
    throw createError({ statusCode: 500, statusMessage: 'Failed to load semesters' })
  }
})
