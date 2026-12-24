import { serverSupabaseClient, serverSupabaseServiceRole } from '~~/server/utils/supabase-server'
import { logbookReviewQueue } from '~~/server/utils/logbook-review-queue'
import { isIntraDurationWeeks } from '~~/shared/utils/intra-duration'
import type { Database } from '~/types/supabase'

export default defineEventHandler(async (event) => {
  try {
    const query = getQuery(event)
    const awaitingReview = query.review === 'awaiting'
    if (awaitingReview) await requireSuperCoordinator(event)
    else await requireCoordinator(event)

    const semesterId = query.semester_id === undefined ? undefined : positiveId(query.semester_id, 'semester ID')
    const durationFilter = query.duration === '18' || query.duration === '24' ? Number(query.duration)
      : query.duration === 'unset' ? 'unset' : null
    const weekEnd = query.week_end
    if (weekEnd !== undefined) {
      if (typeof weekEnd !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(weekEnd)) {
        throw createError({ statusCode: 400, statusMessage: 'Invalid reporting week' })
      }
      const date = new Date(`${weekEnd}T00:00:00Z`)
      if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== weekEnd || weekEnd.startsWith('0000-')) {
        throw createError({ statusCode: 400, statusMessage: 'Invalid reporting week' })
      }
    }

    const supabase = await serverSupabaseClient<Database>(event)

    const semesterQuery = supabase.from('semesters').select('id')
    if (semesterId === undefined) semesterQuery.eq('is_active', true)
    else semesterQuery.eq('id', semesterId)
    const { data: semester, error: semesterError } = await semesterQuery.maybeSingle()

    if (semesterError) throw semesterError
    if (!semester) {
      if (semesterId !== undefined) throw createError({ statusCode: 404, statusMessage: 'Semester not found' })
      return []
    }

    // Duration is per enrollment, so read this semester's enrollment durations
    // once and attach them to the row-driven logbook records below.
    const { data: enrollments, error: enrollmentsError } = await supabase
      .from('student_semesters')
      .select('student_id, duration_weeks')
      .eq('semester_id', semester.id)
    if (enrollmentsError) throw enrollmentsError
    const durationByStudent = new Map<string, 18 | 24 | null>()
    for (const enrollment of enrollments || []) {
      if (enrollment.student_id) {
        durationByStudent.set(enrollment.student_id, isIntraDurationWeeks(enrollment.duration_weeks) ? enrollment.duration_weeks : null)
      }
    }

    // 2. Fetch Weekly Logbook Tracking records
    // We join with the 'users' table to get student names and programme context.
    const logbookQuery = awaitingReview
      ? logbookReviewQueue(serverSupabaseServiceRole<Database>(event), semester.id)
      : supabase
      .from('weekly_logbook_tracking')
      .select(`
        id,
        week_number,
        week_end_date,
        is_submitted,
        submitted_at,
        reminder_sent,
        student_id,
        users:student_id!inner (
          full_name,
          student_id,
          programme_code,
          programme_short_name
        )
      `)
      .eq('semester_id', semester.id)
      .eq('users.role', 'student')
    // Filter before PostgREST applies its row limit, so earlier weeks do not
    // disappear behind newer records when opened from the dashboard.
    if (weekEnd) logbookQuery.eq('week_end_date', weekEnd)
    const { data: logbooks, error: logbooksError } = await logbookQuery.order('week_end_date', { ascending: awaitingReview }).order('id')

    if (logbooksError) {
      console.error('[Logbooks API Error]:', logbooksError)
      throw createError({ statusCode: 500, statusMessage: 'Logbook sync failed' })
    }

    const filteredLogbooks = logbooks || []

    const today = new Date().toISOString().split('T')[0] as string
    const staleThreshold = 7 // days past week_end_date before considered stale

    type LogbookEntry = {
      id: number
      week_number: number
      week_end_date: string
      is_submitted: boolean | null
      submitted_at: string | null
      reminder_sent: boolean | null
      student_id: string | null
      users: {
        full_name: string
        student_id: string | null
        programme_code?: string | null
        programme_short_name?: string | null
      } | null
    }

    const results = filteredLogbooks.map((entry: LogbookEntry) => {
      let statusLabel = 'Not Submitted'
      if (entry.is_submitted) {
        statusLabel = 'Submitted'
      } else if (entry.week_end_date < today) {
        statusLabel = 'Late'
      }

      const weekEnd = new Date(entry.week_end_date).getTime()
      const daysLate = Math.floor((Date.now() - weekEnd) / (1000 * 60 * 60 * 24))
      const isStale = !entry.is_submitted && daysLate > staleThreshold
      const durationWeeks = entry.student_id ? durationByStudent.get(entry.student_id) ?? null : null

      return {
        id: entry.id,
        studentId: entry.student_id,
        studentName: entry.users?.full_name || 'Unknown Student',
        studentMatric: entry.users?.student_id || '---',
        programmeCode: entry.users?.programme_code ?? null,
        programmeShortName: entry.users?.programme_short_name ?? null,
        durationWeeks,
        weekNumber: entry.week_number,
        weekEndDate: entry.week_end_date,
        isSubmitted: entry.is_submitted,
        submittedAt: entry.submitted_at,
        statusLabel,
        isStale,
        reminderSent: entry.reminder_sent || false
      }
    }).filter((entry) => {
      if (durationFilter === 'unset') return entry.durationWeeks === null
      if (isIntraDurationWeeks(durationFilter)) return entry.durationWeeks === durationFilter
      return true
    })

    const statusFilter = typeof query.status === 'string' ? query.status : 'all'

    if (statusFilter !== 'all') {
      return results.filter(r => r.statusLabel.toLowerCase() === statusFilter.toLowerCase())
    }

    return results
  } catch (error: any) {
    console.error('[Logbooks API Exception]:', error)
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'Failed to load logbook data' })
  }
})
