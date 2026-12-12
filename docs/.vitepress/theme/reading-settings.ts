// 阅读设置：字体与页面颜色，存在 localStorage 里，通过 <html> 上的
// data-ms-font / data-ms-paper 属性生效（样式在 custom.css 里）。
// 首屏防闪烁由 config.mts 的 head 内联脚本处理，这里负责读写与兜底应用。

const FONT_KEY = 'ms.font'
const PAPER_KEY = 'ms.paper'

export type FontChoice = 'site' | 'system'
export type PaperChoice = 'default' | 'beige'

export const FONT_CHOICES: readonly FontChoice[] = ['site', 'system']
export const PAPER_CHOICES: readonly PaperChoice[] = ['default', 'beige']

function storage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

function readChoice<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  const store = storage()
  if (!store) return fallback
  const value = store.getItem(key)
  return allowed.includes(value as T) ? (value as T) : fallback
}

export function readFontChoice(): FontChoice {
  return readChoice(FONT_KEY, FONT_CHOICES, 'site')
}

export function readPaperChoice(): PaperChoice {
  return readChoice(PAPER_KEY, PAPER_CHOICES, 'default')
}

/** 把设置写到 <html> 的 data 属性上；样式层根据这两个属性切换变量。 */
export function applyReadingSettings(
  font: FontChoice = readFontChoice(),
  paper: PaperChoice = readPaperChoice(),
): void {
  const root = document.documentElement
  if (font === 'system') root.dataset.msFont = 'system'
  else delete root.dataset.msFont

  if (paper === 'beige') root.dataset.msPaper = 'beige'
  else delete root.dataset.msPaper
}

export function setFontChoice(value: FontChoice): void {
  storage()?.setItem(FONT_KEY, value)
  applyReadingSettings(value, readPaperChoice())
}

export function setPaperChoice(value: PaperChoice): void {
  storage()?.setItem(PAPER_KEY, value)
  applyReadingSettings(readFontChoice(), value)
}

export function resetReadingSettings(): void {
  const store = storage()
  store?.removeItem(FONT_KEY)
  store?.removeItem(PAPER_KEY)
  applyReadingSettings('site', 'default')
}
