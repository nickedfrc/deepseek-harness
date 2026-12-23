/** Client mail state excludes credentials and drops late completions after disposal. */
import { describe, expect, it, vi } from 'vitest'
import { MailPanelController } from '../src/client/controller.ts'
import type { MailState } from '../src/types.ts'
import type { RemoteResult } from '@deepseek-ai/dsh-typert-protocol'

const disconnected: MailState = { account: null, preferences: { to: [], reports: false }, lastDelivery: 'none' }
const connected: MailState = { account: { host: 'smtp.example.com', port: 465, security: 'tls', username: 'user@example.com', from: 'user@example.com' }, preferences: { to: [], reports: false }, lastDelivery: 'none' }
function fixture() {
  const answer = async (): Promise<RemoteResult<MailState>> => ({ ok: true, value: disconnected })
  const remote = { state: vi.fn(answer), connect: vi.fn(answer), configure: vi.fn(answer), send: vi.fn(answer), disconnect: vi.fn(answer) }
  const controller = new MailPanelController(() => remote, () => 'Localized request failure')
  return { remote, controller }
}

describe('mail settings controller', () => {
  it('keeps the password out of observable state and sends without enabling reports', async () => {
    const { controller, remote } = fixture()
    remote.connect.mockResolvedValue({ ok: true, value: connected })
    await controller.connect({ ...connected.account!, password: 'SYNTHETIC_TEST_PASSWORD' })
    expect(JSON.stringify(controller.store.getSnapshot())).not.toContain('SYNTHETIC_TEST_PASSWORD')
    await controller.send({ to: ['reader@example.com'], subject: 'Synthetic test', text: 'Example' })
    expect(remote.send).toHaveBeenCalledOnce()
    expect(remote.configure).not.toHaveBeenCalled()
    expect(controller.store.getSnapshot().value?.preferences.reports).toBe(false)
    controller.dispose()
  })

  it('ignores double submission and a late reply after the settings registration unloads', async () => {
    const { controller, remote } = fixture()
    const deferred = Promise.withResolvers<RemoteResult<MailState>>()
    remote.state.mockReturnValue(deferred.promise)
    const pending = controller.refresh()
    await controller.refresh()
    expect(remote.state).toHaveBeenCalledOnce()
    controller.dispose()
    deferred.resolve({ ok: true, value: connected })
    await pending
    expect(controller.store.getSnapshot().value).toBeUndefined()
  })

  it('contains carrier failures with localized feedback and allows retry', async () => {
    const { controller, remote } = fixture()
    remote.state.mockRejectedValueOnce(new Error('SYNTHETIC_CARRIER_DETAIL'))
    await controller.refresh()
    expect(controller.store.getSnapshot()).toMatchObject({ pending: false, error: 'Localized request failure' })
    await controller.refresh()
    expect(controller.store.getSnapshot()).toMatchObject({ pending: false, error: undefined, value: disconnected })
    controller.dispose()
  })
})
