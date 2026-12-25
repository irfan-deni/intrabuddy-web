import { describe, expect, it } from 'vitest'
import { requestErrorMessage } from '../app/utils/request-error'

const fallback = 'Try again.'

describe('requestErrorMessage', () => {
  it('shows the reason given by the API', () => {
    const statusMessage = 'No semester is open for registration'
    expect(requestErrorMessage({ statusCode: 409, data: { statusCode: 409, statusMessage } }, fallback)).toBe(statusMessage)
  })

  it('explains a bare Forbidden and an expired session', () => {
    expect(requestErrorMessage({ data: { statusCode: 403, statusMessage: 'Forbidden' } }, fallback)).toContain('couldn\'t verify your access')
    expect(requestErrorMessage({ statusCode: 401, statusMessage: 'Invalid or expired session' }, fallback)).toContain('session has expired')
  })

  it('keeps a specific permission message', () => {
    const statusMessage = 'Super coordinator access required'
    expect(requestErrorMessage({ data: { statusCode: 403, statusMessage } }, fallback)).toBe(statusMessage)
  })

  it('never shows technical request details', () => {
    expect(requestErrorMessage(new Error('[GET] "/api/students": <no response> Failed to fetch'), fallback)).toBe(fallback)
    expect(requestErrorMessage(undefined, fallback)).toBe(fallback)
  })
})
