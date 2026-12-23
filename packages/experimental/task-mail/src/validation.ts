/** Validation for SMTP wire requests and stored grant records. */
import { z } from 'zod'
import { RemoteError } from '@deepseek-ai/dsh-typert-protocol'
import type { MailAccount, MailMessage, MailPreferences, MailRecord } from './types.ts'

const line = z.string().min(1).refine(value => !/[\r\n\0]/.test(value))
const address = line.max(254).pipe(z.email())
const recipients = z.array(address).max(20)
const account = z.object({
  host: line.max(253).regex(/^[a-z\d](?:[a-z\d.-]*[a-z\d])?$/i),
  port: z.number().int().min(1).max(65535),
  security: z.enum(['tls', 'starttls']),
  username: line.max(320),
  password: line.max(8192),
  from: address,
}).strict()
const preferences = z.object({ to: recipients, reports: z.boolean() }).strict().refine(value => !value.reports || value.to.length > 0)
const message = z.object({ to: recipients.min(1), subject: line.max(200), text: z.string().trim().min(1).max(32000) }).strict()
const record = z.object({ version: z.literal(1), account, preferences }).strict()

/**
 * Parse an SMTP account without echoing credentials in a validation error.
 * @param input - Untrusted account fields from a Remote caller.
 * @returns Validated SMTP settings, including the app password.
 */
export function parseAccount(input: unknown): MailAccount {
  const result = account.safeParse(input)
  if (!result.success) throw new RemoteError('task-mail/invalid-account', 'Check the SMTP host, port, encryption, account and app password.', {})
  return result.data
}

/**
 * Parse recipient preferences; enabled reports require at least one recipient.
 * @param input - Untrusted recipient and report fields.
 * @returns Validated preferences with duplicate addresses removed.
 */
export function parsePreferences(input: unknown): MailPreferences {
  const result = preferences.safeParse(input)
  if (!result.success) throw new RemoteError('task-mail/invalid-recipients', 'Choose up to 20 complete email addresses; reports require a recipient.', {})
  return { ...result.data, to: [...new Set(result.data.to)] }
}

/**
 * Parse a plain-text message and reject header line breaks.
 * @param input - Untrusted outgoing-message fields.
 * @returns Validated recipients, subject and body.
 */
export function parseMessage(input: unknown): MailMessage {
  const result = message.safeParse(input)
  if (!result.success) throw new RemoteError('task-mail/invalid-message', 'Check the recipients, subject and message.', {})
  return result.data
}

/**
 * Validate the saved account and preferences before using them.
 * @param input - Payload read from the credential provider.
 * @returns The supported versioned mailbox record.
 */
export function parseRecord(input: unknown): MailRecord {
  const result = record.safeParse(input)
  if (!result.success) throw new RemoteError('task-mail/invalid-record', 'Saved mail settings could not be read. Disconnect and reconnect the account.', {})
  return result.data
}
