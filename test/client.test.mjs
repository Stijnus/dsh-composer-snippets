import { test } from 'node:test'
import assert from 'node:assert/strict'

/**
 * Load the browser module the way the Web shell does: a classic script calls
 * `window.__ModuleLoader__.load({ id, factory })`, and the factory receives the
 * shell's shared `require`.
 */
const loads = []
globalThis.window = {
  __ModuleLoader__: {
    load(specification) {
      loads.push(specification)
    },
  },
}

await import(new URL('../client.js', import.meta.url).href)

const specification = loads[0]
assert.equal(specification.id, 'dsh-composer-snippets')

/**
 * Minimal React surface. `createElement` builds a plain tree; the hooks below
 * are a tiny runtime so the panel can be rendered directly, without react-dom.
 * `useEffect` is a no-op: the effects only move focus, warn on unload, and warm
 * the catalog, none of which affects the requests under test.
 */
const React = {
  createElement: (type, props, ...children) => ({ type, props, children }),
  useState,
  useEffect: () => {},
  useMemo: factory => factory(),
  useRef,
  useSyncExternalStore: () => 0,
  memo: component => component,
}

/** Hook slots of the current mount, in call order. */
let hookSlots = []
let hookCursor = 0
let rerender = () => {}

function useState(initial) {
  const slot = hookCursor++
  if (!(slot in hookSlots)) hookSlots[slot] = typeof initial === 'function' ? initial() : initial
  const set = (next) => {
    const value = typeof next === 'function' ? next(hookSlots[slot]) : next
    if (Object.is(value, hookSlots[slot])) return
    hookSlots[slot] = value
    rerender()
  }
  return [hookSlots[slot], set]
}

function useRef(initial) {
  const slot = hookCursor++
  if (!(slot in hookSlots)) hookSlots[slot] = { current: initial }
  return hookSlots[slot]
}

const clientModule = specification.factory(
  (specifier) => {
    assert.equal(specifier, 'react')
    return React
  },
)

/** Captured slot and locale registrations from the one mount. */
let registrations = []
let localeRegistrations = []

/** Catalog served by the fake Host. */
const catalogPayload = {
  version: 1,
  directories: [{ path: '/tmp/snippets', exists: true, files: 4 }],
  warnings: [],
  writeDirectory: '/tmp/snippets',
  writable: true,
  snippets: [
    {
      id: 'standup',
      trigger: 'standup',
      aliases: ['su'],
      title: 'Daily standup',
      description: 'Summarize yesterday, today, and blockers',
      kind: 'prompt',
      tags: ['daily'],
      order: 10,
      writable: true,
      body: 'Today is {{date}} and it is {{weekday}}.\nStatus: green.',
    },
    {
      id: 'review',
      trigger: 'review',
      aliases: ['cr'],
      title: 'Review current changes',
      description: 'Review the working-tree diff',
      kind: 'prompt',
      tags: ['quality'],
      order: 20,
      body: 'Review the diff and list findings.',
    },
    {
      id: 'verify',
      trigger: 'verify',
      aliases: [],
      title: 'Verify build',
      description: 'Run typecheck, tests, and build',
      kind: 'command',
      tags: ['quality'],
      order: 30,
      folder: '/opt/snippets-bundle/snippets',
      body: 'Run the full verification pass.',
    },
    {
      // Deliberately shares the first snippet's id: the trigger must win.
      id: 'standup',
      trigger: 'second',
      aliases: [],
      title: 'Second snippet',
      description: 'Proves duplicate ids resolve by trigger',
      kind: 'prompt',
      tags: [],
      order: 40,
      body: 'Second body.',
    },
  ],
}

let fetchCalls = 0
globalThis.fetch = async () => {
  fetchCalls += 1
  return {
    ok: true,
    status: 200,
    async json() {
      return catalogPayload
    },
  }
}

