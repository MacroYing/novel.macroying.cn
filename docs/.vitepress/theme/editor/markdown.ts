/**
 * 编辑器用的 Markdown 渲染管线。
 *
 * 目标：和站点 `/markdown` 页面展示的语法保持一致，预览尽量复用站点主题样式。
 * - 基础语法交给 markdown-it；
 * - 提示容器用 markdown-it-container 扩展；
 * - 标题锚点、脚注（含行内脚注）、代码组由本文件自己实现；
 * - 代码高亮用 shiki（JS 正则引擎，浏览器里不需要 wasm）；
 * - 输出的 HTML 结构尽量与 VitePress 构建产物一致，
 *   这样主题里已有的 `.vp-doc` 样式、复制按钮、代码组标签页都能直接复用。
 */
import MarkdownIt from 'markdown-it'
import markdownItContainer from 'markdown-it-container'

const THEMES = { light: 'github-light', dark: 'github-dark' } as const

const DEFAULT_TITLES: Record<string, string> = {
  tip: '提示',
  info: '信息',
  warning: '注意',
  danger: '危险',
  details: '详细信息',
}

const CONTAINER_TYPES = ['tip', 'info', 'warning', 'danger'] as const

/* ------------------------------------------------------------------ */
/* 转义                                                                */
/* ------------------------------------------------------------------ */

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/* ------------------------------------------------------------------ */
/* 代码高亮                                                            */
/* ------------------------------------------------------------------ */

type ShikiHighlighter = {
  codeToHtml: (code: string, options: Record<string, unknown>) => string
}

let highlighter: ShikiHighlighter | null = null
let highlighterPromise: Promise<void> | null = null

const LANG_LOADERS: Record<string, () => Promise<unknown>> = {
  javascript: () => import('@shikijs/langs/javascript'),
  typescript: () => import('@shikijs/langs/typescript'),
  json: () => import('@shikijs/langs/json'),
  bash: () => import('@shikijs/langs/bash'),
  markdown: () => import('@shikijs/langs/markdown'),
  html: () => import('@shikijs/langs/html'),
  css: () => import('@shikijs/langs/css'),
  vue: () => import('@shikijs/langs/vue'),
  yaml: () => import('@shikijs/langs/yaml'),
  diff: () => import('@shikijs/langs/diff'),
  python: () => import('@shikijs/langs/python'),
}

/** 常见别名 → shiki 语言名 */
const LANG_ALIASES: Record<string, string> = {
  js: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  jsx: 'javascript',
  ts: 'typescript',
  mts: 'typescript',
  sh: 'bash',
  shell: 'bash',
  zsh: 'bash',
  md: 'markdown',
  yml: 'yaml',
  py: 'python',
  text: 'text',
  txt: 'text',
  plain: 'text',
}

function normalizeLang(lang: string): string {
  const lower = (lang || '').toLowerCase()
  return LANG_ALIASES[lower] ?? lower
}

/** 预加载 shiki 与需要的语言，之后渲染就是同步的。 */
export function initHighlighter(): Promise<void> {
  if (highlighterPromise) return highlighterPromise
  highlighterPromise = (async () => {
    const [{ createHighlighterCore }, { createJavaScriptRegexEngine }, themeLight, themeDark] =
      await Promise.all([
        import('shiki/core'),
        import('shiki/engine/javascript'),
        import('@shikijs/themes/github-light'),
        import('@shikijs/themes/github-dark'),
      ])
    const modules = await Promise.all(
      Object.values(LANG_LOADERS).map((load) => load() as Promise<{ default: unknown }>),
    )
    highlighter = (await createHighlighterCore({
      themes: [
        (themeLight as { default: never }).default,
        (themeDark as { default: never }).default,
      ],
      langs: modules.map((mod) => mod.default as never),
      engine: createJavaScriptRegexEngine(),
    })) as unknown as ShikiHighlighter
  })().catch((error) => {
    console.warn('[editor] 代码高亮初始化失败，代码块将不带配色', error)
    highlighter = null
  })
  return highlighterPromise
}

