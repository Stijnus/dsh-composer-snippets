/**
 * Browser half of the Snippets plugin.
 *
 * Registers one input-trigger source on the '/' trigger. The composer already
 * opens its trigger menu on '/'; this source adds a "Snippets" group whose
 * rows insert the snippet body into the draft. A typed '/trigger' followed by
 * Space or Enter expands the same way, so a snippet behaves like a short alias
 * for its prompt.
 *
 * It also registers a global "Snippets" panel in the sidebar and its page in
 * the keyed `main` slot. The page lists the catalog, and creates, edits,
 * duplicates, and deletes snippet files through the Host's write endpoints.
 * Only snippets under the Host's write directory are editable; the rest offer
 * a duplicate instead.
 *
 * The catalog is read from the Host half's `GET /snippets/catalog` endpoint,
 * cached briefly in the page, and refreshed on the next menu open after the
 * cache expires. Insertion never sends a message by itself.
 */

window.__ModuleLoader__.load({
  id: 'dsh-composer-snippets',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useEffect, useMemo, useRef, useState, useSyncExternalStore } = React

    /** Same-origin endpoints served by the Host half. */
    const CATALOG_PATH = '/snippets/catalog'
    const SAVE_PATH = '/snippets/save'
    const DELETE_PATH = '/snippets/delete'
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
    /** Locale namespace for the panel and its sidebar entry. */
    const NS = 'composer-snippets'

    /** Copy for the panel; the locale service overrides these when registered. */
    const DICTIONARIES = {
      en: {
        panel: 'Snippets',
        title: 'Snippets',
        eyebrow: 'PROMPT LIBRARY',
        headlineLead: 'Snippets you',
        headlineAccent: 'reuse',
        groupCommands: 'COMMANDS',
        groupPrompts: 'PROMPTS',
        groupExamples: 'EXAMPLES',
        groupOther: 'OTHER',
        kindCommand: 'COMMAND',
        kindPrompt: 'PROMPT',
        kindExample: 'EXAMPLE',
        kindOther: 'OTHER',
        subtitle: '{count} snippets · files live in {dir}',
        newSnippet: 'New snippet',
        reload: 'Reload',
        search: 'Search snippets',
        emptyTitle: 'No snippet selected',
        emptyBody: 'Pick a snippet from the list, or create one. Insert any snippet in the composer by typing / and choosing it.',
        emptyList: 'No snippets loaded yet. Create one to get started.',
        emptyFilter: 'No snippet matches that search.',
        readOnlyBadge: 'Read-only',
        readOnlyTitle: 'Not in your snippets folder',
        readOnlyBody: 'This snippet lives in {folder}. Duplicate it to keep an editable copy in {dir}.',
        readOnlyHint: 'This snippet is read-only — duplicate it to keep your edits.',
        duplicate: 'Duplicate',
        save: 'Save',
        saveShortcut: 'Save (⌘S / Ctrl+S)',
        saving: 'Saving…',
        saved: 'Saved to {file}',
        saveError: 'Could not save: {message}',
        deleteError: 'Could not delete: {message}',
        duplicated: 'Duplicated — review the copy, then save it.',
        deleted: 'Deleted /{trigger}',
        delete: 'Delete',
        deleteConfirm: 'Delete /{trigger}?',
        deleteYes: 'Delete',
        deleteNo: 'Keep',
        unsaved: 'Unsaved changes',
        discardPrompt: 'Discard unsaved changes to /{trigger}?',
        discard: 'Discard',
        keepEditing: 'Keep editing',
        fieldTrigger: 'Trigger',
        fieldTriggerHint: 'Typed after / — starts with a letter or digit',
        fieldTitle: 'Title',
        fieldDescription: 'Description',
        fieldAliases: 'Aliases',
        fieldAliasesHint: 'Comma separated; expand like the trigger',
        fieldTags: 'Tags',
        fieldTagsHint: 'Comma separated, used by search',
        fieldBody: 'Body',
        fieldBodyHint: 'Inserted as plain text. {{date}}, {{time}}, {{datetime}}, {{weekday}} fill in on insert.',
        bodyRequired: 'Give the snippet a body before saving.',
        invalidTrigger: 'Start with a letter or digit, then letters, digits, ".", "_" or "-".',
        loadErrorTitle: 'Could not load snippets',
        loadErrorBody: 'The snippets endpoint did not answer. Retry, and restart DeepSeek Harness if the plugin was just updated.',
        retry: 'Retry',
        warnings: '{count} file warnings',
        loading: 'Loading snippets…',
        readOnlySave: 'Saving is off because {dir} is not scanned.',
      },
      zh: {
        panel: '快捷片段',
        title: '快捷片段',
        eyebrow: '提示词库',
        headlineLead: '随手复用的',
        headlineAccent: '片段',
        groupCommands: '命令',
        groupPrompts: '提示词',
        groupExamples: '示例',
        groupOther: '其他',
        kindCommand: '命令',
        kindPrompt: '提示词',
        kindExample: '示例',
        kindOther: '其他',
        subtitle: '{count} 个片段 · 文件位于 {dir}',
        newSnippet: '新建片段',
        reload: '刷新',
        search: '搜索片段',
        emptyTitle: '未选择片段',
        emptyBody: '在左侧选择一个片段，或新建一个。在输入框输入 / 并选择片段即可插入。',
        emptyList: '还没有载入片段。新建一个开始使用。',
        emptyFilter: '没有匹配的片段。',
        readOnlyBadge: '只读',
        readOnlyTitle: '不在你的片段目录中',
        readOnlyBody: '该片段位于 {folder}。可复制一份到 {dir} 后编辑。',
        readOnlyHint: '该片段为只读——复制一份后再保存修改。',
        duplicate: '复制一份',
        save: '保存',
        saveShortcut: '保存（⌘S / Ctrl+S）',
        saving: '保存中…',
        saved: '已保存到 {file}',
        saveError: '保存失败：{message}',
        deleteError: '删除失败：{message}',
        duplicated: '已复制——检查副本后保存。',
        deleted: '已删除 /{trigger}',
        delete: '删除',
        deleteConfirm: '删除 /{trigger}？',
        deleteYes: '删除',
        deleteNo: '保留',
        unsaved: '有未保存的修改',
        discardPrompt: '放弃 /{trigger} 的修改？',
        discard: '放弃',
        keepEditing: '继续编辑',
        fieldTrigger: '触发词',
        fieldTriggerHint: '在 / 后输入——以字母或数字开头',
        fieldTitle: '标题',
        fieldDescription: '描述',
        fieldAliases: '别名',
        fieldAliasesHint: '用逗号分隔，像触发词一样展开',
        fieldTags: '标签',
        fieldTagsHint: '用逗号分隔，用于搜索',
        fieldBody: '正文',
        fieldBodyHint: '以纯文本插入。插入时展开 {{date}}、{{time}}、{{datetime}}、{{weekday}}。',
        bodyRequired: '保存前请填写正文。',
        invalidTrigger: '以字母或数字开头，之后可用字母、数字、点、横线、下划线。',
        loadErrorTitle: '无法载入片段',
        loadErrorBody: '片段端点没有响应。请重试；若刚更新插件，请重启 DeepSeek Harness。',
        retry: '重试',
        warnings: '{count} 条文件警告',
        loading: '正在载入片段…',
        readOnlySave: '未启用保存：{dir} 未被扫描。',
      },
    }

    /** Last good catalog; an empty one keeps the menu usable before the first read. */
    let catalog = {
      snippets: [],
      directories: [],
      warnings: [],
      writeDirectory: '',
      writable: false,
    }
    /** 0 means "never fetched"; a future value delays the next retry after a failure. */
    let fetchedAt = 0
    let inflight = null
    /** True once one catalog read succeeded; clears ambiguity for unknown Enter tokens. */
    let catalogReady = false
    /** True when the last catalog read failed; the page offers a retry. */
    let catalogError = false
    /** Store revision for the panel's `useSyncExternalStore` subscription. */
    let revision = 0
    const listeners = new Set()

    /** Replace the catalog and wake every mounted reader. */
    function applyCatalog(payload) {
      if (payload === null || typeof payload !== 'object' || !Array.isArray(payload.snippets)) return
      catalog = {
        snippets: payload.snippets.filter(hasBody),
        directories: Array.isArray(payload.directories) ? payload.directories : [],
        warnings: Array.isArray(payload.warnings) ? payload.warnings : [],
        writeDirectory: typeof payload.writeDirectory === 'string' ? payload.writeDirectory : '',
        writable: payload.writable === true,
      }
      fetchedAt = Date.now()
      catalogReady = true
      catalogError = false
      revision += 1
      for (const listener of listeners) listener()
    }

    /** Read the Host catalog, sharing one request between concurrent callers. */
    function readCatalog(force = false) {
      if (force) fetchedAt = 0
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
          applyCatalog(await response.json())
          return catalog
        })
        .catch((error) => {
          // Keep the last good catalog; delay the retry instead of refetching per keystroke.
          fetchedAt = Date.now() + 1500
          catalogError = true
          revision += 1
          for (const listener of listeners) listener()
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
      const matched = catalog.snippets.filter(snippet => matches(snippet, query))
      matched.sort((left, right) =>
        (left.order ?? 1000) - (right.order ?? 1000)
        || rank(left, query) - rank(right, query)
        || left.trigger.localeCompare(right.trigger))
      return matched.slice(0, MAX_ROWS).map(snippet => ({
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
      async matchEnter(_session, line, signal) {
        const trimmed = String(line ?? '').trim()
        if (signal?.aborted || !trimmed.startsWith('/')) return undefined
        const rest = trimmed.slice(1)
        if (rest === '' || /\s/.test(rest)) return undefined
        // A cold catalog must not delay or block an ordinary submission: with
        // no catalog, nothing can be classified as a snippet, so let the
        // normal message path handle the line.
        if (!catalogReady) return undefined
        const snippet = exactSnippet(rest)
        if (snippet === undefined) return undefined
        // The installed submit machine applies only a command claim from an
        // Enter adjudication; a plain text outcome would be dropped. Refuse
        // loudly instead of silently sending the literal trigger as a message.
        throw new Error(
          `"${trimmed}" is a snippet. Pick it from the Snippets menu, or type ${trimmed} and press Space to insert it.`,
        )
      },
    }

    // -------------------------------------------------------------------------
    // Panel helpers
    // -------------------------------------------------------------------------

    /** Fill `{name}` placeholders without depending on locale interpolation. */
    function fill(template, vars) {
      return String(template).replace(/\{(\w+)\}/g, (match, key) =>
        vars !== undefined && vars[key] !== undefined ? String(vars[key]) : match)
    }

    /** Prefer the slot's locale translator, then the built-in English copy. */
    function translatorFor(props) {
      const bound = typeof props?.t === 'function' ? props.t : undefined
      return (key, vars) => {
        const text = bound !== undefined ? bound(key, vars) : (DICTIONARIES.en[key] ?? key)
        return typeof text === 'string' ? fill(text, vars) : key
      }
    }

    /** Shorten a directory without hiding which one it is or starting mid-word. */
    function shortPath(path) {
      if (typeof path !== 'string' || path === '') return ''
      if (/(^|[\\/])\.dsh[\\/]snippets$/.test(path)) return '~/.dsh/snippets'
      if (path.length <= 52) return path
      // Cut at a separator: a raw slice would show "…b/Deepseek Plugins/…".
      const tail = path.slice(-49)
      const cut = tail.search(/[\\/]/)
      const visible = cut >= 0 && cut < tail.length - 1 ? tail.slice(cut + 1) : tail
      return `…/${visible}`
    }

    /** Tags of one catalog row, already trimmed by the Host. */
    function tagsOf(snippet) {
      if (!Array.isArray(snippet.tags)) return []
      return snippet.tags.filter(tag => typeof tag === 'string' && tag !== '')
    }

    /** The editable form of one catalog entry. */
    function draftFrom(snippet) {
      return {
        id: snippet.id,
        trigger: snippet.trigger ?? '',
        title: snippet.title ?? '',
        description: snippet.description ?? '',
        aliases: Array.isArray(snippet.aliases) ? snippet.aliases.join(', ') : '',
        tags: Array.isArray(snippet.tags) ? snippet.tags.join(', ') : '',
        body: snippet.body ?? '',
        // Carried, never edited: the Host keeps these when they are omitted, and
        // a copy must keep them instead of falling back to prompt/1000.
        kind: typeof snippet.kind === 'string' && snippet.kind !== '' ? snippet.kind : 'prompt',
        order: typeof snippet.order === 'number' ? snippet.order : 1000,
        writable: snippet.writable === true,
        source: snippet.source ?? '',
        folder: typeof snippet.folder === 'string' ? snippet.folder : '',
      }
    }

    /** A blank draft for a snippet that does not exist yet. */
    function blankDraft() {
      return {
        id: null,
        trigger: '',
        title: '',
        description: '',
        aliases: '',
        tags: '',
        body: '',
        kind: 'prompt',
        order: 1000,
        writable: true,
        source: '',
        folder: '',
      }
    }

    /**
     * Drafts outlive one mount: switching sidebar sections unmounts the page,
     * and returning to it should not silently drop unsaved edits.
     */
    let panelMemory = { selectedId: null, draft: null, baseline: null }

    /** Field-by-field comparison used for the unsaved-changes guard. */
    function draftKey(draft) {
      return [
        draft.id,
        draft.trigger,
        draft.title,
        draft.description,
        draft.aliases,
        draft.tags,
        draft.body,
      ].join('\u0000')
    }

    /** Snippets matching the panel search, in catalog order. */
    function filterSnippets(snippets, query) {
      const needle = query.trim().toLowerCase()
      if (needle === '') return snippets
      return snippets.filter(snippet => matches(snippet, needle))
    }

    /** Kinds in display order; an unknown kind joins the trailing group. */
    const KIND_ORDER = ['command', 'prompt', 'example', 'other']
    const KIND_TAG = {
      command: 'kindCommand',
      prompt: 'kindPrompt',
      example: 'kindExample',
      other: 'kindOther',
    }

    /** One bucket per snippet: a known kind, or `other`. */
    function kindOf(snippet) {
      const raw = typeof snippet.kind === 'string' ? snippet.kind.trim().toLowerCase() : ''
      return KIND_ORDER.includes(raw) ? raw : 'other'
    }

    // -------------------------------------------------------------------------
    // Icons (decorative inline SVG)
    // -------------------------------------------------------------------------

    function SnippetsIcon(props) {
      const size = typeof props.size === 'number' && props.size > 0 ? props.size : 18
      const strokeWidth = props.active === true ? 2 : 1.5
      return h(
        'svg',
        {
          width: size,
          height: size,
          viewBox: '0 0 20 20',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth,
          'aria-hidden': 'true',
          focusable: 'false',
        },
        h('rect', { x: 3, y: 3.5, width: 14, height: 13, rx: 3 }),
        h('path', { d: 'M6.5 8h7M6.5 11.5h4.5', strokeLinecap: 'round' }),
      )
    }

    function IconPlus(props) {
      const size = typeof props.size === 'number' ? props.size : 12
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 12 12', 'aria-hidden': 'true', focusable: 'false' },
        h('path', {
          d: 'M6 1.5v9M1.5 6h9',
          stroke: 'currentColor',
          strokeWidth: 1.6,
          strokeLinecap: 'round',
          fill: 'none',
        }),
      )
    }

    function IconCheck(props) {
      const size = typeof props.size === 'number' ? props.size : 12
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 12 12', 'aria-hidden': 'true', focusable: 'false' },
        h('path', {
          d: 'M2.5 6.4 4.9 8.8 9.5 3.6',
          stroke: 'currentColor',
          strokeWidth: 1.6,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          fill: 'none',
        }),
      )
    }

    function IconTrash(props) {
      const size = typeof props.size === 'number' ? props.size : 12
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 12 12', 'aria-hidden': 'true', focusable: 'false' },
        h('path', {
          d: 'M2.5 3.5h7M4.5 3.5V2.4h3v1.1M4 5v4.2M6 5v4.2M8 5v4.2M3.2 3.5l.5 6.3h4.6l.5-6.3',
          stroke: 'currentColor',
          strokeWidth: 1.2,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          fill: 'none',
        }),
      )
    }

    function IconRefresh(props) {
      const size = typeof props.size === 'number' ? props.size : 12
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 12 12', 'aria-hidden': 'true', focusable: 'false' },
        h('path', {
          d: 'M9.8 6a3.8 3.8 0 1 1-1.2-2.8M9.8 1.6v2.6H7.2',
          stroke: 'currentColor',
          strokeWidth: 1.3,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          fill: 'none',
        }),
      )
    }

    // -------------------------------------------------------------------------
    // Panel
    // -------------------------------------------------------------------------

    /** One labeled text field in the editor. */
    function Field(props) {
      const id = `dsh-snip-field-${props.name}`
      const error = typeof props.error === 'string' && props.error !== '' ? props.error : undefined
      const hint = typeof props.hint === 'string' && props.hint !== '' ? props.hint : undefined
      const describedBy = [
        error === undefined ? null : `${id}-error`,
        hint === undefined ? null : `${id}-hint`,
      ].filter(part => part !== null).join(' ')
      const shared = {
        id,
        ref: props.inputRef,
        className: `dsh-snip-input${props.mono === true ? ' dsh-snip-input--mono' : ''}`,
        value: props.value,
        disabled: props.disabled === true,
        placeholder: props.placeholder,
        'aria-invalid': error === undefined ? undefined : 'true',
        'aria-describedby': describedBy === '' ? undefined : describedBy,
        onChange: event => props.onChange(event.target.value),
        spellCheck: false,
      }
      return h(
        'div',
        { className: `dsh-snip-field${props.wide === true ? ' dsh-snip-field--wide' : ''}` },
        h('label', { className: 'dsh-snip-label', htmlFor: id }, props.label),
        props.multiline === true
          ? h('textarea', { ...shared, className: 'dsh-snip-textarea', rows: props.rows ?? 6 })
          : h('input', { ...shared, type: 'text' }),
        error === undefined
          ? null
          : h('p', { id: `${id}-error`, className: 'dsh-snip-field-error', role: 'alert' }, error),
        hint === undefined
          ? null
          : h('p', { id: `${id}-hint`, className: 'dsh-snip-field-hint' }, hint),
      )
    }

    /** The Snippets manager page registered in the `main` slot. */
    function SnippetsPage(props) {
      const t = translatorFor(props)
      // Re-render whenever a catalog read or a write republishes the store.
      useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
      const [selectedId, setSelectedId] = useState(panelMemory.selectedId)
      const [draft, setDraft] = useState(panelMemory.draft)
      const [baseline, setBaseline] = useState(panelMemory.baseline)
      const [query, setQuery] = useState('')
      const [status, setStatus] = useState(null)
      const [busy, setBusy] = useState(false)
      const [errors, setErrors] = useState({})
      const [confirmDelete, setConfirmDelete] = useState(false)
      const [confirmDiscard, setConfirmDiscard] = useState(null)
      const triggerRef = useRef(null)
      const safeConfirmRef = useRef(null)
      const deleteButtonRef = useRef(null)
      const focusTrigger = useRef(false)
      const focusDelete = useRef(false)

      // Opening the panel is a good moment to pick up files edited outside it.
      useEffect(() => {
        void readCatalog(true)
      }, [])

      useEffect(() => {
        if (focusTrigger.current !== true) return
        focusTrigger.current = false
        const node = triggerRef.current
        if (node !== null && typeof node.focus === 'function') node.focus()
      })

      // Keep the draft for the next mount, and warn before closing the tab.
      useEffect(() => {
        panelMemory = { selectedId, draft, baseline }
      }, [selectedId, draft, baseline])

      const snippets = catalog.snippets
      const visible = useMemo(() => filterSnippets(snippets, query), [snippets, query])
      const dirty = draft !== null && baseline !== null && draftKey(draft) !== draftKey(baseline)
      const readOnly = draft !== null && draft.writable !== true

      useEffect(() => {
        if (dirty !== true) return undefined
        const guard = (event) => {
          event.preventDefault()
          event.returnValue = ''
        }
        window.addEventListener('beforeunload', guard)
        return () => window.removeEventListener('beforeunload', guard)
      }, [dirty])

      // A confirmation replaces the focused control; move focus to its safe
      // action so keyboard users are not dropped on the page body.
      useEffect(() => {
        if (confirmDelete !== true && confirmDiscard === null) return
        const node = safeConfirmRef.current
        if (node !== null && typeof node.focus === 'function') node.focus()
      }, [confirmDelete, confirmDiscard])

      // Cancelling a delete puts focus back on the Delete control.
      useEffect(() => {
        if (focusDelete.current !== true) return
        focusDelete.current = false
        const node = deleteButtonRef.current
        if (node !== null && typeof node.focus === 'function') node.focus()
      })

      /** Replace the draft and its baseline in one step. */
      function open(next) {
        setSelectedId(next === null ? null : next.id ?? null)
        setDraft(next)
        setBaseline(next)
        setConfirmDelete(false)
        setConfirmDiscard(null)
        setStatus(null)
        setErrors({})
      }

      function startNew() {
        if (busy) return
        if (dirty) {
          setConfirmDiscard({ action: 'new' })
          return
        }
        focusTrigger.current = true
        open(blankDraft())
      }

      function choose(snippet) {
        if (busy) return
        if (draft !== null && dirty) {
          setConfirmDiscard({ action: 'select', id: snippet.id })
          return
        }
        open(draftFrom(snippet))
      }

      function resolveDiscard(discard) {
        const pending = confirmDiscard
        setConfirmDiscard(null)
        if (discard !== true || pending === null) {
          // Keep editing: return focus to the field the user was in.
          focusTrigger.current = true
          return
        }
        if (pending.action === 'new') {
          open(blankDraft())
          focusTrigger.current = true
          return
        }
        const target = catalog.snippets.find(snippet => snippet.id === pending.id)
        if (target !== undefined) {
          open(draftFrom(target))
          focusTrigger.current = true
        }
      }

      function update(key, value) {
        setStatus(null)
        setErrors(previous => {
          if (previous[key] === undefined) return previous
          const next = { ...previous }
          delete next[key]
          return next
        })
        setDraft(previous => (previous === null ? previous : { ...previous, [key]: value }))
      }

      function duplicate() {
        if (draft === null || busy) return
        const taken = new Set()
        for (const snippet of catalog.snippets) {
          taken.add(snippet.trigger)
          for (const alias of snippet.aliases ?? []) taken.add(alias)
        }
        const stem = draft.trigger === '' ? 'snippet' : draft.trigger
        let trigger = `${stem}-copy`
        let suffix = 2
        while (taken.has(trigger)) {
          trigger = `${stem}-copy-${suffix}`
          suffix += 1
        }
        const next = {
          ...draft,
          id: null,
          writable: true,
          source: '',
          folder: '',
          trigger,
          // Inherited aliases belong to the original and would be refused as
          // duplicates; the copy starts with none.
          aliases: '',
          title: draft.title === '' ? '' : `${draft.title} copy`,
        }
        open(next)
        focusTrigger.current = true
        setStatus({ kind: 'ok', text: t('duplicated') })
      }

      async function save() {
        if (draft === null || busy) return
        if (draft.writable !== true) {
          setStatus({ kind: 'error', text: t('readOnlyHint') })
          return
        }
        if (catalog.writable !== true) {
          setStatus({ kind: 'error', text: t('readOnlySave', { dir: shortPath(catalog.writeDirectory) }) })
          return
        }
        const normalizedTrigger = normalizeName(draft.trigger).replace(/\s+/g, '-')
        const nextErrors = {}
        if (!/^[a-z0-9][a-z0-9._-]*$/.test(normalizedTrigger)) nextErrors.trigger = t('invalidTrigger')
        if (draft.body.trim() === '') nextErrors.body = t('bodyRequired')
        if (nextErrors.trigger !== undefined || nextErrors.body !== undefined) {
          setErrors(nextErrors)
          setStatus({ kind: 'error', text: nextErrors.trigger ?? nextErrors.body })
          return
        }
        setErrors({})
        setBusy(true)
        setStatus(null)
        try {
          const response = await fetch(SAVE_PATH, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              id: draft.id ?? undefined,
              trigger: draft.trigger,
              title: draft.title,
              description: draft.description,
              aliases: draft.aliases,
              tags: draft.tags,
              kind: draft.kind,
              order: draft.order,
              body: draft.body,
            }),
          })
          const payload = await response.json().catch(() => ({}))
          if (!response.ok || payload?.ok !== true) {
            throw new Error(typeof payload?.message === 'string' ? payload.message : `HTTP ${response.status}`)
          }
          if (payload.catalog !== undefined) applyCatalog(payload.catalog)
          const saved = payload.id === undefined
            ? undefined
            : catalog.snippets.find(snippet => snippet.id === payload.id)
          if (saved !== undefined) {
            const next = draftFrom(saved)
            setSelectedId(saved.id)
            setDraft(next)
            setBaseline(next)
          }
          setStatus({ kind: 'ok', text: t('saved', { file: saved?.source ?? '' }) })
        } catch (error) {
          setStatus({ kind: 'error', text: t('saveError', { message: messageOf(error) }) })
        } finally {
          setBusy(false)
        }
      }

      async function remove() {
        if (draft === null || draft.id === null || busy) return
        setBusy(true)
        setStatus(null)
        const trigger = draft.trigger
        try {
          const response = await fetch(DELETE_PATH, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ id: draft.id }),
          })
          const payload = await response.json().catch(() => ({}))
          if (!response.ok) {
            throw new Error(typeof payload?.message === 'string' ? payload.message : `HTTP ${response.status}`)
          }
          if (payload.catalog !== undefined) applyCatalog(payload.catalog)
          setSelectedId(null)
          setDraft(null)
          setBaseline(null)
          setConfirmDelete(false)
          setStatus({ kind: 'ok', text: t('deleted', { trigger }) })
        } catch (error) {
          setStatus({ kind: 'error', text: t('deleteError', { message: messageOf(error) }) })
        } finally {
          setBusy(false)
        }
      }

      function cancelDelete() {
        focusDelete.current = true
        setConfirmDelete(false)
      }

      function onKeyDown(event) {
        if (event.key === 'Escape') {
          if (confirmDelete === true) {
            event.preventDefault()
            cancelDelete()
            return
          }
          if (confirmDiscard !== null) {
            event.preventDefault()
            resolveDiscard(false)
            return
          }
        }
        if ((event.metaKey || event.ctrlKey) && (event.key === 's' || event.key === 'S')) {
          event.preventDefault()
          void save()
        }
      }

      const header = h(
        'header',
        { className: 'dsh-snip-head' },
        h(
          'div',
          { className: 'dsh-snip-head-main' },
          h('span', { className: 'dsh-snip-head-icon', 'aria-hidden': 'true' }, h(SnippetsIcon, { size: 20 })),
          h(
            'div',
            { className: 'dsh-snip-head-text' },
            h('span', { className: 'dsh-snip-eyebrow', 'aria-hidden': 'true' }, t('eyebrow')),
            h('h1', { className: 'dsh-snip-title' }, t('title')),
            h(
              'p',
              { className: 'dsh-snip-sub' },
              catalog.writeDirectory === ''
                ? (catalogError === true ? t('loadErrorTitle') : t('loading'))
                : t('subtitle', { count: snippets.length, dir: shortPath(catalog.writeDirectory) }),
            ),
          ),
        ),
        h(
          'div',
          { className: 'dsh-snip-head-actions' },
          h(
            'button',
            {
              type: 'button',
              className: 'dsh-snip-btn dsh-snip-btn--ghost',
              onClick: () => void readCatalog(true),
              title: t('reload'),
            },
            h(IconRefresh, { size: 12 }),
            h('span', null, t('reload')),
          ),
          h(
            'button',
            { type: 'button', className: 'dsh-snip-btn dsh-snip-btn--primary', onClick: startNew },
            h(IconPlus, { size: 12 }),
            t('newSnippet'),
          ),
        ),
      )

      const list = h(
        'aside',
        { className: 'dsh-snip-list', 'aria-label': t('title') },
        h(
          'div',
          { className: 'dsh-snip-search' },
          h('input', {
            className: 'dsh-snip-input',
            type: 'search',
            value: query,
            placeholder: t('search'),
            'aria-label': t('search'),
            onChange: event => setQuery(event.target.value),
          }),
        ),
        visible.length === 0
          ? h(
            'p',
            { className: 'dsh-snip-hint' },
            snippets.length === 0 ? t('emptyList') : t('emptyFilter'),
          )
          : h(
            'div',
            { className: 'dsh-snip-cards', role: 'list' },
            visible.map(snippet => h(
              'div',
              { key: snippet.id, role: 'listitem' },
              h(
                'button',
                {
                  type: 'button',
                  className: 'dsh-snip-card',
                  'aria-current': selectedId === snippet.id ? 'true' : undefined,
                  onClick: () => choose(snippet),
                },
                h(
                  'span',
                  { className: 'dsh-snip-card-top' },
                  h('code', { className: 'dsh-snip-trigger' }, `/${snippet.trigger}`),
                  snippet.writable === true
                    ? null
                    : h('span', { className: 'dsh-snip-flag' }, t('readOnlyBadge')),
                  h('span', { className: 'dsh-snip-kind' }, t(KIND_TAG[kindOf(snippet)])),
                ),
                h('span', { className: 'dsh-snip-card-title' }, snippet.title),
                snippet.description !== ''
                  ? h('span', { className: 'dsh-snip-card-desc' }, snippet.description)
                  : null,
                tagsOf(snippet).length === 0
                  ? null
                  : h(
                    'span',
                    { className: 'dsh-snip-tags' },
                    tagsOf(snippet).slice(0, 3).map((tag, index) => h(
                      'i',
                      { key: index, className: 'dsh-snip-tag' },
                      tag,
                    )),
                    tagsOf(snippet).length > 3
                      ? h('i', { key: 'more', className: 'dsh-snip-tag' }, `+${tagsOf(snippet).length - 3}`)
                      : null,
                  ),
              ),
            )),
          ),
      )

      const warnings = catalog.warnings.length === 0
        ? null
        : h(
          'details',
          { className: 'dsh-snip-warnings' },
          h('summary', null, t('warnings', { count: catalog.warnings.length })),
          h(
            'ul',
            null,
            catalog.warnings.slice(0, 12).map((warning, index) => h('li', { key: index }, warning)),
          ),
        )

      const editor = draft === null
        ? h(
          'div',
          { className: 'dsh-snip-empty' },
          h(SnippetsIcon, { size: 26 }),
          h('h2', null, t('emptyTitle')),
          h('p', null, t('emptyBody')),
          h(
            'button',
            { type: 'button', className: 'dsh-snip-btn dsh-snip-btn--primary', onClick: startNew },
            h(IconPlus, { size: 12 }),
            t('newSnippet'),
          ),
        )
        : h(
          'div',
          { className: 'dsh-snip-editor' },
          confirmDiscard === null
            ? null
            : h(
              'div',
              { className: 'dsh-snip-confirm', role: 'alert' },
              h(
                'p',
                null,
                t('discardPrompt', {
                  trigger: draft.trigger === '' ? '…' : draft.trigger,
                }),
              ),
              h(
                'div',
                { className: 'dsh-snip-confirm-actions' },
                h(
                  'button',
                  {
                    type: 'button',
                    ref: safeConfirmRef,
                    className: 'dsh-snip-btn',
                    onClick: () => resolveDiscard(false),
                  },
                  t('keepEditing'),
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'dsh-snip-btn dsh-snip-btn--danger',
                    onClick: () => resolveDiscard(true),
                  },
                  t('discard'),
                ),
              ),
            ),
          readOnly
            ? h(
              'div',
              { className: 'dsh-snip-banner', role: 'note' },
              h('strong', null, t('readOnlyTitle')),
              h('p', null, t('readOnlyBody', {
                folder: draft.folder === '' ? '…' : shortPath(draft.folder),
                dir: shortPath(catalog.writeDirectory),
              })),
            )
            : null,
          catalog.writable === true
            ? null
            : h('div', { className: 'dsh-snip-banner', role: 'note' }, h('p', null, t('readOnlySave', {
              dir: shortPath(catalog.writeDirectory),
            }))),
          h(
            'div',
            { className: 'dsh-snip-fields' },
            h(Field, {
              name: 'trigger',
              label: t('fieldTrigger'),
              hint: t('fieldTriggerHint'),
              value: draft.trigger,
              mono: true,
              disabled: busy || readOnly,
              inputRef: triggerRef,
              error: errors.trigger,
              onChange: value => update('trigger', value),
            }),
            h(Field, {
              name: 'title',
              label: t('fieldTitle'),
              value: draft.title,
              disabled: busy || readOnly,
              onChange: value => update('title', value),
            }),
            h(Field, {
              name: 'description',
              label: t('fieldDescription'),
              wide: true,
              value: draft.description,
              disabled: busy || readOnly,
              onChange: value => update('description', value),
            }),
            h(Field, {
              name: 'aliases',
              label: t('fieldAliases'),
              hint: t('fieldAliasesHint'),
              value: draft.aliases,
              mono: true,
              disabled: busy || readOnly,
              onChange: value => update('aliases', value),
            }),
            h(Field, {
              name: 'tags',
              label: t('fieldTags'),
              hint: t('fieldTagsHint'),
              value: draft.tags,
              mono: true,
              disabled: busy || readOnly,
              onChange: value => update('tags', value),
            }),
            h(Field, {
              name: 'body',
              label: t('fieldBody'),
              hint: t('fieldBodyHint'),
              wide: true,
              multiline: true,
              rows: 12,
              value: draft.body,
              disabled: busy || readOnly,
              error: errors.body,
              onChange: value => update('body', value),
            }),
          ),
          h(
            'div',
            { className: 'dsh-snip-foot' },
          h(
            'div',
            { className: 'dsh-snip-foot-info' },
            dirty ? h('span', { className: 'dsh-snip-dirty' }, t('unsaved')) : null,
            h('span', { className: 'dsh-snip-path' }, draft.source === ''
              ? shortPath(catalog.writeDirectory)
              : draft.source),
          ),
          h(
            'div',
            { className: 'dsh-snip-foot-actions' },
            confirmDelete
              ? [
                h('span', { key: 'q', className: 'dsh-snip-confirm-text', role: 'alert' }, t('deleteConfirm', {
                  trigger: draft.trigger,
                })),
                h(
                  'button',
                  {
                    key: 'yes',
                    type: 'button',
                    className: 'dsh-snip-btn dsh-snip-btn--danger',
                    disabled: busy,
                    onClick: () => void remove(),
                  },
                  t('deleteYes'),
                ),
                h(
                  'button',
                  {
                    key: 'no',
                    type: 'button',
                    ref: safeConfirmRef,
                    className: 'dsh-snip-btn',
                    onClick: cancelDelete,
                  },
                  t('deleteNo'),
                ),
              ]
              : [
                readOnly || draft.id === null
                  ? null
                  : h(
                    'button',
                    {
                      key: 'delete',
                      type: 'button',
                      ref: deleteButtonRef,
                      className: 'dsh-snip-btn dsh-snip-btn--ghost dsh-snip-btn--danger',
                      disabled: busy,
                      onClick: () => setConfirmDelete(true),
                    },
                    h(IconTrash, { size: 12 }),
                    t('delete'),
                  ),
                readOnly
                  ? h(
                    'button',
                    { key: 'duplicate', type: 'button', className: 'dsh-snip-btn dsh-snip-btn--primary', onClick: duplicate },
                    t('duplicate'),
                  )
                  : h(
                    'button',
                    {
                      key: 'save',
                      type: 'button',
                      className: 'dsh-snip-btn dsh-snip-btn--primary',
                      disabled: busy || catalog.writable !== true,
                      title: t('saveShortcut'),
                      onClick: () => void save(),
                    },
                    h(IconCheck, { size: 12 }),
                    busy ? t('saving') : t('save'),
                  ),
              ],
          ),
          ),
        )
      return h(
        'section',
        {
          className: 'dsh-snip-page',
          'aria-label': t('panel'),
          'aria-busy': busy ? 'true' : undefined,
          onKeyDown,
        },
        h('style', null, PAGE_CSS),
        h(
          'div',
          { className: 'dsh-snip-sr', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' },
          status === null ? '' : status.text,
        ),
        h(
          'div',
          { className: 'dsh-snip-inner' },
          header,
          catalogError === true
            ? h(
              'div',
              { className: 'dsh-snip-banner', role: 'alert' },
              h('strong', null, t('loadErrorTitle')),
              h('p', null, t('loadErrorBody')),
              h(
                'button',
                { type: 'button', className: 'dsh-snip-btn', onClick: () => void readCatalog(true) },
                t('retry'),
              ),
            )
            : null,
          status === null
            ? null
            : h('p', {
              className: `dsh-snip-status${status.kind === 'error' ? ' dsh-snip-status--error' : ''}`,
            }, status.text),
          warnings,
          h('div', { className: 'dsh-snip-body' }, list, editor),
        ),
      )
    }

    /** Short, safe error text for the status line. */
    function messageOf(error) {
      const message = error instanceof Error ? error.message : String(error)
      return message.length > 200 ? `${message.slice(0, 199)}…` : message
    }

    /** Store subscription for the panel. */
    function subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    }

    function getSnapshot() {
      return revision
    }

    /** Panel styles. Colours come from `--dsw-alias-*` tokens only. */
    const PAGE_CSS = `
.dsh-snip-page {
  /* Host theme tokens only. The accent is the harness brand, which is
     monochrome by design (near-black in light, near-white in dark) so that
     colour stays reserved for state; surfaces follow the host elevation ramp
     and the canvas matches every other harness page. */
  --snip-accent: var(--dsw-alias-brand-primary);
  --snip-accent-strong: var(--dsw-alias-button-primary-hover);
  --snip-on-accent: var(--dsw-alias-label-primary-inverted);
  --snip-accent-tint: color-mix(in srgb, var(--snip-accent) 10%, transparent);
  --snip-canvas: var(--dsw-alias-bg-base);
  --snip-card: var(--dsw-alias-bg-layer-1);
  --snip-inset: var(--dsw-alias-bg-layer-2);
  --snip-line: var(--dsw-alias-border-l2);
  --snip-line-strong: var(--dsw-alias-border-l4);
  --snip-ink-2: var(--dsw-alias-label-secondary);
  --snip-ink-3: color-mix(in srgb, var(--dsw-alias-label-secondary) 78%, transparent);
  --snip-shadow: 0 1px 2px rgba(0, 0, 0, 0.04), 0 18px 40px rgba(0, 0, 0, 0.06);
  box-sizing: border-box;
  display: flex; flex: 1 1 auto; flex-direction: column;
  width: 100%; min-height: 100%;
  margin: 0; padding: 0;
  background: var(--snip-canvas);
  color: var(--dsw-alias-label-primary);
  font-size: 13px; line-height: 1.5;
}
.dsh-snip-page *, .dsh-snip-page *::before, .dsh-snip-page *::after { box-sizing: border-box; }
.dsh-snip-page :is(button, input, textarea) { font-family: inherit; }
.dsh-snip-inner {
  display: flex; flex: 1 1 auto; flex-direction: column; gap: 16px;
  width: 100%; max-width: 1480px; margin: 0 auto;
  padding: 22px 26px 26px;
}
.dsh-snip-sr {
  position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0;
  overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0;
}

/* Header */
.dsh-snip-head { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 16px; }
.dsh-snip-head-main { display: flex; align-items: center; gap: 12px; min-width: 0; }
.dsh-snip-head-icon {
  display: grid; place-items: center; flex: none;
  width: 42px; height: 42px; border-radius: var(--dsw-radius-md);
  background: var(--snip-accent); color: var(--snip-on-accent);
  box-shadow: 0 8px 18px color-mix(in srgb, var(--snip-accent) 24%, transparent);
}
.dsh-snip-head-text { min-width: 0; }
.dsh-snip-eyebrow {
  display: block; margin-bottom: 4px;
  color: var(--snip-accent); font-size: 9.6px; font-weight: 650; letter-spacing: 0.17em;
}
.dsh-snip-title { margin: 0; font-size: 25px; font-weight: 660; line-height: 1.12; letter-spacing: -0.03em; }
.dsh-snip-sub { margin: 3px 0 0; color: var(--snip-ink-2); font-size: 12.4px; overflow-wrap: anywhere; }
.dsh-snip-head-actions { display: flex; align-items: center; gap: 8px; margin-left: auto; }

/* Buttons */
.dsh-snip-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  height: 36px; padding: 0 14px;
  border: 1px solid var(--snip-line); border-radius: 999px;
  background: var(--snip-card);
  color: var(--dsw-alias-label-primary);
  font-size: 12.5px; font-weight: 500; line-height: 1; white-space: nowrap;
  cursor: pointer;
  transition: background 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease;
}
.dsh-snip-btn:hover:not(:disabled) { border-color: var(--snip-line-strong); }
.dsh-snip-btn:disabled { opacity: 0.5; cursor: default; }
.dsh-snip-btn--primary {
  border-color: transparent;
  background: var(--snip-accent); color: var(--snip-on-accent);
  padding: 0 17px; font-weight: 550;
  box-shadow: 0 8px 18px color-mix(in srgb, var(--snip-accent) 26%, transparent);
}
.dsh-snip-btn--primary:hover:not(:disabled) { background: var(--snip-accent-strong); border-color: transparent; }
.dsh-snip-btn--ghost { background: transparent; border-color: transparent; color: var(--snip-ink-2); }
.dsh-snip-btn--ghost:hover:not(:disabled) { background: var(--snip-accent-tint); color: var(--snip-accent); }
.dsh-snip-btn--danger {
  border-color: transparent;
  background: var(--dsw-alias-state-error-primary);
  color: var(--dsw-alias-label-primary-inverted);
  box-shadow: 0 6px 16px color-mix(in srgb, var(--dsw-alias-state-error-primary) 26%, transparent);
}
.dsh-snip-btn--danger:hover:not(:disabled) {
  border-color: transparent;
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 86%, var(--dsw-alias-label-primary));
  color: var(--dsw-alias-label-primary-inverted);
}
.dsh-snip-btn--ghost.dsh-snip-btn--danger {
  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 34%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 13%, var(--snip-card));
  color: var(--dsw-alias-state-error-primary);
  box-shadow: none;
}
.dsh-snip-btn--ghost.dsh-snip-btn--danger:hover:not(:disabled) {
  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 55%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 20%, var(--snip-card));
  color: var(--dsw-alias-state-error-primary);
}
.dsh-snip-page :focus-visible { outline: 2px solid var(--snip-accent); outline-offset: 2px; }

/* Status and notices */
.dsh-snip-status { margin: 0; font-size: 12px; color: var(--snip-ink-2); overflow-wrap: anywhere; }
.dsh-snip-status--error { color: var(--dsw-alias-state-error-primary); }
.dsh-snip-warnings {
  padding: 8px 12px; border: 1px solid var(--snip-line); border-radius: var(--dsw-radius-md);
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 7%, var(--snip-card));
  color: var(--snip-ink-2); font-size: 12px;
}
.dsh-snip-warnings summary { cursor: pointer; }
.dsh-snip-warnings ul { margin: 6px 0 0; padding-left: 18px; }
.dsh-snip-banner {
  display: flex; flex-direction: column; gap: 3px;
  padding: 10px 12px; border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 30%, transparent);
  border-radius: var(--dsw-radius-md);
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 9%, var(--snip-card));
  font-size: 12px;
}
.dsh-snip-banner strong { font-size: 12.5px; }
.dsh-snip-banner p { margin: 0; color: var(--snip-ink-2); overflow-wrap: anywhere; }
.dsh-snip-banner .dsh-snip-btn { align-self: flex-start; margin-top: 6px; }
.dsh-snip-confirm {
  display: flex; flex-wrap: wrap; align-items: center; gap: 8px 10px;
  padding: 10px 12px; border: 1px solid var(--snip-line-strong); border-radius: var(--dsw-radius-md);
  background: var(--snip-inset);
}
.dsh-snip-confirm p { margin: 0; font-size: 12.5px; }
.dsh-snip-confirm-actions { display: flex; gap: 6px; margin-left: auto; }
.dsh-snip-confirm-text { font-size: 12px; color: var(--snip-ink-2); }

/* Body: cards + inspector */
.dsh-snip-body {
  display: grid; grid-template-columns: minmax(0, 1fr) minmax(430px, 500px);
  gap: 18px; align-items: start;
}
.dsh-snip-list { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.dsh-snip-search { flex: none; }
.dsh-snip-search .dsh-snip-input {
  height: 40px; padding: 0 16px;
  border: 1px solid var(--snip-line); border-radius: 999px;
  background: var(--snip-card); color: var(--dsw-alias-label-primary);
  font-size: 12.5px;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05), 0 8px 22px rgba(0, 0, 0, 0.045);
}
.dsh-snip-search .dsh-snip-input:focus { box-shadow: 0 0 0 3px var(--snip-accent-tint), 0 8px 22px rgba(0, 0, 0, 0.045); }
.dsh-snip-cards { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.dsh-snip-cards > div { display: flex; }
.dsh-snip-card {
  flex: 1 1 auto;
  display: flex; flex-direction: column; align-items: flex-start; gap: 7px;
  padding: 14px 15px 13px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent);
  border-radius: var(--dsw-radius-lg);
  background: var(--snip-card);
  box-shadow: var(--snip-shadow);
  color: inherit; text-align: left; cursor: pointer;
  transition: transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease;
}
.dsh-snip-card:hover {
  border-color: color-mix(in srgb, var(--snip-accent) 28%, transparent);
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.05), 0 16px 32px rgba(0, 0, 0, 0.08);
  transform: translateY(-1px);
}
.dsh-snip-card[aria-current='true'] {
  border-color: color-mix(in srgb, var(--snip-accent) 62%, transparent);
  background: linear-gradient(180deg, var(--snip-card) 40%, var(--snip-accent-tint));
  box-shadow: 0 2px 6px color-mix(in srgb, var(--snip-accent) 14%, transparent), 0 18px 34px color-mix(in srgb, var(--snip-accent) 12%, transparent);
}
.dsh-snip-card-top { display: flex; align-items: center; gap: 6px; width: 100%; min-width: 0; }
.dsh-snip-trigger {
  overflow: hidden; max-width: 100%;
  padding: 3px 9px; border-radius: 999px;
  background: var(--snip-accent-tint);
  color: var(--snip-accent); font-size: 10.8px; font-weight: 650; letter-spacing: 0.01em;
  font-family: var(--ds-font-family-code);
  text-overflow: ellipsis; white-space: nowrap;
}
.dsh-snip-card[aria-current='true'] .dsh-snip-trigger { background: var(--snip-accent); color: var(--snip-on-accent); }
.dsh-snip-flag {
  flex: none; color: var(--snip-ink-3);
  font-size: 8.4px; font-weight: 600; letter-spacing: 0.1em; text-transform: uppercase;
}
.dsh-snip-kind {
  margin-left: auto; flex: none;
  color: var(--snip-ink-3);
  font-size: 8.8px; font-weight: 650; letter-spacing: 0.12em;
}
.dsh-snip-card-title {
  overflow: hidden; width: 100%;
  color: var(--dsw-alias-label-primary);
  font-size: 13.4px; font-weight: 600; letter-spacing: -0.006em;
  text-overflow: ellipsis; white-space: nowrap;
}
.dsh-snip-card-desc {
  display: -webkit-box; overflow: hidden; width: 100%;
  color: var(--snip-ink-2); font-size: 11.6px; line-height: 1.45;
  -webkit-line-clamp: 2; -webkit-box-orient: vertical;
}
.dsh-snip-tags { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 2px; }
.dsh-snip-tag {
  padding: 2px 7px; border-radius: 999px;
  background: var(--snip-inset); color: var(--snip-ink-3);
  font-size: 9.6px; font-style: normal; letter-spacing: 0.02em; white-space: nowrap;
}
.dsh-snip-hint { margin: 4px 2px 10px; color: var(--snip-ink-2); font-size: 12px; }

/* Inspector */
.dsh-snip-editor {
  position: sticky; top: 0;
  display: flex; flex-direction: column; gap: 13px;
  padding: 18px 20px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent);
  border-radius: var(--dsw-radius-xl);
  background: var(--snip-card);
  box-shadow: var(--snip-shadow);
}
.dsh-snip-fields { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 12px 14px; }
.dsh-snip-field { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
.dsh-snip-field--wide { grid-column: 1 / -1; }
.dsh-snip-label { color: var(--snip-ink-3); font-size: 9.6px; font-weight: 650; letter-spacing: 0.11em; text-transform: uppercase; }
.dsh-snip-field-hint {
  overflow: hidden; margin: 0;
  color: var(--snip-ink-3); font-size: 10.1px;
  text-overflow: ellipsis; white-space: nowrap;
}
.dsh-snip-field-error { margin: 0; color: var(--dsw-alias-state-error-primary); font-size: 11px; }
.dsh-snip-input, .dsh-snip-textarea {
  width: 100%; padding: 9px 12px;
  border: 1px solid transparent; border-radius: var(--dsw-radius-md);
  background: var(--snip-inset); color: var(--dsw-alias-label-primary);
  font-size: 12.6px; line-height: 1.5;
  text-overflow: ellipsis;
  transition: border-color 0.16s ease, box-shadow 0.16s ease, background 0.16s ease;
}
.dsh-snip-input:focus, .dsh-snip-textarea:focus {
  outline: none;
  border-color: color-mix(in srgb, var(--snip-accent) 40%, transparent);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--snip-accent) 12%, transparent);
  background: var(--snip-card);
}
.dsh-snip-input::placeholder, .dsh-snip-textarea::placeholder { color: var(--snip-ink-3); }
.dsh-snip-input:disabled, .dsh-snip-textarea:disabled { opacity: 0.65; }
.dsh-snip-input--mono { font-family: var(--ds-font-family-code); }
.dsh-snip-textarea {
  resize: vertical; min-height: 296px; padding: 14px 16px;
  border: 1px solid var(--snip-line); border-radius: var(--dsw-radius-lg);
  background: var(--snip-card);
  font-family: var(--ds-font-family-code);
  font-size: 12px; line-height: 1.65;
}
.dsh-snip-textarea:focus { background: var(--snip-card); }
.dsh-snip-foot {
  display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px;
  padding-top: 12px; border-top: 1px solid var(--snip-line);
}
.dsh-snip-foot-info { display: flex; align-items: center; gap: 8px; min-width: 0; font-size: 11px; color: var(--snip-ink-3); }
.dsh-snip-dirty {
  display: inline-flex; align-items: center; height: 20px; padding: 0 8px;
  border-radius: 999px; background: var(--snip-accent-tint);
  color: var(--snip-accent); font-weight: 600; white-space: nowrap;
}
.dsh-snip-path { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-snip-foot-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-left: auto; }
.dsh-snip-empty {
  display: flex; flex-direction: column; align-items: center; gap: 8px;
  padding: 54px 24px;
  border: 1px dashed var(--snip-line-strong); border-radius: var(--dsw-radius-xl);
  background: color-mix(in srgb, var(--snip-card) 72%, transparent);
  color: var(--snip-ink-2); text-align: center;
}
.dsh-snip-empty h2 { margin: 2px 0 0; color: var(--dsw-alias-label-primary); font-size: 14.5px; font-weight: 600; }
.dsh-snip-empty p { margin: 0 0 6px; font-size: 12px; max-width: 420px; }
@media (max-width: 1240px) {
  .dsh-snip-body { grid-template-columns: minmax(0, 1fr) minmax(340px, 400px); gap: 16px; }
  .dsh-snip-inner { padding: 20px 20px 22px; }
}
@media (max-width: 980px) {
  .dsh-snip-body { grid-template-columns: minmax(0, 1fr); }
  .dsh-snip-editor { position: static; }
  .dsh-snip-cards { grid-template-columns: minmax(0, 1fr); }
  .dsh-snip-fields { grid-template-columns: minmax(0, 1fr); }
  .dsh-snip-inner { padding: 18px 16px 22px; }
  .dsh-snip-title { font-size: 22px; }
}
@media (prefers-reduced-motion: reduce) {
  .dsh-snip-page * { transition: none !important; }
}
`

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        // The trigger service is owned by the shipped input-trigger plugin.
        // Waiting through ctx.inject keeps this plugin harmless in a client
        // build that does not mount the composer pipeline.
        ctx.inject(['inputTriggers'], (scope) => {
          scope.effect(() => scope.inputTriggers.registerSource(source))
        })

        if (ctx.slots === undefined || typeof ctx.slots.inject !== 'function') return

        if (ctx.locale !== undefined && typeof ctx.locale.register === 'function') {
          ctx.effect(() => ctx.locale.register(NS, DICTIONARIES))
        }
        const t = ctx.locale !== undefined && typeof ctx.locale.bind === 'function'
          ? ctx.locale.bind(NS)
          : key => (DICTIONARIES.en[key] ?? key)

        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register(
          {
            name: 'sidebar.panellist',
            id: 'snippets',
            order: 30,
            label: () => t('panel'),
          },
          SnippetsIcon,
        ))

        ctx.slots.inject('main', () => ctx.slots.register(
          {
            name: 'main',
            key: 'snippets',
            locale: NS,
          },
          SnippetsPage,
        ))
      },
    }
  },
})
