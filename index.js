/**
 * Host half of the Snippets plugin.
 *
 * Scans Markdown snippet files from one or more directories and serves the
 * parsed catalog to the browser half over one same-origin endpoint
 * (`GET /snippets/catalog`). The browser half registers a '/' input-trigger
 * source that inserts a snippet body into the composer, and a Snippets panel
 * that creates and edits the files. This half owns file reading, frontmatter
 * parsing, the trigger namespace, and the two write endpoints (`/snippets/save`
 * and `/snippets/delete`), which only rewrite files under the write directory.
 *
 * A `/snippets` human command lists the loaded triggers so the directory can
 * be checked without leaving the composer.
 */

import { randomUUID } from 'node:crypto'
import { lstat, mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Loader row name. */
export const name = 'composer-snippets'

/** Host services owned by the web composition. */
export const inject = ['connection', 'webServer', 'commands']

/** Same-origin catalog endpoint read by the browser half. */
const CATALOG_PATH = '/snippets/catalog'
/** Create or update one snippet; POST with a JSON body. */
const SAVE_PATH = '/snippets/save'
/** Delete one snippet; POST with a JSON body carrying its id. */
const DELETE_PATH = '/snippets/delete'
/** Hard cap for one write request body, independent of the per-file limit. */
const MAX_REQUEST_BYTES = 2 * 1024 * 1024
/** Frontmatter keys the manager owns; any other key is preserved on save. */
const MANAGED_FIELDS = new Set(['trigger', 'title', 'description', 'kind', 'tags', 'aliases', 'order', 'enabled'])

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

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: SAVE_PATH,
    handler: (request, response) => serveWrite(ctx, cache, request, response, 'save'),
  }), 'snippets: save route')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: DELETE_PATH,
    handler: (request, response) => serveWrite(ctx, cache, request, response, 'delete'),
  }), 'snippets: delete route')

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
  const directories = resolveSnippetDirectories(source)
  return {
    directories,
    writeDirectory: resolveWriteDirectory(source, directories),
    maxFileBytes: integer(source.maxFileBytes, 512, 1024 * 1024, LIMITS.maxFileBytes),
    maxSnippets: integer(source.maxSnippets, 1, 5000, LIMITS.maxSnippets),
    cacheTtlMs: integer(source.cacheTtlMs, 0, 60_000, LIMITS.cacheTtlMs),
    maxDepth: LIMITS.maxDepth,
    descriptionChars: LIMITS.descriptionChars,
  }
}

/**
 * Resolve the directory new and edited snippets are written to.
 * An explicit `writeDirectory` wins. Otherwise the personal snippets directory
 * is used when it is scanned, and the first scanned directory is the fallback,
 * so a save always lands somewhere the catalog reads.
 * @param config - raw row config, possibly undefined.
 * @param directories - scanned directories, highest precedence first.
 * @returns an absolute directory path.
 */
export function resolveWriteDirectory(config, directories) {
  const configured = config?.writeDirectory
  if (typeof configured === 'string' && configured.trim() !== '') {
    return resolve(expandHome(configured.trim()))
  }
  const personal = join(resolveDshHome(), 'snippets')
  const listed = Array.isArray(directories) ? directories : []
  if (listed.some(entry => samePath(entry, personal))) return personal
  return listed.length > 0 ? resolve(listed[0]) : personal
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
  // Only files under this directory index can be rewritten or deleted.
  const writeIndex = options.directories.findIndex(directory => samePath(directory, options.writeDirectory))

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
      // Carry the folder so the panel can say where a read-only snippet
      // actually lives; `source` alone is only the file name inside it.
      snippets.push({
        ...snippet,
        aliases,
        writable: directoryIndex === writeIndex,
        folder: directory,
      })
    }
  }

  snippets.sort((left, right) => left.order - right.order || left.trigger.localeCompare(right.trigger))
  return {
    version: 1,
    snippets,
    directories,
    warnings,
    writeDirectory: options.writeDirectory,
    writable: writeIndex >= 0,
  }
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
    // Directory index + relative path keeps ids distinct when two roots hold
    // the same file name; clients still resolve a pick by its unique trigger.
    // The extension stays in the id: stripping it would fold "NOTES.MD" and
    // "NOTES.md" onto one id and rebuild the wrong name on a case-sensitive
    // filesystem, and "a.md.md" onto the id that names "a.md".
    id: `${directoryIndex}:${source}`,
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

/** A refused write, carrying the HTTP status and a stable error code. */
class SnippetWriteError extends Error {
  constructor(status, code, message) {
    super(message)
    this.name = 'SnippetWriteError'
    this.status = status
    this.code = code
  }
}

/** Build one {@link SnippetWriteError}. */
function writeError(status, code, message) {
  return new SnippetWriteError(status, code, message)
}

