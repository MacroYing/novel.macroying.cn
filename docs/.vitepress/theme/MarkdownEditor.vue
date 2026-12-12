<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { SAMPLE_DOC, initHighlighter, renderMarkdown } from './editor/markdown'
import { wrapFootnoteRefs } from './footnote'
import { applyTextSpacing, loadPangu } from './spacing'
import { countText } from './text-count'

const STORAGE_KEY = 'ms.editor.doc'

const text = ref(SAMPLE_DOC)
const html = ref('')
const view = ref<'edit' | 'preview'>('edit')
const saved = ref(true)
const copied = ref(false)
const loaded = ref(false)

const textarea = ref<HTMLTextAreaElement | null>(null)
const preview = ref<HTMLElement | null>(null)

let renderTimer: ReturnType<typeof setTimeout> | undefined
let saveTimer: ReturnType<typeof setTimeout> | undefined

const words = computed(() => countText(text.value))
const lines = computed(() => (text.value ? text.value.split('\n').length : 0))

async function renderPreview(): Promise<void> {
  html.value = renderMarkdown(text.value)
  await nextTick()
  const root = preview.value
  if (!root) return
  const spacer = await loadPangu()
  if (spacer) applyTextSpacing(spacer, root)
  wrapFootnoteRefs(root)
}

function scheduleRender(): void {
  if (renderTimer) clearTimeout(renderTimer)
  renderTimer = setTimeout(() => {
    renderTimer = undefined
    void renderPreview()
  }, 160)
}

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

watch(text, () => {
  scheduleRender()
  scheduleSave()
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
  // 代码高亮是懒加载的，装好之后重新渲染一次，让代码块带上配色
  await initHighlighter()
  await renderPreview()
})

onBeforeUnmount(() => {
  if (renderTimer) clearTimeout(renderTimer)
  if (saveTimer) clearTimeout(saveTimer)
})

/* ---------------- 编辑操作 ---------------- */

function focusTextarea(): void {
  const el = textarea.value
  if (!el) return
  el.focus()
}

function applyToSelection(before: string, after: string, placeholder: string): void {
  const el = textarea.value
  const start = el?.selectionStart ?? text.value.length
  const end = el?.selectionEnd ?? text.value.length
  const selected = text.value.slice(start, end) || placeholder
  text.value = text.value.slice(0, start) + before + selected + after + text.value.slice(end)
  void nextTick(() => {
    focusTextarea()
    if (!el) return
    const caret = start + before.length
    el.setSelectionRange(caret, caret + selected.length)
  })
}

function prefixLines(prefix: string, fallback: string): void {
  const el = textarea.value
  const start = el?.selectionStart ?? 0
  const end = el?.selectionEnd ?? text.value.length
  const head = text.value.slice(0, start)
  const lineStart = head.lastIndexOf('\n') + 1
  const body = text.value.slice(lineStart, end)

  // 光标停在空行上时没有可加前缀的内容，直接插入一段示例
  if (!body.trim()) {
    insertBlock(prefix + fallback)
    return
  }
  const prefixed = body
    .split('\n')
    .map((line) => (line.trim() ? prefix + line : line))
    .join('\n')
  text.value = text.value.slice(0, lineStart) + prefixed + text.value.slice(end)
  void nextTick(() => {
    focusTextarea()
    if (!el) return
    el.setSelectionRange(lineStart, lineStart + prefixed.length)
  })
}

function insertBlock(block: string): void {
  const el = textarea.value
  const pos = el?.selectionStart ?? text.value.length
  const before = text.value.slice(0, pos)
  const separator = before.length === 0 || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n'
  const inserted = separator + block + '\n'
  text.value = before + inserted + text.value.slice(pos)
  void nextTick(() => {
    focusTextarea()
    const caret = pos + inserted.length
    el?.setSelectionRange(caret, caret)
  })
}

