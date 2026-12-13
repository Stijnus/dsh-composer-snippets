# Demo stage — storyboard & renderer

A deterministic, 1920×1080 / 30 fps motion stage for the `dsh-composer-snippets`
README demo: a warm paper backdrop, one crisp Harness window with a soft shadow,
slow camera moves into the real UI, a hand cursor with click ripples, small
lower-left captions, and a `/` trigger menu that pops in above the composer.

Everything is driven by `window.seek(t)` — the stage is a pure function of time,
so any frame can be re-rendered byte-identically.

| file | role |
| --- | --- |
| `index.html` | stage skeleton (paper, camera, window, rail, title cards, cursor) |
| `stage.css` | stage chrome: paper, window, caption rail, title cards, cursor, rings |
| `app.css` | rebuilt Harness shell (sidebar, conversation, composer, `/` menu) and Host tokens |
| `page.css` | the plugin's own panel CSS, copied verbatim from `client.js` |
| `defaults.js` | viewport, window layout, rail guard |
| `timeline.js` | the edit decision list: camera, chapters, cues, rings, cursor, clicks |
| `app.js` | builds the app DOM and renders it from a state object |
| `stage.js` | renderer: camera, panes, typing, rings, cursor, captions, `seek()` |
| `render.py` | Playwright Chromium renderer (stills, sequences, trailer GIF, determinism) |

---

## 1. Storyboard

**Length 34.8 s · 1044 frames @ 30 fps.** Seven feature chapters after a 3.0 s
title card, closed by a 2.9 s outro. No scene is ever fully static: each hold
carries a slow camera drift of 0.5–1.5 % so the eye never lands on a frozen
frame.

| # | start | dur | chapter | window state | camera | motion beats |
| --- | --- | --- | --- | --- | --- | --- |
| 0 | 0.0 | 3.0 | *intro* | paper | 0.88→1.0, centred | mark, wordmark, tagline, four pills rise in sequence; window fades in from 2.25 |
| 1 | 3.0 | 3.8 | 01 The library | library, nothing selected | push into the card grid, then the inspector | cursor enters 3.7; ring on `/standup` 4.15; click 4.55 fills the inspector; ring on the editor 5.35 |
| 2 | 6.8 | 2.7 | 02 Find one fast | library, standup selected | push to the search field | click 6.96; type `standup` 7.06–7.66; the grid filters to one card; ring 7.95; backspace clears it 9.0–9.3 |
| 3 | 9.5 | 5.9 | 03 Insert from the / menu | conversation | pull out, push back to the composer | click composer 10.36; type `/` 10.55 → menu pops in; type `stand`; `return` key hint 11.86; 12.0 Enter inserts the body (reveal 900 cps); composer grows 118→290 px; ring 13.15 |
| 4 | 15.4 | 3.4 | 04 Or fire the trigger | conversation | hold on the composer | old draft fades 15.38–15.68; type `/standup` 15.95–16.68; `space` key hint 16.92; 17.0 the body expands at once; ring 17.55 |
| 5 | 18.8 | 4.5 | 05 Edit and save | library, standup selected | push to the inspector, then the footer | click Tags 19.52; type `, weekly`; **Unsaved changes** appears; ring on **Save** 20.45; click 20.82; status line **Saved to standup.md** 21.02; ring 21.05 |
| 6 | 23.3 | 3.5 | 06 Team snippets | library, `/handoff` read-only | pan to row four, then the read-only banner | click `/handoff` 23.8; banner + disabled fields; ring 24.35; click **Duplicate** 25.55; status **Duplicated — review the copy, then save it.** 25.67 |
| 7 | 26.8 | 5.1 | 07 Ideas from the last day | Ideas tab | push to the coach hero, then the results | click Ideas 26.9; click **Find snippets** 27.86; spinner line 27.85–29.15; results + summary; page scrolls 212 px; ring on **Save** 29.85; click 30.9 → **Saved** |
| 8 | 31.9 | 2.9 | *outro* | paper | pull back 1.05→0.90 | window fades 31.95–32.65; mark, wordmark, tagline, install command, footer line rise |

Exact keyframes, cue times, ring rectangles and cursor waypoints live in
[`timeline.js`](timeline.js) — edit that file, not the renderer.

### Transition rules

* **No cuts.** Pane changes (page ⇄ conversation) are 250 ms opacity dissolves;
  camera moves are 600–1100 ms with `inOutQuint` / `inOut`; every caption fades
  over 240 ms and rises 6 px.
* **Popups pop.** The `/` menu scales from 0.96 with an 8 px rise (bottom origin,
  220 ms). Hover/selected rows are time-driven beats, so the cursor, the ring and
  the highlighted row always agree.
* **UI state is time-driven.** Typing, the search filter, the dirty chip, the
  status line, the Ideas phase and the page scroll are all derived from `t`; no
  DOM event or CSS transition is involved.
* **The camera keeps the caption rail clear.** The window's stage-space left edge
  is clamped at `x = 404`, so the lower-left caption never sits on the UI.
* **The window stays framed.** Camera anchors are chosen so the window's top and
  bottom edges keep a 70–150 px paper margin at every keyframe; the exception is
  chapter 7, where the page itself scrolls inside the window.
* **The cursor is glued to UI coordinates**, resolved through the live camera and
  the element's measured DOM rect each frame; click ripples are 0.34 s.
