/** Locale-owned mail page labels. */
export const en = {
  'title': 'Outgoing mail',
  'description': 'Connect an SMTP account, choose recipients and send mail independently of continuous tasks.',
  'requestFailed': 'Mail request failed. Refresh and try again.',
  'refresh': 'Refresh',
  'host': 'SMTP host',
  'port': 'Port',
  'security': 'Encryption',
  'username': 'Username',
  'from': 'From address',
  'password': 'App password',
  'connect': 'Connect',
  'to': 'Recipients (separate with commas)',
  'reports': 'Report completion, failure and requests for attention',
  'save': 'Save recipients and reports',
  'disconnect': 'Disconnect and delete saved account',
  'subject': 'Subject',
  'message': 'Message',
  'send': 'Send message',
  'pending': 'Working…',
  'sent': 'Message sent.',
  'failed': 'Mail failed. Check delivery and account settings before retrying.',
  'privacy': 'SMTP credentials and recipient preferences stay with your configured credential provider, without entering model prompts or Session history. Reports are off by default and contain status and round counts, without objectives, conversation text, files or error details. Delivery goes through your SMTP provider to your chosen recipients. Disconnect deletes the saved record and cancels queued delivery; an accepted email cannot be recalled. This panel does not synchronize an inbox.',
} as const

/** Mail page key set. */
export type MailKey = keyof typeof en

/** English copy for the zh locale. */
export const zh = { ...en } satisfies Record<MailKey, string>

/** English copy for the ja locale. */
export const ja = { ...en } satisfies Record<MailKey, string>

/** English copy for the es locale. */
export const es = { ...en } satisfies Record<MailKey, string>

/** English copy for the fr locale. */
export const fr = { ...en } satisfies Record<MailKey, string>

/** English copy for the de locale. */
export const de = { ...en } satisfies Record<MailKey, string>

/** English copy for the ru locale. */
export const ru = { ...en } satisfies Record<MailKey, string>

/** English copy for the pt locale. */
export const pt = { ...en } satisfies Record<MailKey, string>
