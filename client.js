/**
 * Browser half of the Snippets plugin.
 *
 * Registers one input-trigger source on the '/' trigger. The composer already
 * opens its trigger menu on '/'; this source adds a "Snippets" group whose
 * rows insert the snippet body into the draft. A typed '/trigger' followed by
 * Space or Enter expands the same way, so a snippet behaves like a short alias
 * for its prompt.
 *
 * The catalog is read from the Host half's `GET /snippets/catalog` endpoint,
 * cached briefly in the page, and refreshed on the next menu open after the
 * cache expires. Insertion never sends a message by itself.
 */

window.__ModuleLoader__.load({
  id: 'dsh-composer-snippets',
  factory() {
    /** Same-origin endpoint served by the Host half. */
    const CATALOG_PATH = '/snippets/catalog'
    /** Local cache window; the Host rescans when this expires. */
    const CACHE_MS = 1500
    /** Row bound for one menu open. */
    const MAX_ROWS = 50
    /** Catalog request bound; a slow or dead Host must not stall the menu. */
    const FETCH_TIMEOUT_MS = 4000
    /** Group title; the menu falls back to the registered name verbatim. */
    const GROUP_NAME = 'Snippets'
    /** Supported placeholders are expanded when the body is inserted. */
    const PLACEHOLDER = /\{\{(date|time|datetime|weekday)\}\}/g

    /** Last good catalog; an empty one keeps the menu usable before the first read. */
    let catalog = { snippets: [], directories: [], warnings: [] }
    /** 0 means "never fetched"; a future value delays the next retry after a failure. */
    let fetchedAt = 0
    let inflight = null
    /** True once one catalog read succeeded; clears ambiguity for unknown Enter tokens. */
    let catalogReady = false

    /**
     * Read the Host catalog, sharing one request between concurrent callers.
     * A failure keeps the previous catalog and retries in a few seconds.
     * @returns the current catalog (never rejects).
     */
    function readCatalog() {
      if (fetchedAt !== 0 && Date.now() - fetchedAt < CACHE_MS) return Promise.resolve(catalog)
      if (inflight !== null) return inflight

      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
      inflight = fetch(CATALOG_PATH, {
        headers: { accept: 'application/json' },
        signal: controller.signal,
      })
        .then(async (response) => {
          if (!response.ok) throw new Error(`catalog request failed: HTTP ${response.status}`)
          const payload = await response.json()
          if (Array.isArray(payload?.snippets)) {
            catalog = {
              snippets: payload.snippets.filter(hasBody),
              directories: Array.isArray(payload.directories) ? payload.directories : [],
              warnings: Array.isArray(payload.warnings) ? payload.warnings : [],
            }
            fetchedAt = Date.now()
            catalogReady = true
          }
          return catalog
        })
        .catch((error) => {
          // Keep the last good catalog; delay the retry instead of refetching per keystroke.
          fetchedAt = Date.now() + 1500
          console.warn('[snippets] catalog request failed; keeping the last loaded catalog.', error)
          return catalog
        })
        .finally(() => {
          clearTimeout(timer)
          inflight = null
        })
      return inflight
    }

    /** A row without a body cannot insert anything, so the menu never shows one. */
    function hasBody(snippet) {
      return snippet !== null
        && typeof snippet === 'object'
        && typeof snippet.trigger === 'string'
        && typeof snippet.body === 'string'
        && snippet.body !== ''
    }

    /** Insertion text for one snippet body, with supported placeholders resolved. */
    function expandBody(body) {
      const now = new Date()
      const pad = value => String(value).padStart(2, '0')
      const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
      const time = `${pad(now.getHours())}:${pad(now.getMinutes())}`
      const datetime = `${date} ${time}`
      let weekday = ''
      try {
        weekday = now.toLocaleDateString(undefined, { weekday: 'long' })
      } catch {
        weekday = ''
      }
      return body.replace(PLACEHOLDER, (match, name) => {
        if (name === 'date') return date
        if (name === 'time') return time
        if (name === 'datetime') return datetime
        return weekday === '' ? match : weekday
      })
    }

    /** Lowercase trigger spelling without a leading slash. */
    function normalizeName(value) {
      return typeof value === 'string' ? value.trim().replace(/^\/+/, '').toLowerCase() : ''
    }

    /** Look up a snippet by its primary trigger or one of its aliases. */
    function exactSnippet(token) {
      const name = normalizeName(token)
      if (name === '') return undefined
      return catalog.snippets.find(snippet =>
        snippet.trigger === name || (Array.isArray(snippet.aliases) && snippet.aliases.includes(name)))
    }

    /** Look up the snippet behind a picked menu row; the trigger is unique. */
    function pickedSnippet(candidate) {
      if (candidate === null || candidate === undefined) return undefined
      const byName = exactSnippet(candidate.name)
      if (byName !== undefined) return byName
      const value = typeof candidate.value === 'string' ? candidate.value : ''
      return value === '' ? undefined : catalog.snippets.find(snippet => snippet.id === value)
    }

    /** Case-insensitive match over the trigger, title, aliases, and tags. */
    function matches(snippet, query) {
      if (query === '') return true
      const values = [snippet.trigger, snippet.title]
      if (Array.isArray(snippet.aliases)) values.push(...snippet.aliases)
      if (Array.isArray(snippet.tags)) values.push(...snippet.tags)
      return values.some(value => typeof value === 'string' && value.toLowerCase().includes(query))
    }

    /** Exact trigger first, then prefix matches, then everything else. */
    function rank(snippet, query) {
      if (query === '') return 0
      const trigger = snippet.trigger.toLowerCase()
      if (trigger === query) return 0
      if (trigger.startsWith(query)) return 1
      return 2
    }

    /** Menu rows for one query, ordered by the snippet's `order` then by match quality. */
    function snippetRows(rawQuery) {
      const query = typeof rawQuery === 'string' ? rawQuery.trim().toLowerCase() : ''
      const matchesRows = catalog.snippets.filter(snippet => matches(snippet, query))
      matchesRows.sort((left, right) =>
        (left.order ?? 1000) - (right.order ?? 1000)
        || rank(left, query) - rank(right, query)
        || left.trigger.localeCompare(right.trigger))
      return matchesRows.slice(0, MAX_ROWS).map(snippet => ({
        name: snippet.trigger,
        label: snippet.title !== '' ? snippet.title : snippet.trigger,
        description: typeof snippet.description === 'string' ? snippet.description : '',
        value: snippet.id,
      }))
    }

    /** The one trigger source registered into the composer pipeline. */
    const source = {
      trigger: '/',
      name: GROUP_NAME,
      order: 20,
      showGroupTitle: true,
      warm() {
        void readCatalog()
      },
      candidates(_session, request) {
        return readCatalog().then(() => snippetRows(request?.query ?? ''))
      },
      onPick(pick) {
        const snippet = pickedSnippet(pick?.candidate)
        if (snippet === undefined) return undefined
        return { text: expandBody(snippet.body) }
      },
      matchSpace(_session, token) {
        const snippet = exactSnippet(token)
        return snippet === undefined ? undefined : { text: expandBody(snippet.body) }
      },
      async matchEnter(_session, line) {
        const trimmed = String(line ?? '').trim()
        if (!trimmed.startsWith('/')) return undefined
        const rest = trimmed.slice(1)
        if (rest === '' || /\s/.test(rest)) return undefined
        await readCatalog()
        const snippet = exactSnippet(rest)
        if (snippet !== undefined) {
          // The installed submit machine applies only a command claim from an
          // Enter adjudication; a plain text outcome would be dropped. Refuse
          // loudly instead of silently sending the literal trigger as a message.
          throw new Error(
            `"${trimmed}" is a snippet. Pick it from the Snippets menu, or type ${trimmed} and press Space to insert it.`,
          )
        }
        if (!catalogReady) {
          // Without a catalog an unknown token cannot be classified; keeping
          // the draft is safer than sending a possible snippet trigger.
          throw new Error(
            `The snippet catalog is unavailable, so ${trimmed} was not sent. Check the Host connection and try again.`,
          )
        }
        return undefined
      },
    }

    return {
      inject: [],
      apply(ctx) {
        // The trigger service is owned by the shipped input-trigger plugin.
        // Waiting through ctx.inject keeps this plugin harmless in a client
        // build that does not mount the composer pipeline.
        ctx.inject(['inputTriggers'], (scope) => {
          scope.effect(() => scope.inputTriggers.registerSource(source))
        })
      },
    }
  },
})
