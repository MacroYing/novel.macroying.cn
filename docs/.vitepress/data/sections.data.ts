/**
 * 栏目首页的小组件数据：上次编辑时间、总字数、章节数/条目数。
 *
 * 构建时扫描对应目录下的 Markdown：
 * - 「上次编辑」优先取 git 最后一次改动该目录的时间；没有 git（例如打包环境）时退回文件修改时间；
 * - 字数与 chapter-meta.ts 用同一套规则（./theme/text-count.ts），只统计正文页（不含目录页 index.md）；
 * - 节数 / 条目数 = 正文页数量（不含目录页与卷/大类首页）。
 *
 * 注意：data 文件会被构建期转成静态 JSON，浏览器端只拿到结果，不会执行这里的 Node 代码。
 */
import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { countText } from '../theme/text-count.ts'

const here = path.dirname(fileURLToPath(import.meta.url))
// here = docs/.vitepress/data，往上两级才是 docs
const docsDir = path.resolve(here, '../..')

export interface SectionStats {
  /** ISO 时间字符串，取不到时为 null */
  lastEdited: string | null
  /** 正文总字数 */
  words: number
  /** 节数（无界有边）或条目数（设定集） */
  items: number
}

export type SectionsData = Record<'bounbo' | 'settings', SectionStats>

const SECTIONS = ['bounbo', 'settings'] as const

/** 把 Markdown 粗略还原成「读者会看到的文字」，用于字数统计 */
function plainText(markdown: string): string {
  let text = markdown
  text = text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '')
  text = text.replace(/<!--[\s\S]*?-->/g, '')
  text = text.replace(/^```[^\n]*\n[\s\S]*?^```[^\S\r\n]*$/gm, '')
  text = text.replace(/^~~~[^\n]*\n[\s\S]*?^~~~[^\S\r\n]*$/gm, '')
  text = text.replace(/`[^`\n]*`/g, '')
  text = text.replace(/!\[[^\]]*\]\([^)]*\)/g, '')
  text = text.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
  text = text.replace(/^#{1,6}\s+.*$/gm, '')
  text = text.replace(/^\s*\[\^[^\]]+\]:.*$/gm, '')
  text = text.replace(/^\s*<[^>]+>\s*$/gm, '')
  return text
}

/** 目录的最后修改时间：git 优先，否则退回文件时间 */
function lastEdited(dir: string, relative: string): string | null {
  try {
    const out = execSync(`git log -1 --format=%cI -- ${relative}`, {
      cwd: docsDir,
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
    if (out) return out
  } catch {
    // 不是 git 仓库（或 git 不可用）时忽略，走文件时间兜底
  }

  let newest = 0
  const walk = (current: string): void => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue
      const full = path.join(current, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (entry.name.endsWith('.md')) {
        newest = Math.max(newest, fs.statSync(full).mtimeMs)
      }
    }
  }
  try {
    walk(dir)
  } catch {
    return null
  }
  return newest ? new Date(newest).toISOString() : null
}

function loadSection(key: (typeof SECTIONS)[number], files: string[]): SectionStats {
  const sectionDir = path.join(docsDir, key)
  const prefix = sectionDir + path.sep
  const pages = files
    .map((file) => path.resolve(file))
    .filter((file) => file.startsWith(prefix))
    // 根目录的 index.md 是栏目首页本身，不计入字数
    .filter((file) => file !== path.join(sectionDir, 'index.md'))

  // 节数 / 条目数只算正文页；卷、大类自己的 index.md 是导航页，不算一条
  const entries = pages.filter((file) => path.basename(file) !== 'index.md')

  // 总字数按栏目全部正文字数算（含卷/大类的引导文字），但不算栏目首页本身
  let words = 0
  for (const file of pages) {
    try {
      words += countText(plainText(fs.readFileSync(file, 'utf-8')))
    } catch {
      // 单个文件读失败不影响整体
    }
  }

  return {
    lastEdited: lastEdited(sectionDir, key),
    words,
    items: entries.length,
  }
}

export default {
  // watch 路径相对本文件所在目录（docs/.vitepress/data）
  watch: ['../../bounbo/**/*.md', '../../settings/**/*.md'],
  load(files: string[]): SectionsData {
    return Object.fromEntries(
      SECTIONS.map((key) => [key, loadSection(key, files)]),
    ) as SectionsData
  },
}
