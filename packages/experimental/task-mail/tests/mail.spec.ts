/** Mail setup, explicit sending and approval reporting without a Goal service. */
import { Context } from '@deepseek-ai/cordis'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryCredentials } from '../../../credentials/credentials/tests/memory.ts'
import { credentialKey } from '@deepseek-ai/dsh-credentials'
import TaskMail from '../src/index.ts'
import { parseAccount, parseMessage, parsePreferences, parseRecord } from '../src/validation.ts'

const transport = vi.hoisted(() => ({
  verify: vi.fn(async () => true),
  sendMail: vi.fn(async (_message: object) => ({ rejected: [] })),
  close: vi.fn(),
}))
const options = vi.hoisted(() => vi.fn())
vi.mock('nodemailer', () => ({ createTransport: (config: object) => { options(config); return transport } }))

const roots: Context[] = []
afterEach(async () => { await Promise.all(roots.splice(0).map(ctx => ctx.fiber.dispose())) })
beforeEach(() => {
  transport.verify.mockReset().mockResolvedValue(true)
  transport.sendMail.mockReset().mockResolvedValue({ rejected: [] })
  transport.close.mockClear()
  options.mockClear()
})
const account = { host: 'smtp.example.com', port: 465, security: 'tls' as const, username: 'user@example.com', password: 'SYNTHETIC_TEST_PASSWORD', from: 'user@example.com' }

function fixture() {
  const ctx = new Context(); roots.push(ctx)
  const credentials = new MemoryCredentials(ctx)
  const api = new TaskMail(ctx, { connectionTimeoutMs: 1000, socketTimeoutMs: 1000, maxQueuedReports: 5, dedupeLimit: 5 })
  return { ctx, credentials, api }
}

