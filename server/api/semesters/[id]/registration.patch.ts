import type { Database } from '~/types/supabase'
import { serverSupabaseServiceRole } from '~~/server/utils/supabase-server'
import { positiveId } from '~~/server/utils/validation'

export default defineEventHandler(async (event) => {
  await requireSuperCoordinator(event)

  const semesterId = positiveId(getRouterParam(event, 'id'), 'semester ID')
  const body = await readBody(event)
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
    Object.keys(body).length !== 1 || typeof body.registration_open !== 'boolean') {
    throw createError({ statusCode: 400, statusMessage: 'registration_open must be a boolean' })
  }

  const db = serverSupabaseServiceRole<Database>(event)
  const { data, error } = await db
    .from('semesters')
    .update({ registration_open: body.registration_open })
    .eq('id', semesterId)
    .select('id, registration_open')
    .maybeSingle()

  if (error) {
    if (error.code === 'P0409') {
      throw createError({ statusCode: 409, statusMessage: error.message })
    }
    // semesters_one_open_registration allows only one open semester at a time.
    if (error.code === '23505') {
      const { data: open } = await db.from('semesters').select('name').eq('registration_open', true).neq('id', semesterId).maybeSingle()
      throw createError({
        statusCode: 409,
        statusMessage: open
          ? `Registration is already open for "${open.name}". Close it first, because only one semester can be open at a time.`
          : 'Another semester already has registration open. Close it first, because only one semester can be open at a time.'
      })
    }
    console.error('[Semester Registration Error]:', error)
    throw createError({ statusCode: 500, statusMessage: `Registration was not changed because of an unexpected database error (code ${error.code || 'unknown'})` })
  }
  if (!data) throw createError({ statusCode: 404, statusMessage: 'Semester not found' })
  return data
})
