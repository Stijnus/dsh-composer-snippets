/* dsh-composer-snippets · README demo — edit decision list
 *
 * All times are seconds. The stage is 1920×1080 @ 30 fps; total 34.8 s.
 * `window.seek(t)` is a pure function of this data — every hold still drifts,
 * every state change is a 160–240 ms dissolve, nothing depends on wall clock.
 *
 * Coordinate spaces
 *   u, v   normalised point inside the 1440×900 app viewport (0..1, top-left)
 *   ax, ay desired screen position of that point (the camera clamps x so the
 *          window never covers the caption rail: window left edge >= 404 px)
 *   z      camera zoom (1 = window laid out at 1240×775 on the stage)
 */

window.STAGE_TIMELINE = {
  duration: 34.8,
  fps: 30,

  intro: {
    t0: 0,
    t1: 3.0,
    title: "Snippets",
    tagline: "Your prompts, one keystroke away",
    pills: ["Library", "/ triggers", "Editor", "Ideas"],
  },

  outro: {
    t0: 31.9,
    t1: 34.8,
    title: "Snippets",
    tagline: "Markdown files you own, one / away.",
    cmd: "dsh plugin --profile <profile> add dsh-composer-snippets",
    foot: "Library · / triggers · Editor · Ideas",
  },

  chapters: [
    { t0: 3.0, t1: 6.8, index: "01", title: "The library", sub: "Every snippet is a Markdown file in ~/.dsh/snippets." },
    { t0: 6.8, t1: 9.5, index: "02", title: "Find one fast", sub: "Search by trigger, title, alias, or tag." },
    { t0: 9.5, t1: 15.4, index: "03", title: "Insert from the / menu", sub: "Type /, filter, press Enter — the body lands at the caret." },
    { t0: 15.4, t1: 18.8, index: "04", title: "Or fire the trigger", sub: "Type /standup and press Space. Same file, one keystroke less." },
    { t0: 18.8, t1: 23.3, index: "05", title: "Edit and save", sub: "Tags, aliases, and the body save straight back to the file." },
    { t0: 23.3, t1: 26.8, index: "06", title: "Team snippets", sub: "A repo folder stays read-only until you duplicate it." },
    { t0: 26.8, t1: 31.9, index: "07", title: "Ideas from the last day", sub: "One model call. Every draft is reviewed before it is saved." },
  ],

  /* ── beats ──────────────────────────────────────────────────────────── */
  cues: {
    windowIn: [2.25, 2.95],
    windowOut: [31.95, 32.65],
    railIn: [3.0, 3.35],
    railOut: [31.6, 31.9],

    selectStandup: 4.5,
    selectHandoff: 23.78,

    searchFocus: [6.92, 9.35],
    searchType: [7.06, 7.66],
    searchClear: [9.0, 9.3],

    chatIn: [9.45, 9.7],
    chatOut: [18.72, 18.95],

    composerFocusAt: 10.34,
    typeSlashAt: 10.55,
    typeStand: [10.72, 11.2],
    menuOpenAt: 10.6,
    menuCloseAt: 12.0,

    insertBodyAt: 12.0,
    growIn: [12.0, 12.42],
    clearDraft: [15.38, 15.68],
    typeTrigger: [15.95, 16.68],
    expandAt: 17.0,
    growExpand: [17.0, 17.34],

    tagsFocusAt: 19.4,
    tagsType: [19.72, 20.35],
    tagsBlurAt: 21.2,
    saveAt: 20.82,
    savedAt: 21.02,

    duplicateAt: 25.55,

    ideasTabAt: 26.9,
    ideasBusyAt: 27.85,
    ideasReadyAt: 29.15,
    ideaSaveAt: 30.9,
    scrollIdeas: [29.35, 29.95],
    scrollIdeasTo: 212,
  },

  /* ── camera ─────────────────────────────────────────────────────────── */
  camera: [
    /* intro — the window fades in behind the title, already drifting */
    { t: 0.0, u: 0.5, v: 0.5, z: 0.88, ax: 1020, ay: 528, e: "inOut" },
    { t: 2.35, u: 0.5, v: 0.5, z: 0.92, ax: 1044, ay: 534, e: "inOut" },
    { t: 3.0, u: 0.5, v: 0.5, z: 1.0, ax: 1060, ay: 540, e: "inOutQuint" },

    /* 01 · the library — settle on the grid, then the inspector */
    { t: 3.65, u: 0.5, v: 0.5, z: 1.02, ax: 1080, ay: 544, e: "inOut" },
    { t: 4.5, u: 0.45, v: 0.37, z: 1.11, ax: 1026, ay: 413, e: "inOutQuint" },
    { t: 5.5, u: 0.6, v: 0.5, z: 1.09, ax: 1140, ay: 534, e: "inOut" },
    { t: 6.4, u: 0.62, v: 0.5, z: 1.1, ax: 1150, ay: 536, e: "inOut" },

    /* 02 · search */
    { t: 7.0, u: 0.42, v: 0.24, z: 1.15, ax: 1006, ay: 294, e: "inOutQuint" },
    { t: 8.3, u: 0.43, v: 0.3, z: 1.16, ax: 1010, ay: 346, e: "inOut" },
    { t: 9.2, u: 0.44, v: 0.33, z: 1.16, ax: 1014, ay: 373, e: "inOut" },

    /* 03 · insert from the / menu */
    { t: 9.7, u: 0.58, v: 0.55, z: 1.0, ax: 1120, ay: 578, e: "inOutQuint" },
    { t: 10.4, u: 0.6, v: 0.72, z: 1.09, ax: 1104, ay: 708, e: "inOutQuint" },
    { t: 11.4, u: 0.6, v: 0.7, z: 1.1, ax: 1108, ay: 706, e: "inOut" },
    { t: 12.4, u: 0.6, v: 0.66, z: 1.1, ax: 1108, ay: 672, e: "inOut" },
    { t: 13.3, u: 0.6, v: 0.62, z: 1.09, ax: 1106, ay: 634, e: "inOut" },
    { t: 14.6, u: 0.6, v: 0.6, z: 1.1, ax: 1106, ay: 621, e: "inOut" },

    /* 04 · space trigger */
    { t: 15.5, u: 0.6, v: 0.7, z: 1.1, ax: 1106, ay: 706, e: "inOutQuint" },
    { t: 16.6, u: 0.6, v: 0.7, z: 1.11, ax: 1108, ay: 697, e: "inOut" },
    { t: 17.8, u: 0.6, v: 0.6, z: 1.1, ax: 1108, ay: 621, e: "inOut" },
    { t: 18.4, u: 0.6, v: 0.6, z: 1.1, ax: 1108, ay: 621, e: "inOut" },

    /* 05 · edit and save */
    { t: 19.0, u: 0.7, v: 0.5, z: 1.04, ax: 1280, ay: 538, e: "inOutQuint" },
    { t: 19.7, u: 0.78, v: 0.5, z: 1.07, ax: 1420, ay: 534, e: "inOut" },
    { t: 20.6, u: 0.84, v: 0.86, z: 1.07, ax: 1470, ay: 833, e: "inOut" },
    { t: 21.2, u: 0.7, v: 0.34, z: 1.06, ax: 1330, ay: 404, e: "inOut" },
    { t: 22.2, u: 0.7, v: 0.36, z: 1.06, ax: 1334, ay: 421, e: "inOut" },

    /* 06 · team snippets (row four of the grid, then the banner) */
    { t: 23.0, u: 0.45, v: 0.6, z: 1.03, ax: 1040, ay: 619, e: "inOutQuint" },
    { t: 23.8, u: 0.45, v: 0.78, z: 1.09, ax: 1040, ay: 759, e: "inOutQuint" },
    { t: 24.5, u: 0.78, v: 0.5, z: 1.07, ax: 1420, ay: 534, e: "inOutQuint" },
    { t: 25.6, u: 0.84, v: 0.78, z: 1.07, ax: 1470, ay: 767, e: "inOut" },
    { t: 25.98, u: 0.3, v: 0.2, z: 1.07, ax: 802, ay: 286, e: "inOut" },

    /* 07 · ideas */
    { t: 26.4, u: 0.55, v: 0.28, z: 1.04, ax: 1030, ay: 360, e: "inOutQuint" },
    { t: 27.1, u: 0.76, v: 0.28, z: 1.05, ax: 1394, ay: 358, e: "inOut" },
    { t: 28.0, u: 0.75, v: 0.3, z: 1.1, ax: 1376, ay: 360, e: "inOut" },
    { t: 29.05, u: 0.72, v: 0.34, z: 1.11, ax: 1330, ay: 385, e: "inOut" },
    { t: 29.75, u: 0.62, v: 0.52, z: 1.05, ax: 1190, ay: 553, e: "inOutQuint" },
    { t: 30.5, u: 0.62, v: 0.62, z: 1.05, ax: 1190, ay: 635, e: "inOut" },
    { t: 31.4, u: 0.62, v: 0.64, z: 1.05, ax: 1190, ay: 651, e: "inOut" },

    /* outro — pull back */
    { t: 32.1, u: 0.55, v: 0.5, z: 1.0, ax: 1120, ay: 540, e: "inOutQuint" },
    { t: 32.7, u: 0.5, v: 0.5, z: 0.94, ax: 1040, ay: 540, e: "inOut" },
    { t: 34.8, u: 0.5, v: 0.5, z: 0.9, ax: 1012, ay: 540, e: "inOut" },
  ],

  /* ── focus rings ────────────────────────────────────────────────────────
   * `el` is a data-el hook in the rebuilt UI; the ring is measured from the
   * live DOM every frame, so it cannot drift from the control.
   */
  rings: [
    { t0: 4.15, t1: 5.15, el: "card-standup", pad: 4 },
    { t0: 5.35, t1: 6.4, el: "editor", pad: 0 },
    { t0: 6.9, t1: 9.35, el: "search", pad: 4 },
    { t0: 7.95, t1: 8.7, el: "card-standup", pad: 4 },
    { t0: 13.15, t1: 14.75, el: "composer", pad: 5 },
    { t0: 17.55, t1: 18.55, el: "composer", pad: 5, tone: "ok" },
    { t0: 20.45, t1: 20.78, el: "save", pad: 5 },
    { t0: 21.05, t1: 22.3, el: "status", pad: 5, tone: "ok" },
    { t0: 24.35, t1: 25.3, el: "banner", pad: 5 },
    { t0: 25.35, t1: 25.58, el: "duplicate", pad: 5, tone: "warn" },
    { t0: 29.85, t1: 30.85, el: "idea-save", pad: 5 },
    { t0: 30.95, t1: 31.55, el: "idea-save", pad: 5, tone: "ok" },
  ],

  /* ── cursor ─────────────────────────────────────────────────────────────
   * Waypoints in stage pixels or anchored to a control (fx/fy are fractions of
   * its box). The pointer is glued to the camera, so it tracks every move.
   */
  cursor: [
    { t: 3.7, x: 1660, y: 800, vis: 0 },
    { t: 4.12, el: "card-standup", fx: 0.56, fy: 0.52, vis: 1 },
    { t: 4.62, el: "card-standup", fx: 0.56, fy: 0.52 },
    { t: 5.05, el: "editor", fx: 0.5, fy: 0.46 },
    { t: 6.45, el: "editor", fx: 0.52, fy: 0.44 },
    { t: 6.94, el: "search", fx: 0.3, fy: 0.52 },
    { t: 7.9, el: "search", fx: 0.32, fy: 0.52 },
    { t: 8.7, el: "search", fx: 0.34, fy: 0.52 },
    { t: 9.4, el: "search", fx: 0.36, fy: 0.52 },
    { t: 9.9, x: 1460, y: 640 },
    { t: 10.34, el: "composer", fx: 0.62, fy: 0.5 },
    { t: 10.6, el: "composer", fx: 0.9, fy: 0.8 },
    { t: 15.9, el: "composer", fx: 0.9, fy: 0.8 },
    { t: 17.2, el: "composer", fx: 0.9, fy: 0.8 },
    { t: 18.3, el: "composer", fx: 0.9, fy: 0.8 },
    { t: 18.95, el: "editor", fx: 0.34, fy: 0.5 },
    { t: 19.5, el: "field-tags", fx: 0.24, fy: 0.5 },
    { t: 20.1, el: "field-tags", fx: 0.3, fy: 0.5 },
    { t: 20.72, el: "save", fx: 0.5, fy: 0.5 },
    { t: 21.02, el: "save", fx: 0.5, fy: 0.5 },
    { t: 21.4, el: "status", fx: 0.2, fy: 0.5 },
    { t: 22.4, el: "status", fx: 0.2, fy: 0.5 },
    { t: 23.15, el: "card-handoff", fx: 0.5, fy: 0.5 },
    { t: 23.8, el: "card-handoff", fx: 0.5, fy: 0.5 },
    { t: 24.25, el: "banner", fx: 0.55, fy: 0.55 },
    { t: 25.2, el: "duplicate", fx: 0.5, fy: 0.5 },
    { t: 25.6, el: "duplicate", fx: 0.5, fy: 0.5 },
    { t: 26.1, el: "duplicate", fx: 0.5, fy: 0.5 },
    { t: 26.86, el: "tab-ideas", fx: 0.5, fy: 0.5 },
    { t: 27.1, el: "tab-ideas", fx: 0.5, fy: 0.5 },
    { t: 27.5, el: "find-snippets", fx: 0.62, fy: 0.5 },
    { t: 27.86, el: "find-snippets", fx: 0.62, fy: 0.5 },
    { t: 28.4, el: "find-snippets", fx: 0.62, fy: 0.5 },
    { t: 29.6, el: "idea-save", fx: 0.55, fy: 0.5 },
    { t: 30.9, el: "idea-save", fx: 0.55, fy: 0.5 },
    { t: 31.35, el: "idea-save", fx: 0.55, fy: 0.5 },
    { t: 31.7, el: "idea-save", fx: 0.55, fy: 0.5, vis: 0 },
  ],

  clicks: [4.55, 6.96, 10.36, 19.52, 20.82, 23.8, 25.55, 26.9, 27.86, 30.9],

  /* key hints shown next to the composer */
  keys: [
    { t0: 11.86, t1: 12.5, label: "return", el: "composer" },
    { t0: 16.92, t1: 17.55, label: "space", el: "composer" },
  ],
};