describe('task mail', () => {
  it('verifies login without sending and keeps the password outside state and Session data', async () => {
    const { api, credentials } = fixture()
    expect(await api.state()).toEqual({ account: null, preferences: { to: [], reports: false }, lastDelivery: 'none' })
    const state = await api.connect(account)
    expect(transport.verify).toHaveBeenCalledOnce()
    expect(transport.sendMail).not.toHaveBeenCalled()
    expect(JSON.stringify(state)).not.toContain(account.password)
    expect(state.preferences.reports).toBe(false)
    expect(await credentials.readRecord(credentialKey('task-mail', 'account'))).toMatchObject({ kind: 'grant', payload: { account } })
    expect(options).toHaveBeenCalledWith(expect.objectContaining({ secure: true, requireTLS: true, tls: { rejectUnauthorized: true, minVersion: 'TLSv1.2' }, disableFileAccess: true, disableUrlAccess: true, logger: false, debug: false }))
    await api.disconnect()
    expect(await credentials.readRecord(credentialKey('task-mail', 'account'))).toBeUndefined()
  })

  it('sends a manual message with reports disabled and without a Goal service', async () => {
    const { api } = fixture()
    await expect(api.send({ to: ['reader@example.com'], subject: 'Test', text: 'Example.' })).rejects.toMatchObject({ code: 'task-mail/not-connected' })
    await api.connect(account)
    await api.send({ to: ['reader@example.com'], subject: 'Test', text: 'Synthetic message.' })
    expect(transport.sendMail).toHaveBeenCalledWith(expect.objectContaining({ from: 'user@example.com', to: ['reader@example.com'], subject: 'Test', text: 'Synthetic message.' }))
    const sent = transport.sendMail.mock.calls[0]?.[0]
    expect(sent !== undefined && 'signal' in sent && sent.signal instanceof AbortSignal).toBe(true)
    expect((await api.state()).preferences.reports).toBe(false)
  })

  it('requires recipients to enable reports and STARTTLS before authentication', async () => {
    const { api } = fixture()
    await api.connect({ ...account, port: 587, security: 'starttls' })
    expect(options).toHaveBeenLastCalledWith(expect.objectContaining({ secure: false, requireTLS: true }))
    await expect(api.configure({ to: [], reports: true })).rejects.toMatchObject({ code: 'task-mail/invalid-recipients' })
    await api.configure({ to: ['user@example.com'], reports: true })
    expect((await api.state()).preferences.reports).toBe(true)
  })

  it('does not restore an account after disconnect wins an in-flight login', async () => {
    const { api } = fixture()
    const verification = Promise.withResolvers<boolean>()
    transport.verify.mockImplementationOnce(() => verification.promise)
    const connecting = api.connect(account)
    await api.disconnect()
    verification.resolve(true)
    await expect(connecting).rejects.toMatchObject({ code: 'task-mail/changed' })
    expect((await api.state()).account).toBeNull()
  })

  it('redacts SMTP replies and contains a failed delivery', async () => {
    const { api } = fixture()
    await api.connect(account)
    transport.sendMail.mockRejectedValueOnce(new Error('SYNTHETIC_PASSWORD_MUST_NOT_ESCAPE'))
    const failed = api.send({ to: ['reader@example.com'], subject: 'Test', text: 'Example' })
    await expect(failed).rejects.toMatchObject({ code: 'task-mail/delivery-failed' })
    await expect(failed).rejects.not.toThrow('MUST_NOT_ESCAPE')
    expect((await api.state()).lastDelivery).toBe('failed')
    await api.send({ to: ['reader@example.com'], subject: 'Test again', text: 'Example' })
    expect((await api.state()).lastDelivery).toBe('sent')
  })

  it('notifies about ordinary approvals and delegates their decision without a goal', async () => {
    const { api, ctx } = fixture()
    await api.connect(account)
    await api.configure({ to: ['user@example.com'], reports: true })
    const decision = Promise.withResolvers<string>()
    const request = { agent: { session: { id: 'session-example', seq: 3 } }, callId: 'call-example', reason: 'DO_NOT_EMAIL_THIS_REASON' }
    // The wire carries only generic metadata; no Agent mutation or model request is needed by this observer.
    const untypedEvent = ctx.waterfall.bind(ctx)
    const outcome = untypedEvent('approval/request', request as never, () => decision.promise as never)
    await vi.waitFor(() => { expect(transport.sendMail).toHaveBeenCalledOnce() })
    expect(transport.sendMail).toHaveBeenCalledWith(expect.objectContaining({ subject: 'DSH task needs your attention' }))
    expect(JSON.stringify(transport.sendMail.mock.calls)).not.toContain('DO_NOT_EMAIL')
    decision.resolve('allowed-once')
    expect(await outcome).toBe('allowed-once')
  })
})

it('rejects header injection, invalid ports, unencrypted accounts and malformed stored records', () => {
  expect(() => parseAccount({ ...account, host: 'https://smtp.example.com' })).toThrow()
  expect(() => parseAccount({ ...account, port: 0 })).toThrow()
  expect(() => parseAccount({ ...account, security: 'none' })).toThrow()
  expect(() => parseMessage({ to: ['reader@example.com'], subject: 'Hi\r\nBcc: other@example.com', text: 'Example' })).toThrow()
  expect(() => parsePreferences({ to: ['reader@example.com\r\nBcc: other@example.com'], reports: true })).toThrow()
  expect(() => parseRecord({ version: 1, account: {}, preferences: {} })).toThrow()
})

