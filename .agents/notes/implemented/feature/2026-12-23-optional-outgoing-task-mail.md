# Agent Note: Optional outgoing task mail

Status: implemented

English | [中文](2026-12-23-optional-outgoing-task-mail.zh.md)

## Problem

Users working away from DSH need to learn when a task completes or needs their attention. They also need to send a message without activating a Goal. Email introduces a user-selected external destination and account credentials, so task execution alone cannot imply permission to send reports.

## Decision

The experimental [task-mail plugin](../../../../packages/experimental/task-mail/README.md) is explicitly composed and absent from default products. Manual sending uses the owner's recipients and message. Automatic reports require a separately saved recipient list and opt-in setting; a newly connected account starts with neither. Reports send generic status and round counts through the configured SMTP provider, without objectives, conversation excerpts, files, tool arguments or error details.

The configured credentials provider owns account storage. The Remote state excludes the password, and non-owner Remote callers cannot use the mailbox. Existing task and human-interaction events trigger reports without changing task or approval decisions. Disconnect deletes the saved account and aborts pending sends; already accepted mail cannot be recalled.

## Alternatives considered

**Enable reports on login.** A successful SMTP login establishes account access, not the intended recipients or permission to send task notices.

**Include conversation excerpts.** Generic notices meet the initial attention-reporting need without adding private task content to email.

**Combine incoming mail and reply commands.** Inbox access and remote task decisions require different authorization and lifecycle rules. The outgoing mailbox does not acquire these capabilities.

## Consequences

Users handle approvals and questions in DSH. Reports require a running Host and have no automatic retry or inbox receipt. The credentials provider determines protection at rest. Host and Client tests cover explicit sending, report delegation, owner access, redacted failures and disposal; the real local TLS SMTP fixture covers certificate rejection before authentication and cancellation during delivery.
