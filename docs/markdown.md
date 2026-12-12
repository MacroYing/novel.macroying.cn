---
title: Markdown 样式示例
sidebar: false
prev: false
next: false
lastUpdated: false
---

# Markdown 样式示例

这一页用来展示本站 Markdown 能渲染出的各种样式，方便写作时对照取用。它不放进导航和首页，只能通过网址直接打开。想边写边看效果，可以用 [Markdown 编辑器](/editor)。

## 标题层级

各级标题在渲染时会自动带上锚点，鼠标悬停标题右侧会出现 `#` 链接，复制地址即可直达该节。

# 一级标题
### 三级标题
#### 四级标题
##### 五级标题
###### 六级标题

二级标题的效果就是本文各个小节标题本身，不在示例里重复，免得混进右侧目录。

## 段落与换行

这是一个普通段落。段落之间用空行分隔，渲染时会保留正常行距。中文和 English mixed text 都能正常排版。

同一个段落里如果直接换行，浏览器会把它们接在一起；要使某一行后面的内容另起一行，需要在行末留两个空格再换行。比如这一行末尾的两个空格  
会让下一行单独成行。

## 文字样式

**粗体**、*斜体*、***粗斜体***、~~删除线~~、`行内代码`、<u>下划线</u>、<mark>高亮</mark>、<s>另一处删除线</s>、H<sub>2</sub>O、x<sup>2</sup>。

键盘按键：<kbd>Ctrl</kbd> + <kbd>K</kbd>。

## 链接

普通链接：[macroSpace 仓库](https://github.com/MacroYing/novel.macroying.cn)。

页内链接：[跳到脚注一节](#脚注)。带标题的链接：[关于页](about.md "站点关于页")。

裸链接会自动识别：https://github.com/MacroYing 。

## 图片

![站点头像](/images/avatar.jpg)

## 列表

无序列表：

- 第一项
- 第二项
  - 嵌套的子项
  - 另一个子项
- 第三项

有序列表：

1. 第一步
2. 第二步
   1. 子步骤
   2. 另一个子步骤
3. 第三步

列表项里也可以放段落：

- 这一项有两段。

  这是第二段，缩进对齐到列表项的内容位置。

## 表格

| 左 | 中 | 右 |
| :- | :-: | -: |
| 甲 | 乙 | 丙 |
| 第二行 | 内容 | 3 |
| 内容长时列宽按比例分配 | 中 | 100 |

表格在窄屏上可以横向滚动查看。

## 引用

> 引用可以是一段话，也可以是几句话。
>
> 中间用空行分段，段落仍属于同一个引用。

嵌套引用：

> 外层引用
>
> > 内层引用

## 代码

行内代码：`const answer = 42`。

代码块按语言高亮：

```js
const greeting = (name) => `你好，${name}`

console.log(greeting('世界'))
```

高亮指定行（第 2 行）：

```ts{2}
const list: number[] = [1, 2, 3]
const total = list.reduce((sum, item) => sum + item, 0)
```

代码组：

::: code-group

```bash [命令]
npm run build
```

```json [配置]
{
  "outDir": "docs/.vitepress/dist"
}
```

:::

## 提示容器

::: tip 提示
这是一条普通提示，用于补充说明。
:::

::: info 信息
这是一条信息块，用于交代背景。
:::

::: warning 注意
这是一条警告，提醒容易出错的地方。
:::

::: danger 危险
这是一条危险提示，用于必须避免的操作。
:::

::: details 点击展开详情
默认收起的块，点开才显示内容。适合放较长的补充材料。
:::

## 脚注

正文里可以挂注释[^1]，也可以直接用行内注释^[行内注释会直接写在方括号里，同样会出现在文末列表]。

点正文里的绿色数字会弹出浮层，文末仍然保留完整的注释列表。

[^1]: 这是第一条注释，浮层和文末列表里显示同一段内容。

## 分隔线

---

分隔线上方和下方是两段独立的内容。

## 回到顶部

这一页内容较长，右下角的悬浮按钮可以回到页首。

## 组件与 HTML

徽章：<Badge text="示例" type="tip" /> <Badge text="信息" type="info" /> <Badge text="警告" type="warning" /> <Badge text="危险" type="danger" />

行内 HTML 也可以直接写：这是一个 <span style="color: var(--vp-c-brand-1)">绿色</span> 的字。

## VitePress 专有写法速记

提示容器：

```md
::: tip 提示
补充说明写在这里。
:::
```

可选类型：`tip`、`info`、`warning`、`danger`、`details`。

代码组：

```md
::: code-group

```bash [命令]
npm run build
```

```json [配置]
{ "outDir": "docs/.vitepress/dist" }
```

:::
```

脚注：

```md
正文里挂一个注释[^1]。

[^1]: 这条注释会显示在文末，点击正文里的数字时弹出浮层。
```

行内脚注：

```md
这一句带有行内注释^[直接写在方括号里的说明]。
```

徽章：

```md
<Badge text="示例" type="tip" />
<Badge text="信息" type="info" />
<Badge text="警告" type="warning" />
<Badge text="危险" type="danger" />
```

