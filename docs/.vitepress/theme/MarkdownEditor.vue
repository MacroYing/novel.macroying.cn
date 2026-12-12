<script setup lang="ts">
import type * as MonacoApi from 'monaco-editor/editor/editor.api.js'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { SAMPLE_DOC, initHighlighter, renderMarkdown } from './editor/markdown'
import { loadMonaco, preferredMonacoTheme } from './editor/monaco'
import { checkCjkLatinSpacing, type SpacingIssue } from './editor/spacing-check'
import { wrapFootnoteRefs } from './footnote'
import { countText } from './text-count'

type CodeEditor = MonacoApi.editor.IStandaloneCodeEditor
type Monaco = typeof MonacoApi

const STORAGE_KEY = 'ms.editor.doc'

const text = ref(SAMPLE_DOC)
const html = ref('')
const view = ref<'edit' | 'preview'>('edit')
const saved = ref(true)
const copied = ref(false)
const loaded = ref(false)
const editorReady = ref(false)
const issues = ref<SpacingIssue[]>([])
const showIssues = ref(false)

const monacoHost = ref<HTMLElement | null>(null)
const preview = ref<HTMLElement | null>(null)

let monaco: Monaco | null = null
let editor: CodeEditor | null = null
let themeObserver: MutationObserver | null = null

let renderTimer: ReturnType<typeof setTimeout> | undefined
let saveTimer: ReturnType<typeof setTimeout> | undefined
let checkTimer: ReturnType<typeof setTimeout> | undefined

const words = computed(() => countText(text.value))
const lines = computed(() => (text.value ? text.value.split('\n').length : 0))

/* ---------------- 预览 ---------------- */

async function renderPreview(): Promise<void> {
  html.value = renderMarkdown(text.value)
  await nextTick()
  const root = preview.value
  if (root) wrapFootnoteRefs(root)
}

function scheduleRender(): void {
  if (renderTimer) clearTimeout(renderTimer)
  renderTimer = setTimeout(() => {
    renderTimer = undefined
    void renderPreview()
  }, 160)
}

/* ---------------- 草稿 ---------------- */

function scheduleSave(): void {
  saved.value = false
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    saveTimer = undefined
    try {
      localStorage.setItem(STORAGE_KEY, text.value)
    } catch {
      /* 存不下就算了，不影响编辑 */
    }
    saved.value = true
  }, 500)
}

/* ---------------- 空格审查 ---------------- */

function runSpacingCheck(): void {
  issues.value = checkCjkLatinSpacing(text.value)
  applyMarkers()
}

function scheduleCheck(): void {
  if (checkTimer) clearTimeout(checkTimer)
  checkTimer = setTimeout(() => {
    checkTimer = undefined
    runSpacingCheck()
  }, 320)
}

function applyMarkers(): void {
  const api = monaco
  const model = editor?.getModel()
  if (!api || !model) return
  api.editor.setModelMarkers(
    model,
    'ms-spacing',
    issues.value.map((issue) => ({
      severity: api.MarkerSeverity.Warning,
      message:
        issue.missing === 'both'
          ? '中文与英文/数字之间缺少空格（两侧都要补）'
          : issue.missing === 'left'
            ? '中文和英文/数字之间缺少空格'
            : '英文/数字和中文之间缺少空格',
      startLineNumber: issue.line,
      startColumn: issue.column,
      endLineNumber: issue.endLine,
      endColumn: issue.endColumn,
    })),
  )
}

function toggleIssues(): void {
  showIssues.value = !showIssues.value
}

function lineSnippet(issue: SpacingIssue): string {
  const lineText = text.value.split('\n')[issue.line - 1] ?? ''
  const from = Math.max(0, issue.column - 9)
  const to = Math.min(lineText.length, issue.endColumn + 8)
  const head = from > 0 ? '…' : ''
  const tail = to < lineText.length ? '…' : ''
  return head + lineText.slice(from, to) + tail
}

function gotoIssue(issue: SpacingIssue): void {
  if (!editor) return
  void nextTick(() => {
    view.value = 'edit'
    editor?.revealLineInCenter(issue.line)
    editor?.setPosition({ lineNumber: issue.line, column: issue.column })
    editor?.focus()
  })
}

/* ---------------- 编辑操作 ---------------- */

function caretRange(): { range: MonacoApi.Range; offset: number } | null {
  const api = monaco
  const ed = editor
  const model = ed?.getModel()
  if (!api || !ed || !model) return null
  const selection = ed.getSelection()
  const position = ed.getPosition() ?? { lineNumber: 1, column: 1 }
  const range =
    selection && !selection.isEmpty()
      ? selection
      : new api.Range(position.lineNumber, position.column, position.lineNumber, position.column)
  return { range, offset: model.getOffsetAt(range.getStartPosition()) }
}

