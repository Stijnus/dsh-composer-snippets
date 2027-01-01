# dsh-composer-snippets

[English](./README.md) · [中文](./docs/README.zh-CN.md)

[![npm](https://img.shields.io/npm/v/dsh-composer-snippets)](https://www.npmjs.com/package/dsh-composer-snippets)
[![test](https://github.com/Stijnus/dsh-composer-snippets/actions/workflows/test.yml/badge.svg)](https://github.com/Stijnus/dsh-composer-snippets/actions/workflows/test.yml)
[![release](https://github.com/Stijnus/dsh-composer-snippets/actions/workflows/release.yml/badge.svg)](https://github.com/Stijnus/dsh-composer-snippets/actions/workflows/release.yml)
[![license](https://img.shields.io/npm/l/dsh-composer-snippets)](LICENSE)
[![topic](https://img.shields.io/badge/topic-dsh--plugin-blue)](https://github.com/topics/dsh-plugin)

Reusable prompt, command, and example snippets for the composer in **DeepSeek
Harness desktop and the Web GUI**. Each snippet is a Markdown file you own:
insert it from the `/` menu, or type `/standup` and press **Space**. A sidebar
page manages the files, and the Ideas tab turns the prompts you sent in the
last 24 hours into new snippet drafts. Insertion is local; the only model call
in the plugin is the one you start from Ideas.

**Current release: [latest on npm](https://www.npmjs.com/package/dsh-composer-snippets)** · [Install](#install) · [Usage](#usage) · [中文说明](#中文说明)

> **DSH 0.4 minimum.** This release requires DeepSeek Harness
> `>=0.4.0-rc.1 <0.5.0-0`. Stay on `dsh-composer-snippets@0.3.4` for
> Harness 0.3.x.

- **Two insertion paths** — browse by typing `/`, or fire a short trigger with **Space** when the name is already in your fingers. Both insert the same file body at the caret, editable and unsent.
- **A manager in the sidebar** — search the library, edit frontmatter and body side by
  side, duplicate a read-only example into your folder, delete with confirmation, and
  save with **⌘S** / **Ctrl+S**.
- **Plain Markdown you own** — one file per snippet in `~/.dsh/snippets`, with optional frontmatter and four placeholders. No database, account, or sync service.
- **Team prompts without a server** — point `directories` at a repo's `.dsh/snippets` folder and everyone in that project gets the same triggers. Project snippets stay read-only in the app.
- **Ideas from your last day** — one model request over recent prompts proposes
  recurring snippets, new prompt patterns, and merged replacements for overlapping
  snippets. Nothing is saved until you choose it.

## Demo

[![Snippets · 8-second trailer](https://cdn.jsdelivr.net/gh/Stijnus/dsh-composer-snippets@main/docs/demo-hero.gif)](https://cdn.jsdelivr.net/gh/Stijnus/dsh-composer-snippets@main/docs/demo.mp4)

<sub>8-second trailer · full 35-second 1080p tour:
[docs/demo.mp4](https://cdn.jsdelivr.net/gh/Stijnus/dsh-composer-snippets@main/docs/demo.mp4).
Covers the library and its search, `/` insertion, the `/standup` + Space
trigger, editing and saving a file, a read-only project snippet, and Ideas from
the last 24 hours.</sub>

> **0.3.2 note:** that version's npm README still embeds the retired
> `docs/demo.gif`, which this repo no longer ships, so the 0.3.2 npm page shows
> a broken demo image until the next publish. This trailer and the full MP4
> replace it.

[Install](#install) · [Usage](#usage) · [How it works](#how-it-works) · [Changelog](CHANGELOG.md)

## Quick start

```sh
dsh plugin --profile web add dsh-composer-snippets
```

Restart the Harness (or refresh the Web UI). **Snippets** appears in the left
sidebar, and the `/` menu gains a **Snippets** group.

<sub>More from this suite: [Moodboard](https://github.com/Stijnus/dsh-moodboard) · [Composer Predictions](https://github.com/Stijnus/dsh-composer-predictions) · [Workspace Status](https://github.com/Stijnus/dsh-workspace-status) · [Workspace Studio](https://github.com/Stijnus/dsh-workspace-studio) · [Prompt Rewrite](https://github.com/Stijnus/dsh-prompt-rewrite) · [Skills Studio](https://github.com/Stijnus/dsh-skills-studio) · [Rev Eng](https://github.com/Stijnus/dsh-rev-eng)</sub>

<sub>⭐ If this saves you a step, a star helps the next DSH user find it.</sub>

## Install

Requires **DeepSeek Harness 0.4.0-rc.1 or later** (`>=0.4.0-rc.1 <0.5.0-0`).
Stay on `dsh-composer-snippets@0.3.4` for Harness 0.3.x. The plugin runs in the
desktop app and the Web GUI.

In the **DeepSeek Harness desktop app or Web GUI**: **Plugins → Add plugin**, enter

```
dsh-composer-snippets
```

and confirm. Refresh the page once: the browser half of a new plugin needs a reload.

Or from a terminal with a DSH profile (replace `<name>` with yours, then refresh):

```bash
dsh plugin --profile <name> add dsh-composer-snippets
```

Or link a local checkout while developing:
`dsh plugin --profile web add /absolute/path/to/dsh-composer-snippets`.

Or add the plugin index under **Plugins → Discover → Index sources**:

```
https://raw.githubusercontent.com/Stijnus/dsh-composer-snippets/main/market-index.json
```

### Check that it worked

After installing, open **Snippets** in the left sidebar (it lists the three bundled
examples) and type `/standup` + **Space** in the composer. If the group is missing,
refresh the page; if a trigger is missing, run `/snippets` to see what loaded and
from where; if **Save** is disabled, `writeDirectory` is not one of the scanned
directories.

## Usage

### Insert a snippet

Two paths insert the same file:

| Path | How | Best for |
| --- | --- | --- |
| **Menu** | Type `/`, keep typing to filter, then pick a row | browsing the library |
| **Space trigger** | Type `/standup` and press **Space** | triggers you use daily |

![Typing /standup in the composer: the Snippets group shows the Daily standup row above the draft](https://raw.githubusercontent.com/Stijnus/dsh-composer-snippets/main/docs/composer.jpg?v=0.3.2)

<sub>Type `/` and filter: each row shows the snippet's title, trigger, and description. The draft stays editable.</sub>

- The menu filters by trigger, title, alias, and tag.
- An alias works like a trigger: `/su` + **Space** expands `/standup`.
- With the matching row highlighted, **Enter** inserts the same body. Only primary triggers appear as rows; aliases are shortcuts.
- Insertion fills the draft as plain text and puts the caret at the end. Nothing is sent until you submit.

Run `/snippets` for a text list of every loaded trigger, its aliases, the
scanned directories, and the first six warnings.

### Your first snippet

A snippet can be one Markdown file. Create `~/.dsh/snippets/standup.md`:

```markdown
Summarize this session as of {{date}} ({{weekday}}).

Use three short sections:
- Yesterday: what changed, naming files or commits when available.
- Today: the most valuable next steps, ordered by impact.
- Blockers: anything waiting on a decision, access, or review, or "None".

Keep it under 150 words and do not invent work that is not visible in the repository.
```

The filename is the trigger, so `/standup` + **Space** inserts it, and
`{{date}}` / `{{weekday}}` fill in at insertion time. No frontmatter is
required; add it for a friendlier menu row, aliases, tags, or ordering (see
[Snippet format](#snippet-format)).

### Manage the library

Open **Snippets** in the sidebar. The **Library** tab lists every loaded
snippet and edits the file directly.

![The Snippets manager: a searchable library on the left and a frontmatter-plus-body editor on the right](https://raw.githubusercontent.com/Stijnus/dsh-composer-snippets/main/docs/preview.jpg?v=0.3.2)

<sub>The **Library** tab: search on the left, edit frontmatter and body on the right. Snippets in your own folder save straight back to their Markdown file.</sub>

- **New snippet** starts a blank file; **Save** writes `<trigger>.md` into the write directory (`~/.dsh/snippets` by default), and the menu picks it up on its next read.
- **Edit** rewrites the file in place. A changed trigger changes only the frontmatter, so the file name and id stay put.
- **Duplicate** copies a bundled or project snippet into your folder, keeping kind and order and leaving aliases with the original.
- **Delete** removes the file after a confirmation. **⌘S** / **Ctrl+S** saves from anywhere on the page, and the footer marks unsaved changes.
- Files outside the write directory are read-only and offer **Duplicate** instead of **Save**; the page names the folder each snippet comes from.

Saving normalizes the plugin's own frontmatter fields, preserves unknown keys
you added by hand, writes owner-only files, and refuses `..` paths, symbolic
links, and duplicate triggers or aliases.

## 中文说明

**DeepSeek Harness 桌面端 / Web 的快捷片段库。** 每个片段都是 `~/.dsh/snippets` 里的
Markdown 文件，文件名即 `/` 触发词；输入 `/` 从 **Snippets** 分组选择，或输入
`/standup` 后按 **空格** 插入正文，可继续编辑，不会直接发送。

左侧栏的 **快捷片段** 可以搜索、新建、编辑、复制和删除；**灵感** 页读取最近 24 小时的
提示词，生成片段草稿，只有你选择保存时才会写入文件。插入在本地完成，插件里唯一一次
模型调用由你在灵感页发起。

安装：**Plugins → Add plugin → `dsh-composer-snippets`**，或运行
`dsh plugin --profile web add dsh-composer-snippets`，然后重启 Harness 或刷新页面。
仅支持 Web 与桌面版输入框，暂无 CLI 或 SDK 入口。完整说明、格式与限制见
[中文 README](./docs/README.zh-CN.md)。

## Examples

Copy any of these into `~/.dsh/snippets/<trigger>.md`, or paste the body into **New snippet**; the bodies are starting points, so edit them until they sound like you.

### `/review` — review the current diff

```markdown
---
title: Review current changes
description: Review the working-tree diff for correctness, regressions, and missing tests
kind: prompt
tags: [quality, review]
aliases: [cr]
---
Review the current changes in this workspace.

- Read the diff first, then the surrounding code needed to judge it.
- List findings by severity: correctness, regressions, edge cases, missing tests.
- Cite each finding as path:line and explain the concrete failure it causes.
- Say "no findings" when the change is sound; do not invent issues.
- Do not modify files in this pass.
```

### `/handoff` — hand the session to whoever picks it up next

```markdown
---
title: Hand off to the next session
description: Write a compact handoff for the next session
kind: prompt
tags: [session, handoff]
aliases: [ho]
---
Write a handoff for the next session.

Sections:
- Goal: the outcome we are working toward, in one sentence.
- Done: what changed, with file paths and commit hashes when available.
- Open: what is unfinished, failing, or unverified, and how to reproduce it.
- Next: the single best next command or edit, and why.

Keep it under 200 words and do not repeat the whole conversation.
```

### `/release-notes` — draft notes from the commits

```markdown
---
title: Release notes
description: Draft release notes from the commits since the last tag
kind: prompt
tags: [release, changelog]
---
Draft release notes from the commits since the last git tag.

- Group by user-visible change: added, changed, fixed, removed.
- One line per change, imperative mood, no commit hashes in the headings.
- Put breaking changes and migrations first, with the exact command to run.
- Skip pure refactors and dependency bumps unless they change behavior.

End with a one-sentence upgrade note for people already on the previous version.
```

### The bundled starters

Three examples ship with the package:

| Trigger | Aliases | What it does |
| --- | --- | --- |
| `/standup` | `/su`, `/ds` | Summarize yesterday, today, and blockers from the workspace |
| `/explain-error` | `/explain`, `/why` | Diagnose one error and propose the smallest safe fix |
| `/wrap-up` | `/wrap`, `/wu` | Summarize the session, what is open, and the next step |

They live in the package's `snippets/` folder and are read-only in the
manager. **Duplicate** one to make it yours.

## Ideas from your own prompts

The **Ideas** tab reads the prompts you have already sent, finds the ones you
keep rewriting, and drafts the snippets that would have saved you the typing.
Open **Snippets → Ideas** and press **Find snippets**.

![The Ideas tab: a Prompt coach card showing the last 24 hours, the recent-session count, and the Find snippets button](https://raw.githubusercontent.com/Stijnus/dsh-composer-snippets/main/docs/ideas.jpg?v=0.3.2)

<sub>The **Ideas** tab: one explicit model call over the last day of prompts. Every result is a draft you choose to save.</sub>

- **What it reads.** Prompts from the last 24 hours across all workspaces, newest
  sessions first. Exact repeats are grouped and counted. Subagent sessions,
  fork-inherited prompts, `/commands`, and harness-injected text are left out, so a
  fork cannot double-count its parent's prompts.
- **What it sends.** The recent prompt text plus the trigger, title, description, and a
  short body excerpt of the snippets you already have, so it does not propose what you
  own. Only when you press the button.
- **What you get.** Recurring prompts grouped into one snippet with a use count and an
  exact excerpt; patterns tagged with a lens such as `prediction`, `memory`, `list`,
  `plan`, `review`, or `debug`; and one combined replacement when two saved snippets
  overlap. A draft that subsumes others lists them under **Combines**; the old files are
  never deleted for you.
- **Every result is a draft.** **Save** writes the generated Markdown immediately;
  **Review & edit** opens it in the Library editor first. Existing triggers and aliases
  are never overwritten; a colliding suggestion is dropped.
- **One call, cached, bounded.** One model request per analysis, reused for 10 minutes
  for the same sessions, window, library, and model; **Analyze again** forces a fresh
  request. Prompts are clipped before they reach the model, and every limit is
  configurable.

![Ideas results from a sanitized demo library: two recurring-prompt drafts and three prompt patterns](https://raw.githubusercontent.com/Stijnus/dsh-composer-snippets/main/docs/ideas-results.jpg?v=0.3.2)

<sub>An example run from a sanitized demo library: two **Prompts you keep writing**
drafts and three **Patterns to try next** cards. Each card shows its trigger, title,
description, and a clipped body, with **Save** and **Review & edit**.</sub>

Ideas runs on the app's default agent model unless you pin a route under
`suggest` in [Configuration](#configuration). Prompt text is sent only when you
press the button. The tab needs a build that exposes `ctx.llm` and
`ctx.sessionQuery`; without them it explains that suggestions are unavailable
while the Library keeps working.

## Snippet format

One snippet per Markdown file; frontmatter is optional and everything after it is the body.

```markdown
---
title: Daily standup
description: Summarize yesterday, today, and blockers
kind: prompt
tags: [daily, status]
aliases: [su, ds]
trigger: standup
order: 10
---
Write my daily standup from the work visible in this workspace.
```

### Frontmatter fields

| Field | Type | Default | Meaning |
| --- | --- | --- | --- |
| `trigger` | string | filename stem | Slash name typed after `/`. A leading `/` is stripped; spaces become `-`; must match `^[a-z0-9][a-z0-9._-]{0,63}$` after lowercasing. |
| `aliases` | string or list | none | Extra spellings that expand like the trigger, e.g. `[su, ds]`. Only the primary trigger appears in the menu. |
| `title` | string | derived from trigger | Menu row title. |
| `description` | string | first body line | Menu row description, clipped to 160 characters. |
| `kind` | string | `prompt` | Free-form classification such as `prompt`, `command`, or `example`; shown as the badge in the manager. |
| `tags` | string or list | none | Searchable tags. |
| `order` | number | `1000` | Menu position; lower values appear first. |
| `enabled` | boolean | `true` | Set `false` to keep the file but exclude the snippet. A quoted `"false"` works too. |

### Placeholders

The body is inserted verbatim except for these tokens, filled with the
browser's local time at insertion:

| Placeholder | Result |
| --- | --- |
| `{{date}}` | `2026-12-12` |
| `{{time}}` | `14:32` |
| `{{datetime}}` | `2026-12-12 14:32` |
| `{{weekday}}` | `Saturday` |

Unknown `{{...}}` tokens are left untouched.

### Format details

<details>
<summary>Parser subset, file limits, and collision rules</summary>

- The parser reads a small YAML subset: `key: value` pairs, inline arrays (`[a, b]`),
  block lists (`- a`), quoted or unquoted scalars, booleans, and `#` comments that begin
  a line or follow whitespace. Nested mappings and multi-line folded values are not
  supported; quote a value containing `#`, as in `title: "Fix bug #42"`. An empty
  frontmatter block is allowed.
- One snippet per file. Its id is the relative path (extension included, so `NOTES.MD`
  and `NOTES.md` stay distinct) prefixed with the directory index, so identical relative
  paths in two roots never collide.
- Maximum 64 KiB per file, 500 snippets, and four nested directory levels. Only `.md`
  files are read; dot-files and dot-folders are skipped. Empty bodies, unusable triggers,
  and over-limit files are skipped with a warning (the first few appear in `/snippets`).
- A duplicate trigger or alias is skipped. The earlier directory, then the earlier file in sort order, keeps it.
- Saving rewrites the plugin's frontmatter fields. Unknown keys and their indented values are preserved, but comments elsewhere in a saved block are dropped.

</details>

## Where snippets live

Directories are scanned in order, and the first definition of a trigger wins; configured directories run before the defaults.

| Order | Directory | Purpose |
| --- | --- | --- |
| 1 | configured `directories` | project or team snippets |
| 2 | `~/.dsh/snippets` (or `$DSH_HOME/snippets`) | your personal snippets |
| 3 | `<this package>/snippets` | the three bundled examples |

Add a project folder through `directories` in [Configuration](#configuration):
configured entries are prepended, so adding one does not hide your personal
snippets or the examples. Set `replaceDefaults: true` to use only the configured
list. Relative paths resolve against the Harness process working directory, so
prefer absolute or `~/...` paths.

The manager writes to one directory: `~/.dsh/snippets` when it is scanned,
otherwise the first scanned directory. Set `writeDirectory` to change it; it
must be one of the scanned directories, or saving is disabled. Project snippets
stay read-only in the app; **Duplicate** before editing.

## How it works

- **Host half.** `index.js` registers six owner-only routes on the Harness web server
  through `ctx.connection.admit()`:
  - `GET /snippets/catalog` returns the snippets, scanned directories, warnings, write
    directory, and the Ideas window in hours.
  - `POST /snippets/save` and `POST /snippets/delete` write only under
    `writeDirectory`, using a per-request temporary file, a rename, and owner-only
    permissions. They refuse `..` paths, symbolic links, oversized files, and duplicate
    triggers or aliases.
  - `POST /snippets/suggest` reads the candidate sessions through `ctx.sessionQuery`,
    strips injected blocks and `/commands`, skips subagent sessions and a fork's
    inherited prefix, clips prompts, and makes one `ctx.llm` call.
  - `GET /snippets/settings` returns the configured folders, flags, and Ideas route
    plus the effective scan/save paths; `POST /snippets/settings` validates the
    changes and saves them to the active profile's Loader row config through
    `configEditor`.
  - `GET /snippets/version` reads the latest npm release for the version card.
- **Scanning.** Directories are read in precedence order. Frontmatter is parsed with the
  small YAML subset above.
- **Suggestions.** The model is asked for recurring snippets, new patterns, and at most a
  few consolidated replacements. Drafts that collide with an existing trigger or alias
  are dropped. A bounded in-memory cache (8 analyses, 10 minutes) reuses a finished
  result for the same sessions, window, library, and route.
- **Client half.** `client.js` registers a `/` input-trigger source named **Snippets**,
  filters and ranks rows by `order` then match quality, and returns the body as text when
  you pick a row or press **Space** on an exact token. Enter on a closed menu refuses with
  an insertion hint, and placeholders expand from the browser's clock at insertion.
- **Panel.** A sidebar page with the Library and Ideas tabs. It caches the catalog for about 1.5 seconds, and a failed read keeps the last good copy and logs one console warning.
- Insertion and the manager never write to the Session log. Only an Ideas press calls a model.

## Configuration

All keys are optional. Add them under the plugin's `config` in
`cordis.patch.yml`:

```yaml
- insert:
    - id: composer-snippets
      name: dsh-composer-snippets
      config:
        directories:
          - '/absolute/path/to/a/project/.dsh/snippets'
        replaceDefaults: false
        writeDirectory: '~/.dsh/snippets'
        maxFileBytes: 65536
        maxSnippets: 500
        cacheTtlMs: 1500
```

| Key | Default | Meaning |
| --- | --- | --- |
| `directories` | none | Extra snippet directories, scanned before the defaults. |
| `replaceDefaults` | `false` | Use only `directories`, dropping the personal and bundled directories. |
| `writeDirectory` | personal directory | Where the manager saves; must be a scanned directory. |
| `maxFileBytes` | `65536` | Per-file size ceiling (512 B – 1 MiB). |
| `maxSnippets` | `500` | Loaded snippet ceiling (1 – 5000). |
| `cacheTtlMs` | `1500` | How long the host reuses one scan before rescanning. |

<details>
<summary>Ideas limits (<code>suggest</code>)</summary>

| Key | Default | Meaning |
| --- | --- | --- |
| `provider` / `model` | app default | Pin the model route for Ideas; set both or neither. |
| `windowHours` | `24` | Prompt window in hours (1 – 168). |
| `maxSessions` | `40` | Recent sessions read per analysis (1 – 100). |
| `maxPrompts` | `150` | Unique prompts sent to the model (10 – 400). |
| `maxPromptChars` | `280` | Characters kept per prompt (80 – 2000). |
| `maxLibraryItems` | `80` | Existing snippets sent as context (0 – 300). |
| `maxLibraryBodyChars` | `160` | Body excerpt per existing snippet (0 – 1000). |
| `maxReused` | `6` | Maximum "Prompts you keep writing" drafts (1 – 10). |
| `maxIdeas` | `6` | Maximum "Patterns to try next" drafts (1 – 10). |
| `maxCleanup` | `2` | Maximum library-consolidation drafts (0 – 5; `0` disables). |
| `maxOutputTokens` | `3000` | Model output ceiling (300 – 8000). |
| `timeoutMs` | `60000` | Model-call deadline in milliseconds (5000 – 180000). |
| `historyBudgetMs` | `20000` | History-scan deadline (1000 – 60000). |
| `cacheTtlMs` | `600000` | How long a finished analysis is reused (0 – 3600000). |

</details>

### My Plugins page

On **My Plugins → Snippets → Settings**, the plugin page edits the same
configuration without hand-editing `cordis.patch.yml`: snippet folders,
**Use only these folders** (`replaceDefaults`), the save folder
(`writeDirectory`), and the Ideas window (`suggest.windowHours`) plus an
optional model route (`suggest.provider` / `suggest.model`). Saving writes the
active profile's row config through the Host's config editor and applies the
change immediately; the other numeric limits stay available under `config` in
`cordis.patch.yml` below.

In the right-hand **Version information** rail, below the native Current
version, Code source, and Package name facts, a **Latest release** card
compares the installed version with the latest npm release and offers
**Check again**, so it stays beside the settings instead of scrolling below the
form. When a newer release exists it shows the version and a link to its GitHub
release. A copy installed with `link:` or from a local checkout is never
replaced by that check, so update the checkout or install the new release from
npm. The Host asks the npm registry (`GET /snippets/version`, with npm's
mainland mirror as fallback) and caches a successful answer for five minutes;
**Check again** asks again immediately.

## Privacy and limits

- Insertion, listing, editing, and saving are local and never call a model.
- Pressing **Find snippets** sends the recent prompt text and the trigger, title,
  description, and body excerpt of your existing snippets to the configured model
  route. Nothing else leaves the machine.
- The Ideas result is not written to a Session log or to disk, and the call is not counted in the session token meter. Provider charges for that call still apply.

### Limits

- **Web and desktop composer only.** No CLI or SDK surface yet.
- **The `/` trigger only.** The menu group title is the English "Snippets"; this build has no plugin hook for localizing input-trigger group titles.
- **Built-in commands win.** A command that claims a token such as `/model` opens instead of the snippet; collisions are not pre-checked, so avoid reusing command and skill names.
- **Space needs the bare token.** `/standup extra text` is a normal message, and Enter does not expand a closed menu; it shows an insertion hint.
- **One write directory.** Snippets in project folders are read-only until duplicated.
- **Four placeholders**, with no cursor placeholder or selected-text substitution.
- **No model-facing tool yet.** Snippets are a user-insertion feature.
- **Ideas depends on the build.** It needs `ctx.llm` and `ctx.sessionQuery`, and its cache lives in memory, so a restart starts fresh.

## Development

```sh
npm install       # dev dependency: ESLint
npm run lint      # eslint . with the flat config
npm test          # node --test
npm pack --dry-run
```

`test/host.test.mjs` covers frontmatter parsing, directory scanning, collisions,
ordering, the catalog endpoint, the save/delete endpoints, prompt harvesting,
suggestion parsing, and the suggest route with its cache. `test/client.test.mjs`
loads `client.js` with a fake module loader and exercises menu candidates,
direct trigger expansion, placeholders, pick resolution, the registered source
object, the manager's save/duplicate/delete requests, and the Ideas tab's
analyze, save, and review flows. `test/settings.test.mjs` covers the settings
route, `test/version.test.mjs` the npm version helper and `/snippets/version`,
and `test/version-ui.test.mjs` the bundle Settings tab and right-rail version
card, including every check state and **Check again**.

The client registers into the shipped input-trigger service and relies on the
conversation input machine applying `text` outcomes from menu picks and Space
adjudication. The host uses the `webServer`, `connection`, and `commands`
services and accepts only owner peers on its endpoints. Re-test those contracts
before widening the compatibility range.

The README demo is a reproducible motion stage in
[`docs/demo-stage/`](docs/demo-stage/STORYBOARD.md): `window.seek(t)` renders any
of its 1044 frames deterministically, and `render.py` exports the stills, the
trailer GIF, and the 1080p film.

Release flow: [RELEASING.md](RELEASING.md). Changes: [CHANGELOG.md](CHANGELOG.md).

## Uninstall

Remove the bundle and refresh the page:

```sh
dsh plugin --profile <profile> remove dsh-composer-snippets
```

Files in `~/.dsh/snippets` are yours; the plugin never deletes them. Remove the
folder yourself if you want a clean slate.

## Changelog

See [CHANGELOG.md](https://github.com/Stijnus/dsh-composer-snippets/blob/main/CHANGELOG.md).

## Contributing

Issues and pull requests are welcome. Add a test under `test/` for a behavior
change, and run `npm test` and `npm run lint` before opening the PR. To propose
a starter snippet, open an issue with the file and its trigger first. For bug
reports, include your Harness version, plugin version, and steps to reproduce;
omit private conversation content.

## More DSH plugins by Stijnus

Install any of these the same way: `dsh plugin add <name>`.

| Plugin | What it does |
| --- | --- |
| [`dsh-composer-predictions`](https://github.com/Stijnus/dsh-composer-predictions) | Tab autocomplete in the composer: next-message ghost text, inline draft continuation, candidate cycling. |
| [`dsh-composer-snippets`](https://github.com/Stijnus/dsh-composer-snippets) | Reusable prompt, command and example snippets, inserted from the `/` menu or a trigger word. |
| [`dsh-prompt-rewrite`](https://github.com/Stijnus/dsh-prompt-rewrite) | Rewrites the composer draft into a structured prompt, with a preview before it replaces anything. |
| [`dsh-workspace-studio`](https://github.com/Stijnus/dsh-workspace-studio) | Collapsible sidebar sections, a background AI organizer, and conversation moves between workspaces. |
| [`dsh-workspace-status`](https://github.com/Stijnus/dsh-workspace-status) | Status marks on workspace rows, a pinned-conversation section, and pinned-only notifications. |
| [`dsh-skills-studio`](https://github.com/Stijnus/dsh-skills-studio) | A Skills page in Settings: inspect what the registry serves, install, edit and validate `SKILL.md` files. |
| [`dsh-rev-eng`](https://github.com/Stijnus/dsh-rev-eng) | The REA and BAMA agent skill packs for reverse engineering apps and building native Mac apps. |
| [`dsh-moodboard`](https://github.com/Stijnus/dsh-moodboard) | Visual reference boards and pinned style guides the agent reads before it generates or restyles UI. |
| [`dsh-ds-kanban`](https://github.com/Stijnus/dsh-ds-kanban) | A live Kanban board over the sessions, goals and subagents Harness already tracks. |
| [`dsh-local-router`](https://github.com/Stijnus/dsh-local-router) | Local-first provider routing: cloud by default, a local model only when a rule matches. |

## License

[MIT](LICENSE)
