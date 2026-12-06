# dsh-composer-snippets · 快捷片段

[English](../README.md) · [中文](./README.zh-CN.md)

为 **DeepSeek Harness** 输入框准备的提示词、命令和示例片段库。把常用文本保存为
Markdown 文件，通过简短的斜杠触发词快速插入，不用反复重打或翻找笔记。

输入 `/` 会打开 Harness 自带的触发菜单；本插件在菜单里增加一个 **Snippets**
分组。选中一行后，输入的触发词会被替换为片段正文。插入只填充草稿，不会直接发送。

- **菜单插入**：输入 `/`，在 **Snippets** 分组中筛选并选择。
- **短触发**：输入 `/standup` 后按 **空格**，触发词直接展开为可编辑的正文。
- **在应用内管理**：从左侧栏打开 **Snippets**，新建、编辑、复制或删除 Markdown
  文件；随插件附带的示例保持只读，页面会注明它所在的目录。
- **你自己的文件**：片段是带 frontmatter 的普通 Markdown，默认放在
  `~/.dsh/snippets`。
- **不调用模型**：插入在本地完成，插件不会自行发起模型请求。

## 快速开始

需要 DeepSeek Harness `>=0.2.1-rc.3 <0.3.0-0`。当前版本：
[npm 上的最新版本](https://www.npmjs.com/package/dsh-composer-snippets)。

在桌面版或 Web 界面打开 **Plugins → Install**，填入 `dsh-composer-snippets`；
或在终端中执行：

```sh
dsh plugin --profile <名称> add dsh-composer-snippets
```

然后刷新页面（新的浏览器端代码需要刷新一次）。开发时也可以链接本地检出：

```sh
dsh plugin --profile <名称> add /absolute/path/to/dsh-composer-snippets
```

在 **Plugins → Discover → Index sources** 中加入插件市场索引：

```
https://raw.githubusercontent.com/Stijnus/dsh-composer-snippets/main/market-index.json
```

## 使用

1. **浏览**：在输入框输入 `/`，从 **Snippets** 分组选择一行。继续输入可按
   触发词、标题、别名或标签筛选。
2. **短触发**：输入 `/standup` 后按 **空格**；触发词展开为片段正文，消息不会
   发送。菜单打开并高亮匹配行时，回车也会插入同样的正文。
3. **查看列表**：运行 `/snippets` 命令，查看所有触发词、别名、扫描的目录和
   解析警告。

插入的正文可以直接编辑，光标停在末尾。内置命令占用同一个触发词时（例如
`/model`），内置命令优先；片段仍会出现在 Snippets 分组中。

## 管理片段

插件在左侧栏加入 **Snippets** 入口，页面上会列出所有已加载片段，并直接编辑文件：

- **新建片段**：保存时把 `<触发词>.md` 写进写入目录（默认 `~/.dsh/snippets`），
  下次打开菜单即可看到。
- **编辑**：直接重写文件。修改触发词只改 frontmatter，文件名和 id 不变；手写
  的未知 frontmatter 键会保留。
- **复制**：随插件或项目目录提供的片段为只读，页面会注明它位于哪个目录；用
  「复制一份」把内容复制到你的目录后再改。别名不会一起复制（仍属于原片段），
  kind 和 order 会保留。
- **删除**：确认后删除文件。
- **⌘S / Ctrl+S** 可在页面任意位置保存，页脚会标记未保存的修改。

保存会把 frontmatter 归一化为插件支持的字段（`title`、`description`、`kind`、
`tags`、`aliases`、`trigger`、`order`）；未知键及其缩进值会保留，其余位置的
手写注释会丢失。写入仅限所有者，受 `maxFileBytes` 限制，并拒绝 `..` 路径、
符号链接和重复的触发词或别名。

## 片段目录格式

一个片段就是一个 Markdown 文件。文件开头的 frontmatter 定义触发词，后面的正文
就是插入内容：

```markdown
---
title: 每日站会
description: 总结昨天、今天和阻塞项
kind: prompt
tags: [daily, status]
aliases: [su, ds]
trigger: standup
order: 10
---
根据当前工作区和对话内容，帮我写今天的站会总结。

分三节：昨天、今天、阻塞项。
```

### 读取位置

按顺序扫描目录，触发词冲突时先出现的生效；配置的目录排在默认目录之前。

| 顺序 | 目录 | 用途 |
| --- | --- | --- |
| 1 | 配置里的 `directories` | 项目或团队片段 |
| 2 | `~/.dsh/snippets`（或 `$DSH_HOME/snippets`） | 个人片段 |
| 3 | `<本包>/snippets` | 随插件提供的示例 |

在 `cordis.patch.yml` 中追加目录：

```yaml
- insert:
    - id: composer-snippets
      name: dsh-composer-snippets
      config:
        directories:
          - '/absolute/path/to/a/project/.dsh/snippets'
        # replaceDefaults: true   # 只用配置目录，丢弃两个默认目录
```

配置目录会加在默认目录之前，因此新增一个项目目录不会隐藏个人片段和示例。设置
`replaceDefaults: true` 则只使用配置目录。相对路径相对于 Harness 进程的工作
目录，建议使用绝对路径或 `~/...`。支持最多四层子目录，只读取 `.md` 文件，
跳过点文件。

### frontmatter 字段

| 字段 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `trigger` | 字符串 | 文件名主干 | `/` 后的触发词；去掉开头 `/`，空格转 `-`；小写后需匹配 `^[a-z0-9][a-z0-9._-]*$`。 |
| `aliases` | 字符串或列表 | 无 | 同一片段的额外拼写，例如 `[su, ds]`；只在直接输入时展开，不在菜单中单独显示。 |
| `title` | 字符串 | 由触发词生成 | 菜单行标题。 |
| `description` | 字符串 | 正文第一行 | 菜单行描述，截断到 160 字符。 |
| `kind` | 字符串 | `prompt` | 分类标签，例如 `prompt`、`command`、`example`；当前仅作元数据。 |
| `tags` | 字符串或列表 | 无 | 可搜索的标签，预留给后续筛选。 |
| `order` | 数字 | `1000` | 菜单排序，越小越靠前。 |
| `enabled` | 布尔 | `true` | 设为 `false`（或 `"false"`）时保留文件但不加载。 |

解析器只支持少量 YAML 子集：`key: value`、行内数组 `[a, b]`、块列表 `- a`、
带引号或不带引号的标量、布尔值和 `#` 注释；不支持嵌套映射和多行折叠值。与
YAML 一致，空白后的 `#` 会开始注释，值里含 `#` 时请加引号
（`title: "Fix bug #42"`）。空的 frontmatter（`---` / `---`）是允许的。

### 占位符

插入时按浏览器本地时间展开：

| 占位符 | 结果 |
| --- | --- |
| `{{date}}` | `2026-12-05` |
| `{{time}}` | `14:32` |
| `{{datetime}}` | `2026-12-05 14:32` |
| `{{weekday}}` | `Friday` |

未知的 `{{...}}` 保持原样。

### 示例与限制

随包提供七个示例：`/standup`、`/review`、`/verify`、`/tests`（别名 `/test`）、
`/explain-error`（别名 `/explain`、`/why`）、`/wrap-up`（别名 `/wrap`、`/wu`）、
`/explain-this`。可复制到 `~/.dsh/snippets` 后自由修改。

- 单个文件最大 64 KiB，最多 500 个片段，最多四层子目录。
- 空正文、不可用触发词和超限文件会被跳过并在 `/snippets` 中显示警告。
- 触发词或别名重复时，先扫描到的生效，后面的被跳过。

## 配置

| 键 | 默认值 | 说明 |
| --- | --- | --- |
| `directories` | 无 | 额外的片段目录，排在默认目录之前。 |
| `replaceDefaults` | `false` | 只用 `directories`，丢弃 `~/.dsh/snippets` 和示例目录。 |
| `writeDirectory` | 个人目录 | 管理页写入的目录。扫描列表里有 `~/.dsh/snippets` 时用它，否则用第一个扫描目录；必须是已扫描的目录。 |
| `maxFileBytes` | `65536` | 单文件大小上限（512 B–1 MiB）。 |
| `maxSnippets` | `500` | 片段总数上限（1–5000）。 |
| `cacheTtlMs` | `1500` | Host 复用一次扫描结果的时长。 |

目录内容由仅限所有者的 `GET /snippets/catalog` 端点提供；浏览器缓存约 1.5 秒，
因此修改文件后下一次打开菜单或展开触发词即可看到。读取失败时保留上次成功的
目录，并在控制台记录一次警告。

## 已知限制

- 仅支持 Web 与桌面版输入框，暂无 CLI 或 SDK 入口。
- 只使用 `/` 触发；菜单分组标题固定为英文 “Snippets”，当前构建没有分组标题
  本地化的插件钩子。
- 别名可通过空格展开，但菜单中只显示主触发词。
- 空格展开只接受单独的触发词；`/standup extra text` 会按普通消息处理。
- 菜单关闭时，对已加载的触发词按回车只会显示插入提示，不会展开；这是当前提交
  状态机的限制。片段目录尚未加载时会按普通消息处理，不会阻塞发送。
- 占位符只有上述四个，没有光标位置或选中文本占位符。
- 管理页只写入一个目录；项目或自定义目录中的片段在页面上为只读，页面会注明其
  所在目录，需要先复制才能修改。
- 保存会重写 frontmatter：未知键会连同其缩进值或列表项一起保留，但块内其他位置的注释不会保留。
- 不会预先检测与内置命令、技能的触发词冲突，请避免重名。
- 暂无面向模型的工具，片段是面向用户的插入功能。

## 相关链接

- 英文说明（完整细节）：[README.md](../README.md)
- 更新记录：[CHANGELOG.md](../CHANGELOG.md)
- 发布流程：[RELEASING.md](../RELEASING.md)

<sub>同系列插件：[情绪板](https://github.com/Stijnus/dsh-moodboard) · [输入补全](https://github.com/Stijnus/dsh-composer-predictions) · [移动到工作区](https://github.com/Stijnus/dsh-move-to-workspace) · [工作区状态](https://github.com/Stijnus/dsh-workspace-status) · [提示词改写](https://github.com/Stijnus/dsh-prompt-optimizer)</sub>

<sub>⭐ 如果它帮你省了一步，点个 star 能让更多 DSH 用户发现它。</sub>
