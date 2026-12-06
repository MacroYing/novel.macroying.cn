/**
 * 脚注浮层定位：不用 CSS anchor positioning，改为 JS 手动定位。
 *
 * 原因：库给的 `position-area: block-end span-inline-end` 在手机上会把浮层挤到
 * 数字右侧，宽度被剩余空间压得很窄，所以改成固定宽度 + 贴着数字居中 + 视口内夹取，
 * 空间不够时翻到数字上方。
 */

const MARGIN = 8
const GAP = 6
const MAX_WIDTH = 22 * 16
/** 低于这个宽度按移动端处理：浮层与正文左右两端对齐 */
const MOBILE_WIDTH = 768

type PopoverState = {
  host: HTMLElement
  popover: HTMLElement
}

const states: PopoverState[] = []

export function placeFootnotePopover(host: HTMLElement, popover: HTMLElement): void {
  const viewportWidth = document.documentElement.clientWidth
  const viewportHeight = window.innerHeight
  if (viewportWidth === 0 || viewportHeight === 0) {
    return
  }

  const anchor = host.getBoundingClientRect()
  const content = document.querySelector<HTMLElement>('.vp-doc')?.getBoundingClientRect()

  let width: number
  let left: number

  if (viewportWidth < MOBILE_WIDTH && content) {
    // 移动端：与正文左右两端对齐
    width = Math.min(content.width, viewportWidth - MARGIN * 2)
    left = Math.min(Math.max(MARGIN, content.left), viewportWidth - width - MARGIN)
  } else {
    width = Math.min(MAX_WIDTH, viewportWidth - MARGIN * 2)
    left = anchor.left + anchor.width / 2 - width / 2
    left = Math.min(Math.max(MARGIN, left), viewportWidth - width - MARGIN)
  }

  // ::part 里的 max-width 会盖过普通内联样式（库对浮层用了 all: initial），
  // 必须带 important 才能让移动端真正对齐正文两端。
  popover.style.setProperty('max-width', 'none', 'important')
  popover.style.setProperty('width', `${width}px`, 'important')

  const height = popover.getBoundingClientRect().height

  let top = anchor.bottom + GAP
  if (top + height > viewportHeight - MARGIN) {
    top = anchor.top - height - GAP
  }
  top = Math.min(Math.max(MARGIN, top), viewportHeight - height - MARGIN)

  popover.style.left = `${left}px`
  popover.style.top = `${top}px`
}

function repositionOpenPopovers(): void {
  for (let i = states.length - 1; i >= 0; i -= 1) {
    const { host, popover } = states[i]!
    if (!host.isConnected) {
      states.splice(i, 1)
      continue
    }
    if (popover.matches(':popover-open')) {
      placeFootnotePopover(host, popover)
    }
  }
}

/** 给一个 fn-ref 的浮层接管定位（每个浮层只接管一次）。 */
export function attachFootnotePopover(host: HTMLElement): void {
  const popover = host.shadowRoot?.querySelector<HTMLElement>('#popover')
  if (!popover || popover.dataset['msPlaced'] === '1') {
    return
  }
  popover.dataset['msPlaced'] = '1'

  popover.addEventListener('toggle', (event) => {
    const state = (event as Event & { newState?: string }).newState
    if (state === 'open') {
      placeFootnotePopover(host, popover)
    }
  })

  states.push({ host, popover })
}

/** 把当前页面里所有 fn-ref 的浮层都接管一遍（幂等）。 */
export function attachAllFootnotePopovers(): void {
  document.querySelectorAll('fn-ref').forEach((host) => attachFootnotePopover(host as HTMLElement))
}

let listening = false

/** 视口尺寸变化或页面滚动时，让已经打开的浮层跟着数字走。 */
export function watchFootnotePopovers(): void {
  if (listening || typeof window === 'undefined') {
    return
  }
  listening = true
  window.addEventListener('resize', repositionOpenPopovers, { passive: true })
  window.addEventListener('scroll', repositionOpenPopovers, { passive: true })
}
