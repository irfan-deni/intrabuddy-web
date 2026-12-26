export type ReportStudent = {
  full_name: string
  student_id: string | null
  placementStatus: string
}

export type ReportLogbook = {
  studentName: string
  studentMatric: string
  weekNumber: number
  weekEndDate: string
  statusLabel: string
}

export function buildSemesterReport(students: ReportStudent[], logbooks: ReportLogbook[]) {
  const unplaced = students.filter(student => student.placementStatus !== 'Accepted')
    .sort((a, b) => a.full_name.localeCompare(b.full_name))
  const records = [...logbooks].sort((a, b) =>
    a.studentName.localeCompare(b.studentName) || a.studentMatric.localeCompare(b.studentMatric) || a.weekNumber - b.weekNumber
  )
  const submitted = records.filter(record => record.statusLabel === 'Submitted').length
  const overdue = records.filter(record => record.statusLabel === 'Late')
  const pending = records.length - submitted - overdue.length
  const placed = students.length - unplaced.length

  return {
    unplaced, records, overdue,
    metrics: [
      ['Enrolled students', String(students.length)],
      ['Confirmed placements', String(placed)],
      ['Unplaced', String(unplaced.length)],
      ['Placement rate', students.length ? `${Math.round(placed / students.length * 100)}%` : 'N/A'],
      ['Tracked logbooks', String(records.length)],
      ['Submitted', String(submitted)],
      ['Overdue', String(overdue.length)],
      ['Pending', String(pending)],
      ['Logbook submission rate', records.length ? `${Math.round(submitted / records.length * 100)}%` : 'N/A']
    ]
  }
}

export function semesterReportRows(semester: string, students: ReportStudent[], logbooks: ReportLogbook[]): string[][] {
  const report = buildSemesterReport(students, logbooks)
  const section = (title: string, headers: string[], rows: string[][], empty: string) =>
    [[], [title], headers, ...(rows.length ? rows : [[empty]])]
  const logbookRow = (record: ReportLogbook) => [
    record.studentName || 'Unknown', record.studentMatric || 'N/A', `Week ${record.weekNumber}`,
    record.weekEndDate || 'N/A', record.statusLabel === 'Late' ? 'Overdue' : record.statusLabel
  ]
  const logbookHeaders = ['Student', 'ID', 'Week', 'Week end', 'Status']

  return [
    ['INTRA Buddy - Semester Report'],
    ['Active semester', semester],
    ['Generated', new Date().toLocaleString()],
    ...section('Semester overview', ['Metric', 'Value'], report.metrics, 'No data'),
    ...section('Unplaced students', ['Student', 'ID', 'Status'], report.unplaced.map(student => [
      student.full_name || 'Unknown', student.student_id || 'N/A', student.placementStatus || 'Unknown'
    ]), 'No unplaced students'),
    ...section('Overdue logbooks', logbookHeaders, report.overdue.map(logbookRow), 'No overdue logbooks'),
    ...section('All tracked logbooks', logbookHeaders, report.records.map(logbookRow), 'No logbook records'),
    ...section('Metric definitions', ['Metric', 'Definition'], [
      ['Placement', 'Students with an accepted application, divided by enrolled students.'],
      ['Logbook submission rate', 'Submitted records divided by all tracked logbook records for the active semester.'],
      ['Overdue', 'Not submitted and week end date is before the current UTC date.'],
      ['Pending', 'Not submitted and not overdue.']
    ], '')
  ]
}
