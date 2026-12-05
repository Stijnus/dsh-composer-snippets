/**
 * Host half of the Snippets plugin.
 *
 * Scans Markdown snippet files from one or more directories and serves the
 * parsed catalog to the browser half over one same-origin endpoint
 * (`GET /snippets/catalog`). The browser half registers a '/' input-trigger
 * source that inserts a snippet body into the composer; this half owns file
 * reading, frontmatter parsing, and the trigger namespace.
 *
 * A `/snippets` human command lists the loaded triggers so the directory can
 * be checked without leaving the composer.
 */

import { readdir, readFile, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, extname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Loader row name. */
export const name = 'composer-snippets'

/** Host services owned by the web composition. */
export const inject = ['connection', 'webServer', 'commands']

/** Same-origin catalog endpoint read by the browser half. */
const CATALOG_PATH = '/snippets/catalog'

/** Package directory, used only to locate the bundled example snippets. */
const BUNDLE_DIR = fileURLToPath(new URL('.', import.meta.url))

/** Absolute `DSH_HOME` for this process. */
function resolveDshHome() {
  const configured = process.env.DSH_HOME
  if (typeof configured === 'string' && configured.trim() !== '') return configured
  return join(homedir(), '.dsh')
}

/** Directory scanned first, then the bundle's own starter examples. */
function defaultSnippetDirectories() {
  return [
    join(resolveDshHome(), 'snippets'),
    join(BUNDLE_DIR, 'snippets'),
  ]
}

/** Structural limits that keep a malformed tree from stalling the host. */
const LIMITS = {
  maxFileBytes: 64 * 1024,
  maxSnippets: 500,
  cacheTtlMs: 1500,
  maxDepth: 4,
  descriptionChars: 160,
}

/** Accepted trigger spelling after normalization (no leading slash). */
const TRIGGER_PATTERN = /^[a-z0-9][a-z0-9._-]{0,63}$/

/** Upper bound for the `/snippets` command result text. */
const MAX_COMMAND_TEXT = 4000

/**
 * Register the catalog endpoint and the `/snippets` list command.
 * @param ctx - host context exposing connection, webServer, and commands.
 * @param config - optional `directories` and limit overrides.
 */
export function apply(ctx, config) {
  const options = resolveOptions(config)
  const cache = createCatalogCache(options)

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: CATALOG_PATH,
    handler: (request, response) => serveCatalog(ctx, cache, request, response),
  }), 'snippets: catalog route')

  ctx.effect(() => ctx.commands.register({
    name: 'snippets',
    description: 'List the snippet triggers available in the composer',
    handler: async () => ({
      kind: 'success',
      text: renderCommandText(await cache.read()),
    }),
  }), 'snippets: /snippets command')
}

/**
 * Normalize the row config into the scanner's options.
 * @param config - raw `config` mapping from the Loader row.
 * @returns resolved directories and limits.
 */
export function resolveOptions(config) {
  const source = config !== null && typeof config === 'object' ? config : {}
  const integer = (value, minimum, maximum, fallback) =>
    Number.isInteger(value) && value >= minimum && value <= maximum ? value : fallback
  return {
    directories: resolveSnippetDirectories(source),
    maxFileBytes: integer(source.maxFileBytes, 512, 1024 * 1024, LIMITS.maxFileBytes),
    maxSnippets: integer(source.maxSnippets, 1, 5000, LIMITS.maxSnippets),
    cacheTtlMs: integer(source.cacheTtlMs, 0, 60_000, LIMITS.cacheTtlMs),
    maxDepth: LIMITS.maxDepth,
    descriptionChars: LIMITS.descriptionChars,
  }
}

/**
 * Resolve configured directories, expanding `~` and dropping duplicates.
 * A configured list is prepended to the defaults so adding one project
 * directory does not silently drop the user's snippets and the starter
 * examples; `replaceDefaults: true` opts into replacement instead.
 * @param config - raw row config, possibly undefined.
 * @returns at least one absolute directory, highest precedence first.
 */
