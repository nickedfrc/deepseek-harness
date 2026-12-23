/** Optional outgoing-mail page. No goal or continuous-mode activation is required. */
import { useCallback, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import type { SnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { MailPanelController, MailPanelState } from './controller.ts'
import css from './MailPanel.module.css'
import type { MailKey } from './locales.ts'

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    /** Outgoing mailbox labels and privacy description. */
    taskMail: MailKey
  }
}

/** Narrow data and operation face bound by the settings registration. */
export interface MailPanelInjected {
  hooks: { mailbox: SnapshotStore<MailPanelState> }
  connect: MailPanelController['connect']
  configure: MailPanelController['configure']
  send: MailPanelController['send']
  disconnect: MailPanelController['disconnect']
  refresh: MailPanelController['refresh']
}

type Props = Pick<PropsRuntime<'plugins.item'>, 'view'> & InjectFace<MailPanelInjected> & PropsLocale<'taskMail'>

/**
 * Render account connection, recipient selection and a plain-text composer.
 * @param props - Injected mailbox state, operations and localized labels.
 * @returns The Plugins summary or mailbox settings page.
 */
export function MailPanel(props: Props) {
  const { t } = props
  const state = props.useMailbox(value => value)
  const [host, setHost] = useState('')
  const [port, setPort] = useState('465')
  const [security, setSecurity] = useState<'tls' | 'starttls'>('tls')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState<string | undefined>(undefined)
  const [reports, setReports] = useState<boolean | undefined>(undefined)
  const [subject, setSubject] = useState('')
  const [text, setText] = useState('')
  const recipientText = to ?? state.value?.preferences.to.join(', ') ?? ''
  const reportSetting = reports ?? state.value?.preferences.reports ?? false
  const { refresh, configure, disconnect } = props
  const refreshMail = useCallback(() => { void refresh() }, [refresh])
  const savePreferences = useCallback(() => {
    void configure({ to: recipientText.split(/[,;]/).map(value => value.trim()).filter(Boolean), reports: reportSetting })
  }, [configure, recipientText, reportSetting])
  const disconnectMail = useCallback(() => {
    setTo(undefined)
    setReports(undefined)
    void disconnect()
  }, [disconnect])
  if (props.view === 'summary') return t('description')
  const recipients = () => (to ?? state.value?.preferences.to.join(', ') ?? '').split(/[,;]/).map(value => value.trim()).filter(Boolean)
  const connected = state.value?.account !== null && state.value?.account !== undefined
  return (
    <div className={css.panel}>
      <p>{t('description')}</p>
      <Button variant="outline" onClick={refreshMail} disabled={state.pending}>{t('refresh')}</Button>
      {state.error !== undefined && <p className={css.error} role="alert">{state.error}</p>}
      {!connected && <form className={css.form} onSubmit={(event) => {
        event.preventDefault()
        const account = { host, port: Number(port), security, username, password, from }
        setPassword('')
        void props.connect(account)
      }}>
        <label>{t('host')}<input value={host} onChange={(event) => { setHost(event.target.value) }} required disabled={state.pending} autoComplete="off" /></label>
        <label>{t('port')}<input type="number" min={1} max={65535} value={port} onChange={(event) => { setPort(event.target.value) }} required disabled={state.pending} /></label>
        <label>{t('security')}<select value={security} disabled={state.pending} onChange={(event) => {
          const value = event.target.value
          if (value === 'tls' || value === 'starttls') { setSecurity(value); setPort(value === 'tls' ? '465' : '587') }
        }}><option value="tls">TLS</option><option value="starttls">STARTTLS</option></select></label>
        <label>{t('username')}<input value={username} onChange={(event) => { setUsername(event.target.value) }} required disabled={state.pending} autoComplete="off" /></label>
        <label>{t('from')}<input type="email" value={from} onChange={(event) => { setFrom(event.target.value) }} required disabled={state.pending} autoComplete="off" /></label>
        <label>{t('password')}<input type="password" value={password} onChange={(event) => { setPassword(event.target.value) }} required disabled={state.pending} autoComplete="off" /></label>
        <Button type="submit" variant="primary" disabled={state.pending}>{t('connect')}</Button>
      </form>}
      {connected && <>
        <p>{state.value?.account?.from}</p>
        <label className={css.field}>{t('to')}<input value={to ?? state.value?.preferences.to.join(', ') ?? ''} onChange={(event) => { setTo(event.target.value) }} disabled={state.pending} autoComplete="off" /></label>
        <label className={css.check}><input type="checkbox" checked={reports ?? state.value?.preferences.reports ?? false} onChange={(event) => { setReports(event.target.checked) }} disabled={state.pending} />{t('reports')}</label>
        <div className={css.actions}>
          <Button variant="outline" disabled={state.pending} onClick={savePreferences}>{t('save')}</Button>
          <Button variant="outline" disabled={state.pending} onClick={disconnectMail}>{t('disconnect')}</Button>
        </div>
        <form className={css.form} onSubmit={(event) => { event.preventDefault(); void props.send({ to: recipients(), subject, text }) }}>
          <label>{t('subject')}<input value={subject} maxLength={200} onChange={(event) => { setSubject(event.target.value) }} required disabled={state.pending} /></label>
          <label>{t('message')}<textarea value={text} maxLength={32000} onChange={(event) => { setText(event.target.value) }} required disabled={state.pending} /></label>
          <Button type="submit" variant="primary" disabled={state.pending}>{t('send')}</Button>
        </form>
      </>}
      {state.pending && <p role="status">{t('pending')}</p>}
      {state.value?.lastDelivery === 'sent' && <p role="status">{t('sent')}</p>}
      {state.value?.lastDelivery === 'failed' && <p className={css.error} role="alert">{t('failed')}</p>}
      <p className={css.hint}>{t('privacy')}</p>
    </div>
  )
}