function replaceSelection(before: string, after: string, placeholder: string): void {
  const api = monaco
  const ed = editor
  const model = ed?.getModel()
  const target = caretRange()
  if (!api || !ed || !model || !target) return
  const selected = model.getValueInRange(target.range)
  const inner = selected || placeholder
  ed.executeEdits('ms-toolbar', [
    { range: target.range, text: before + inner + after, forceMoveMarkers: true },
  ])
  const start = model.getPositionAt(target.offset + before.length)
  const end = model.getPositionAt(target.offset + before.length + inner.length)
  ed.setSelection(new api.Selection(start.lineNumber, start.column, end.lineNumber, end.column))
  ed.focus()
}

function prefixLines(prefix: string, fallback: string): void {
  const api = monaco
  const ed = editor
  const model = ed?.getModel()
  if (!api || !ed || !model) return
  const selection = ed.getSelection() ?? ed.getPosition()
  if (!selection) return
  const firstLine = 'selectionStartLineNumber' in selection ? selection.selectionStartLineNumber : selection.lineNumber
  const lastLine = 'selectionEndLineNumber' in selection ? selection.selectionEndLineNumber : selection.lineNumber
  const source = model.getValueInRange(new api.Range(firstLine, 1, lastLine, model.getLineMaxColumn(lastLine)))
  if (!source.trim()) {
    insertBlock(prefix + fallback)
    return
  }
  const updated = source
    .split('\n')
    .map((line) => (line.trim() ? prefix + line : line))
    .join('\n')
  const range = new api.Range(firstLine, 1, lastLine, model.getLineMaxColumn(lastLine))
  ed.executeEdits('ms-toolbar', [{ range, text: updated, forceMoveMarkers: true }])
  const endLine = firstLine + updated.split('\n').length - 1
  ed.setSelection(new api.Selection(firstLine, 1, endLine, model.getLineMaxColumn(endLine)))
  ed.focus()
}

function insertBlock(block: string): void {
  const api = monaco
  const ed = editor
  const model = ed?.getModel()
  const position = ed?.getPosition()
  if (!api || !ed || !model || !position) return
  const beforeText = model.getValueInRange(new api.Range(1, 1, position.lineNumber, position.column))
  const separator =
    beforeText.length === 0 || beforeText.endsWith('\n\n') ? '' : beforeText.endsWith('\n') ? '\n' : '\n\n'
  const inserted = separator + block + '\n'
  const range = new api.Range(position.lineNumber, position.column, position.lineNumber, position.column)
  const offset = model.getOffsetAt(position)
  ed.executeEdits('ms-toolbar', [{ range, text: inserted, forceMoveMarkers: true }])
  const caret = model.getPositionAt(offset + inserted.length)
  ed.setPosition(caret)
  ed.focus()
}

function insertTable(): void {
  insertBlock(
    ['| 左 | 中 | 右 |', '| :- | :-: | -: |', '| 甲 | 乙 | 丙 |', '| 内容 | 内容 | 内容 |'].join('\n'),
  )
}

function insertFootnote(): void {
  const api = monaco
  const ed = editor
  const model = ed?.getModel()
  const position = ed?.getPosition()
  if (!api || !ed || !model || !position) return

  const used = new Set<string>()
  const reference = /\[\^([^\]\s]+)\]/g
  const definition = /^\s*\[\^([^\]\s]+)\]:/gm
  let match: RegExpExecArray | null
  while ((match = reference.exec(text.value))) used.add(match[1])
  while ((match = definition.exec(text.value))) used.add(match[1])
  let index = 1
  while (used.has(String(index))) index += 1

  const label = `[^${index}]`
  const cursor = new api.Range(position.lineNumber, position.column, position.lineNumber, position.column)
  const needsDefinition = !new RegExp(`^\\[\\^${index}\\]:`, 'm').test(text.value)
  const edits: MonacoApi.editor.IIdentifiedSingleEditOperation[] = [
    { range: cursor, text: label, forceMoveMarkers: true },
  ]
  if (needsDefinition) {
    const lastLine = model.getLineCount()
    edits.push({
      range: new api.Range(lastLine, model.getLineMaxColumn(lastLine), lastLine, model.getLineMaxColumn(lastLine)),
      text: `\n\n[^${index}]: 在这里写注释内容。\n`,
    })
  }
  const offset = model.getOffsetAt(position)
  ed.executeEdits('ms-toolbar', edits)
  ed.setPosition(model.getPositionAt(offset + label.length))
  ed.focus()
}

/* ---------------- 工具条 ---------------- */

type ToolbarAction = { icon: string; label: string; run: () => void }

