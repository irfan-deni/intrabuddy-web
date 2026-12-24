import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createError, type H3Event } from 'h3'

const mocks = vi.hoisted(() => ({ coordinator: vi.fn(), service: vi.fn(), param: vi.fn(), body: vi.fn(), result: vi.fn() }))
vi.mock('../server/utils/supabase-server', () => ({ serverSupabaseServiceRole: mocks.service }))

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
  vi.stubGlobal('createError', createError)
  vi.stubGlobal('requireSuperCoordinator', mocks.coordinator)
  vi.stubGlobal('getRouterParam', mocks.param)
  vi.stubGlobal('readBody', mocks.body)
  mocks.coordinator.mockResolvedValue({ id: 'coordinator' })
  mocks.param.mockReturnValue('7')
  mocks.body.mockResolvedValue({ registration_open: true })
  mocks.result.mockResolvedValue({ data: { id: 7, registration_open: true }, error: null })
})

const handler = async () => (await import('../server/api/semesters/[id]/registration.patch')).default({} as H3Event)

describe('semester registration update', () => {
  it('updates only the requested semester after Super Coordinator authorization', async () => {
    const maybeSingle = mocks.result
    const select = vi.fn(() => ({ maybeSingle }))
    const eq = vi.fn(() => ({ select }))
    const update = vi.fn(() => ({ eq }))
    const from = vi.fn(() => ({ update }))
    mocks.service.mockReturnValue({ from })

    await expect(handler()).resolves.toEqual({ id: 7, registration_open: true })
    expect(mocks.coordinator).toHaveBeenCalledOnce()
    expect(from).toHaveBeenCalledWith('semesters')
    expect(update).toHaveBeenCalledWith({ registration_open: true })
    expect(eq).toHaveBeenCalledWith('id', 7)
    expect(select).toHaveBeenCalledWith('id, registration_open')
  })

  it('rejects unauthorized users before reading or writing', async () => {
    mocks.coordinator.mockRejectedValue(createError({ statusCode: 403 }))
    await expect(handler()).rejects.toMatchObject({ statusCode: 403 })
    expect(mocks.body).not.toHaveBeenCalled()
    expect(mocks.service).not.toHaveBeenCalled()
  })

  it.each([{}, { registration_open: 'true' }, { registration_open: null }, { registration_open: false, is_active: true }, null])(
    'rejects invalid payload %j', async (body) => {
      mocks.body.mockResolvedValue(body)
      await expect(handler()).rejects.toMatchObject({ statusCode: 400 })
      expect(mocks.service).not.toHaveBeenCalled()
    }
  )

  it('returns 404 when the semester does not exist', async () => {
    mocks.result.mockResolvedValue({ data: null, error: null })
    mocks.service.mockReturnValue({ from: () => ({ update: () => ({ eq: () => ({ select: () => ({ maybeSingle: mocks.result }) }) }) }) })
    await expect(handler()).rejects.toMatchObject({ statusCode: 404 })
  })

  it('returns a conflict when the database rejects opening an ended semester', async () => {
    const message = 'Registration cannot be opened for an ended semester'
    mocks.result.mockResolvedValue({ data: null, error: { code: 'P0409', message } })
    mocks.service.mockReturnValue({ from: () => ({ update: () => ({ eq: () => ({ select: () => ({ maybeSingle: mocks.result }) }) }) }) })
    await expect(handler()).rejects.toMatchObject({ statusCode: 409, statusMessage: message })
  })

  const failUpdate = (code: string, open: { name: string } | null = null) => {
    mocks.result.mockResolvedValue({ data: null, error: { code, message: 'internal database detail' } })
    mocks.service.mockReturnValue({ from: () => ({
      update: () => ({ eq: () => ({ select: () => ({ maybeSingle: mocks.result }) }) }),
      select: () => ({ eq: () => ({ neq: () => ({ maybeSingle: async () => ({ data: open, error: null }) }) }) })
    }) })
  }

  it('names the semester that already has registration open', async () => {
    failUpdate('23505', { name: 'INTRA Session 1 2026/2027' })
    await expect(handler()).rejects.toMatchObject({
      statusCode: 409,
      statusMessage: 'Registration is already open for "INTRA Session 1 2026/2027". Close it first, because only one semester can be open at a time.'
    })
  })

  it('still explains the conflict when the open semester cannot be found', async () => {
    failUpdate('23505')
    await expect(handler()).rejects.toMatchObject({ statusCode: 409, statusMessage: expect.stringContaining('Another semester already has registration open') })
  })

  it('reports the code but not the internal detail of unexpected errors', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    failUpdate('57014')
    await expect(handler()).rejects.toMatchObject({
      statusCode: 500, statusMessage: 'Registration was not changed because of an unexpected database error (code 57014)'
    })
  })
})
