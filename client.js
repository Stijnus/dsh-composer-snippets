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
    const ReactDOM = require('react-dom')
    const { useEffect, useMemo, useRef, useState, useSyncExternalStore } = React

    /** Same-origin endpoints served by the Host half. */
    const CATALOG_PATH = '/snippets/catalog'
    const SAVE_PATH = '/snippets/save'
    const DELETE_PATH = '/snippets/delete'
    const SUGGEST_PATH = '/snippets/suggest'
    /** Plugin settings persisted to the active profile's Loader row config. */
    const SETTINGS_PATH = '/snippets/settings'
    /** Latest-release check served by the Host half. */
    const VERSION_PATH = '/snippets/version'
    /** Exact npm package name, used for the My Plugins slot keys. */
    const PACKAGE_NAME = 'dsh-composer-snippets'
    /** Fallback review window when the Host catalog does not name one. */
    const DEFAULT_SUGGEST_HOURS = 24
    /** Candidate sessions sent to the Host; the Host reads them newest first. */
    const SUGGEST_MAX_SESSIONS = 40
    /** The Host reads history plus one model call; leave room for both. */
    const SUGGEST_TIMEOUT_MS = 110_000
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
        tabLibrary: 'Library',
        tabIdeas: 'Ideas',
        ideaEyebrow: 'PROMPT COACH',
        ideaTitle: 'Turn recent prompts into snippets',
        ideaBody: 'Review the prompts you sent in the last 24 hours. The model groups what you repeat and proposes prompt patterns you have not tried.',
        ideaPrivacy: 'This request sends recent prompt text to your configured model. Nothing is saved until you choose a snippet.',
        ideaScope: 'Last {hours} hours · all workspaces',
        ideaRecent: '{count} recent sessions',
        ideaAnalyze: 'Find snippets',
        ideaAnalyzeAgain: 'Analyze again',
        ideaAnalyzing: 'Reading recent prompts and asking the model…',
        ideaCtaHint: 'One model call. You review every draft before it is saved.',
        ideaTimeout: 'The model took too long. Try again.',
        ideaNoHistory: 'No prompts in the last 24 hours',
        ideaNoHistoryBody: 'Send a message or two in any workspace, then come back and analyze again.',
        ideaStats: '{sessions} sessions · {prompts} prompts · {unique} unique',
        ideaSummary: 'WHAT YOU DO MOST',
        ideaReusedTitle: 'Prompts you keep writing',
        ideaReusedBody: 'Recurring prompts, ready to save as one snippet.',
        ideaIdeasTitle: 'Patterns to try next',
        ideaIdeasBody: 'New prompt shapes for the work you already do.',
        ideaUses: '{count}×',
        ideaMerges: 'Combines {triggers}',
        ideaMergeBadge: 'MERGE',
        ideaCleanupTitle: 'Consolidate the library',
        ideaCleanupBody: 'Overlapping snippets, combined into one replacement.',
        ideaWhy: 'Why this',
        ideaSave: 'Save',
        ideaSaving: 'Saving…',
        ideaSavedBadge: 'Saved',
        ideaSaved: 'Saved /{trigger}',
        ideaSaveError: 'Could not save: {message}',
        ideaEdit: 'Review & edit',
        ideaDraftLoaded: 'Draft loaded — review it, then save.',
        ideaError: 'Could not build suggestions: {message}',
        ideaNoModel: 'The model or session history is unavailable in this build.',
        ideaEmpty: 'The model found no clear patterns yet.',
        ideaCached: 'Cached result',
        ideaGenerated: 'Generated {time}',
        ideaTruncated: 'Stopped early to stay fast; not every session was read.',
        summary: 'Snippet folders, save location, and Ideas window.',
        settingsTitle: 'Snippet settings',
        settingsIntro: 'These values are saved to the active Harness profile. Folders configured here run before the personal and bundled folders.',
        settingsLoading: 'Loading snippet settings…',
        settingsLoadFailed: 'Snippet settings could not be loaded.',
        settingsRetry: 'Retry',
        settingsDirectories: 'Snippet folders',
        settingsDirectoriesNote: 'One folder per line. Absolute or ~/ paths; scanned before the personal and bundled folders.',
        settingsReplaceDefaults: 'Use only these folders',
        settingsReplaceDefaultsNote: 'Skip ~/.dsh/snippets and the bundled examples.',
        settingsWriteDirectory: 'Save new snippets to',
        settingsWriteDirectoryNote: 'Leave empty for the personal folder. It must be one of the scanned folders, or saving is disabled.',
        settingsScanned: 'Scanning',
        settingsSavesTo: 'Saves to',
        settingsNotWritable: 'Saving is off: this folder is not among the scanned folders.',
        settingsIdeas: 'Ideas',
        settingsProvider: 'Model provider',
        settingsModel: 'Model',
        settingsModelNote: 'Set both to pin the Ideas route, or leave both empty to follow the app default.',
        settingsWindowHours: 'Prompt window (hours)',
        settingsWindowHoursNote: 'How far back Ideas reads your prompts (1–168).',
        settingsSave: 'Save',
        settingsSaving: 'Saving…',
        settingsSaved: 'Saved',
        settingsSaveFailed: 'Could not save the settings. Check the values and try again.',
        settingsInvalid: 'Check the values before saving.',
        versionTitle: 'Version information',
        versionRailTitle: 'Latest release',
        versionCheck: 'Check again',
        versionChecking: 'Checking…',
        versionUpToDate: 'Up to date',
        versionAvailable: 'Update available: {version}',
        versionAhead: 'Ahead of npm',
        versionAheadDetail: 'This local copy ({current}) is newer than the latest release ({latest}).',
        versionUnpublished: 'Not published on npm',
        versionUnpublishedDetail: 'There is no release to compare with this build.',
        versionUnreachable: 'Couldn’t check for updates',
        versionUnreachableDetail: 'The npm registry could not be reached. Try again later.',
        versionUnknown: 'Couldn’t compare versions',
        versionUnknownDetail: 'Installed {current}, latest {latest}.',
        versionLastChecked: 'Last checked at {time}',
        versionCurrent: 'Current version',
        versionLatest: 'Latest version',
        versionRelease: 'View release',
        versionLinkedNote: 'This copy is linked from a local folder. Update its git checkout to pick up a new release.',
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
        tabLibrary: '片段库',
        tabIdeas: '灵感',
        ideaEyebrow: '提示词教练',
        ideaTitle: '把最近的提示词变成片段',
        ideaBody: '回顾你最近 24 小时发过的提示词：模型会归纳你反复使用的内容，并建议尚未尝试的提示词模式。',
        ideaPrivacy: '本次请求会把最近的提示词文本发送给你配置的模型；在你选择片段之前不会保存任何内容。',
        ideaScope: '最近 {hours} 小时 · 所有工作区',
        ideaRecent: '{count} 个最近会话',
        ideaAnalyze: '查找片段',
        ideaAnalyzeAgain: '重新分析',
        ideaAnalyzing: '正在读取最近提示词并询问模型…',
        ideaCtaHint: '仅一次模型调用。每份草稿都由你确认后才会保存。',
        ideaTimeout: '模型响应超时，请重试。',
        ideaNoHistory: '最近 24 小时没有提示词',
        ideaNoHistoryBody: '在任意工作区发送一两条消息，然后回来重新分析。',
        ideaStats: '{sessions} 个会话 · {prompts} 条提示词 · {unique} 条不同',
        ideaSummary: '你最常做的事',
        ideaReusedTitle: '你反复写的提示词',
        ideaReusedBody: '这些重复出现的提示词可以合并成一个片段。',
        ideaIdeasTitle: '接下来可以尝试的模式',
        ideaIdeasBody: '围绕你现有的工作，提供新的提示词写法。',
        ideaUses: '{count} 次',
        ideaMerges: '合并 {triggers}',
        ideaMergeBadge: '合并',
        ideaCleanupTitle: '整合片段库',
        ideaCleanupBody: '把重叠的片段合并成一个替代版本。',
        ideaWhy: '为什么推荐',
        ideaSave: '保存',
        ideaSaving: '保存中…',
        ideaSavedBadge: '已保存',
        ideaSaved: '已保存 /{trigger}',
        ideaSaveError: '保存失败：{message}',
        ideaEdit: '查看并编辑',
        ideaDraftLoaded: '草稿已载入——确认后再保存。',
        ideaError: '无法生成建议：{message}',
        ideaNoModel: '此版本无法使用模型或会话历史。',
        ideaEmpty: '模型暂时没有发现明显模式。',
        ideaCached: '缓存结果',
        ideaGenerated: '生成于 {time}',
        ideaTruncated: '为保证速度提前停止，未读取全部会话。',
        summary: '片段目录、保存位置与灵感页时间窗。',
        settingsTitle: '片段设置',
        settingsIntro: '这些值会保存到当前 Harness 配置。这里配置的目录排在个人目录和内置示例目录之前。',
        settingsLoading: '正在加载片段设置…',
        settingsLoadFailed: '无法加载片段设置。',
        settingsRetry: '重试',
        settingsDirectories: '片段目录',
        settingsDirectoriesNote: '每行一个目录。可用绝对路径或 ~/ 路径；排在个人目录和示例目录之前。',
        settingsReplaceDefaults: '只使用这些目录',
        settingsReplaceDefaultsNote: '跳过 ~/.dsh/snippets 和内置示例。',
        settingsWriteDirectory: '新片段保存到',
        settingsWriteDirectoryNote: '留空则使用个人目录。必须是已扫描的目录之一，否则保存会被禁用。',
        settingsScanned: '扫描目录',
        settingsSavesTo: '保存目录',
        settingsNotWritable: '保存已禁用：该目录不在扫描目录中。',
        settingsIdeas: '灵感页',
        settingsProvider: '模型提供方',
        settingsModel: '模型',
        settingsModelNote: '两个都填可固定灵感页模型路由；都留空则跟随应用默认模型。',
        settingsWindowHours: '提示词时间窗（小时）',
        settingsWindowHoursNote: '灵感页读取最近多少小时的提示词（1–168）。',
        settingsSave: '保存',
        settingsSaving: '保存中…',
        settingsSaved: '已保存',
        settingsSaveFailed: '保存设置失败。请检查数值后重试。',
        settingsInvalid: '保存前请检查数值。',
        versionTitle: '版本信息',
        versionRailTitle: '最新发布',
        versionCheck: '重新检查',
        versionChecking: '正在检查…',
        versionUpToDate: '已是最新版本',
        versionAvailable: '有新版本：{version}',
        versionAhead: '领先于 npm 版本',
        versionAheadDetail: '本地副本（{current}）比最新发布版本（{latest}）更新。',
        versionUnpublished: '尚未发布到 npm',
        versionUnpublishedDetail: '没有可与此构建比较的发布版本。',
        versionUnreachable: '无法检查更新',
        versionUnreachableDetail: '无法连接 npm registry，请稍后重试。',
        versionUnknown: '无法比较版本',
        versionUnknownDetail: '已安装 {current}，最新 {latest}。',
        versionLastChecked: '上次检查于 {time}',
        versionCurrent: '当前版本',
        versionLatest: '最新版本',
        versionRelease: '查看发布',
        versionLinkedNote: '此副本从本地文件夹链接。请更新其 git 检出以获取新版本。',
      },
    }

    /** Last good catalog; an empty one keeps the menu usable before the first read. */
    let catalog = {
      snippets: [],
      directories: [],
      warnings: [],
      writeDirectory: '',
      writable: false,
      suggestHours: DEFAULT_SUGGEST_HOURS,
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
        suggestHours: typeof payload.suggestHours === 'number'
          && payload.suggestHours >= 1
          && payload.suggestHours <= 168
          ? payload.suggestHours
          : DEFAULT_SUGGEST_HOURS,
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
    let panelMemory = { selectedId: null, draft: null, baseline: null, tab: 'library' }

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

    /** Stable empty Session store used when the slot does not supply the hook. */
    const EMPTY_SESSIONS = Object.freeze({})

    /** Call a standard slot selector hook, or read the fallback directly. */
    function useStandard(hook, selector, fallback) {
      return typeof hook === 'function' ? hook(selector) : selector(fallback)
    }

    /**
     * Sessions with prompt activity inside the review window, newest first.
     * Subagent children are excluded: their prompts are delegated tasks, not
     * the user's own composer messages.
     * @param byId - Session list rows keyed by id.
     * @param now - render-time clock, in epoch milliseconds.
     * @returns candidate `{ id, title, updatedAt }` rows.
     */
    function recentSessionsOf(byId, now, hours = DEFAULT_SUGGEST_HOURS) {
      const cutoff = now - hours * 60 * 60 * 1000
      const rows = []
      if (byId === null || typeof byId !== 'object') return rows
      for (const [id, row] of Object.entries(byId)) {
        if (row === null || typeof row !== 'object') continue
        if (row.origin === 'subagent') continue
        if (typeof row.updatedAt !== 'number' || row.updatedAt < cutoff) continue
        rows.push({
          id,
          title: typeof row.displayTitle === 'string' ? row.displayTitle : '',
          updatedAt: row.updatedAt,
        })
      }
      rows.sort((left, right) => right.updatedAt - left.updatedAt)
      return rows.slice(0, SUGGEST_MAX_SESSIONS)
    }

    /** Local clock text for one analysis timestamp. */
    function generatedTime(value) {
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return ''
      try {
        return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
      } catch {
        return ''
      }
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

    function IconSpark(props) {
      const size = typeof props.size === 'number' ? props.size : 12
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 12 12', 'aria-hidden': 'true', focusable: 'false' },
        h('path', {
          d: 'M6 1.4 7.1 4.4 10.1 5.5 7.1 6.6 6 9.6 4.9 6.6 1.9 5.5 4.9 4.4 Z',
          stroke: 'currentColor',
          strokeWidth: 1.1,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          fill: 'none',
        }),
        h('path', {
          d: 'M9.5 8.4v2.1M8.4 9.5h2.2',
          stroke: 'currentColor',
          strokeWidth: 1.1,
          strokeLinecap: 'round',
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

    /**
     * The Ideas tab: one explicit AI review of recent prompts, with every
     * draft shown before it is saved.
     * @param props - translator, view state, recent sessions, and actions.
     */
    function IdeasPane(props) {
      const { t, view, recent, hours, onAnalyze, onEdit, onSave, savingKey, savedTriggers } = props
      const loading = view.phase === 'loading'
      const data = view.phase === 'ready' || view.phase === 'empty' ? view.data : null
      const saved = new Set(Array.isArray(savedTriggers) ? savedTriggers : [])
      const stats = data?.stats
      const reused = Array.isArray(data?.reused) ? data.reused : []
      const ideas = Array.isArray(data?.ideas) ? data.ideas : []
      const cleanup = Array.isArray(data?.cleanup) ? data.cleanup : []

      const hero = h(
        'article',
        { className: 'dsh-snip-idea-hero' },
        h(
          'div',
          { className: 'dsh-snip-idea-hero-text' },
          h('span', { className: 'dsh-snip-eyebrow' }, t('ideaEyebrow')),
          h('h2', { className: 'dsh-snip-idea-title' }, t('ideaTitle')),
          h('p', { className: 'dsh-snip-idea-copy' }, t('ideaBody')),
          h(
            'div',
            { className: 'dsh-snip-idea-scope-row' },
            h('span', { className: 'dsh-snip-idea-scope' }, t('ideaScope', { hours })),
            recent.length === 0
              ? null
              : h('span', { className: 'dsh-snip-idea-scope' }, t('ideaRecent', { count: recent.length })),
          ),
          h('p', { className: 'dsh-snip-idea-privacy' }, t('ideaPrivacy')),
        ),
        h(
          'div',
          { className: 'dsh-snip-idea-hero-actions' },
          h(
            'button',
            {
              type: 'button',
              className: 'dsh-snip-btn dsh-snip-btn--primary',
              disabled: loading,
              onClick: () => onAnalyze(data !== null),
            },
            h(IconSpark, { size: 13 }),
            loading
              ? t('ideaAnalyzing')
              : data === null
                ? t('ideaAnalyze')
                : t('ideaAnalyzeAgain'),
          ),
          h('span', { className: 'dsh-snip-idea-hint' }, t('ideaCtaHint')),
        ),
      )

      const notices = []
      if (loading) {
        notices.push(h(
          'p',
          { key: 'loading', className: 'dsh-snip-idea-loading', role: 'status' },
          h('span', { className: 'dsh-snip-spinner', 'aria-hidden': 'true' }),
          t('ideaAnalyzing'),
        ))
      }
      if (view.phase === 'error') {
        notices.push(h(
          'div',
          { key: 'error', className: 'dsh-snip-idea-error', role: 'alert' },
          h('p', null, t('ideaError', { message: view.message })),
          h(
            'button',
            { type: 'button', className: 'dsh-snip-btn', onClick: () => onAnalyze(true) },
            t('retry'),
          ),
        ))
      }

      let results = null
      if (data !== null && view.phase === 'empty') {
        results = h(
          'div',
          { className: 'dsh-snip-idea-empty' },
          h('h3', null, t('ideaNoHistory')),
          h('p', null, t('ideaNoHistoryBody')),
        )
      } else if (data !== null) {
        const generated = generatedTime(data.generatedAt)
        const meta = []
        if (stats !== undefined) {
          meta.push(h(
            'span',
            { key: 'stats', className: 'dsh-snip-idea-stat' },
            t('ideaStats', {
              sessions: stats.sessions ?? 0,
              prompts: stats.prompts ?? 0,
              unique: stats.unique ?? 0,
            }),
          ))
        }
        if (generated !== '') {
          meta.push(h(
            'span',
            { key: 'generated', className: 'dsh-snip-idea-stat' },
            t('ideaGenerated', { time: generated }),
          ))
        }
        if (data.cached === true) {
          meta.push(h('span', { key: 'cached', className: 'dsh-snip-idea-stat' }, t('ideaCached')))
        }
        const body = []
        if (stats?.truncated === true) {
          body.push(h(
            'p',
            { key: 'truncated', className: 'dsh-snip-idea-note' },
            t('ideaTruncated'),
          ))
        }
        if (typeof data.summary === 'string' && data.summary !== '') {
          body.push(h(
            'div',
            { key: 'summary', className: 'dsh-snip-idea-summary' },
            h('span', { className: 'dsh-snip-eyebrow' }, t('ideaSummary')),
            h('p', null, data.summary),
          ))
        }
        body.push(h(
          'div',
          { key: 'sections', className: 'dsh-snip-idea-sections' },
          reused.length === 0
            ? null
            : h(
              'section',
              { className: 'dsh-snip-idea-section', 'aria-labelledby': 'dsh-snip-reused-title' },
              h(
                'header',
                { className: 'dsh-snip-idea-section-head' },
                h(
                  'div',
                  null,
                  h('h3', { id: 'dsh-snip-reused-title' }, t('ideaReusedTitle')),
                  h('p', null, t('ideaReusedBody')),
                ),
                h('span', { className: 'dsh-snip-idea-count' }, `${reused.length}`),
              ),
              h(
                'div',
                { className: 'dsh-snip-idea-grid' },
                reused.map(item => ideaCard(item, 'reused')),
              ),
            ),
          ideas.length === 0
            ? null
            : h(
              'section',
              { className: 'dsh-snip-idea-section', 'aria-labelledby': 'dsh-snip-ideas-title' },
              h(
                'header',
                { className: 'dsh-snip-idea-section-head' },
                h(
                  'div',
                  null,
                  h('h3', { id: 'dsh-snip-ideas-title' }, t('ideaIdeasTitle')),
                  h('p', null, t('ideaIdeasBody')),
                ),
                h('span', { className: 'dsh-snip-idea-count' }, `${ideas.length}`),
              ),
              h(
                'div',
                { className: 'dsh-snip-idea-grid' },
                ideas.map(item => ideaCard(item, 'ideas')),
              ),
            ),
          cleanup.length === 0
            ? null
            : h(
              'section',
              { className: 'dsh-snip-idea-section', 'aria-labelledby': 'dsh-snip-cleanup-title' },
              h(
                'header',
                { className: 'dsh-snip-idea-section-head' },
                h(
                  'div',
                  null,
                  h('h3', { id: 'dsh-snip-cleanup-title' }, t('ideaCleanupTitle')),
                  h('p', null, t('ideaCleanupBody')),
                ),
                h('span', { className: 'dsh-snip-idea-count' }, `${cleanup.length}`),
              ),
              h(
                'div',
                { className: 'dsh-snip-idea-grid' },
                cleanup.map(item => ideaCard(item, 'cleanup')),
              ),
            ),
          cleanup.length === 0 && reused.length === 0 && ideas.length === 0
            ? h('p', { className: 'dsh-snip-idea-empty' }, t('ideaEmpty'))
            : null,
        ))
        results = h(
          'div',
          { className: 'dsh-snip-idea-results' },
          h('div', { className: 'dsh-snip-idea-meta' }, meta),
          body,
        )
      }

      /**
       * One draft card. Reused cards lead with how often the prompt appeared;
       * idea cards lead with the lens that produced them.
       */
      function ideaCard(item, section) {
        const isSaved = saved.has(item.trigger)
        const isSaving = savingKey === item.key
        return h(
          'article',
          { key: item.key, className: 'dsh-snip-idea-card' },
          h(
            'div',
            { className: 'dsh-snip-idea-card-top' },
            h('code', { className: 'dsh-snip-trigger' }, `/${item.trigger}`),
            h(
              'span',
              { className: 'dsh-snip-idea-badge' },
              section === 'reused'
                ? t('ideaUses', { count: item.uses ?? 1 })
                : section === 'cleanup' ? t('ideaMergeBadge') : (item.lens ?? 'other'),
            ),
          ),
          h('h4', { className: 'dsh-snip-idea-card-title' }, item.title),
          item.description !== ''
            ? h('p', { className: 'dsh-snip-idea-card-desc' }, item.description)
            : null,
          Array.isArray(item.examples) && item.examples.length > 0
            ? h('blockquote', { className: 'dsh-snip-idea-quote' }, `“${item.examples[0]}”`)
            : null,
          typeof item.why === 'string' && item.why !== ''
            ? h(
              'p',
              { className: 'dsh-snip-idea-why' },
              h('span', null, t('ideaWhy')),
              ` ${item.why}`,
            )
            : null,
          Array.isArray(item.merges) && item.merges.length > 0
            ? h(
              'p',
              { className: 'dsh-snip-idea-merges' },
              h('span', null, t('ideaMerges', {
                triggers: item.merges.map(name => `/${name}`).join(', '),
              })),
            )
            : null,
          h('div', { className: 'dsh-snip-idea-body', title: item.body }, item.body),
          h(
            'div',
            { className: 'dsh-snip-idea-actions' },
            h(
              'button',
              { type: 'button', className: 'dsh-snip-btn dsh-snip-btn--ghost', onClick: () => onEdit(item) },
              t('ideaEdit'),
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'dsh-snip-btn dsh-snip-btn--primary',
                disabled: isSaved || savingKey !== null,
                onClick: () => onSave(item),
              },
              h(IconCheck, { size: 12 }),
              isSaved ? t('ideaSavedBadge') : isSaving ? t('ideaSaving') : t('ideaSave'),
            ),
          ),
        )
      }

      return h(
        'div',
        { className: 'dsh-snip-ideas' },
        hero,
        notices.length === 0 ? null : h('div', { className: 'dsh-snip-idea-notices' }, notices),
        results,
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
      const [tab, setTab] = useState(panelMemory.tab === 'ideas' ? 'ideas' : 'library')
      const [query, setQuery] = useState('')
      const [status, setStatus] = useState(null)
      const [busy, setBusy] = useState(false)
      const [errors, setErrors] = useState({})
      const [confirmDelete, setConfirmDelete] = useState(false)
      const [confirmDiscard, setConfirmDiscard] = useState(null)
      const [ideaView, setIdeaView] = useState({ phase: 'idle' })
      const [savingKey, setSavingKey] = useState(null)
      const [savedTriggers, setSavedTriggers] = useState([])
      const triggerRef = useRef(null)
      const editorRef = useRef(null)
      const statusRef = useRef(null)
      const revealEditor = useRef(false)
      const safeConfirmRef = useRef(null)
      const deleteButtonRef = useRef(null)
      const focusTrigger = useRef(false)
      const focusDelete = useRef(false)

      // The main slot supplies this hook. Without it (older shells, tests),
      // the Host still falls back to sessions created inside the window.
      const sessionsById = useStandard(props?.useSessions, state => state?.byId ?? EMPTY_SESSIONS, EMPTY_SESSIONS)
      const recent = useMemo(
        () => recentSessionsOf(sessionsById, Date.now(), catalog.suggestHours),
        [sessionsById, catalog.suggestHours],
      )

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

      // Save and validation feedback belongs to the editor footer. If that
      // status grows past the bottom edge in the stacked layout, keep it
      // visible instead of leaving the user without feedback after an action.
      useEffect(() => {
        if (status === null || revealEditor.current === true) return
        const editor = editorRef.current
        const line = statusRef.current
        if (editor === null || line === null) return
        if (typeof window.getComputedStyle !== 'function') return
        if (window.getComputedStyle(editor).position !== 'static') return
        if (typeof line.scrollIntoView === 'function') {
          line.scrollIntoView({ block: 'nearest', inline: 'nearest' })
        }
      }, [status])

      // In the stacked layout the editor sits after the whole list. Reveal it
      // after choosing, creating, duplicating, or prompting to discard a draft
      // so the click has a visible result. The sticky two-pane editor is
      // already on screen, so it stays put.
      useEffect(() => {
        if (revealEditor.current !== true) return
        revealEditor.current = false
        const editor = editorRef.current
        if (editor === null) return
        if (typeof window.getComputedStyle !== 'function') return
        if (window.getComputedStyle(editor).position !== 'static') return
        if (typeof editor.scrollIntoView === 'function') {
          editor.scrollIntoView({ block: 'start', inline: 'nearest' })
        }
      }, [draft, tab, confirmDiscard])

      // Keep the draft and tab for the next mount, and warn before closing the tab.
      useEffect(() => {
        panelMemory = { selectedId, draft, baseline, tab }
      }, [selectedId, draft, baseline, tab])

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
        revealEditor.current = true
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
          // The confirmation lives in the editor, so show that tab first.
          revealEditor.current = true
          setTab('library')
          setConfirmDiscard({ action: 'new' })
          return
        }
        setTab('library')
        focusTrigger.current = true
        open(blankDraft())
      }

      function choose(snippet) {
        if (busy) return
        if (draft !== null && dirty) {
          revealEditor.current = true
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
        if (pending.action === 'idea') {
          openIdea(pending.item)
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

      /** Load one generated draft into the library editor. */
      function openIdea(item) {
        setTab('library')
        open({
          id: null,
          trigger: item.trigger,
          title: item.title,
          description: item.description,
          aliases: '',
          tags: Array.isArray(item.tags) ? item.tags.join(', ') : '',
          body: item.body,
          kind: 'prompt',
          order: 1000,
          writable: true,
          source: '',
          folder: '',
        })
        focusTrigger.current = true
        setStatus({ kind: 'ok', text: t('ideaDraftLoaded') })
      }

      /** Open a generated draft without dropping unsaved editor changes. */
      function editIdea(item) {
        if (busy) return
        if (draft !== null && dirty) {
          // The discard prompt is part of the library editor.
          revealEditor.current = true
          setTab('library')
          setConfirmDiscard({ action: 'idea', item })
          return
        }
        openIdea(item)
      }

      /** Save one generated draft directly, without opening the editor. */
      async function saveIdea(item) {
        if (savingKey !== null) return
        setSavingKey(item.key)
        setStatus(null)
        try {
          const response = await fetch(SAVE_PATH, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              trigger: item.trigger,
              title: item.title,
              description: item.description,
              tags: Array.isArray(item.tags) ? item.tags : [],
              kind: 'prompt',
              body: item.body,
            }),
          })
          const payload = await response.json().catch(() => ({}))
          if (!response.ok || payload?.ok !== true) {
            throw new Error(typeof payload?.message === 'string' ? payload.message : `HTTP ${response.status}`)
          }
          if (payload.catalog !== undefined) applyCatalog(payload.catalog)
          setSavedTriggers(previous => previous.includes(item.trigger) ? previous : [...previous, item.trigger])
          setStatus({ kind: 'ok', text: t('ideaSaved', { trigger: item.trigger }) })
        } catch (error) {
          setStatus({ kind: 'error', text: t('ideaSaveError', { message: messageOf(error) }) })
        } finally {
          setSavingKey(null)
        }
      }

      /** Ask the Host for one review of the prompts in the last day. */
      async function analyzeIdeas(refresh) {
        if (ideaView.phase === 'loading') return
        setIdeaView({ phase: 'loading' })
        setStatus(null)
        const controller = new AbortController()
        const timer = setTimeout(() => controller.abort(), SUGGEST_TIMEOUT_MS)
        try {
          const response = await fetch(SUGGEST_PATH, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              sessionIds: recent.map(row => row.id),
              hours: catalog.suggestHours,
              refresh: refresh === true,
            }),
            signal: controller.signal,
          })
          const payload = await response.json().catch(() => ({}))
          if (!response.ok || payload?.ok !== true) {
            const unavailable = payload?.error === 'llm-unavailable'
              || payload?.error === 'session-query-unavailable'
              || payload?.error === 'no-route'
            const message = unavailable
              ? t('ideaNoModel')
              : payload?.error === 'timeout'
                ? t('ideaTimeout')
                : typeof payload?.message === 'string' ? payload.message : `HTTP ${response.status}`
            throw new Error(message)
          }
          setIdeaView({ phase: payload.empty === true ? 'empty' : 'ready', data: payload })
        } catch (error) {
          setIdeaView({
            phase: 'error',
            message: controller.signal.aborted ? t('ideaTimeout') : messageOf(error),
          })
        } finally {
          clearTimeout(timer)
        }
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

      const tabBar = h(
        'div',
        { className: 'dsh-snip-tabs', role: 'tablist', 'aria-label': t('title') },
        h(
          'button',
          {
            type: 'button',
            role: 'tab',
            className: `dsh-snip-tab${tab === 'library' ? ' dsh-snip-tab--active' : ''}`,
            'aria-selected': tab === 'library' ? 'true' : 'false',
            onClick: () => {
              setTab('library')
              setStatus(null)
            },
          },
          t('tabLibrary'),
        ),
        h(
          'button',
          {
            type: 'button',
            role: 'tab',
            className: `dsh-snip-tab${tab === 'ideas' ? ' dsh-snip-tab--active' : ''}`,
            'aria-selected': tab === 'ideas' ? 'true' : 'false',
            onClick: () => {
              setTab('ideas')
              setStatus(null)
            },
          },
          h(IconSpark, { size: 11 }),
          t('tabIdeas'),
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

      const statusLine = status === null
        ? null
        : h('p', {
          ref: statusRef,
          className: `dsh-snip-status${status.kind === 'error' ? ' dsh-snip-status--error' : ''}`,
        }, status.text)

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
          { className: 'dsh-snip-editor', ref: editorRef },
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
          statusLine,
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
          'aria-busy': busy || ideaView.phase === 'loading' ? 'true' : undefined,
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
          tabBar,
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
          tab === 'library' && draft !== null ? null : statusLine,
          tab === 'library'
            ? h(
              'div',
              { className: 'dsh-snip-library' },
              warnings,
              h('div', { className: 'dsh-snip-body' }, list, editor),
            )
            : h(IdeasPane, {
              t,
              view: ideaView,
              recent,
              hours: catalog.suggestHours,
              onAnalyze: analyzeIdeas,
              onEdit: editIdea,
              onSave: saveIdea,
              savingKey,
              savedTriggers,
            }),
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
  width: 100%; height: 100%; min-height: 0;
  margin: 0; padding: 0;
  container-type: inline-size; container-name: dsh-snip;
  overflow-x: hidden; overflow-y: auto;
  overscroll-behavior: contain;
  background: var(--snip-canvas);
  color: var(--dsw-alias-label-primary);
  font-size: 13px; line-height: 1.5;
  overflow-wrap: anywhere;
}
.dsh-snip-page *, .dsh-snip-page *::before, .dsh-snip-page *::after { box-sizing: border-box; }
.dsh-snip-page :is(button, input, textarea) { font-family: inherit; }
.dsh-snip-inner {
  --snip-pad-top: 22px; --snip-pad-inline: 26px; --snip-pad-bottom: 26px;
  display: flex; flex: 1 1 auto; flex-direction: column; gap: 16px;
  width: 100%; max-width: 1480px; min-width: 0; margin: 0 auto;
  /* When the host collapses its sidebar, the window controls and the reopen
     seat occupy the page's top-left corner. Keep the header out of that band;
     min() makes the host's leading clearance count only when it is published,
     so the normal, sidebar-open inset is unchanged. */
  padding:
    max(var(--snip-pad-top), min(var(--dsh-frame-leading-clearance, 0px), calc(var(--dsh-frame-top-clearance, 0px) + 16px)))
    var(--snip-pad-inline)
    var(--snip-pad-bottom)
    max(var(--snip-pad-inline), var(--dsh-frame-leading-clearance, 0px));
}
.dsh-snip-sr {
  position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0;
  overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0;
}

/* Header */
.dsh-snip-head { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 16px; min-width: 0; }
.dsh-snip-head-main { display: flex; flex: 1 1 240px; align-items: center; gap: 12px; max-width: 100%; min-width: 0; }
.dsh-snip-head-icon {
  display: grid; place-items: center; flex: none;
  width: 42px; height: 42px; border-radius: var(--dsw-radius-md);
  background: var(--snip-accent); color: var(--snip-on-accent);
  box-shadow: 0 8px 18px color-mix(in srgb, var(--snip-accent) 24%, transparent);
}
.dsh-snip-head-text { flex: 1 1 auto; min-width: 0; max-width: 100%; }
.dsh-snip-eyebrow {
  display: block; margin-bottom: 4px;
  color: var(--snip-accent); font-size: 9.6px; font-weight: 650; letter-spacing: 0.17em;
}
.dsh-snip-title { margin: 0; font-size: 25px; font-weight: 660; line-height: 1.12; letter-spacing: -0.03em; }
.dsh-snip-sub { margin: 3px 0 0; color: var(--snip-ink-2); font-size: 12.4px; overflow-wrap: anywhere; }
.dsh-snip-head-actions {
  display: flex; flex: 0 1 auto; flex-wrap: wrap; align-items: center; justify-content: flex-end;
  gap: 8px; max-width: 100%; min-width: 0; margin-left: auto;
}
.dsh-snip-tabs {
  display: inline-flex; align-self: flex-start; gap: 3px;
  max-width: 100%; padding: 4px;
  overflow-x: auto;
  border: 1px solid var(--snip-line); border-radius: 999px;
  background: var(--snip-inset);
}
.dsh-snip-tab {
  display: inline-flex; flex: none; align-items: center; gap: 6px;
  height: 30px; padding: 0 15px;
  border: 0; border-radius: 999px;
  background: transparent; color: var(--snip-ink-2);
  font-size: 12px; font-weight: 550; line-height: 1; white-space: nowrap;
  cursor: pointer;
  transition: background 0.16s ease, color 0.16s ease, box-shadow 0.16s ease;
}
.dsh-snip-tab:hover { color: var(--dsw-alias-label-primary); }
.dsh-snip-tab--active {
  background: var(--snip-card); color: var(--dsw-alias-label-primary);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06), 0 6px 16px rgba(0, 0, 0, 0.05);
}

/* Buttons */
.dsh-snip-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  max-width: 100%; min-width: 0;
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
  min-width: 0; max-width: 100%;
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
  min-width: 0; max-width: 100%;
  padding: 10px 12px; border: 1px solid var(--snip-line-strong); border-radius: var(--dsw-radius-md);
  background: var(--snip-inset);
}
.dsh-snip-confirm p { flex: 1 1 200px; min-width: 0; margin: 0; font-size: 12.5px; }
.dsh-snip-confirm-actions { display: flex; flex-wrap: wrap; gap: 6px; margin-left: auto; }
.dsh-snip-confirm-text { flex: 1 1 140px; min-width: 0; font-size: 12px; color: var(--snip-ink-2); }

/* Body: cards + inspector */
.dsh-snip-library { display: flex; flex: 1 1 auto; flex-direction: column; gap: 16px; min-width: 0; }
.dsh-snip-body {
  display: grid; grid-template-columns: minmax(0, 1fr) minmax(430px, 500px);
  gap: 18px; align-items: start; min-width: 0; max-width: 100%;
}
.dsh-snip-body > * { min-width: 0; max-width: 100%; }
.dsh-snip-list { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.dsh-snip-search { flex: none; min-width: 0; max-width: 100%; }
.dsh-snip-search .dsh-snip-input {
  height: 40px; padding: 0 16px;
  border: 1px solid var(--snip-line); border-radius: 999px;
  background: var(--snip-card); color: var(--dsw-alias-label-primary);
  font-size: 12.5px;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05), 0 8px 22px rgba(0, 0, 0, 0.045);
}
.dsh-snip-search .dsh-snip-input:focus { box-shadow: 0 0 0 3px var(--snip-accent-tint), 0 8px 22px rgba(0, 0, 0, 0.045); }
.dsh-snip-cards { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; min-width: 0; max-width: 100%; }
.dsh-snip-cards > div { display: flex; min-width: 0; max-width: 100%; }
.dsh-snip-card {
  flex: 1 1 auto;
  display: flex; flex-direction: column; align-items: flex-start; gap: 7px;
  width: 100%; max-width: 100%; min-width: 0; overflow: hidden;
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
.dsh-snip-card-top { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; width: 100%; min-width: 0; }
.dsh-snip-trigger {
  flex: 0 1 auto; overflow: hidden; min-width: 0; max-width: 100%;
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
  overflow: hidden; width: 100%; max-width: 100%; min-width: 0;
  color: var(--dsw-alias-label-primary);
  font-size: 13.4px; font-weight: 600; letter-spacing: -0.006em;
  text-overflow: ellipsis; white-space: nowrap;
}
.dsh-snip-card-desc {
  display: -webkit-box; overflow: hidden; width: 100%; max-width: 100%; min-width: 0;
  color: var(--snip-ink-2); font-size: 11.6px; line-height: 1.45;
  -webkit-line-clamp: 2; -webkit-box-orient: vertical;
}
.dsh-snip-tags { display: flex; flex-wrap: wrap; gap: 4px; max-width: 100%; min-width: 0; margin-top: 2px; }
.dsh-snip-tag {
  overflow: hidden; max-width: 100%; padding: 2px 7px; border-radius: 999px;
  background: var(--snip-inset); color: var(--snip-ink-3);
  font-size: 9.6px; font-style: normal; letter-spacing: 0.02em; white-space: nowrap;
  text-overflow: ellipsis;
}
.dsh-snip-hint { margin: 4px 2px 10px; color: var(--snip-ink-2); font-size: 12px; }

/* Inspector */
.dsh-snip-editor {
  position: sticky; top: 0;
  display: flex; flex-direction: column; gap: 13px;
  width: 100%; max-width: 100%; min-width: 0;
  padding: 18px 20px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent);
  border-radius: var(--dsw-radius-xl);
  background: var(--snip-card);
  box-shadow: var(--snip-shadow);
}
.dsh-snip-fields { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 12px 14px; min-width: 0; }
.dsh-snip-field { display: flex; flex-direction: column; gap: 5px; min-width: 0; max-width: 100%; }
.dsh-snip-field--wide { grid-column: 1 / -1; }
.dsh-snip-label { color: var(--snip-ink-3); font-size: 9.6px; font-weight: 650; letter-spacing: 0.11em; text-transform: uppercase; }
.dsh-snip-field-hint {
  overflow: hidden; max-width: 100%; margin: 0;
  color: var(--snip-ink-3); font-size: 10.1px;
  text-overflow: ellipsis; white-space: nowrap;
}
.dsh-snip-field-error { margin: 0; color: var(--dsw-alias-state-error-primary); font-size: 11px; }
.dsh-snip-input, .dsh-snip-textarea {
  width: 100%; max-width: 100%; min-width: 0; padding: 9px 12px;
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
  min-width: 0; max-width: 100%;
  padding-top: 12px; border-top: 1px solid var(--snip-line);
}
.dsh-snip-foot > .dsh-snip-status { flex: 1 0 100%; }
.dsh-snip-foot-info { display: flex; flex: 1 1 200px; align-items: center; gap: 8px; min-width: 0; max-width: 100%; font-size: 11px; color: var(--snip-ink-3); }
.dsh-snip-dirty {
  display: inline-flex; flex: none; align-items: center; height: 20px; padding: 0 8px;
  border-radius: 999px; background: var(--snip-accent-tint);
  color: var(--snip-accent); font-weight: 600; white-space: nowrap;
}
.dsh-snip-path { flex: 0 1 auto; overflow: hidden; min-width: 0; max-width: 100%; text-overflow: ellipsis; white-space: nowrap; }
.dsh-snip-foot-actions { display: flex; flex: 0 1 auto; flex-wrap: wrap; align-items: center; gap: 8px; min-width: 0; max-width: 100%; margin-left: auto; }
/* Ideas */
.dsh-snip-ideas { display: flex; flex-direction: column; gap: 16px; width: 100%; max-width: 1120px; min-width: 0; }
.dsh-snip-idea-hero {
  display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 22px; align-items: end;
  min-width: 0; max-width: 100%;
  padding: 24px 26px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent);
  border-radius: var(--dsw-radius-xl);
  background:
    radial-gradient(120% 150% at 100% 0%, var(--snip-accent-tint), transparent 58%),
    var(--snip-card);
  box-shadow: var(--snip-shadow);
}
.dsh-snip-idea-hero > * { min-width: 0; max-width: 100%; }
.dsh-snip-idea-title { margin: 4px 0 7px; font-size: 22px; font-weight: 650; line-height: 1.16; letter-spacing: -0.026em; }
.dsh-snip-idea-copy { max-width: 640px; margin: 0; color: var(--snip-ink-2); font-size: 12.6px; line-height: 1.55; }
.dsh-snip-idea-scope-row { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 12px; }
.dsh-snip-idea-scope {
  display: inline-flex; align-items: center; min-height: 22px; max-width: 100%; padding: 3px 9px;
  border: 1px solid var(--snip-line); border-radius: 999px;
  background: var(--snip-card); color: var(--snip-ink-2);
  font-size: 10.4px; font-weight: 550; line-height: 1.35;
}
.dsh-snip-idea-privacy { max-width: 620px; margin: 9px 0 0; color: var(--snip-ink-3); font-size: 10.6px; line-height: 1.5; }
.dsh-snip-idea-hero-actions { display: flex; flex-direction: column; flex-wrap: wrap; align-items: flex-end; gap: 7px; min-width: 0; max-width: 100%; }
.dsh-snip-idea-hint { max-width: min(230px, 100%); color: var(--snip-ink-3); font-size: 10.2px; line-height: 1.4; text-align: right; }
.dsh-snip-idea-notices { display: flex; flex-direction: column; gap: 10px; }
.dsh-snip-idea-loading {
  display: flex; align-items: center; gap: 9px; min-width: 0; max-width: 100%; margin: 0;
  padding: 12px 14px; border: 1px solid var(--snip-line); border-radius: var(--dsw-radius-md);
  background: var(--snip-card); color: var(--snip-ink-2); font-size: 12.2px;
}
.dsh-snip-spinner {
  flex: none; width: 13px; height: 13px;
  border: 2px solid var(--snip-line-strong); border-top-color: var(--snip-accent);
  border-radius: 50%; animation: dsh-snip-spin 0.8s linear infinite;
}
@keyframes dsh-snip-spin { to { transform: rotate(360deg); } }
.dsh-snip-idea-error {
  display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px;
  min-width: 0; max-width: 100%;
  padding: 12px 14px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 34%, transparent);
  border-radius: var(--dsw-radius-md);
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, var(--snip-card));
  color: var(--dsw-alias-state-error-primary); font-size: 12px;
}
.dsh-snip-idea-error p { flex: 1 1 200px; min-width: 0; margin: 0; overflow-wrap: anywhere; }
.dsh-snip-idea-error .dsh-snip-btn { margin-left: auto; color: var(--dsw-alias-state-error-primary); }
.dsh-snip-idea-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.dsh-snip-idea-stat {
  display: inline-flex; align-items: center; min-height: 24px; max-width: 100%; padding: 3px 10px;
  border-radius: 999px; background: var(--snip-inset); color: var(--snip-ink-2);
  font-size: 10.6px; font-weight: 500; line-height: 1.35;
}
.dsh-snip-idea-note { margin: 0; color: var(--snip-ink-3); font-size: 11px; }
.dsh-snip-idea-summary {
  min-width: 0; max-width: 100%;
  padding: 16px 18px;
  border: 1px solid var(--snip-line); border-left: 3px solid var(--snip-accent);
  border-radius: var(--dsw-radius-lg);
  background: var(--snip-card);
}
.dsh-snip-idea-summary p { margin: 5px 0 0; font-size: 13.4px; font-weight: 520; line-height: 1.55; }
.dsh-snip-idea-sections { display: flex; flex-direction: column; gap: 20px; }
.dsh-snip-idea-section { display: flex; flex-direction: column; gap: 10px; }
.dsh-snip-idea-section-head { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 6px 12px; min-width: 0; }
.dsh-snip-idea-section-head > div { flex: 1 1 220px; min-width: 0; max-width: 100%; }
.dsh-snip-idea-section-head h3 { margin: 0; font-size: 15px; font-weight: 620; letter-spacing: -0.012em; }
.dsh-snip-idea-section-head p { margin: 3px 0 0; color: var(--snip-ink-2); font-size: 11.6px; }
.dsh-snip-idea-count {
  display: inline-flex; flex: none; align-items: center; justify-content: center;
  min-width: 24px; height: 22px; margin-left: auto; padding: 0 7px;
  border-radius: 999px; background: var(--snip-accent-tint); color: var(--snip-accent);
  font-size: 10.6px; font-weight: 650;
}
.dsh-snip-idea-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; min-width: 0; }
.dsh-snip-idea-grid > * { min-width: 0; max-width: 100%; }
.dsh-snip-idea-card {
  display: flex; flex-direction: column; gap: 8px; min-width: 0;
  padding: 16px 17px 15px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent);
  border-radius: var(--dsw-radius-lg);
  background: var(--snip-card);
  box-shadow: var(--snip-shadow);
}
.dsh-snip-idea-card-top { display: flex; align-items: center; gap: 7px; min-width: 0; }
.dsh-snip-idea-card-top .dsh-snip-trigger { flex: 0 1 auto; }
.dsh-snip-idea-badge {
  margin-left: auto; flex: none;
  padding: 3px 8px; border-radius: 999px;
  background: var(--snip-inset); color: var(--snip-ink-2);
  font-size: 9.5px; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase;
  white-space: nowrap;
}
.dsh-snip-idea-card-title { margin: 1px 0 0; font-size: 14px; font-weight: 620; letter-spacing: -0.01em; }
.dsh-snip-idea-card-desc { margin: 0; color: var(--snip-ink-2); font-size: 11.8px; line-height: 1.5; }
.dsh-snip-idea-quote {
  margin: 0; padding: 2px 0 2px 10px;
  border-left: 2px solid var(--snip-line-strong);
  color: var(--snip-ink-3); font-size: 11.2px; font-style: italic; line-height: 1.5;
}
.dsh-snip-idea-why { margin: 0; color: var(--snip-ink-2); font-size: 11.2px; line-height: 1.5; }
.dsh-snip-idea-why span, .dsh-snip-idea-merges span {
  color: var(--snip-ink-3); font-size: 9.4px; font-weight: 650; letter-spacing: 0.09em;
  text-transform: uppercase;
}
.dsh-snip-idea-merges { margin: 0; color: var(--snip-ink-2); font-size: 11.2px; line-height: 1.5; }
.dsh-snip-idea-body {
  display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 5;
  overflow: hidden;
  margin-top: 2px; padding: 10px 12px;
  border-radius: var(--dsw-radius-md);
  background: var(--snip-inset); color: var(--snip-ink-2);
  font-family: var(--ds-font-family-code); font-size: 11px; line-height: 1.55;
  white-space: pre-wrap; overflow-wrap: anywhere;
}
.dsh-snip-idea-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: auto; padding-top: 6px; }
.dsh-snip-idea-actions .dsh-snip-btn { height: 32px; padding: 0 12px; font-size: 11.8px; }
.dsh-snip-idea-actions .dsh-snip-btn--ghost { margin-right: auto; }
.dsh-snip-idea-empty {
  margin: 0; padding: 26px 24px;
  border: 1px dashed var(--snip-line-strong); border-radius: var(--dsw-radius-lg);
  color: var(--snip-ink-2); font-size: 12.2px; text-align: center;
}
.dsh-snip-idea-empty h3 { margin: 0 0 5px; color: var(--dsw-alias-label-primary); font-size: 14.5px; }
.dsh-snip-idea-empty p { margin: 0; }
.dsh-snip-empty {
  display: flex; flex-direction: column; align-items: center; gap: 8px;
  width: 100%; min-width: 0; max-width: 100%;
  padding: 54px 24px;
  border: 1px dashed var(--snip-line-strong); border-radius: var(--dsw-radius-xl);
  background: color-mix(in srgb, var(--snip-card) 72%, transparent);
  color: var(--snip-ink-2); text-align: center;
}
.dsh-snip-empty h2 { margin: 2px 0 0; color: var(--dsw-alias-label-primary); font-size: 14.5px; font-weight: 600; }
.dsh-snip-empty p { margin: 0 0 6px; max-width: min(420px, 100%); font-size: 12px; }

