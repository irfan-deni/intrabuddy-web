import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { createClient } from '@supabase/supabase-js'
import { createError, type H3Event } from 'h3'
import { positiveId } from '../server/utils/validation'

const mocks = vi.hoisted(() => ({ client: vi.fn(), service: vi.fn(), user: vi.fn() }))
vi.mock('../server/utils/supabase-server', () => ({
  serverSupabaseClient: mocks.client,
  serverSupabaseServiceRole: mocks.service,
  serverSupabaseUser: mocks.user
}))

let query: Record<string, string>
let requests: Array<{ url: URL; init?: RequestInit }>
let respond: (url: URL, init?: RequestInit) => Response

beforeEach(() => {
  query = {}
  requests = []
  respond = () => new Response('[]', { headers: { 'Content-Type': 'application/json' } })
  const client = createClient('https://database.example.test', 'test-key', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: async (input, init) => {
        const url = new URL(String(input))
        requests.push({ url, init })
        return respond(url, init)
      }
    }
  })
  mocks.client.mockReturnValue(client)
  mocks.service.mockReturnValue(client)
  mocks.service.mockClear()
  mocks.user.mockResolvedValue({ id: 'coordinator', email: 'ordinary@example.com' })
  vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
  vi.stubGlobal('requireCoordinator', vi.fn().mockResolvedValue({ id: 'coordinator' }))
  vi.stubGlobal('getQuery', () => query)
  vi.stubGlobal('positiveId', positiveId)
  vi.stubGlobal('createError', createError)
  vi.stubGlobal('useRuntimeConfig', () => ({ superCoordinatorEmails: 'admin@example.com' }))
})

afterEach(() => vi.unstubAllGlobals())

const json = (data: unknown) => new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } })

