import type { Database } from '~/types/supabase'
import { serverSupabaseClient } from '~~/server/utils/supabase-server'

export default defineEventHandler(async (event) => {
  await requireCoordinator(event)
  const supabase = serverSupabaseClient<Database>(event)
  const { data, error } = await supabase
    .from('academic_programmes')
    .select('id, institute, programme_code, programme_short_name, level_of_study, intra_duration_weeks, is_active')
    .eq('is_active', true)
    .order('programme_short_name', { ascending: true })
    .order('programme_code', { ascending: true })

  if (error) {
    console.error('[Programmes API Error]:', error)
    throw createError({ statusCode: 500, statusMessage: 'Failed to load programmes' })
  }

  return { programmes: data || [] }
})
