import { nextTick } from 'vue'
import DefaultTheme from 'vitepress/theme'
import Layout from './Layout.vue'
import { applyChapterStats } from './chapter-meta'
import SectionOverview from './SectionOverview.vue'
import MarkdownEditor from './MarkdownEditor.vue'
import { attachAllFootnotePopovers } from './footnote-popover'
import { setupFootnotePopovers, wrapFootnoteRefs } from './footnote'
import './custom.css'

const isBrowser = typeof window !== 'undefined'

if (isBrowser) setupFootnotePopovers()

export default {
  ...DefaultTheme,
  Layout,
  enhanceApp(ctx: Parameters<NonNullable<typeof DefaultTheme.enhanceApp>>[0]) {
    DefaultTheme.enhanceApp?.(ctx)
    ctx.app.component('SectionOverview', SectionOverview)
    ctx.app.component('MarkdownEditor', MarkdownEditor)
    if (!isBrowser) return

    // 地址栏规范化：站点已开启 cleanUrls，手动输入/旧书签里的 .html 地址
    // 统一成无扩展名形式（/index.html → /，/about.html → /about）。
    // 404 页做兜底跳转（.html ↔ 无扩展名、目录页去掉尾斜杠）时会带 ms404 参数，
    // 这里一并清掉，避免地址栏留下痕迹。
    const { pathname, search, hash } = window.location
    const params = new URLSearchParams(search)
    const healed = params.has('ms404')
    params.delete('ms404')
    const is404Page = /^\/404(\.html)?$/.test(pathname)
    const cleanPath = is404Page
      ? pathname
      : pathname.replace(/(^|\/)index\.html$/, '$1').replace(/\.html$/, '')
    const cleanSearch = [...params.keys()].length ? `?${params.toString()}` : ''
    if (!is404Page && (cleanPath !== pathname || healed || cleanSearch !== search)) {
      window.history.replaceState(null, '', cleanPath + cleanSearch + hash)
    }

    // 首屏与每次客户端路由切换后，新渲染的正文里都要重新包一遍
    ctx.router!.onAfterRouteChange = async () => {
      await nextTick()
      wrapFootnoteRefs()
      attachAllFootnotePopovers()
      // 章节字数要在 hydration 结束后再插，否则首屏会报 hydration mismatch
      requestAnimationFrame(() => applyChapterStats())
    }
  },
}