describe('joined student directory', () => {
  it.each([undefined, 'all', '7'])('loads profiles and their related data in one query for semester %s', async (semester) => {
    if (semester) query.semester_id = semester
    respond = () => json([
      { id: 'one', full_name: 'Student One', student_id: 'S1', email: 'one@example.com', phone_number: null,
        programme_code: 'A01', programme_short_name: 'DIT',
        enrollment: [{ semester_id: 7, is_registered: false }],
        applications: [
          { id: 1, company_name: 'First company', status: 'Rejected', semester_id: 7 },
          { id: 2, company_name: 'Second company', status: 'Interview', semester_id: 7 },
          { id: 3, company_name: 'Third company', status: 'Accepted', semester_id: 7 }
        ],
        checklists: [{ is_completed: true }, { is_completed: false }], documents: [{ id: 1 }, { id: 2 }] },
      { id: 'two', full_name: 'Student Two', student_id: 'S2', email: 'two@example.com', phone_number: null,
        enrollment: [{ semester_id: 7, is_registered: true }],
        applications: [
          { id: 4, company_name: 'Bright Labs', status: 'Rejected', semester_id: 7 },
          { id: 5, company_name: 'Northstar', status: 'Interview', semester_id: 7 },
          { id: 6, company_name: 'Acme', status: 'Offer', semester_id: 7 },
          { id: 7, company_name: 'Previous company', status: semester === 'all' ? null : 'Accepted', semester_id: 8 }
        ], checklists: [], documents: [] },
      { id: 'three', full_name: 'Student Three', student_id: null, email: 'three@example.com', phone_number: null,
        applications: [], checklists: [], documents: [] }
    ])
    const { default: handler } = await import('../server/api/students.get')
    const result = await handler({} as H3Event)
    expect(result.totalCount).toBe(3)
    expect(result.students).toMatchObject([
      { id: 'one', placementStatus: 'Accepted', placementApplications: [], completionPercent: 50, documentCount: 2 },
      { id: 'two', placementStatus: 'Interview', completionPercent: 0, documentCount: 0 },
      { id: 'three', placementStatus: 'Searching', placementApplications: [], completionPercent: 0, documentCount: 0 }
    ])
    expect(result.students[1]?.placementApplications).toEqual([
      { id: 4, companyName: 'Bright Labs', status: 'Rejected' },
      { id: 5, companyName: 'Northstar', status: 'Interview' },
      { id: 6, companyName: 'Acme', status: 'Offer' },
      ...(semester === 'all' ? [{ id: 7, companyName: 'Previous company', status: 'Pending' }] : [])
    ])
    expect(result.students[0]).not.toHaveProperty('applications')
    expect(result.students[0]).toMatchObject({ programme_code: 'A01', programme_short_name: 'DIT' })
    expect(result.students.map(student => student.is_registered)).toEqual(semester === 'all' ? [null, null, null] : [false, true, null])
    expect(requests).toHaveLength(1)
    const params = requests[0]!.url.searchParams
    expect(params.get('role')).toBe('eq.student')
    expect(params.get('select')).toContain('applications:job_applications!job_applications_student_id_fkey(id,company_name,status,semester_id)')
    if (!semester) expect(params.get('enrollment.semester.is_active')).toBe('eq.true')
    if (semester === '7') expect(params.get('enrollment.semester_id')).toBe('eq.7')
    if (semester === 'all') expect(params.get('select')).not.toContain('enrollment:')
    else expect(params.get('select')).toContain('semester_id,is_registered')
  })

  it('returns an empty directory without follow-up requests', async () => {
    const { default: handler } = await import('../server/api/students.get')
    expect(await handler({} as H3Event)).toEqual({ students: [], totalCount: 0 })
    expect(requests).toHaveLength(1)
  })

  it.each(['18', '24', 'unset'] as const)('filters the directory by %s-week enrollment duration', async (duration) => {
    query.duration = duration
    respond = () => json([
      { id: 'student-18', full_name: '18 Week Student', student_id: 'S18', enrollment: [{ semester_id: 7, duration_weeks: 18, is_registered: false }], applications: [], checklists: [], documents: [] },
      { id: 'student-24', full_name: '24 Week Student', student_id: 'S24', enrollment: [{ semester_id: 7, duration_weeks: 24, is_registered: false }], applications: [], checklists: [], documents: [] },
      { id: 'student-unset', full_name: 'Unset Student', student_id: 'SU', enrollment: [{ semester_id: 7, duration_weeks: 15, is_registered: false }], applications: [], checklists: [], documents: [] }
    ])
    const { default: handler } = await import('../server/api/students.get')
    const result = await handler({} as H3Event)
    expect(result.students.map(student => student.id)).toEqual([`student-${duration}`])
    expect(result.totalCount).toBe(1)
    expect(result.students[0]?.duration_weeks).toBe(duration === 'unset' ? null : Number(duration))
    expect(requests[0]!.url.searchParams.get('select')).toContain('duration_weeks')
  })

  it('uses the active enrollment duration when filtering all semesters', async () => {
    query.semester_id = 'all'
    query.duration = '24'
    respond = () => json([
      { id: 'active-24', full_name: 'Active 24', student_id: 'A24', enrollment: [{ semester_id: 7, duration_weeks: 24, semester: { is_active: true } }, { semester_id: 6, duration_weeks: 18, semester: { is_active: false } }], applications: [], checklists: [], documents: [] },
      { id: 'active-18', full_name: 'Active 18', student_id: 'A18', enrollment: [{ semester_id: 7, duration_weeks: 18, semester: { is_active: true } }], applications: [], checklists: [], documents: [] }
    ])
    const { default: handler } = await import('../server/api/students.get')
    const result = await handler({} as H3Event)
    expect(result.students.map(student => student.id)).toEqual(['active-24'])
    expect(requests[0]!.url.searchParams.get('select')).toContain('semester:semesters(is_active)')
  })

  it('filters by missing required checklist items, including records never started', async () => {
    query.checklist = 'missing'
    respond = (url) => {
      if (url.pathname.endsWith('/checklist_templates')) {
        expect(url.searchParams.get('semester_id')).toBe('in.(7)')
        expect(url.searchParams.get('required')).toBe('eq.true')
        return json([{ id: 9, semester_id: 7 }])
      }
      return json([
        { id: 'started', enrollment: [{ semester_id: 7 }], checklists: [{ checklist_item_id: 9, is_completed: false }] },
        { id: 'not-started', enrollment: [{ semester_id: 7 }], checklists: [{ checklist_item_id: 8, is_completed: true }] },
        { id: 'finished', enrollment: [{ semester_id: 7 }], checklists: [{ checklist_item_id: 9, is_completed: true }] }
      ])
    }
    const { default: handler } = await import('../server/api/students.get')
    const result = await handler({} as H3Event)
    expect(result.students.map(student => student.id)).toEqual(['started', 'not-started'])
  })
})

