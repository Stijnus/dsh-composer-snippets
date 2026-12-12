# dsh-composer-snippets

[English](./README.md) · [中文](./docs/README.zh-CN.md)

[![npm](https://img.shields.io/npm/v/dsh-composer-snippets)](https://www.npmjs.com/package/dsh-composer-snippets)
[![test](https://github.com/Stijnus/dsh-composer-snippets/actions/workflows/test.yml/badge.svg)](https://github.com/Stijnus/dsh-composer-snippets/actions/workflows/test.yml)
[![release](https://github.com/Stijnus/dsh-composer-snippets/actions/workflows/release.yml/badge.svg)](https://github.com/Stijnus/dsh-composer-snippets/actions/workflows/release.yml)
[![license](https://img.shields.io/npm/l/dsh-composer-snippets)](LICENSE)
[![topic](https://img.shields.io/badge/topic-dsh--plugin-blue)](https://github.com/topics/dsh-plugin)

> **Your best prompts, one keystroke away.** A local-first snippet library for
> the **DeepSeek Harness** composer: plain Markdown files, two ways to insert,
> a real manager in the app — and an **Ideas** tab that turns the prompts you
> actually repeat into new snippets.

Every snippet is a file you own. Type `/` and pick it from the **Snippets**
group, or type `/standup` and press **Space** — the body lands in your draft,
editable, unsent. Open **Snippets** in the left sidebar to search, edit,
duplicate, and delete the files. Open **Ideas** when you want the model to read
your last day of prompts and draft the snippets you are missing.

| | |
| --- | --- |
| **Insert** | `/` menu, or `/trigger` + **Space** (aliases expand the same way) |
| **Store** | Markdown + frontmatter in `~/.dsh/snippets`, one file per snippet |
| **Manage** | Sidebar → **Snippets**: search, create, edit, duplicate, delete, `⌘S` |
| **Discover** | Sidebar → **Snippets → Ideas**: one explicit model call over recent prompts |
| **Local by default** | Inserting, listing, editing, and saving never call a model |
| **No lock-in** | Plain files: version them, sync them, edit them in any editor |

![The Snippets manager: a searchable library on the left and a frontmatter-plus-body editor on the right](https://raw.githubusercontent.com/Stijnus/dsh-composer-snippets/main/docs/preview.jpg?v=0.3.0)

<sub>The **Library** tab: search the library on the left, edit frontmatter and body on the right. Snippets in your own folder save straight back to their Markdown file.</sub>

[Quick start](#quick-start) · [Usage](#usage) · [Examples](#examples) · [Ideas](#ideas-from-your-own-prompts) · [Format](#snippet-format) · [Configuration](#configuration) · [Limitations](#limitations)

## Why this one

A snippet library only earns its place if inserting a prompt is faster than
retyping it. This one is built around the two things that decide that: **speed
of insertion** and **ownership of the text**.

- **Two speeds, one library.** Browse by typing `/` when you are not sure what
  exists, or fire a short trigger with Space when your hands already know the
  name. Both insert the same file.
- **A real manager, not a settings field.** Search the library, edit frontmatter
  and body side by side, duplicate a read-only example into your folder, delete
  with confirmation, and save from anywhere on the page with `⌘S` / `Ctrl+S`.
- **Your files, your tools.** Snippets are ordinary Markdown with a small
  frontmatter block. `git`, dotfiles, an editor macro, or a script that writes
  Markdown all work. There is no database, no account, and no sync service.
- **Team prompts without a server.** Point the plugin at a repo's
  `.dsh/snippets` directory and everyone who opens that project gets the same
  triggers. Project snippets are read-only in the app, so nobody edits the
  team's copy by accident.
- **Ideas that are grounded in your work.** The Ideas tab reads the prompts from
  your last 24 hours, finds what you keep rewriting, and proposes snippets plus
  prompt patterns your library does not cover — including a merged replacement
  when two existing snippets overlap. Nothing is saved until you choose it.
- **Fast, and quiet.** Insertion is local and instant. The only model call in
  the plugin is the one you start from the Ideas tab.

## Quick start

Requires **DeepSeek Harness `>=0.2.1-rc.3 <0.3.0-0`** (desktop app or Web GUI).
Current release: [latest on npm](https://www.npmjs.com/package/dsh-composer-snippets).

### From the app

1. Open **Plugins → Add plugin**.
2. Enter `dsh-composer-snippets` and confirm.
3. Refresh the page once — the browser half of a new plugin needs a reload.

### From the CLI

```sh
dsh plugin --profile web add dsh-composer-snippets
```

Replace `web` with your profile name. Then refresh the page.

### From a local checkout

Useful while developing the plugin; the app reads your working copy.

```sh
dsh plugin --profile web add /absolute/path/to/dsh-composer-snippets
```

### From the plugin index

Add this URL under **Plugins → Discover → Index sources** to see the plugin in
the in-app browser:

```
https://raw.githubusercontent.com/Stijnus/dsh-composer-snippets/main/market-index.json
```

### Check that it worked

1. Open **Snippets** in the left sidebar — the library lists the three bundled
   examples and anything already in `~/.dsh/snippets`.
2. Type `/` in the composer and look for the **Snippets** group.
3. Type `/standup` and press **Space**. The trigger should become the standup
   prompt, with nothing sent.

### If something does not show up

- **No Snippets group.** Refresh the page — the browser half loads on reload.
  Confirm the plugin is enabled under **Plugins** and your Harness version is
  inside the supported range.
- **No `/standup`.** Run `/snippets` to see what loaded and from where. A
  personal file with the same trigger overrides the bundled one.
- **Save is disabled.** The configured `writeDirectory` is not one of the
  scanned directories; add it to `directories` or point `writeDirectory` at a
  scanned directory.

## Usage

### Insert a snippet

There are two paths to the same file:

| Path | How | Best for |
| --- | --- | --- |
| **Menu** | Type `/`, keep typing to filter, then pick a row | Browsing and discovery |
| **Space trigger** | Type `/standup` and press **Space** | Triggers you use every day |

![Typing /standup in the composer: the Snippets group shows the Daily standup row above the draft](https://raw.githubusercontent.com/Stijnus/dsh-composer-snippets/main/docs/composer.jpg?v=0.3.0)

<sub>Type `/` and filter: the menu shows each snippet's title, trigger, and description. The draft stays editable.</sub>

- The menu filters by **trigger, title, alias, and tag**.
- An alias works exactly like a trigger: `/su` + **Space** expands `/standup`.
- With the menu open on the matching row, **Enter** inserts the same body.
- Insertion fills the draft as plain text and puts the caret at the end.
  **Nothing is sent** until you submit, so you can edit the result first.

A few rules worth knowing:

- **Built-in commands win.** If a command already claims a token (`/model`, for
  example), that command opens instead of your snippet. The snippet still
  appears in the Snippets group. Avoid duplicating command and skill names.
- **Space accepts the bare token.** `/standup extra text` is treated as a normal
  message, not an expansion.
- **Enter is for the menu.** With the menu closed and a loaded trigger, Enter
  shows an insertion hint rather than expanding; use Space.
- **Only primary triggers are menu rows.** Aliases are expansion shortcuts.

Run the `/snippets` command for a quick text list of every loaded trigger, its
aliases, the directories that were scanned, and any file warnings.

### Your first snippet

A snippet can be as small as one Markdown file. Create
`~/.dsh/snippets/standup.md`:

```markdown
Summarize this session as of {{date}} ({{weekday}}).

Use three short sections:
- Yesterday: what changed, naming files or commits when available.
- Today: the most valuable next steps, ordered by impact.
- Blockers: anything waiting on a decision, access, or review, or "None".

Keep it under 150 words and do not invent work that is not visible in the repository.
```

That is the whole file. The **filename is the trigger**, so `/standup` +
**Space** inserts it, and `{{date}}` / `{{weekday}}` are filled at insertion
time. No frontmatter is required.

Add frontmatter when you want a friendlier menu row, aliases, tags, or ordering:

```markdown
---
title: Daily standup
description: Summarize yesterday, today, and blockers
kind: prompt
tags: [daily, status]
aliases: [su, ds]
order: 10
---
Write my daily standup from the work visible in this workspace.
```

### Manage the library in the app

Open **Snippets** in the sidebar. The **Library** tab lists every loaded snippet
and edits the file directly.

- **New snippet** starts a blank file. **Save** writes `<trigger>.md` into the
  write directory (`~/.dsh/snippets` by default); the composer menu picks it up
  on its next read.
- **Edit** rewrites the file in place. Changing the trigger only changes the
  frontmatter, so the file name and id stay put.
- **Duplicate** copies a bundled or project snippet into your folder. It keeps
  the kind and order, and leaves the original alone; aliases stay with the
  original.
- **Delete** removes the file after a confirmation.
- **⌘S / Ctrl+S** saves from anywhere on the page, and the footer marks unsaved
  changes before you switch snippets.

Files outside your write directory are read-only and offer **Duplicate**
instead of **Save**; the page names the folder each snippet comes from. Saving
normalizes the plugin's own frontmatter fields, preserves unknown keys you
added by hand, writes owner-only files, and refuses `..` paths, symbolic links,
and duplicate triggers or aliases.

## Examples

Copy any of these into `~/.dsh/snippets/<trigger>.md`, or paste the body into
**New snippet**. The bodies are starting points: edit them until they sound like
you.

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

### `/incident` — turn a debugging session into notes

```markdown
---
title: Incident notes
description: Write a short incident note from this session
kind: prompt
tags: [ops, incident]
order: 30
---
Write an incident note dated {{date}}.

Sections:
- Impact: who or what was affected, and for how long.
- Cause: the mechanism, not just the symptom.
- Timeline: the key changes and discoveries, newest last.
- Fix: what changed, and the test or check that proves it.
- Follow-up: the smallest prevention step worth doing now.

Use only evidence from this session. Mark anything unverified as "unverified".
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

### The three bundled starters

Installing the plugin also gives you working examples to try before writing
your own:

| Trigger | Aliases | What it does |
| --- | --- | --- |
| `/standup` | `/su`, `/ds` | Summarize yesterday, today, and blockers from the workspace |
| `/explain-error` | `/explain`, `/why` | Diagnose one error and propose the smallest safe fix |
| `/wrap-up` | `/wrap`, `/wu` | Summarize the session, what is open, and the next step |

They live in the package and are read-only in the manager — **Duplicate** one to
make it yours.

## Ideas from your own prompts

The **Ideas** tab is where the library starts working for you: it reads the
prompts you have already sent, finds the ones you keep rewriting, and drafts the
snippets that would have saved you the typing.

Open **Snippets → Ideas** and press **Find snippets**.

![The Ideas tab: a Prompt coach card showing the last 24 hours, the recent-session count, and the Find snippets button](https://raw.githubusercontent.com/Stijnus/dsh-composer-snippets/main/docs/ideas.jpg?v=0.3.0)

<sub>The **Ideas** tab. One explicit model call over the last day of prompts; every result is a draft you choose to save.</sub>

- **What it reads.** Prompts from the last 24 hours across all workspaces,
  newest sessions first. Exact repeats are grouped and counted. Subagent
  sessions, fork-inherited prompts, `/commands`, and harness-injected text are
  left out, so a fork cannot double-count its parent's prompts.
- **What it sends.** The recent prompt text plus the trigger, title,
  description, and a short body excerpt of the snippets you already have — so it
  does not propose what you already own. Only when you press the button.
- **What you get.**
  - **Prompts you keep writing** — recurring prompts grouped into one reusable
    snippet, with a use count and an exact excerpt.
  - **Patterns to try next** — prompt shapes your library does not cover, each
    tagged with a lens such as `prediction`, `memory`, `list`, `plan`, `review`,
    or `debug`.
  - **Consolidate the library** — when two saved snippets overlap (a `-copy`
    variant, for example), one combined replacement. A draft that subsumes
    existing snippets lists them under **Combines**; the old files are never
    deleted for you.
- **Every result is a draft.** **Save** writes the generated Markdown
  immediately; **Review & edit** opens it in the Library editor first. Existing
  triggers and aliases are never overwritten — a colliding suggestion is
  dropped.
- **One call, cached.** One model request per analysis, reused for 10 minutes
  for the same sessions, window, library, and model. **Analyze again** forces a
  fresh request.
- **Bounded work.** At most 40 recent sessions, 150 prompts, and 20 seconds of
  history scanning, with prompts clipped before they reach the model. Every
  limit is configurable.

![Ideas results from a sanitized demo library: two recurring-prompt drafts and three prompt patterns](https://raw.githubusercontent.com/Stijnus/dsh-composer-snippets/main/docs/ideas-results.jpg?v=0.3.0)

<sub>An example run from a sanitized demo library: two **Prompts you keep writing** drafts and three **Patterns to try next** cards. Every card carries the full body, trigger, and Save / Review & edit controls.</sub>

**Privacy and cost.** The request goes through the same configured model route
as a normal turn, so your provider's charges for that call apply. Prompt text is
sent only when you press the button; the result is not written to a session log
or to disk, and the call is not counted in the session token meter. The tab
needs a build that exposes `ctx.llm` and `ctx.sessionQuery`; without them it
explains that suggestions are unavailable while the Library keeps working.

Pin the route for this feature if you do not want it to use the session default:

```yaml
- id: composer-snippets
  name: dsh-composer-snippets
  config:
    suggest:
      provider: deepseek-account
      model: deepseek-flash
```

## Snippet format

One snippet per Markdown file. Frontmatter is optional; everything after it is
the body that gets inserted.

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

Use three short sections: Yesterday, Today, Blockers.
```

### Frontmatter fields

| Field | Type | Default | Meaning |
| --- | --- | --- | --- |
| `trigger` | string | filename stem | Slash name typed after `/`. A leading `/` is stripped; spaces become `-`; must match `^[a-z0-9][a-z0-9._-]*$` after lowercasing. |
| `aliases` | string or list | none | Extra spellings that expand like the trigger, e.g. `[su, ds]`. Only the primary trigger appears in the menu. |
| `title` | string | derived from trigger | Menu row title. |
| `description` | string | first body line | Menu row description, clipped to 160 characters. |
| `kind` | string | `prompt` | Free-form classification such as `prompt`, `command`, or `example`; shown as the badge in the manager. |
| `tags` | string or list | none | Searchable tags. |
| `order` | number | `1000` | Menu position; lower values appear first. |
| `enabled` | boolean | `true` | Set `false` to keep the file but exclude the snippet. A quoted `"false"` works too. |

### Placeholders

The body is inserted verbatim except for these tokens, filled with the browser's
local time at insertion:

| Placeholder | Result |
| --- | --- |
| `{{date}}` | `2026-12-12` |
| `{{time}}` | `14:32` |
| `{{datetime}}` | `2026-12-12 14:32` |
| `{{weekday}}` | `Friday` |

Unknown `{{...}}` tokens are left untouched.

### Format details

<details>
<summary>Parser subset, file limits, and collision rules</summary>

- The parser supports a small YAML subset: `key: value` pairs, inline arrays
  (`[a, b]`), block lists (`- a`), quoted or unquoted scalars, booleans, and
  `# comments`. Nested mappings and multi-line folded values are not supported.
- A `#` after whitespace starts a comment, so quote a value that contains one:
  `title: "Fix bug #42"`. An empty frontmatter block is allowed.
- One snippet per file. Its id is the relative path (extension included, so
  `NOTES.MD` and `NOTES.md` stay distinct) prefixed with the directory index, so
  identical relative paths in two roots never collide.
- Maximum 64 KiB per file, 500 snippets, and four nested directory levels. Only
  `.md` files are read; dot-files and dot-folders are skipped.
- Empty bodies, unusable triggers, and over-limit files are skipped with a
  warning; `/snippets` shows the first few.
- A duplicate trigger or alias is skipped. The earlier directory, then the
  earlier file in sort order, keeps it.
- Saving rewrites the plugin's frontmatter fields. Unknown keys and their
  indented values are preserved, but comments elsewhere in a saved block are
  dropped.

</details>

## Where snippets live

Directories are scanned in order, and the first definition of a trigger wins.
Configured directories run before the defaults.

| Order | Directory | Purpose |
| --- | --- | --- |
| 1 | configured `directories` | project or team snippets |
| 2 | `~/.dsh/snippets` (or `$DSH_HOME/snippets`) | your personal snippets |
| 3 | `<this package>/snippets` | the three bundled examples |

Add a project folder in `cordis.patch.yml`:

```yaml
- insert:
    - id: composer-snippets
      name: dsh-composer-snippets
      config:
        directories:
          - '/absolute/path/to/a/project/.dsh/snippets'
        # replaceDefaults: true   # drop the personal and bundled directories
```

Configured entries are prepended, so adding a project directory does not hide
your personal snippets or the examples. Set `replaceDefaults: true` to use only
the configured list. Relative paths resolve against the Harness process working
directory, so prefer absolute or `~/...` paths.

The manager writes to one directory: `~/.dsh/snippets` when it is scanned,
otherwise the first scanned directory. Set `writeDirectory` to change it; it
must be one of the scanned directories, or saving is disabled. Project snippets
stay read-only in the app — **Duplicate** before editing.

## Configuration

All keys are optional. Add them under the plugin's `config` in
`cordis.patch.yml`.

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
| `provider` / `model` | session default | Pin the model route for Ideas; set both or neither. |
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

The catalog is served from the owner-only endpoint `GET /snippets/catalog`. The
browser caches it for about 1.5 seconds, so an edit shows up on the next menu
open or trigger expansion. A failed read keeps the last good catalog and logs
one console warning.

## Limitations

- **Web and desktop composer only.** No CLI or SDK surface yet.
- **The `/` trigger only.** The menu group title is the English "Snippets"; this
  build has no plugin hook for localizing input-trigger group titles.
- **Space needs the bare token.** `/standup extra text` is a normal message.
- **Enter does not expand a closed menu.** It shows an insertion hint for a
  loaded trigger; use Space.
- **One write directory.** Snippets in project folders are read-only until
  duplicated.
- **Four placeholders**, with no cursor placeholder or selected-text
  substitution.
- **Trigger collisions are not pre-checked.** Avoid reusing built-in command or
  skill names.
- **No model-facing tool yet.** Snippets are a user-insertion feature.
- **Ideas depends on the build.** It needs `ctx.llm` and `ctx.sessionQuery`, and
  its cache lives in memory, so a restart starts fresh.

## Development

```sh
npm install       # dev dependency: ESLint
npm run lint      # eslint . with the flat config
npm test          # node --test
npm pack --dry-run
```

`test/host.test.mjs` covers frontmatter parsing, directory scanning, collisions,
ordering, the catalog endpoint, the save/delete endpoints, prompt harvesting,
suggestion parsing, and the suggest route with its cache.
`test/client.test.mjs` loads `client.js` with a fake module loader and exercises
menu candidates, direct trigger expansion, placeholders, pick resolution, the
registered source object, the manager's save/duplicate/delete requests, and the
Ideas tab's analyze, save, and review flows.

The client registers into the shipped input-trigger service and relies on the
conversation input machine applying `text` outcomes from menu picks and Space
adjudication. The host uses the `webServer`, `connection`, and `commands`
services and accepts only owner peers on the catalog endpoint. Re-test those
contracts before widening the compatibility range.

Release flow: [RELEASING.md](RELEASING.md). Changes: [CHANGELOG.md](CHANGELOG.md).

## Contributing

Issues and pull requests are welcome. Add a test under `test/` for a behavior
change, and run `npm test` and `npm run lint` before opening the PR. If you want
a snippet in the starter set, open an issue with the file and its trigger first.

## License

[MIT](LICENSE)

<sub>More from this suite: [Moodboard](https://github.com/Stijnus/dsh-moodboard) · [Composer Predictions](https://github.com/Stijnus/dsh-composer-predictions) · [Move to Workspace](https://github.com/Stijnus/dsh-move-to-workspace) · [Workspace Status](https://github.com/Stijnus/dsh-workspace-status) · [Prompt Rewrite](https://github.com/Stijnus/dsh-prompt-optimizer) · [Skills Studio](https://github.com/Stijnus/dsh-skills-studio)</sub>

<sub>⭐ If this saves you a step, a star helps the next DSH user find it.</sub>