export function resolveSnippetDirectories(config) {
  const configured = Array.isArray(config?.directories) ? config.directories : []
  const replaceDefaults = config?.replaceDefaults === true
  const entries = configured.filter(entry => typeof entry === 'string' && entry.trim() !== '')
  const defaults = defaultSnippetDirectories()
  const ordered = entries.length === 0
    ? defaults
    : replaceDefaults
      ? entries
      : [...entries, ...defaults]
  const seen = new Set()
  const directories = []
  for (const entry of ordered) {
    const directory = resolve(expandHome(entry.trim()))
    if (seen.has(directory)) continue
    seen.add(directory)
    directories.push(directory)
  }
  return directories.length > 0 ? directories : defaults
}

/** Expand the two supported tilde spellings against the OS home. */
function expandHome(value) {
  if (value === '~') return homedir()
  if (value.startsWith('~/') || value.startsWith('~\\')) return join(homedir(), value.slice(2))
  return value
}

/**
 * Read every configured directory and build the catalog.
 * Earlier directories win a trigger collision; files inside one directory are
 * visited in lexical order, so precedence is deterministic.
 * @param options - resolved options from {@link resolveOptions}.
 * @returns the catalog served to the browser half.
 */
export async function loadCatalog(options) {
  const snippets = []
  const warnings = []
  const directories = []
  const triggerOwners = new Map()

  directoryLoop:
  for (const [directoryIndex, directory] of options.directories.entries()) {
    const listed = await collectMarkdownFiles(directory, options, warnings)
    directories.push({ path: directory, exists: listed.exists, files: listed.files.length })
    for (const file of listed.files) {
      if (snippets.length >= options.maxSnippets) {
        warnings.push(`Snippet limit reached (${options.maxSnippets}); later files were skipped.`)
        break directoryLoop
      }
      const snippet = await readSnippet(file, directory, directoryIndex, options, warnings)
      if (snippet === undefined) continue
      const owner = triggerOwners.get(snippet.trigger)
      if (owner !== undefined) {
        warnings.push(`Trigger "${snippet.trigger}" in ${snippet.source} is already defined by ${owner}; skipped.`)
        continue
      }
      triggerOwners.set(snippet.trigger, snippet.source)
      const aliases = []
      for (const alias of snippet.aliases) {
        const aliasOwner = triggerOwners.get(alias)
        if (aliasOwner !== undefined) {
          warnings.push(`Alias "${alias}" in ${snippet.source} is already defined by ${aliasOwner}; dropped.`)
          continue
        }
        triggerOwners.set(alias, snippet.source)
        aliases.push(alias)
      }
      snippets.push({ ...snippet, aliases })
    }
  }

  snippets.sort((left, right) => left.order - right.order || left.trigger.localeCompare(right.trigger))
  return { version: 1, snippets, directories, warnings }
}

/**
 * Collect `*.md` files under one directory, bounded by depth and count.
 * @returns whether the directory exists and the files to parse.
 */
async function collectMarkdownFiles(directory, options, warnings) {
  const files = []
  let exists = false

  async function walk(current, depth) {
    let entries
    try {
      entries = await readdir(current, { withFileTypes: true })
    } catch (error) {
      if (error?.code === 'ENOENT') return
      warnings.push(`Cannot read ${current}: ${messageOf(error)}`)
      return
    }
    if (depth === 0) exists = true
    entries.sort((left, right) => left.name.localeCompare(right.name))
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue
      const full = join(current, entry.name)
      if (entry.isDirectory()) {
        if (depth < options.maxDepth) await walk(full, depth + 1)
        else warnings.push(`Skipped ${full}: deeper than ${options.maxDepth} directories.`)
      } else if (entry.isFile() && extname(entry.name).toLowerCase() === '.md') {
        files.push(full)
      }
    }
  }

  await walk(directory, 0)
  return { exists, files }
}