describe('student academic and internship details', () => {
  it.each([true, false])('loads the selected semester and preserves missing enrollment (enrolled: %s)', async (enrolled) => {
    vi.stubGlobal('getRouterParam', () => 'student-one')
    const requireStudentTarget = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('requireStudentTarget', requireStudentTarget)
    vi.stubGlobal('isSuperCoordinator', () => false)
    query.semester_id = '8'

    const academicProfile = { institute: 'MIIT', programme_code: 'A01', programme_short_name: 'DIT', level_of_study: 'Diploma' }
    const internshipDetails = { placement_start_date: '2026-08-03', placement_end_date: '2026-12-04', is_registered: false, duration_weeks: 18 }
    respond = (url) => {
      if (url.pathname.endsWith('/semesters')) return json([{ id: 7, is_active: true }, { id: 8, is_active: false }])
      if (url.pathname.endsWith('/users')) {
        expect(url.searchParams.get('id')).toBe('eq.student-one')
        return json({ ...academicProfile, phone_number: null })
      }
      if (url.pathname.endsWith('/student_semesters')) {
        expect(url.searchParams.get('student_id')).toBe('eq.student-one')
        expect(url.searchParams.get('semester_id')).toBe('eq.8')
        return json(enrolled ? [internshipDetails] : [])
      }
      return json([])
    }

    const { default: handler } = await import('../server/api/students/[id]/management.get')
    const event = {} as H3Event
    expect(await handler(event)).toMatchObject({ semesterId: 8, academicProfile, internshipDetails: enrolled ? internshipDetails : null })
    expect(requireStudentTarget).toHaveBeenCalledWith(event, 'student-one')
  })
})

