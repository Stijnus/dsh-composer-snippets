import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lstat, mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

import {
  apply,
  buildSuggestionPrompt,
  buildSuggestionSystemPrompt,
  collectPromptUsage,
  inject,
  loadCatalog,
  parseFrontmatter,
  parseSnippetMarkdown,
  parseSuggestionResponse,
  parseYamlSubset,
  resolveOptions,
  resolveSnippetDirectories,
  resolveSuggestOptions,
  resolveWriteDirectory,
  userPromptText,
} from '../index.js'

/** Write one fixture tree and return its directory plus a cleanup function. */
async function fixture(files) {
  const directory = await mkdtemp(join(tmpdir(), 'dsh-composer-snippets-'))
  for (const [relativePath, content] of Object.entries(files)) {
    const fullPath = join(directory, relativePath)
    await mkdir(dirname(fullPath), { recursive: true })
    await writeFile(fullPath, content, 'utf8')
  }
  return {
    directory,
    cleanup: () => rm(directory, { recursive: true, force: true }),
  }
}

/** Minimal Node response double that records the written payload. */
function fakeResponse() {
  return {
    statusCode: null,
    headers: {},
    body: '',
    headersSent: false,
    writableEnded: false,
    setHeader(name, value) {
      this.headers[name] = value
    },
    writeHead(status, headers = {}) {
      this.statusCode = status
      Object.assign(this.headers, headers)
      this.headersSent = true
    },
    end(body = '') {
      this.body = body
      this.writableEnded = true
    },
  }
}

/** POST request double: an async-iterable body, as the Host reads it. */
function postRequest(payload) {
  const body = Buffer.from(typeof payload === 'string' ? payload : JSON.stringify(payload), 'utf8')
  return {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    async *[Symbol.asyncIterator]() {
      yield body
    },
  }
}

/** Context double that captures the registrations `apply` makes. */
function fakeHost(admit = () => ({ peer: { principal: { kind: 'owner' } } }), services = {}) {
  const captured = { routes: {} }
  const ctx = {
    get(name) {
      return services[name]
    },
    effect(callback) {
      return callback()
    },
    webServer: {
      register(spec) {
        captured.routes[spec.path] = spec
        if (spec.path === '/snippets/catalog') captured.route = spec
        return () => {}
      },
    },
    commands: {
      register(definition) {
        captured.command = definition
        return () => {}
      },
    },
    connection: { admit },
  }
  return { ctx, captured }
}

test('injects both connection services with the colon-form authentication key', () => {
  assert.ok(inject.includes('connection'))
  assert.ok(inject.includes('connection:authentication'))
})

test('parseFrontmatter splits metadata from the body', () => {
  const { data, body } = parseFrontmatter('---\ntitle: Hello\ntags: [a, b]\n---\nBody line\n')
  assert.deepEqual(data, { title: 'Hello', tags: ['a', 'b'] })
  assert.equal(body, 'Body line\n')
})

test('parseFrontmatter returns the whole file without frontmatter', () => {
  const { data, body } = parseFrontmatter('Just text\n')
  assert.deepEqual(data, {})
  assert.equal(body, 'Just text\n')
})

test('parseFrontmatter accepts an empty frontmatter block', () => {
  const { data, body } = parseFrontmatter('---\n---\nBody line\n')
  assert.deepEqual(data, {})
  assert.equal(body, 'Body line\n')
})

test('parseYamlSubset handles scalars, block lists, booleans, and comments', () => {
  const data = parseYamlSubset([
    'title: "A title"',
    'enabled: false',
    'note: value # trailing comment',
    'tags:',
    '  - one',
    '  - "two, three"',
    'aliases: [su, "a,b"]',
  ].join('\n'))
  assert.deepEqual(data.tags, ['one', 'two, three'])
  assert.deepEqual(data.aliases, ['su', 'a,b'])
  assert.equal(data.title, 'A title')
  assert.equal(data.enabled, false)
  assert.equal(data.note, 'value')
})

test('parseSnippetMarkdown falls back to the filename and body defaults', () => {
  const parsed = parseSnippetMarkdown('Summarize the latest changes.\n\nSecond line.\n', 'daily-standup')
  assert.deepEqual(parsed.warnings, [])
  assert.equal(parsed.snippet.trigger, 'daily-standup')
  assert.equal(parsed.snippet.title, 'Daily Standup')
  assert.equal(parsed.snippet.description, 'Summarize the latest changes.')
  assert.equal(parsed.snippet.kind, 'prompt')
  assert.deepEqual(parsed.snippet.tags, [])
  assert.deepEqual(parsed.snippet.aliases, [])
  assert.equal(parsed.snippet.body, 'Summarize the latest changes.\n\nSecond line.')
})