function highlightedLinesFromMeta(meta: string): Set<number> {
  const result = new Set<number>()
  const match = meta.match(/\{([\d,\-\s]+)\}/)
  if (!match) return result
  for (const part of match[1].split(',')) {
    const token = part.trim()
    if (!token) continue
    const range = token.match(/^(\d+)\s*-\s*(\d+)$/)
    if (range) {
      const start = Number(range[1])
      const end = Number(range[2])
      for (let i = Math.min(start, end); i <= Math.max(start, end); i++) result.add(i)
    } else if (/^\d+$/.test(token)) {
      result.add(Number(token))
    }
  }
  return result
}

/** 生成和 VitePress 一致的代码块结构（含复制按钮与语言标签）。 */
function renderCodeBlock(options: {
  lang: string
  label: string
  code: string
  highlighted?: Set<number>
  active?: boolean
}): string {
  const lang = normalizeLang(options.lang) || 'text'
  let inner: string
  if (highlighter) {
    try {
      inner = highlighter.codeToHtml(options.code, {
        lang,
        themes: THEMES,
        defaultColor: false,
      })
    } catch {
      inner = `<pre class="shiki"><code>${escapeHtml(options.code)}</code></pre>`
    }
  } else {
    inner = `<pre class="shiki"><code>${escapeHtml(options.code)}</code></pre>`
  }

  const highlighted = options.highlighted
  if (highlighted && highlighted.size > 0) {
    // shiki 的输出里第一行前面还带着 <pre><code>，所以按出现次数计数，
    // 不能判断行首是否就是 <span class="line">。
    let index = 0
    inner = inner
      .split('\n')
      .map((line) => {
        if (line.includes('<span class="line"')) {
          index += 1
          if (highlighted.has(index)) return line.replace('<span class="line"', '<span class="line highlighted"')
        }
        return line
      })
      .join('\n')
  }

  const langLabel = escapeHtml(options.label || lang)
  const active = options.active ? ' active' : ''
  return (
    `<div class="language-${escapeHtml(lang)}${active}" dir="ltr">` +
    `<button title="Copy code" data-copied="已复制" class="copy"></button>` +
    `<span class="lang">${langLabel}</span>` +
    inner +
    `</div>`
  )
}

/* ------------------------------------------------------------------ */
/* 标题锚点                                                            */
/* ------------------------------------------------------------------ */

