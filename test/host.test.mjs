import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

import {
  apply,
  loadCatalog,
  parseFrontmatter,
  parseSnippetMarkdown,
  parseYamlSubset,
  resolveOptions,
  resolveSnippetDirectories,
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

/** Context double that captures the two registrations `apply` makes. */
function fakeHost(admit = () => ({ peer: { principal: { kind: 'owner' } } })) {
  const captured = {}
  const ctx = {
    effect(callback) {
      return callback()
    },
    webServer: {
      register(spec) {
        captured.route = spec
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
    assert.equal(catalog.snippets[0].id, '1:same')
    assert.equal(catalog.snippets[1].id, '0:same')
    assert.equal(new Set(catalog.snippets.map(snippet => snippet.id)).size, 2)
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
