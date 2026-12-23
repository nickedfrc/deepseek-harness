# 任务发件邮箱

[English](task-mail.md) | 中文

可选的 [`task-mail` 插件](../../packages/experimental/task-mail/README.zh.md) 负责 SMTP 发件账户设置、用户编写的邮件和主动启用的一般任务报告。它不读取收件箱，也不改变任务决策。[用户指南](../user/guide/task-mail.zh.md) 负责设置步骤。

<a id="account-and-messages"></a>
## 账户和邮件

[`MailAccount`](../../packages/experimental/task-mail/src/types.ts) 包含 SMTP `host`、数字 `port`、`security`（`tls` 或 `starttls`）、认证 `username` 和 `password`，以及 `from` 邮件地址。连接时先验证字段和登录，再保存账户。密码不属于可见状态。

`MailPreferences` 包含最多 20 个邮件地址的 `to` 数组和布尔值 `reports`。报告至少需要一名收件人。`MailMessage` 独立包含收件人、最多 200 个字符的单行主题，以及非空且最多 32,000 个字符的纯文本正文。它不会启用报告，也不要求 Goal。

<a id="visible-state"></a>
## 可见状态

`MailState` 包含不带密码的 `account` 或 `null`、保存的 `preferences`，以及 `lastDelivery`：`none`、`sent` 或 `failed`。`sent` 记录 SMTP 接受结果，不代表已进入收件箱。最近发信状态只保存在当前进程中。凭据提供者保存的版本化 `MailRecord` 包含完整账户和选项；断开连接会删除它。

Host 所有者可以使用此 Remote 服务。非所有者 Remote 调用者会在读取账户或发起 SMTP 活动前被拒绝。受信任的进程内调用者可以使用同一个服务。报告隐私、失效和卸载语义由包 README 负责说明。

<!-- BEGIN GENERATED cordis-surface (gen-cordis-catalog.ts) — do not edit between markers -->

<a id="cordis-surface"></a>

## Cordis API

Generated from source by `scripts/gen-cordis-catalog.ts` (verified fresh by `pnpm run verify-cordis-catalog` in doc-sync; regenerate with `pnpm run gen-cordis-catalog`) — the language sides differ only in locale-specific paired document paths. Signature blocks use a `ts cordis-catalog` fence and keep the original source JSDoc; dispatch modes are defined in the [primer](../cordis-primer.zh.md#dispatch-modes), and the framework-inherited `ctx` API lives in [cordis-api/inherited.md](../cordis-api/inherited.md).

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

Types: [MailAccount](task-mail.zh.md#account-and-messages) · [MailMessage](task-mail.zh.md#account-and-messages) · [MailPreferences](task-mail.zh.md#account-and-messages) · [MailState](task-mail.zh.md#visible-state)

Source: [`packages/experimental/task-mail/src/index.ts`](../../packages/experimental/task-mail/src/index.ts)
<!-- END GENERATED cordis-surface -->
