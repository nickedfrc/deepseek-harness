# Outgoing mail

English | [中文](task-mail.zh.md)

Enable the experimental task-mail plugin explicitly to send mail from the Plugins page. It works without continuous tasks or a Goal. The default DSH installation does not load this plugin.

## Enable the plugin

From a source checkout, build the artifacts and start the Web profile with the optional overlay:

```sh
pnpm run build:artifacts
pnpm dsh web --patch apps/cli/config/examples/task-mail.overlay.yml
```

Open **Plugins → Outgoing mail**. Enter the SMTP host, port, TLS or STARTTLS mode, username, From address and a provider app password. Use the values documented by your email provider. **Connect** verifies authentication without sending a message; it starts with no recipients and reports disabled.

## Send a message

Enter recipients separated by commas, a subject and a plain-text message. Choose **Send message**. Manual sending works while reports are off and does not start or resume a task. SMTP acceptance does not establish inbox delivery; check delivery before retrying after an uncertain result.

## Receive task reports

Choose recipients, enable **Report completion, failure and requests for attention**, then save. The plugin observes Goal completion and blocking, agent errors, approval requests and user questions. Approval and question notices also work in ordinary conversations without a Goal. A report does not approve an action or answer a question; open DSH to handle it.

Reports contain only a generic status and round count. Objectives, conversation text, file contents, tool arguments, credentials and error details are omitted. Delivery goes through your SMTP provider to the saved recipients. The app must stay running; failures are shown in the mail page and are not retried automatically.

## Stored data

The configured credential provider stores the SMTP account, app password, recipients and report preference in one `task-mail/account` record. Storage protection depends on the provider. The password is not returned to the page or added to model prompts or Session history. **Disconnect and delete saved account** removes the record and cancels queued reports and active sends. Already accepted messages cannot be recalled.

Non-owner Remote callers cannot use the mailbox. This plugin adds no model tools, inbox, OAuth sign-in, attachments or reply commands. Its [package README](../../../packages/experimental/task-mail/README.md) documents the timeout and lifecycle settings.