/* The page lives in the harness's main pane, beside a sidebar. Viewport
   breakpoints therefore miss the width that is actually available to this
   panel; respond to the page container instead. */
@container dsh-snip (max-width: 1180px) {
  .dsh-snip-body { grid-template-columns: minmax(0, 1fr) minmax(340px, 400px); gap: 16px; }
  .dsh-snip-inner { --snip-pad-top: 20px; --snip-pad-inline: 20px; --snip-pad-bottom: 22px; }
  .dsh-snip-idea-hero { gap: 16px; padding: 20px 22px; }
}
/* While both panes share the row, a two-up card grid leaves too little room
   for a title and trigger. Keep the list one-up until the panes stack. */
@container dsh-snip (max-width: 1080px) {
  .dsh-snip-cards { grid-template-columns: minmax(0, 1fr); }
}
@container dsh-snip (max-width: 860px) {
  .dsh-snip-body { grid-template-columns: minmax(0, 1fr); }
  .dsh-snip-editor { position: static; }
  .dsh-snip-cards { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .dsh-snip-inner { --snip-pad-top: 18px; --snip-pad-inline: 16px; --snip-pad-bottom: 22px; }
  .dsh-snip-title { font-size: 22px; }
  .dsh-snip-idea-hero { grid-template-columns: minmax(0, 1fr); align-items: start; }
  .dsh-snip-idea-hero-actions { align-items: flex-start; }
  .dsh-snip-idea-hint { max-width: none; text-align: left; }
}
@container dsh-snip (max-width: 680px) {
  .dsh-snip-idea-grid { grid-template-columns: minmax(0, 1fr); }
}
@container dsh-snip (max-width: 620px) {
  .dsh-snip-cards { grid-template-columns: minmax(0, 1fr); }
  .dsh-snip-fields { grid-template-columns: minmax(0, 1fr); }
  .dsh-snip-inner { --snip-pad-top: 16px; --snip-pad-inline: 14px; --snip-pad-bottom: 20px; gap: 14px; }
  .dsh-snip-editor { gap: 12px; padding: 16px; }
  .dsh-snip-idea-hero { padding: 16px 18px; }
}
@container dsh-snip (max-width: 560px) {
  .dsh-snip-head { gap: 10px 12px; }
  .dsh-snip-head-actions { width: 100%; justify-content: flex-start; margin-left: 0; }
  .dsh-snip-title { font-size: 20px; }
  .dsh-snip-foot-actions { margin-left: 0; }
  .dsh-snip-empty { padding: 36px 16px; }
  .dsh-snip-idea-actions .dsh-snip-btn--ghost { margin-right: 0; }
}
@container dsh-snip (max-width: 380px) {
  .dsh-snip-head-actions { align-items: stretch; flex-direction: column; }
  .dsh-snip-head-actions .dsh-snip-btn { width: 100%; }
  .dsh-snip-confirm-actions { width: 100%; margin-left: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .dsh-snip-page * { transition: none !important; }
  .dsh-snip-spinner { animation: none; }
}
`

    /** Styles for the bundle Settings tab; colours come from host tokens only. */
    const SETTINGS_CSS = [
      '.dsh-snip-settings{display:grid;gap:12px;max-width:760px;padding:4px 0 12px;font-size:13px;line-height:1.5;color:var(--dsw-alias-label-primary)}',
      '.dsh-snip-settings *{box-sizing:border-box}',
      '.dsh-snip-settings-title{margin:0;font-size:15px;font-weight:600;line-height:22px}',
      '.dsh-snip-settings-intro{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}',
      '.dsh-snip-settings-form{display:grid;gap:14px}',
      '.dsh-snip-settings-field{display:grid;gap:5px;min-width:0}',
      '.dsh-snip-settings-label{font-size:11px;line-height:16px;font-weight:600;color:var(--dsw-alias-label-secondary)}',
      '.dsh-snip-settings-input{width:100%;min-height:32px;padding:5px 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px}',
      '.dsh-snip-settings-input:focus{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-1px}',
      '.dsh-snip-settings-textarea{resize:vertical;min-height:84px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;line-height:1.6}',
      '.dsh-snip-settings-note{display:block;font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary)}',
      '.dsh-snip-settings-check{display:flex;align-items:flex-start;gap:8px;cursor:pointer}',
      '.dsh-snip-settings-check input{margin:2px 0 0;accent-color:var(--dsw-alias-brand-primary)}',
      '.dsh-snip-settings-check-label{display:block;font-size:12.5px;line-height:18px;font-weight:500}',
      '.dsh-snip-settings-facts{display:grid;gap:8px;padding:10px 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-2)}',
      '.dsh-snip-settings-fact{display:grid;gap:3px;min-width:0}',
      '.dsh-snip-settings-list{margin:0;padding-left:16px;font-size:11.5px;line-height:17px;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}',
      '.dsh-snip-settings-path{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11.5px;overflow-wrap:anywhere}',
      '.dsh-snip-settings-warn{font-size:11px;line-height:16px;color:var(--dsw-alias-state-warn-primary)}',
      '.dsh-snip-settings-group{display:grid;gap:10px;min-width:0;margin:0;padding:12px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px}',
      '.dsh-snip-settings-legend{padding:0 4px;font-size:11px;font-weight:600;color:var(--dsw-alias-label-secondary)}',
      '.dsh-snip-settings-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 14px}',
      '.dsh-snip-settings-error{margin:0;font-size:11.5px;line-height:17px;color:var(--dsw-alias-state-error-primary)}',
      '.dsh-snip-settings-failed{display:flex;align-items:center;gap:10px;flex-wrap:wrap}',
      '.dsh-snip-settings-actions{display:flex;align-items:center;justify-content:flex-end;gap:12px}',
      '.dsh-snip-settings-status{font-size:11.5px;line-height:17px;color:var(--dsw-alias-label-secondary)}',
      '.dsh-snip-settings-btn{display:inline-flex;align-items:center;justify-content:center;min-height:32px;padding:4px 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:18px;cursor:pointer}',
      '.dsh-snip-settings-btn--primary{border-color:transparent;background:var(--dsw-alias-brand-primary);color:var(--dsw-alias-label-primary-inverted);font-weight:500}',
      '.dsh-snip-settings-btn:disabled{opacity:.5;cursor:default}',
      '.dsh-snip-settings-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}',
      '@media (max-width:640px){.dsh-snip-settings-grid{grid-template-columns:minmax(0,1fr)}}',
    ].join('')

    /**
     * Plugin settings on My Plugins -> Snippets -> Settings. Snippet folders,
     * the save directory, and the Ideas window live in the Loader row config;
     * this form reads and writes them through the Host's /snippets/settings
     * endpoint, which persists them with the profile's config editor.
     */
    function SnippetsSettings({ t }) {
      const [current, setCurrent] = useState(null)
      const [directories, setDirectories] = useState('')
      const [replaceDefaults, setReplaceDefaults] = useState(false)
      const [writeDirectory, setWriteDirectory] = useState('')
      const [provider, setProvider] = useState('')
      const [model, setModel] = useState('')
      const [windowHours, setWindowHours] = useState('')
      const [status, setStatus] = useState('')
      const [saving, setSaving] = useState(false)
      const alive = useRef(true)

      function applyValue(value) {
        setCurrent(value)
        setDirectories((Array.isArray(value?.directories) ? value.directories : []).join('\n'))
        setReplaceDefaults(value?.replaceDefaults === true)
        setWriteDirectory(typeof value?.writeDirectory === 'string' ? value.writeDirectory : '')
        setProvider(typeof value?.suggest?.provider === 'string' ? value.suggest.provider : '')
        setModel(typeof value?.suggest?.model === 'string' ? value.suggest.model : '')
        setWindowHours(String(value?.suggest?.windowHours ?? ''))
      }

      async function load() {
        setCurrent(null)
        setStatus('')
        try {
          const response = await fetch(SETTINGS_PATH, { headers: { accept: 'application/json' } })
          if (!response.ok) throw new Error('HTTP ' + response.status)
          const value = await response.json()
          if (alive.current !== true) return
          applyValue(value)
        } catch {
          if (alive.current !== true) return
          setCurrent(false)
        }
      }

      useEffect(() => {
        alive.current = true
        void load()
        return () => { alive.current = false }
      }, [])

      const loaded = current !== null && typeof current === 'object'
      const savedDirectories = loaded && Array.isArray(current.directories) ? current.directories : []
      const nextDirectories = directories.split('\n').map(entry => entry.trim()).filter(entry => entry !== '')
      const hours = Number(windowHours)
      const hoursValid = windowHours !== '' && Number.isInteger(hours) && hours >= 1 && hours <= 168
      const routeValid = (provider.trim() === '') === (model.trim() === '')
      const valid = hoursValid && routeValid
      const savedProvider = loaded && typeof current.suggest?.provider === 'string' ? current.suggest.provider : ''
      const savedModel = loaded && typeof current.suggest?.model === 'string' ? current.suggest.model : ''
      const savedWriteDirectory = loaded && typeof current.writeDirectory === 'string' ? current.writeDirectory : ''
      const savedHours = loaded ? current.suggest?.windowHours : undefined
      const dirty = loaded && (
        JSON.stringify(nextDirectories) !== JSON.stringify(savedDirectories)
        || replaceDefaults !== (current.replaceDefaults === true)
        || writeDirectory.trim() !== savedWriteDirectory
        || provider.trim() !== savedProvider
        || model.trim() !== savedModel
        || hours !== savedHours
      )

      async function save(event) {
        if (event !== undefined && typeof event.preventDefault === 'function') event.preventDefault()
        if (!dirty || saving || !valid || !loaded) return
        const changes = {}
        if (JSON.stringify(nextDirectories) !== JSON.stringify(savedDirectories)) changes.directories = nextDirectories
        if (replaceDefaults !== (current.replaceDefaults === true)) changes.replaceDefaults = replaceDefaults
        if (writeDirectory.trim() !== savedWriteDirectory) changes.writeDirectory = writeDirectory.trim()
        if (provider.trim() !== savedProvider || model.trim() !== savedModel) {
          changes.provider = provider.trim()
          changes.model = model.trim()
        }
        if (hours !== savedHours) changes.windowHours = hours
        setSaving(true)
        setStatus('settingsSaving')
        try {
          const response = await fetch(SETTINGS_PATH, {
            method: 'POST',
            headers: { 'content-type': 'application/json', accept: 'application/json' },
            body: JSON.stringify(changes),
          })
          if (!response.ok) throw new Error('HTTP ' + response.status)
          const value = await response.json()
          if (alive.current !== true) return
          applyValue(value)
          setStatus('settingsSaved')
        } catch {
          if (alive.current !== true) return
          setStatus('settingsSaveFailed')
        } finally {
          if (alive.current === true) setSaving(false)
        }
      }

      const effective = loaded && current.effective !== null && typeof current.effective === 'object'
        ? current.effective
        : null
      const scanned = effective !== null && Array.isArray(effective.directories) ? effective.directories : []
      const effectiveWrite = effective !== null && typeof effective.writeDirectory === 'string'
        ? effective.writeDirectory
        : ''

      return h('div', { className: 'dsh-snip-settings' },
        h('style', null, SETTINGS_CSS),
        h('h3', { className: 'dsh-snip-settings-title' }, t('settingsTitle')),
        h('p', { className: 'dsh-snip-settings-intro' }, t('settingsIntro')),
        current === null && h('div', { className: 'dsh-snip-settings-note', role: 'status' }, t('settingsLoading')),
        current === false && h('div', { className: 'dsh-snip-settings-failed', role: 'status' },
          h('span', null, t('settingsLoadFailed')),
          h('button', { type: 'button', className: 'dsh-snip-settings-btn', onClick: () => { void load() } }, t('settingsRetry')),
        ),
        loaded && h('form', { className: 'dsh-snip-settings-form', onSubmit: save },
          h('label', { className: 'dsh-snip-settings-field' },
            h('span', { className: 'dsh-snip-settings-label' }, t('settingsDirectories')),
            h('textarea', {
              className: 'dsh-snip-settings-input dsh-snip-settings-textarea',
              value: directories,
              rows: 3,
              spellCheck: false,
              onChange: (event) => { setDirectories(event.target.value); setStatus('') },
            }),
            h('span', { className: 'dsh-snip-settings-note' }, t('settingsDirectoriesNote')),
          ),
          h('label', { className: 'dsh-snip-settings-check' },
            h('input', {
              type: 'checkbox',
              checked: replaceDefaults,
              onChange: (event) => { setReplaceDefaults(event.target.checked === true); setStatus('') },
            }),
            h('span', null,
              h('span', { className: 'dsh-snip-settings-check-label' }, t('settingsReplaceDefaults')),
              h('span', { className: 'dsh-snip-settings-note' }, t('settingsReplaceDefaultsNote')),
            ),
          ),
          h('label', { className: 'dsh-snip-settings-field' },
            h('span', { className: 'dsh-snip-settings-label' }, t('settingsWriteDirectory')),
            h('input', {
              type: 'text',
              className: 'dsh-snip-settings-input',
              value: writeDirectory,
              spellCheck: false,
              placeholder: '~/.dsh/snippets',
              onChange: (event) => { setWriteDirectory(event.target.value); setStatus('') },
            }),
            h('span', { className: 'dsh-snip-settings-note' }, t('settingsWriteDirectoryNote')),
          ),
          h('div', { className: 'dsh-snip-settings-facts' },
            h('div', { className: 'dsh-snip-settings-fact' },
              h('span', { className: 'dsh-snip-settings-label' }, t('settingsScanned')),
              h('ul', { className: 'dsh-snip-settings-list' },
                ...(scanned.length === 0
                  ? [h('li', { key: 'none' }, '—')]
                  : scanned.map(directory => h('li', { key: directory }, directory))),
              ),
            ),
            effective !== null && h('div', { className: 'dsh-snip-settings-fact' },
              h('span', { className: 'dsh-snip-settings-label' }, t('settingsSavesTo')),
              h('code', { className: 'dsh-snip-settings-path' }, effectiveWrite),
              effective.writable === false && h('span', { className: 'dsh-snip-settings-warn' }, t('settingsNotWritable')),
            ),
          ),
          h('fieldset', { className: 'dsh-snip-settings-group' },
            h('legend', { className: 'dsh-snip-settings-legend' }, t('settingsIdeas')),
            h('div', { className: 'dsh-snip-settings-grid' },
              h('label', { className: 'dsh-snip-settings-field' },
                h('span', { className: 'dsh-snip-settings-label' }, t('settingsProvider')),
                h('input', {
                  type: 'text',
                  className: 'dsh-snip-settings-input',
                  value: provider,
                  spellCheck: false,
                  onChange: (event) => { setProvider(event.target.value); setStatus('') },
                }),
              ),
              h('label', { className: 'dsh-snip-settings-field' },
                h('span', { className: 'dsh-snip-settings-label' }, t('settingsModel')),
                h('input', {
                  type: 'text',
                  className: 'dsh-snip-settings-input',
                  value: model,
                  spellCheck: false,
                  onChange: (event) => { setModel(event.target.value); setStatus('') },
                }),
              ),
              h('label', { className: 'dsh-snip-settings-field' },
                h('span', { className: 'dsh-snip-settings-label' }, t('settingsWindowHours')),
                h('input', {
                  type: 'number',
                  min: 1,
                  max: 168,
                  step: 1,
                  className: 'dsh-snip-settings-input',
                  value: windowHours,
                  onChange: (event) => { setWindowHours(event.target.value); setStatus('') },
                }),
                h('span', { className: 'dsh-snip-settings-note' }, t('settingsWindowHoursNote')),
              ),
            ),
            h('span', { className: 'dsh-snip-settings-note' }, t('settingsModelNote')),
          ),
          !valid && h('p', { className: 'dsh-snip-settings-error', role: 'alert' }, t('settingsInvalid')),
          h('div', { className: 'dsh-snip-settings-actions' },
            h('div', { className: 'dsh-snip-settings-status', role: 'status' }, status === '' ? '' : t(status)),
            h('button', {
              type: 'submit',
              className: 'dsh-snip-settings-btn dsh-snip-settings-btn--primary',
              disabled: !dirty || !valid || saving,
            }, t(saving ? 'settingsSaving' : 'settingsSave')),
          ),
        ),
      )
    }

    /** Styles for the right-rail version card; host tokens only. */
    const VERSION_CSS = [
      '.snip-version{display:flex;flex-direction:column;gap:12px;min-width:0;max-width:720px;margin-top:24px;padding-top:20px;border-top:.5px solid var(--dsw-alias-border-l2)}',
      '.snip-version__head{display:flex;align-items:center;justify-content:space-between;gap:12px}',
      '.snip-version__title{margin:0;font-size:13px;font-weight:600;line-height:20px;color:var(--dsw-alias-label-primary)}',
      '.snip-version__check{display:inline-flex;align-items:center;gap:6px;flex:0 0 auto;padding:4px 8px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:18px;cursor:pointer}',
      '.snip-version__check:disabled{opacity:.5;cursor:default}',
      '.snip-version__check:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}',
      '.snip-version__panel{display:flex;align-items:center;gap:12px;padding:12px 14px;border:.5px solid var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-alias-bg-layer-2)}',
      '.snip-version__glyph{display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;width:28px;height:28px;border-radius:50%;background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 14%,transparent);color:var(--dsw-alias-state-success-primary)}',
      '.snip-version__glyph[data-tone="info"]{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 14%,transparent);color:var(--dsw-alias-brand-primary)}',
      '.snip-version__glyph[data-tone="warn"]{background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 16%,transparent);color:var(--dsw-alias-state-warn-primary)}',
      '.snip-version__glyph[data-tone="error"]{background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 14%,transparent);color:var(--dsw-alias-state-error-primary)}',
      '.snip-version__text{display:grid;gap:2px;min-width:0}',
      '.snip-version__status{font-size:13px;font-weight:500;line-height:20px;color:var(--dsw-alias-label-primary)}',
      '.snip-version__sub{font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary)}',
      '.snip-version__facts{display:flex;flex-wrap:wrap;gap:12px 40px;margin:0}',
      '.snip-version__fact{display:grid;gap:2px}',
      '.snip-version__fact dt{font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary)}',
      '.snip-version__fact dd{margin:0;font-size:13px;line-height:20px;color:var(--dsw-alias-label-primary);font-variant-numeric:tabular-nums}',
      '.snip-version__footer{display:grid;gap:6px}',
      '.snip-version__link{justify-self:start;font-size:12px;line-height:18px;color:var(--dsw-alias-brand-primary);text-decoration:none}',
      '.snip-version__note{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}',
      '.snip-version__spinner{box-sizing:border-box;width:14px;height:14px;border:2px solid var(--dsw-alias-state-idle-primary,var(--dsw-alias-border-l2));border-top-color:var(--dsw-alias-label-primary);border-radius:50%;animation:snip-version-spin .8s linear infinite}',
      '@keyframes snip-version-spin{to{transform:rotate(360deg)}}',
      '@media (hover:hover){.snip-version__check:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2)}.snip-version__link:hover{text-decoration:underline}}',
      '@media (prefers-reduced-motion:reduce){.snip-version__spinner{animation:none}}',
      '.snip-version--rail{max-width:none;margin-top:0;padding-top:0;border-top:0;gap:10px}',
    ].join('')

    function pad2(value) {
      return String(value).padStart(2, '0')
    }

    /** Local wall-clock time of a check, as 24-hour HH:MM. */
    function formatCheckedAt(milliseconds) {
      const date = new Date(milliseconds)
      return pad2(date.getHours()) + ':' + pad2(date.getMinutes())
    }

    /** Fill {name} placeholders in one localized message. */
    function localized(t, key, values) {
      let message = t(key)
      for (const name of Object.keys(values ?? {})) message = message.replace('{' + name + '}', String(values[name]))
      return message
    }

    /** Inline refresh glyph; built when rendered so the module factory never calls h at load time. */
    function RefreshGlyph() {
      return h('svg', { viewBox: '0 0 16 16', width: 13, height: 13, fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
        h('path', { d: 'M13 8a5 5 0 1 1-1.5-3.6' }),
        h('path', { d: 'M13.4 2.8v3h-3' }),
      )
    }

    const VERSION_GLYPH_PATHS = {
      ok: [['path', { key: 'check', d: 'M3.2 8.4l3 3 6.6-6.8' }]],
      info: [
        ['path', { key: 'shaft', d: 'M8 2.6v8.2' }],
        ['path', { key: 'head', d: 'M4.8 7.6L8 10.8l3.2-3.2' }],
        ['path', { key: 'base', d: 'M3 13.4h10' }],
      ],
      warn: [
        ['path', { key: 'triangle', d: 'M8 2.4l6 10.4H2z' }],
        ['path', { key: 'mark', d: 'M8 6.2v3.4' }],
        ['circle', { key: 'dot', cx: 8, cy: 11.6, r: 0.6, fill: 'currentColor', stroke: 'none' }],
      ],
      error: [
        ['circle', { key: 'circle', cx: 8, cy: 8, r: 5.6 }],
        ['path', { key: 'x1', d: 'M5.8 5.8l4.4 4.4' }],
        ['path', { key: 'x2', d: 'M10.2 5.8l-4.4 4.4' }],
      ],
    }

    function VersionGlyph({ tone }) {
      const paths = VERSION_GLYPH_PATHS[tone] ?? VERSION_GLYPH_PATHS.warn
      return h('span', { className: 'snip-version__glyph', 'data-tone': tone, 'aria-hidden': 'true' },
        h('svg', { viewBox: '0 0 16 16', width: 14, height: 14, fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' },
          ...paths.map(([type, props]) => h(type, props))),
      )
    }

    /**
     * Version information on the bundle's Plugins page. The Host asks npm for
     * the latest release; this card compares it with the running package and
     * lets the user ask again. A linked local copy is never replaced here.
     */
    function VersionInformation({ t, variant }) {
      const rail = variant === 'rail'
      const [result, setResult] = useState(null)
      const [failed, setFailed] = useState(false)
      const [busy, setBusy] = useState(true)
      const sequence = useRef(0)

      async function load(refresh) {
        const current = ++sequence.current
        setBusy(true)
        setFailed(false)
        try {
          const response = await fetch(VERSION_PATH + (refresh ? '?refresh=1' : ''), { headers: { accept: 'application/json' } })
          if (!response.ok) throw new Error('HTTP ' + response.status)
          const value = await response.json()
          if (current !== sequence.current) return
          setResult(value)
        } catch {
          if (current !== sequence.current) return
          setFailed(true)
        } finally {
          if (current === sequence.current) setBusy(false)
        }
      }

      useEffect(() => {
        void load(false)
        return () => { sequence.current += 1 }
      }, [])

      let tone = 'ok'
      let title = t('versionChecking')
      let sub = null
      const checkedAt = result !== null && typeof result === 'object' && Number.isFinite(result.checkedAt)
        ? formatCheckedAt(result.checkedAt)
        : null
      if (failed) {
        tone = 'error'
        title = t('versionUnreachable')
        sub = t('versionUnreachableDetail')
      } else if (result !== null && typeof result === 'object') {
        if (result.status === 'update-available') {
          tone = 'info'
          title = localized(t, 'versionAvailable', { version: result.latest })
          sub = checkedAt === null ? null : localized(t, 'versionLastChecked', { time: checkedAt })
        } else if (result.status === 'ahead') {
          tone = 'info'
          title = t('versionAhead')
          sub = localized(t, 'versionAheadDetail', { current: result.current, latest: result.latest })
        } else if (result.status === 'unpublished') {
          tone = 'warn'
          title = t('versionUnpublished')
          sub = t('versionUnpublishedDetail')
        } else if (result.status === 'unknown') {
          tone = 'warn'
          title = t('versionUnknown')
          sub = localized(t, 'versionUnknownDetail', { current: result.current, latest: result.latest })
        } else if (result.status === 'unreachable') {
          tone = 'error'
          title = t('versionUnreachable')
          sub = t('versionUnreachableDetail')
        } else {
          title = t('versionUpToDate')
          sub = checkedAt === null ? null : localized(t, 'versionLastChecked', { time: checkedAt })
        }
      }

      const facts = result !== null && typeof result === 'object'
        && (rail ? typeof result.latest === 'string' : typeof result.current === 'string')
        ? h('dl', { className: 'snip-version__facts' },
          rail ? null : h('div', { className: 'snip-version__fact' }, h('dt', null, t('versionCurrent')), h('dd', null, result.current)),
          typeof result.latest === 'string'
            ? h('div', { className: 'snip-version__fact' }, h('dt', null, t('versionLatest')), h('dd', null, result.latest))
            : null,
        )
        : null
      const footer = result !== null && typeof result === 'object' && result.status === 'update-available'
        ? h('div', { className: 'snip-version__footer' },
          typeof result.releaseUrl === 'string'
            ? h('a', { className: 'snip-version__link', href: result.releaseUrl, target: '_blank', rel: 'noopener noreferrer' }, t('versionRelease'))
            : null,
          h('p', { className: 'snip-version__note' }, t('versionLinkedNote')),
        )
        : null

      return h('div', {
        className: rail ? 'snip-version snip-version--rail' : 'snip-version',
        'data-plugin-version-check': busy && result === null ? 'checking' : failed ? 'error' : (result?.status ?? 'unknown'),
      },
        h('style', null, VERSION_CSS),
        h('div', { className: 'snip-version__head' },
          h('h4', { className: 'snip-version__title' }, t(rail ? 'versionRailTitle' : 'versionTitle')),
          h('button', { type: 'button', className: 'snip-version__check', disabled: busy, onClick: () => { void load(true) } },
            h(RefreshGlyph),
            h('span', null, busy ? t('versionChecking') : t('versionCheck')),
          ),
        ),
        h('div', { className: 'snip-version__panel', role: 'status', 'aria-live': 'polite' },
          busy && result === null
            ? h('span', { className: 'snip-version__spinner', 'aria-hidden': 'true' })
            : h(VersionGlyph, { tone }),
          h('div', { className: 'snip-version__text' },
            h('span', { className: 'snip-version__status' }, title),
            sub === null ? null : h('span', { className: 'snip-version__sub' }, sub),
          ),
        ),
        facts,
        footer,
      )
    }

    const VERSION_RAIL_SELECTOR = '[data-plugin-detail="' + PACKAGE_NAME + '"] [data-package-info]'

    /**
     * The plugin page owns the right-hand version rail but declares no slot inside
     * it. Mount the status card as the rail's last child, after the native version
     * facts, so it stays beside the settings instead of scrolling below the form.
     */
    function VersionRail({ t }) {
      const [mount, setMount] = useState(null)
      useEffect(() => {
        if (typeof document === 'undefined' || typeof document.querySelector !== 'function') return undefined
        const aside = document.querySelector(VERSION_RAIL_SELECTOR)
        if (aside === null || typeof aside.append !== 'function') return undefined
        const container = document.createElement('div')
        container.className = 'snip-version-rail'
        container.setAttribute('data-plugin-version-rail', '')
        aside.append(container)
        setMount(container)
        return () => { container.remove() }
      }, [])
      if (mount === null) return null
      return ReactDOM.createPortal(h(VersionInformation, { t, variant: 'rail' }), mount)
    }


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
        // The same settings on My Plugins -> Snippets -> Settings.
        ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register(
          { name: 'plugins.bundle.config', key: PACKAGE_NAME },
          (props) => props?.view === 'summary' ? h('span', null, t('summary')) : h(SnippetsSettings, { t }),
        ))
        // Version check beside the settings for this locally linked bundle.
        ctx.slots.inject('plugins.bundle.settings', () => ctx.slots.register(
          { name: 'plugins.bundle.settings', id: 'composer-snippets-version', order: 60, label: () => t('versionTitle') },
          (props) => props?.subject?.pkg?.name === PACKAGE_NAME ? h(VersionRail, { t }) : null,
        ))
      },
    }
  },
})