/** Stat, read, and parse one candidate file, recording skips as warnings. */
async function readSnippet(file, root, directoryIndex, options, warnings) {
  let info
  try {
    info = await stat(file)
  } catch (error) {
    warnings.push(`Cannot read ${file}: ${messageOf(error)}`)
    return undefined
  }
  if (!info.isFile()) return undefined
  if (info.size > options.maxFileBytes) {
    warnings.push(`${file} is ${info.size} bytes (limit ${options.maxFileBytes}); skipped.`)
    return undefined
  }

  let text
  try {
    text = await readFile(file, 'utf8')
  } catch (error) {
    warnings.push(`Cannot read ${file}: ${messageOf(error)}`)
    return undefined
  }

  const source = relative(root, file).split(sep).join('/')
  const parsed = parseSnippetMarkdown(text, basename(file, extname(file)))
  for (const warning of parsed.warnings) warnings.push(`${source}: ${warning}`)
  if (parsed.snippet === undefined) return undefined
  return {
    ...parsed.snippet,
    // Directory index + path keeps ids distinct when two roots hold the same
    // relative file name; clients still resolve a pick by its unique trigger.
    id: `${directoryIndex}:${source.replace(/\.md$/i, '')}`,
    source,
    bytes: Buffer.byteLength(parsed.snippet.body, 'utf8'),
  }
}

/**
 * Parse one snippet file into its metadata and body.
 * Exported for tests and for anyone reusing the format.
 * @param text - complete file text.
 * @param fallbackTrigger - filename stem used when frontmatter omits `trigger`.
 * @returns the snippet (when valid), the trigger is disabled, or only warnings.
 */
export function parseSnippetMarkdown(text, fallbackTrigger) {
  const warnings = []
  const parsed = parseFrontmatter(text)
  const data = parsed.data

  if (data.enabled === false || (typeof data.enabled === 'string' && data.enabled.toLowerCase() === 'false')) {
    return { warnings, disabled: true }
  }

  const trigger = normalizeTrigger(
    typeof data.trigger === 'string' && data.trigger.trim() !== '' ? data.trigger : fallbackTrigger,
  )
  if (trigger === '') {
    warnings.push('No usable trigger; use letters, digits, ".", "_" or "-".')
    return { warnings }
  }

  const body = trimBody(parsed.body)
  if (body === '') {
    warnings.push('Empty body; skipped.')
    return { warnings }
  }

  const aliases = uniqueTriggers(toList(data.aliases), trigger)
  const title = typeof data.title === 'string' && data.title.trim() !== ''
    ? data.title.trim()
    : titleCase(trigger)
  const description = typeof data.description === 'string' && data.description.trim() !== ''
    ? clip(data.description.trim(), 160)
    : defaultDescription(body, 160)
  const kind = typeof data.kind === 'string' && data.kind.trim() !== ''
    ? data.kind.trim().toLowerCase()
    : 'prompt'
  const tags = toList(data.tags)
    .map(tag => (typeof tag === 'string' ? tag.trim() : ''))
    .filter(tag => tag !== '')
    .slice(0, 20)
  const order = orderOf(data.order)

  return {
    warnings,
    snippet: { trigger, aliases, title, description, kind, tags, order, body },
  }
}

/**
 * Split YAML frontmatter from the Markdown body using a deliberately small
 * YAML subset: `key: scalar`, inline arrays, and block lists.
 * @param text - raw file text, optional BOM included.
 */
export function parseFrontmatter(text) {
  const normalized = String(text).replace(/^\uFEFF/, '')
  if (!normalized.startsWith('---')) return { data: {}, body: normalized }
  const match = /^---[ \t]*\r?\n(?:([\s\S]*?)\r?\n)?---[ \t]*(?:\r?\n|$)/.exec(normalized)
  if (match === null) return { data: {}, body: normalized }
  return { data: parseYamlSubset(match[1] ?? ''), body: normalized.slice(match[0].length) }
}

