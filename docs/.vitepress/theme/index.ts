import { nextTick } from 'vue'
import DefaultTheme from 'vitepress/theme'
import Layout from './Layout.vue'
import { applyTextSpacing, loadPangu } from './spacing'
import { applyChapterStats } from './chapter-meta'
import SectionOverview from './SectionOverview.vue'
import MarkdownEditor from './MarkdownEditor.vue'
import { attachAllFootnotePopovers } from './footnote-popover'
import { setupFootnotePopovers, wrapFootnoteRefs } from './footnote'
import './custom.css'

const isBrowser = typeof window !== 'undefined'

if (isBrowser) setupFootnotePopovers()

/** 中西文自动加空格：pangu.js 只在浏览器端按需加载，渲染完成后统一处理文本节点 */
async function applySpacing() {
  const spacer = await loadPangu()
  if (spacer) applyTextSpacing(spacer)
}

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
    const pathname = window.location.pathname
    if (/\.html$/.test(pathname) && !/^\/404(\.html)?$/.test(pathname)) {
      const clean = pathname.replace(/(^|\/)index\.html$/, '$1').replace(/\.html$/, '')
      if (clean !== pathname) {
        window.history.replaceState(null, '', clean + window.location.search + window.location.hash)
      }
    }

    // 首屏与每次客户端路由切换后，新渲染的正文里都要重新包一遍
    ctx.router!.onAfterRouteChange = async () => {
      await nextTick()
      wrapFootnoteRefs()
      attachAllFootnotePopovers()
      await applySpacing()
      // 章节字数要在 hydration 结束后再插，否则首屏会报 hydration mismatch
      requestAnimationFrame(() => applyChapterStats())
    }
  },
}
