import { test, expect, type Page } from '@playwright/test'
import { setupPage } from './helpers'

const REST = 'https://intrabuddy-test.supabase.co/rest/v1'
let popups: string[]

const open = async (page: Page, path: string) => {
  await page.goto(path)
  await page.waitForLoadState('networkidle')
}

test.beforeEach(async ({ page }) => {
  popups = []
  page.on('dialog', dialog => { popups.push(dialog.message()); return dialog.dismiss() })
  await setupPage(page)
})

test.afterEach(() => expect(popups).toEqual([]))

test('coordinators: shows why a delete or a new account was refused', async ({ page }) => {
  await page.route('**/api/coordinators', route => route.request().method() === 'GET'
    ? route.fulfill({ json: { coordinators: [{ id: 'c-2', full_name: 'Dana Lee', email: 'dana@example.com', role: 'coordinator', created_at: null, isSuperCoordinator: false }] } })
    : route.fulfill({ status: 400, json: { statusCode: 400, statusMessage: 'A valid email is required' } }))
  await page.route('**/api/coordinators/c-2', route => route.fulfill({
    status: 409, json: { statusCode: 409, statusMessage: 'Reassign students first' }
  }))
  await open(page, '/coordinators')

  const trigger = page.getByRole('table').getByRole('button', { name: 'Delete Dana Lee' })
  await trigger.click()
  const dialog = page.getByRole('dialog', { name: 'Delete Dana Lee?' })
  await dialog.getByRole('button', { name: 'Delete coordinator' }).click()
  await expect(dialog.getByRole('alert')).toHaveText('Reassign students first')
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(trigger).toBeFocused()

  await page.getByRole('button', { name: 'Add Coordinator' }).click()
  await page.locator('form input[type="text"]').fill('New Person')
  await page.locator('form input[type="email"]').fill('new@example.com')
  await page.locator('form input[type="password"]').fill('secret1')
  await page.getByRole('button', { name: 'Create Coordinator' }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'A valid email is required' })).toBeVisible()
  await expect(page.locator('form input[type="text"]')).toHaveValue('New Person')
})

test('faqs: reports refused deletes and saves instead of hiding them', async ({ page }) => {
  await page.route('**/api/faqs', route => route.fulfill({ json: {
    faqs: [{ id: 7, category_id: 3, question: 'When is the deadline?', answer: 'Soon', keywords: [], updated_at: null }],
    categories: [{ id: 3, name: 'Placement', description: null, display_order: 1 }]
  } }))
  let code = '23503'
  await page.route(`${REST}/faqs*`, route => route.request().method() === 'GET'
    ? route.fallback()
    : route.fulfill({ status: 409, json: { code, message: 'internal detail' } }))
  await page.route(`${REST}/faq_categories*`, route => route.fulfill({ status: 500, json: { code: 'XX000', message: 'internal detail' } }))
  await open(page, '/faqs')

  await page.getByRole('button', { name: 'Delete When is the deadline?' }).click()
  const article = page.getByRole('dialog', { name: 'Delete this article?' })
  await expect(article).toContainText('When is the deadline?')
  await article.getByRole('button', { name: 'Delete article' }).click()
  await expect(article.getByRole('alert')).toContainText('chatbot conversations refer to it')
  code = 'XX000'
  await article.getByRole('button', { name: 'Delete article' }).click()
  await expect(article.getByRole('alert')).toContainText('The article wasn\'t deleted')
  await article.getByRole('button', { name: 'Cancel' }).click()

  await page.getByRole('button', { name: 'New Article' }).click()
  await page.locator('form input').first().fill('Q')
  await page.locator('form textarea').fill('A')
  await page.getByRole('button', { name: 'Sync Entry' }).click()
  await expect(page.getByRole('alert')).toContainText('The article wasn\'t saved')
  await page.reload()
  await page.waitForLoadState('networkidle')

  await page.getByRole('button', { name: 'Manage', exact: true }).click()
  await page.getByPlaceholder('e.g., Placement Requirements').fill('Forms')
  await page.getByRole('button', { name: 'Add Category' }).click()
  await expect(page.getByRole('alert')).toContainText('The category wasn\'t added')

  // Opens above the category window.
  await page.getByRole('button', { name: 'Remove Placement' }).click()
  const category = page.getByRole('dialog', { name: 'Remove Placement?' })
  await category.getByRole('button', { name: 'Remove category' }).click()
  await expect(category.getByRole('alert')).toContainText('The category wasn\'t removed')
})