/** Parse the flat mapping subset used by snippet frontmatter. */
export function parseYamlSubset(raw) {
  const data = {}
  let listKey
  for (const sourceLine of String(raw).split(/\r?\n/)) {
    const line = sourceLine.replace(/\t/g, '  ').trim()
    if (line === '' || line.startsWith('#')) continue

    const item = /^-\s*(.*)$/.exec(line)
    if (item !== null && listKey !== undefined && Array.isArray(data[listKey])) {
      const value = scalarValue(item[1])
      if (value !== '') data[listKey].push(value)
      continue
    }

    const pair = /^([A-Za-z0-9_.-]+)\s*:\s*(.*)$/.exec(line)
    if (pair === null) {
      listKey = undefined
      continue
    }
    const [, key, rest] = pair
    if (rest === '') {
      data[key] = []
      listKey = key
      continue
    }
    listKey = undefined
    data[key] = valueOf(rest)
  }
  return data
}

/** Interpret one mapping value: inline array, quoted scalar, boolean, or text. */
function valueOf(raw) {
  const value = stripComment(raw).trim()
  if (value === '') return ''
  if (/^\[[\s\S]*\]$/.test(value)) return splitInlineArray(value.slice(1, -1))
  return scalarValue(value)
}

/** Interpret one scalar or list item. */
function scalarValue(raw) {
  let value = stripComment(raw).trim()
  const quoted = value.length >= 2
    && ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'")))
  if (quoted) value = value.slice(1, -1).replace(/\\(["'\\])/g, '$1')
  if (value === 'true') return true
  if (value === 'false') return false
  return value
}

/** Remove a trailing `# comment` that is not inside quotes. */
function stripComment(text) {
  let quote
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index]
    if (quote !== undefined) {
      if (character === quote && text[index - 1] !== '\\') quote = undefined
      continue
    }
    if (character === '"' || character === "'") {
      quote = character
      continue
    }
    if (character === '#' && (index === 0 || /\s/.test(text[index - 1]))) {
      return text.slice(0, index).trim()
    }
  }
  return text.trim()
}

/** Split `[a, "b, c"]` without breaking quoted commas. */
function splitInlineArray(text) {
  const values = []
  let quote
  let current = ''
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index]
    if (quote !== undefined) {
      current += character
      if (character === quote && text[index - 1] !== '\\') quote = undefined
      continue
    }
    if (character === '"' || character === "'") {
      quote = character
      current += character
      continue
    }
    if (character === ',') {
      const value = scalarValue(current)
      if (value !== '') values.push(value)
      current = ''
      continue
    }
    current += character
  }
  const last = scalarValue(current)
  if (last !== '') values.push(last)
  return values
}

/** Normalize one trigger spelling; returns '' when the spelling is unusable. */
export function normalizeTrigger(value) {
  if (typeof value !== 'string') return ''
  const normalized = value.trim().replace(/^\/+/, '').toLowerCase().replace(/\s+/g, '-')
  return TRIGGER_PATTERN.test(normalized) ? normalized : ''
}

/** Drop duplicate, empty, and primary-trigger-equal alias spellings. */
function uniqueTriggers(values, primary) {
  const result = []
  const seen = new Set([primary])
  for (const value of values) {
    const trigger = normalizeTrigger(value)
    if (trigger === '' || seen.has(trigger)) continue
    seen.add(trigger)
    result.push(trigger)
  }
  return result
}

/** Turn an array-or-scalar frontmatter value into a list. */
function toList(value) {
  if (Array.isArray(value)) return value
  if (typeof value === 'string' && value.trim() !== '') return [value.trim()]
  return []
}

/** Parse the optional display order; lower rows appear first in the menu. */
function orderOf(value) {
  const parsed = typeof value === 'number'
    ? value
    : typeof value === 'string' && /^-?\d+$/.test(value.trim())
      ? Number(value.trim())
      : 1000
  return Math.min(10_000, Math.max(0, Number.isFinite(parsed) ? Math.trunc(parsed) : 1000))
}

