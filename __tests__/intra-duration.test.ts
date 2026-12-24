import { describe, expect, it } from 'vitest'
import { addDaysIso, formatIntraDurationLabel, intraEndDate, isIntraDurationWeeks } from '../shared/utils/intra-duration'

describe('INTRA duration helpers', () => {
  it('accepts only 18 and 24 weeks as valid modes', () => {
    expect([18, 24].every(isIntraDurationWeeks)).toBe(true)
    expect([null, undefined, 14, 15, 0, '18', 18.5].some(isIntraDurationWeeks)).toBe(false)
  })

  it('formats active modes and unset programmes', () => {
    expect(formatIntraDurationLabel(18)).toBe('18 weeks')
    expect(formatIntraDurationLabel(24)).toBe('24 weeks')
    expect(formatIntraDurationLabel(null)).toBe('Programme not set')
    expect(formatIntraDurationLabel(15)).toBe('Programme not set')
  })

  it('derives week dates from the shared semester start date', () => {
    expect(addDaysIso('2027-03-01', 7)).toBe('2027-03-08')
    expect(addDaysIso('2027-03-01', 18 * 7)).toBe('2027-07-05')
    expect(addDaysIso('2027-03-01', 24 * 7)).toBe('2027-08-16')
    expect(addDaysIso('2026-11-01', 18 * 7)).toBe('2027-03-07')
  })

  it('derives both mode end dates from one intake start date', () => {
    expect(intraEndDate('2027-03-01', 18)).toBe('2027-07-05')
    expect(intraEndDate('2027-03-01', 24)).toBe('2027-08-16')
    expect(intraEndDate('2027-03-01', null)).toBe(null)
    expect(intraEndDate(null, 18)).toBe(null)
  })
})
