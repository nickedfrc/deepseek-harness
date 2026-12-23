/** Mailbox reads and mutations, owned by one mounted settings page registration. */
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { TypertClientRemote } from '@deepseek-ai/dsh-typert-protocol'
import type {} from '@deepseek-ai/dsh-task-mail/remote'
import type { MailAccount, MailMessage, MailPreferences, MailState } from '../types.ts'

type RemoteMail = Pick<TypertClientRemote['taskMail'], 'state' | 'connect' | 'configure' | 'send' | 'disconnect'>

/** Visible mail state and one operation's progress or failure. */
export interface MailPanelState {
  value: MailState | undefined
  pending: boolean
  error: string | undefined
}

/** Settings controller with no account secrets in its observable state. */
export class MailPanelController {
  /** Password-free mailbox data and request status for the mounted page. */
  readonly store = createSnapshotStore<MailPanelState>({ value: undefined, pending: false, error: undefined })
  private live = true
  private generation = 0

  constructor(private readonly remote: () => RemoteMail, private readonly requestFailed: () => string) {}

  /**
   * Read the saved account and delivery result; a failed read leaves any existing view available.
   * @returns When the read settles or the controller declines an overlapping request.
   */
  refresh(): Promise<void> { return this.run(() => this.remote().state()) }
  /**
   * Verify and save a user-entered SMTP account. The password is passed directly to the Host.
   * @param account - User-entered settings, including the app password.
   * @returns When the connection attempt settles or an overlapping request is declined.
   */
  connect(account: MailAccount): Promise<void> { return this.run(() => this.remote().connect(account)) }
  /**
   * Save selected recipients and the optional report preference.
   * @param preferences - Recipients and opt-in report setting.
   * @returns When saving settles or an overlapping request is declined.
   */
  configure(preferences: MailPreferences): Promise<void> { return this.run(() => this.remote().configure(preferences)) }
  /**
   * Send a user-authored message without creating or resuming a goal.
   * @param message - User-selected recipients, subject and plain-text body.
   * @returns When sending settles or an overlapping request is declined.
   */
  send(message: MailMessage): Promise<void> { return this.run(() => this.remote().send(message)) }
  /**
   * Remove the saved account and cancel pending delivery.
   * @returns When disconnecting settles or an overlapping request is declined.
   */
  disconnect(): Promise<void> { return this.run(() => this.remote().disconnect()) }
  /** Prevent settled Remote calls from publishing after the registration unloads. */
  dispose(): void { this.live = false; this.generation++ }

  private async run(action: () => ReturnType<RemoteMail['state']>): Promise<void> {
    if (!this.live || this.store.getSnapshot().pending) return
    const generation = ++this.generation
    this.store.set({ ...this.store.getSnapshot(), pending: true, error: undefined })
    try {
      const result = await action()
      if (!this.current(generation)) return
      if (result.ok) this.store.set({ value: result.value, pending: false, error: undefined })
      else this.store.set({ ...this.store.getSnapshot(), pending: false, error: result.error.message })
    } catch (_requestFailed) {
      if (this.current(generation)) this.store.set({ ...this.store.getSnapshot(), pending: false, error: this.requestFailed() })
    }
  }

  private current(generation: number): boolean { return this.live && generation === this.generation }
}
