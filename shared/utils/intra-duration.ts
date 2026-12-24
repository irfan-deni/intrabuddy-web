export const INTRA_DURATION_WEEKS = [18, 24] as const

export type IntraDurationWeeks = typeof INTRA_DURATION_WEEKS[number]

export function isIntraDurationWeeks(value: unknown): value is IntraDurationWeeks {
  return value === 18 || value === 24
}

export function formatIntraDurationLabel(value: number | null | undefined): string {
  if (value === 18 || value === 24) return `${value} weeks`
  return 'Programme not set'
}

export function addDaysIso(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`)
  if (!Number.isFinite(date.getTime())) return isoDate
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export function intraEndDate(startDate: string | null | undefined, durationWeeks: number | null | undefined): string | null {
  if (!startDate || !isIntraDurationWeeks(durationWeeks)) return null
  return addDaysIso(startDate, durationWeeks * 7)
}
