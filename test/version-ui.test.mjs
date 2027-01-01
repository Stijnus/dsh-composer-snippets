import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFile } from 'node:fs/promises'

const source = await readFile(new URL('../client.js', import.meta.url), 'utf8')
const PACKAGE_NAME = 'dsh-composer-snippets'
const VERSION_PATH = '/snippets/version'
const SETTINGS_PATH = '/snippets/settings'
const SUBJECT = { kind: 'bundle', pkg: { name: PACKAGE_NAME } }
const RAIL_SELECTOR = `[data-plugin-detail="${PACKAGE_NAME}"] [data-package-info]`

const CHECKED_AT = Date.UTC(2027, 0, 1, 14, 2)
const BASE_SETTINGS = {
  directories: ['/tmp/snippets'],
  replaceDefaults: false,
  writeDirectory: '',
  suggest: { provider: '', model: '', windowHours: 24 },
  effective: {
    directories: ['/tmp/snippets', '/bundle/snippets'],
    writeDirectory: '/tmp/snippets',
    writable: true,
  },
}
const UP_TO_DATE = {
  name: PACKAGE_NAME,
  current: '0.3.5',
  latest: '0.3.5',
  status: 'up-to-date',
  registry: 'https://registry.npmjs.org',
  npmUrl: 'https://www.npmjs.com/package/dsh-composer-snippets',
  releaseUrl: 'https://github.com/Stijnus/dsh-composer-snippets/releases/latest',
  checkedAt: CHECKED_AT,
}
const UPDATE = {
  ...UP_TO_DATE,
  latest: '0.3.6',
  status: 'update-available',
  releaseUrl: 'https://github.com/Stijnus/dsh-composer-snippets/releases/tag/v0.3.6',
}

function mergedSettings(base, changes) {
  const next = { ...base, suggest: { ...base.suggest } }
  if (changes.directories !== undefined) next.directories = changes.directories
  if (changes.replaceDefaults !== undefined) next.replaceDefaults = changes.replaceDefaults
  if (changes.writeDirectory !== undefined) next.writeDirectory = changes.writeDirectory
  if (changes.provider !== undefined) next.suggest.provider = changes.provider
  if (changes.model !== undefined) next.suggest.model = changes.model
  if (changes.windowHours !== undefined) next.suggest.windowHours = changes.windowHours
  const directories = next.replaceDefaults
    ? [...next.directories]
    : [...next.directories, '/bundle/snippets']
  const writeDirectory = next.writeDirectory === '' ? (directories[0] ?? '') : next.writeDirectory
  next.effective = {
    directories,
    writeDirectory,
    writable: directories.includes(writeDirectory),
  }
  return next
}

