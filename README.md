# dsh-composer-snippets

[English](./README.md) · [中文](./docs/README.zh-CN.md)

[![npm](https://img.shields.io/npm/v/dsh-composer-snippets)](https://www.npmjs.com/package/dsh-composer-snippets)
[![test](https://github.com/Stijnus/dsh-composer-snippets/actions/workflows/test.yml/badge.svg)](https://github.com/Stijnus/dsh-composer-snippets/actions/workflows/test.yml)
[![release](https://github.com/Stijnus/dsh-composer-snippets/actions/workflows/release.yml/badge.svg)](https://github.com/Stijnus/dsh-composer-snippets/actions/workflows/release.yml)
[![license](https://img.shields.io/npm/l/dsh-composer-snippets)](LICENSE)

Reusable prompt, command, and example snippets for the **DeepSeek Harness**
composer. Keep your most-used text in Markdown files; insert one with a short
slash trigger instead of retyping or hunting through notes.

Typing `/` opens the composer's existing trigger menu. This plugin adds a
**Snippets** group to that menu; picking a row replaces the typed trigger with
the snippet body. Nothing is sent until you submit, so the inserted text stays
editable.

- **Menu insert** — type `/`, filter the **Snippets** group, pick a row.
- **Short trigger** — type `/standup` and press **Space**; the token becomes the
  snippet body, ready to edit and send.
- **Manage in the app** — open **Snippets** in the left sidebar to create,
  edit, duplicate, or delete the Markdown files; the starter set stays
  read-only, and the page names the folder it lives in.
- **Your files** — snippets are plain Markdown with frontmatter in
  `~/.dsh/snippets`; no database, no sync.
- **No model calls** — insertion is local, and the plugin makes no model
  requests of its own.

## Install

Requires DeepSeek Harness `>=0.2.1-rc.3 <0.3.0-0`. Current release:
[latest on npm](https://www.npmjs.com/package/dsh-composer-snippets).

In the desktop app or Web GUI: **Plugins → Install**, enter
`dsh-composer-snippets`. Or from a terminal with a DSH profile:

```sh
dsh plugin --profile <name> add dsh-composer-snippets
```

Then refresh the page (a new browser half needs one reload). A linked source
checkout also works while developing:

```sh
dsh plugin --profile <name> add /absolute/path/to/dsh-composer-snippets
```

Or add the plugin market index in **Plugins → Discover → Index sources**:

```
https://raw.githubusercontent.com/Stijnus/dsh-composer-snippets/main/market-index.json
```

## Use

1. **Browse.** Type `/` in the composer and pick a row from the **Snippets**
   group. Keep typing to filter by trigger, title, alias, or tag.
2. **Short trigger.** Type `/standup` and press **Space**. The token expands
   into the snippet body; the message is not sent. With the menu open on the
   matching row, Enter inserts the same body.
3. **List triggers.** Run the `/snippets` command to see every loaded trigger
   with its aliases, the directories that were searched, and any parse
   warnings.

Insertion formats the body as plain text in the current draft and leaves the
caret at the end. A bare `/trigger` followed by Enter with the menu closed is
not inserted by the installed submit machine; once the catalog is loaded it
shows a hint instead of silently sending the literal trigger. If the catalog
has not loaded yet, Enter falls through as a normal message.

Command names win over snippet triggers where the built-in command claims the
token: a snippet called `model` still appears in the Snippets group, but
`/model` opens the model picker. Popup and action commands do not claim the
Space path, so avoid duplicating built-in command or skill names when a
Space-triggered snippet must work.

## Manage snippets

The plugin adds a **Snippets** entry to the left sidebar. Its page lists every
loaded snippet and edits the files directly:

- **New snippet** starts a blank file. **Save** writes `<trigger>.md` into the
  write directory (`~/.dsh/snippets` by default), and the composer menu picks it
  up on its next read.
- **Edit** rewrites the file in place. Changing the trigger only changes the
  frontmatter, so the file and its id stay put; unknown frontmatter keys you
  added by hand are preserved.
- **Duplicate** copies a starter or project snippet into your directory so you
  can change it. Aliases are not copied because they still belong to the
  original, while its kind and order are kept. Files outside the write directory
  stay read-only and offer Duplicate instead of Save, and the page names the
  folder each one lives in.
- **Delete** removes the file after a confirmation.
- **⌘S / Ctrl+S** saves from anywhere on the page, and the footer marks unsaved
  changes before you switch snippets.

Saving normalizes the file to the plugin's field set (`title`, `description`,
`kind`, `tags`, `aliases`, `trigger`, `order`) and keeps unknown keys with their
indented values; a comment outside a preserved key's block is dropped. Writes
are owner-only, bounded by `maxFileBytes`, and refuse `..` paths, symbolic
links, and duplicate triggers or aliases.

## Snippets directory format

A snippet is one Markdown file. The file's **frontmatter** defines the trigger;
everything after the frontmatter is the body that gets inserted.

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

### Where files are read

Directories are scanned in order; the first definition of a trigger wins.
Configured directories run before the defaults.

| Order | Directory | Purpose |
| --- | --- | --- |
| 1 | configured `directories` | project or team snippets |
| 2 | `~/.dsh/snippets` (or `$DSH_HOME/snippets`) | your personal snippets |
| 3 | `<this package>/snippets` | starter examples shipped with the plugin |

Configure more directories in `cordis.patch.yml`:

```yaml
- insert:
    - id: composer-snippets
      name: dsh-composer-snippets
      config:
        directories:
          - '/absolute/path/to/a/project/.dsh/snippets'
        # replaceDefaults: true   # drop the two default directories entirely
```

Configured entries are added in front of the defaults, so one project
directory does not hide your personal snippets or the starter examples. Set
`replaceDefaults: true` to use only the configured list. Relative paths resolve
against the Harness process working directory, so prefer absolute or `~/...`
paths. Nested folders are allowed up to four levels; only `.md` files are read
and dot-files are skipped.

### Frontmatter fields

| Field | Type | Default | Meaning |
| --- | --- | --- | --- |
| `trigger` | string | filename stem | Slash name typed after `/`. A leading `/` is stripped; spaces become `-`; must match `^[a-z0-9][a-z0-9._-]*$` after lowercasing. |
| `aliases` | string or list | none | Extra spellings for the same snippet, e.g. `[su, ds]`. They expand like the trigger but only the primary trigger appears in the menu. |
| `title` | string | derived from trigger | Menu row title. |
| `description` | string | first body line | Menu row description, clipped to 160 characters. |
| `kind` | string | `prompt` | Free-form classification such as `prompt`, `command`, or `example`. Kept as classification metadata in this version; the menu does not group by it or search it yet. |
| `tags` | string or list | none | Searchable tags (also reserved for future filtering). |
| `order` | number | `1000` | Menu position; lower values appear first. |
| `enabled` | boolean | `true` | Set `false` to keep the definition in the file but exclude it. A quoted `"false"` is accepted too. |

The parser intentionally supports a small YAML subset: `key: value` pairs,
inline arrays (`[a, b]`), block lists (`- a`), quoted or unquoted scalars,
booleans, and `# comments`. Nested mappings and multi-line folded values are
not supported. As in YAML, a `#` after whitespace starts a comment, so quote a
value that contains one (`title: "Fix bug #42"`). An empty frontmatter block
(`---` / `---`) is allowed.

### Placeholders

The body is inserted verbatim except for these placeholders, expanded with the
browser's local time at insertion:

| Placeholder | Result |
| --- | --- |
| `{{date}}` | `2026-12-05` |
| `{{time}}` | `14:32` |
| `{{datetime}}` | `2026-12-05 14:32` |
| `{{weekday}}` | `Friday` |

Unknown `{{...}}` tokens are left untouched.

### Starter snippets

The package ships seven examples: `/standup`, `/review`, `/verify`, `/tests`
(alias `/test`), `/explain-error` (aliases `/explain`, `/why`), `/wrap-up`
(aliases `/wrap`, `/wu`), and `/explain-this`. Copy them into `~/.dsh/snippets`
and edit freely, or add new files there.

### File format rules

- One snippet per file; the file path without `.md` is its stable id, prefixed
  with its directory index so identical relative paths in two roots stay
  distinct.
- Maximum 64 KiB per file, 500 snippets, and four nested directory levels.
- Empty bodies, unusable triggers, and over-limit files are skipped with a
  warning; `/snippets` shows the first few warnings.
- A duplicate trigger or alias is skipped; the earlier directory or file keeps
  it.

## Configuration

| Key | Default | Meaning |
| --- | --- | --- |
| `directories` | none | Extra snippet directories, scanned before the defaults. |
| `replaceDefaults` | `false` | Use only `directories`, dropping `~/.dsh/snippets` and the starter examples. |
| `writeDirectory` | personal directory | Where the manager saves. Defaults to `~/.dsh/snippets` when it is scanned, otherwise the first scanned directory; it must be one of the scanned directories. |
| `maxFileBytes` | `65536` | Per-file size ceiling (512 B–1 MiB). |
| `maxSnippets` | `500` | Loaded snippet ceiling (1–5000). |
| `cacheTtlMs` | `1500` | How long the Host reuses one scan before rescanning. |

The catalog is served from the owner-only endpoint `GET /snippets/catalog`;
the browser caches it for about 1.5 seconds, so edits appear on the next menu
open or trigger expansion after that window. A failed catalog read keeps the
last good catalog and logs one console warning.

## Current limitations

- Web and Desktop composer surfaces only; no CLI or SDK surface yet.
- Only the `/` trigger is used, and the menu group title is the English
  "Snippets": the input-trigger pipeline has no plugin hook for group-title
  localization in this build.
- A typed alias expands on Space, but only primary triggers appear as menu
  rows.
- Space insertion accepts the bare token only; `/standup extra text` falls
  through to a normal message.
- Enter with the menu closed shows an insertion hint for a loaded trigger
  instead of expanding, because the installed submit machine applies only
  command claims from Enter adjudication; a cold catalog falls through as a
  normal message.
- Placeholders are limited to the four listed values; there is no cursor
  placeholder or selected-text substitution.
- The manager writes to one directory only. Snippets in a project or configured
  directory are read-only there; the page names their folder, and you must
  Duplicate before editing them.
- Saving a snippet rewrites its frontmatter: an unknown key is kept together
  with its indented value or list items, but a comment elsewhere in that block
  is not.
- Trigger collisions with built-in commands and skills are not detected ahead
  of time; avoid reusing their names.
- No model-facing tool yet; snippets are a user-insertion feature.

## Development

```sh
npm install       # dev dependencies (ESLint)
npm run lint      # eslint . with the flat config
npm test          # node --test
npm pack --dry-run
```

`test/host.test.mjs` covers frontmatter parsing, directory scanning,
collisions, ordering, the catalog endpoint, and the save/delete endpoints.
`test/client.test.mjs` loads `client.js` with a fake module loader and exercises
candidate rows, direct trigger expansion, placeholder expansion, pick
resolution, the registered source object, and the Snippets panel's save,
duplicate, and delete requests.

Release flow: [RELEASING.md](RELEASING.md).

<sub>More from this suite: [Moodboard](https://github.com/Stijnus/dsh-moodboard) · [Composer Predictions](https://github.com/Stijnus/dsh-composer-predictions) · [Move to Workspace](https://github.com/Stijnus/dsh-move-to-workspace) · [Workspace Status](https://github.com/Stijnus/dsh-workspace-status) · [Prompt Rewrite](https://github.com/Stijnus/dsh-prompt-optimizer)</sub>

<sub>⭐ If this saves you a step, a star helps the next DSH user find it.</sub>
