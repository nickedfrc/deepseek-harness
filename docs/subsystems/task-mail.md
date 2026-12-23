# Outgoing task mail

English | [中文](task-mail.zh.md)

The optional [`task-mail` plugin](../../packages/experimental/task-mail/README.md) owns outgoing SMTP account settings, user-written mail and opt-in generic task reports. It does not read an inbox or change task decisions. The [user guide](../user/guide/task-mail.md) owns setup instructions.

## Account and messages

[`MailAccount`](../../packages/experimental/task-mail/src/types.ts) carries the SMTP `host`, numeric `port`, `security` (`tls` or `starttls`), authentication `username` and `password`, and `from` email address. Connect validates the fields and verifies authentication before storing the account. The password is not part of visible state.

`MailPreferences` carries a `to` array of at most 20 email addresses and a `reports` boolean. Reports require at least one recipient. `MailMessage` independently carries recipients, a single-line subject of at most 200 characters and a nonempty plain-text body of at most 32,000 characters. It does not enable reports or require a Goal.

## Visible state

`MailState` contains a password-free `account` or `null`, saved `preferences`, and `lastDelivery`: `none`, `sent` or `failed`. `sent` records SMTP acceptance, not inbox delivery. The last-delivery value is process-local. The versioned `MailRecord` stored by the credential provider contains the full account and preferences; disconnect deletes it.

The Remote service is available to the Host owner. Non-owner Remote callers are denied before account access or SMTP activity. Trusted in-process callers can use the same service. The package README owns report privacy, invalidation and disposal semantics.

<!-- BEGIN GENERATED cordis-surface (gen-cordis-catalog.ts) — do not edit between markers -->

<a id="cordis-surface"></a>

## Cordis API

Generated from source by `scripts/gen-cordis-catalog.ts` (verified fresh by `pnpm run verify-cordis-catalog` in doc-sync; regenerate with `pnpm run gen-cordis-catalog`) — the language sides differ only in locale-specific paired document paths. Signature blocks use a `ts cordis-catalog` fence and keep the original source JSDoc; dispatch modes are defined in the [primer](../cordis-primer.md#dispatch-modes), and the framework-inherited `ctx` API lives in [cordis-api/inherited.md](../cordis-api/inherited.md).

<a id="ctxtaskmail--taskmail"></a>

### `ctx.taskMail` — `TaskMail`

Mail credentials use the configured credential provider, outside Session data.

```ts cordis-catalog
/**
 * Read mailbox settings without exposing the password.
 * @returns Account presence, recipient preferences and last delivery status.
 */
@Remote async state(): Promise<MailState>

/**
 * Verify an SMTP login without sending mail, then save it with reports disabled.
 * @param input - Owner-supplied SMTP account and app password.
 * @returns Saved account presence, empty recipients and disabled reports.
 */
@Remote async connect(input: MailAccount): Promise<MailState>

/**
 * Save recipients and invalidate delivery queued for previous settings.
 * @param input - Recipient addresses and the explicit report preference.
 * @returns Updated mailbox settings without the password.
 */
@Remote async configure(input: MailPreferences): Promise<MailState>

/**
 * Send a user-written plain-text message independently of goals and reports.
 * @param input - Explicitly selected recipients, subject and body.
 * @returns Mailbox settings and the latest delivery status.
 */
@Remote async send(input: MailMessage): Promise<MailState>

/**
 * Delete saved mail settings and abort queued reports and active message sends.
 * @returns Disconnected state with empty recipients and reports disabled.
 */
@Remote async disconnect(): Promise<MailState>
```

Types: [MailAccount](task-mail.md#account-and-messages) · [MailMessage](task-mail.md#account-and-messages) · [MailPreferences](task-mail.md#account-and-messages) · [MailState](task-mail.md#visible-state)

Source: [`packages/experimental/task-mail/src/index.ts`](../../packages/experimental/task-mail/src/index.ts)
<!-- END GENERATED cordis-surface -->