it('rejects every non-owner mailbox operation before reading credentials or opening SMTP', async () => {
  const { ctx } = fixture()
  const peer: import('@deepseek-ai/dsh-typert-protocol').PeerScope = {
    id: 'mail-test-viewer' as import('@deepseek-ai/dsh-typert-protocol').PeerId,
    ctx, principal: { kind: 'task-mail-test-viewer' }, signal: new AbortController().signal,
    interactions: 'none', dispose: async () => {},
  }
  const invocation: import('@deepseek-ai/dsh-typert-protocol').RemoteInvocation = {
    service: 'taskMail', request: { namespace: 'taskMail', method: 'state', args: {} }, peer, signal: peer.signal,
    uplink() { throw new Error('The mailbox has no uplink') },
  }
  const caller = ctx.extend({ invocation }).taskMail
  for (const operation of [() => caller.state(), () => caller.connect(account), () => caller.configure({ to: [], reports: false }), () => caller.send({ to: ['reader@example.com'], subject: 'Synthetic', text: 'Example' }), () => caller.disconnect()]) {
    await expect(operation()).rejects.toMatchObject({ code: 'task-mail/owner-required' })
  }
  expect(transport.verify).not.toHaveBeenCalled()
  expect(transport.sendMail).not.toHaveBeenCalled()
})

declare module '@deepseek-ai/dsh-typert-protocol' {
  interface PrincipalMap {
    'task-mail-test-viewer': { readonly kind: 'task-mail-test-viewer' }
  }
}

it('withdraws report hooks on unload and remounts without duplicate delivery', async () => {
  const ctx = new Context(); roots.push(ctx); new MemoryCredentials(ctx)
  let api!: TaskMail
  const config = { connectionTimeoutMs: 1000, socketTimeoutMs: 1000, maxQueuedReports: 5, dedupeLimit: 5 }
  const mount = () => ctx.plugin((scope) => { api = new TaskMail(scope, config) })
  const first = mount(); await first.await()
  await api.connect(account); await api.configure({ to: ['user@example.com'], reports: true })
  await first.dispose()
  await expect(api.state()).rejects.toMatchObject({ code: 'task-mail/changed' })
  const second = mount(); await second.await()
  const decision = Promise.withResolvers<'allowed-once'>()
  const request = { agent: { session: { id: 'hmr-session', seq: 4 } }, toolName: 'example', callId: 'hmr-call' }
  const answer = ctx.waterfall('approval/request', request as never, () => decision.promise)
  await vi.waitFor(() => { expect(transport.sendMail).toHaveBeenCalledOnce() })
  decision.resolve('allowed-once'); expect(await answer).toBe('allowed-once')
  await second.dispose()
})


it('aborts an in-flight send on disconnect and preserves the disconnected state', async () => {
  const { api } = fixture(); await api.connect(account)
  const dispatched = Promise.withResolvers<AbortSignal>()
  transport.sendMail.mockImplementationOnce((message) => {
    const { signal } = message as { signal: AbortSignal }
    dispatched.resolve(signal)
    return new Promise((_resolve, reject) => { signal.addEventListener('abort', () => { reject(new Error('Cancelled synthetic delivery')) }, { once: true }) })
  })
  const sending = api.send({ to: ['reader@example.com'], subject: 'Synthetic', text: 'Example' })
  const rejected = expect(sending).rejects.toMatchObject({ code: 'task-mail/delivery-failed' })
  const signal = await dispatched.promise
  await api.disconnect(); await rejected
  expect(signal.aborted).toBe(true)
  expect(await api.state()).toMatchObject({ account: null, lastDelivery: 'none' })
})

it('does not publish a failed report from the disconnected account', async () => {
  const { api, ctx } = fixture()
  await api.connect(account)
  await api.configure({ to: ['reader@example.com'], reports: true })
  const dispatched = Promise.withResolvers<undefined>()
  const delivery = Promise.withResolvers<{ rejected: string[] }>()
  transport.sendMail.mockImplementationOnce(() => { dispatched.resolve(undefined); return delivery.promise })
  const request = { agent: { session: { id: 'report-session', seq: 1 } }, callId: 'report-call' }
  await ctx.waterfall('approval/request', request as never, () => 'allowed-once')
  await dispatched.promise
  await api.disconnect()
  delivery.reject(new Error('Old synthetic SMTP failure'))
  // Drain the rejected SMTP operation and its report queue before reading status.
  await new Promise<void>((resolve) => { setImmediate(resolve) })
  expect(await api.state()).toMatchObject({ account: null, lastDelivery: 'none' })
})