describe('combined dashboard aggregate', () => {
  const summary = { semesterName: 'Active Semester', semester: { id: 7, endDate: '2099-12-31', registrationOpen: true }, totalStudents: 3, placedStudents: 2,
    unplacedStudents: 1, placementPercentage: 67, studentsMissingChecklists: 1, overdueLogbooks: 3,
    logbookSummary: { weekStart: '2026-05-09', weekEnd: '2026-05-15', total: 10, submitted: 4, pending: 6 } }

  it('loads placement statistics and logbook totals with one RPC', async () => {
    respond = () => json(summary)
    const { default: handler } = await import('../server/api/dashboard.get')
    expect(await handler({} as H3Event)).toEqual(summary)
    expect(requests).toHaveLength(1)
    expect(requests[0]!.url.pathname).toBe('/rest/v1/rpc/get_coordinator_dashboard')
    expect(mocks.service).not.toHaveBeenCalled()
  })

  it('reports registration as closed when the active semester has ended', async () => {
    respond = () => json({ ...summary, semester: { ...summary.semester, endDate: '2000-01-01' } })
    const { default: handler } = await import('../server/api/dashboard.get')
    expect((await handler({} as H3Event)).semester?.registrationOpen).toBe(false)
  })

  it('only adds review counts for a Super Coordinator and counts submitted records without a review', async () => {
    mocks.user.mockResolvedValue({ id: 'coordinator', email: 'admin@example.com' })
    respond = (url, init) => {
      if (url.pathname.includes('/rpc/')) return json(summary)
      expect(init?.method).toBe('HEAD')
      expect(url.searchParams.get('semester_id')).toBe('eq.7')
      expect(url.searchParams.get('is_submitted')).toBe('eq.true')
      expect(url.searchParams.get('review')).toBe('is.null')
      return new Response(null, { headers: { 'Content-Range': '*/2' } })
    }
    const { default: handler } = await import('../server/api/dashboard.get')
    expect(await handler({} as H3Event)).toEqual({ ...summary, reviewQueue: { count: 2 } })
  })

  it('keeps the overview available when the review queue fails', async () => {
    mocks.user.mockResolvedValue({ id: 'coordinator', email: 'admin@example.com' })
    respond = (url) => url.pathname.includes('/rpc/') ? json(summary) : new Response(null, { status: 400 })
    const { default: handler } = await import('../server/api/dashboard.get')
    expect(await handler({} as H3Event)).toEqual({ ...summary, reviewQueue: { count: null } })
  })

  it('does not mistake an outdated dashboard RPC for an inactive semester', async () => {
    respond = () => json({ semesterName: 'Active Semester', totalStudents: 3 })
    const { default: handler } = await import('../server/api/dashboard.get')
    await expect(handler({} as H3Event)).rejects.toMatchObject({ statusCode: 500 })
  })

  it('reports RPC failures instead of displaying fabricated statistics', async () => {
    respond = () => new Response(JSON.stringify({ message: 'Database unavailable' }), { status: 500 })
    const { default: handler } = await import('../server/api/dashboard.get')
    await expect(handler({} as H3Event)).rejects.toMatchObject({ statusCode: 500 })
  })
})

describe('student enrollment registration gate', () => {
  it('requires an active programme before creating an account', async () => {
    vi.stubGlobal('requireSuperCoordinator', vi.fn().mockResolvedValue({ id: 'coordinator' }))
    vi.stubGlobal('readBody', () => ({ full_name: 'New Student', email: 'student@example.test' }))
    respond = () => json([])

    const { default: handler } = await import('../server/api/students.post')
    await expect(handler({} as H3Event)).rejects.toMatchObject({ statusCode: 400, statusMessage: 'A valid programme is required' })
    expect(requests).toHaveLength(0)
  })

  it('requires an open, unexpired semester before creating an account', async () => {
    vi.stubGlobal('requireSuperCoordinator', vi.fn().mockResolvedValue({ id: 'coordinator' }))
    vi.stubGlobal('readBody', () => ({ full_name: 'New Student', email: 'student@example.test', programme_id: 13 }))
    respond = () => json([])

    const { default: handler } = await import('../server/api/students.post')
    await expect(handler({} as H3Event)).rejects.toMatchObject({ statusCode: 409 })
    expect(requests.map(request => request.url.pathname)).toEqual(['/rest/v1/semesters'])
    expect(requests[0]!.url.searchParams.get('registration_open')).toBe('eq.true')
    expect(requests[0]!.url.searchParams.get('end_date')).toMatch(/^gte\.\d{4}-\d{2}-\d{2}$/)
    expect(requests[0]!.url.searchParams.get('order')).toBe('start_date.desc,id.desc')
  })

  it('rejects inactive or unknown programmes', async () => {
    vi.stubGlobal('requireSuperCoordinator', vi.fn().mockResolvedValue({ id: 'coordinator' }))
    vi.stubGlobal('readBody', () => ({ full_name: 'New Student', email: 'student@example.test', programme_id: 12 }))
    respond = (url) => {
      if (url.pathname.endsWith('/semesters')) return json([{ id: 14 }])
      if (url.pathname.endsWith('/academic_programmes')) return json([])
      throw new Error(`Unexpected request to ${url.pathname}`)
    }

    const { default: handler } = await import('../server/api/students.post')
    await expect(handler({} as H3Event)).rejects.toMatchObject({ statusCode: 400, statusMessage: 'Select an active programme' })
    expect(requests[1]!.url.searchParams.get('id')).toBe('eq.12')
    expect(requests[1]!.url.searchParams.get('is_active')).toBe('eq.true')
  })
})

