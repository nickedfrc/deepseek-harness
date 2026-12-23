/** The real Nodemailer transport authenticates over TLS and honors send cancellation. */
import { Context } from '@deepseek-ai/cordis'
import { createServer, getCACertificates, setDefaultCACertificates } from 'node:tls'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import TaskMail from '../src/index.ts'
import { MemoryCredentials } from '../../../credentials/credentials/tests/memory.ts'

async function fixture() {
  const directory = await mkdtemp(join(tmpdir(), 'task-mail-tls-'))
  const key = join(directory, 'key.pem'), cert = join(directory, 'cert.pem')
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', cert, '-days', '1', '-subj', '/CN=localhost', '-addext', 'subjectAltName=IP:127.0.0.1,DNS:localhost'], { stdio: 'ignore' })
  const previous = getCACertificates('default')
  setDefaultCACertificates([await readFile(cert, 'utf8')])
  const ctx = new Context(); new MemoryCredentials(ctx)
  const api = new TaskMail(ctx, { connectionTimeoutMs: 1000, socketTimeoutMs: 1000, maxQueuedReports: 5, dedupeLimit: 5 })
  const sockets = new Set<import('node:tls').TLSSocket>(), messages: string[] = []
  let authenticate = 0, holdAcceptance = false
  const server = createServer({ key: await readFile(key), cert: await readFile(cert) }, (socket) => {
    sockets.add(socket); socket.on('error', () => {}); socket.on('close', () => { sockets.delete(socket) })
    socket.write('220 localhost SMTP fixture\r\n')
    let buffer = '', body: string[] | undefined
    socket.on('data', (chunk: Buffer) => {
      buffer += chunk.toString()
      while (buffer.includes('\r\n')) {
        const end = buffer.indexOf('\r\n'), line = buffer.slice(0, end); buffer = buffer.slice(end + 2)
        if (body !== undefined) {
          if (line === '.') { messages.push(body.join('\n')); body = undefined; if (!holdAcceptance) socket.write('250 queued\r\n') }
          else body.push(line)
        } else if (line.startsWith('EHLO')) socket.write('250-localhost\r\n250 AUTH PLAIN\r\n')
        else if (line.startsWith('AUTH PLAIN ')) { authenticate++; socket.write('235 authenticated\r\n') }
        else if (line.startsWith('MAIL FROM') || line.startsWith('RCPT TO')) socket.write('250 accepted\r\n')
        else if (line === 'DATA') { body = []; socket.write('354 send message\r\n') }
        else if (line === 'QUIT') socket.end('221 goodbye\r\n')
        else socket.write('500 unsupported fixture command\r\n')
      }
    })
  })
  server.on('tlsClientError', () => {})
  await new Promise<void>((resolve) => { server.listen(0, '127.0.0.1', resolve) })
  const address = server.address()
  if (address === null || typeof address === 'string') throw new Error('SMTP fixture did not bind TCP')
  onTestFinished(async () => {
    await ctx.fiber.dispose()
    for (const socket of sockets) socket.destroy()
    await new Promise<void>((resolve) => { server.close(() => { resolve() }) })
    setDefaultCACertificates(previous)
    await rm(directory, { recursive: true, force: true })
  })
  const account = {
    host: '127.0.0.1', port: address.port, security: 'tls' as const,
    username: 'user@example.com', from: 'user@example.com', password: 'SYNTHETIC_TEST_PASSWORD',
  }
  return {
    api, account, messages, sockets, authenticated: () => authenticate,
    distrust: () => { setDefaultCACertificates(previous) }, hold: () => { holdAcceptance = true },
  }
}

describe.skipIf(process.platform === 'win32')('real SMTP transport', () => {
  it('verifies without sending, delivers a message, and refuses an untrusted certificate before authentication', async () => {
    const f = await fixture()
    await f.api.connect(f.account)
    expect(f.messages).toHaveLength(0)
    await f.api.send({ to: ['reader@example.com'], subject: 'Local SMTP test', text: 'Synthetic message through the real transport.' })
    expect(f.messages).toHaveLength(1)
    expect(f.messages[0]).toContain('To: reader@example.com')
    expect(f.messages[0]).toContain('Synthetic message through the real transport.')
    const before = f.authenticated(); f.distrust()
    await expect(f.api.connect(f.account)).rejects.toMatchObject({ code: 'task-mail/delivery-failed' })
    expect(f.authenticated()).toBe(before)
  })

  it('closes a pending message connection when the owner disconnects the mailbox', async () => {
    const f = await fixture(); await f.api.connect(f.account); f.hold()
    const pending = f.api.send({ to: ['reader@example.com'], subject: 'Local cancel test', text: 'Synthetic pending message.' })
    const rejected = expect(pending).rejects.toMatchObject({ code: 'task-mail/delivery-failed' })
    await vi.waitFor(() => { expect(f.messages).toHaveLength(1) })
    await f.api.disconnect(); await rejected
    await vi.waitFor(() => { expect(f.sockets.size).toBe(0) })
    expect(await f.api.state()).toMatchObject({ account: null, lastDelivery: 'none' })
  })
})
