# 发件邮箱

[English](task-mail.md) | 中文

显式启用实验性的 task-mail 插件后，可以从“插件”页面发送邮件。手动发信不需要持续任务或 Goal。默认 DSH 安装不会加载这个插件。

## 启用插件

在源码检出目录中构建产物，然后使用可选覆盖文件启动 Web 配置：

```sh
pnpm run build:artifacts
pnpm dsh web --patch apps/cli/config/examples/task-mail.overlay.yml
```

打开 **Plugins → Outgoing mail**，填写 SMTP 主机、端口、TLS 或 STARTTLS、用户名、发件地址和供应商应用密码。使用邮箱供应商公布的配置。**Connect** 只验证登录，不会发送邮件；连接后收件人为空，自动报告关闭。

## 发送邮件

填写以逗号分隔的收件人、主题和纯文本正文，然后选择 **Send message**。关闭自动报告时也能手动发信；此操作不会启动或恢复任务。SMTP 接受邮件不代表邮件已经进入收件箱；结果不明确时，重试前先检查送达情况。

## 接收任务报告

选择收件人，启用 **Report completion, failure and requests for attention**，然后保存。插件观察 Goal 完成或阻塞、Agent 错误、审批请求和用户问题。普通对话没有 Goal 时，也能发送审批和问题通知。报告不会批准操作或回答问题，需要回到 DSH 处理。

报告只包含一般状态和轮次，不包含目标、对话正文、文件内容、工具参数、凭据和错误细节。邮件经配置的 SMTP 供应商发送给保存的收件人。应用必须保持运行；发信失败会显示在邮箱页面，不会自动重试。

## 保存的数据

配置的凭据提供者把 SMTP 账户、应用密码、收件人和报告选项保存在一个 `task-mail/account` 记录中。存储保护由提供者决定。密码不会返回页面，也不会进入模型提示词或 Session 历史。**Disconnect and delete saved account** 会删除记录，取消排队报告和正在发送的邮件；已经被供应商接受的邮件不能撤回。

非所有者 Remote 调用者不能使用邮箱。插件没有添加模型工具、收件箱、OAuth 登录、附件或回复指令。[包 README](../../../packages/experimental/task-mail/README.zh.md) 说明超时和生命周期设置。
