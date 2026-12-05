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
 * Minimal React surface: registration never renders, so hooks only need to
 * exist. The panel is verified in the running application.
 */
const React = {
  createElement: (type, props, ...children) => ({ type, props, children }),
  useState: () => [undefined, () => {}],
  useEffect: () => {},
  useMemo: factory => factory(),
  useRef: value => ({ current: value }),
  useSyncExternalStore: () => 0,
  memo: component => component,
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
