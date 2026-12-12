/**
 * 章首信息行：本章总字数与预计阅读时间。
 *
 * 统计规则见 ./text-count.ts：每个汉字、每个中日韩标点算一个字；
 * 每个拉丁字母/数字串算一个字；标题、正文下方的注释列表、代码块不参与统计。
 */

import { countText } from './text-count'

const WORDS_PER_MINUTE = 300

const SKIP_SELECTOR = [
  'h1',
  '.header-anchor',
  '.footnotes',
  '.footnote-ref',
  '.footnote-backref',
  '.chapter-stats',
  'pre',
  'code',
  'kbd',
  'samp',
  'script',
  'style',
  'template',
  '.edit-link',
  '.VPDocFooter',
].join(', ')

function inSkipped(node: Node, root: HTMLElement): boolean {
  const parent = node.parentElement
  if (!parent || !root.contains(parent)) {
    return true
  }
  return parent.closest(SKIP_SELECTOR) !== null
}

export function applyChapterStats(): void {
  if (!document.querySelector('.chapter-page')) {
    return
  }

  const doc = document.querySelector<HTMLElement>('.vp-doc')
  if (!doc) {
    return
  }

  if (doc.querySelector('p.chapter-stats')) {
    return
  }

  const title = doc.querySelector<HTMLElement>('h1')
  if (!title) {
    return
  }

  let text = ''
  const walker = document.createTreeWalker(doc, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    const value = node.nodeValue
    if (!value || !value.trim()) {
      continue
    }
    if (inSkipped(node, doc)) {
      continue
    }
    text += value
  }

  const count = countText(text)
  if (count === 0) {
    return
  }

  const minutes = Math.max(1, Math.round(count / WORDS_PER_MINUTE))
  const stats = document.createElement('p')
  stats.className = 'chapter-stats'
  stats.innerHTML =
    `<span class="chapter-stats__item"><span class="ms-icon chapter-stats__icon">article</span>全文约 ${count.toLocaleString('zh-CN')} 字</span>` +
    `<span class="chapter-stats__item"><span class="ms-icon chapter-stats__icon">timer</span>预计阅读 ${minutes} 分钟</span>`
  title.insertAdjacentElement('afterend', stats)
}