test('broadcasts: can\'t be dismissed mid-delete, then closes on success', async ({ page }) => {
  let deleted = false
  let release = () => {}
  const held = new Promise<void>(resolve => { release = resolve })
  await page.route('**/api/broadcasts', route => route.fulfill({
    json: deleted ? [] : [{ id: 5, title: 'Briefing', body: 'Hall A', target_roles: ['students_all'], image_paths: [], sent_at: null, coordinator_id: null }]
  }))
  await page.route('**/api/broadcasts/5', async route => {
    await held
    deleted = true
    await route.fulfill({ json: { success: true } })
  })
  await open(page, '/communications?tab=broadcasts')

  await page.getByRole('table').getByRole('button', { name: 'Delete Briefing' }).click()
  const dialog = page.getByRole('dialog', { name: 'Delete this announcement?' })
  await dialog.getByRole('button', { name: 'Delete announcement' }).click()
  await expect(dialog.getByRole('button', { name: 'Deleting...' })).toBeDisabled()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(dialog).toBeVisible()
  release()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByText('No broadcasts have been sent yet.')).toBeVisible()
})

test('individual alerts: keeps the draft when sending fails', async ({ page }) => {
  await page.route('**/api/notifications', route => route.request().method() === 'POST'
    ? route.fulfill({ status: 500, json: {} })
    : route.fallback())
  await open(page, '/communications?tab=alerts')
  await page.getByLabel('Recipient', { exact: true }).fill('Alice')
  await page.getByRole('button', { name: /^Alice Johnson/ }).click()
  await page.getByLabel('Title').fill('Reminder')
  await page.getByLabel('Message').fill('Please reply')
  await page.getByRole('button', { name: 'Send Alert' }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.getByLabel('Message')).toHaveValue('Please reply')
})

