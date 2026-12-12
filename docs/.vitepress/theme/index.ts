import { nextTick } from 'vue'
import DefaultTheme from 'vitepress/theme'
import Layout from './Layout.vue'
import { applyTextSpacing, type SpaceTextSpacer } from './spacing'
import { applyChapterStats } from './chapter-meta'
import SectionOverview from './SectionOverview.vue'
import { attachAllFootnotePopovers, attachFootnotePopover, watchFootnotePopovers } from './footnote-popover'
import './custom.css'

const isBrowser = typeof window !== 'undefined'

// VitePress 路由会在 window 的捕获阶段接管所有站内链接（包括 # 锚点），
// 先于组件自身的事件。这里在更早的时机对「浮层里的脚注数字」取消默认行为，
// 路由看到 defaultPrevented 就会放过这次点击，页面不会跳到下方注释列表。
if (isBrowser) {
  const guardKey = '__msFootnoteClickGuard'
  const w = window as Window & { [guardKey]?: boolean }
  if (!w[guardKey]) {
    w[guardKey] = true
    window.addEventListener(
      'click',
      (event) => {
        const target = event.target
        if (!(target instanceof Element)) return
        const link = target.closest('a[slot="anchor"]')
        if (link?.closest('fn-ref')) event.preventDefault()
      },
      true,
    )
  }
}

// 脚注浮层：正文里的引用数字交给 @w0s/footnote-reference-popover，
// 点击后弹出浮层显示注释内容；正文末尾仍保留完整的注释列表。
// 这个库依赖 CSS anchor positioning，不支持的浏览器里它会自行跳过，
// 数字保持普通锚点，点击跳到页面下方的注释。
if (isBrowser) {
  void import('@w0s/footnote-reference-popover').then(({ default: footnoteReferencePopover }) => {
    footnoteReferencePopover('fn-ref')
    wrapFootnoteRefs()
  })
}

// 中西文自动加空格：pangu.js 只在浏览器端按需加载，渲染完成后统一处理文本节点
let panguSpacer: SpaceTextSpacer | null = null

async function applySpacing() {
  if (!panguSpacer) {
    const mod = (await import('pangu/browser')) as unknown as {
      default?: SpaceTextSpacer
      pangu?: SpaceTextSpacer
    }
    panguSpacer = mod.default ?? mod.pangu ?? null
  }
  if (panguSpacer) applyTextSpacing(panguSpacer)
}

/** 把正文里的脚注引用数字包进 <fn-ref>，交给自定义元素接管。 */
function wrapFootnoteRefs() {
  document.querySelectorAll<HTMLAnchorElement>('.footnote-ref a[href^="#footnote"]').forEach((link) => {
    if (link.closest('fn-ref')) return

    // 在 template 里拼好再整体插入：这样元素连接进文档时
    // 子节点（锚点、关闭按钮模板）已经就位，构造函数能正确接管。
    const tpl = document.createElement('template')
    tpl.innerHTML = '<fn-ref><template slot="popover__hide">&times;</template></fn-ref>'
    const host = tpl.content.firstElementChild as HTMLElement | null
    if (!host) return

    const anchor = document.createElement('a')
    anchor.setAttribute('slot', 'anchor')
    anchor.setAttribute('href', link.getAttribute('href') ?? '')
    anchor.textContent = link.textContent
    host.prepend(anchor)

    link.replaceWith(host)
    // 刚插进文档时自定义元素可能还没升级完，这里先试一次；
    // 再在指针/点击时补一次，保证第一次打开浮层就已经接管定位。
    attachFootnotePopover(host)
    host.addEventListener('click', () => attachFootnotePopover(host), true)
    host.addEventListener('pointerdown', () => attachFootnotePopover(host), { passive: true })
  })
}

export default {
  ...DefaultTheme,
  Layout,
  enhanceApp(ctx: Parameters<NonNullable<typeof DefaultTheme.enhanceApp>>[0]) {
    DefaultTheme.enhanceApp?.(ctx)
    ctx.app.component('SectionOverview', SectionOverview)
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