/** Load client.js with a tiny hook runtime, a fake rail, and slot capture. */
async function mount({ version = UP_TO_DATE, versionFail = false, settings = BASE_SETTINGS, settingsFail = false, saveFails = false } = {}) {
  let definition
  const registrations = new Map()
  const requests = []
  const portals = []
  const created = []
  const effects = []
  const state = []
  const refs = []
  const effectStates = []
  let index = 0
  let refIndex = 0
  let effectIndex = 0
  let currentSettings = settings

  const react = {
    Fragment: 'fragment',
    createElement: (type, props, ...children) => ({ type, props, children }),
    useState: (initial) => {
      const at = index++
      if (!(at in state)) state[at] = typeof initial === 'function' ? initial() : initial
      return [state[at], (value) => {
        state[at] = typeof value === 'function' ? value(state[at]) : value
      }]
    },
    useEffect: (fn, deps) => {
      const at = effectIndex++
      const previous = effectStates[at]
      const same = previous !== undefined && deps !== undefined && previous.deps !== undefined
        && previous.deps.length === deps.length
        && deps.every((dep, position) => Object.is(dep, previous.deps[position]))
      if (same) return
      effectStates[at] = { deps }
      effects.push(fn)
    },
    useRef: () => {
      const at = refIndex++
      if (!(at in refs)) refs[at] = { current: null }
      return refs[at]
    },
    useSyncExternalStore: (_subscribe, read) => read(),
  }
  // The plugin's panel reads useRef(true); keep the initial value when given.
  const reactWithRef = {
    ...react,
    useRef: (initial) => {
      const at = refIndex++
      if (!(at in refs)) refs[at] = { current: initial }
      return refs[at]
    },
  }

  const aside = {
    children: [],
    append(node) { node.parent = this; this.children.push(node) },
  }
  const document = {
    querySelector: (selector) => selector === RAIL_SELECTOR ? aside : null,
    createElement: (tag) => {
      const node = {
        tagName: tag.toUpperCase(),
        className: '',
        attrs: {},
        setAttribute(name, value) { this.attrs[name] = value },
        append(child) { (this.children ??= []).push(child) },
        remove() {
          const at = this.parent?.children.indexOf(this) ?? -1
          if (at >= 0) this.parent.children.splice(at, 1)
        },
      }
      created.push(node)
      return node
    },
  }
  const reactDom = {
    createPortal: (children, container) => {
      const portal = { type: 'portal', props: {}, children, container }
      portals.push(portal)
      return portal
    },
  }

  const fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.url
    const method = init?.method ?? 'GET'
    const body = init?.body === undefined ? undefined : JSON.parse(init.body)
    requests.push({ url, method, body })
    if (url === SETTINGS_PATH) {
      if (method === 'POST') {
        if (saveFails) return new Response(JSON.stringify({ error: 'save-failed' }), { status: 500, headers: { 'content-type': 'application/json' } })
        currentSettings = mergedSettings(currentSettings, body)
        return Response.json(currentSettings)
      }
      if (settingsFail) throw new Error('offline')
      return Response.json(currentSettings)
    }
    if (url.startsWith(VERSION_PATH)) {
      if (versionFail) throw new Error('offline')
      return Response.json(version)
    }
    throw new Error(`Unexpected request to ${url}`)
  }

  const window = {
    localStorage: { getItem: () => null, setItem() {} },
    __ModuleLoader__: { load: (value) => { definition = value } },
    addEventListener() {},
    removeEventListener() {},
  }
  vm.runInNewContext(source, {
    window,
    document,
    fetch,
    Response,
    AbortController,
    ReadableStream,
    TextDecoder,
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
    setTimeout: () => 0,
    clearTimeout() {},
  })
  const module = definition.factory((id) => {
    if (id === 'react') return reactWithRef
    if (id === 'react-dom') return reactDom
    throw new Error(`unexpected module: ${id}`)
  })
  let registration
  const scope = {
    effect: (fn) => { fn() },
    inputTriggers: { registerSource: () => () => {} },
  }
  module.apply({
    locale: { bind: () => (key) => key, register() {} },
    effect: (fn) => { fn() },
    inject: (_services, callback) => callback(scope),
    slots: {
      inject: (_name, fn) => fn(),
      register: (spec, component) => {
        registrations.set(spec.name, { spec, component })
        return () => {}
      },
    },
  })

  function expand(node) {
    if (node === null || node === undefined || typeof node !== 'object') return node
    if (Array.isArray(node)) return node.map(expand)
    if (typeof node.type === 'function') return expand(node.type(node.props))
    return {
      ...node,
      children: node.children === undefined
        ? node.children
        : Array.isArray(node.children) ? node.children.map(expand) : expand(node.children),
    }
  }
  function render(name, props) {
    index = 0
    refIndex = 0
    effectIndex = 0
    effects.length = 0
    const { component } = registrations.get(name)
    const element = component(props)
    if (element === null || element === undefined) return null
    return expand(element)
  }
  function runEffects() {
    for (const fn of [...effects]) fn()
  }
  return { registrations, requests, portals, created, aside, render, runEffects }
}

async function flush() {
  await new Promise((resolve) => setImmediate(resolve))
}

function textOf(node) {
  if (node === null || node === undefined || node === false) return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textOf).join('')
  if (typeof node === 'object') {
    if (node.type === 'style') return ''
    return textOf(node.children)
  }
  return ''
}

function findNode(node, predicate) {
  if (node === null || node === undefined || typeof node !== 'object') return null
  if (Array.isArray(node)) {
    for (const child of node) {
      const hit = findNode(child, predicate)
      if (hit !== null) return hit
    }
    return null
  }
  if (predicate(node)) return node
  return findNode(node.children, predicate)
}