test('checklists: confirms deletes and imports, and reports export results', async ({ page }) => {
  const actions: string[] = []
  await page.route('**/api/administration/configuration', route => {
    const { action } = route.request().postDataJSON()
    actions.push(action)
    return action === 'template.import'
      ? route.fulfill({ status: 400, json: { statusCode: 400, statusMessage: 'No previous semester' } })
      : route.fulfill({ json: { success: true } })
  })
  await open(page, '/checklists')

  await page.getByRole('table').getByRole('button', { name: 'Delete Upload Resume' }).click()
  const single = page.getByRole('dialog', { name: 'Delete this requirement?' })
  await expect(single).toContainText('Upload Resume')
  await expect(single).toContainText('every student\'s checklist')
  expect(actions).toEqual([])
  await single.getByRole('button', { name: 'Delete requirement' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Template removed' })).toBeVisible()

  await page.getByRole('checkbox', { name: 'Select all visible requirements' }).check()
  await page.getByRole('button', { name: 'Delete selected (2)' }).click()
  await page.getByRole('dialog', { name: 'Delete 2 requirements?' }).getByRole('button', { name: 'Delete selected' }).click()
  await expect(page.getByRole('status').filter({ hasText: '2 requirement(s) removed' })).toBeVisible()
  expect(actions).toEqual(['template.delete', 'template.delete', 'template.delete'])

  await page.getByRole('button', { name: 'Import Template' }).click()
  const importing = page.getByRole('dialog', { name: 'Import requirements?' })
  await importing.getByRole('button', { name: 'Import', exact: true }).click()
  await expect(importing.getByRole('alert')).toHaveText('No previous semester')
  await importing.getByRole('button', { name: 'Cancel' }).click()

  await page.getByRole('tab', { name: 'Student Progress' }).click()
  const exportReport = page.getByRole('button', { name: /^Export Non-Compliance/ })
  await exportReport.click()
  await expect(page.getByRole('status').filter({ hasText: 'No students are enrolled' })).toBeVisible()

  // A failed query must not be reported as full compliance.
  await page.route(`${REST}/student_semesters*`, route => route.fulfill({ json: [{ student_id: 'student-1' }] }))
  await page.route(`${REST}/checklist_templates*`, route => route.fulfill({ status: 403, json: { message: 'denied' } }))
  await exportReport.click()
  await expect(page.getByText('The report wasn\'t created')).toBeVisible()
  await expect(page.getByText('All students are compliant')).toHaveCount(0)
})

test('student profile: keeps failed overrides and alerts open with the reason', async ({ page }) => {
  let fail = true
  await page.route('**/api/students/student-1/checklists/*', route => route.fulfill({
    status: 409, json: { statusCode: 409, statusMessage: 'Record changed' }
  }))
  await page.route('**/api/students/student-1/applications/*', route => route.fulfill({
    status: 409, json: { statusCode: 409, statusMessage: 'Application changed' }
  }))
  await page.route('**/api/notifications', route => route.request().method() !== 'POST' ? route.fallback()
    : fail ? route.abort() : route.fulfill({ json: { success: true } }))
  await open(page, '/student?id=student-1')

  await page.getByRole('button', { name: 'Correct Upload Resume' }).click()
  const reason = page.getByLabel('Revert Reason')
  await reason.fill('Wrong file')
  await page.getByRole('button', { name: 'Confirm Override' }).click()
  await expect(page.getByRole('alert')).toHaveText('Record changed')
  await expect(reason).toHaveValue('Wrong file')
  const reloaded = page.waitForRequest('**/api/students/student-1/management*')
  await page.getByRole('button', { name: 'Cancel' }).click()
  await reloaded

  await page.getByRole('button', { name: 'Correct application for Tech Corp' }).click()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.getByLabel('Override Reason').fill('Withdrawn')
  await page.getByRole('button', { name: 'Confirm Override' }).click()
  await expect(page.getByRole('alert')).toHaveText('Application changed')
  await page.getByRole('button', { name: 'Cancel' }).click()

  await page.getByRole('button', { name: 'Send Alert' }).click()
  const form = page.locator('form')
  await form.locator('input').fill('Reminder')
  await form.locator('textarea').fill('Please reply')
  await form.getByRole('button', { name: 'Send Alert' }).click()
  await expect(page.getByRole('alert')).toContainText('The alert wasn\'t sent')
  fail = false
  await form.getByRole('button', { name: 'Send Alert' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Alert sent to Alice Johnson.' })).toBeVisible()
})

test('students: mobile actions are labelled and large enough to tap', async ({ page }) => {
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 })
    await open(page, '/students')
    for (const name of ['View Alice Johnson', 'Edit Alice Johnson', 'Delete Alice Johnson']) {
      const box = await page.getByRole('button', { name }).boundingBox()
      expect(box!.height).toBeGreaterThanOrEqual(44)
      expect(box!.width).toBeGreaterThanOrEqual(44)
      expect(box!.x + box!.width).toBeLessThanOrEqual(width)
    }
  }
  await page.getByRole('button', { name: 'Delete Alice Johnson' }).click()
  const dialog = page.getByRole('dialog', { name: 'Delete Alice Johnson?' })
  await expect(dialog).toBeInViewport({ ratio: 1 })
  await expect(page).toHaveURL(/\/students$/)
  await page.screenshot({ path: test.info().outputPath('mobile-delete.png') })
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await page.screenshot({ path: test.info().outputPath('mobile-cards.png') })
})