/** True when two paths name the same place after resolution. */
function samePath(left, right) {
  return resolve(left) === resolve(right)
}

/** True when `child` is `parent` or lives below it. */
function isInside(parent, child) {
  const base = resolve(parent)
  const target = resolve(child)
  if (target === base) return true
  const prefix = base.endsWith(sep) ? base : `${base}${sep}`
  return target.startsWith(prefix)
}

/**
 * Resolve a catalog id (`<directory index>:<relative path>`) to the file it
 * came from. Ids are client-visible, so the path is rebuilt from a scanned
 * directory and rejected unless it stays inside that directory. The relative
 * path keeps its real spelling; an older extension-less id still resolves by
 * appending `.md`, though the catalog no longer produces one.
 * @returns `{ file, directory }`, or undefined for an unusable id.
 */
export function resolveSnippetFile(options, id) {
  if (typeof id !== 'string') return undefined
  const separator = id.indexOf(':')
  if (separator <= 0) return undefined
  const index = Number(id.slice(0, separator))
  const source = id.slice(separator + 1)
  if (!Number.isInteger(index) || index < 0 || index >= options.directories.length) return undefined
  if (source === '' || source.startsWith('/') || source.includes('\\')) return undefined
  const segments = source.split('/')
  if (segments.some(segment => segment === '' || segment === '.' || segment === '..')) return undefined
  const directory = resolve(options.directories[index])
  const withExtension = source.toLowerCase().endsWith('.md') ? source : `${source}.md`
  const file = resolve(directory, withExtension)
  if (!isInside(directory, file)) return undefined
  return { file, directory }
}

/** The catalog id a written file will have after the next scan. */
function idOfFile(options, file) {
  const target = resolve(file)
  const index = options.directories.findIndex(directory => isInside(directory, target))
  if (index < 0) return undefined
  const source = relative(resolve(options.directories[index]), target).split(sep).join('/')
  return `${index}:${source}`
}

/**
 * Create or rewrite one snippet under the write directory.
 * The file name follows the trigger on creation; updates keep their file and
 * change the frontmatter instead, so a trigger rename never breaks an id.
 * Unknown frontmatter keys already in the file are preserved.
 * @param options - resolved options from {@link resolveOptions}.
 * @param input - form payload from the browser half.
 * @returns the new catalog and the saved snippet's id.
 */
export async function saveSnippet(options, input) {
  const payload = input !== null && typeof input === 'object' ? input : {}
  const body = trimBody(typeof payload.body === 'string' ? payload.body : '')
  if (body === '') throw writeError(400, 'empty-body', 'A snippet needs a body.')
  if (Buffer.byteLength(body, 'utf8') > options.maxFileBytes) {
    throw writeError(413, 'too-large', `The body is larger than ${options.maxFileBytes} bytes.`)
  }
  const trigger = normalizeTrigger(payload.trigger)
  if (trigger === '') {
    throw writeError(400, 'invalid-trigger', 'Use a trigger of letters, digits, ".", "_" or "-", starting with a letter or digit.')
  }

  const catalog = await loadCatalog(options)
  const requestedId = typeof payload.id === 'string' && payload.id !== '' ? payload.id : undefined
  const current = requestedId === undefined
    ? undefined
    : catalog.snippets.find(snippet => snippet.id === requestedId)
  if (requestedId !== undefined && current === undefined) {
    throw writeError(404, 'not-found', `No snippet with id "${requestedId}".`)
  }
  if (current !== undefined && current.writable !== true) {
    throw writeError(409, 'read-only', `"${current.source}" lives outside ${options.writeDirectory}; duplicate it instead of editing it.`)
  }
  if (catalog.writable !== true) {
    throw writeError(409, 'read-only', `${options.writeDirectory} is not scanned; add it to "directories" or set "writeDirectory".`)
  }

  const target = current === undefined ? undefined : resolveSnippetFile(options, current.id)
  if (current !== undefined && target === undefined) {
    throw writeError(400, 'invalid-id', `Cannot resolve "${current.id}" to a file.`)
  }

  const aliases = normalizeList(payload.aliases, normalizeTrigger, 10)
    .filter(alias => alias !== trigger)
  const entry = {
    trigger,
    aliases,
    title: textField(payload.title, titleCase(trigger), 120),
    description: textField(payload.description, '', 160),
    kind: textField(payload.kind, current?.kind ?? 'prompt', 32).toLowerCase(),
    tags: normalizeList(payload.tags, tag => tag.trim().toLowerCase().slice(0, 24), 20),
    // The panel has no kind or order control: it echoes the values it loaded,
    // and an omitted field keeps the file's value instead of resetting it.
    order: payload.order === undefined && current !== undefined ? current.order : orderOf(payload.order),
    body,
  }

  const conflicts = findTriggerConflicts(catalog, entry, current?.id)
  if (conflicts.length > 0) {
    throw writeError(409, 'duplicate', `Already used by another snippet: ${conflicts.join(', ')}.`)
  }

  const file = target?.file ?? join(options.writeDirectory, `${trigger}.md`)
  const preserved = current === undefined ? [] : await readPreservedLines(file)
  const text = serializeSnippet(entry, preserved)
  if (Buffer.byteLength(text, 'utf8') > options.maxFileBytes) {
    throw writeError(413, 'too-large', `The file would be larger than ${options.maxFileBytes} bytes.`)
  }

  if (current === undefined) {
    if (await pathExists(file)) throw writeError(409, 'exists', `${file} already exists.`)
  } else {
    const info = await lstat(file).catch(() => undefined)
    if (info === undefined) throw writeError(404, 'not-found', `${file} disappeared; reload the list.`)
    if (info.isSymbolicLink()) throw writeError(409, 'symlink', `${file} is a symbolic link; refusing to overwrite it.`)
    if (!info.isFile()) throw writeError(409, 'not-a-file', `${file} is not a regular file.`)
  }

  await mkdir(dirname(file), { recursive: true })
  // The temporary name must be unique per request, not per millisecond: two
  // saves of one file inside the same tick would otherwise share it and the
  // later rename would fail with ENOENT after replacing the file.
  const temporary = `${file}.tmp-${process.pid}-${randomUUID()}`
  try {
    await writeFile(temporary, text, { encoding: 'utf8', mode: 0o600 })
    await rename(temporary, file)
  } catch (error) {
    await rm(temporary, { force: true }).catch(() => {})
    throw error
  }

  return { id: idOfFile(options, file), catalog: await loadCatalog(options) }
}

