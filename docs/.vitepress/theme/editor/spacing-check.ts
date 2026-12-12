// 中文与西文/数字之间空格审查
// 规则：一个英文单词或数字，如果它左侧紧挨着汉字、或者右侧紧挨着汉字，就算漏了一处空格；
// 汉字标点（，。！？「」等）不计入，所以「中文，English」这种不会被报。
// 代码块、行内代码、HTML 标签、链接地址不属于正文，检查时跳过。

export interface SpacingIssue {
  /** 在原文本中的起止偏移 */
  start: number
  end: number
  text: string
  /** 1 基行列，给 Monaco marker 用 */
  line: number
  column: number
  endLine: number
  endColumn: number
  missing: 'left' | 'right' | 'both'
}

const CJK_IDEOGRAPH = /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/

// 允许穿透的行内 Markdown 记号，它们不会在渲染结果里变成空格
const TRANSPARENT = new Set(['*', '_', '~', '\u200b', '\ufeff'])

const TOKEN = /[A-Za-z0-9]+(?:['’][A-Za-z0-9]+)*/g

/** 把不属于正文的片段替换成等长空格，偏移量保持不变 */
function maskNonProse(source: string): string {
  const chars = source.split('')
  const blank = (from: number, to: number): void => {
    for (let i = from; i < to; i += 1) chars[i] = ' '
  }

  // 围栏代码块
  const fence = /(^|\n)(`{3,}|~{3,})[^\n]*\n[\s\S]*?\n\2[^\n]*(?=\n|$)/g
  let match: RegExpExecArray | null
  while ((match = fence.exec(source))) {
    blank(match.index, match.index + match[0].length)
  }

  // 行内代码
  const inline = /`[^`\n]*`/g
  while ((match = inline.exec(source))) blank(match.index, match.index + match[0].length)

  // HTML 标签与徽章
  const html = /<\/?[A-Za-z][^>]*>/g
  while ((match = html.exec(source))) blank(match.index, match.index + match[0].length)

  // 尖括号自动链接
  const autolink = /<(?:https?|mailto):[^>\s]*>/g
  while ((match = autolink.exec(source))) blank(match.index, match.index + match[0].length)

  // Markdown 链接/图片的目标地址
  const destination = /\]\([^)\s]*(?:\s+"[^"]*")?\)/g
  while ((match = destination.exec(source))) blank(match.index, match.index + match[0].length)

  // 裸链接
  const url = /\bhttps?:\/\/[^\s)]+/g
  while ((match = url.exec(source))) blank(match.index, match.index + match[0].length)

  // 缩进代码块：整行四个空格或一个制表符开头
  const indented = /^[ \t]{4,}.*$/gm
  while ((match = indented.exec(source))) blank(match.index, match.index + match[0].length)

  return chars.join('')
}

function neighbour(text: string, index: number, step: -1 | 1): string | null {
  let i = index
  while (i >= 0 && i < text.length) {
    const char = text[i]
    if (!TRANSPARENT.has(char)) return char
    i += step
  }
  return null
}

function isSpace(char: string | null): boolean {
  return char === null || /\s/.test(char)
}

function isCjk(char: string | null): boolean {
  return char !== null && CJK_IDEOGRAPH.test(char)
}

export function checkCjkLatinSpacing(source: string): SpacingIssue[] {
  if (!source) return []
  const masked = maskNonProse(source)

  const lineStarts: number[] = [0]
  for (let i = 0; i < source.length; i += 1) {
    if (source[i] === '\n') lineStarts.push(i + 1)
  }
  const position = (offset: number): { line: number; column: number } => {
    let low = 0
    let high = lineStarts.length - 1
    while (low < high) {
      const mid = (low + high + 1) >> 1
      if (lineStarts[mid] <= offset) low = mid
      else high = mid - 1
    }
    return { line: low + 1, column: offset - lineStarts[low] + 1 }
  }

  const issues: SpacingIssue[] = []
  let match: RegExpExecArray | null
  TOKEN.lastIndex = 0
  while ((match = TOKEN.exec(masked))) {
    const start = match.index
    const end = start + match[0].length
    const left = neighbour(masked, start - 1, -1)
    const right = neighbour(masked, end, 1)
    const missingLeft = isCjk(left) && !isSpace(left)
    const missingRight = isCjk(right) && !isSpace(right)
    if (!missingLeft && !missingRight) continue

    const from = position(start)
    const to = position(end - 1)
    issues.push({
      start,
      end,
      text: source.slice(start, end),
      line: from.line,
      column: from.column,
      endLine: to.line,
      endColumn: to.column + 1,
      missing: missingLeft && missingRight ? 'both' : missingLeft ? 'left' : 'right',
    })
  }
  return issues
}