describe('reporting week drill-down', () => {
  it('filters by the requested deadline before loading tracking records', async () => {
    query.week_end = '2026-05-15'
    respond = (url) => {
      if (url.pathname.endsWith('/semesters')) {
        expect(url.searchParams.get('is_active')).toBe('eq.true')
        return json([{ id: 7 }])
      }
      if (url.pathname.endsWith('/student_semesters')) {
        expect(url.searchParams.get('semester_id')).toBe('eq.7')
        return json([])
      }
      expect(url.searchParams.get('week_end_date')).toBe('eq.2026-05-15')
      expect(url.searchParams.get('semester_id')).toBe('eq.7')
      return json([])
    }
    const { default: handler } = await import('../server/api/logbooks.get')
    expect(await handler({} as H3Event)).toEqual([])
    expect(requests).toHaveLength(3)
  })

  it('rejects invalid dates before querying tracking records', async () => {
    query.week_end = '2026-02-31'
    const { default: handler } = await import('../server/api/logbooks.get')
    await expect(handler({} as H3Event)).rejects.toMatchObject({ statusCode: 400 })
    expect(requests).toHaveLength(0)
  })
})

describe('logbook semester filter', () => {
  it.each([false, true])('scopes the list to the selected semester (awaiting review: %s)', async awaiting => {
    query.semester_id = '4'
    if (awaiting) query.review = 'awaiting'
    const requireSuperCoordinator = vi.fn().mockResolvedValue({ id: 'coordinator' })
    vi.stubGlobal('requireSuperCoordinator', requireSuperCoordinator)
    respond = (url) => {
      if (url.pathname.endsWith('/semesters')) {
        expect(url.searchParams.get('id')).toBe('eq.4')
        expect(url.searchParams.has('is_active')).toBe(false)
        return json([{ id: 4 }])
      }
      if (url.pathname.endsWith('/student_semesters')) {
        expect(url.searchParams.get('semester_id')).toBe('eq.4')
        return json([{ student_id: 'student-1', duration_weeks: 24 }])
      }
      expect(url.searchParams.get('semester_id')).toBe('eq.4')
      expect(url.searchParams.get('review')).toBe(awaiting ? 'is.null' : null)
      return json([{ id: 10, week_number: 2, week_end_date: '2025-07-08', is_submitted: awaiting, student_id: 'student-1', users: { full_name: 'Test Student', student_id: 'MAT001', programme_code: 'BNS', programme_short_name: 'BNS' } }])
    }

    const { default: handler } = await import('../server/api/logbooks.get')
    expect(await handler({} as H3Event)).toMatchObject([{
      id: 10,
      weekNumber: 2,
      durationWeeks: 24,
      programmeCode: 'BNS',
      programmeShortName: 'BNS'
    }])
    expect(requireSuperCoordinator).toHaveBeenCalledTimes(awaiting ? 1 : 0)
    expect(mocks.service).toHaveBeenCalledTimes(awaiting ? 1 : 0)
    expect(requests).toHaveLength(3)
  })

  it('filters logbook rows by enrollment duration without a fixed week total', async () => {
    query.duration = '24'
    respond = (url) => {
      if (url.pathname.endsWith('/semesters')) return json([{ id: 4 }])
      if (url.pathname.endsWith('/student_semesters')) {
        return json([
          { student_id: 'student-18', duration_weeks: 18 },
          { student_id: 'student-24', duration_weeks: 24 },
          { student_id: 'student-unset', duration_weeks: null }
        ])
      }
      return json([
        { id: 1, week_number: 19, week_end_date: '2027-06-01', is_submitted: false, student_id: 'student-18', users: { full_name: '18w Student', student_id: 'A1' } },
        { id: 2, week_number: 19, week_end_date: '2027-06-01', is_submitted: false, student_id: 'student-24', users: { full_name: '24w Student', student_id: 'A2' } },
        { id: 3, week_number: 19, week_end_date: '2027-06-01', is_submitted: false, student_id: 'student-unset', users: { full_name: 'Unset Student', student_id: 'A3' } }
      ])
    }

    const { default: handler } = await import('../server/api/logbooks.get')
    expect(await handler({} as H3Event)).toMatchObject([{ id: 2, durationWeeks: 24, weekNumber: 19 }])
  })

  it('rejects invalid or unknown semesters without reading tracking records', async () => {
    const { default: handler } = await import('../server/api/logbooks.get')
    query.semester_id = 'all'
    await expect(handler({} as H3Event)).rejects.toMatchObject({ statusCode: 400 })
    expect(requests).toHaveLength(0)

    query.semester_id = '99'
    await expect(handler({} as H3Event)).rejects.toMatchObject({ statusCode: 404 })
    expect(requests.map(({ url }) => url.pathname)).toEqual(['/rest/v1/semesters'])
  })

  it('scopes submission overrides to the active semester', async () => {
    vi.stubGlobal('requireSuperCoordinator', vi.fn().mockResolvedValue({ id: 'coordinator' }))
    vi.stubGlobal('getRouterParam', () => '10')
    respond = (url, init) => {
      if (url.pathname.endsWith('/semesters')) return json([{ id: 7 }])
      expect(init?.method).toBe('PATCH')
      expect(url.searchParams.get('id')).toBe('eq.10')
      expect(url.searchParams.get('semester_id')).toBe('eq.7')
      return json([])
    }

    const { default: handler } = await import('../server/api/logbooks/[id]/submit.post')
    await expect(handler({} as H3Event)).rejects.toMatchObject({ statusCode: 404 })
    expect(requests).toHaveLength(2)
  })
})

