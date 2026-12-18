# macroSpace

MacroYing 的文学小站源码（域名 novel.macroying.cn），基于 **VitePress 2**（默认主题 + 绿色配色）。

线上地址：<https://novel.macroying.cn>

## 技术栈

- VitePress 2.0（alpha）+ 默认主题，版式参考 officetool.plus
- 主题色为绿色（`#18794e → #30a46c`），深色模式自动适配
- 内置本地搜索、侧边栏目录、上下章翻页
- MathJax 公式渲染（`$...$` 行内公式、`$$...$$` 块级公式）

## 本地开发

```bash
npm install        # 首次安装依赖
npm run dev        # 开发模式 http://127.0.0.1:8080
npm run build      # 生产构建，产物在 docs/.vitepress/dist
npm run preview    # 预览构建产物
```

需要后台常驻时：

```bash
npm run serve      # 后台启动，关掉终端也不停（日志 /tmp/vuepress-dev.log）
npm run stop       # 停止后台进程
```

## 部署

推送到 `main` 分支即自动部署到热铁盒网页托管：

- `.github/workflows/deploy.yml`：调用 `rthsoftware/host-auto-deploy` 动作
- `rth-host.json`：站点域名、构建命令（`build`）与输出目录（`docs/.vitepress/dist`）
- 仓库需配置 Secret `RTH_API_KEY`（热铁盒控制台 → API 密钥）

本地手动部署（需先安装 Deno，并设置环境变量 `RTH_API_KEY`）：

```bash
npm run deploy
```

## 目录结构

```
docs/                    站点内容
├── index.md             首页（hero、特性卡片）
├── about.md             关于
├── copyright.md         版权说明
├── bounbo/              无界有边（Boundless Borderland，长篇连载）
│   ├── index.md         栏目首页（数据小组件）
│   └── 1/               第一卷（卷目录，卷首页为 1/index.md）
├── settings/            设定集
│   ├── index.md         栏目首页（数据小组件）
│   ├── 1-cosmos/        1 宇宙设定
│   ├── 2-world/         2 世界设定
│   └── 3-characters/    3 人物设定
├── stories/             短篇
├── editor.md            Markdown 编辑器（/editor，纯前端，数据只存本机）
├── markdown.md          Markdown 样式示例（/markdown，不放进导航）
├── public/              静态资源（头像、favicon、字体）
└── .vitepress/
    ├── config.mts       站点标题、导航、侧边栏、搜索
    ├── data/
    │   └── sections.data.ts  栏目统计（上次编辑、字数、节数）
    └── theme/
        ├── index.ts     主题入口
        ├── SectionOverview.vue  Material You 数据小组件
        ├── MarkdownEditor.vue   /editor 的编辑器界面（Monaco Editor）
        ├── editor/
        │   ├── markdown.ts          编辑器用的 Markdown 渲染器（锚点、脚注、代码组等）
        │   ├── monaco.ts            Monaco Editor 的按需加载与 worker 配置
        │   └── spacing-check.ts     中西文空格审查规则
        ├── chapter-meta.ts     章首字数与阅读时间
        ├── text-count.ts       字数统计规则（构建期与前端共用）
        └── custom.css   绿色配色、阅读排版与编辑器样式
tools/build-fonts.sh     字体子集化工具
serve.sh / stop.sh       本地后台启停脚本
```

## 写作

在对应栏目目录里新建 Markdown 文件即可，侧边栏会自动收录：

- 小说 / 散文页在 frontmatter 里写 `pageClass: chapter-page`（首行缩进），章首会自动显示字数与预计阅读时间
- 诗页写 `pageClass: poem-page`（逐行居中）
- 长篇按卷分目录：`docs/bounbo/1/`、`docs/bounbo/2/`……卷目录里放 `index.md` 作为卷首页（`title` 即卷名，`order` 决定卷序）；章节目录用 `title` + `order`
- 设定集按大类分目录：`1-cosmos`、`2-world`、`3-characters`，条目直接建在这些目录里
- 文件名只用小写英文、数字与连字符（`#`、`?`、空格会破坏网址，构建时会警告）
- 栏目首页 `docs/bounbo/index.md`、`docs/settings/index.md` 里的 `<SectionOverview />` 会自动统计上次编辑时间、总字数、总节数/条目数（上次编辑取 git 提交时间，非 git 环境退回文件修改时间）
- 导航与侧边栏配置见 `docs/.vitepress/config.mts`，侧边栏扫描规则见 `docs/.vitepress/sidebar.mts`
- 想在浏览器里边写边看效果，可以打开 `/editor`（[Markdown 编辑器](/editor)）：编辑区是 Monaco Editor，支持与 `/markdown` 相同的全部语法；内容只存在本机浏览器，写完复制或下载 `.md` 再放进仓库
- 编辑器会自动审查中文与英文/数字之间是否漏了空格（中文标点不算），有问题的词会显示波浪线，底部「空格审查」给出数量和位置；站点本身不再自动给中西文加空格，正文空格怎么写就怎么显示

## 协议

- **站点本身**（页面、样式与站点代码）：[CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/deed.zh-hans)，可署名非商业地分享，不得商用
- **文学文本**（`docs/` 下的文章与作品）：著作权归作者所有，未开源，转载与改编需先获许可

文字内容与站点页面分开授权，详见 [版权说明](docs/copyright.md) 与 [LICENSE](LICENSE)。
