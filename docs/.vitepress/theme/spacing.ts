// 中西文自动加空格：渲染后用 pangu.js 处理文本节点
// 只处理正文文本节点，跳过代码/脚本/图标等区域，避免破坏代码与链接

const SKIP_TAGS = new Set([
  'PRE', 'CODE', 'KBD', 'SAMP', 'VAR', 'SCRIPT', 'STYLE', 'TEXTAREA',
  'INPUT', 'SELECT', 'OPTION', 'SVG', 'MATH', 'IFRAME', 'CANVAS', 'TEMPLATE',
])

// 这些区域里的文字不是给人读的正文（锚点 #、Material Symbols 连字、编辑链接图标等）
const SKIP_SELECTOR = '.header-anchor, .ms-icon, .material-symbols-rounded, .VPFeature .icon'

function shouldSkip(node: Text): boolean {
  let el: HTMLElement | null = node.parentElement
  while (el) {
    if (SKIP_TAGS.has(el.tagName)) return true
    if (el.hasAttribute('data-no-pangu')) return true
    if (el.matches && el.matches(SKIP_SELECTOR)) return true
    el = el.parentElement
  }
  return false
}

export interface SpaceTextSpacer {
  spaceText(text: string): string
}

export function applyTextSpacing(pangu: SpaceTextSpacer, root: ParentNode = document.body): void {
  if (typeof document === 'undefined' || !root) return
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const targets: Text[] = []
  let node = walker.nextNode()
  while (node) {
    const text = node as Text
    // 纯空白节点不用处理
    if (text.nodeValue && text.nodeValue.trim() && !shouldSkip(text)) targets.push(text)
    node = walker.nextNode()
  }
  for (const text of targets) {
    const before = text.nodeValue as string
    const after = pangu.spaceText(before)
    if (after !== before) text.nodeValue = after
  }
}

let cachedSpacer: SpaceTextSpacer | null = null

/** 懒加载 pangu（只在浏览器端可用），编辑器预览复用同一份。 */
export async function loadPangu(): Promise<SpaceTextSpacer | null> {
  if (cachedSpacer) return cachedSpacer
  const mod = (await import('pangu/browser')) as unknown as {
    default?: SpaceTextSpacer
    pangu?: SpaceTextSpacer
  }
  cachedSpacer = mod.default ?? mod.pangu ?? null
  return cachedSpacer
}
