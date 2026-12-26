export type Confirmation = {
  title: string
  /** Identifies the affected record when the title alone doesn't. */
  detail?: string
  message: string
  confirmLabel: string
  busyLabel: string
  danger?: boolean
  /** Shown when the action fails without a message from the API. */
  errorFallback: string
  /** Runs on confirm. If it throws, the dialog stays open and shows the error. */
  action: () => Promise<void>
}
