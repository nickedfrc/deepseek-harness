/** Optional Plugins page for authenticated outgoing mail, independently of continuous tasks. */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import type {} from '@deepseek-ai/dsh-api-remotes/client'
import type {} from '@deepseek-ai/dsh-api-remote-access/client'
import remote from '@deepseek-ai/dsh-task-mail/remote'
import { MailPanelController } from './controller.ts'
import { MailPanel } from './MailPanel.tsx'
import type { MailPanelInjected } from './MailPanel.tsx'
import { en, zh, ja, es, fr, de, ru, pt } from './locales.ts'

/** Mail settings use the existing Plugins page and authenticated Remote connection. */
export const inject = ['slots', 'locale', 'remote', 'remoteAccess']

/**
 * Mount the generated Remote and withdraw the page before unmounting it.
 * @param ctx - Browser context with authenticated Remote and Plugins slots.
 * @returns Cleanup for the page injection and generated Remote namespace.
 */
export async function apply(ctx: Context): Promise<() => Promise<void>> {
  ctx.effect(() => ctx.locale.register('taskMail', { en, zh, ja, es, fr, de, ru, pt }), 'task-mail: dictionaries')
  const unmount = await ctx.remote.$mount(remote)
  const page = ctx.inject(['remote.taskMail'], (scope) => {
    const controller = new MailPanelController(() => scope.remote.taskMail, () => scope.locale.bind('taskMail')('requestFailed'))
    scope.effect(() => () => { controller.dispose() }, 'task-mail: mail settings')
    scope.effect(() => scope.remoteAccess.whenAccess('taskMail/state', () => scope.slots.inject('plugins.item', () => scope.slots.register({
      name: 'plugins.item', id: 'task-mail', locale: 'taskMail', label: () => scope.locale.bind('taskMail')('title'),
      inject: (): MailPanelInjected => ({
        hooks: { mailbox: controller.store },
        connect: account => controller.connect(account),
        configure: preferences => controller.configure(preferences),
        send: message => controller.send(message),
        disconnect: () => controller.disconnect(),
        refresh: () => controller.refresh(),
      }),
    }, MailPanel))), 'task-mail: page access')
    void controller.refresh()
  })
  return async () => { await page.dispose(); await unmount() }
}