/** Render the bundle-settings slot, attach the rail card, and settle its first check. */
async function mountRail(view) {
  assert.equal(view.render('plugins.bundle.settings', { subject: SUBJECT }), null)
  view.runEffects()
  assert.equal(view.aside.children.length, 1, 'one rail container is appended')
  const container = view.aside.children[0]
  assert.equal(container.className, 'snip-version-rail')
  assert.equal(container.attrs['data-plugin-version-rail'], '')
  const tree = view.render('plugins.bundle.settings', { subject: SUBJECT })
  view.runEffects()
  await flush()
  return { container, tree: view.render('plugins.bundle.settings', { subject: SUBJECT }) }
}

test('the bundle config and rail slots are registered for the exact package name', async () => {
  const view = await mount()
  assert.equal(view.registrations.get('plugins.bundle.config').spec.key, PACKAGE_NAME)
  assert.equal(view.registrations.get('plugins.bundle.settings').spec.id, 'composer-snippets-version')
  assert.equal(view.registrations.get('plugins.bundle.settings').spec.order, 60)
})

test('the bundle config slot renders the settings form and a summary, with no version card in the main column', async () => {
  const view = await mount()
  const summary = view.render('plugins.bundle.config', { view: 'summary' })
  assert.equal(textOf(summary), 'summary')

  const loading = view.render('plugins.bundle.config', { view: 'page' })
  assert.match(textOf(loading), /settingsLoading/)
  view.runEffects()
  await flush()
  const tree = view.render('plugins.bundle.config', { view: 'page' })
  const text = textOf(tree)
  assert.match(text, /settingsTitle/)
  assert.match(text, /settingsDirectories/)
  assert.match(text, /settingsReplaceDefaults/)
  assert.match(text, /settingsWriteDirectory/)
  assert.match(text, /settingsIdeas/)
  assert.match(text, /settingsProvider/)
  assert.match(text, /settingsModel/)
  assert.match(text, /settingsWindowHours/)
  assert.match(text, /settingsSave/)
  assert.match(text, /\/tmp\/snippets/)
  assert.doesNotMatch(text, /versionTitle|versionRailTitle|versionLatest|versionCheck/)
  assert.equal(findNode(tree, (node) => node.props?.['data-plugin-version-check'] !== undefined), null)
  assert.equal(view.requests.filter((request) => request.url.startsWith(VERSION_PATH)).length, 0)
})

test('the settings form saves changed values through the Host settings route', async () => {
  const view = await mount()
  view.render('plugins.bundle.config', { view: 'page' })
  view.runEffects()
  await flush()
  let tree = view.render('plugins.bundle.config', { view: 'page' })
  const textarea = findNode(tree, (node) => node.type === 'textarea')
  assert.ok(textarea, 'folders textarea is rendered')
  textarea.props.onChange({ target: { value: '/a\n/b' } })
  tree = view.render('plugins.bundle.config', { view: 'page' })
  const hours = findNode(tree, (node) => node.type === 'input' && node.props?.type === 'number')
  hours.props.onChange({ target: { value: '8' } })
  tree = view.render('plugins.bundle.config', { view: 'page' })
  const form = findNode(tree, (node) => node.type === 'form')
  assert.ok(form, 'settings form is rendered')
  form.props.onSubmit({ preventDefault() {} })
  await flush()
  await flush()
  tree = view.render('plugins.bundle.config', { view: 'page' })
  const saves = view.requests.filter((request) => request.url === SETTINGS_PATH && request.method === 'POST')
  assert.equal(saves.length, 1)
  assert.deepEqual(saves[0].body, { directories: ['/a', '/b'], windowHours: 8 })
  const text = textOf(tree)
  assert.match(text, /settingsSaved/)
  assert.match(text, /\/a/)
  assert.match(text, /\/b/)
})

test('a failed settings save reports the error and keeps the editor usable', async () => {
  const view = await mount({ saveFails: true })
  view.render('plugins.bundle.config', { view: 'page' })
  view.runEffects()
  await flush()
  let tree = view.render('plugins.bundle.config', { view: 'page' })
  const textarea = findNode(tree, (node) => node.type === 'textarea')
  textarea.props.onChange({ target: { value: '/a' } })
  tree = view.render('plugins.bundle.config', { view: 'page' })
  const form = findNode(tree, (node) => node.type === 'form')
  form.props.onSubmit({ preventDefault() {} })
  await flush()
  await flush()
  tree = view.render('plugins.bundle.config', { view: 'page' })
  assert.match(textOf(tree), /settingsSaveFailed/)
})

