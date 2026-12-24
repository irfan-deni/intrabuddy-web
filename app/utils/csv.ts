export function serializeCsv(rows: readonly (readonly string[])[]): string {
  const escapeCell = (value: string) => {
    // Quoting alone does not stop spreadsheets from interpreting cells as formulas.
    const safe = /^(?:[\t\r\n]|\s*[=+\-@＝＋－＠])/u.test(value) ? `'${value}` : value
    return `"${safe.replace(/"/g, '""')}"`
  }

  // The UTF-8 BOM helps Excel detect the encoding when opening the file directly.
  return '\uFEFF' + rows.map(row => row.map(escapeCell).join(',')).join('\r\n') + '\r\n'
}
