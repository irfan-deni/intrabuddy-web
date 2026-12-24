import { describe, expect, it, vi } from 'vitest'
import { getSemesterCounts, getSemesterDeletionRule, type SemesterCounts } from '../server/utils/semester-management'

const counts = (overrides: Partial<SemesterCounts> = {}): SemesterCounts => ({
  students: 0,
  students18Weeks: 0,
  students24Weeks: 0,
  studentsUnsetDuration: 0,
  templates: 0,
  logbooks: 0,
  applications: 0,
  audits: 0,
  ...overrides
})

type Filter = { kind: 'eq' | 'is'; column: string; value: unknown }
type QueryResult = { count: number | null; error: unknown }

const createDb = (handle: (table: string, filters: Filter[]) => QueryResult | Promise<QueryResult>) => {
  const calls: Array<{ table: string; filters: Filter[] }> = []
  const from = vi.fn((table: string) => {
    const filters: Filter[] = []
    const call = { table, filters }
    calls.push(call)
    const query: any = {
      select: vi.fn(() => query),
      eq: vi.fn((column: string, value: unknown) => { filters.push({ kind: 'eq', column, value }); return query }),
      is: vi.fn((column: string, value: unknown) => { filters.push({ kind: 'is', column, value }); return query }),
      then: (onFulfilled: any, onRejected: any) => Promise.resolve(handle(table, filters)).then(onFulfilled, onRejected)
    }
    return query
  })
  return { db: { from } as unknown as Parameters<typeof getSemesterCounts>[0], calls }
}

const semester = (isActive = false) => ({ id: 1, name: 'Test Semester', is_active: isActive })

describe('semester deletion rule', () => {
  it('blocks the active semester', () => {
    expect(getSemesterDeletionRule(semester(true), counts({ students: 5 }))).toEqual({
      allowed: false,
      message: 'Active semester cannot be deleted. Activate another semester first.'
    })
  })

  it('blocks a semester with enrolled students', () => {
    const rule = getSemesterDeletionRule(semester(), counts({ students: 2 }))
    expect(rule.allowed).toBe(false)
    expect(rule.message).toContain('2 students')
  })

  it('blocks a semester with logbook entries', () => {
    const rule = getSemesterDeletionRule(semester(), counts({ logbooks: 1 }))
    expect(rule.allowed).toBe(false)
    expect(rule.message).toContain('1 logbook entry')
  })

  it('blocks a semester with applications', () => {
    const rule = getSemesterDeletionRule(semester(), counts({ applications: 3 }))
    expect(rule.allowed).toBe(false)
    expect(rule.message).toContain('3 applications')
  })

  it('combines multiple history counts into one message', () => {
    const rule = getSemesterDeletionRule(semester(), counts({ students: 2, logbooks: 5, applications: 1 }))
    expect(rule.allowed).toBe(false)
    expect(rule.message).toContain('2 students, 5 logbook entries and 1 application')
  })

  it('blocks a semester with audit history', () => {
    expect(getSemesterDeletionRule(semester(), counts({ audits: 1 })).allowed).toBe(false)
    expect(getSemesterDeletionRule(semester(), counts({ audits: 1 })).message).toContain('historical management records')
  })

  it('allows an empty semester', () => {
    expect(getSemesterDeletionRule(semester(), counts())).toEqual({ allowed: true, message: null })
  })

  it('allows a semester that only has checklist templates', () => {
    expect(getSemesterDeletionRule(semester(), counts({ templates: 4 }))).toEqual({ allowed: true, message: null })
  })
})

describe('semester counts', () => {
  it('counts every related table for the requested semester', async () => {
    const { db, calls } = createDb(() => ({ count: 0, error: null }))

    const result = await getSemesterCounts(db, 7)

    expect(calls.map(({ table }) => table)).toEqual([
      'student_semesters',
      'student_semesters',
      'student_semesters',
      'student_semesters',
      'checklist_templates',
      'weekly_logbook_tracking',
      'job_applications',
      'student_management_audit'
    ])
    expect(calls.every(({ filters }) => filters.some(filter => filter.kind === 'eq' && filter.column === 'semester_id' && filter.value === 7))).toBe(true)
    expect(result).toEqual(counts())
  })

  it('counts 18-week, 24-week, and unset enrollments separately', async () => {
    const { db, calls } = createDb((table, filters) => {
      const duration = filters.find(filter => filter.column === 'duration_weeks')
      if (!duration) return { count: table === 'student_semesters' ? 12 : 0, error: null }
      if (duration.kind === 'is') return { count: 3, error: null }
      return { count: duration.value === 18 ? 7 : 2, error: null }
    })

    const result = await getSemesterCounts(db, 7)

    expect(calls.slice(1, 4).map(({ filters }) => filters.find(filter => filter.column === 'duration_weeks'))).toEqual([
      { kind: 'eq', column: 'duration_weeks', value: 18 },
      { kind: 'eq', column: 'duration_weeks', value: 24 },
      { kind: 'is', column: 'duration_weeks', value: null }
    ])
    expect(result).toEqual(counts({
      students: 12,
      students18Weeks: 7,
      students24Weeks: 2,
      studentsUnsetDuration: 3
    }))
  })

  it('propagates database errors', async () => {
    const error = { code: 'XX000', message: 'count failed' }
    const { db } = createDb(() => ({ count: null, error }))

    await expect(getSemesterCounts(db, 7)).rejects.toMatchObject(error)
  })
})