/**
 * Delete one snippet file from the write directory.
 * @returns the catalog after the deletion.
 */
export async function deleteSnippet(options, id) {
  const target = resolveSnippetFile(options, id)
  if (target === undefined) throw writeError(400, 'invalid-id', 'Unknown snippet id.')
  const catalog = await loadCatalog(options)
  const snippet = catalog.snippets.find(entry => entry.id === id)
  if (snippet === undefined) throw writeError(404, 'not-found', `No snippet with id "${id}".`)
  if (snippet.writable !== true) {
    throw writeError(409, 'read-only', `"${snippet.source}" lives outside ${options.writeDirectory}.`)
  }
  const info = await lstat(target.file).catch(() => undefined)
  if (info === undefined) throw writeError(404, 'not-found', `${target.file} disappeared.`)
  if (info.isSymbolicLink()) throw writeError(409, 'symlink', `${target.file} is a symbolic link; refusing to delete it.`)
  if (!info.isFile()) throw writeError(409, 'not-a-file', `${target.file} is not a regular file.`)
  await rm(target.file)
  return { catalog: await loadCatalog(options) }
}

/** Serialize one snippet as Markdown with the plugin's frontmatter. */
export function serializeSnippet(entry, preserved = []) {
  const lines = ['---']
  if (entry.title !== '') lines.push(`title: ${yamlValue(entry.title)}`)
  if (entry.description !== '') lines.push(`description: ${yamlValue(entry.description)}`)
  if (entry.kind !== '' && entry.kind !== 'prompt') lines.push(`kind: ${yamlValue(entry.kind)}`)
  if (entry.tags.length > 0) lines.push(`tags: ${inlineList(entry.tags)}`)
  if (entry.aliases.length > 0) lines.push(`aliases: ${inlineList(entry.aliases)}`)
  lines.push(`trigger: ${yamlValue(entry.trigger)}`)
  if (entry.order !== 1000) lines.push(`order: ${entry.order}`)
  for (const line of preserved) lines.push(line)
  lines.push('---', '')
  return `${lines.join('\n')}\n${entry.body}\n`
}

/** One value inside an inline list. */
function inlineList(values) {
  return `[${values.map(yamlValue).join(', ')}]`
}

/** Quote a scalar only when the plain form could be misread. */
function yamlValue(value) {
  // A frontmatter scalar is one line, so control characters collapse to spaces.
  // eslint-disable-next-line no-control-regex -- control characters are what is stripped
  const text = String(value).replace(/[\u0000-\u001f]+/g, ' ').trim()
  if (/^[A-Za-z0-9][A-Za-z0-9 ._/-]*$/.test(text) && text !== 'true' && text !== 'false') return text
  return JSON.stringify(text)
}

/**
 * Keep the keys this plugin does not manage so a rewrite is not destructive.
 * A top-level `key:` starts a block; every following indented line and every
 * `- item` continues it, so a block scalar or a nested mapping is kept whole
 * instead of leaving its header behind without its value.
 */
