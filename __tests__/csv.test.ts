import { describe, expect, it } from 'vitest'
import { serializeCsv } from '../app/utils/csv'

describe('serializeCsv', () => {
  it('preserves Unicode, commas, quotes, newlines, and leading zeroes', () => {
    expect(serializeCsv([
      ['Name', 'Matric Number', 'Note'],
      ['Éva, "Evie"', '00123', 'First line\nSecond line']
    ])).toBe('\uFEFF"Name","Matric Number","Note"\r\n"Éva, ""Evie""","00123","First line\nSecond line"\r\n')
  })

  it.each(['=1+1', ' +1', '-1', '@SUM(1)', '\ttext', '\rtext', '\ntext', '＝1+1'])(
    'exports %j as text rather than a spreadsheet formula',
    value => {
      expect(serializeCsv([[value]])).toBe(`\uFEFF"'${value}"\r\n`)
    }
  )
})
