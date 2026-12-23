/** SMTP account and outgoing-mail request data; credentials stay outside Session history. */
export interface MailAccount {
  host: string
  port: number
  security: 'tls' | 'starttls'
  username: string
  password: string
  from: string
}

/** Recipient and automatic-report preferences, disabled until explicitly configured. */
export interface MailPreferences {
  to: string[]
  reports: boolean
}

/** Plain-text outgoing message, sent only by an explicit user action. */
export interface MailMessage {
  to: string[]
  subject: string
  text: string
}

/** Account presence and delivery status without the saved password. */
export interface MailState {
  account: Omit<MailAccount, 'password'> | null
  preferences: MailPreferences
  lastDelivery: 'none' | 'sent' | 'failed'
}

/** Validated payload owned by the task-mail credential record. */
export interface MailRecord {
  version: 1
  account: MailAccount
  preferences: MailPreferences
}


declare module '@deepseek-ai/dsh-typert-protocol' {
  interface RemoteErrorDetailsMap {
    /** A non-owner Remote caller cannot use the outgoing mailbox. */
    'task-mail/owner-required': Record<string, never>
    /** The submitted SMTP account failed validation. */
    'task-mail/invalid-account': Record<string, never>
    /** Recipients or the report preference failed validation. */
    'task-mail/invalid-recipients': Record<string, never>
    /** An outgoing message failed validation. */
    'task-mail/invalid-message': Record<string, never>
    /** The saved credential payload cannot be used. */
    'task-mail/invalid-record': Record<string, never>
    /** No outgoing account is connected. */
    'task-mail/not-connected': Record<string, never>
    /** The account changed during an operation. */
    'task-mail/changed': Record<string, never>
    /** The SMTP provider refused one or more recipients. */
    'task-mail/recipients-refused': Record<string, never>
    /** SMTP authentication or delivery did not complete. */
    'task-mail/delivery-failed': Record<string, never>
  }
}