describe('compact logbook summary', () => {
  it('uses database counts and includes nullable unsubmitted records in overdue filtering', async () => {
    respond = (url, init) => {
      if (url.pathname.endsWith('/semesters')) return json([{ id: 1 }])
      expect(init?.method).toBe('HEAD')
      expect(url.searchParams.get('users.role')).toBe('eq.student')
      expect(url.searchParams.get('semester_id')).toBe('eq.1')
      let count = 10
      if (url.searchParams.get('is_submitted') === 'eq.true') count = 4
      if (url.searchParams.has('week_end_date')) {
        expect(url.searchParams.get('is_submitted')).toBe('not.is.true')
        expect(url.searchParams.get('week_end_date')).toMatch(/^lt\.\d{4}-\d{2}-\d{2}$/)
        count = 3
      }
      return new Response(null, { headers: { 'Content-Range': `*/${count}` } })
    }
    const { default: handler } = await import('../server/api/logbooks/summary.get')
    expect(await handler({} as H3Event)).toEqual({ total: 10, submitted: 4, late: 3, pending: 3 })
    expect(requests).toHaveLength(4)
  })

  it('returns zero counts without logbook queries when no semester is active', async () => {
    const { default: handler } = await import('../server/api/logbooks/summary.get')
    expect(await handler({} as H3Event)).toEqual({ total: 0, submitted: 0, late: 0, pending: 0 })
    expect(requests).toHaveLength(1)
  })

  it('reports database failures instead of presenting zero counts as real data', async () => {
    respond = (url) => url.pathname.endsWith('/semesters') ? json([{ id: 1 }])
      : new Response(JSON.stringify({ message: 'Database unavailable' }), { status: 500, headers: { 'Content-Type': 'application/json' } })
    const { default: handler } = await import('../server/api/logbooks/summary.get')
    await expect(handler({} as H3Event)).rejects.toMatchObject({ statusCode: 500 })
  })
})