const toolbar: ToolbarAction[] = [
  { icon: 'title', label: '标题', run: () => prefixLines('## ', '标题') },
  { icon: 'format_bold', label: '粗体', run: () => replaceSelection('**', '**', '粗体') },
  { icon: 'format_italic', label: '斜体', run: () => replaceSelection('*', '*', '斜体') },
  { icon: 'strikethrough_s', label: '删除线', run: () => replaceSelection('~~', '~~', '删除线') },
  { icon: 'code', label: '行内代码', run: () => replaceSelection('`', '`', '代码') },
  {
    icon: 'data_object',
    label: '代码块',
    run: () => insertBlock(['```js', 'const answer = 42', '```'].join('\n')),
  },
  { icon: 'format_quote', label: '引用', run: () => prefixLines('> ', '引用') },
  { icon: 'format_list_bulleted', label: '列表', run: () => prefixLines('- ', '列表项') },
  { icon: 'table_chart', label: '表格', run: insertTable },
  { icon: 'link', label: '链接', run: () => replaceSelection('[', '](https://)', '链接文字') },
  { icon: 'image', label: '图片', run: () => replaceSelection('![', '](/images/avatar.jpg)', '说明') },
  {
    icon: 'info',
    label: '提示容器',
    run: () => insertBlock(['::: tip 提示', '补充说明写在这里。', ':::'].join('\n')),
  },
  { icon: 'note_add', label: '脚注', run: insertFootnote },
  { icon: 'label', label: '徽章', run: () => replaceSelection('<Badge text="', '" type="tip" />', '示例') },
  { icon: 'horizontal_rule', label: '分隔线', run: () => insertBlock('---') },
]

/* ---------------- 顶部操作 ---------------- */

function copyMarkdown(): void {
  const payload = text.value
  const done = (): void => {
    copied.value = true
    setTimeout(() => {
      copied.value = false
    }, 1600)
  }
  if (navigator.clipboard?.writeText) {
    void navigator.clipboard.writeText(payload).then(done).catch(done)
  } else {
    const helper = document.createElement('textarea')
    helper.value = payload
    helper.style.position = 'fixed'
    helper.style.opacity = '0'
    document.body.appendChild(helper)
    helper.select()
    try {
      document.execCommand('copy')
    } catch {
      /* ignore */
    }
    document.body.removeChild(helper)
    done()
  }
}

