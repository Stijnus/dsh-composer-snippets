# dsh-workspace-studio

[English](./README.md) · [中文](./README.zh-CN.md)

[![npm](https://img.shields.io/npm/v/dsh-workspace-studio)](https://www.npmjs.com/package/dsh-workspace-studio)
[![release](https://github.com/Stijnus/dsh-workspace-studio/actions/workflows/release.yml/badge.svg)](https://github.com/Stijnus/dsh-workspace-studio/actions/workflows/release.yml)
[![license](https://img.shields.io/npm/l/dsh-workspace-studio)](LICENSE)
[![topic](https://img.shields.io/badge/topic-dsh--plugin-blue)](https://github.com/topics/dsh-plugin)

Organize the sidebar of **DeepSeek Harness desktop and the Web GUI**: named,
collapsible sections over the native Workspaces list, a background AI organizer
over the same plan, and conversation moves that DSH cannot perform in place.
Sections are a browser view layer; every conversation operation runs on the
Host after an owner check. A move copies the transcript into a new Session
bound to the target workspace, so the copy gets a new session ID and the
original stays archived.

**Current release: [latest on npm](https://www.npmjs.com/package/dsh-workspace-studio)** · [Install](#install) · [Usage](#usage) · [中文说明](#中文说明)

- **Sections** — named, collapsible headers above the native Workspaces rows,
  with drag reordering, icons and colors, auto-placement rules and a
  running-session count. Native search, rename and expansion keep working.
- **AI organizer** — a background pass asks the profile's default model to
  merge near-duplicate sections, rename them, and file workspaces where they
  belong. Every applied pass has a change log and per-pass undo.
- **Move conversations** — the conversation's **…** menu gains **Move to
  workspace…**: the transcript is copied to a new conversation in the target
  workspace and the original is archived.
- **Bulk cleanup** — **Organize conversations…** previews groups for a folder;
  **Delete conversation…** permanently removes a closed one after a
  confirmation that names it.
- **Branch rail** — forked conversations sit under their parent on one rail;
  the branch-count chip toggles the branch and stays clickable when another
  sidebar plugin paints an overlay.

## Demo

![Illustrative walkthrough: sections and the AI organizer](https://raw.githubusercontent.com/Stijnus/dsh-workspace-studio/main/docs/demo.gif?v=2)

<sub>Illustrative walkthrough · sections and the AI organizer. The live sidebar follows your theme.</sub>

[Install](#install) · [Usage](#usage) · [How it works](#how-it-works) · [Changelog](CHANGELOG.md)

## Quick start

```sh
dsh plugin --profile web add dsh-workspace-studio
```

Restart the Harness (or refresh the Web UI), then choose **Group by → WorkSpace**:
the sections button appears in the **Workspaces** header.

<sub>More from this suite: [Moodboard](https://github.com/Stijnus/dsh-moodboard) · [Composer Predictions](https://github.com/Stijnus/dsh-composer-predictions) · [Workspace Status](https://github.com/Stijnus/dsh-workspace-status) · [Prompt Rewrite](https://github.com/Stijnus/dsh-prompt-rewrite) · [Snippets](https://github.com/Stijnus/dsh-composer-snippets) · [Skills Studio](https://github.com/Stijnus/dsh-skills-studio) · [Rev Eng](https://github.com/Stijnus/dsh-rev-eng)</sub>

<sub>⭐ If this saves you a step, a star helps the next DSH user find it.</sub>

## Install

Requires Harness `>=0.2.2-rc.5 <0.4.0-0`. From the plugin market in the app,
or from a terminal with a DSH profile:

```sh
dsh plugin --profile <profile> add dsh-workspace-studio
```

For a local checkout: sidebar → **Plugins** → **Add plugin** → this
directory, or:

```sh
dsh plugin --profile <profile> add /absolute/path/to/dsh-workspace-studio
```

Or add the package index under **Plugins → Discover → Index sources**:

```
https://raw.githubusercontent.com/Stijnus/dsh-workspace-studio/main/market-index.json
```

The index lists this package only. A new browser half may need a page reload
(⌘R); remove the bundle with
`dsh plugin --profile <profile> remove dsh-workspace-studio`.

## Usage

The sections button in the **Workspaces** header (next to Search, View options
and Add workspace) opens the editor, with **Sections** and **AI organizer**
tabs.

1. **Edit the sections.** Rename, drag by the grip handle, delete or add a
   section, and drag workspaces between sections or onto **Unsorted**. **Save**
   writes `plugin-data/dsh-workspace-studio/sections.json` and applies it
   immediately. Empty sections stay hidden in the sidebar until they hold a
   workspace.
2. **Drag in the sidebar.** Drop a workspace on a section header to file it
   there (top half at the start, bottom half at the end), before or after
   another row, or on **Unsorted** to remove it from its section. The row's
   **…** menu has **Move to section** as the keyboard-friendly alternative.
3. **Tune the organizer.** In **AI organizer**, switch automatic passes on or
   off, pick the cadence, and keep **Pinned** untouched. **Run now** runs a pass
   at once; **Recent changes** lists applied passes with **Undo**. The
   organizer refuses to run over unsaved section edits.
4. **Move a conversation.** Its **…** menu has **Move to workspace…**: pick a
   target or register one with **New workspace…**, then confirm.
5. **Organize a folder.** A workspace's **…** menu has **Organize
   conversations…**, which previews the groups it would create or reuse.
   Nothing changes until you press **Organize**.
6. **Delete a conversation.** Its **…** menu has **Delete conversation…** below
   Archive.

Sections are drawn only with **Group by → WorkSpace**; **Workspace Tree** and
**In one list** keep the native layout. The selected conversation is the first
session row inside its workspace group, and its group moves to the front of the
section. The order is visual only.

### Moving a conversation

The moved conversation appears under the target workspace with its full history
and title and continues there; the original is archived in its old workspace
and restorable with **Unarchive**. DSH binds a conversation to the directory it
started in, so it cannot be re-pointed in place; when the recorded directory
already is the target's, the existing Session is attached and keeps its ID.
Running turns, subagents, background jobs and scheduled tasks are refused
first; a failed copy or attachment leaves the original visible.

#### What a move changes

- The moved conversation gets a **new session ID**. Links, running jobs and
  scheduled tasks that reference the old ID stay with the archived original.
- The original log stays on disk, archived and hidden by the default filter; it
  is not deleted. DSH has no other session-deletion primitive except
  **Delete conversation…** below.
- The archived original keeps its position under the old workspace, so
  unarchiving returns it there, not to the target.
- Copies are ordinary Sessions: no fork marker and no invented parent link for
  a top-level conversation.
- If the source changes or starts work during copying, archival is refused and
  the plugin removes the copy it had already attached.

### Organizing a folder

A workspace's **…** menu has **Organize conversations…**. The plan considers
only that workspace: conversations it accounts for, plus ungrouped
conversations whose recorded folder is inside it. A conversation outside every
workspace folder gets **Organize all conversations…** in its own menu.

A conversation whose recorded folder is a project folder is grouped into a
workspace at that folder — reused when registered, created when not. One that
started in a catch-all workspace is matched by an unambiguous title/folder-name
match against project folders under catch-all workspaces and under
`~/Developer/GitHub`.

The preview lists each group with **CREATE** or **REUSE**, its path, the
conversations it would receive, and whether each is moved or attached in place.
Deselect groups before confirming; **nothing changes until you press Organize**.
Ambiguous matches and generic locations stay put; groups whose conversations
already moved leave the preview, so a retry cannot re-archive them.

### Deleting a conversation

**Delete conversation…** sits below Archive and permanently removes the stored
log. It asks first: the confirmation names the conversation, warns that
deletion cannot be undone, and points at Archive as the recoverable
alternative. It is refused while the conversation is open, for subagent
children, for an unwritten log and for an unsafe location. There is no undo.

## 中文说明

**整理 DeepSeek Harness 侧边栏。** 把工作区归入可折叠的分区，在分区之间拖动排序；
把会话移动到其他工作区；一次整理一个文件夹下的会话；删除已关闭的会话。

分区只在 **Group by → WorkSpace** 时绘制；**Workspace Tree** 和 **In one list**
保持原生布局。点击 **Workspaces** 标题旁的铅笔按钮，可编辑分区或设置 AI 整理器。

AI 整理器默认开启，每 6 小时检查一次（可选 1、3、6、12 小时或每天），只有侧边栏
变化时才调用模型；每次应用都可查看记录并撤销。移动会话会复制完整记录到目标
工作区的新会话，原会话归档保留；整理会话和删除会话都在确认后才执行，删除不可撤销。

安装：`dsh plugin --profile web add dsh-workspace-studio`，然后重启 Harness。
分区是 DOM 层的视图增强，宿主结构变化时可能失效，但移动、整理和删除操作不受影响。
完整说明见 [README.zh-CN.md](./README.zh-CN.md)。

## How it works

- **Two Host rows** — `workspace-studio-moves` (`index.js`) owns moves,
  organize and delete; `workspace-studio-sections` (`sections.js`) owns the
  section plan, the AI organizer and branch order. All routes are same-origin
  under `/api/workspace-studio/` and require the owner session.
- **Sections** — a browser view layer over the host's own
  `[data-row-key^="workspace:"]` rows. A two-second loop redraws headers,
  counts and active-conversation promotion; drags save optimistically and
  restore the previous plan on failure. A save carries the revision it edited
  from, so a stale write answers 409 `stale-revision`; the browser polls
  `?meta=1` every eight seconds and holds a new plan until the editor closes.
- **Branch rail** — the client wraps `uiWorkspace.forkSession`, records
  `child → parent`, and posts to the Host's branch route; the Host calls
  `workspaces.insertSessionBefore`, so a fork sits after its parent. Branch IDs
  and parent links live under `dsh.workspace-studio.*`.
- **AI organizer** — the Host sends the plan, rules and every workspace (title,
  path, session count) to the profile's default model through
  `ctx.llm.prepareCall`, at the model's lowest advertised reasoning effort. It
  parses the reply defensively and reconciles it: unknown IDs drop, duplicates
  keep once, new empty sections drop, existing empty sections stay, and
  `Pinned` is restored verbatim when protected. The reconciled plan is diffed
  with the live plan; the log summary comes from that diff, not the model's
  prose. Plan and log entry are written together; an unchanged pass writes
  nothing.
- **Cost control and undo** — before calling the model, the scheduler compares
  a fingerprint of the plan plus workspace list with the previous pass's. A
  match skips silently. **Undo** restores a pass's `before` snapshot once, only
  while the live plan still equals that pass's result; otherwise the Host
  answers 409 instead of discarding newer work, and the restored fingerprint
  stops the next automatic pass re-applying it.
- **Move** — after refusing activity, the Host reads the source log, copies the
  event log into a new Session whose header points at the target, rewrites
  `session-log-deepseek/delivery-accepted` markers to the moved Session ID,
  flushes, attaches the copy, rechecks the source, then archives the original,
  restores its pin on the copy and announces the new Session.
- **Client half** — both surfaces register under one client module, so a
  failure in the section layer cannot take down move and delete.

## Configuration

The shipped `cordis.patch.yml` inserts the two Host rows; neither row takes a
`config:` block:

```yaml
- insert:
    - id: workspace-studio-moves
      name: dsh-workspace-studio
    - id: workspace-studio-sections
      name: dsh-workspace-studio/sections
```

State lives in the profile data directory the UI writes; the packaged default
is an empty plan, which **Reset to defaults** loads. A saved plan
(`plugin-data/dsh-workspace-studio/sections.json`) looks like:

```json
{
  "version": 1,
  "sections": [
    { "id": "projects", "name": "Projects", "ids": ["<workspace-id>"],
      "icon": "📁", "color": "#4d6bfe" }
  ],
  "collapsed": [],
  "rules": [{ "id": "rule-1", "pattern": "/Users/you/Developer", "sectionId": "projects" }]
}
```

- `sections` is ordered; each entry has a unique `id`, a `name` up to 64
  characters, an ordered `ids` list, and optional `icon` (up to 8 characters,
  usually an emoji) and `color` (`#rrggbb`).
- `collapsed` holds collapsed section IDs, so collapse survives a reload.
- `rules` is an ordered list of `{ id, pattern, sectionId }`. The first rule
  matching a workspace's canonical path (itself or a path below it) or a title
  prefix files it there; matching ignores case and a trailing slash. Rules run
  only for workspaces not already in a section; a manual move wins.

Organizer settings (`plugin-data/dsh-workspace-studio/organizer.json`) are
`enabled` (default `true`), `intervalMinutes` (default `360`, clamped 60–1440)
and `protectPinned` (default `true`), plus run state, last status, error, model
and the workspace fingerprint. The UI offers 1, 3, 6 and 12 hours, or daily; a
cadence chosen while automatic passes are off is kept.

The organizer log (`.../organizer-log.json`) keeps the newest 40 applied passes
with their `before`/`after` plans and change records. First-paint `localStorage`
keys use the `dsh.workspace-studio.*` namespace; the profile files win.

## Privacy and limits

- Each organizer pass sends workspace titles, directory paths, the section
  plan, session counts and auto-placement rules to the configured default
  model. Those values leave the machine with that request; nothing else does.
- The organizer log on disk also stores workspace titles and paths.
- Move, organize, delete, section and organizer routes are same-origin and
  owner-only; a non-owner browser gets 401 or 403, not a partial action.
- Sections are a DOM enhancement, not a registry change, so a surface that
  reads the registry directly may show a different order.
- Delete permanently removes the stored log and has no undo. Archive remains
  the recoverable alternative.
- The organizer needs a default model; without one, passes stay idle and
  **Run now** reports the missing selection.

## Limits

- Sections depend on the host's Workspaces markup. If a future host release
  changes the anchors, the section layer does nothing; move, organize and
  delete keep working.
- The host sizes the Workspaces header strip for two 28px buttons and clips
  overflow; the plugin raises its width cap to 92px so the sections button and
  the native Add workspace button stay visible.
- The editor has no multi-select drag and no drag between browser windows.
- The move and organize copy runs in-process on the Host thread; very large
  transcripts make the request proportionally longer.
- A move needs the target workspace directory to exist; **New workspace…**
  needs a composed directory picker, and without one the dialog says a
  workspace cannot be created there.
- An unreadable or oversized `sections.json` or `organizer-log.json` blocks a
  pass and **Undo** with an error instead of being replaced with defaults.

## Migrating

This package is the merged successor to `dsh-move-to-workspace` and the private
`dsh-sidebar-sections` plugin; the GitHub repository was renamed in place, so
stars, issues and history are preserved. Install `dsh-workspace-studio` and
remove the old plugin: `plugin-data/dsh-sidebar-sections/` is no longer read.
Browser-local collapse, branch and plan state is imported once from the former
`dsh.sidebar-sections.*` keys and rewritten under `dsh.workspace-studio.*`. The
old npm package (`dsh-move-to-workspace`) is deprecated in favour of this one
and remains installable.

## Development

```sh
npm test
npm pack --dry-run
```

The Host half is split into two Loader rows, and the browser half registers
both surfaces under one client module. Tests under `test/` cover the move,
organize and delete routes and rollbacks, the section plan and revision guard,
the organizer path and undo, client helpers, and the registry doctor.

`npm run registry-doctor` reports a registry damaged by the 0.1.8/0.1.9 folder
aliasing bug: duplicate rows for one folder and Sessions with two owners.
Report-only by default; `--fix` backs up and refuses while the Host runs.

### Provenance

0.3.0 was the manual bootstrap release and has no npm provenance attestation.
From 0.3.1 onward the GitHub release workflow publishes with trusted publishing
and SLSA provenance. Verify with:

```sh
npm view dsh-workspace-studio@<version> dist.attestations
```

## Uninstall

Remove the bundle and restart the Harness:

```sh
dsh plugin --profile <profile> remove dsh-workspace-studio
```

Section and organizer files under `plugin-data/dsh-workspace-studio/` stay on
disk; delete them yourself if you want a clean slate. The archived originals of
moved conversations remain Sessions.

## Changelog

See [CHANGELOG.md](https://github.com/Stijnus/dsh-workspace-studio/blob/main/CHANGELOG.md).

## Contributing

Issues and pull requests are welcome. For bug reports, include your Harness
version, plugin version, the sidebar mode (WorkSpace, Workspace Tree or In one
list), and steps to reproduce; omit transcript content.

## License

MIT
