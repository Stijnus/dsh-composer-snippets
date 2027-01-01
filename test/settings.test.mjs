import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { apply } from '../index.js'

const SETTINGS_PATH = '/snippets/settings'

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'dsh-composer-snippets-settings-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const dirA = join(root, 'a')
  const dirB = join(root, 'b')
  await mkdir(dirA, { recursive: true })
  await mkdir(dirB, { recursive: true })
  await writeFile(join(dirA, 'one.md'), [
    '---',
    'trigger: one',
    'title: First snippet',
    '---',
    'Body of the first snippet.',
  ].join('\n'), 'utf8')
  return { root, dirA: resolve(dirA), dirB: resolve(dirB) }
}

async function launch(t, initial = {}, { owner = true, editorFails = false, withEditor = true } = {}) {
  const routes = new Map()
  const entry = {}
  let config = initial
  const editor = {
    async edit(target, change) {
      assert.equal(target, entry)
      if (editorFails) throw new Error('write failed')
      config = change(config)
    },
  }
  const ctx = {
    fiber: { entry },
    get: (name) => name === 'configEditor' ? (withEditor ? editor : undefined) : undefined,
    connection: { admit: () => ({ peer: { principal: { kind: owner ? 'owner' : 'guest' } } }) },
    effect: (register) => register(),
    webServer: { register: ({ path, handler }) => { routes.set(path, handler); return () => routes.delete(path) } },
    commands: { register: () => () => {} },
  }
  apply(ctx, config)
  const server = createServer((request, response) => {
    const handler = routes.get(new URL(request.url, 'http://localhost').pathname)
    if (handler) return handler(request, response)
    response.writeHead(404).end()
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise((resolve) => {
    server.close(resolve)
    server.closeAllConnections()
  }))
  const base = `http://127.0.0.1:${server.address().port}`
  const request = (path, data) => fetch(`${base}${path}`, data === undefined ? undefined : {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(data),
  })
  const raw = (path, options) => fetch(`${base}${path}`, options)
  return { request, raw, readConfig: () => config, base }
}

test('GET reports configured values with effective scan and save paths', async (t) => {
  const { dirA } = await fixture(t)
  const initial = {
    directories: [dirA],
    replaceDefaults: true,
    writeDirectory: dirA,
    suggest: { provider: 'alternate', model: 'quick', windowHours: 12 },
  }
  const { request } = await launch(t, initial)
  const response = await request(SETTINGS_PATH)
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), {
    directories: [dirA],
    replaceDefaults: true,
    writeDirectory: dirA,
    suggest: { provider: 'alternate', model: 'quick', windowHours: 12 },
    effective: { directories: [dirA], writeDirectory: dirA, writable: true },
  })
})

test('GET defaults to the personal folder without persisting resolved defaults', async (t) => {
  const { request } = await launch(t)
  const payload = await (await request(SETTINGS_PATH)).json()
  assert.deepEqual(payload.directories, [])
  assert.equal(payload.replaceDefaults, false)
  assert.equal(payload.writeDirectory, '')
  assert.equal(payload.suggest.windowHours, 24)
  assert.equal(payload.suggest.provider, '')
  assert.ok(payload.effective.directories.length >= 1)
  assert.equal(payload.effective.writable, true)
})

