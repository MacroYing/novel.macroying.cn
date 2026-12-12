/**
 * 脚注浮层：正文里的引用数字交给 @w0s/footnote-reference-popover，
 * 点击后弹出浮层显示注释内容；正文末尾仍保留完整的注释列表。
 *
 * 这个库依赖 shadow DOM + 原生 popover，不支持的浏览器里它会自行跳过，
 * 数字保持普通锚点，点击跳到页面下方的注释。
 */
import { attachFootnotePopover, attachAllFootnotePopovers } from './footnote-popover'

let popoverReady = false

function installClickGuard(): void {
  // VitePress 路由会在 window 的捕获阶段接管所有站内链接（包括 # 锚点），
  // 先于组件自身的事件。这里在更早的时机对「浮层里的脚注数字」取消默认行为，
  // 路由看到 defaultPrevented 就会放过这次点击，页面不会跳到下方注释列表。
  const guardKey = '__msFootnoteClickGuard'
  const w = window as Window & { [guardKey]?: boolean }
  if (w[guardKey]) return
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

/** 把 root 范围内的脚注引用数字包进 <fn-ref>，交给自定义元素接管。 */
export function wrapFootnoteRefs(root: ParentNode = document): void {
  root.querySelectorAll<HTMLAnchorElement>('.footnote-ref a[href^="#footnote"]').forEach((link) => {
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

/** 注册自定义元素（只做一次），并在当前文档里包一遍脚注。 */
export function setupFootnotePopovers(): void {
  if (popoverReady) return
  popoverReady = true
  installClickGuard()
  void import('@w0s/footnote-reference-popover').then(({ default: footnoteReferencePopover }) => {
    footnoteReferencePopover('fn-ref')
    wrapFootnoteRefs()
    attachAllFootnotePopovers()
  })
}

export { attachAllFootnotePopovers, attachFootnotePopover }