test('a failed settings load offers a retry', async () => {
  const view = await mount({ settingsFail: true })
  view.render('plugins.bundle.config', { view: 'page' })
  view.runEffects()
  await flush()
  const tree = view.render('plugins.bundle.config', { view: 'page' })
  assert.match(textOf(tree), /settingsLoadFailed/)
  assert.ok(findNode(tree, (node) => node.type === 'button' && textOf(node) === 'settingsRetry'))
})

test('version information mounts in the right rail below the native version facts', async () => {
  const view = await mount()
  view.render('plugins.bundle.settings', { subject: SUBJECT })
  view.runEffects()
  assert.equal(view.aside.children.length, 1)
  const container = view.aside.children[0]
  const loading = view.render('plugins.bundle.settings', { subject: SUBJECT })
  assert.match(textOf(loading), /versionRailTitle/)
  assert.match(textOf(loading), /versionChecking/)
  view.runEffects()
  await flush()
  const tree = view.render('plugins.bundle.settings', { subject: SUBJECT })
  assert.equal(view.portals.at(-1).container, container)
  const text = textOf(tree)
  assert.match(text, /versionRailTitle/)
  assert.doesNotMatch(text, /versionTitle/)
  assert.match(text, /versionUpToDate/)
  assert.match(text, /versionLatest/)
  assert.doesNotMatch(text, /versionCurrent/)
  assert.match(text, /versionLastChecked/)
  assert.equal(view.requests.filter((request) => request.url.startsWith(VERSION_PATH)).length, 1)
  assert.equal(view.requests.at(-1).url, VERSION_PATH)

  const button = findNode(tree, (node) => node.type === 'button' && node.props?.className === 'snip-version__check')
  assert.ok(button, 'Check again button is rendered')
  button.props.onClick()
  await flush()
  await flush()
  view.render('plugins.bundle.settings', { subject: SUBJECT })
  const checks = view.requests.filter((request) => request.url.startsWith(VERSION_PATH))
  assert.equal(checks.length, 2)
  assert.equal(checks[1].url, `${VERSION_PATH}?refresh=1`)
})

test('the rail card offers the release link when a newer version exists', async () => {
  const view = await mount({ version: UPDATE })
  const { tree } = await mountRail(view)
  const text = textOf(tree)
  assert.match(text, /versionAvailable/)
  assert.match(text, /0\.3\.6/)
  assert.match(text, /versionLinkedNote/)
  const link = findNode(tree, (node) => node.type === 'a' && node.props?.className === 'snip-version__link')
  assert.ok(link, 'release link is rendered')
  assert.equal(link.props.href, UPDATE.releaseUrl)
  assert.match(textOf(link), /versionRelease/)
})

test('the rail card reports an unreachable registry with a retryable button', async () => {
  const view = await mount({ versionFail: true })
  const { tree } = await mountRail(view)
  assert.match(textOf(tree), /versionUnreachable/)
  const button = findNode(tree, (node) => node.type === 'button' && node.props?.className === 'snip-version__check')
  assert.equal(button.props.disabled, false)
})

test('the rail card renders every published-library state', async () => {
  const states = [
    [{ ...UP_TO_DATE, status: 'ahead', latest: '0.3.4' }, /versionAhead/],
    [{ ...UP_TO_DATE, status: 'unpublished', latest: null }, /versionUnpublished/],
    [{ ...UP_TO_DATE, status: 'unknown', latest: 'not-a-version' }, /versionUnknown/],
    [{ ...UP_TO_DATE, status: 'unreachable', latest: null }, /versionUnreachable/],
  ]
  for (const [payload, expected] of states) {
    const view = await mount({ version: payload })
    const { tree } = await mountRail(view)
    const text = textOf(tree)
    assert.match(text, expected)
    assert.match(text, /versionRailTitle/)
  }
})

test('the rail card renders only for its own bundle and does not touch the rail otherwise', async () => {
  const view = await mount()
  const other = view.render('plugins.bundle.settings', { subject: { kind: 'bundle', pkg: { name: 'other-plugin' } } })
  assert.equal(other, null)
  assert.equal(view.aside.children.length, 0)
  assert.equal(view.created.length, 0)
})
