# Changelog

All notable changes to this package are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## Unreleased

## 0.3.7 — 2027-01-01

### Fixed

- **My Plugins → Latest release:** the Host version route now reads the installed
  `package.json` version on every request instead of the version captured when the
  Host module loaded, and a cached npm answer re-evaluates the status when that
  version changes. A version bump in a linked checkout — or a release published
  without reloading the plugin — no longer shows **Update available** for a copy
  that is already current.

## 0.3.6 — 2027-01-01

### Added

- **My Plugins → Snippets → Settings** now edits the plugin's real
  configuration through the active profile's config editor: snippet folders,
  `replaceDefaults`, `writeDirectory`, and the Ideas window plus an optional
  model route. A save applies without a restart, and the Host routes
  `GET`/`POST /snippets/settings` report the configured values and the
  effective scan and save paths.
- **Latest release** in the plugin page's right-hand **Version information**
  rail (below the native Current version, Code source, and Package name facts)
  compares the installed version with the latest npm release, shows the latest
  version and the time of the last check, links to a newer GitHub release, and
  has **Check again**. The Host route `GET /snippets/version` reads the npm
  registry (with npm's mainland mirror as fallback), caches a successful
  answer for five minutes, and reports unpublished and unreachable states
  instead of failing the page. `?refresh=1` bypasses the cache.

## 0.3.5 — 2026-12-29

### Fixed

- Install and activate on DeepSeek Harness 0.4.0-rc.1: `engines.dsh` now accepts
  `>=0.4.0-rc.1 <0.5.0-0`, and the Host injects the renamed
  `connection:authentication` service key.

## 0.3.4 — 2026-12-24

### Fixed

- Keep the `Snippets` page responsive when its main pane narrows beside the
  Harness sidebar. Cards, fields, footer actions, and Ideas content now shrink
  or stack instead of overflowing horizontally.
- Honor the collapsed-sidebar window-control clearance, reveal the stacked
  editor after selecting or creating a snippet, and keep save and validation
  feedback visible beside the editor actions.

## 0.3.3 — 2026-12-13

Documentation release. No runtime change.

### Changed

- README: replace the slideshow GIF with a 35-second motion demo
  (`docs/demo.mp4`) and an 8-second trailer (`docs/demo-hero.gif`), rendered
  from the deterministic 1920×1080 stage in `docs/demo-stage/`.
- README: remove the retired `docs/demo.gif`. The already-published 0.3.2 npm
  README still embeds it, so that page shows a broken demo image until the next
  release; README and README.zh-CN carry a note.

## 0.3.2 — 2026-12-13

Documentation release. No runtime change.

### Changed

- README: state the DeepSeek Harness minimum as `0.3.0-rc.1` and record that
  0.2.x is no longer supported.
- CHANGELOG: the 0.3.1 section records the 0.2.x support drop.

## 0.3.1 — 2026-12-13

DSH 0.3 compatibility release. No change to the snippet format, the manager, or
the Ideas UI.

### Changed

- **Dropped DeepSeek Harness 0.2.x support.** The Host now requires
  `>=0.3.0-rc.1 <0.4.0-0`; the `connection.authentication` sub-service does not
  exist on 0.2.x. Stay on `dsh-composer-snippets@0.3.0` if you still run
  Harness 0.2.x.

### Fixed

- Inject `connection.authentication` alongside `connection`, so
  `ctx.connection.admit()` resolves the credential verifier on DSH 0.3.0-rc.1.

## 0.3.0 — 2026-12-12

### Added

- **Ideas tab.** The Snippets page now has a second tab that reads the user's
  prompts from the last 24 hours (all workspaces), groups exact repeats, and
  asks the configured model for reusable snippets plus prompt patterns the
  library does not cover yet (prediction, memory, list, plan, review, debug,
  and more). Every result is an unsaved draft: **Save** writes the generated
  Markdown, **Review & edit** opens it in the library editor, and nothing is
  created automatically.
- **Owner-only `POST /snippets/suggest`.** Reads candidate sessions through
  `ctx.sessionQuery`, strips harness-injected text and `/commands`, skips
  subagent sessions, clips the prompt digest, and runs one auxiliary call
  through `ctx.llm` on the app's default route (or a fixed `suggest` route).
  Results are validated against the existing triggers and aliases, and a
  bounded in-memory cache reuses a finished analysis for 10 minutes.
- **Bounded history read.** At most 40 recent sessions, 150 prompts, and 20
  seconds of history scanning per analysis, with the limits configurable under
  `suggest` in the plugin config.
- **Consolidated suggestions.** The model is instructed to combine overlapping
  prompts and existing snippets into one draft instead of returning
  near-duplicates. A draft that subsumes existing snippets carries a `merges`
  list; the card shows it as **Combines /old-a, /old-b**. If the library itself
  contains overlapping snippets (such as a `-copy` variant), the result adds a
  **Consolidate the library** section with one combined replacement, capped by
  `suggest.maxCleanup`. Saving still creates only the new draft — old snippet
  files are never deleted automatically.
- Bilingual copy for the new tab, its loading, empty, error, and saved states.

### Fixed

- **The Snippets page scrolls again.** The page itself is now the scroll
  container (`height: 100%`, `min-height: 0`, `overflow-y: auto`) instead of
  growing under the layout's clipped centre column, so long Library lists and
  multi-card Ideas results can be reached with the wheel or trackpad. The live
  check scrolled through an oversized Library and through every Ideas section,
  including recurring, new-pattern, and library-consolidation cards.

### Changed

- The catalog reports `suggestHours`, and the Ideas tab uses it both to select
  recent sessions and in its request, so the window follows
  `suggest.windowHours` instead of a second client constant.
- The README and plugin description no longer claim the plugin makes no model
  requests: insertion stays local, and the Ideas tab makes exactly one call
  when the user asks for it.

### Removed

- Four bundled starter snippets were removed: `/review`, `/verify`, `/tests`
  (alias `/test`), and `/explain-this`. The package now ships `/standup`,
  `/explain-error`, and `/wrap-up`. The removed prompts remain available
  through the Ideas tab, which can propose merged replacements from recent
  prompts.

## 0.2.3 — 2026-12-06

### Changed

- The read-only banner names the folder a snippet comes from instead of
  repeating its file name, so a bundled starter points at the plugin's snippets
  folder rather than saying "this snippet comes from verify.md". Long folder
  paths are shortened at a path separator, so they never start mid-word.

## 0.2.2 — 2026-12-06

### Changed

- **The panel follows the harness theme.** Surfaces, borders, radii and the
  accent now resolve from the Harness design tokens (`--dsw-alias-*`,
  `--dsw-radius-*`, `--ds-font-family-code`) instead of the plugin's own tan
  canvas and coral accent. The primary action uses
  `--dsw-alias-brand-primary`, which is monochrome by design, and the page
  canvas reads `--dsw-alias-bg-base` like every other harness page, so the
  panel matches the surrounding chrome in light and dark.

### Fixed

- Catalog ids now include the `.md` extension. A file written `NOTES.MD` is
  editable and deletable again (the old id rebuilt a lower-case `NOTES.md` that
  does not exist on a case-sensitive filesystem), and `foo.md.md` no longer
  shares the id of `foo.md`, so deleting one can no longer remove the other.
- Saving a snippet keeps a hand-written block scalar (`notes: |`) or a nested
  mapping under an unknown key whole, instead of leaving the header behind
  without its indented value.
- Duplicating a snippet keeps its `kind` and `order`, so a copied `command` or
  `example` starter no longer becomes a `prompt` at the default order.
- The temporary file used by an atomic save is named per request rather than per
  millisecond, so two simultaneous saves of one snippet cannot share it and
  report a failed rename after replacing the file.

## 0.2.1 — 2026-12-06

### Fixed

- npm now serves the English `README.md` as the package readme. The Chinese
  README moved to `docs/README.zh-CN.md` so npm's readme picker can no longer
  select it over `README.md`.

## 0.2.0 — 2026-12-06

### Added

- A **Snippets** panel in the left sidebar with a full manager: searchable
  list, new, edit, delete, duplicate for read-only snippets, an
  unsaved-changes guard, and ⌘S/Ctrl+S to save.
- Two owner-only Host endpoints, `POST /snippets/save` and
  `POST /snippets/delete`, that write Markdown under the write directory
  (default `~/.dsh/snippets`) with atomic rename, the per-file size limit, and
  refusals for `..` paths, symbolic links, and duplicate triggers or aliases.
  Unknown frontmatter keys already in a file are preserved.
- The `writeDirectory` configuration option. The catalog now reports each
  snippet's `writable` state and the write directory, so the panel can show
  read-only snippets instead of failing a save.

### Changed

- The Snippets panel follows the Shelf direction: a warm canvas, a two-column
  grid of snippet cards showing the trigger, kind and tags, and the editor as
  a sticky inspector beside the grid. Selection gets a coral edge, Delete is a
  red-tinted button, and read-only snippets are marked `READ-ONLY` on their
  card. Colours come from the app tokens, with warm light and dark variants.

## [0.1.4] - 2026-12-05

### Added

- Two more starter snippets: `/wrap-up` (aliases `/wrap`, `/wu`) summarizes the
  session with change, open, and next sections; `/explain-this` explains a file
  or diff in plain language with path and line citations. Both ship in the
  package's `snippets/` folder alongside the existing five examples.

## [0.1.3] - 2026-12-05

### Fixed

- The default personal snippets directory now follows `$DSH_HOME` instead of
  always assuming `~/.dsh`.
- Enter no longer waits on or fails against an unavailable snippet catalog:
  with no catalog loaded, a slash submission falls through to the normal
  message path instead of surfacing a snippets error.

## [0.1.2] - 2026-12-05

### Changed

- Release and test workflows now use `actions/checkout@v5` and
  `actions/setup-node@v5`, which run on Node 24 and resolve the Node 20
  deprecation notice. This is a CI-only patch; plugin behavior is unchanged.

## [0.1.1] - 2026-12-05

### Changed

- Documentation-only release: npm is now the primary install path in the
  English and Chinese READMEs, and the repository homepage points at the npm
  package page.
- Tagged releases publish through npm trusted publishing, so the workflow
  needs no stored token and the published tarball carries a provenance
  attestation.

## [0.1.0] - 2026-12-05

Initial release.

### Added

- A **Snippets** group in the composer's `/` trigger menu. Picking a row inserts
  the snippet body at the typed trigger and leaves it editable; nothing is sent.
- Bare-trigger expansion: `/trigger` followed by Space (or Enter on a highlighted
  menu row) expands the snippet in place.
- Host-side snippet catalog loaded from `~/.dsh/snippets`, the package's
  `snippets/` folder, and optional configured directories. Directories are
  scanned in precedence order, with `replaceDefaults` to opt out of the defaults.
- Markdown snippet format with frontmatter: `trigger`, `aliases`, `title`,
  `description`, `kind`, `tags`, `order`, and `enabled`; filename fallback for
  the trigger; nested folders; empty-frontmatter and quoted-boolean handling.
- `{{date}}`, `{{time}}`, `{{datetime}}`, and `{{weekday}}` placeholders,
  expanded at insertion with the browser's local time.
- `/snippets` command listing loaded triggers with aliases, searched
  directories, and parse warnings.
- Owner-only `GET /snippets/catalog` endpoint consumed by the browser half; the
  page keeps a short-lived cache and logs one warning if a refresh fails.
- Five starter snippets: `/standup`, `/review`, `/verify`, `/tests` (alias
  `/test`), and `/explain-error` (aliases `/explain`, `/why`).
- Tests for the frontmatter parser, directory scanning, duplicate handling,
  ordering, catalog authorization, menu rows, insertion, and placeholders.

### Fixed

- Enter on a bare snippet trigger with the menu closed shows an insertion hint
  instead of silently sending the literal trigger or silently doing nothing.
- Duplicate relative filenames in two snippet roots no longer resolve to the
  wrong body; catalog ids are directory-qualified and picks resolve by trigger
  first.