function insertTable(): void {
  insertBlock(
    ['| 左 | 中 | 右 |', '| :- | :-: | -: |', '| 甲 | 乙 | 丙 |', '| 内容 | 内容 | 内容 |'].join('\n'),
  )
}

function insertFootnote(): void {
  // 找一个还没被占用的编号
  const used = new Set<string>()
  const refPattern = /\[\^([^\]\s]+)\]/g
  const defPattern = /^\s*\[\^([^\]\s]+)\]:/gm
  let match: RegExpExecArray | null
  while ((match = refPattern.exec(text.value))) used.add(match[1])
  while ((match = defPattern.exec(text.value))) used.add(match[1])
  let n = 1
  while (used.has(String(n))) n += 1

  const el = textarea.value
  const pos = el?.selectionStart ?? text.value.length
  const ref = `[^${n}]`
  const needsDef = !new RegExp(`^\\[\\^${n}\\]:`, 'm').test(text.value)
  const appendedDef = needsDef ? `\n\n[^${n}]: 在这里写注释内容。\n` : ''
  text.value = text.value.slice(0, pos) + ref + text.value.slice(pos) + appendedDef
  void nextTick(() => {
    focusTextarea()
    const caret = pos + ref.length
    el?.setSelectionRange(caret, caret)
  })
}

type ToolbarAction = { icon: string; label: string; run: () => void }

const toolbar: ToolbarAction[] = [
  { icon: 'title', label: '标题', run: () => prefixLines('## ', '标题') },
  { icon: 'format_bold', label: '粗体', run: () => applyToSelection('**', '**', '粗体') },
  { icon: 'format_italic', label: '斜体', run: () => applyToSelection('*', '*', '斜体') },
  { icon: 'strikethrough_s', label: '删除线', run: () => applyToSelection('~~', '~~', '删除线') },
  { icon: 'code', label: '行内代码', run: () => applyToSelection('`', '`', '代码') },
  {
    icon: 'data_object',
    label: '代码块',
    run: () => insertBlock(['```js', 'const answer = 42', '```'].join('\n')),
  },
  { icon: 'format_quote', label: '引用', run: () => prefixLines('> ', '引用') },
  { icon: 'format_list_bulleted', label: '列表', run: () => prefixLines('- ', '列表项') },
  { icon: 'table_chart', label: '表格', run: insertTable },
  { icon: 'link', label: '链接', run: () => applyToSelection('[', '](https://)', '链接文字') },
  { icon: 'image', label: '图片', run: () => applyToSelection('![', '](/images/avatar.jpg)', '说明') },
  {
    icon: 'info',
    label: '提示容器',
    run: () => insertBlock(['::: tip 提示', '补充说明写在这里。', ':::'].join('\n')),
  },
  { icon: 'note_add', label: '脚注', run: insertFootnote },
  { icon: 'label', label: '徽章', run: () => applyToSelection('<Badge text="', '" type="tip" />', '示例') },
  { icon: 'horizontal_rule', label: '分隔线', run: () => insertBlock('---') },
]

/* ---------------- 顶部操作 ---------------- */

function copyMarkdown(): void {
  const payload = text.value
  const done = () => {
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
  text.value = SAMPLE_DOC
  void nextTick(() => {
    focusTextarea()
    textarea.value?.setSelectionRange(0, 0)
  })
}

function clearAll(): void {
  text.value = ''
  void nextTick(() => focusTextarea())
}
</script>

<template>
  <div class="ms-editor" :class="`ms-editor--${view}`">
    <div class="ms-editor__bar">
      <div class="ms-editor__heading">
        <span class="ms-icon" aria-hidden="true">edit_note</span>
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
        <textarea
          ref="textarea"
          v-model="text"
          class="ms-editor__textarea"
          spellcheck="false"
          autocapitalize="off"
          autocomplete="off"
          placeholder="在这里写 Markdown……"
        />
      </section>
      <section class="ms-editor__pane ms-editor__pane--preview" aria-label="渲染预览">
        <div ref="preview" class="vp-doc ms-editor__doc" v-html="html" />
      </section>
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
