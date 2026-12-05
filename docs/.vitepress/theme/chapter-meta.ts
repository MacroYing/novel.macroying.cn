/**
 * 章首信息行：本章总字数与预计阅读时间。
 *
 * 统计规则：每个汉字、每个中日韩标点算一个字；每个拉丁字母/数字串算一个字；
 * 空格与 Markdown 语法不算。标题、正文下方的注释列表、代码块不参与统计。
 */

const WORDS_PER_MINUTE = 300

/** 汉字、假名、全角符号等：每个字符算一个字 */
const CJK_CHAR =
  /[\u2E80-\u303F\u3040-\u30FF\u3100-\u312F\u31A0-\u31BF\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFFEF]/g

/** 拉丁字母或数字串：每个词算一个字 */
const WORD = /[A-Za-zÀ-ÖØ-öø-ÿ0-9]+(?:['’\-][A-Za-zÀ-ÖØ-öø-ÿ0-9]+)*/g

export function countText(text: string): number {
  const cjk = text.match(CJK_CHAR)
  const words = text.match(WORD)
  return (cjk ? cjk.length : 0) + (words ? words.length : 0)
}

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
