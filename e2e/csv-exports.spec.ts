import { readFile } from 'node:fs/promises'
import { test, expect, type Page } from '@playwright/test'
import { MOCK_BROADCASTS } from './fixtures/data'
import { setupPage } from './helpers'

// The first page load can wait on the dev server compiling the route.
const PAGE_READY = { timeout: 20_000 }

const exportCsv = async (page: Page, button: string) => {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: button }).click()
  ])
  return { name: download.suggestedFilename(), text: await readFile(await download.path(), 'utf8') }
}

test('exports the broadcast history', async ({ page }) => {
  await setupPage(page)
  await page.route('**/api/broadcasts', route => route.fulfill({ json: MOCK_BROADCASTS }))
  await page.goto('/communications?tab=broadcasts')
  await expect(page.getByText('Mandatory Briefing').filter({ visible: true }).first()).toBeVisible(PAGE_READY)
  const { name, text } = await exportCsv(page, 'Export CSV')
  expect(name).toBe('Broadcast_Audit_Trail.csv')
  expect(text).toContain('"Date Sent","Message Title","Target Cohort / Segment","Sent By"\r\n')
  expect(text).toContain('"Mandatory Briefing"')
})

test('exports only students with missing requirements', async ({ page }) => {
  await setupPage(page)
  await page.route('**/rest/v1/student_semesters*', route => route.fulfill({ json: [{ student_id: 'student-1' }] }))
  await page.goto('/checklists')
  await page.getByRole('tab', { name: 'Student Progress' }).click()
  const { name, text } = await exportCsv(page, 'Export Non-Compliance CSV')
  expect(name).toBe('Cohort_Readiness_Report.csv')
  expect(text).toContain('"Student Name","ID","Missing Milestones","Status"\r\n')
  expect(text).toMatch(/"Alice Johnson","[^"]+","Submit Insurance Form","Non-Compliant"\r\n/)
})

test('exports every section of a student profile', async ({ page }) => {
  await setupPage(page)
  await page.goto('/student?id=student-1')
  await expect(page.getByRole('button', { name: 'Export CSV' })).toBeEnabled(PAGE_READY)
  const { name, text } = await exportCsv(page, 'Export CSV')
  expect(name).toBe('Alice_Johnson_Profile.csv')
  expect(text).toContain('"Name","Alice Johnson"\r\n')
  expect(text).toContain('\r\n\r\n"Applications / Company","Position","Status","Applied"\r\n')
  expect(text).toContain('"Tech Corp","Software Engineer Intern","Accepted","2026-03-15"\r\n')
  expect(text).toContain('"Readiness Checklist / Item","Status"\r\n')
  expect(text).toMatch(/"Week 1","\d{4}-\d{2}-\d{2}","Submitted","Not reviewed"\r\n/)
  expect(text).toContain('"Student Documents","Uploaded"\r\n"Resume.pdf",')
})
