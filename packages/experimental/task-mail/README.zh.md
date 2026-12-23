---
description: "可选的 SMTP 发信与任务状态报告。"
kind: "package-reference"
---

# @deepseek-ai/dsh-task-mail

[English](README.md) | 中文

## 概述

显式组合这个实验性插件后，“插件”页面会出现 **Outgoing mail**。使用邮箱供应商的应用密码连接 SMTP 账户，选择收件人，然后发送纯文本邮件。手动发信不会创建、恢复或要求 Goal。默认产品不会加载此插件。

账户设置和报告选项见[发件邮箱指南](../../../docs/user/guide/task-mail.zh.md)。

## 目录

- [使用此包](#use-this-package)
- [了解实现](#understand-the-implementation)
- [进一步探索](#further-exploration)
- [模型体验](#model-experience)
- [已知限制与暂缓工作](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

<a id="use-this-package"></a>
## 使用此包

在源码检出目录中构建产物，然后使用示例覆盖文件启动 Web 配置：

```sh
pnpm run build:artifacts
pnpm dsh web --patch apps/cli/config/examples/task-mail.overlay.yml
```

Host 需要 `credentials` 和 `typert`；浏览器需要现有的插件页面、Remote 连接和访问服务。`taskMail` 方法拒绝非所有者 Remote 调用者，即使共享策略允许访问该命名空间。受信任的进程内调用者也可以使用此服务。TLS 和 STARTTLS 都要求验证证书并加密身份验证。连接只验证登录，不会发信，并将收件人和报告重置为空和关闭。

自动报告需要主动启用。保存收件人并启用报告后，Goal 完成或阻塞、Agent 错误、审批请求和用户问题可以排队发送报告。没有 Goal 服务时，也能发送审批和问题报告。报告不会回答审批、中断待答问题、启动任务或更改审批策略。

### 数据处理

配置的凭据提供者把 SMTP 主机、端口、加密模式、用户名、应用密码、发件地址、收件人和报告选项保存在一个 `task-mail/account` 授权记录中。存储保护由该提供者决定。密码不会出现在 `state()`、模型提示词或 Session 历史中。断开连接会删除记录、取消排队报告并中止正在发送的邮件；供应商已经接受的邮件不能撤回。

手动邮件通过配置的 SMTP 供应商发送用户选择的收件人、主题和正文。自动报告只向保存的收件人发送一般状态和轮次，不包含目标、对话正文、文件、凭据、工具参数或错误细节。暴露给浏览器的 SMTP 诊断经过脱敏。文件和 URL 附件访问及 SMTP 调试日志均已禁用。

<a id="understand-the-implementation"></a>
## 了解实现

<details>
<summary>配置和生命周期</summary>


`connectionTimeoutMs` 默认为 15000，`socketTimeoutMs` 默认为 25000，`maxQueuedReports` 默认为 50，`dedupeLimit` 默认为 500。账户和收件人变更会使待发送报告失效。卸载插件会中止正在发送的邮件、撤销事件订阅，并等待其负责的 SMTP 登录验证、发信和凭据写入结束。正在进行的登录验证可能在配置的 SMTP 超时内结束；账户变更会在结果保存前使其失效。近期已发送事件的标识保存在内存中用于去重；重启会清空这些记录。

</details>

<a id="further-exploration"></a>
## 进一步探索

- [发件邮箱指南](../../../docs/user/guide/task-mail.zh.md)：连接和发信。
- [凭据提供者](../../credentials/credentials/README.zh.md)：存储归属。
- [Remote 协议](../../typert/protocol/README.zh.md)：经过认证的服务调用。

<a id="model-experience"></a>
## 模型体验

无，因为此插件只观察任务事件并提供所有者操作的邮箱，不添加模型工具或提示词内容。

#### KV 缓存影响

插件不会添加或改变模型请求，因此不影响提示词前缀或 KV 缓存复用。

## 已知限制与暂缓工作

<a id="known-limitations-and-deferred-work"></a>

邮箱支持 SMTP 发信：

- 不同步收件箱，没有回复指令、OAuth 登录、附件或送达回执。
- 应用必须保持运行才能发送报告；挂起或关闭的 Host 无法发信。
- SMTP 接受邮件不代表邮件已经进入收件箱。失败报告通过最近一次发信结果显示，不会自动重试；手动重发前应先检查送达情况。
- 其他界面语言目前使用英文标签。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者工作背景</summary>

AI 辅助覆盖插件设计、实现、测试和文档。

[发件邮箱决策](../../../.agents/notes/implemented/feature/2026-12-23-optional-outgoing-task-mail.zh.md) 记录收件人和报告需要分别主动配置，以及报告不包含对话内容的原因。

</details>
