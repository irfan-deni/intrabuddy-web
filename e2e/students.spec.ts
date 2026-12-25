import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { setupPage } from './helpers'

test.describe('Students Directory', () => {
  test.beforeEach(async ({ page }) => {
    await setupPage(page)
    await page.goto('/students')
    await page.waitForLoadState('networkidle')
  })

  test('renders student directory page', async ({ page }) => {
    await expect(page.locator('h1').first()).toContainText('Student Directory')
    await expect(page.getByRole('searchbox', { name: 'Search students' })).toBeVisible()
  })

  test('names the student before deleting and keeps the dialog open on failure', async ({ page }) => {
    const deleted: string[] = []
    let fail = true
    await page.route('**/api/students/student-1', route => {
      if (route.request().method() !== 'DELETE') return route.fallback()
      deleted.push(route.request().url())
      return fail
        ? route.fulfill({ status: 404, json: { statusCode: 404, statusMessage: 'Student not found' } })
        : route.fulfill({ json: { success: true } })
    })
    const openDialog = page.getByRole('row', { name: /Alice Johnson/ }).getByRole('button', { name: 'Delete student' })
    const dialog = page.getByRole('dialog', { name: 'Delete Alice Johnson?' })

    await openDialog.click()
    await expect(dialog).toContainText('MATRIC001')
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    expect(deleted).toHaveLength(0)

    await openDialog.click()
    await dialog.getByRole('button', { name: 'Delete student' }).click()
    await expect(dialog.getByRole('alert')).toHaveText('Student not found')

    fail = false
    await dialog.getByRole('button', { name: 'Delete student' }).click()
    await expect(dialog).toHaveCount(0)
    expect(deleted).toHaveLength(2)
  })

  test('shows a save failure in the form and keeps what was typed', async ({ page }) => {
    const popups: string[] = []
    page.on('dialog', dialog => { popups.push(dialog.message()); return dialog.dismiss() })
    await page.route('**/api/students/student-1', route => route.request().method() === 'PUT'
      ? route.fulfill({ status: 400, json: { statusCode: 400, statusMessage: 'Invalid profile field', stack: ['internal'] } })
      : route.fallback())

    await page.getByRole('row', { name: /Alice Johnson/ }).getByRole('button', { name: 'Edit student' }).click()
    await page.locator('input[type="email"]').fill('alice@example.com')
    const reason = page.getByLabel('Correction reason')
    await reason.fill('Fix email')
    await page.getByRole('button', { name: 'Confirm Enrollment' }).click()
    await expect(page.getByRole('alert').filter({ hasText: 'Invalid profile field' })).toHaveText('Invalid profile field')
    await expect(reason).toHaveValue('Fix email')
    expect(popups).toEqual([])
  })

  test('shows a failed load as an error and never keeps rows from other filters', async ({ page }) => {
    await page.route('**/api/students?duration=24', route => route.fulfill({
      status: 403, json: { statusCode: 403, statusMessage: 'Forbidden' }
    }))
    await page.getByRole('combobox', { name: 'Filter by INTRA duration' }).selectOption('24')
    const alert = page.getByRole('alert').filter({ hasText: 'Couldn\'t load students' })
    await expect(alert).toContainText('We couldn\'t verify your access')
    await expect(page.getByText('Alice Johnson')).toHaveCount(0)
    await expect(page.getByText('No matching records found')).toHaveCount(0)

    await page.unroute('**/api/students?duration=24')
    await alert.getByRole('button', { name: 'Try again' }).click()
    await expect(page.getByRole('table').getByText('Alice Johnson')).toBeVisible()
    await expect(alert).toHaveCount(0)
  })

  test('separates directory actions from filters and wraps filters on mobile', async ({ page }) => {
    const main = page.getByRole('main')
    const header = main.locator('header').first()
    const filters = main.getByRole('group', { name: 'Student directory filters' })
    const search = filters.getByRole('searchbox', { name: 'Search students' })
    const semester = filters.getByRole('combobox', { name: 'Filter by semester' })
    const status = filters.getByRole('combobox', { name: 'Filter by placement status' })
    const refresh = header.getByRole('button', { name: 'Refresh', exact: true })

    await page.setViewportSize({ width: 1469, height: 843 })
    await expect(header.getByRole('button', { name: 'Export PDF' })).toBeVisible()
    await expect(filters.getByRole('checkbox')).toHaveCount(0)
    await expect(filters.getByRole('button', { name: 'Clear incomplete checklists filter' })).toHaveCount(0)
    await expect.poll(async () => {
      const [action, query, term, placement] = await Promise.all(
        [refresh, search, semester, status].map(control => control.boundingBox())
      )
      return !!(action && query && term && placement &&
        action.y + action.height < query.y && query.y === term.y && term.y === placement.y &&
        query.width > placement.width)
    }).toBe(true)

    await page.setViewportSize({ width: 390, height: 843 })
    await expect.poll(async () => {
      const [query, term] = await Promise.all([search.boundingBox(), semester.boundingBox()])
      return !!(query && term && query.y + query.height < term.y && query.width === term.width)
    }).toBe(true)
  })

  test('displays student list', async ({ page }) => {
    await expect(page.getByRole('table').getByText('Alice Johnson')).toBeVisible()
    await expect(page.getByRole('table').getByText('Bob Smith')).toBeVisible()
    await expect(page.getByRole('table').getByText('Charlie Brown')).toBeVisible()
  })

  test('shows programme and semester registration without treating missing status as No', async ({ page }) => {
    const table = page.getByRole('table')
    const alice = table.getByRole('row', { name: /Alice Johnson/ })
    await expect(table.getByRole('columnheader', { name: 'Student' })).toBeVisible()
    await expect(table.getByRole('columnheader', { name: 'Registration' })).toBeVisible()
    await expect(alice.getByText('A01 · DIT', { exact: true })).toBeVisible()
    await expect(alice.getByRole('cell', { name: 'Registered', exact: true })).toBeVisible()
    await expect(table.getByRole('row', { name: /Bob Smith/ }).getByRole('cell', { name: 'Not registered', exact: true })).toBeVisible()
    const charlie = table.getByRole('row', { name: /Charlie Brown/ })
    await expect(charlie.getByRole('cell', { name: 'Not recorded', exact: true })).toBeVisible()
    await expect(charlie.getByText('Programme not set', { exact: true })).toBeVisible()

    await page.getByRole('combobox', { name: 'Filter by semester' }).selectOption('all')
    await expect(alice.getByRole('cell', { name: 'Select a semester', exact: true })).toBeVisible()
    await page.setViewportSize({ width: 390, height: 843 })
    await expect(page.getByText('A01 · DIT', { exact: true }).filter({ visible: true })).toBeVisible()
  })

  test('can search students by name', async ({ page }) => {
    await page.fill('input[placeholder*="Search by name"]', 'Alice')
    await expect(page.getByRole('table').getByText('Alice Johnson')).toBeVisible()
    await expect(page.getByRole('table').getByText('Bob Smith')).toHaveCount(0)
  })

  test('can search students by matric number', async ({ page }) => {
    await page.fill('input[placeholder*="Search by name"]', 'MATRIC002')
    await expect(page.getByRole('table').getByText('Bob Smith')).toBeVisible()
    await expect(page.getByRole('table').getByText('Alice Johnson')).toHaveCount(0)
  })

  test('can filter by placement status', async ({ page }) => {
    const filter = page.getByRole('combobox').filter({ has: page.locator('option[value="Accepted"]') })
    await filter.selectOption('Accepted')
    await expect(page.getByRole('table').getByText('Alice Johnson')).toBeVisible()
    await expect(page.getByRole('table').getByText('Bob Smith')).toHaveCount(0)
  })

  test('shows empty state when no match', async ({ page }) => {
    await page.fill('input[placeholder*="Search by name"]', 'NonExistent')
    await expect(page.getByRole('cell', { name: 'No matching records found' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Export CSV' })).toBeDisabled()
  })

  test('downloads only students matching both search and placement filters', async ({ page }) => {
    await page.getByRole('searchbox', { name: 'Search students' }).fill('li')
    await page.getByRole('combobox', { name: 'Filter by placement status' }).selectOption('in-progress')
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Export CSV' }).click()
    ])

    expect(download.suggestedFilename()).toBe('INTRA_Student_Directory_Report.csv')
    expect(await readFile(await download.path(), 'utf8')).toBe(
      '\uFEFF"Student Name","Matric Number","Placement Status","Milestone Progress","Document Count"\r\n' +
      '"Charlie Brown","MATRIC003","In Progress (Searching)","60%","2"\r\n'
    )
  })

  test('opens the selected student profile on click', async ({ page }) => {
    await page.getByRole('table').getByText('Alice Johnson').click()
    await expect(page).toHaveURL(/\/student\?id=student-1/)
    await expect(page.getByRole('heading', { level: 1, name: 'Alice Johnson' })).toBeVisible()
  })

  test('opens the correct profile for a different student', async ({ page }) => {
    await page.getByRole('table').getByText('Bob Smith').click()
    await expect(page).toHaveURL(/\/student\?id=student-2/)
    await expect(page.getByRole('heading', { level: 1, name: 'Bob Smith' })).toBeVisible()
  })

  test('returns to the directory from the profile', async ({ page }) => {
    await page.getByRole('table').getByText('Alice Johnson').click()
    await expect(page.getByRole('heading', { level: 1, name: 'Alice Johnson' })).toBeVisible()
    await page.getByRole('link', { name: 'Back to students' }).click()
    await expect(page).toHaveURL(/\/students$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Student Directory' })).toBeVisible()
  })
})
