/* dsh-composer-snippets · README demo stage — the app
 *
 * Rebuilds the parts of DeepSeek Harness the film needs (sidebar, conversation,
 * composer with its "/" menu) and mounts the plugin's real page markup. Every
 * value is a pure function of the state object stage.js derives for a frame,
 * so nothing depends on wall-clock time or user input.
 */
(function () {
  "use strict";

  // ── tiny DOM helpers ─────────────────────────────────────────────────────

  function h(tag, cls, html) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html !== undefined) n.innerHTML = html;
    return n;
  }
  function add(parent, ...kids) {
    for (const kid of kids) if (kid) parent.appendChild(kid);
    return parent;
  }
  function text(s) {
    return document.createTextNode(s);
  }

  // ── line icons (16px grid unless noted) ──────────────────────────────────

  const svg = (body, size = 16, vb = "0 0 16 16") =>
    `<svg width="${size}" height="${size}" viewBox="${vb}" fill="none" stroke="currentColor" ` +
    `stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

  const ICON = {
    snippet20: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="3" y="3.5" width="14" height="13" rx="3"/><path d="M6.5 8h7M6.5 11.5h4.5" stroke-linecap="round"/></svg>`,
    snippet16: svg('<rect x="3" y="3.5" width="10" height="9" rx="2.2"/><path d="M5.6 6.4h4.8M5.6 8.8h3.2"/>', 14),
    plus: svg('<path d="M8 3v10M3 8h10"/>', 12),
    check: svg('<path d="M2.6 8.4 6 11.8 13.4 4.2"/>', 12),
    trash: svg('<path d="M2.5 4.2h11M5.6 4.2V2.8h4.8v1.4M4.4 4.2l.6 9h6l.6-9M6.6 6.4v4.6M9.4 6.4v4.6"/>', 12),
    refresh: svg('<path d="M13 8a5 5 0 1 1-1.6-3.7M13 2.4v3.4H9.6"/>', 12),
    spark: svg('<path d="M8 1.9 9.5 5.9 13.5 7.4 9.5 8.9 8 12.9 6.5 8.9 2.5 7.4 6.5 5.9Z"/><path d="M12.6 11.2v2.8M11.2 12.6h2.8"/>', 12),
    puzzle: svg('<path d="M6.2 2.6c0-1 .8-1.8 1.8-1.8s1.8.8 1.8 1.8v1h1.6c.6 0 1 .5 1 1v1.7h-1c-1 0-1.8.8-1.8 1.8s.8 1.8 1.8 1.8h1v1.7c0 .6-.4 1-1 1h-1.6v-1c0-1-.8-1.8-1.8-1.8s-1.8.8-1.8 1.8v1H4.6c-.6 0-1-.4-1-1V9.9h1c1 0 1.8-.8 1.8-1.8S5.6 6.3 4.6 6.3h-1V4.6c0-.5.5-1 1-1h1.6v-1z"/>', 14),
    clock: svg('<circle cx="8" cy="8" r="5.6"/><path d="M8 4.8V8l2.2 1.6"/>', 14),
    grid: svg('<rect x="2.4" y="2.4" width="4.6" height="4.6" rx="1.2"/><rect x="9" y="2.4" width="4.6" height="4.6" rx="1.2"/><rect x="2.4" y="9" width="4.6" height="4.6" rx="1.2"/><rect x="9" y="9" width="4.6" height="4.6" rx="1.2"/>', 14),
    collapse: svg('<rect x="2.2" y="3" width="11.6" height="10" rx="2"/><path d="M6 3v10M10.6 6.6 8.4 8l2.2 1.4"/>', 14),
    search: svg('<circle cx="7" cy="7" r="4.2"/><path d="m10.2 10.2 3 3"/>', 12),
    sort: svg('<path d="M2.5 4.5h11M4.5 8h7M6.5 11.5h3"/>', 12),
    folderPlus: svg('<path d="M1.8 4.2c0-.6.5-1 1-1h3l1.4 1.5h6c.6 0 1 .4 1 1v6.1c0 .6-.4 1-1 1H2.8c-.5 0-1-.5-1-1V4.2z"/><path d="M8 6.9v3.4M6.3 8.6h3.4"/>', 12),
    plus14: svg('<path d="M8 3v10M3 8h10"/>', 14),
    folder: svg('<path d="M1.9 4.3c0-.5.4-.9.9-.9h2.7l1.3 1.4h5.4c.5 0 .9.4.9.9v5.8c0 .5-.4.9-.9.9H2.8c-.5 0-.9-.4-.9-.9V4.3z"/>', 12),
    gear: svg('<circle cx="8" cy="8" r="2.1"/><path d="M8 1.9v1.5M8 12.6v1.5M1.9 8h1.5M12.6 8h1.5M3.7 3.7l1.1 1.1M11.2 11.2l1.1 1.1M12.3 3.7l-1.1 1.1M4.8 11.2l-1.1 1.1"/>', 13),
    share: svg('<path d="M8 10.2V2.2M5.2 4.9 8 2.1l2.8 2.8"/><path d="M3 8.4v4.2c0 .5.4.9.9.9h8.2c.5 0 .9-.4.9-.9V8.4"/>', 14),
    more: svg('<circle cx="3.4" cy="8" r=".9" fill="currentColor" stroke="none"/><circle cx="8" cy="8" r=".9" fill="currentColor" stroke="none"/><circle cx="12.6" cy="8" r=".9" fill="currentColor" stroke="none"/>', 14),
    mic: svg('<rect x="6.2" y="2" width="3.6" height="7" rx="1.8"/><path d="M3.8 7.6a4.2 4.2 0 0 0 8.4 0M8 11.8V14"/>', 14),
    db: svg('<ellipse cx="8" cy="4" rx="4.6" ry="1.9"/><path d="M3.4 4v3.4c0 1 2 1.9 4.6 1.9s4.6-.9 4.6-1.9V4M3.4 8.6v3.2c0 1 2 1.9 4.6 1.9s4.6-.9 4.6-1.9V8.6"/>', 14),
    arrowUp: svg('<path d="M8 12.8V3.2M4.4 6.8 8 3.2l3.6 3.6"/>', 15),
    moodboard: svg('<rect x="2.4" y="2.4" width="4.5" height="4.5" rx="1.2"/><rect x="9.1" y="2.4" width="4.5" height="4.5" rx="1.2"/><rect x="2.4" y="9.1" width="4.5" height="4.5" rx="1.2"/><rect x="9.1" y="9.1" width="4.5" height="4.5" rx="1.2"/>', 13),
    spark14: svg('<path d="M8 1.9 9.5 5.9 13.5 7.4 9.5 8.9 8 12.9 6.5 8.9 2.5 7.4 6.5 5.9Z"/>', 13),
    chev: svg('<path d="m4.5 6.5 3.5 3.5 3.5-3.5"/>', 12),
    chevRight: svg('<path d="m6 4.5 3.5 3.5L6 11.5"/>', 12),
    brain: svg('<path d="M6.2 3.2a2 2 0 0 0-2 2 2 2 0 0 0-1 3.5 2 2 0 0 0 1.7 2.6 2 2 0 0 0 3.3.6V3.9a2 2 0 0 0-2-.7zM9.8 3.2a2 2 0 0 1 2 2 2 2 0 0 1 1 3.5 2 2 0 0 1-1.7 2.6 2 2 0 0 1-3.3.6"/>', 13),
  };

  // ── content ─────────────────────────────────────────────────────────────

  const STANDUP_BODY =
    "Write my daily standup from the work visible in this workspace and this conversation.\n\n" +
    "Use three short sections:\n" +
    "- Yesterday: what changed, naming files or commits when available.\n" +
    "- Today: the most valuable next steps, ordered by impact.\n" +
    '- Blockers: anything waiting on a decision, access, or review, or "None".\n\n' +
    "Keep it under 150 words and do not invent work that is not visible in the repository or conversation.";

  const SNIPPETS = [
    {
      id: "standup",
      trigger: "standup",
      title: "Daily standup",
      desc: "Ask for a concise standup summary from this workspace and conversation",
      kind: "PROMPT",
      tags: ["daily", "status"],
      aliases: "su, ds",
      /* the footer and the save status show the catalog's relative `source`,
       * exactly like client.js renders snapshot.source */
      source: "standup.md",
      body: STANDUP_BODY,
      writable: true,
    },
    {
      id: "explain-error",
      trigger: "explain-error",
      title: "Explain an error",
      desc: "Diagnose one error message and propose the smallest safe fix",
      kind: "PROMPT",
      tags: ["debugging"],
      aliases: "explain, why",
      source: "explain-error.md",
      body:
        "Explain this error and propose a fix:\n\n```\n<paste the error here>\n```\n\n" +
        "- Explain the mechanism that produces it, not just the symptom.\n" +
        "- Name the file and line in this workspace that is most likely responsible.\n" +
        "- Propose the smallest safe fix and any test that would prove it.",
      writable: true,
    },
    {
      id: "wrap-up",
      trigger: "wrap-up",
      title: "Wrap up this session",
      desc: "Summarize what changed, what is open, and the next step",
      kind: "PROMPT",
      tags: ["session", "summary"],
      aliases: "wrap, wu",
      source: "wrap-up.md",
      body:
        "Summarize this session as of {{date}} ({{weekday}}).\n\n" +
        "- Changed: files and commits, with paths.\n" +
        "- Open: what is unfinished, unverified, or waiting on a decision.\n" +
        "- Next: the single command or action to run next.\n\n" +
        "Keep it under 120 words, and do not claim anything is verified that was not run.",
      writable: true,
    },
    {
      id: "review-changes",
      trigger: "review-changes",
      title: "Review and explain current changes",
      desc: "Review the working-tree diff for bugs, then explain it plainly",
      kind: "PROMPT",
      tags: ["review", "docs"],
      aliases: "rc",
      source: "review-changes.md",
      body:
        "Review the current working-tree diff for bugs, then explain it plainly.\n\n" +
        "- Group changes by intent, not by file.\n" +
        "- Name the riskiest hunk and why it is risky.\n" +
        "- Point at missing tests, and say what they would cover.",
      writable: true,
    },
    {
      id: "run-tests-verify",
      trigger: "run-tests-verify",
      title: "Run tests and full verification",
      desc: "Run the suite, report failures with likely causes, then do the full typecheck/test/build pass",
      kind: "PROMPT",
      tags: ["testing", "quality", "build"],
      aliases: "verify",
      source: "run-tests-verify.md",
      body:
        "Run the test suite, then the typecheck, then the build.\n\n" +
        "- Report each failure with its likely cause and the file that owns it.\n" +
        "- Do not stop at the first failure.\n" +
        "- Finish with one line per stage: pass, fail, or blocked.",
      writable: true,
    },
    {
      id: "ship-release",
      trigger: "ship-release",
      title: "Bump, release, and publish",
      desc: "Bump version, tag, publish to npm, push, and confirm the registry serves it",
      kind: "PROMPT",
      tags: ["release", "npm", "ci"],
      aliases: "ship",
      source: "ship-release.md",
      body:
        "Prepare the next release.\n\n" +
        "- Bump the version, update the changelog, and commit both.\n" +
        "- Tag, push, and publish to npm.\n" +
        "- Confirm the registry serves the new version before you report done.",
      writable: true,
    },
    {
      id: "handoff",
      trigger: "handoff",
      title: "Session handoff",
      desc: "Write a handoff note for the next session, with paths and open questions",
      kind: "PROMPT",
      tags: ["handoff", "project"],
      aliases: "ho",
      source: "handoff.md",
      folder: "~/acme-api/.dsh/snippets",
      body:
        "Write a handoff note for whoever picks this up next.\n\n" +
        "- State of the work, in one paragraph.\n" +
        "- The exact files and commands that matter.\n" +
        "- Open questions and the decision each one needs.",
      writable: false,
    },
  ];

  const MENU_ROWS = [
    { id: "standup", title: "Daily standup", trigger: "standup", desc: "Ask for a concise standup summary from this workspace and conversation" },
    { id: "explain-error", title: "Explain an error", trigger: "explain-error", desc: "Diagnose one error message and propose the smallest safe fix" },
    { id: "wrap-up", title: "Wrap up this session", trigger: "wrap-up", desc: "Summarize what changed, what is open, and the next step" },
    { id: "review-changes", title: "Review and explain current changes", trigger: "review-changes", desc: "Review the working-tree diff for bugs, then explain it plainly" },
  ];

  const IDEA_RESULTS = {
    stats: "4 sessions · 7 prompts · 6 unique",
    generated: "Generated 14:24",
    summary:
      "User mostly reviews diffs, explains failing tests, and drafts checklists, comparisons, and release notes. Gaps: no go/no-go merge gate, no prediction of what breaks first, no durable decision memory.",
    reused: [
      {
        id: "pre-merge-review",
        trigger: "pre-merge-review",
        uses: "2×",
        title: "Pre-merge diff review",
        desc: "Review a diff for regressions and gate the merge decision",
        quote: "Review the checkout diff for regressions before I merge.",
        why: "You ask for this before every merge; the gate is one snippet instead of a paragraph.",
        body:
          "Review the diff for {{branch_or_file}} before I merge.\n\n" +
          "- List regressions it could introduce, ordered by likelihood, each tied to a file and line.\n" +
          "- Check behavior changes, error paths, and anything the tests do not cover.",
      },
      {
        id: "failing-test-fix",
        trigger: "failing-test-fix",
        uses: "1×",
        title: "Explain a failing test",
        desc: "Diagnose a failing test and propose the smallest safe fix",
        quote: "Explain this test failure and propose the smallest safe fix.",
        why: "Turns a raw failure into a mechanism, then a patch.",
        body:
          "Explain why {{test_name}} is failing and propose the smallest safe fix.\n\n" +
          "- Trace the failure to the mechanism, naming the file and line.\n" +
          "- Show the minimal patch and say which existing tests could regress.",
      },
    ],
    ideas: [
      {
        id: "edge-case-checklist",
        trigger: "edge-case-checklist",
        lens: "LIST",
        title: "Edge-case checklist",
        desc: "Exhaustive checklist of edge cases before building or shipping a feature",
        why: "You ask for edge-case checklists one at a time; a reusable pre-build list turns that into a repeatable gate.",
        body:
          "Before I touch {{feature}}, draft an exhaustive checklist of edge cases.\n\n" +
          "Cover empty, boundary, concurrent, retry, partial-failure, and permission cases, plus the input validation each needs.",
      },
      {
        id: "what-breaks-first",
        trigger: "what-breaks-first",
        lens: "PREDICTION",
        title: "What breaks first",
        desc: "Predict the most likely failure in a change before shipping",
        why: "You review diffs for regressions but never ask what fails after deploy; adds forward-looking risk without duplicating the review.",
        body:
          "Given the change in {{scope}}, predict what breaks first in production.\n\n" +
          "Rank the top three failure modes by likelihood and blast radius, each with the trigger condition and the signal I would see.",
      },
      {
        id: "remember-decision",
        trigger: "remember-decision",
        lens: "MEMORY",
        title: "Record a decision",
        desc: "Capture a durable decision so it shapes later work",
        why: "You compare approaches and picks one, but nothing durable captures the choice; this makes later comparisons reuse the prior decision.",
        body:
          "Record this decision: {{decision}}.\n\n" +
          "Include the date, the options considered, why the chosen one won, and what would reverse it.",
      },
    ],
  };

  // ── sidebar ─────────────────────────────────────────────────────────────

  const GROUPS = [
    { name: "APPS", tone: "blue", rows: ["acme-web", "acme-mobile", "design-system"] },
    { name: "PLATFORM", tone: "green", rows: ["acme-api", "billing-service", "infra"] },
    { name: "GROWTH", tone: "amber", rows: ["analytics", "docs-site"] },
    { name: "PERSONAL", tone: "blue", rows: ["notes", "sandbox"] },
  ];

  function buildSidebar(root) {
    const top = h("div", "side-top");
    add(top, h("span", "logo", "deepseek"), h("span", "ver", "v0.3.10"), h("span", "collapse", ICON.collapse));

    const nw = h("div", "new-session", `${ICON.plus}<span>New Session</span>`);

    const nav = h("nav", "nav");
    add(
      nav,
      h("div", "nav-row", `${ICON.puzzle}<span>Plugins</span>`),
      h("div", "nav-row", `${ICON.clock}<span>Automation tasks</span>`),
      (() => { const n = h("div", "nav-row", `${ICON.snippet16}<span>Snippets</span>`); n.setAttribute("data-el", "nav-snippets"); return n; })(),
      h("div", "nav-row", `${ICON.grid}<span>More</span>`),
    );

    const wsHead = h("div", "ws-head");
    add(
      wsHead,
      h("span", "label", "Workspaces"),
      add(
        h("span", "tools"),
        h("span", "", ICON.search),
        h("span", "", ICON.sort),
        h("span", "", ICON.folderPlus),
        h("span", "", ICON.plus),
      ),
    );

    const groups = h("div", "ws-groups");
    for (const g of GROUPS) {
      const box = h("div", "ws-group");
      const head = h("div", "ws-group-head");
      add(
        head,
        h("span", "ws-chev"),
        h("span", "ws-dot", ""),
        h("span", "ws-name", g.name),
        h("span", "ws-count", String(g.rows.length)),
      );
      head.querySelector(".ws-dot").setAttribute("data-tone", g.tone);
      const rows = h("div", "ws-rows");
      for (const name of g.rows) {
        const row = add(h("div", "ws-row"), h("span", "folder", ICON.folder), h("span", "", name));
        if (name === "acme-web") row.classList.add("is-on");
        rows.appendChild(row);
      }
      add(box, head, rows);
      groups.appendChild(box);
    }

    const foot = h("div", "side-foot");
    add(
      foot,
      h("span", "avatar", "S"),
      add(h("span", "", ""), h("div", "", `<div class="who">Stijn</div><div class="plan">Pro plan</div>`)),
      h("span", "gear", ICON.gear),
    );

    add(root, top, nw, nav, wsHead, groups, foot);
  }

  // ── library page ────────────────────────────────────────────────────────

  let pageEl, pageInner, tabs = {}, libraryEl, ideasEl, listEl, cardsEl;
  let searchWrap, searchValue, searchCaret, searchPh;
  let editorEl, emptyEl, bannerEl, fields = {}, dirtyEl, pathEl, footActions, saveBtn;
  let statusEl, statusText, statusIcon;
  let ideasBtn, ideasLoading, ideasResults;
  let cardById = {};

  function field(name, label, hint, opts = {}) {
    const f = h("div", `dsh-snip-field${opts.wide ? " dsh-snip-field--wide" : ""}${opts.mono ? " is-mono" : ""}`);
    const lab = h("label", "dsh-snip-label", label);
    lab.setAttribute("for", `demo-${name}`);
    let input;
    if (opts.multiline) {
      input = h("textarea", "dsh-snip-textarea");
      input.rows = 12;
      input.setAttribute("data-el", "field-body");
    } else if (opts.faux) {
      input = h("div", "dsh-snip-input dsh-snip-input--mono tf-field");
      input.setAttribute("data-el", "field-tags");
      const v = h("span", "tf-value");
      const c = h("i", "tf-caret");
      add(input, v, c);
      input._value = v;
      input._caret = c;
    } else {
      input = h("input", `dsh-snip-input${opts.mono ? " dsh-snip-input--mono" : ""}`);
      if (opts.mono) input.setAttribute("data-el", "field-" + name);
      else input.setAttribute("data-el", "field-" + name);
    }
    input.id = `demo-${name}`;
    input.setAttribute("spellcheck", "false");
    add(f, lab, input);
    if (hint) {
      const hintEl = h("p", "dsh-snip-field-hint", hint);
      hintEl.setAttribute("id", `demo-${name}-hint`);
      f.appendChild(hintEl);
    }
    fields[name] = input;
    return f;
  }

  function buildPage(root) {
    pageEl = h("section", "dsh-snip-page");
    pageEl.setAttribute("data-el", "page");
    pageInner = h("div", "dsh-snip-inner");

    // header
    const head = h("header", "dsh-snip-head");
    const headMain = h("div", "dsh-snip-head-main");
    add(
      headMain,
      h("span", "dsh-snip-head-icon", ICON.snippet20),
      add(
        h("div", "dsh-snip-head-text"),
        h("span", "dsh-snip-eyebrow", "PROMPT LIBRARY"),
        h("h1", "dsh-snip-title", "Snippets"),
        h("p", "dsh-snip-sub", "7 snippets · files live in ~/.dsh/snippets"),
      ),
    );
    const actions = h("div", "dsh-snip-head-actions");
    add(
      actions,
      h("button", "dsh-snip-btn dsh-snip-btn--ghost", `${ICON.refresh}<span>Reload</span>`),
      h("button", "dsh-snip-btn dsh-snip-btn--primary", `${ICON.plus}<span>New snippet</span>`),
    );
    add(head, headMain, actions);

    // tabs
    const tabBar = h("div", "dsh-snip-tabs");
    tabs.library = h("button", "dsh-snip-tab dsh-snip-tab--active", "Library");
    tabs.library.setAttribute("data-el", "tab-library");
    tabs.ideas = h("button", "dsh-snip-tab", `${ICON.spark}<span>Ideas</span>`);
    tabs.ideas.setAttribute("data-el", "tab-ideas");
    add(tabBar, tabs.library, tabs.ideas);

    // status slot (present from the start so the page never jumps)
    statusEl = h("p", "dsh-snip-status");
    statusIcon = h("span", "", ICON.check);
    statusText = h("span", "", "");
    add(statusEl, statusIcon, statusText);
    statusEl.style.visibility = "hidden";
    statusEl.style.minHeight = "18px";
    statusEl.style.margin = "0";

    // library
    libraryEl = h("div", "dsh-snip-library");
    const body = h("div", "dsh-snip-body");
    listEl = h("aside", "dsh-snip-list");

    searchWrap = h("div", "dsh-snip-search sf-wrap");
    const searchField = h("div", "dsh-snip-input sf-field");
    searchField.setAttribute("data-el", "search");
    searchValue = h("span", "sf-value", "");
    searchCaret = h("i", "sf-caret");
    searchPh = h("span", "sf-ph", "Search snippets");
    add(searchField, searchValue, searchCaret, searchPh);
    searchWrap.appendChild(searchField);

    cardsEl = h("div", "dsh-snip-cards");
    cardsEl.setAttribute("role", "list");
    for (const snip of SNIPPETS) {
      const item = h("div", "");
      item.setAttribute("role", "listitem");
      const card = h("button", "dsh-snip-card");
      card.setAttribute("data-el", "card-" + snip.id);
      card.setAttribute("data-id", snip.id);
      const top = h("span", "dsh-snip-card-top");
      add(
        top,
        h("code", "dsh-snip-trigger", "/" + snip.trigger),
        snip.writable ? null : h("span", "dsh-snip-flag", "READ-ONLY"),
        h("span", "dsh-snip-kind", snip.kind),
      );
      const tags = h("span", "dsh-snip-tags");
      for (const tag of snip.tags.slice(0, 3)) tags.appendChild(h("i", "dsh-snip-tag", tag));
      add(
        card,
        top,
        h("span", "dsh-snip-card-title", snip.title),
        h("span", "dsh-snip-card-desc", snip.desc),
        tags,
      );
      item.appendChild(card);
      cardsEl.appendChild(item);
      cardById[snip.id] = card;
    }
    add(listEl, searchWrap, cardsEl);
    add(body, listEl);

    // editor (with an empty state placeholder in the same column)
    const editorCol = h("div", "");
    editorCol.style.position = "sticky";
    editorCol.style.top = "0";
    editorCol.style.display = "flex";
    editorCol.style.flexDirection = "column";
    editorCol.style.gap = "13px";

    bannerEl = h("div", "dsh-snip-banner");
    bannerEl.setAttribute("data-el", "banner");
    add(
      bannerEl,
      h("strong", "", "Not in your snippets folder"),
      h("p", "", "This snippet lives in ~/acme-api/.dsh/snippets. Duplicate it to keep an editable copy in ~/.dsh/snippets."),
    );
    bannerEl.style.display = "none";

    editorEl = h("div", "dsh-snip-editor");
    editorEl.setAttribute("data-el", "editor");

    const fieldGrid = h("div", "dsh-snip-fields");
    add(
      fieldGrid,
      field("trigger", "Trigger", "Typed after / — starts with a letter or digit", { mono: true }),
      field("title", "Title", ""),
      field("description", "Description", "", { wide: true }),
      field("aliases", "Aliases", "Comma separated; expand like the trigger", { mono: true }),
      field("tags", "Tags", "Comma separated, used by search", { faux: true }),
      field("body", "Body", "Inserted as plain text. {{date}}, {{time}}, {{datetime}}, {{weekday}} fill in on insert.", { multiline: true, wide: true }),
    );

    const foot = h("div", "dsh-snip-foot");
    const footInfo = h("div", "dsh-snip-foot-info");
    dirtyEl = h("span", "dsh-snip-dirty", "Unsaved changes");
    dirtyEl.style.display = "none";
    pathEl = h("span", "dsh-snip-path", "standup.md");
    add(footInfo, dirtyEl, pathEl);

    footActions = h("div", "dsh-snip-foot-actions");
    const del = h("button", "dsh-snip-btn dsh-snip-btn--ghost dsh-snip-btn--danger", `${ICON.trash}<span>Delete</span>`);
    del.setAttribute("data-el", "delete");
    saveBtn = h("button", "dsh-snip-btn dsh-snip-btn--primary", `${ICON.check}<span>Save</span>`);
    saveBtn.setAttribute("data-el", "save");
    add(footActions, del, saveBtn);

    add(foot, footInfo, footActions);
    add(editorEl, bannerEl, fieldGrid, foot);

    // empty state (same geometry as the editor)
    emptyEl = h("div", "dsh-snip-empty");
    emptyEl.style.minHeight = "620px";
    add(
      emptyEl,
      h("span", "", ICON.snippet20),
      h("h2", "", "No snippet selected"),
      h("p", "", "Pick a snippet from the list, or create one. Insert any snippet in the composer by typing / and choosing it."),
      h("button", "dsh-snip-btn dsh-snip-btn--primary", `${ICON.plus}<span>New snippet</span>`),
    );
    emptyEl.style.display = "none";

    add(editorCol, emptyEl, editorEl);
    add(body, editorCol);
    add(libraryEl, body);

    // ideas
    ideasEl = h("div", "dsh-snip-ideas");
    const anyIdeas = h("div", "dsh-snip-ideas");

    const hero = h("article", "dsh-snip-idea-hero");
    add(
      hero,
      add(
        h("div", "dsh-snip-idea-hero-text"),
        h("span", "dsh-snip-eyebrow", "PROMPT COACH"),
        h("h2", "dsh-snip-idea-title", "Turn recent prompts into snippets"),
        h("p", "dsh-snip-idea-copy", "Review the prompts you sent in the last 24 hours. The model groups what you repeat and proposes prompt patterns you have not tried."),
        add(
          h("div", "dsh-snip-idea-scope-row"),
          h("span", "dsh-snip-idea-scope", "Last 24 hours · all workspaces"),
          h("span", "dsh-snip-idea-scope", "12 recent sessions"),
        ),
        h("p", "dsh-snip-idea-privacy", "This request sends recent prompt text to your configured model. Nothing is saved until you choose a snippet."),
      ),
      add(
        h("div", "dsh-snip-idea-hero-actions"),
        (ideasBtn = h("button", "dsh-snip-btn dsh-snip-btn--primary", `${ICON.spark14}<span>Find snippets</span>`)),
        h("span", "dsh-snip-idea-hint", "One model call. You review every draft before it is saved."),
      ),
    );

    ideasBtn.setAttribute("data-el", "find-snippets");
    ideasLoading = h("div", "dsh-snip-idea-notices");
    ideasLoading.style.display = "none";
    const loadLine = h("p", "dsh-snip-idea-loading");
    const spinner = h("span", "dsh-snip-spinner");
    add(loadLine, spinner, text("Reading recent prompts and asking the model…"));
    ideasLoading.appendChild(loadLine);
    ideasLoading._spinner = spinner;

    ideasResults = h("div", "");
    ideasResults.setAttribute("data-el", "ideas-results");
    ideasResults.style.display = "none";
    const meta = h("div", "dsh-snip-idea-meta");
    add(meta, h("span", "dsh-snip-idea-stat", IDEA_RESULTS.stats), h("span", "dsh-snip-idea-stat", IDEA_RESULTS.generated));
    const summary = h("div", "dsh-snip-idea-summary");
    add(summary, h("span", "dsh-snip-eyebrow", "WHAT YOU DO MOST"), h("p", "", IDEA_RESULTS.summary));

    const sections = h("div", "dsh-snip-idea-sections");
    sections.appendChild(ideaSection("Prompts you keep writing", "Recurring prompts, ready to save as one snippet.", IDEA_RESULTS.reused, "reused"));
    sections.appendChild(ideaSection("Patterns to try next", "New prompt shapes for the work you already do.", IDEA_RESULTS.ideas.slice(0, 2), "ideas"));
    add(ideasResults, meta, summary, sections);


    add(anyIdeas, hero, ideasLoading, ideasResults);
    ideasEl = anyIdeas;
    ideasEl.style.display = "none";

    statusEl.setAttribute("data-el", "status");
    add(pageInner, head, tabBar, statusEl, libraryEl, ideasEl);
    add(pageEl, pageInner);
    root.appendChild(pageEl);
  }

  function ideaSection(title, sub, items, kind) {
    const sec = h("section", "dsh-snip-idea-section");
    const head = h("header", "dsh-snip-idea-section-head");
    add(head, add(h("div", ""), h("h3", "", title), h("p", "", sub)), h("span", "dsh-snip-idea-count", String(items.length)));
    const grid = h("div", "dsh-snip-idea-grid");
    for (const item of items) {
      const card = h("article", "dsh-snip-idea-card");
      const top = h("div", "dsh-snip-idea-card-top");
      add(
        top,
        h("code", "dsh-snip-trigger", "/" + item.trigger),
        h("span", "dsh-snip-idea-badge", kind === "reused" ? item.uses : item.lens),
      );
      add(card, top, h("h4", "dsh-snip-idea-card-title", item.title), h("p", "dsh-snip-idea-card-desc", item.desc));
      if (item.quote) {
        const q = h("blockquote", "dsh-snip-idea-quote", "");
        q.textContent = "“" + item.quote + "”";
        card.appendChild(q);
      }
      if (item.why) {
        const why = h("p", "dsh-snip-idea-why", "");
        add(why, h("span", "", "WHY THIS"), text(" " + item.why));
        card.appendChild(why);
      }
      card.appendChild(h("div", "dsh-snip-idea-body", ""));
      card.lastChild.textContent = item.body;
      const actions = h("div", "dsh-snip-idea-actions");
      const edit = h("button", "dsh-snip-btn dsh-snip-btn--ghost", "Review & edit");
      if (kind === "reused" && item === IDEA_RESULTS.reused[0]) {
        edit.setAttribute("data-el", "idea-edit");
      }
      const save = h("button", "dsh-snip-btn dsh-snip-btn--primary", `${ICON.check}<span>Save</span>`);
      if (kind === "reused" && item === IDEA_RESULTS.reused[0]) {
        save.setAttribute("data-el", "idea-save");
      }
      add(actions, edit, save);
      add(card, actions);
      grid.appendChild(card);
    }
    add(sec, head, grid);
    return sec;
  }

  // ── conversation + composer ─────────────────────────────────────────────

  let chatPane, threadEl, composerEl, draftEl, draftPh, caretEl, composerWrap, menuEl, menuRowsEl;
  let chatHead;

  function buildChat(root) {
    chatPane = root;

    chatHead = h("div", "chat-head");
    add(
      chatHead,
      h("span", "chat-title", `<span>Review the pricing diff</span>`),
      add(h("span", "chat-actions"), h("span", "", ICON.share), h("span", "", ICON.more)),
    );

    threadEl = h("div", "thread");
    const inner = h("div", "thread-inner");

    const userMsg = h("div", "msg-user", "");
    userMsg.textContent = "Review the pricing diff for regressions before I merge.";

    const ai = h("div", "msg-ai");
    add(ai, h("span", "ai-avatar", `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.2 10 6l3.8 2L10 10 8 13.8 6 10 2.2 8 6 6Z"/></svg>`));
    const body = h("div", "ai-body");
    add(
      body,
      h("p", "", "Three things stand out in the diff:"),
      (() => {
        const ul = h("ul", "");
        add(ul,
          h("li", "", "<code>checkout.ts</code> retries the charge twice when the request times out."),
          h("li", "", "The promo total is computed before tax, so the receipt can disagree with the charge."),
          h("li", "", "<code>pricing.spec.ts</code> has no case for a zero-quantity cart."),
        );
        return ul;
      })(),
      h("p", "muted", "Want me to patch the retry and add the missing test?"),
    );
    add(ai, body);
    add(inner, userMsg, ai);
    threadEl.appendChild(inner);

    const dock = h("div", "dock");
    composerWrap = h("div", "composer-wrap");

    menuEl = h("div", "menu");
    menuEl.setAttribute("data-el", "menu");
    menuEl.style.opacity = "0";
    const label = h("div", "menu-label", "Snippets");
    menuRowsEl = h("div", "");
    add(menuEl, label, menuRowsEl);
    for (const row of MENU_ROWS) {
      const r = h("div", "menu-row");
      r.setAttribute("data-menu", row.id);
      const left = h("div", "mr-left");
      add(left, h("span", "mr-title", row.title), h("span", "mr-trigger", row.trigger));
      add(r, left, h("span", "mr-desc", row.desc));
      menuRowsEl.appendChild(r);
    }

    composerEl = h("div", "composer");
    composerEl.setAttribute("data-el", "composer");
    draftEl = h("div", "draft");
    draftEl.setAttribute("data-el", "draft");
    draftPh = h("div", "draft-ph", "Describe what you want to build, / commands, @ files or sessions");
    caretEl = h("i", "caret");
    composerEl.appendChild(draftPh);

    const toolbar = h("div", "toolbar");
    add(
      toolbar,
      h("span", "tb-plus", ICON.plus14),
      h("span", "model", `${ICON.brain}<span>Workspace Write</span><span class="chev">${ICON.chev}</span>`),
      add(
        h("span", "tb-right"),
        h("span", "pill", `${ICON.moodboard}<span>Moodboard</span>`),
        h("span", "pill", `${ICON.spark14}<span>Optimize prompt</span>`),
        h("span", "iconbtn", `${ICON.db}<span class="chev">${ICON.chev}</span>`),
        h("span", "iconbtn", ICON.mic),
        h("span", "send", ICON.arrowUp),
      ),
    );

    add(composerEl, draftEl, toolbar);
    add(composerWrap, menuEl, composerEl);
    add(dock, composerWrap);
    add(chatPane, chatHead, threadEl, dock);
  }

  // ── render ──────────────────────────────────────────────────────────────

  function setText(node, value) {
    if (node.textContent !== value) node.textContent = value;
  }
  function show(node, on) {
    const v = on ? "" : "none";
    if (node.style.display !== v) node.style.display = v;
  }

  function render(s, t) {
    const tabIdeas = s.tab === "ideas";
    pageEl.style.display = "";
    show(libraryEl, !tabIdeas);
    show(ideasEl, tabIdeas);
    tabs.library.classList.toggle("dsh-snip-tab--active", !tabIdeas);
    tabs.ideas.classList.toggle("dsh-snip-tab--active", tabIdeas);

    // search
    setText(searchValue, s.query);
    searchPh.style.display = s.query === "" ? "" : "none";
    searchWrap.classList.toggle("is-focus", s.searchFocus === true);
    searchCaret.style.opacity = s.searchFocus && s.blink ? "1" : "0";

    // cards
    for (const snip of SNIPPETS) {
      const card = cardById[snip.id];
      const visible = s.query === "" || matches(snip, s.query);
      card.parentNode.style.display = visible ? "" : "none";
      if (card.getAttribute("aria-current") !== (s.selected === snip.id ? "true" : null)) {
        if (s.selected === snip.id) card.setAttribute("aria-current", "true");
        else card.removeAttribute("aria-current");
      }
    }

    const snip = SNIPPETS.find((x) => x.id === s.selected) || null;
    show(emptyEl, snip === null);
    show(editorEl, snip !== null);
    if (snip !== null) {
      fields.trigger.value = snip.trigger;
      fields.title.value = snip.title;
      fields.description.value = snip.desc;
      fields.aliases.value = snip.aliases;
      fields.tags._value.textContent = s.tagsText;
      fields.tags._caret.style.opacity = s.tagsFocus && s.blink ? "1" : "0";
      fields.body.value = snip.body;
      fields.body.style.height = snip.writable ? "258px" : "132px";
      fields.body.style.minHeight = snip.writable ? "258px" : "0";
      for (const key of ["trigger", "title", "description", "aliases", "body"]) {
        fields[key].disabled = !snip.writable;
      }
      fields.tags.classList.toggle("is-focus", s.tagsFocus === true);
      show(dirtyEl, s.dirty === true);
      setText(pathEl, s.savePath || snip.source);
      show(bannerEl, !snip.writable);
      show(saveBtn, snip.writable);
      editorEl.querySelector("[data-el=delete]").style.display = snip.writable ? "" : "none";
      const dup = editorEl.querySelector("[data-el=duplicate]");
      if (!snip.writable && !dup) {
        const b = h("button", "dsh-snip-btn dsh-snip-btn--primary", "Duplicate");
        b.setAttribute("data-el", "duplicate");
        footActions.appendChild(b);
      } else if (snip.writable && dup) {
        dup.remove();
      }
    }

    // status
    if (s.status) {
      statusEl.style.visibility = "visible";
      statusEl.classList.toggle("dsh-snip-status--error", s.status.tone === "error");
      statusIcon.style.display = s.status.tone === "error" ? "none" : "";
      setText(statusText, s.status.text);
    } else {
      statusEl.style.visibility = "hidden";
      setText(statusText, "");
    }

    // ideas
    if (tabIdeas) {
      setText(ideasBtn.querySelector("span"), s.ideasLabel);
      ideasBtn.disabled = s.ideasBusy === true;
      show(ideasLoading, s.ideasBusy === true);
      show(ideasResults, s.ideasReady === true);
      if (s.ideasBusy) ideasLoading._spinner.style.animationDelay = `-${(t % 0.8).toFixed(3)}s`;
      const probe = ideasResults.querySelector("[data-el=idea-save]");
      if (probe) {
        const saved = s.ideaSaved === true;
        if (probe._saved !== saved) {
          probe._saved = saved;
          probe.disabled = saved;
          probe.innerHTML = saved ? `${ICON.check}<span>Saved</span>` : `${ICON.check}<span>Save</span>`;
        }
      }
    }

    // page scroll
    const target = Math.round(s.pageScroll);
    if (pageEl.scrollTop !== target) pageEl.scrollTop = target;

    // composer
    setText(draftEl, s.composer.text);
    if (draftEl.lastChild !== caretEl) draftEl.appendChild(caretEl);
    draftEl.style.opacity = String(s.composer.opacity === undefined ? 1 : s.composer.opacity);
    const empty = s.composer.text === "";
    draftEl.classList.toggle("draft-empty", empty);
    draftPh.style.display = empty ? "" : "none";
    caretEl.style.opacity = s.composer.focused && s.blink ? "1" : "0";
    composerEl.style.height = Math.round(s.composer.height) + "px";
    composerEl.classList.toggle("is-focus", s.composer.focused === true);

    // menu
    const op = s.menu.op;
    menuEl.style.opacity = String(op);
    menuEl.style.transform = `translateY(${(1 - s.menu.appear) * 8}px) scale(${0.96 + 0.04 * s.menu.appear})`;
    menuEl.style.pointerEvents = op > 0 ? "auto" : "none";
    let shown = 0;
    for (const row of MENU_ROWS) {
      const node = menuRowsEl.querySelector(`[data-menu="${row.id}"]`);
      const keep = s.menu.query === "" || matchRow(row, s.menu.query);
      node.style.display = keep ? "" : "none";
      if (keep) {
        node.classList.toggle("is-sel", shown === s.menu.sel);
        shown += 1;
      }
    }
    let emptyRow = menuRowsEl.querySelector(".menu-empty");
    if (shown === 0) {
      if (!emptyRow) {
        emptyRow = h("div", "menu-empty", "No snippet matches that trigger.");
        menuRowsEl.appendChild(emptyRow);
      }
      emptyRow.style.display = "";
    } else if (emptyRow) {
      emptyRow.style.display = "none";
    }

    // panes
    chatPane.style.opacity = String(s.chatOpacity);
    pageEl.parentNode.style.opacity = String(s.pageOpacity);
    const navSnip = document.querySelector('[data-el=nav-snippets]');
    if (navSnip) navSnip.classList.toggle("is-on", s.pageOpacity > 0.5);
  }

  function matchRow(row, q) {
    const needle = q.toLowerCase();
    return row.trigger.startsWith(needle) || row.title.toLowerCase().includes(needle);
  }
  function matches(snip, q) {
    const needle = q.toLowerCase();
    return (
      snip.trigger.toLowerCase().includes(needle) ||
      snip.title.toLowerCase().includes(needle) ||
      snip.desc.toLowerCase().includes(needle) ||
      snip.tags.some((tag) => tag.toLowerCase().includes(needle)) ||
      snip.aliases.toLowerCase().includes(needle)
    );
  }

  // ── geometry for rings, cursor anchors and the camera ───────────────────

  function appRect(target) {
    const node = typeof target === "string" ? document.querySelector(`[data-el="${target}"]`) : target;
    if (!node) return null;
    const screen = document.getElementById("screen").getBoundingClientRect();
    const r = node.getBoundingClientRect();
    const k = screen.width / 1440;
    return { x: (r.left - screen.left) / k, y: (r.top - screen.top) / k, w: r.width / k, h: r.height / k };
  }

  function textWidth(str, font) {
    const c = (textWidth._c ||= document.createElement("canvas").getContext("2d"));
    c.font = font;
    return c.measureText(str).width;
  }

  // ── mount ───────────────────────────────────────────────────────────────

  function mount() {
    buildSidebar(document.getElementById("side"));
    buildPage(document.getElementById("pane-page"));
    buildChat(document.getElementById("pane-chat"));
    // page pane gets PAGE_CSS's scroller; the pane itself only positions it
    document.getElementById("pane-page").style.background = "#fff";
  }

  window.STAGE_APP = {
    mount,
    render,
    rect: appRect,
    textWidth,
    standupBody: STANDUP_BODY,
    field(name) {
      return fields[name];
    },
  };
})();