/** 与 VitePress（@mdit-vue/shared 的 slugify）尽量一致的锚点规则：保留中文。 */
function slugify(value: string): string {
  return value
    .replace(/[\u0000-\u001f]/g, '')
    .replace(/[\s~`!@#$%^&*()\-_+=[\]{}|\\;:"'“”‘’<>,.?/]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/^(\d)/, '_$1')
    .toLowerCase()
}

function inlineText(token: { children?: unknown[] }): string {
  if (!token.children) return ''
  let text = ''
  for (const child of token.children as Array<{ type: string; content: string }>) {
    if (child.type === 'text' || child.type === 'code_inline') text += child.content
    else if (child.type === 'html_inline') text += child.content.replace(/<[^>]*>/g, '')
    else if (child.type === 'softbreak' || child.type === 'hardbreak') text += ' '
  }
  return text
}

function headingAnchors(md: MarkdownIt): void {
  md.core.ruler.push('ms_editor_headings', (state) => {
    const used = new Set<string>()
    const tokens = state.tokens
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i]
      if (token.type !== 'heading_open') continue
      const inline = tokens[i + 1]
      if (!inline || inline.type !== 'inline') continue
      const text = inlineText(inline)
      let id = slugify(text) || `section-${i}`
      if (used.has(id)) {
        let suffix = 1
        while (used.has(`${id}-${suffix}`)) suffix += 1
        id = `${id}-${suffix}`
      }
      used.add(id)
      token.attrSet('id', id)
      token.attrSet('tabindex', '-1')
      const anchorToken = new state.Token('html_inline', '', 0)
      anchorToken.content =
        ' <a class="header-anchor" href="#' +
        escapeHtml(id) +
        '" aria-label="Permalink to “' +
        escapeHtml(text) +
        '”">\u200b</a>'
      inline.children?.push(anchorToken)
    }
  })
}

/* ------------------------------------------------------------------ */
/* 脚注（含行内脚注 ^[...]）                                            */
/* ------------------------------------------------------------------ */

type FootnoteEnv = {
  refs: Array<{ n: number }>
  defs: Record<string, string>
}

type EditorEnv = { ms?: FootnoteEnv } & Record<string, unknown>

function ensureEnv(env: EditorEnv): FootnoteEnv {
  if (!env.ms) env.ms = { refs: [], defs: {} }
  return env.ms
}

function footnoteDefinitions(md: MarkdownIt): void {
  md.block.ruler.before(
    'reference',
    'ms_editor_footnote_def',
    (state, startLine, endLine, silent) => {
      const offset = state.bMarks[startLine] + state.tShift[startLine]
      const max = state.eMarks[startLine]
      const line = state.src.slice(offset, max)
      const match = line.match(/^\[\^([^\]\s]+)\]:\s*(.*)$/)
      if (!match) return false
      if (silent) return true

      const label = match[1]
      const lines: string[] = [match[2]]
      let next = startLine + 1
      let lineNumber = next
      while (lineNumber < endLine) {
        const start = state.bMarks[lineNumber] + state.tShift[lineNumber]
        const end = state.eMarks[lineNumber]
        const text = state.src.slice(start, end)
        if (text.trim() === '') {
          let lookahead = lineNumber + 1
          let blankCount = 1
          while (lookahead < endLine) {
            const a = state.bMarks[lookahead] + state.tShift[lookahead]
            const b = state.eMarks[lookahead]
            if (state.src.slice(a, b).trim() !== '') break
            blankCount += 1
            lookahead += 1
          }
          if (lookahead < endLine) {
            const a = state.bMarks[lookahead] + state.tShift[lookahead]
            const b = state.eMarks[lookahead]
            const afterBlank = state.src.slice(a, b)
            if (/^( {4}|\t)/.test(afterBlank)) {
              for (let k = 0; k < blankCount; k++) lines.push('')
              lineNumber = lookahead
              continue
            }
          }
          break
        }
        if (!/^( {4}|\t)/.test(text)) break
        lines.push(text.replace(/^( {4}|\t)/, ''))
        lineNumber += 1
      }

      const fn = ensureEnv(state.env as EditorEnv)
      fn.defs[label] = lines.join('\n').trimEnd()
      const token = state.push('ms_editor_fn_def', '', 0)
      token.meta = { label }
      state.line = lineNumber
      return true
    },
    { alt: ['paragraph', 'reference', 'blockquote', 'list'] },
  )

  md.inline.ruler.before('emphasis', 'ms_editor_footnote_ref', (state, silent) => {
    const start = state.pos
    if (state.src.charCodeAt(start) !== 0x5b || state.src.charCodeAt(start + 1) !== 0x5e) return false
    const close = state.src.indexOf(']', start + 2)
    if (close < 0 || close > state.posMax) return false
    const label = state.src.slice(start + 2, close)
    if (!label || /[\s[\]]/.test(label)) return false
    if (!silent) {
      const token = state.push('ms_editor_fn_ref', '', 0)
      token.meta = { label }
    }
    state.pos = close + 1
    return true
  })

  md.inline.ruler.before('emphasis', 'ms_editor_footnote_inline', (state, silent) => {
    const start = state.pos
    if (state.src.charCodeAt(start) !== 0x5e || state.src.charCodeAt(start + 1) !== 0x5b) return false
    let depth = 0
    let close = -1
    for (let i = start + 2; i < state.posMax; i++) {
      const ch = state.src[i]
      if (ch === '[') depth += 1
      else if (ch === ']') {
        if (depth === 0) {
          close = i
          break
        }
        depth -= 1
      }
    }
    if (close < 0) return false
    if (!silent) {
      const token = state.push('ms_editor_fn_inline', '', 0)
      token.meta = { content: state.src.slice(start + 2, close) }
    }
    state.pos = close + 1
    return true
  })

  md.renderer.rules.ms_editor_fn_def = () => ''

  const renderRef = (n: number): string =>
    `<sup class="footnote-ref"><a href="#footnote${n}">[${n}]</a>` +
    `<a class="footnote-anchor" id="footnote-ref${n}"></a></sup>`

  md.renderer.rules.ms_editor_fn_ref = (tokens, idx) => {
    const n = (tokens[idx].meta as { n?: number } | undefined)?.n
    return n ? renderRef(n) : ''
  }

  md.renderer.rules.ms_editor_fn_inline = (tokens, idx) => {
    const n = (tokens[idx].meta as { n?: number } | undefined)?.n
    return n ? renderRef(n) : ''
  }

  md.core.ruler.push('ms_editor_footnotes', (state) => {
    const env = state.env as EditorEnv
    const fn = env.ms
    if (!fn) return

    // 按文档顺序给引用编号（同一标签复用同一个编号）
    const numbers = new Map<string, number>()
    let counter = 0
    const walk = (tokens: Array<{ type: string; meta?: unknown; children?: unknown[] }>): void => {
      for (const token of tokens) {
        if (token.type === 'ms_editor_fn_ref') {
          const label = (token.meta as { label: string }).label
          let n = numbers.get(label)
          if (!n) {
            counter += 1
            n = counter
            numbers.set(label, n)
          }
          ;(token.meta as { n?: number }).n = n
        } else if (token.type === 'ms_editor_fn_inline') {
          counter += 1
          ;(token.meta as { n?: number }).n = counter
        }
        if (token.children) walk(token.children as never)
      }
    }
    walk(state.tokens)

    // 生成文末注释列表
    const items: string[] = []
    for (let n = 1; n <= counter; n += 1) {
      let label: string | undefined
      for (const [key, value] of numbers) if (value === n) label = key
      let content: string | undefined
      if (label) content = fn.defs[label]
      else {
        const findInline = (tokens: Array<{ type: string; meta?: unknown; children?: unknown[] }>): string | undefined => {
          for (const token of tokens) {
            if (token.type === 'ms_editor_fn_inline' && (token.meta as { n?: number }).n === n) {
              return (token.meta as { content: string }).content
            }
            if (token.children) {
              const found = findInline(token.children as never)
              if (found !== undefined) return found
            }
          }
          return undefined
        }
        content = findInline(state.tokens)
      }
      if (content === undefined) continue
      let body = state.md.render(content).trim()
      if (body.endsWith('</p>')) {
        body =
          body.slice(0, -'</p>'.length) +
          ` <a href="#footnote-ref${n}" class="footnote-backref">↩︎</a></p>`
      } else {
        body += ` <a href="#footnote-ref${n}" class="footnote-backref">↩︎</a>`
      }
      items.push(`<li id="footnote${n}" class="footnote-item">${body}</li>`)
    }

    if (items.length === 0) return
    const token = new state.Token('html_block', '', 0)
    token.content =
      '<hr class="footnotes-sep">\n<section class="footnotes"><ol class="footnotes-list">' +
      items.join('\n') +
      '</ol></section>'
    token.block = true
    state.tokens.push(token)
  })
}

/* ------------------------------------------------------------------ */
/* 提示容器                                                            */
/* ------------------------------------------------------------------ */

function containers(md: MarkdownIt): void {
  for (const type of CONTAINER_TYPES) {
    md.use(markdownItContainer, type, {
      validate: (params: string) => params.trim().startsWith(type),
      render: (tokens, idx) => {
        if (tokens[idx].nesting === 1) {
          const info = tokens[idx].info.trim()
          const title = info.slice(type.length).trim() || DEFAULT_TITLES[type]
          return `<div class="${type} custom-block"><p class="custom-block-title">${escapeHtml(
            title,
          )}</p>\n`
        }
        return '</div>\n'
      },
    })
  }

  md.use(markdownItContainer, 'details', {
    validate: (params: string) => params.trim().startsWith('details'),
    render: (tokens, idx) => {
      if (tokens[idx].nesting === 1) {
        const info = tokens[idx].info.trim()
        const title = info.slice('details'.length).trim() || DEFAULT_TITLES.details
        return `<details class="details custom-block"><summary>${escapeHtml(title)}</summary>\n`
      }
      return '</details>\n'
    },
  })
}

/* ------------------------------------------------------------------ */
/* 代码块 / 代码组                                                      */
/* ------------------------------------------------------------------ */

function renderer(md: MarkdownIt): void {
  md.renderer.rules.fence = (tokens, idx) => {
    const token = tokens[idx]
    const info = md.utils.unescapeAll(token.info || '').trim()
    const langMatch = info.match(/^([^\s{[]+)/)
    const lang = langMatch ? langMatch[1] : 'text'
    const labelMatch = info.match(/\[([^\]]*)\]/)
    return renderCodeBlock({
      lang,
      label: labelMatch ? labelMatch[1] : lang,
      code: token.content.replace(/\n$/, ''),
      highlighted: highlightedLinesFromMeta(info),
    })
  }

  md.renderer.rules.link_open = (tokens, idx, options, _env, self) => {
    const token = tokens[idx]
    const href = token.attrGet('href') || ''
    // 文档间相对链接：预览里按站点根目录解析，避免从 /editor 相对解析出错
    if (/\.md($|#|\?)/i.test(href) && !/^[a-z]+:/i.test(href)) {
      const clean = href.replace(/^\.\//, '/').replace(/\.md($|#|\?)/i, '$1')
      token.attrSet('href', clean.startsWith('/') ? clean : `/${clean}`)
    }
    if (/^https?:\/\//i.test(href)) {
      token.attrSet('target', '_blank')
      token.attrSet('rel', 'noreferrer')
    }
    return self.renderToken(tokens, idx, options)
  }
}

/* ------------------------------------------------------------------ */
/* 渲染入口                                                            */
/* ------------------------------------------------------------------ */

const CODE_GROUP_START = /^::: code-group[ \t]*\n([\s\S]*?)\n:::[ \t]*$/gm

type CodeGroup = { blocks: Array<{ lang: string; label: string; code: string }> }

function splitCodeGroups(source: string): { source: string; groups: CodeGroup[] } {
  const groups: CodeGroup[] = []
  const replaced = source.replace(CODE_GROUP_START, (_all, body: string) => {
    const blocks: CodeGroup['blocks'] = []
    const fence = /```([^\n`]*)\n([\s\S]*?)```/g
    let match: RegExpExecArray | null
    while ((match = fence.exec(body))) {
      const info = match[1].trim()
      const labelMatch = info.match(/\[([^\]]*)\]/)
      const lang = info.replace(/\[[^\]]*\]/g, '').trim()
      blocks.push({
        lang: lang || 'text',
        label: labelMatch ? labelMatch[1] : lang || 'text',
        code: match[2].replace(/\n$/, ''),
      })
    }
    groups.push({ blocks })
    return `\n\n@@MS_EDITOR_CODE_GROUP_${groups.length - 1}@@\n\n`
  })
  return { source: replaced, groups }
}

