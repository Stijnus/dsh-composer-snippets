# README refresh — review record

Rebuilt 2026-12-13, after the original staging folder was deleted. That folder was
never committed (no Trash entry, no APFS snapshot), so this record reconstructs the
**applied** text from each repository's own history rather than the original drafts.

Everything below is a copy, not a proposal. Each file is byte-identical to the
`README.md` at the commit named:

```sh
git -C ../dsh-moodboard show 1c9a6d0:README.md | diff - dsh-moodboard.md   # no output
```

## Provenance

| File | Repo | Commit | Date | Lines |
| --- | --- | --- | --- | --- |
| `dsh-composer-snippets.md` | dsh-composer-snippets | `fe89bd1` | 2026-12-13 | 513 |
| `dsh-moodboard.md` | dsh-moodboard | `1c9a6d0` | 2026-12-12 | 364 |
| `dsh-prompt-rewrite.md` | dsh-prompt-rewrite | `5b45919` | 2026-12-12 | 347 |
| `dsh-skills-studio.md` | dsh-skills-studio | `e49aafc` | 2026-12-12 | 341 |
| `dsh-workspace-studio.md` | dsh-workspace-studio | `cdf64eb` | 2026-12-12 | 362 |
| `dsh-workspace-status.md` | dsh-workspace-status | `567c80c` | 2026-12-12 | 416 |
| `dsh-rev-eng.md` | dsh-rev-eng | `1c6ed55` | 2026-12-12 | 619 |

All seven come from the commit that applied the README rewrite in that repo. Two
differ from the text that was reviewed at approval time, so they are the shipped
result, not the reviewed draft:

- **snippets** — `ccd243e` applied the draft; `fe89bd1` is the reviewed text that
  followed, with the fixes listed below.
- **rev-eng** — the reviewed draft was 449 lines; the applied rewrite is 619. Later
  commits (`bd993c7`, `8740e52`, `a5fe7d0`) added the stars badge, the 0.2.3 refresh
  and the 0.2.4 fix.

## What the review changed

Verified in the committed files:

- **snippets** — 18 prose lines over 200 characters wrapped so the source stays
  readable; the `## 中文说明` section reflowed from 3 very long lines to 10; the
  Ideas-results caption corrected (the cards show a **clipped** body, not the full
  one); the YAML comment rule stated exactly ("begin a line or follow whitespace");
  the duplicated snippet-id rule removed from *How it works*.
- **rev-eng** — "BAMA walks 21 steps" corrected to BAMA's 21 **skills**; a duplicated
  Windows bullet removed.
- **skills-studio** — broken `#usage` anchor; `~` paths that parsed as YAML null
  quoted; the `/health` value described as the state version, not the package
  version; 109/109 tests re-run.
- **workspace-studio** — branch rail attributed correctly (the Host calls
  `workspaces.insertSessionBefore`); move-cleanup consequence; the **Group by →
  WorkSpace** precondition; a Chinese sentence scoped to organize/delete.
- **workspace-status** — three rails condensed, "blocked on an approval", "two
  internal DOM details".
- **moodboard**, **prompt-rewrite** — reported complete by their drafters before the
  restart that interrupted the run.

## What was lost with the original folder

The review scaffolding was not recoverable: `TEMPLATE.md`, `CONTEXT.md`,
`contact-sheet.png`, `tools/validate_drafts.py` (the template validator), the
original draft texts, and the per-draft review notes. The demo GIFs were not lost —
each was shipped into its repo's `docs/` and is served by the READMEs above.
