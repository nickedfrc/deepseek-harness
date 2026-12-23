/** Optional SMTP mailbox and reports over existing task and human-interaction events. */
import type { Context } from '@deepseek-ai/cordis'
import Schema from '@deepseek-ai/schemastery'
import { credentialKey } from '@deepseek-ai/dsh-credentials'
import type { GoalView } from '@deepseek-ai/dsh-goal'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type {} from '@deepseek-ai/dsh-user-questions'
import type {} from '@deepseek-ai/dsh-user-approval'
import { Remote, RemoteError, TypertRemoteService, principalOf } from '@deepseek-ai/dsh-typert-protocol'
import { createTransport } from 'nodemailer'
import { parseAccount, parseMessage, parsePreferences, parseRecord } from './validation.ts'
import type { MailAccount, MailMessage, MailPreferences, MailRecord, MailState } from './types.ts'

export type * from './types.ts'

/** SMTP operation and report-memory limits. */
export interface Config {
  /** Connection and greeting deadline in milliseconds. */
  connectionTimeoutMs: number
  /** Idle socket deadline in milliseconds. */
  socketTimeoutMs: number
  /** Maximum reports waiting for delivery. */
  maxQueuedReports: number
  /** Maximum recently delivered event identities retained for deduplication. */
  dedupeLimit: number
}

declare module '@deepseek-ai/cordis' {
  interface Context {
    /** User-controlled outgoing mail and optional goal-status reports. */
    taskMail: TaskMail
  }
}

const key = credentialKey('task-mail', 'account')

/** Mail credentials use the configured credential provider, outside Session data. */
export default class TaskMail extends TypertRemoteService {
  static inject = ['credentials', 'typert']
  static Config: Schema<Config> = Schema.object({
    connectionTimeoutMs: Schema.natural().min(1).default(15000),
    socketTimeoutMs: Schema.natural().min(1).default(25000),
    maxQueuedReports: Schema.natural().min(1).default(50),
    dedupeLimit: Schema.natural().min(1).default(500),
  })

  private generation = 0
  private stopped = false
  private lastDelivery: MailState['lastDelivery'] = 'none'
  private writes = Promise.resolve()
  private reports = Promise.resolve()
  private readonly pending = new Set<string>()
  private readonly sent = new Set<string>()
  private readonly active = new Map<ReturnType<typeof createTransport>, AbortController>()
  private readonly operations = new Set<Promise<void>>()

  constructor(ctx: Context, private readonly config: Config) {
    super(ctx, 'taskMail')
    let goalOf: (agent: Agent) => GoalView | undefined = () => undefined
    ctx.inject(['goals'], (scope) => {
      goalOf = agent => scope.goals.get(agent)
      scope.effect(() => () => { goalOf = () => undefined }, 'task-mail: optional goals')
      scope.on('goal/changed', ({ change }) => {
        const goal = change.goal
        if (goal === undefined) return
        if (change.operation === 'complete') this.report(`${goal.id}:complete:${goal.revision}`, 'complete', goal.roundsStarted)
        if (change.operation === 'block') this.report(`${goal.id}:blocked:${goal.revision}`, 'attention', goal.roundsStarted)
      })
    })
    ctx.on('agent/error', ({ agent }) => {
      const goal = goalOf(agent)
      if (goal?.phase !== 'complete') this.report(`${goal?.id ?? agent.session.id}:error:${agent.session.seq}`, 'failed', goal?.roundsStarted ?? 0)
    })
    ctx.on('user-questions/request', (request, next) => {
      if (request.agent !== undefined) {
        const goal = goalOf(request.agent)
        this.report(`${goal?.id ?? request.agent.session.id}:question:${request.wait?.callId ?? request.agent.session.seq}`, 'attention', goal?.roundsStarted ?? 0)
      }
      return next()
    })
    ctx.on('approval/request', (request, next) => {
      const goal = goalOf(request.agent)
      this.report(`${goal?.id ?? request.agent.session.id}:approval:${request.callId ?? request.agent.session.seq}`, 'attention', goal?.roundsStarted ?? 0)
      return next()
    })
    ctx.effect(() => async () => {
      this.stopped = true
      this.invalidate()
      await Promise.allSettled([...this.operations, this.reports, this.writes])
    }, 'task-mail: SMTP and queued reports')
  }

  /**
   * Read mailbox settings without exposing the password.
   * @returns Account presence, recipient preferences and last delivery status.
   */
  @Remote
  async state(): Promise<MailState> {
    this.available()
    const record = await this.read()
    if (record === undefined) return { account: null, preferences: { to: [], reports: false }, lastDelivery: this.lastDelivery }
    const { password: _password, ...account } = record.account
    return { account, preferences: record.preferences, lastDelivery: this.lastDelivery }
  }

  /**
   * Verify an SMTP login without sending mail, then save it with reports disabled.
   * @param input - Owner-supplied SMTP account and app password.
   * @returns Saved account presence, empty recipients and disabled reports.
   */
  @Remote
  async connect(input: MailAccount): Promise<MailState> {
    this.available()
    const account = parseAccount(input)
    const generation = this.invalidate()
    await this.smtp(account)
    await this.write(async () => {
      this.assertCurrent(generation)
      await this.ctx.credentials.modifyRecord(key, () => Promise.resolve({ kind: 'grant', payload: { version: 1, account, preferences: { to: [], reports: false } } }))
    })
    this.assertCurrent(generation)
    return this.state()
  }