test('parseSnippetMarkdown normalizes triggers, aliases, ordering, and disabled files', () => {
  const parsed = parseSnippetMarkdown([
    '---',
    'trigger: /Code Review',
    'aliases: [CR, code-review, cr]',
    'kind: Command',
    'order: 25',
    'enabled: true',
    '---',
    'Review it.',
  ].join('\n'), 'ignored-name')
  assert.equal(parsed.snippet.trigger, 'code-review')
  assert.deepEqual(parsed.snippet.aliases, ['cr'])
  assert.equal(parsed.snippet.kind, 'command')
  assert.equal(parsed.snippet.order, 25)

  const defaultOrder = parseSnippetMarkdown('Body', 'plain')
  assert.equal(defaultOrder.snippet.order, 1000)

  const disabled = parseSnippetMarkdown('---\nenabled: false\n---\nBody', 'off')
  assert.equal(disabled.disabled, true)
  assert.equal(disabled.snippet, undefined)

  const quotedDisabled = parseSnippetMarkdown('---\nenabled: "false"\n---\nBody', 'off')
  assert.equal(quotedDisabled.disabled, true)
})

test('parseSnippetMarkdown rejects empty bodies and unusable triggers', () => {
  const empty = parseSnippetMarkdown('---\ntitle: Empty\n---\n   \n', 'bodyless')
  assert.equal(empty.snippet, undefined)
  assert.match(empty.warnings[0], /Empty body/)

  const invalid = parseSnippetMarkdown('Body only', '***')
  assert.equal(invalid.snippet, undefined)
  assert.match(invalid.warnings[0], /trigger/)
})

test('resolveSnippetDirectories appends configured entries to the defaults', () => {
  const defaults = resolveSnippetDirectories({})
  assert.equal(defaults.length >= 2, true)
  assert.equal(defaults.some(entry => entry.endsWith(join('.dsh', 'snippets'))), true)

  const appended = resolveSnippetDirectories({ directories: ['/tmp/a', '/tmp/a', '/tmp/b'] })
  assert.deepEqual(appended.slice(0, 2), ['/tmp/a', '/tmp/b'])
  assert.equal(appended.length > 2, true)
  assert.deepEqual(appended.slice(2), defaults)

  const replaced = resolveSnippetDirectories({ directories: ['/tmp/a'], replaceDefaults: true })
  assert.deepEqual(replaced, ['/tmp/a'])
})