function renderCodeGroup(group: CodeGroup, index: number): string {
  const tabs: string[] = []
  const blocks: string[] = []
  group.blocks.forEach((block, i) => {
    const name = `group-${index}`
    const id = `tab-${index}-${i}`
    const checked = i === 0 ? ' checked' : ''
    tabs.push(
      `<input type="radio" name="${name}" id="${id}"${checked}><label data-title="${escapeHtml(
        block.label,
      )}" for="${id}">${escapeHtml(block.label)}</label>`,
    )
    blocks.push(renderCodeBlock({ ...block, active: i === 0 }))
  })
  return (
    `<div class="vp-code-group"><div class="tabs">${tabs.join('')}</div>` +
    `<div class="blocks">${blocks.join('')}</div></div>`
  )
}

function createMarkdown(): MarkdownIt {
  const md = new MarkdownIt({
    html: true,
    linkify: true,
    breaks: false,
    typographer: false,
  })
  headingAnchors(md)
  footnoteDefinitions(md)
  containers(md)
  renderer(md)
  return md
}

let md: MarkdownIt | null = null

function badgeMarkup(html: string): string {
  return html.replace(/<Badge\b([^>]*?)\/?>/g, (_all, attrs: string) => {
    const text = attrs.match(/\btext\s*=\s*"([^"]*)"/) ?? attrs.match(/\btext\s*=\s*'([^']*)'/)
    const type = attrs.match(/\btype\s*=\s*"([^"]*)"/) ?? attrs.match(/\btype\s*=\s*'([^']*)'/)
    const kind = (type?.[1] || 'tip').trim()
    const allowed = ['tip', 'info', 'warning', 'danger']
    const className = allowed.includes(kind) ? kind : 'tip'
    return `<span class="VPBadge ${className}" dir="auto">${escapeHtml(text?.[1] ?? '')}</span>`
  })
}