/** Register the plugin into a context double and capture its trigger source. */
function mount() {
  let source
  let disposed = false
  const scope = {
    effect(callback) {
      const dispose = callback()
      return () => {
        disposed = true
        if (typeof dispose === 'function') dispose()
      }
    },
    inputTriggers: {
      registerSource(candidate) {
        source = candidate
        return () => {}
      },
    },
  }
  const ctx = {
    effect(callback) {
      const dispose = callback()
      return () => {
        if (typeof dispose === 'function') dispose()
      }
    },
    inject(services, callback) {
      assert.deepEqual(services, ['inputTriggers'])
      callback(scope)
    },
    slots: {
      inject(_owner, callback) {
        callback()
      },
      register(options, component) {
        registrations.push({ options, component })
        return () => {}
      },
    },
    locale: {
      register(namespace, dictionaries) {
        localeRegistrations.push({ namespace, dictionaries })
        return () => {}
      },
      bind() {
        return (key, vars) => {
          const text = localeRegistrations.at(-1)?.dictionaries?.en?.[key] ?? key
          return String(text).replace(/\{(\w+)\}/g, (match, name) =>
            vars !== undefined && vars[name] !== undefined ? String(vars[name]) : match)
        }
      },
    },
  }
  clientModule.apply(ctx)
  assert.equal(disposed, false)
  assert.notEqual(source, undefined)
  return source
}

const source = mount()

test('the source registers on the slash trigger as its own menu group', () => {
  assert.equal(source.trigger, '/')
  assert.equal(source.name, 'Snippets')
  assert.equal(source.showGroupTitle, true)
  assert.equal(typeof source.warm, 'function')
})

test('Enter falls through when the catalog has never loaded', async () => {
  assert.equal(
    await source.matchEnter({ sessionId: 'session-1' }, '/standup', new AbortController().signal),
    undefined,
  )
})

test('candidate rows expose triggers, titles, and descriptions in order', async () => {
  const rows = await source.candidates({ sessionId: 'session-1' }, { query: '' })
  assert.deepEqual(rows.map(row => row.name), ['standup', 'review', 'verify', 'second'])
  const standup = rows.find(row => row.name === 'standup')
  assert.equal(standup.label, 'Daily standup')
  assert.equal(standup.description, 'Summarize yesterday, today, and blockers')
  assert.equal(standup.value, 'standup')
  assert.equal('icon' in standup, false)
  assert.equal('section' in standup, false)
})

test('the catalog is cached between candidate passes', async () => {
  const before = fetchCalls
  await source.candidates({ sessionId: 'session-1' }, { query: 'review' })
  assert.equal(fetchCalls, before)
})

test('queries filter by trigger, title, alias, and tag', async () => {
  const byAlias = await source.candidates({ sessionId: 'session-1' }, { query: 'cr' })
  assert.deepEqual(byAlias.map(row => row.name), ['review'])

  const byTag = await source.candidates({ sessionId: 'session-1' }, { query: 'quality' })
  assert.deepEqual(byTag.map(row => row.name), ['review', 'verify'])

  const byTitle = await source.candidates({ sessionId: 'session-1' }, { query: 'standup' })
  assert.deepEqual(byTitle.map(row => row.name), ['standup'])
})