/** Human title for a trigger when frontmatter omits `title`. */
function titleCase(trigger) {
  return trigger
    .split(/[-_.]+/)
    .filter(part => part !== '')
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

/** First body line when frontmatter omits `description`. */
function defaultDescription(body, maximum) {
  const line = body
    .split(/\r?\n/)
    .map(entry => entry.trim())
    .find(entry => entry !== '' && !entry.startsWith('```'))
  if (line === undefined) return ''
  const plain = line.replace(/^#+\s*/, '').replace(/[*_`]+/g, '').trim()
  return clip(plain, maximum)
}

/** Clip text to a maximum length, marking the omission. */
function clip(text, maximum) {
  return text.length > maximum ? `${text.slice(0, maximum - 1).trimEnd()}…` : text
}

/** Strip BOM-free leading and trailing blank lines while keeping inner whitespace. */
function trimBody(body) {
  return String(body).replace(/^(?:[ \t]*\r?\n)+/, '').replace(/\s+$/, '')
}

/** Reusable cache: one scan at a time, served for `cacheTtlMs`. */
function createCatalogCache(options) {
  let value
  let at = -Infinity
  let pending

  return {
    async read() {
      if (value !== undefined && Date.now() - at < options.cacheTtlMs) return value
      if (pending !== undefined) return pending
      pending = loadCatalog(options)
        .then((catalog) => {
          value = catalog
          at = Date.now()
          return catalog
        })
        .catch((error) => {
          if (value !== undefined) return value
          throw error
        })
        .finally(() => {
          pending = undefined
        })
      return pending
    },
  }
}

/** Serve the catalog to owner peers only. */
async function serveCatalog(ctx, cache, request, response) {
  try {
    const admission = ctx.connection.admit(request)
    if ('rejection' in admission) {
      respond(response, admission.rejection, {
        error: admission.rejection === 401 ? 'unauthorized' : 'forbidden',
      })
      return
    }
    if (admission.peer.principal.kind !== 'owner') {
      respond(response, 403, { error: 'forbidden' })
      return
    }
    if (request.method !== 'GET') {
      response.setHeader('allow', 'GET')
      respond(response, 405, { error: 'method-not-allowed' })
      return
    }
    respond(response, 200, await cache.read())
  } catch (error) {
    respond(response, 500, { error: 'catalog-failed', message: messageOf(error) })
  }
}

/** Write one bounded JSON response without reusing a finished one. */
function respond(response, status, payload) {
  if (response.writableEnded === true || response.headersSent === true) return
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  })
  response.end(JSON.stringify(payload))
}

/** `/snippets` command text: loaded triggers, searched directories, warnings. */
function renderCommandText(catalog) {
  const lines = []
  if (catalog.snippets.length === 0) {
    lines.push('No snippets found yet.')
    lines.push('Add a Markdown file with frontmatter to one of the directories below.')
  } else {
    lines.push(`Snippets (${catalog.snippets.length}):`)
    for (const snippet of catalog.snippets) {
      const aliases = snippet.aliases.length > 0 ? ` (aliases: ${snippet.aliases.join(', ')})` : ''
      lines.push(`  /${snippet.trigger.padEnd(18)} ${snippet.title}${aliases}`)
    }
    lines.push('')
    lines.push('Type / and pick one from the Snippets group, or type /trigger then Space to insert it.')
    lines.push('Create more: add a Markdown file with frontmatter to a directory below.')
  }

  lines.push('')
  lines.push('Directories (first match wins):')
  for (const directory of catalog.directories) {
    lines.push(`- ${directory.path}${directory.exists ? '' : ' (missing)'}`)
  }

  if (catalog.warnings.length > 0) {
    lines.push('')
    lines.push('Warnings:')
    for (const warning of catalog.warnings.slice(0, 6)) lines.push(`- ${warning}`)
    if (catalog.warnings.length > 6) lines.push(`- … ${catalog.warnings.length - 6} more`)
  }

  const text = lines.join('\n')
  return text.length > MAX_COMMAND_TEXT ? `${text.slice(0, MAX_COMMAND_TEXT - 1)}…` : text
}

/** Short, safe error text for diagnostics. */
function messageOf(error) {
  const message = error instanceof Error ? error.message : String(error)
  return message.length > 200 ? `${message.slice(0, 199)}…` : message
}
