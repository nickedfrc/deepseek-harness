// @vitest-environment jsdom
/** Mail forms work independently of Goal state and discard submitted credentials. */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import { bindSnapshotSelector, makeTranslate } from '@deepseek-ai/dsh-client-test-runtime'
import { MailPanel } from '../src/client/MailPanel.tsx'
import { en } from '../src/client/locales.ts'
import type { MailPanelState } from '../src/client/controller.ts'

afterEach(cleanup)
function fixture(connected = false) {
  const store = createSnapshotStore<MailPanelState>({ pending: false, error: undefined, value: { account: connected ? { host: 'smtp.example.com', port: 465, security: 'tls', username: 'user@example.com', from: 'user@example.com' } : null, preferences: { to: ['reader@example.com'], reports: false }, lastDelivery: 'none' } })
  const action = async () => {}
  const props: Parameters<typeof MailPanel>[0] = {
    view: 'page', t: makeTranslate(en), useMailbox: bindSnapshotSelector(store),
    connect: vi.fn(action), configure: vi.fn(action), send: vi.fn(action), disconnect: vi.fn(action), refresh: vi.fn(action),
  }
  render(<MailPanel {...props} />)
  return { props, store }
}

describe('mail page', () => {
  it('submits a login without retaining the app password in the form', () => {
    const { props } = fixture()
    for (const [label, value] of [['SMTP host', 'smtp.example.com'], ['Username', 'user@example.com'], ['From address', 'user@example.com'], ['App password', 'SYNTHETIC_TEST_PASSWORD']] as const) {
      fireEvent.change(screen.getByLabelText(label), { target: { value } })
    }
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }))
    expect(props.connect).toHaveBeenCalledWith({ host: 'smtp.example.com', port: 465, security: 'tls', username: 'user@example.com', from: 'user@example.com', password: 'SYNTHETIC_TEST_PASSWORD' })
    expect((screen.getByLabelText('App password')).value).toBe('')
  })

  it('sends a user-written message with reports disabled and no continuous-task controls', () => {
    const { props } = fixture(true)
    fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'Synthetic message' } })
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'Independent outgoing mail.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }))
    expect(props.send).toHaveBeenCalledWith({ to: ['reader@example.com'], subject: 'Synthetic message', text: 'Independent outgoing mail.' })
    expect(props.configure).not.toHaveBeenCalled()
    expect((screen.getByLabelText(en.reports)).checked).toBe(false)
    expect(screen.queryByText('Start task')).toBeNull()
  })

  it('disables repeat actions while pending and shows an actionable delivery failure', () => {
    const { store } = fixture(true)
    act(() => { store.set({ ...store.getSnapshot(), pending: true }) })
    expect((screen.getByRole('button', { name: 'Send message' })).disabled).toBe(true)
    act(() => { store.set({ ...store.getSnapshot(), pending: false, error: 'Check your SMTP settings before retrying.' }) })
    expect(screen.getByRole('alert').textContent).toContain('Check your SMTP settings')
    expect((screen.getByRole('button', { name: 'Send message' })).disabled).toBe(false)
  })
})