  /**
   * Save recipients and invalidate delivery queued for previous settings.
   * @param input - Recipient addresses and the explicit report preference.
   * @returns Updated mailbox settings without the password.
   */
  @Remote
  async configure(input: MailPreferences): Promise<MailState> {
    this.available()
    const preferences = parsePreferences(input)
    const generation = this.invalidate()
    await this.write(async () => {
      this.assertCurrent(generation)
      const record = await this.requireAccount()
      await this.ctx.credentials.modifyRecord(key, () => Promise.resolve({ kind: 'grant', payload: { ...record, preferences } }))
    })
    return this.state()
  }

  /**
   * Send a user-written plain-text message independently of goals and reports.
   * @param input - Explicitly selected recipients, subject and body.
   * @returns Mailbox settings and the latest delivery status.
   */
  @Remote
  async send(input: MailMessage): Promise<MailState> {
    this.available()
    const message = parseMessage(input)
    const generation = this.generation
    const record = await this.requireAccount()
    this.assertCurrent(generation)
    await this.smtp(record.account, message)
    return this.state()
  }

  /**
   * Delete saved mail settings and abort queued reports and active message sends.
   * @returns Disconnected state with empty recipients and reports disabled.
   */
  @Remote
  async disconnect(): Promise<MailState> {
    this.available()
    this.invalidate()
    await this.write(async () => { await this.ctx.credentials.deleteRecord(key) })
    this.lastDelivery = 'none'
    return this.state()
  }

  private available(): void {
    if (this.stopped) throw new RemoteError('task-mail/changed', 'The mail plugin is no longer available.', {})
    if (principalOf(this.ctx.invocation) !== undefined) throw new RemoteError('task-mail/owner-required', 'Only the Host owner can use this mailbox.', {})
  }

  private async read(): Promise<MailRecord | undefined> {
    const record = await this.ctx.credentials.readRecord(key)
    if (record === undefined) return undefined
    if (record.kind !== 'grant') throw new RemoteError('task-mail/invalid-record', 'Saved mail settings could not be read. Disconnect and reconnect.', {})
    return parseRecord(record.payload)
  }

  private async requireAccount(): Promise<MailRecord> {
    const record = await this.read()
    if (record === undefined) throw new RemoteError('task-mail/not-connected', 'Connect an SMTP account first.', {})
    return record
  }

  private write(action: () => Promise<void>): Promise<void> {
    const operation = this.writes.then(action)
    this.writes = operation.catch(() => {})
    return operation
  }

  private assertCurrent(generation: number): void {
    if (this.stopped || generation !== this.generation) throw new RemoteError('task-mail/changed', 'The mail account changed. Review the current settings.', {})
  }

  private invalidate(): number {
    this.generation++
    this.pending.clear()
    this.sent.clear()
    for (const [transport, lifetime] of this.active) { lifetime.abort(); transport.close() }
    return this.generation
  }

  private smtp(account: MailAccount, message?: MailMessage): Promise<void> {
    this.assertCurrent(this.generation)
    const generation = this.generation
    const transport = createTransport({
      host: account.host, port: account.port, secure: account.security === 'tls', requireTLS: true,
      auth: { user: account.username, pass: account.password },
      tls: { rejectUnauthorized: true, minVersion: 'TLSv1.2' },
      connectionTimeout: this.config.connectionTimeoutMs, greetingTimeout: this.config.connectionTimeoutMs,
      socketTimeout: this.config.socketTimeoutMs, name: 'localhost', logger: false, debug: false,
      disableFileAccess: true, disableUrlAccess: true,
    })
    const lifetime = new AbortController()
    this.active.set(transport, lifetime)
    const operation = (async () => {
      try {
        if (message === undefined) await transport.verify()
        else {
          const receipt = await transport.sendMail({ from: account.from, ...message, signal: lifetime.signal })
          if (receipt.rejected.length > 0) throw new RemoteError('task-mail/recipients-refused', 'The SMTP server refused some recipients. Check delivery before resending.', {})
          if (!this.stopped && generation === this.generation) this.lastDelivery = 'sent'
        }
      } catch (_smtpFailed) {
        if (!this.stopped && generation === this.generation) this.lastDelivery = 'failed'
        // SMTP errors can contain account data; expose no server replies or authentication fields.
        throw new RemoteError('task-mail/delivery-failed', 'Mail failed. Check the server, app password and recipients before retrying.', {})
      } finally {
        transport.close()
        this.active.delete(transport)
      }
    })()
    this.operations.add(operation)
    void operation.finally(() => { this.operations.delete(operation) }).catch(() => {})
    return operation
  }

  private report(id: string, kind: 'complete' | 'failed' | 'attention', rounds: number): void {
    if (this.stopped || this.pending.has(id) || this.sent.has(id)) return
    if (this.pending.size >= this.config.maxQueuedReports) { this.lastDelivery = 'failed'; return }
    const generation = this.generation
    this.pending.add(id)
    this.reports = this.reports.then(async () => {
      if (this.stopped || generation !== this.generation) return
      const record = await this.read()
      if (record === undefined || !record.preferences.reports || generation !== this.generation) return
      const labels = { complete: 'complete', failed: 'failed', attention: 'needs your attention' }
      await this.smtp(record.account, { to: record.preferences.to, subject: `DSH task ${labels[kind]}`,
        text: `Your DSH task ${labels[kind]}.\nGoal rounds started: ${rounds}.\nOpen DSH to review the result or take action.\nConversation content, objectives and files are not included.` })
      if (generation === this.generation) {
        this.sent.add(id)
        if (this.sent.size > this.config.dedupeLimit) {
          const oldest = this.sent.values().next().value
          if (oldest !== undefined) this.sent.delete(oldest)
        }
      }
    }).catch(() => { if (!this.stopped && generation === this.generation) this.lastDelivery = 'failed' }).finally(() => { if (generation === this.generation) this.pending.delete(id) })
  }
}