test('picking a menu row returns its body with placeholders expanded', () => {
  const outcome = source.onPick({
    candidate: { name: 'standup', value: 'standup' },
    session: { sessionId: 'session-1' },
    span: { draftRev: 1, start: 0, end: 8 },
  })
  assert.equal(typeof outcome.text, 'string')
  assert.match(outcome.text, /^Today is \d{4}-\d{2}-\d{2} and it is \w+\./)
  assert.doesNotMatch(outcome.text, /\{\{/)
  assert.match(outcome.text, /Status: green\./)
})

test('picking resolves a row by its unique trigger before its id', () => {
  // The fourth snippet deliberately shares the first snippet's id.
  const byName = source.onPick({
    candidate: { name: 'second', value: 'standup' },
    session: { sessionId: 'session-1' },
    span: { draftRev: 1, start: 0, end: 7 },
  })
  assert.equal(byName.text, 'Second body.')

  const alias = source.onPick({
    candidate: { name: 'su' },
    session: { sessionId: 'session-1' },
    span: { draftRev: 1, start: 0, end: 3 },
  })
  assert.match(alias.text, /^Today is/)
})

test('a bare trigger expands on Space', () => {
  const outcome = source.matchSpace({ sessionId: 'session-1' }, '/standup')
  assert.match(outcome.text, /^Today is/)

  const alias = source.matchSpace({ sessionId: 'session-1' }, '/su')
  assert.match(alias.text, /^Today is/)

  assert.equal(source.matchSpace({ sessionId: 'session-1' }, '/model'), undefined)
  assert.equal(source.matchSpace({ sessionId: 'session-1' }, '/'), undefined)
})

test('Enter refuses a loaded snippet token instead of silently sending it', async () => {
  const signal = new AbortController().signal
  await assert.rejects(
    source.matchEnter({ sessionId: 'session-1' }, '  /standup  ', signal),
    /is a snippet.*press Space/,
  )

  const aborted = new AbortController()
  aborted.abort()
  assert.equal(await source.matchEnter({ sessionId: 'session-1' }, '/standup', aborted.signal), undefined)
  assert.equal(await source.matchEnter({ sessionId: 'session-1' }, '/standup please', signal), undefined)
  assert.equal(await source.matchEnter({ sessionId: 'session-1' }, '/nope', signal), undefined)
  assert.equal(await source.matchEnter({ sessionId: 'session-1' }, 'plain text', signal), undefined)
})

test('an empty or failed catalog leaves the menu usable', async () => {
  // Force the cache stale, then make the next request fail.
  globalThis.fetch = async () => {
    throw new Error('offline')
  }
  const originalWarn = console.warn
  console.warn = () => {}
  try {
    await new Promise(resolve => setTimeout(resolve, 1600))
    const rows = await source.candidates({ sessionId: 'session-1' }, { query: '' })
    // The previous good catalog is retained; no throw reaches the menu.
    assert.deepEqual(rows.map(row => row.name), ['standup', 'review', 'verify', 'second'])
  } finally {
    console.warn = originalWarn
  }
})

test('registers the Snippets page and its sidebar entry', () => {
  assert.equal(registrations.length, 2)

  const entry = registrations.find(item => item.options.name === 'sidebar.panellist')
  assert.notEqual(entry, undefined)
  assert.equal(entry.options.id, 'snippets')
  assert.equal(entry.options.order, 30)
  assert.equal(entry.options.label(), 'Snippets')
  assert.equal(typeof entry.component, 'function')

  const page = registrations.find(item => item.options.name === 'main')
  assert.notEqual(page, undefined)
  assert.equal(page.options.key, 'snippets')
  assert.equal(page.options.locale, 'composer-snippets')
  assert.equal(typeof page.component, 'function')
})

test('the panel ships the same copy in English and Chinese', () => {
  assert.equal(localeRegistrations.length, 1)
  assert.equal(localeRegistrations[0].namespace, 'composer-snippets')
  const { en, zh } = localeRegistrations[0].dictionaries
  assert.deepEqual(Object.keys(en).sort(), Object.keys(zh).sort())
  for (const [key, value] of Object.entries(en)) {
    assert.equal(typeof value, 'string', `en.${key} must be text`)
    assert.notEqual(value.trim(), '', `en.${key} must not be empty`)
  }
  // Every placeholder used by the page exists in both languages.
  const placeholders = text => (String(text).match(/\{(\w+)\}/g) ?? []).sort()
  for (const key of Object.keys(en)) {
    assert.deepEqual(placeholders(zh[key]), placeholders(en[key]), `placeholders differ for ${key}`)
  }
})

// -------------------------------------------------------------------------
// Panel rendering
//
// The page component is rendered directly through the mini hooks runtime. Child
// components (fields, icons) stay unrendered, which is enough to drive the
// panel's state machine and observe the requests it sends.
// -------------------------------------------------------------------------

/** The page component the plugin registered in the `main` slot. */
const pageEntry = registrations.find(item => item.options.name === 'main')

/** Latest rendered tree; a state update redraws it through `rerender`. */
let panelTree = null

/** Mount the panel on fresh hook slots and return its first tree. */
function renderPanel(t = key => key, standardProps = {}) {
  const draw = () => {
    hookCursor = 0
    panelTree = pageEntry.component({ t, ...standardProps })
    return panelTree
  }
  hookSlots = []
  rerender = draw
  return draw()
}

/** Walk an element tree without rendering child components. */
function walk(node, visit) {
  if (node === null || node === undefined || node === false) return
  if (Array.isArray(node)) {
    for (const child of node) walk(child, visit)
    return
  }
  if (typeof node !== 'object') return
  visit(node)
  for (const child of node.children ?? []) walk(child, visit)
}

/** Expand function components so their rendered controls are visible to a test. */
function expandComponents(node) {
  if (node === null || node === undefined || node === false) return node
  if (Array.isArray(node)) return node.map(expandComponents)
  if (typeof node !== 'object') return node
  if (typeof node.type === 'function') return expandComponents(node.type(node.props ?? {}))
  return { ...node, children: (node.children ?? []).map(expandComponents) }
}

/** All visible text in an element tree. */
function textOf(node) {
  if (typeof node === 'string') return node
  if (node === null || node === undefined || node === false) return ''
  if (Array.isArray(node)) return node.map(textOf).join('')
  if (typeof node !== 'object') return ''
  return (node.children ?? []).map(textOf).join('')
}

/** First button whose text equals `label`. */
function findButton(tree, label) {
  let found
  walk(tree, (node) => {
    if (found === undefined && node.type === 'button' && textOf(node).trim() === label) found = node
  })
  return found
}

/** First snippet card whose text mentions `title`. */
function findCard(tree, title) {
  let found
  walk(tree, (node) => {
    if (found !== undefined) return
    if (node.type === 'button' && node.props?.className === 'dsh-snip-card' && textOf(node).includes(title)) {
      found = node
    }
  })
  return found
}

/** Let the panel's awaited requests and their state updates finish. */
async function settle() {
  for (let round = 0; round < 3; round += 1) await new Promise(resolve => setTimeout(resolve, 0))
}

/** Replace fetch for one test and record every request it receives. */
function captureRequests(respond) {
  const original = globalThis.fetch
  const requests = []
  globalThis.fetch = async (url, init) => {
    const body = init?.body === undefined ? undefined : JSON.parse(init.body)
    requests.push({ url, body })
    return {
      ok: true,
      status: 200,
      async json() {
        return respond(url, body)
      },
    }
  }
  return {
    requests,
    restore() {
      globalThis.fetch = original
    },
  }
}

test('the panel renders the loaded catalog and its empty state', () => {
  const tree = renderPanel()
  assert.notEqual(findCard(tree, 'Daily standup'), undefined)
  assert.match(textOf(tree), /emptyTitle/)
})

test('Save sends the kind and order the panel loaded', async () => {
  renderPanel()
  findCard(panelTree, 'Daily standup').props.onClick()
  const save = findButton(panelTree, 'save')
  assert.notEqual(save, undefined)

  const { requests, restore } = captureRequests(() => ({ ok: true, id: 'standup', catalog: catalogPayload }))
  try {
    save.props.onClick()
    await settle()
    assert.equal(requests.length, 1)
    assert.equal(requests[0].url, '/snippets/save')
    assert.deepEqual(requests[0].body, {
      id: 'standup',
      trigger: 'standup',
      title: 'Daily standup',
      description: 'Summarize yesterday, today, and blockers',
      aliases: 'su',
      tags: 'daily',
      kind: 'prompt',
      order: 10,
      body: 'Today is {{date}} and it is {{weekday}}.\nStatus: green.',
    })
  } finally {
    restore()
  }
})

test('the read-only banner names the folder, not the file, and clears on Duplicate', () => {
  const { en } = localeRegistrations[0].dictionaries
  renderPanel(key => en[key] ?? key)
  findCard(panelTree, 'Verify build').props.onClick()

  const banner = textOf(panelTree)
  assert.match(banner, /Not in your snippets folder/)
  assert.match(banner, /\/opt\/snippets-bundle\/snippets/)
  assert.doesNotMatch(banner, /verify\.md/)

  findButton(panelTree, 'Duplicate').props.onClick()
  assert.doesNotMatch(textOf(panelTree), /Not in your snippets folder/)
})

test('Duplicating a read-only snippet keeps its kind and order', async () => {
  renderPanel()
  // `verify` carries kind "command" and is read-only, so it offers Duplicate.
  findCard(panelTree, 'Verify build').props.onClick()
  const duplicate = findButton(panelTree, 'duplicate')
  assert.notEqual(duplicate, undefined)
  duplicate.props.onClick()

  const save = findButton(panelTree, 'save')
  assert.notEqual(save, undefined)
  const { requests, restore } = captureRequests(() => ({ ok: true, id: '0:verify-copy.md', catalog: catalogPayload }))
  try {
    save.props.onClick()
    await settle()
    assert.equal(requests.length, 1)
    assert.equal(requests[0].url, '/snippets/save')
    assert.equal(requests[0].body.id, undefined)
    assert.equal(requests[0].body.trigger, 'verify-copy')
    assert.equal(requests[0].body.kind, 'command')
    assert.equal(requests[0].body.order, 30)
  } finally {
    restore()
  }
})

test('Delete asks for confirmation and sends the snippet id', async () => {
  renderPanel()
  findCard(panelTree, 'Daily standup').props.onClick()
  const remove = findButton(panelTree, 'delete')
  assert.notEqual(remove, undefined)
  remove.props.onClick()

  const confirm = findButton(panelTree, 'deleteYes')
  assert.notEqual(confirm, undefined)
  const { requests, restore } = captureRequests(() => ({ ok: true, catalog: catalogPayload }))
  try {
    confirm.props.onClick()
    await settle()
    assert.equal(requests.length, 1)
    assert.equal(requests[0].url, '/snippets/delete')
    assert.deepEqual(requests[0].body, { id: 'standup' })
  } finally {
    restore()
  }
})

// -------------------------------------------------------------------------
// Ideas tab
// -------------------------------------------------------------------------

/** One successful AI review payload as the Host returns it. */
const suggestionPayload = {
  ok: true,
  empty: false,
  generatedAt: new Date().toISOString(),
  hours: 24,
  model: { provider: 'test', model: 'test-model' },
  stats: { sessions: 1, prompts: 4, unique: 2, activeSessions: 1, skipped: 0, truncated: false },
  summary: 'You review changes often but rarely ask what might break.',
  reused: [{
    key: 'reused-0-review-loop',
    trigger: 'review-loop',
    title: 'Review loop',
    description: 'Review and list findings',
    body: 'Review the current changes and list every finding with path and line.',
    tags: ['review'],
    kind: 'prompt',
    uses: 3,
    examples: ['Review the diff and list findings.'],
    merges: ['tests', 'tests-copy'],
  }],
  cleanup: [{
    key: 'cleanup-0-tests-merged',
    trigger: 'tests-merged',
    title: 'Run all tests',
    description: 'One test command for the whole project',
    body: 'Run every test suite and report the failures with likely causes.',
    tags: ['testing', 'quality'],
    kind: 'prompt',
    why: 'Two snippets run the same tests.',
    merges: ['tests', 'tests-copy'],
  }],
  ideas: [{
    key: 'ideas-0-predict-risks',
    trigger: 'predict-risks',
    title: 'Predict risks',
    description: 'Name what is likely to break',
    body: 'Predict which part of this change is most likely to break and why.',
    tags: ['prediction'],
    kind: 'prompt',
    lens: 'prediction',
    why: 'You review often but never ask for risk.',
  }],
}

test('the Ideas tab sends recent sessions and renders both suggestion groups', async () => {
  const { en } = localeRegistrations[0].dictionaries
  const sessions = {
    byId: {
      'session-recent': { id: 'session-recent', updatedAt: Date.now() - 60_000, displayTitle: 'Recent' },
      'session-old': { id: 'session-old', updatedAt: Date.now() - 48 * 60 * 60 * 1000, displayTitle: 'Old' },
      'session-child': { id: 'session-child', updatedAt: Date.now() - 60_000, origin: 'subagent' },
    },
  }
  const requests = []
  const original = globalThis.fetch
  globalThis.fetch = async (url, init) => {
    if (url === '/snippets/catalog') {
      return { ok: true, status: 200, async json() { return catalogPayload } }
    }
    if (url === '/snippets/suggest') {
      requests.push({ url, body: JSON.parse(init.body) })
      return { ok: true, status: 200, async json() { return suggestionPayload } }
    }
    throw new Error(`unexpected request: ${url}`)
  }
  try {
    const tree = renderPanel(key => en[key] ?? key, { useSessions: selector => selector(sessions) })
    findButton(tree, en.tabIdeas).props.onClick()
    assert.match(textOf(expandComponents(panelTree)), /Turn recent prompts into snippets/)

    findButton(expandComponents(panelTree), en.ideaAnalyze).props.onClick()
    await settle()

    assert.equal(requests.length, 1)
    assert.deepEqual(requests[0].body.sessionIds, ['session-recent'])
    assert.equal(requests[0].body.hours, 24)
    const text = textOf(expandComponents(panelTree))
    assert.match(text, /Consolidate the library/)
    assert.match(text, /Run all tests/)
    assert.match(text, /Prompts you keep writing/)
    assert.match(text, /Review loop/)
    assert.match(text, /Patterns to try next/)
    assert.match(text, /Predict risks/)
    assert.match(text, /3×/)
    assert.match(text, /Combines \/tests, \/tests-copy/)
  } finally {
    globalThis.fetch = original
  }
})

test('saving an idea POSTs a prompt snippet and marks the card saved', async () => {
  const { en } = localeRegistrations[0].dictionaries
  const requests = []
  const original = globalThis.fetch
  globalThis.fetch = async (url, init) => {
    if (url === '/snippets/catalog') {
      return { ok: true, status: 200, async json() { return catalogPayload } }
    }
    if (url === '/snippets/suggest') {
      return { ok: true, status: 200, async json() { return suggestionPayload } }
    }
    if (url === '/snippets/save') {
      requests.push({ url, body: JSON.parse(init.body) })
      return {
        ok: true,
        status: 200,
        async json() { return { ok: true, id: '0:review-loop.md', catalog: catalogPayload } },
      }
    }
    throw new Error(`unexpected request: ${url}`)
  }
  try {
    renderPanel(key => en[key] ?? key)
    findButton(panelTree, en.tabIdeas).props.onClick()
    findButton(expandComponents(panelTree), en.ideaAnalyze).props.onClick()
    await settle()

    findButton(expandComponents(panelTree), en.ideaSave).props.onClick()
    await settle()

    assert.equal(requests.length, 1)
    assert.equal(requests[0].url, '/snippets/save')
    assert.deepEqual(requests[0].body, {
      trigger: 'review-loop',
      title: 'Review loop',
      description: 'Review and list findings',
      tags: ['review'],
      kind: 'prompt',
      body: 'Review the current changes and list every finding with path and line.',
    })
    assert.match(textOf(expandComponents(panelTree)), /Saved/)
  } finally {
    globalThis.fetch = original
  }
})

test('an idea can be loaded into the library editor for review', async () => {
  const { en } = localeRegistrations[0].dictionaries
  const original = globalThis.fetch
  globalThis.fetch = async (url) => {
    if (url === '/snippets/catalog') {
      return { ok: true, status: 200, async json() { return catalogPayload } }
    }
    if (url === '/snippets/suggest') {
      return { ok: true, status: 200, async json() { return suggestionPayload } }
    }
    throw new Error(`unexpected request: ${url}`)
  }
  try {
    renderPanel(key => en[key] ?? key)
    findButton(panelTree, en.tabIdeas).props.onClick()
    findButton(expandComponents(panelTree), en.ideaAnalyze).props.onClick()
    await settle()

    findButton(expandComponents(panelTree), en.ideaEdit).props.onClick()
    assert.match(textOf(panelTree), /Draft loaded/)
    assert.equal(findButton(panelTree, en.save).props.disabled, false)
  } finally {
    globalThis.fetch = original
  }
})

test('a header action from Ideas returns to the library before discarding a draft', () => {
  const { en } = localeRegistrations[0].dictionaries
  renderPanel(key => en[key] ?? key)
  findCard(panelTree, 'Daily standup').props.onClick()

  const triggerInput = (() => {
    let found
    walk(expandComponents(panelTree), (node) => {
      if (found === undefined && node.type === 'input' && node.props?.id === 'dsh-snip-field-trigger') found = node
    })
    return found
  })()
  assert.notEqual(triggerInput, undefined)
  triggerInput.props.onChange({ target: { value: 'standup-edited' } })
  assert.match(textOf(panelTree), /Unsaved changes/)

  findButton(panelTree, en.tabIdeas).props.onClick()
  findButton(panelTree, en.newSnippet).props.onClick()

  assert.match(textOf(panelTree), /Discard unsaved changes/)
  assert.equal(findButton(panelTree, en.keepEditing) !== undefined, true)
})
