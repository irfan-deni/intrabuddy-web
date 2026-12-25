type RequestError = {
  statusCode?: number
  statusMessage?: string
  data?: { statusCode?: number; statusMessage?: string }
}

/** Turns a failed API request into a sentence that is safe to show to coordinators. */
export const requestErrorMessage = (error: unknown, fallback: string): string => {
  const { statusCode, statusMessage, data } = (error || {}) as RequestError
  const status = data?.statusCode ?? statusCode
  const message = data?.statusMessage || statusMessage

  if (status === 401) return 'Your session has expired. Log in again to continue.'
  // The API uses a bare "Forbidden" when it can't verify the account's role.
  if (status === 403 && (!message || message === 'Forbidden')) {
    return 'We couldn\'t verify your access. Log out and back in, or contact your administrator.'
  }
  return message || fallback
}
