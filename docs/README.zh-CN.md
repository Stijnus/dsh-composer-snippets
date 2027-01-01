# dsh-composer-snippets · 快捷片段

[English](../README.md) · [中文](./README.zh-CN.md)

[![npm](https://img.shields.io/npm/v/dsh-composer-snippets)](https://www.npmjs.com/package/dsh-composer-snippets)
[![license](https://img.shields.io/npm/l/dsh-composer-snippets)](../LICENSE)

> **你最常用的提示词，一个按键就能插入。** 为 **DeepSeek Harness** 输入框准备的本地优先
> 片段库：普通 Markdown 文件、两种插入方式、应用内管理页，以及一个能从你最近一天真正
> 反复使用的提示词里生成新片段的 **灵感** 页。

每个片段都是你自己的文件。输入 `/`，在 **Snippets** 分组里选择；或输入 `/standup`
后按 **空格**，正文就会进入草稿，可继续编辑，不会直接发送。打开左侧栏的
**快捷片段** 可以搜索、编辑、复制和删除文件；打开 **灵感** 页，可以让模型读取你最近
一天的提示词，并起草你还没有保存的片段。

| | |
| --- | --- |
| **插入** | `/` 菜单，或 `/触发词` + **空格**（别名同样展开） |
| **存放** | `~/.dsh/snippets` 中的 Markdown + frontmatter，一个片段一个文件 |
| **管理** | 侧边栏 → **快捷片段**：搜索、新建、编辑、复制、删除、`⌘S` |
| **发现** | 侧边栏 → **快捷片段 → 灵感**：对你最近的提示词发起一次显式模型调用 |
| **默认本地** | 插入、列表、编辑和保存都不会调用模型 |
| **不锁定** | 纯文件：可版本管理、可同步、可用任何编辑器修改 |

## 演示

[![快捷片段 · 8 秒预告](https://cdn.jsdelivr.net/gh/Stijnus/dsh-composer-snippets@main/docs/demo-hero.gif)](https://cdn.jsdelivr.net/gh/Stijnus/dsh-composer-snippets@main/docs/demo.mp4)

<sub>8 秒预告 · 完整 35 秒 1080p 演示：
[docs/demo.mp4](https://cdn.jsdelivr.net/gh/Stijnus/dsh-composer-snippets@main/docs/demo.mp4)。
包含片段库与搜索、在 `/` 菜单中插入、`/standup` + 空格触发、编辑并保存文件、
只读的项目片段，以及最近 24 小时的灵感页。</sub>

![快捷片段管理页：左侧是可搜索的片段库，右侧是 frontmatter 与正文编辑器](https://raw.githubusercontent.com/Stijnus/dsh-composer-snippets/main/docs/preview.jpg?v=0.3.2)

<sub>**片段库** 页：左侧搜索片段，右侧编辑 frontmatter 和正文。自己目录里的片段保存时直接写回 Markdown 文件。</sub>

> **0.3.2 说明：** 该版本的 npm README 仍引用已删除的 `docs/demo.gif`，
> 因此 0.3.2 的 npm 页面在下次发布前会显示损坏的演示图。上面的预告与完整
> MP4 就是它的替代。

[演示](#演示) · [快速开始](#快速开始) · [使用](#使用) · [示例](#示例) · [灵感](#从自己的提示词找灵感) · [格式](#片段格式) · [配置](#配置) · [已知限制](#已知限制)

## 为什么是它

一个片段库只有比重新打字更快才值得留下。它围绕两件事设计：**插入速度**和
**文本归属**。

- **一种片段库，两种速度。** 不确定有哪些片段时输入 `/` 浏览；已经记得名字时用
  空格直接展开。两者插入的是同一个文件。
- **应用内有真正的管理页。** 搜索片段库，并排编辑 frontmatter 和正文，把只读示例
  复制到自己的目录，确认后删除，在页面任意位置按 `⌘S` / `Ctrl+S` 保存。
- **你的文件，你的工具。** 片段就是带一小段 frontmatter 的普通 Markdown。`git`、
  dotfiles、编辑器宏或自己写的脚本都能用。没有数据库、没有账号、没有同步服务。
- **团队提示词不需要服务器。** 把插件指向仓库里的 `.dsh/snippets` 目录，打开该项目
  的人就都能用同一批触发词。项目片段在应用里是只读的，不会有人误改团队的版本。
- **灵感来自你自己的工作。** 灵感页读取你最近 24 小时的提示词，找出反复重写的内容，
  提出片段草稿和库里还没有的提示词模式；当两个现有片段重叠时，还会给出合并版本。
  在你选择之前，什么都不会保存。
- **快，而且安静。** 插入在本地完成，即时生效。插件里唯一一次模型调用，是你在灵感页
  主动发起的那次。

## 快速开始

> **最低要求：DeepSeek Harness 0.4.0-rc.1。** Harness 0.3.x 请留在
> `dsh-composer-snippets@0.3.4`。

需要 **DeepSeek Harness `>=0.4.0-rc.1 <0.5.0-0`**（桌面版或 Web 界面）。
当前版本：[npm 上的最新版本](https://www.npmjs.com/package/dsh-composer-snippets)。

### 在应用内安装

1. 打开 **Plugins → Add plugin**。
2. 填入 `dsh-composer-snippets` 并确认。
3. 刷新页面一次——新插件的浏览器端代码需要重新加载。

### 命令行安装

```sh
dsh plugin --profile web add dsh-composer-snippets
```

把 `web` 换成你的 profile 名称，然后刷新页面。

### 链接本地工作副本

开发插件时很有用；应用读取的是你当前的工作副本。

```sh
dsh plugin --profile web add /absolute/path/to/dsh-composer-snippets
```

### 通过插件索引安装

在 **Plugins → Discover → Index sources** 中加入下面的地址，即可在应用内的浏览器里
看到这个插件：

```
https://raw.githubusercontent.com/Stijnus/dsh-composer-snippets/main/market-index.json
```

### 确认安装成功

1. 打开左侧栏的 **快捷片段**——片段库会列出三个内置示例和 `~/.dsh/snippets` 里
   已有的内容。
2. 在输入框输入 `/`，确认出现 **Snippets** 分组。
3. 输入 `/standup` 后按 **空格**，触发词应变成站会提示词，并且不会发送。

### 如果没有出现

- **没有 Snippets 分组。** 刷新页面——浏览器端代码在刷新后加载。确认插件已在
  **Plugins** 中启用，且 Harness 版本在支持范围内。
- **没有 `/standup`。** 运行 `/snippets` 查看实际加载的片段和来源。个人目录中同名
  触发词会覆盖内置示例。
- **保存不可用。** 配置的 `writeDirectory` 不在已扫描目录中；把它加入
  `directories`，或改为某个已扫描目录。

## 使用

### 插入片段

两条路径，插入的是同一个文件：

| 路径 | 操作 | 适合 |
| --- | --- | --- |
| **菜单** | 输入 `/`，继续输入以筛选，然后选择一行 | 浏览和发现 |
| **空格触发** | 输入 `/standup` 后按 **空格** | 每天都会用到的触发词 |

![在输入框输入 /standup：Snippets 分组在草稿上方显示 Daily standup 一行](https://raw.githubusercontent.com/Stijnus/dsh-composer-snippets/main/docs/composer.jpg?v=0.3.2)

<sub>输入 `/` 并筛选：菜单显示每个片段的标题、触发词和描述，草稿始终可编辑。</sub>

- 菜单可按 **触发词、标题、别名和标签** 筛选。
- 别名和触发词用法完全一样：`/su` + **空格** 会展开 `/standup`。
- 菜单打开并高亮匹配行时，**回车** 也会插入同样的正文。
- 插入会把正文以纯文本填入草稿，光标停在末尾。在你提交之前 **不会发送**，所以可以
  先修改再发。

几条值得知道的规则：

- **内置命令优先。** 如果某个内置命令已经占用同一个名字（例如 `/model`），打开的是
  命令而不是片段；片段仍会出现在 Snippets 分组中。请避免与内置命令或技能重名。
- **空格只接受单独的触发词。** `/standup extra text` 会按普通消息处理，不会展开。
- **回车用于菜单。** 菜单关闭时，对已加载的触发词按回车只会显示插入提示，请用空格。
- **菜单里只显示主触发词。** 别名是展开快捷键。

运行 `/snippets` 命令可以查看所有已加载的触发词、别名、扫描过的目录和文件警告。

### 第一个片段

一个片段可以只有一个 Markdown 文件。创建 `~/.dsh/snippets/standup.md`：

```markdown
根据本次会话，总结 {{date}}（{{weekday}}）的进展。

分三节：
- 昨天：改了什么，尽量给出文件或 commit。
- 今天：最有价值的下一步，按影响排序。
- 阻塞项：等待决策、权限或评审的事项；没有就写「无」。

控制在 150 字以内，不要编造仓库或对话里看不到的工作。
```

这就是整个文件。**文件名就是触发词**，所以 `/standup` + **空格** 就能插入，
`{{date}}` / `{{weekday}}` 会在插入时填充。不需要 frontmatter。

想要更友好的菜单标题、别名、标签或排序时，再加上 frontmatter：

```markdown
---
title: 每日站会
description: 总结昨天、今天和阻塞项
kind: prompt
tags: [daily, status]
aliases: [su, ds]
order: 10
---
根据当前工作区和对话内容，帮我写今天的站会总结。
```

### 在应用内管理片段库

打开左侧栏的 **快捷片段**。**片段库** 页列出所有已加载片段，并直接编辑文件：

- **新建片段** 新建空白文件。**保存** 把 `<触发词>.md` 写入写入目录（默认
  `~/.dsh/snippets`），下次打开菜单即可看到。
- **编辑** 直接重写文件。修改触发词只改 frontmatter，文件名和 id 不变。
- **复制一份** 把内置或项目片段复制到你的目录，保留 kind 和 order，不改动原文件；
  别名仍属于原片段，不会一起复制。
- **删除** 确认后删除文件。
- 在页面任意位置按 **⌘S / Ctrl+S** 保存；切换片段前，页脚会提示未保存的修改。

写入目录之外的文件是只读的，页面会显示 **复制一份** 而不是 **保存**，并注明片段
来自哪个目录。保存会把插件自己的 frontmatter 字段归一化，保留你手写的未知键，以
仅所有者可读写的权限写入，并拒绝 `..` 路径、符号链接和重复的触发词或别名。

## 示例

把下面任意一个文件复制到 `~/.dsh/snippets/<触发词>.md`，或把正文粘贴进
**新建片段**。正文只是起点：改到像你自己会说的话为止。

### `/review` — 审查当前改动

```markdown
---
title: 审查当前改动
description: 审查工作区 diff 的正确性、回归和缺失的测试
kind: prompt
tags: [quality, review]
aliases: [cr]
---
审查当前工作区的改动。

- 先读 diff，再读判断所需的周边代码。
- 按严重程度列出问题：正确性、回归、边界情况、缺失的测试。
- 每条问题都标出 path:line，并说明会导致的具体故障。
- 改动没问题时就说「未发现问题」，不要编造。
- 这一轮不要修改文件。
```

### `/handoff` — 交给下一个会话

```markdown
---
title: 交接给下一个会话
description: 为接手的人写一份紧凑的交接说明
kind: prompt
tags: [session, handoff]
aliases: [ho]
---
为下一个会话写一份交接说明。

分节：
- 目标：一句话说明要达成的结果。
- 已完成：改了什么，尽量给出文件路径和 commit。
- 未完成：尚未完成、失败或未验证的部分，以及复现方式。
- 下一步：最值得执行的一条命令或修改，并说明原因。

控制在 200 字以内，不要复述整段对话。
```

### `/incident` — 把排查整理成记录

```markdown
---
title: 事故记录
description: 把这次排查整理成一条简短的事故记录
kind: prompt
tags: [ops, incident]
order: 30
---
写一条 {{date}} 的事故记录。

分节：
- 影响：谁或什么受影响，持续了多久。
- 原因：机制，而不只是现象。
- 时间线：关键改动和发现，最新的在最后。
- 修复：改了什么，以及证明有效的测试或检查。
- 后续：现在最值得做的最小预防措施。

只使用本次会话中的证据；未验证的内容标注「未验证」。
```

### `/release-notes` — 根据 commit 起草发布说明

```markdown
---
title: 发布说明
description: 根据上一个 tag 以来的 commit 起草发布说明
kind: prompt
tags: [release, changelog]
---
根据上一个 git tag 以来的 commit 起草发布说明。

- 按用户可见的变化分组：新增、变更、修复、移除。
- 每条一行，用祈使句，标题里不要出现 commit hash。
- 破坏性变更和迁移放在最前面，并给出要执行的命令。
- 纯重构和依赖升级除非改变行为，否则跳过。

最后用一句话说明已经使用上一个版本的用户该如何升级。
```

### 随包提供的三个示例

安装插件后还会得到三个可直接使用的示例：

| 触发词 | 别名 | 作用 |
| --- | --- | --- |
| `/standup` | `/su`、`/ds` | 根据工作区总结昨天、今天和阻塞项 |
| `/explain-error` | `/explain`、`/why` | 诊断一个错误并给出最小的安全修复 |
| `/wrap-up` | `/wrap`、`/wu` | 总结本次会话、未完成事项和下一步 |

它们在包目录中，管理页里是只读的——用 **复制一份** 保存到自己的目录再改。

## 从自己的提示词找灵感

**灵感** 页让片段库开始为你工作：它读取你已经发过的提示词，找出反复重写的那些，
并起草本可以替你省下这些输入的片段。

打开 **快捷片段 → 灵感**，点击 **查找片段**。

![灵感页：提示词教练卡片显示最近 24 小时、最近会话数和「查找片段」按钮](https://raw.githubusercontent.com/Stijnus/dsh-composer-snippets/main/docs/ideas.jpg?v=0.3.2)

<sub>**灵感** 页。对最近一天的提示词发起一次显式模型调用；每份结果都是需要你选择保存的草稿。</sub>

- **读取什么。** 最近 24 小时所有工作区的提示词，优先读取最新会话；完全重复的提示词
  会被分组并计数。子智能体会话、从父会话继承的提示词、`/命令` 和 Harness 注入的
  文本会被排除，因此分叉会话不会重复计算父会话的内容。
- **发送什么。** 最近提示词文本，以及现有片段的触发词、标题、描述和简短正文；这样
  模型不会重复建议你已有的内容。只有你按下按钮时才会发送。
- **得到什么。**
  - **你反复写的提示词**：把重复或相似的提示词合并成一个可复用片段，附使用次数和
    原文示例。
  - **接下来可以尝试的模式**：片段库还没覆盖的提示词写法，并标注 `prediction`、
    `memory`、`list`、`plan`、`review`、`debug` 等模式。
  - **整合片段库**：当两个已保存片段重叠（例如带 `-copy` 的副本）时，给出一个合并
    替代版本。合并了现有片段的草稿会在 **合并** 中列出旧触发词；旧文件不会被
    自动删除。
- **每个结果都是草稿。** **保存** 立即写入生成的 Markdown；**查看并编辑** 先在
  片段库编辑器中打开。已存在的触发词和别名不会被覆盖，冲突的建议会被丢弃。
- **一次调用，有缓存。** 每次分析只发起一次模型请求；相同会话、时间窗、片段库和
  模型的结果缓存 10 分钟。**重新分析** 强制重新请求。
- **有上限。** 每次最多读取 40 个最近会话、150 条提示词，历史扫描最多 20 秒，
  提示词在发送前会截断。所有上限都可配置。

![在已脱敏的演示片段库中生成的灵感结果：两张「你反复写的提示词」草稿和三张「接下来可以尝试的模式」卡片](https://raw.githubusercontent.com/Stijnus/dsh-composer-snippets/main/docs/ideas-results.jpg?v=0.3.2)

<sub>这是脱敏演示片段库中的一次生成结果：两张 **你反复写的提示词** 草稿和三张 **接下来可以尝试的模式** 卡片。每张卡片都带完整正文、触发词和保存 / 查看并编辑按钮。</sub>

**隐私与费用。** 请求走与普通对话相同的模型路由，因此会产生相应的提供商费用。
只有你按下按钮时才会发送提示词文本；结果不会写入会话日志或磁盘，这次调用也不计入
会话的 token 统计。该页需要构建暴露 `ctx.llm` 和 `ctx.sessionQuery`；缺少时页面会
说明不可用，片段库仍可正常使用。

如果不想让它使用会话默认模型，可以固定这条路由：

```yaml
- id: composer-snippets
  name: dsh-composer-snippets
  config:
    suggest:
      provider: deepseek-account
      model: deepseek-flash
```

## 片段格式

一个片段对应一个 Markdown 文件。frontmatter 是可选的；它后面的内容就是插入的正文。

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

### frontmatter 字段

| 字段 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `trigger` | 字符串 | 文件名主干 | `/` 后的触发词；去掉开头 `/`，空格转 `-`；小写后需匹配 `^[a-z0-9][a-z0-9._-]*$`。 |
| `aliases` | 字符串或列表 | 无 | 同一片段的额外拼写，例如 `[su, ds]`；展开方式与触发词相同，但菜单只显示主触发词。 |
| `title` | 字符串 | 由触发词生成 | 菜单行标题。 |
| `description` | 字符串 | 正文第一行 | 菜单行描述，截断到 160 字符。 |
| `kind` | 字符串 | `prompt` | 分类，例如 `prompt`、`command`、`example`；在管理页显示为类型标签。 |
| `tags` | 字符串或列表 | 无 | 可搜索的标签。 |
| `order` | 数字 | `1000` | 菜单排序，越小越靠前。 |
| `enabled` | 布尔 | `true` | 设为 `false`（或 `"false"`）时保留文件但不加载。 |

### 占位符

正文按原样插入，只有下列占位符会按浏览器本地时间在插入时展开：

| 占位符 | 结果 |
| --- | --- |
| `{{date}}` | `2026-12-12` |
| `{{time}}` | `14:32` |
| `{{datetime}}` | `2026-12-12 14:32` |
| `{{weekday}}` | `Friday` |

未知的 `{{...}}` 保持原样。

### 格式细节

<details>
<summary>解析子集、文件上限和冲突规则</summary>

- 解析器只支持少量 YAML 子集：`key: value`、行内数组 `[a, b]`、块列表 `- a`、
  带引号或不带引号的标量、布尔值和 `#` 注释；不支持嵌套映射和多行折叠值。
- 与 YAML 一致，空白后的 `#` 会开始注释，值里含 `#` 时请加引号
  （`title: "Fix bug #42"`）。空的 frontmatter 是允许的。
- 一个文件一个片段。id 是相对路径（保留扩展名，因此 `NOTES.MD` 和 `NOTES.md`
  不会混在一起）加上目录序号，两个根目录里的同名文件不会冲突。
- 单个文件最大 64 KiB，最多 500 个片段，最多四层子目录。只读取 `.md` 文件，跳过
  点文件和点目录。
- 空正文、不可用触发词和超限文件会被跳过并显示警告；`/snippets` 会列出前几条。
- 触发词或别名重复时，先扫描到的目录生效；同一目录内按文件名排序，靠前的文件生效。
- 保存会重写插件自己的 frontmatter 字段；未知键及其缩进值会保留，但保存块中其他
  位置的注释不会保留。

</details>

## 片段目录

目录按顺序扫描，触发词冲突时先出现的生效；配置目录排在默认目录之前。

| 顺序 | 目录 | 用途 |
| --- | --- | --- |
| 1 | 配置里的 `directories` | 项目或团队片段 |
| 2 | `~/.dsh/snippets`（或 `$DSH_HOME/snippets`） | 个人片段 |
| 3 | `<本包>/snippets` | 随包提供的三个示例 |

在 `cordis.patch.yml` 中追加项目目录：

```yaml
- insert:
    - id: composer-snippets
      name: dsh-composer-snippets
      config:
        directories:
          - '/absolute/path/to/a/project/.dsh/snippets'
        # replaceDefaults: true   # 只用配置目录，丢弃个人目录和示例
```

配置目录会加在默认目录之前，因此新增项目目录不会隐藏个人片段和示例。设置
`replaceDefaults: true` 则只使用配置目录。相对路径相对于 Harness 进程的工作目录，
建议使用绝对路径或 `~/...`。

管理页只写入一个目录：扫描列表中有 `~/.dsh/snippets` 时用它，否则用第一个扫描目录。
设置 `writeDirectory` 可以改变它；它必须是已扫描的目录，否则保存会被禁用。项目片段
在应用里保持只读——先 **复制一份** 再修改。

## 配置

所有键都是可选的，写在 `cordis.patch.yml` 中插件的 `config` 下。

| 键 | 默认值 | 说明 |
| --- | --- | --- |
| `directories` | 无 | 额外的片段目录，排在默认目录之前。 |
| `replaceDefaults` | `false` | 只用 `directories`，丢弃个人目录和示例目录。 |
| `writeDirectory` | 个人目录 | 管理页写入的目录；必须是已扫描的目录。 |
| `maxFileBytes` | `65536` | 单文件大小上限（512 B–1 MiB）。 |
| `maxSnippets` | `500` | 片段总数上限（1–5000）。 |
| `cacheTtlMs` | `1500` | Host 复用一次扫描结果的时长。 |

<details>
<summary>灵感页上限（<code>suggest</code>）</summary>

| 键 | 默认值 | 说明 |
| --- | --- | --- |
| `provider` / `model` | 会话默认模型 | 固定灵感页使用的模型路由；两个一起设置。 |
| `windowHours` | `24` | 提示词时间窗（1–168 小时）。 |
| `maxSessions` | `40` | 每次分析读取的最近会话数（1–100）。 |
| `maxPrompts` | `150` | 发送给模型的去重提示词上限（10–400）。 |
| `maxPromptChars` | `280` | 每条提示词保留的字符数（80–2000）。 |
| `maxLibraryItems` | `80` | 作为上下文发送的现有片段数（0–300）。 |
| `maxLibraryBodyChars` | `160` | 每个现有片段的正文摘录长度（0–1000）。 |
| `maxReused` | `6` | 「你反复写的提示词」草稿上限（1–10）。 |
| `maxIdeas` | `6` | 「接下来可以尝试的模式」草稿上限（1–10）。 |
| `maxCleanup` | `2` | 片段库整合草稿上限（0–5；`0` 表示关闭）。 |
| `maxOutputTokens` | `3000` | 模型输出上限（300–8000）。 |
| `timeoutMs` | `60000` | 模型调用超时（5000–180000 毫秒）。 |
| `historyBudgetMs` | `20000` | 历史扫描超时（1000–60000 毫秒）。 |
| `cacheTtlMs` | `600000` | 已完成分析的缓存时间（0–3600000 毫秒）。 |

</details>

目录内容由仅限所有者的 `GET /snippets/catalog` 端点提供；浏览器缓存约 1.5 秒，
因此修改文件后下一次打开菜单或展开触发词即可看到。读取失败时保留上次成功的目录，
并在控制台记录一次警告。

### 插件设置页

在 **My Plugins → 快捷片段 → Settings** 中，可以直接修改插件配置，无需手动编辑
`cordis.patch.yml`：片段目录、**只使用这些目录**（`replaceDefaults`）、保存目录
（`writeDirectory`），以及灵感页的时间窗（`suggest.windowHours`）和可选的模型路由
（`suggest.provider` / `suggest.model`）。保存会通过 Host 的配置编辑器写入当前配置的
插件行，并立即生效；其他数值上限仍可在下面 `cordis.patch.yml` 的 `config` 中设置。

插件页右侧 **Version information** 栏中，原生 Current version、Code source、Package name
之下新增 **Latest release** 卡片，用于比较已安装版本与 npm 最新发布版本，并提供
**Check again**，卡片会停留在设置表单旁边而不会滚到表单下方。有新版本时会显示版本号和
GitHub 发布链接。通过 `link:` 或本地检出安装的副本不会被这项检查替换，请更新检出或从
npm 安装新版本。Host 会请求 npm registry（`GET /snippets/version`，以 npm 国内镜像为
备用），并缓存成功结果五分钟；**Check again** 会立即重新检查。

## 已知限制

- 仅支持 Web 与桌面版输入框，暂无 CLI 或 SDK 入口。
- 只使用 `/` 触发；菜单分组标题固定为英文 “Snippets”，当前构建没有分组标题本地化
  的插件钩子。
- 空格展开只接受单独的触发词；`/standup extra text` 会按普通消息处理。
- 菜单关闭时按回车不会展开已加载的触发词，只会显示插入提示；请使用空格。
- 管理页只写入一个目录；项目或自定义目录中的片段需要先复制才能修改。
- 占位符只有上述四个，没有光标位置或选中文本占位符。
- 不会预先检测与内置命令、技能的触发词冲突，请避免重名。
- 暂无面向模型的工具，片段是面向用户的插入功能。
- 灵感页依赖构建暴露的 `ctx.llm` 和 `ctx.sessionQuery`；分析只缓存在内存中，重启后
  会重新分析。

## 开发

```sh
npm install       # 开发依赖：ESLint
npm run lint      # eslint .（flat config）
npm test          # node --test
npm pack --dry-run
```

`test/host.test.mjs` 覆盖 frontmatter 解析、目录扫描、冲突、排序、catalog 端点、
保存/删除端点、提示词收集、建议解析，以及带缓存的 suggest 路由。
`test/client.test.mjs` 用假的模块加载器加载 `client.js`，覆盖菜单候选、直接展开
触发词、占位符、选择解析、注册的 source 对象、管理页的保存/复制/删除请求，以及
灵感页的分析、保存和查看流程。`test/settings.test.mjs` 覆盖设置端点，
`test/version.test.mjs` 覆盖 npm 版本辅助函数与 `/snippets/version`，
`test/version-ui.test.mjs` 覆盖插件页 Settings 标签与右侧版本卡片，包括所有检查状态
和 **Check again**。

客户端注册到 Harness 自带的 input-trigger 服务，并依赖对话输入状态机应用菜单选择和
空格裁决产生的 `text` 结果。Host 使用 `webServer`、`connection` 和 `commands` 服务，
catalog 端点只接受 owner 连接。扩大兼容范围前请重新测试这些契约。

发布流程：[RELEASING.md](../RELEASING.md)。更新记录：[CHANGELOG.md](../CHANGELOG.md)。

## 参与贡献

欢迎提交 issue 和 pull request。行为变更请在 `test/` 下补充测试，并在提交 PR 前运行
`npm test` 和 `npm run lint`。如果想把某个片段加入内置示例，请先开 issue 说明文件
内容和触发词。

## 许可证

[MIT](../LICENSE)

<sub>同系列插件：[情绪板](https://github.com/Stijnus/dsh-moodboard) · [输入补全](https://github.com/Stijnus/dsh-composer-predictions) · [移动到工作区](https://github.com/Stijnus/dsh-move-to-workspace) · [工作区状态](https://github.com/Stijnus/dsh-workspace-status) · [提示词改写](https://github.com/Stijnus/dsh-prompt-optimizer) · [技能工作室](https://github.com/Stijnus/dsh-skills-studio)</sub>

<sub>⭐ 如果它帮你省了一步，点个 star 能让更多 DSH 用户发现它。</sub>
