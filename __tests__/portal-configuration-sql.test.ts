import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const directory = 'supabase/migrations'

// Supabase's safeupdate rejects these at runtime, but plain PostgreSQL (used by
// test:permissions:db) accepts them, so check the latest definition directly.
describe('manage_portal_configuration', () => {
  it('has a WHERE clause on every UPDATE and DELETE', () => {
    const latest = readdirSync(directory).sort()
      .map(name => readFileSync(`${directory}/${name}`, 'utf8'))
      .filter(sql => /function public\.manage_portal_configuration\(p_action/i.test(sql))
      .at(-1)!
    const start = latest.search(/create or replace function public\.manage_portal_configuration/i)
    const body = latest.slice(start).split('$$')[1]!.replace(/--.*$/gm, '')
    const writes = body.split(';').filter(statement => /\b(update|delete from)\s+public\./i.test(statement))

    expect(writes.length).toBeGreaterThan(0)
    expect(writes.filter(statement => !/\bwhere\b/i.test(statement))).toEqual([])
  })
})