export function renderMarkdown(source: string): string {
  if (!md) md = createMarkdown()
  const prepared = splitCodeGroups(source)
  let html = md.render(prepared.source)
  if (prepared.groups.length > 0) {
    prepared.groups.forEach((group, index) => {
      const marker = `<p>@@MS_EDITOR_CODE_GROUP_${index}@@</p>`
      html = html.replace(marker, renderCodeGroup(group, index))
    })
  }
  return badgeMarkup(html)
}

export const SAMPLE_DOC = `# Markdown 样例

这一页把编辑器支持的语法都列了一遍，可以直接改着玩。

## 标题层级

各级标题渲染时都会带上锚点。

# 一级标题
### 三级标题
#### 四级标题
##### 五级标题
###### 六级标题

## 文字样式

**粗体**、*斜体*、***粗斜体***、~~删除线~~、\`行内代码\`、<u>下划线</u>、<mark>高亮</mark>、H<sub>2</sub>O、x<sup>2</sup>，按键 <kbd>Ctrl</kbd> + <kbd>K</kbd>。

## 链接与图片

[macroSpace 仓库](https://github.com/MacroYing/novel.macroying.cn)，页内锚点：[跳到脚注](#脚注)，裸链接 https://github.com/MacroYing 。

![站点头像](/images/avatar.jpg)

## 列表

- 第一项
- 第二项
  - 嵌套的子项
- 第三项

1. 第一步
2. 第二步

## 表格

| 左 | 中 | 右 |
| :- | :-: | -: |
| 甲 | 乙 | 丙 |
| 内容长时列宽按比例分配 | 中 | 100 |

## 引用

> 引用可以是一段话。
>
> > 内层引用。

## 代码

行内代码：\`const answer = 42\`。

\`\`\`js
const greeting = (name) => \`你好，\${name}\`

console.log(greeting('世界'))
\`\`\`

第 2 行高亮：

\`\`\`ts{2}
const list: number[] = [1, 2, 3]
const total = list.reduce((sum, item) => sum + item, 0)
\`\`\`

代码组：

::: code-group

\`\`\`bash [命令]
npm run build
\`\`\`

\`\`\`json [配置]
{ "outDir": "docs/.vitepress/dist" }
\`\`\`

:::

## 提示容器

::: tip 提示
这是一条普通提示。
:::

::: info 信息
这是一条信息块。
:::

::: warning 注意
这是一条警告。
:::

::: danger 危险
这是一条危险提示。
:::

::: details 点击展开详情
默认收起的块，点开才显示。
:::

## 脚注

正文里可以挂注释[^1]，也可以直接用行内注释^[行内注释会显示在文末]。

[^1]: 这是第一条注释。

## 组件与 HTML

徽章：<Badge text="示例" type="tip" /> <Badge text="信息" type="info" /> <Badge text="警告" type="warning" /> <Badge text="危险" type="danger" />

行内 HTML：这是一个 <span style="color: var(--vp-c-brand-1)">绿色</span> 的字。

---

分隔线上方和下方是两段独立的内容。
`