async function readPreservedLines(file) {
  let text
  try {
    text = await readFile(file, 'utf8')
  } catch {
    return []
  }
  const normalized = text.replace(/^\uFEFF/, '')
  if (!normalized.startsWith('---')) return []
  const match = /^---[ \t]*\r?\n(?:([\s\S]*?)\r?\n)?---[ \t]*(?:\r?\n|$)/.exec(normalized)
  if (match === null) return []
  const preserved = []
  let keepContinuations = false
  for (const line of (match[1] ?? '').split(/\r?\n/)) {
    if (line.trim() === '') continue
    const key = topLevelKeyOf(line)
    if (key !== undefined) {
      keepContinuations = !MANAGED_FIELDS.has(key)
      if (keepContinuations) preserved.push(line)
      continue
    }
    // An indented value or a `-` item belongs to the top-level key above it.
    if (keepContinuations) preserved.push(line)
  }
  return preserved
}

/** The key of an unindented `key:` line; undefined for a continuation line. */
function topLevelKeyOf(line) {
  if (line !== line.trimStart()) return undefined
  const pair = /^([A-Za-z0-9_.-]+)\s*:\s*(.*)$/.exec(line)
  return pair === null ? undefined : pair[1]
}

/** One metadata field: single line, trimmed, clipped, with a fallback. */
function textField(value, fallback, maximum) {
  if (typeof value !== 'string') return fallback
  // eslint-disable-next-line no-control-regex -- control characters are what is stripped
  const text = value.replace(/[\u0000-\u001f]+/g, ' ').trim()
  return text === '' ? fallback : clip(text, maximum)
}

/** Normalize an array-or-comma-list field, dropping empties and duplicates. */
function normalizeList(value, normalize, maximum) {
  const values = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(',')
      : []
  const result = []
  const seen = new Set()
  for (const item of values) {
    const normalized = normalize(typeof item === 'string' ? item : '')
    if (normalized === '' || seen.has(normalized)) continue
    seen.add(normalized)
    result.push(normalized)
    if (result.length >= maximum) break
  }
  return result
}

/** Trigger and alias spellings already claimed by another snippet. */
function findTriggerConflicts(catalog, entry, selfId) {
  const owners = new Map()
  for (const snippet of catalog.snippets) {
    if (snippet.id === selfId) continue
    for (const name of [snippet.trigger, ...snippet.aliases]) owners.set(name, snippet.trigger)
  }
  return [entry.trigger, ...entry.aliases].filter(name => owners.has(name))
}

/** True when a path exists, whatever its type. */
async function pathExists(file) {
  try {
    await lstat(file)
    return true
  } catch {
    return false
  }
}

/** Read one bounded JSON request body. */
async function readJsonBody(request, limit) {
  if (request === null || typeof request !== 'object' || typeof request[Symbol.asyncIterator] !== 'function') {
    throw writeError(400, 'invalid-request', 'The request has no readable body.')
  }
  const chunks = []
  let size = 0
  for await (const chunk of request) {
    size += chunk.length
    if (size > limit) throw writeError(413, 'too-large', `The request body exceeds ${limit} bytes.`)
    chunks.push(chunk)
  }
  if (size === 0) throw writeError(400, 'invalid-json', 'The request body is empty.')
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw writeError(400, 'invalid-json', 'The request body is not valid JSON.')
  }
}

/** Reusable cache: one scan at a time, served for `cacheTtlMs`. */
function createCatalogCache(options) {
  let value
  let at = -Infinity
  let pending
  // Bumped by a write so a scan that started earlier cannot repopulate the
  // cache with pre-write content.
  let generation = 0

  return {
    options,
    /** Drop the cached scan so the next read reflects a write. */
    clear() {
      generation += 1
      value = undefined
      at = -Infinity
    },
    async read() {
      if (value !== undefined && Date.now() - at < options.cacheTtlMs) return value
      if (pending !== undefined) return pending
      const started = generation
      pending = loadCatalog(options)
        .then((catalog) => {
          if (started === generation) {
            value = catalog
            at = Date.now()
          }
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

/** Serve one write request (save or delete) to owner peers only. */
async function serveWrite(ctx, cache, request, response, action) {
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
    if (request.method !== 'POST') {
      response.setHeader('allow', 'POST')
      respond(response, 405, { error: 'method-not-allowed' })
      return
    }
    const payload = await readJsonBody(request, MAX_REQUEST_BYTES)
    const result = action === 'delete'
      ? await deleteSnippet(cache.options, payload?.id)
      : await saveSnippet(cache.options, payload)
    cache.clear()
    respond(response, 200, { ok: true, ...result })
  } catch (error) {
    if (error instanceof SnippetWriteError) {
      respond(response, error.status, { error: error.code, message: error.message })
      return
    }
    respond(response, 500, { error: 'write-failed', message: messageOf(error) })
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
    lines.push('Manage them in the sidebar: open Snippets to create, edit, duplicate, or delete.')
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
