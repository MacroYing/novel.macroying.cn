/**
 * 统一的中文字数统计规则：每个汉字、每个中日韩标点算一个字；
 * 每个拉丁字母或数字串算一个字；空格与 Markdown 语法不算。
 */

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
