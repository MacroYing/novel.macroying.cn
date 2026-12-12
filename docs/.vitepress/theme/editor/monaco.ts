// Monaco Editor 的浏览器端加载器。
// 编辑器只在 /editor 页面挂载后才动态 import Monaco，避免把它打进首屏包，也避免 SSR 阶段执行它。
import type monacoApi from 'monaco-editor/editor/editor.api.js'

export type Monaco = typeof monacoApi

let loader: Promise<Monaco> | null = null

/**
 * 加载 Monaco（editor.api + Markdown 语言 + 最小 worker）并注册 MonacoEnvironment。
 * 重复调用返回同一个 Promise。
 */
export function loadMonaco(): Promise<Monaco> {
  if (!loader) {
    loader = (async () => {
      const api = await import('monaco-editor/editor/editor.api.js')

      // 只加载 Markdown 语法，不引 monaco 的全部语言包
      await import('monaco-editor/languages/definitions/markdown/register.js')

      // 编辑器的 worker 只有基础编辑器一个，用它换行高亮、查找等基础能力
      const worker = await import('monaco-editor/editor/editor.worker.js?worker')
      const EditorWorker = worker.default as unknown as new () => Worker

      ;(self as unknown as { MonacoEnvironment?: unknown }).MonacoEnvironment = {
        getWorker: () => new EditorWorker(),
      }

      return api as Monaco
    })()
  }
  return loader
}

/** 站点当前是否深色外观（Monaco 主题跟随它） */
export function preferredMonacoTheme(): string {
  return document.documentElement.classList.contains('dark') ? 'vs-dark' : 'vs'
}