* **No overlay covers the UI** other than the focus rings and the small keyboard
  hints (return / space), which sit beside the composer, not on it.

---

## 2. Design direction

| token | value |
| --- | --- |
| paper | `#f4f0e9` → `#e9e2d6` radial, light from upper-left, 5 % multiply grain, warm vignette |
| ink | `#1b1917`; secondary `#5b554e`; tertiary `#8d857a` |
| accent | `#4d6bfe` for chapter ticks, rings and the progress rule only |
| state | success `#4aa072`, warn `#c65c4a` (read-only banner, undone edits) — rings only |
| type | `system-ui / SF Pro`; wordmark 104 px / -0.038 em; caption title 23 px 620; caption sub 14 px |
| mono | `ui-monospace / SF Mono` for chapter index, brand, tags, install command |
| window | 1240×775 (16:10 from the 1440×900 app viewport), radius 16 px, three-layer shadow + 1 px inner ring |
| cursor | hand pointer, 34 px, screen-space |
| caption rail | 404 px paper gutter left of the window: brand top-left, chapter ticks + `01 / 07` + title + sub + progress rule bottom-left |

The app window is the product's own design: the page is drawn with the plugin's
`PAGE_CSS` (copied from `client.js`) and the Host's light-theme tokens; the
sidebar, conversation and composer follow the Harness shell (12/16/20 px radii,
neutral-bluish surface ramp, 12–15 px type).

---

## 3. Asset model

Everything in the window is rebuilt in HTML/CSS, not screenshotted. That is a
deliberate difference from screenshot-based stages: the film has to animate
typing, filtering, insertion, selection and a save confirmation, and every one of
those has to stay crisp at 1080p.

1. **App shell** — 288 px sidebar (`app.css`) with the Snippets panel entry,
   workspace groups and the profile footer; a conversation view with one user
   message, one assistant reply and the composer.
2. **Product page** — `page.css` is the plugin's `PAGE_CSS` verbatim. Keep it in
   sync by re-copying the template literal from `client.js` when the panel CSS
   changes; the token block it reads lives on `.app` in `app.css`.
3. **Trigger menu** — rebuilt from the composer's `/` menu: group label, row
   title + trigger + description, selected row fill.
4. **Status line / banners / dirty chip** — the product's own elements
   (`.dsh-snip-status`, `.dsh-snip-banner`, `.dsh-snip-dirty`).
5. **Focus rings** — drawn inside the scaled app; the rectangle is measured from
   the live element (`APP.rect`), so a ring cannot drift from its control.
6. **Cursor, ripples, key hints** — screen space, above everything.

Demo content uses the bundled examples (`/standup`, `/explain-error`, `/wrap-up`,
`/review-changes`, `/run-tests-verify`, `/ship-release`) plus one read-only
project snippet (`/handoff` from `~/acme-api/.dsh/snippets`) and the Ideas
results already used in `docs/ideas-results.jpg`.

---

## 4. Calibration

There are no hotspot tables to maintain. Every ring and cursor waypoint names a
`data-el` hook (`card-standup`, `search`, `editor`, `save`, `composer`,
`idea-save`, …) and the renderer resolves it from the DOM at the current frame:

```js
APP.rect("card-standup") // -> { x, y, w, h } in 1440×900 app CSS px
```

Because the page can scroll (Ideas), the rectangle is re-measured every frame;
that is why the ring on **Save** still lands after the results scroll into view.

To inspect the camera while tuning, open `docs/demo-stage` over a local server
with `?debug=1` (10 % grid plus a live `u v z tx ty` read-out), or render a
review still at the time you are editing.

---

## 5. Rendering

```sh
# review stills
python3 docs/demo-stage/render.py --times 1.8,4.5,7.4,11.5,13.6,17.4,20.2,21.3,24.7,25.6,27.5,29.9,31.2,33.4 \
    --out /tmp/dscs-stills

# full sequence, 1920×1080 @ 30 fps
# → /tmp/dscs-frames/frame_00000.png … frame_01043.png
python3 docs/demo-stage/render.py --frames --fps 30 --out /tmp/dscs-frames

# encode the film (any ffmpeg with libx264)
ffmpeg -framerate 30 -i /tmp/dscs-frames/frame_%05d.png \
    -c:v libx264 -pix_fmt yuv420p -crf 16 -movflags +faststart docs/demo.mp4

# 8-second README trailer: 80 evenly-spaced frames from 1.7 s, 960×540, 10 fps
python3 docs/demo-stage/render.py --gif-from-frames /tmp/dscs-frames \
    --gif-frames 80 --gif-width 960 --gif-colors 256 --gif-start 1.7 \
    --gif-out docs/demo-hero.gif

# determinism check (same t, different seek order → identical SHA-256)
python3 docs/demo-stage/render.py --times 4.9 --check
```

The trailer samples 80 frames of the film evenly from 1.7 s and plays them at
10 fps, so it is an 8 s summary of the 35-second picture and opens on the fully
composed title card (the encoder merges a few identical frames, so the file
stores 76). Its palette is
shared by every frame and split in two: half the entries describe the paper
gradient (taken from the title card, which is mostly backdrop), half describe
the UI (taken from a montage of later frames). Dithering is off and the frames
are not disposed between frames, so the static paper stays cheap for LZW and
the file lands around 3 MB. `docs/demo.mp4` is the full tour; the README links
it from the GIF.
