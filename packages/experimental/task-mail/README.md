---
description: "Optional outgoing SMTP mail and task-status reports."
kind: "package-reference"
---

# @deepseek-ai/dsh-task-mail

English | [中文](README.zh.md)

## Summary

Compose this experimental plugin explicitly to add **Outgoing mail** to the Plugins page. Connect an SMTP account with a provider app password, choose recipients, and send a plain-text message. Manual sending does not create, resume or require a Goal. The default product does not load this plugin.

See the [outgoing-mail guide](../../../docs/user/guide/task-mail.md) for account setup and report preferences.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Further Exploration](#further-exploration)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

<a id="use-this-package"></a>
## Use this package

From a source checkout, build the artifacts and launch the Web profile with the example overlay:

```sh
pnpm run build:artifacts
pnpm dsh web --patch apps/cli/config/examples/task-mail.overlay.yml
```

The Host needs `credentials` and `typert`; the browser needs the existing Plugins page, Remote connection and access services. `taskMail` methods reject non-owner Remote callers, even if a sharing policy would otherwise expose the namespace. Trusted in-process callers can also use the service. TLS and STARTTLS both require a verified certificate and encrypted authentication. Connecting verifies the login without sending a message and resets recipients and reports to empty/off.

Automatic reports are opt-in. After saving recipients and enabling reports, Goal completion or blocking, agent errors, approval requests and user questions can queue a report. Approval and question reports also work without a Goal service. Reports do not answer an approval, interrupt a pending question, start a task or change an approval policy.

### Data handling

The configured credential provider stores one `task-mail/account` grant containing the SMTP host, port, encryption mode, username, app password, From address, recipients and report preference. Storage protection depends on that provider. The password never appears in `state()`, model prompts or Session history. Disconnect deletes the grant and cancels queued reports and aborts active message sends; mail already accepted by a provider cannot be recalled.

A manual message sends its chosen recipients, subject and text through the configured SMTP provider. An automatic report sends only a generic status and round count to saved recipients. Reports omit objectives, conversation text, files, credentials, tool arguments and error details. SMTP diagnostics exposed to the browser are redacted. File and URL attachment access and SMTP debug logging are disabled.

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Configuration and lifecycle</summary>


`connectionTimeoutMs` defaults to 15000, `socketTimeoutMs` to 25000, `maxQueuedReports` to 50 and `dedupeLimit` to 500. Account and recipient changes invalidate pending reports. Plugin disposal aborts active sends, withdraws event subscriptions and waits for owned SMTP verification, delivery and credential writes to settle. In-flight login verification may finish under the configured SMTP timeouts; account changes invalidate its result before storage. Recent delivered event identities are kept in memory for deduplication; restarting clears that memory.

</details>

<a id="further-exploration"></a>
## Further Exploration

- [Outgoing-mail guide](../../../docs/user/guide/task-mail.md): connect and send.
- [Credential provider](../../credentials/credentials/README.md): storage ownership.
- [Remote protocol](../../typert/protocol/README.md): authenticated service calls.

<a id="model-experience"></a>
## Model Experience

None, as this plugin observes task events and serves an owner-operated mailbox without adding model tools or prompt content.

#### KV Cache effect

No model request is added or changed, so this plugin does not affect prompt prefixes or KV-cache reuse.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

The mailbox supports outgoing SMTP mail:

- It does not synchronize an inbox or support reply commands, OAuth login, attachments or delivery receipts.
- The app must remain running for reports; suspended or closed hosts cannot deliver them.
- Successful SMTP acceptance does not establish inbox delivery. Failed reports are visible through the last-delivery result and are not retried automatically; review delivery before manually resending.
- Other UI locales currently use the English labels.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers</summary>

AI assistance covers the plugin design, implementation, tests and documentation.

The [outgoing-mail decision](../../../.agents/notes/implemented/feature/2026-12-23-optional-outgoing-task-mail.md) records why recipients and reports require separate opt-in and why reports omit conversation content.

</details>