function downloadMarkdown(): void {
  const blob = new Blob([text.value], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'macroSpace.md'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

function loadSample(): void {
  if (!editor) return
  editor.setValue(SAMPLE_DOC)
  editor.setPosition({ lineNumber: 1, column: 1 })
  editor.focus()
}

function clearAll(): void {
  if (!editor) return
  editor.setValue('')
  editor.focus()
}

/* ---------------- 生命周期 ---------------- */

watch(text, () => {
  scheduleRender()
  scheduleSave()
  scheduleCheck()
})

watch(view, async (next) => {
  if (next !== 'edit') return
  await nextTick()
  editor?.layout()
})

onMounted(async () => {
  try {
    const draft = localStorage.getItem(STORAGE_KEY)
    if (draft !== null) text.value = draft
  } catch {
    /* ignore */
  }

  await renderPreview()
  loaded.value = true

  try {
    monaco = await loadMonaco()
    if (monaco && monacoHost.value) {
      editor = monaco.editor.create(monacoHost.value, {
        value: text.value,
        language: 'markdown',
        theme: preferredMonacoTheme(),
        automaticLayout: true,
        minimap: { enabled: false },
        wordWrap: 'on',
        wrappingIndent: 'same',
        lineNumbersMinChars: 3,
        glyphMargin: false,
        folding: false,
        fontSize: 13.5,
        lineHeight: 24,
        fontFamily:
          "'JetBrains Mono', 'Sarasa Gothic SC', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
        fontLigatures: true,
        scrollBeyondLastLine: false,
        renderLineHighlight: 'line',
        padding: { top: 14, bottom: 14 },
        tabSize: 2,
        overviewRulerLanes: 0,
        hideCursorInOverviewRuler: true,
        overviewRulerBorder: false,
        scrollbar: {
          verticalScrollbarSize: 8,
          horizontalScrollbarSize: 8,
          alwaysConsumeMouseWheel: false,
        },
        wordBasedSuggestions: 'currentDocument',
      })
      editor.onDidChangeModelContent(() => {
        const value = editor?.getValue() ?? ''
        if (value !== text.value) text.value = value
      })
      editorReady.value = true
      runSpacingCheck()

      themeObserver = new MutationObserver(() => {
        editor?.updateOptions({ theme: preferredMonacoTheme() })
      })
      themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    }
  } catch (error) {
    console.warn('[editor] Monaco 加载失败', error)
  }

  // 代码高亮是懒加载的，装好之后重新渲染一次，让代码块带上配色
  await initHighlighter()
  await renderPreview()
})

onBeforeUnmount(() => {
  if (renderTimer) clearTimeout(renderTimer)
  if (saveTimer) clearTimeout(saveTimer)
  if (checkTimer) clearTimeout(checkTimer)
  themeObserver?.disconnect()
  themeObserver = null
  editor?.dispose()
  editor = null
  monaco = null
})
</script>

<template>
  <div class="ms-editor" :class="`ms-editor--${view}`">
    <div class="ms-editor__bar">
      <div class="ms-editor__heading">
        <a class="ms-editor__ref" href="/markdown">
          <span class="ms-icon" aria-hidden="true">menu_book</span>
          语法速查
        </a>
      </div>
      <div class="ms-editor__bar-actions">
        <button class="ms-action" type="button" title="载入示例" @click="loadSample">
          <span class="ms-icon" aria-hidden="true">restart_alt</span>
          <span>示例</span>
        </button>
        <button class="ms-action" type="button" title="复制 Markdown" @click="copyMarkdown">
          <span class="ms-icon" aria-hidden="true">content_copy</span>
          <span>{{ copied ? '已复制' : '复制' }}</span>
        </button>
        <button class="ms-action" type="button" title="下载 .md 文件" @click="downloadMarkdown">
          <span class="ms-icon" aria-hidden="true">download</span>
          <span>下载</span>
        </button>
        <button class="ms-action ms-action--quiet" type="button" title="清空" @click="clearAll">
          <span class="ms-icon" aria-hidden="true">delete</span>
          <span>清空</span>
        </button>
      </div>
    </div>

    <div class="ms-editor__toolbar" role="toolbar" aria-label="插入语法">
      <button
        v-for="action in toolbar"
        :key="action.label"
        class="ms-tool"
        type="button"
        :title="action.label"
        @click="action.run"
      >
        <span class="ms-icon" aria-hidden="true">{{ action.icon }}</span>
        <span class="ms-tool__label">{{ action.label }}</span>
      </button>
    </div>

    <div class="ms-editor__tabs" role="tablist" aria-label="视图">
      <button
        class="ms-tab"
        type="button"
        role="tab"
        :aria-selected="view === 'edit'"
        :class="{ 'ms-tab--on': view === 'edit' }"
        @click="view = 'edit'"
      >
        <span class="ms-icon" aria-hidden="true">edit</span>
        编辑
      </button>
      <button
        class="ms-tab"
        type="button"
        role="tab"
        :aria-selected="view === 'preview'"
        :class="{ 'ms-tab--on': view === 'preview' }"
        @click="view = 'preview'"
      >
        <span class="ms-icon" aria-hidden="true">visibility</span>
        预览
      </button>
    </div>

    <div class="ms-editor__panes">
      <section class="ms-editor__pane ms-editor__pane--edit" aria-label="Markdown 源码">
        <div ref="monacoHost" class="ms-editor__monaco" />
        <p v-if="!editorReady" class="ms-editor__loading">正在加载 Monaco Editor…</p>
      </section>
      <section class="ms-editor__pane ms-editor__pane--preview" aria-label="渲染预览">
        <div ref="preview" class="vp-doc ms-editor__doc" v-html="html" />
      </section>
    </div>

    <div class="ms-editor__issues" :class="{ 'ms-editor__issues--open': showIssues }">
      <button class="ms-editor__issues-toggle" type="button" @click="toggleIssues">
        <span class="ms-icon" aria-hidden="true">spellcheck</span>
        <span>空格审查</span>
        <span class="ms-editor__issues-count">{{ issues.length }}</span>
        <span class="ms-icon ms-editor__issues-caret" aria-hidden="true">
          {{ showIssues ? 'expand_less' : 'expand_more' }}
        </span>
      </button>
      <div v-if="showIssues" class="ms-editor__issues-body">
        <p v-if="!issues.length" class="ms-editor__issues-empty">
          没有发现中文与英文、数字之间漏空格的地方。
        </p>
        <ul v-else class="ms-editor__issues-list">
          <li v-for="(issue, index) in issues" :key="`${issue.start}-${index}`">
            <button type="button" @click="gotoIssue(issue)">
              <span class="ms-editor__issues-line">第 {{ issue.line }} 行</span>
              <span class="ms-editor__issues-text">{{ lineSnippet(issue) }}</span>
              <span class="ms-editor__issues-kind">{{ issue.text }}</span>
            </button>
          </li>
        </ul>
      </div>
    </div>

    <div class="ms-editor__status">
      <span>{{ words.toLocaleString('zh-CN') }} 字</span>
      <span aria-hidden="true">·</span>
      <span>{{ lines }} 行</span>
      <span aria-hidden="true">·</span>
      <span>{{ saved ? '已自动保存' : '保存中…' }}</span>
      <span v-if="!loaded" class="ms-editor__loading">正在准备编辑器…</span>
    </div>
  </div>
</template>