test('POST saves settings, preserves other keys, and applies them without a re-apply', async (t) => {
  const { dirA, dirB } = await fixture(t)
  const { request, readConfig } = await launch(t, { maxSnippets: 42, suggest: { maxIdeas: 3, windowHours: 24 } })
  const saved = await request(SETTINGS_PATH, {
    directories: [dirA],
    replaceDefaults: true,
    writeDirectory: dirA,
    provider: 'alternate',
    model: 'quick',
    windowHours: 8,
  })
  assert.equal(saved.status, 200)
  const body = await saved.json()
  assert.deepEqual(body.directories, [dirA])
  assert.equal(body.replaceDefaults, true)
  assert.equal(body.writeDirectory, dirA)
  assert.deepEqual(body.suggest, { provider: 'alternate', model: 'quick', windowHours: 8 })
  assert.deepEqual(body.effective, { directories: [dirA], writeDirectory: dirA, writable: true })

  const persisted = readConfig()
  assert.equal(persisted.maxSnippets, 42)
  assert.equal(persisted.suggest.maxIdeas, 3)
  assert.equal(persisted.suggest.windowHours, 8)
  assert.equal(persisted.suggest.provider, 'alternate')
  assert.equal(persisted.suggest.model, 'quick')

  const catalog = await (await request('/snippets/catalog')).json()
  assert.deepEqual(catalog.directories.map((entry) => entry.path), [dirA])
  assert.deepEqual(catalog.snippets.map((snippet) => snippet.trigger), ['one'])
  assert.equal(catalog.writeDirectory, dirA)

  // A second save without any provider/model resets the Ideas route to the app default.
  const reset = await request(SETTINGS_PATH, { directories: [dirB], writeDirectory: '', provider: '', model: '' })
  assert.equal(reset.status, 200)
  const resetBody = await reset.json()
  assert.deepEqual(resetBody.directories, [dirB])
  assert.deepEqual(resetBody.suggest, { provider: '', model: '', windowHours: 8 })
  assert.deepEqual(resetBody.effective.directories, [dirB])
  assert.equal(resetBody.effective.writeDirectory, dirB)
  const after = await (await request('/snippets/catalog')).json()
  assert.deepEqual(after.directories.map((entry) => entry.path), [dirB])
  assert.deepEqual(after.snippets, [])
})

test('effective.writable is false when writeDirectory is not scanned', async (t) => {
  const { dirA, dirB } = await fixture(t)
  const { request } = await launch(t, { directories: [dirA], replaceDefaults: true, writeDirectory: dirB })
  const payload = await (await request(SETTINGS_PATH)).json()
  assert.equal(payload.effective.writable, false)
  assert.equal(payload.effective.writeDirectory, dirB)
})

test('invalid settings are rejected without persisting anything', async (t) => {
  const { dirA } = await fixture(t)
  const { request, readConfig } = await launch(t)
  const invalid = [
    { directories: '/not-a-list' },
    { directories: [1] },
    { directories: new Array(51).fill(dirA) },
    { directories: ['x'.repeat(1025)] },
    { replaceDefaults: 'yes' },
    { writeDirectory: 5 },
    { writeDirectory: 'x'.repeat(1025) },
    { windowHours: 0 },
    { windowHours: 169 },
    { windowHours: 1.5 },
    { windowHours: '8' },
    { provider: 'alternate' },
    { model: 'quick' },
    { provider: 'alternate', model: 5 },
    { provider: 'p'.repeat(121), model: 'quick' },
    { unknown: true },
    {},
  ]
  for (const payload of invalid) {
    assert.equal((await request(SETTINGS_PATH, payload)).status, 400, JSON.stringify(payload))
  }
  assert.deepEqual(readConfig(), {})
})

test('settings require owner access, a JSON body, and GET or POST', async (t) => {
  const guest = await launch(t, {}, { owner: false })
  assert.equal((await guest.request(SETTINGS_PATH)).status, 403)
  assert.equal((await guest.request(SETTINGS_PATH, { windowHours: 8 })).status, 403)

  const { raw } = await launch(t)
  const put = await raw(SETTINGS_PATH, { method: 'PUT' })
  assert.equal(put.status, 405)
  const empty = await raw(SETTINGS_PATH, { method: 'POST', headers: { 'content-type': 'application/json' } })
  assert.equal(empty.status, 400)
  const malformed = await raw(SETTINGS_PATH, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{' })
  assert.equal(malformed.status, 400)
  const array = await raw(SETTINGS_PATH, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '[]' })
  assert.equal(array.status, 400)
})

test('missing config editor is reported and a failed save leaves config unchanged', async (t) => {
  const unavailable = await launch(t, {}, { withEditor: false })
  assert.equal((await unavailable.request(SETTINGS_PATH, { windowHours: 8 })).status, 503)

  const failed = await launch(t, { windowHours: 6 }, { editorFails: true })
  assert.equal((await failed.request(SETTINGS_PATH, { windowHours: 8 })).status, 500)
  assert.deepEqual(failed.readConfig(), { windowHours: 6 })
})