test('resolveSnippetDirectories uses DSH_HOME for the default personal directory', () => {
  const previous = process.env.DSH_HOME
  process.env.DSH_HOME = '/tmp/dsh-home-for-snippets'
  try {
    const directories = resolveSnippetDirectories({})
    assert.equal(directories[0], resolve('/tmp/dsh-home-for-snippets/snippets'))
  } finally {
    if (previous === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previous
  }
})

test('loadCatalog scans nested files and resolves collisions deterministically', async () => {
  const { directory, cleanup } = await fixture({
    'duplicate.md': '---\ntrigger: repeat\n---\nfirst\n',
    'nested/another.md': '---\ntrigger: repeat\n---\nsecond\n',
    'nested/third.md': '---\ntrigger: third\naliases: [repeat]\n---\nthird body\n',
    'ignored.txt': 'not a snippet',
    '.hidden.md': '---\ntrigger: hidden\n---\nhidden',
  })
  try {
    const options = resolveOptions({ directories: [directory], replaceDefaults: true })
    const catalog = await loadCatalog(options)
    assert.deepEqual(catalog.snippets.map(snippet => snippet.trigger), ['repeat', 'third'])
    assert.equal(catalog.snippets[0].body, 'first')
    assert.deepEqual(catalog.snippets[1].aliases, [])
    assert.equal(catalog.directories[0].exists, true)
    assert.match(catalog.warnings.join('\n'), /already defined/)
    assert.doesNotMatch(catalog.warnings.join('\n'), /hidden/)
  } finally {
    await cleanup()
  }
})

test('loadCatalog sorts by order and keeps ids distinct across roots', async () => {
  const first = await fixture({
    'same.md': '---\ntrigger: alpha\norder: 30\n---\nalpha body\n',
  })
  const second = await fixture({
    'same.md': '---\ntrigger: beta\norder: 10\n---\nbeta body\n',
  })
  try {
    const catalog = await loadCatalog(resolveOptions({
      directories: [first.directory, second.directory],
      replaceDefaults: true,
    }))
    assert.deepEqual(catalog.snippets.map(snippet => snippet.trigger), ['beta', 'alpha'])
    assert.equal(catalog.snippets[0].id, '1:same.md')
    assert.equal(catalog.snippets[1].id, '0:same.md')
    assert.equal(new Set(catalog.snippets.map(snippet => snippet.id)).size, 2)
    // Each row names the root it was read from, so the panel can show it.
    assert.equal(catalog.snippets[0].folder, second.directory)
    assert.equal(catalog.snippets[1].folder, first.directory)
  } finally {
    await first.cleanup()
    await second.cleanup()
  }
})

test('loadCatalog reports missing directories without failing', async () => {
  const options = resolveOptions({ directories: ['/tmp/dsh-snippets-does-not-exist-xyz'], replaceDefaults: true })
  const catalog = await loadCatalog(options)
  assert.deepEqual(catalog.snippets, [])
  assert.equal(catalog.directories[0].exists, false)
})

test('catalog route admits the owner and refuses other callers', async () => {
  const { directory, cleanup } = await fixture({
    'hello.md': '---\ntrigger: hello\ntitle: Hello\n---\nHello body\n',
  })
  try {
    const owner = fakeHost()
    apply(owner.ctx, { directories: [directory], replaceDefaults: true })
    assert.equal(owner.captured.route.kind, 'exact')
    assert.equal(owner.captured.route.path, '/snippets/catalog')

    const response = fakeResponse()
    await owner.captured.route.handler({ method: 'GET', headers: {} }, response)
    assert.equal(response.statusCode, 200)
    const payload = JSON.parse(response.body)
    assert.equal(payload.snippets[0].trigger, 'hello')
    assert.equal(payload.snippets[0].body, 'Hello body')

    const refused = fakeResponse()
    const unauthorisedHost = fakeHost(() => ({ rejection: 401 }))
    apply(unauthorisedHost.ctx, { directories: [directory], replaceDefaults: true })
    await unauthorisedHost.captured.route.handler({ method: 'GET', headers: {} }, refused)
    assert.equal(refused.statusCode, 401)

    const nonOwner = fakeHost(() => ({ peer: { principal: { kind: 'guest' } } }))
    apply(nonOwner.ctx, { directories: [directory], replaceDefaults: true })
    const forbidden = fakeResponse()
    await nonOwner.captured.route.handler({ method: 'GET', headers: {} }, forbidden)
    assert.equal(forbidden.statusCode, 403)

    const wrongMethod = fakeResponse()
    await owner.captured.route.handler({ method: 'POST', headers: {} }, wrongMethod)
    assert.equal(wrongMethod.statusCode, 405)
  } finally {
    await cleanup()
  }
})

test('/snippets lists triggers, aliases, and searched directories', async () => {
  const { directory, cleanup } = await fixture({
    'standup.md': '---\ntitle: Daily standup\naliases: [su]\n---\nWrite the standup\n',
  })
  try {
    const host = fakeHost()
    apply(host.ctx, { directories: [directory], replaceDefaults: true })
    const result = await host.captured.command.handler({})
    assert.equal(result.kind, 'success')
    assert.match(result.text, /\/standup/)
    assert.match(result.text, /aliases: su/)
    assert.match(result.text, /Daily standup/)
    assert.match(result.text, /Directories \(first match wins\):/)
    assert.match(result.text, new RegExp(directory.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    assert.match(result.text, /Create more/)
  } finally {
    await cleanup()
  }
})

/** Mount the plugin on one fixture directory and return its write routes. */
async function writeHost(files = {}, config = {}) {
  const fixtureTree = await fixture(files)
  const host = fakeHost()
  apply(host.ctx, { directories: [fixtureTree.directory], replaceDefaults: true, ...config })
  return {
    directory: fixtureTree.directory,
    cleanup: fixtureTree.cleanup,
    host,
    save: async (payload) => {
      const response = fakeResponse()
      await host.captured.routes['/snippets/save'].handler(postRequest(payload), response)
      return response
    },
    remove: async (payload) => {
      const response = fakeResponse()
      await host.captured.routes['/snippets/delete'].handler(postRequest(payload), response)
      return response
    },
  }
}

test('save creates a Markdown file in the write directory', async () => {
  const { directory, cleanup, save } = await writeHost()
  try {
    const response = await save({
      trigger: 'Standup',
      title: 'Daily standup',
      description: 'Yesterday, today, blockers',
      aliases: 'su, ds',
      tags: 'daily, status',
      body: 'Write it.\n',
    })
    assert.equal(response.statusCode, 200)
    const payload = JSON.parse(response.body)
    assert.equal(payload.ok, true)
    assert.equal(payload.id, '0:standup.md')
    assert.equal(payload.catalog.snippets.length, 1)
    assert.equal(payload.catalog.snippets[0].trigger, 'standup')
    assert.deepEqual(payload.catalog.snippets[0].aliases, ['su', 'ds'])
    assert.equal(payload.catalog.snippets[0].writable, true)
    assert.equal(payload.catalog.writable, true)
    assert.equal(payload.catalog.writeDirectory, resolve(directory))

    const text = await readFile(join(directory, 'standup.md'), 'utf8')
    assert.match(text, /^---\ntitle: Daily standup\n/)
    assert.match(text, /description: "Yesterday, today, blockers"/)
    assert.match(text, /aliases: \[su, ds\]/)
    assert.match(text, /tags: \[daily, status\]/)
    assert.match(text, /trigger: standup/)
    assert.match(text, /Write it\.\n$/)
  } finally {
    await cleanup()
  }
})

test('save updates in place, renames the trigger, and keeps unknown frontmatter', async () => {
  const { directory, cleanup, save } = await writeHost({
    'standup.md': '---\ntrigger: standup\ncustom: keep-me\n---\nOld body\n',
  })
  try {
    const response = await save({
      id: '0:standup.md',
      trigger: 'daily',
      title: 'Daily',
      body: 'New body',
    })
    assert.equal(response.statusCode, 200)
    const payload = JSON.parse(response.body)
    assert.equal(payload.id, '0:standup.md')
    assert.equal(payload.catalog.snippets[0].trigger, 'daily')

    const text = await readFile(join(directory, 'standup.md'), 'utf8')
    assert.match(text, /trigger: daily/)
    assert.match(text, /custom: keep-me/)
    assert.match(text, /New body\n$/)
    await assert.rejects(lstat(join(directory, 'daily.md')))
  } finally {
    await cleanup()
  }
})

test('save refuses to edit a snippet outside the write directory', async () => {
  const writable = await fixture({ 'mine.md': '---\ntrigger: mine\n---\nMine\n' })
  const shipped = await fixture({ 'shipped.md': '---\ntrigger: shipped\n---\nShipped\n' })
  try {
    const host = fakeHost()
    apply(host.ctx, {
      directories: [writable.directory, shipped.directory],
      replaceDefaults: true,
    })
    const response = fakeResponse()
    await host.captured.routes['/snippets/save'].handler(postRequest({
      id: '1:shipped.md',
      trigger: 'shipped',
      body: 'Edited',
    }), response)
    assert.equal(response.statusCode, 409)
    assert.match(JSON.parse(response.body).message, /duplicate it instead/i)
    assert.equal(await readFile(join(shipped.directory, 'shipped.md'), 'utf8'), '---\ntrigger: shipped\n---\nShipped\n')
  } finally {
    await writable.cleanup()
    await shipped.cleanup()
  }
})

test('save rejects duplicate triggers and an existing file', async () => {
  const { cleanup, save } = await writeHost({
    'alpha.md': '---\ntrigger: alpha\n---\nAlpha\n',
    'off.md': '---\ntrigger: off\nenabled: false\n---\nDisabled\n',
  })
  try {
    const duplicate = await save({ trigger: 'alpha', body: 'Second' })
    assert.equal(duplicate.statusCode, 409)
    assert.match(JSON.parse(duplicate.body).message, /alpha/)

    const aliasClash = await save({ trigger: 'beta', aliases: 'alpha, b', body: 'Clash' })
    assert.equal(aliasClash.statusCode, 409)

    const existingFile = await save({ trigger: 'off', body: 'Recreated' })
    assert.equal(existingFile.statusCode, 409)
    assert.equal(JSON.parse(existingFile.body).error, 'exists')
  } finally {
    await cleanup()
  }
})

test('save rejects unusable triggers, empty bodies, and oversized files', async () => {
  const { cleanup, save } = await writeHost({}, { maxFileBytes: 512 })
  try {
    const badTrigger = await save({ trigger: '***', body: 'Body' })
    assert.equal(badTrigger.statusCode, 400)
    assert.equal(JSON.parse(badTrigger.body).error, 'invalid-trigger')

    const emptyBody = await save({ trigger: 'alpha', body: '   \n  ' })
    assert.equal(emptyBody.statusCode, 400)
    assert.equal(JSON.parse(emptyBody.body).error, 'empty-body')

    const oversized = await save({ trigger: 'beta', body: 'x'.repeat(600) })
    assert.equal(oversized.statusCode, 413)
    assert.equal(JSON.parse(oversized.body).error, 'too-large')
  } finally {
    await cleanup()
  }
})

test('a write never follows a symbolic link', async () => {
  const outside = await fixture({ 'real.md': '---\ntrigger: linked\n---\nOutside\n' })
  const { directory, cleanup, save } = await writeHost()
  try {
    // A symlinked file is skipped by the scanner, so creating that trigger
    // must refuse rather than write through the link.
    await symlink(join(outside.directory, 'real.md'), join(directory, 'linked.md'))
    const response = await save({ trigger: 'linked', body: 'Rewrite' })
    assert.equal(response.statusCode, 409)
    assert.equal(JSON.parse(response.body).error, 'exists')
    assert.equal(await readFile(join(outside.directory, 'real.md'), 'utf8'), '---\ntrigger: linked\n---\nOutside\n')
  } finally {
    await cleanup()
    await outside.cleanup()
  }
})

test('delete removes the file and rejects unusable ids', async () => {
  const { directory, cleanup, remove } = await writeHost({
    'alpha.md': '---\ntrigger: alpha\n---\nAlpha\n',
  })
  try {
    const traversal = await remove({ id: '0:../escape' })
    assert.equal(traversal.statusCode, 400)
    assert.equal(JSON.parse(traversal.body).error, 'invalid-id')

    const unknown = await remove({ id: '0:missing' })
    assert.equal(unknown.statusCode, 404)

    const response = await remove({ id: '0:alpha.md' })
    assert.equal(response.statusCode, 200)
    assert.deepEqual(JSON.parse(response.body).catalog.snippets, [])
    await assert.rejects(lstat(join(directory, 'alpha.md')))
  } finally {
    await cleanup()
  }
})

test('write routes require an owner POST with a JSON body', async () => {
  const { directory, host, cleanup } = await writeHost()
  try {
    const route = host.captured.routes['/snippets/save']
    const wrongMethod = fakeResponse()
    await route.handler({ method: 'GET', headers: {} }, wrongMethod)
    assert.equal(wrongMethod.statusCode, 405)
    assert.equal(wrongMethod.headers.allow, 'POST')

    const invalidJson = fakeResponse()
    await route.handler(postRequest('{nope'), invalidJson)
    assert.equal(invalidJson.statusCode, 400)
    assert.equal(JSON.parse(invalidJson.body).error, 'invalid-json')

    const guestHost = fakeHost(() => ({ peer: { principal: { kind: 'guest' } } }))
    apply(guestHost.ctx, { directories: [directory], replaceDefaults: true })
    const forbidden = fakeResponse()
    await guestHost.captured.routes['/snippets/save'].handler(
      postRequest({ trigger: 'guest', body: 'Nope' }),
      forbidden,
    )
    assert.equal(forbidden.statusCode, 403)
  } finally {
    await cleanup()
  }
})

test('resolveWriteDirectory follows the scanned directories', () => {
  const previous = process.env.DSH_HOME
  process.env.DSH_HOME = '/tmp/dsh-home-write-test'
  try {
    assert.equal(
      resolveWriteDirectory({}, ['/tmp/a', '/tmp/b']),
      resolve('/tmp/a'),
    )
    assert.equal(
      resolveWriteDirectory({}, [resolve('/tmp/dsh-home-write-test/snippets'), '/tmp/b']),
      resolve('/tmp/dsh-home-write-test/snippets'),
    )
    assert.equal(
      resolveWriteDirectory({ writeDirectory: '~/team/snippets' }, ['/tmp/a']),
      join(homedir(), 'team', 'snippets'),
    )
  } finally {
    if (previous === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previous
  }
})

test('an update keeps kind and order the panel does not edit', async () => {
  const { directory, cleanup, save } = await writeHost({
    'cmd.md': '---\ntrigger: cmd\nkind: command\norder: 25\n---\nOld body\n',
  })
  try {
    const response = await save({ id: '0:cmd.md', trigger: 'cmd', body: 'New body' })
    assert.equal(response.statusCode, 200)
    const payload = JSON.parse(response.body)
    assert.equal(payload.catalog.snippets[0].kind, 'command')
    assert.equal(payload.catalog.snippets[0].order, 25)

    const text = await readFile(join(directory, 'cmd.md'), 'utf8')
    assert.match(text, /kind: command/)
    assert.match(text, /order: 25/)
  } finally {
    await cleanup()
  }
})

test('a duplicate saves only after its inherited aliases are dropped', async () => {
  const { cleanup, save } = await writeHost({
    'standup.md': '---\ntrigger: standup\naliases: [su]\n---\nBody\n',
  })
  try {
    const inherited = await save({ trigger: 'standup-copy', aliases: 'su', body: 'Copy' })
    assert.equal(inherited.statusCode, 409)
    assert.match(JSON.parse(inherited.body).message, /su/)

    const clean = await save({ trigger: 'standup-copy', body: 'Copy' })
    assert.equal(clean.statusCode, 200)
    assert.equal(JSON.parse(clean.body).catalog.snippets.length, 2)
  } finally {
    await cleanup()
  }
})

test('a snippet whose extension is upper case stays editable and deletable', async () => {
  const { directory, cleanup, save, remove } = await writeHost({
    'LOUD.MD': '---\ntrigger: loud\n---\nOriginal\n',
  })
  try {
    const id = '0:LOUD.MD'
    const saved = await save({ id, trigger: 'loud', body: 'Edited' })
    assert.equal(saved.statusCode, 200)
    assert.equal(await readFile(join(directory, 'LOUD.MD'), 'utf8').then(text => text.includes('Edited')), true)

    const removed = await remove({ id })
    assert.equal(removed.statusCode, 200)
    await assert.rejects(lstat(join(directory, 'LOUD.MD')))
  } finally {
    await cleanup()
  }
})

test('a delete removes the file its id names, not a shorter name with the same stem', async () => {
  const { directory, cleanup, remove } = await writeHost({
    'foo.md': '---\ntrigger: foo\n---\nFoo\n',
    'foo.md.md': '---\ntrigger: footwo\n---\nFooTwo\n',
  })
  try {
    const response = await remove({ id: '0:foo.md.md' })
    assert.equal(response.statusCode, 200)
    assert.equal(await readFile(join(directory, 'foo.md'), 'utf8'), '---\ntrigger: foo\n---\nFoo\n')
    await assert.rejects(lstat(join(directory, 'foo.md.md')))
  } finally {
    await cleanup()
  }
})

test('an update keeps a hand-written block scalar whole', async () => {
  const { directory, cleanup, save } = await writeHost({
    'notes.md': '---\ntrigger: notes\nowner: team\nnotes: |\n  first line\n  second line\n---\nBody\n',
  })
  try {
    const response = await save({ id: '0:notes.md', trigger: 'notes', body: 'New body' })
    assert.equal(response.statusCode, 200)

    const text = await readFile(join(directory, 'notes.md'), 'utf8')
    assert.match(text, /notes: \|\n {2}first line\n {2}second line/)
    assert.match(text, /owner: team/)
    assert.match(text, /New body\n$/)
  } finally {
    await cleanup()
  }
})

test('a create stores the kind and order the panel echoes', async () => {
  const { directory, cleanup, save } = await writeHost()
  try {
    const response = await save({
      trigger: 'made',
      kind: 'command',
      order: 25,
      body: 'Body',
    })
    assert.equal(response.statusCode, 200)
    const payload = JSON.parse(response.body)
    assert.equal(payload.catalog.snippets[0].kind, 'command')
    assert.equal(payload.catalog.snippets[0].order, 25)

    const text = await readFile(join(directory, 'made.md'), 'utf8')
    assert.match(text, /kind: command/)
    assert.match(text, /order: 25/)
  } finally {
    await cleanup()
  }
})

test('a create makes the write directory when it does not exist yet', async () => {
  const root = await fixture({})
  const directory = join(root.directory, 'not', 'yet')
  try {
    const host = fakeHost()
    apply(host.ctx, { directories: [directory], replaceDefaults: true })
    const response = fakeResponse()
    await host.captured.routes['/snippets/save'].handler(
      postRequest({ trigger: 'first', body: 'Body' }),
      response,
    )
    assert.equal(response.statusCode, 200)
    const payload = JSON.parse(response.body)
    assert.equal(payload.catalog.directories[0].exists, true)
    assert.match(await readFile(join(directory, 'first.md'), 'utf8'), /Body\n$/)
  } finally {
    await root.cleanup()
  }
})

// -------------------------------------------------------------------------
// AI suggestion review
// -------------------------------------------------------------------------

/** One `user/message` event with plain text blocks. */
function userMessage(text, time, source = 'user') {
  return {
    type: 'user/message',
    time,
    data: { source: { kind: source }, content: [{ type: 'text', text }] },
  }
}

test('userPromptText keeps plain user text and strips injected blocks', () => {
  const now = Date.now()
  assert.equal(
    userPromptText(userMessage(
      'Explain the failure.\n\n<system-reminder>internal only</system-reminder>',
      now,
    )),
    'Explain the failure.',
  )
  assert.equal(userPromptText(userMessage('Delegated task', now, 'agent')), '')
  assert.equal(userPromptText({ type: 'assistant/message', time: now, data: {} }), '')
  assert.equal(userPromptText({ type: 'user/message', time: now, data: { content: [] } }), '')
})

test('collectPromptUsage counts repeats, filters noise, and bounds the list', () => {
  const now = Date.now()
  const options = resolveSuggestOptions({ maxPromptChars: 80, maxPrompts: 10 })
  const surfaces = [{
    sessionId: 'session-a',
    events: [
      userMessage('Review the diff and list findings.', now - 1_000),
      userMessage('Review the diff and list findings.', now - 2_000),
      userMessage('Fix the error.', now - 3_000),
      userMessage('/standup', now - 4_000),
      userMessage('Delegated task', now - 5_000, 'agent'),
      { type: 'assistant/message', time: now - 6_000, data: { message: { content: [{ type: 'text', text: 'reply' }] } } },
      userMessage('Old prompt', now - 25 * 60 * 60 * 1000),
      userMessage(`Long prompt ${'x'.repeat(200)}`, now - 7_000),
    ],
  }]

  const harvested = collectPromptUsage(surfaces, now - 24 * 60 * 60 * 1000, options)
  assert.equal(harvested.stats.prompts, 4)
  assert.equal(harvested.stats.unique, 3)
  assert.equal(harvested.stats.activeSessions, 1)
  assert.deepEqual(harvested.prompts.map(entry => entry.uses), [2, 1, 1])
  assert.equal(harvested.prompts[0].sessions, 1)
  assert.match(harvested.prompts.find(entry => entry.text.startsWith('Long prompt')).text, /…$/)
})

test('suggestion options, system copy, and payload carry their limits', () => {
  const defaults = resolveSuggestOptions({})
  assert.equal(defaults.windowHours, 24)
  assert.equal(defaults.maxReused, 6)
  assert.equal(defaults.maxIdeas, 6)

  const tuned = resolveSuggestOptions({ windowHours: 48, maxReused: 99, maxPrompts: 5 })
  assert.equal(tuned.windowHours, 48)
  assert.equal(tuned.maxReused, 6)
  assert.equal(tuned.maxPrompts, 150)

  const system = buildSuggestionSystemPrompt(tuned, 'Chinese')
  assert.match(system, /at most 6 snippets/)
  assert.match(system, /Chinese/)
  assert.match(system, /prediction/)
  assert.match(system, /"merges"/)

  const prompt = buildSuggestionPrompt(
    [{ trigger: 'existing', body: 'Saved body', title: 'Existing', tags: ['a'] }],
    [{ text: 'Repeat me', uses: 3, sessions: 2, lastUsed: new Date().toISOString() }],
    'English',
  )
  assert.match(prompt, /"uses":3/)
  assert.match(prompt, /"existing"/)
  assert.match(prompt, /Return only the JSON object/)
})

test('parseSuggestionResponse normalizes usable drafts and drops conflicts', () => {
  const library = [
    { trigger: 'review', aliases: ['cr'] },
    { trigger: 'fix', aliases: [] },
    { trigger: 'tests', aliases: [] },
    { trigger: 'tests-copy', aliases: [] },
  ]
  const options = resolveSuggestOptions({})
  const raw = {
    summary: 'You review a lot and rarely predict risk.',
    reused: [
      { trigger: 'review', title: 'Taken', body: 'Body' },
      {
        trigger: '',
        title: 'Fix the Bug',
        description: '',
        body: 'Find the bug.\nThen fix it.',
        tags: ['Bug', 'bug', 'quality'],
        uses: 4,
        examples: ['one', 'two', 'three'],
        merges: ['cr', 'missing', 'fix', 'review'],
      },
      { trigger: 'empty', body: '' },
    ],
    ideas: [
      {
        trigger: 'predict-risks',
        title: 'Predict risks',
        description: '',
        body: 'Predict what will break first.',
        tags: ['planning'],
        lens: 'prediction',
        why: 'You never ask for risk.',
        merges: ['fix'],
      },
      { trigger: 'predict-risks', body: 'Duplicate trigger.' },
      { trigger: 'remember-style', body: 'Remember the style.', lens: 'nonsense' },
    ],
    cleanup: [{
      trigger: 'tests-merged',
      title: 'Run all tests',
      body: 'Run every test suite and report the failures.',
      tags: ['testing', 'quality'],
      why: 'Two snippets run the same tests.',
      merges: ['tests', 'tests-copy'],
    }],
  }
  const parsed = parseSuggestionResponse(`\`\`\`json\n${JSON.stringify(raw)}\n\`\`\``, library, options)

  assert.equal(parsed.summary, raw.summary)
  assert.equal(parsed.reused.length, 1)
  assert.equal(parsed.reused[0].trigger, 'fix-the-bug')
  assert.equal(parsed.reused[0].title, 'Fix the Bug')
  assert.equal(parsed.reused[0].description, 'Find the bug.')
  assert.equal(parsed.reused[0].uses, 4)
  assert.deepEqual(parsed.reused[0].examples, ['one', 'two'])
  assert.deepEqual(parsed.reused[0].merges, ['review', 'fix'])
  assert.deepEqual(parsed.ideas[0].merges, ['fix'])
  assert.deepEqual(parsed.reused[0].tags, ['bug', 'quality'])
  assert.equal(parsed.ideas.length, 2)
  assert.equal(parsed.ideas[0].lens, 'prediction')
  assert.equal(parsed.ideas[1].lens, 'other')
  assert.equal(parsed.ideas[0].kind, 'prompt')
  assert.equal(parsed.cleanup.length, 1)
  assert.equal(parsed.cleanup[0].trigger, 'tests-merged')
  assert.deepEqual(parsed.cleanup[0].merges, ['tests', 'tests-copy'])
})

test('the suggest route reads recent prompts, calls the model once, and caches', async () => {
  const { directory, cleanup } = await fixture({
    'existing.md': '---\ntitle: Existing\naliases: [ex]\n---\nSaved body\n',
  })
  const now = Date.now()
  let llmCalls = 0
  const output = {
    summary: 'You review changes repeatedly.',
    reused: [{
      trigger: 'review-loop',
      title: 'Review loop',
      description: 'Review and list findings',
      body: 'Review the current changes and list every finding with path and line.',
      tags: ['review'],
      uses: 2,
      examples: ['Review the diff and list findings.'],
    }],
    ideas: [{
      trigger: 'predict-risks',
      title: 'Predict risks',
      description: 'Name what is likely to break',
      body: 'Predict which part of this change is most likely to break and why.',
      tags: ['prediction'],
      lens: 'prediction',
      why: 'You review often but never ask for risk.',
    }],
  }
  const services = {
    sessionQuery: {
      async listSessions() {
        return [
          { header: { id: 'session-a', createdAt: now, cwd: directory } },
          { header: { id: 'session-old', createdAt: now - 48 * 60 * 60 * 1000, cwd: directory } },
        ]
      },
      async readSurface() {
        return {
          events: [
            userMessage('Review the diff and list findings.', now - 1_000),
            userMessage('Review the diff and list findings.', now - 2_000),
          ],
        }
      },
    },
    llm: {
      async prepareCall() {
        return {
          config: {},
          async *stream() {
            llmCalls += 1
            yield { type: 'text-delta', text: `\`\`\`json\n${JSON.stringify(output)}\n\`\`\`` }
            yield { type: 'finish', reason: { kind: 'stop' } }
          },
        }
      },
    },
    agentDefaultModel: {
      currentSelection() {
        return { provider: 'test-provider', model: 'test-model' }
      },
    },
  }

  try {
    const host = fakeHost(undefined, services)
    apply(host.ctx, { directories: [directory], replaceDefaults: true })
    const route = host.captured.routes['/snippets/suggest']
    assert.notEqual(route, undefined)

    const response = fakeResponse()
    await route.handler(postRequest({ sessionIds: ['session-a'], hours: 24 }), response)
    assert.equal(response.statusCode, 200)
    const payload = JSON.parse(response.body)
    assert.equal(payload.ok, true)
    assert.equal(payload.empty, false)
    assert.equal(payload.model.provider, 'test-provider')
    assert.equal(payload.stats.sessions, 1)
    assert.equal(payload.stats.prompts, 2)
    assert.equal(payload.stats.unique, 1)
    assert.equal(payload.reused[0].trigger, 'review-loop')
    assert.equal(payload.ideas[0].lens, 'prediction')
    assert.equal(llmCalls, 1)

    const cached = fakeResponse()
    await route.handler(postRequest({ sessionIds: ['session-a'], hours: 24 }), cached)
    assert.equal(JSON.parse(cached.body).cached, true)
    assert.equal(llmCalls, 1)

    const refreshed = fakeResponse()
    await route.handler(postRequest({ sessionIds: ['session-a'], hours: 24, refresh: true }), refreshed)
    assert.equal(JSON.parse(refreshed.body).cached, undefined)
    assert.equal(llmCalls, 2)
  } finally {
    await cleanup()
  }
})

test('the suggest route answers without a model call when no prompts exist', async () => {
  const { directory, cleanup } = await fixture({ 'existing.md': 'Saved body\n' })
  const now = Date.now()
  let llmCalls = 0
  const services = {
    sessionQuery: {
      async listSessions() {
        return [{ header: { id: 'session-a', createdAt: now, cwd: directory } }]
      },
      async readSurface() {
        return { events: [{ type: 'assistant/message', time: now, data: { message: { content: [] } } }] }
      },
    },
    llm: {
      async prepareCall() {
        llmCalls += 1
        return { config: {}, async *stream() {} }
      },
    },
  }
  try {
    const host = fakeHost(undefined, services)
    apply(host.ctx, { directories: [directory], replaceDefaults: true })
    const response = fakeResponse()
    await host.captured.routes['/snippets/suggest'].handler(
      postRequest({ sessionIds: ['session-a'], hours: 24 }),
      response,
    )
    assert.equal(response.statusCode, 200)
    const payload = JSON.parse(response.body)
    assert.equal(payload.empty, true)
    assert.equal(payload.reused.length, 0)
    assert.equal(llmCalls, 0)
  } finally {
    await cleanup()
  }
})

test('collectPromptUsage ignores the inherited prefix of a forked session', () => {
  const now = Date.now()
  const options = resolveSuggestOptions({})
  const surfaces = [{
    sessionId: 'fork',
    inheritedEventCount: 2,
    events: [
      { ...userMessage('Inherited prompt', now - 1_000), seq: 0 },
      { ...userMessage('Fork-owned prompt', now - 500), seq: 2 },
    ],
  }]
  const harvested = collectPromptUsage(surfaces, now - 60_000, options)
  assert.deepEqual(harvested.prompts.map(entry => entry.text), ['Fork-owned prompt'])
  assert.equal(harvested.stats.prompts, 1)
})
