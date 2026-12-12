import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export interface SidebarItem {
  text: string
  link?: string
  items?: SidebarItem[]
  collapsed?: boolean
}

const here = path.dirname(fileURLToPath(import.meta.url))
const docsRoot = path.resolve(here, '..')

/** 读取 frontmatter 的 title / order，没有就退回到第一个一级标题 */
function readMeta(file: string): { title?: string; order?: number } {
  let raw = ''
  try {
    raw = fs.readFileSync(file, 'utf-8')
  } catch {
    return {}
  }
  const fm = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/)
  let title: string | undefined
  let order: number | undefined
  if (fm) {
    const block = fm[1]!
    const mTitle = block.match(/^title:\s*["']?(.+?)["']?\s*$/m)
    if (mTitle) title = mTitle[1]
    const mOrder = block.match(/^order:\s*(\d+)\s*$/m)
    if (mOrder) order = Number(mOrder[1])
  }
  if (!title) {
    const mH1 = raw.match(/^#\s+(.+?)\s*$/m)
    if (mH1) title = mH1[1]
  }
  if (title) title = title.replace(/[*`_]/g, '').trim()
  return { title, order }
}

/** 文件名里的这些字符会破坏 URL（# 会被当成锚点、空格/问号要转义），构建时提醒改名 */
const UNSAFE_NAME = /[%#?\[\]"<>\\^`{|}]|\s/

function warnUnsafeName(name: string): void {
  if (UNSAFE_NAME.test(name)) {
    console.warn(`[sidebar] 文件名或目录名含有会破坏网址的字符，建议改成连字符：${name}`)
  }
}

/** 一个目录下的 .md 文件（排除 index.md、_ 与 . 开头） */
function markdownFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return []
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isFile() &&
        entry.name.endsWith('.md') &&
        entry.name !== 'index.md' &&
        !entry.name.startsWith('_') &&
        !entry.name.startsWith('.'),
    )
    .map((entry) => {
      warnUnsafeName(entry.name)
      return entry.name
    })
}

/** 子目录（排除 . 与 _ 开头），按目录名自然排序后交给调用方再按 order 排 */
function subdirectories(dir: string): string[] {
  if (!fs.existsSync(dir)) return []
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isDirectory() &&
        !entry.name.startsWith('_') &&
        !entry.name.startsWith('.'),
    )
    .map((entry) => {
      warnUnsafeName(entry.name)
      return entry.name
    })
}

interface Chapter {
  name: string
  text: string
  order: number
}

/** 收集目录下的章节并按「order 升序 → 文件名自然排序」排好 */
function collectChapters(dir: string): Chapter[] {
  return markdownFiles(dir)
    .map((name) => {
      const meta = readMeta(path.join(dir, name))
      return {
        name,
        text: meta.title ?? name.replace(/\.md$/, ''),
        order: meta.order ?? Number.POSITIVE_INFINITY,
      }
    })
    .sort(
      (a, b) =>
        a.order - b.order || a.name.localeCompare(b.name, 'zh-CN', { numeric: true }),
    )
}

/** 文件名里可能有 # ? 空格 等字符，直接拼进 URL 会被当成锚点或查询串 */
function urlSegment(name: string): string {
  return name.replace(/[%#?\[\]"<>\\^`{|}\s]/g, (ch) => encodeURIComponent(ch))
}

/** 章节数组 → 侧边栏条目 */
function toItems(chapters: Chapter[], base: string): SidebarItem[] {
  return chapters.map((chapter) => ({
    text: chapter.text,
    link: `${base}${urlSegment(chapter.name.replace(/\.md$/, ''))}`,
  }))
}

/**
 * 扫描某个栏目目录，生成侧边栏条目：
 * 1. 目录（index.md）固定在最前；
 * 2. 平铺在本目录的章节按 frontmatter order（没有则按文件名自然排序）；
 * 3. 子目录按「分卷」处理，每卷是一个可折叠分组；卷内章节同样按 order/文件名排序。
 *    卷目录里放 index.md 时，用它作为卷名与卷首页链接，否则卷名取目录名。
 * 新增章节或分卷只要建目录/文件即可，不用再改 config。
 */
export function sectionSidebar(section: string): SidebarItem[] {
  const dir = path.join(docsRoot, section)
  const base = `/${section}/`
  const items: SidebarItem[] = [{ text: '首页', link: base }]
  if (!fs.existsSync(dir)) return items

  // 平铺章节
  items.push(...toItems(collectChapters(dir), base))

  // 分卷
  const volumes = subdirectories(dir)
    .map((name) => {
      const volumeDir = path.join(dir, name)
      const meta = readMeta(path.join(volumeDir, 'index.md'))
      const hasIndex = fs.existsSync(path.join(volumeDir, 'index.md'))
      return {
        name,
        meta,
        hasIndex,
        chapters: toItems(collectChapters(volumeDir), `${base}${name}/`),
      }
    })
    .sort(
      (a, b) =>
        (a.meta.order ?? Number.POSITIVE_INFINITY) -
          (b.meta.order ?? Number.POSITIVE_INFINITY) ||
        a.name.localeCompare(b.name, 'zh-CN', { numeric: true }),
    )

  for (const volume of volumes) {
    items.push({
      text: volume.meta.title ?? volume.name,
      link: volume.hasIndex ? `${base}${urlSegment(volume.name)}/` : undefined,
      ...(volume.chapters.length > 0
        ? { items: volume.chapters, collapsed: false }
        : {}),
    })
  }

  return items
}
