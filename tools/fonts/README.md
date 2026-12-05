# 字体子集说明

站内正文与标题使用更纱黑体 SC（Sarasa Gothic SC），代码块使用 JetBrains Mono（其中没有的中文与全角字符回退到更纱黑体），两者都自托管为子集化的 woff2。

- 上游：<https://github.com/be5invis/Sarasa-Gothic>，版本 v1.0.44，来源 asset `SarasaGothicSC-TTF-1.0.44.7z`
- 授权：SIL Open Font License 1.1（随站点发布在 `docs/public/fonts/OFL-SarasaGothic.txt`）

## 文件

| 文件 | 体积 | 内容 |
| --- | --- | --- |
| `docs/public/fonts/sarasa-gothic-sc-regular.<hash>.woff2` | ~1.2MB | 常规字重子集 |
| `docs/public/fonts/sarasa-gothic-sc-bold.<hash>.woff2` | ~1.3MB | 粗体子集 |
| `docs/public/fonts/jetbrains-mono-regular.<hash>.woff2` | ~38KB | 代码字体子集 |

文件名里的 `<hash>` 是子集文件内容的前 8 位 sha256，由 `tools/build-fonts.sh` 自动写入
`docs/.vitepress/theme/custom.css` 的 `@font-face` 地址，避免浏览器缓存旧字体。

## 字符集（`subset-chars.txt`，约 10,300 个字符，字体实际收录 9,655 个字形）

- 通用规范汉字表 8,105 字（一级 3,500 / 二级 3,000 / 三级 1,605）
- GB2312 全集（6,763 汉字 + 全角符号/拉丁/假名）
- 站点自身文案用到的所有字符（脚本每次运行时自动并入 md/vue/ts/css/配置等文件里的用字）
- 拉丁字母、常用标点、CJK 标点、全角字符、箭头/数学符号等区间

缺字时的表现：浏览器回退到字体栈里的系统中文黑体（思源黑体 / Noto Sans CJK / 苹方 /
微软雅黑），只有生僻字（如扩展 A/B 区汉字、龘）会如此，阅读影响极小。

## 代码字体（JetBrains Mono）

- 上游：<https://github.com/JetBrains/JetBrainsMono>，版本 v2.304，来源 asset `JetBrainsMono-2.304.zip`
- 授权：SIL Open Font License 1.1（`docs/public/fonts/OFL-JetBrainsMono.txt`）
- 字符集：ASCII、拉丁补充与扩展 A、希腊、西里尔、常用标点、货币、箭头、数学符号、
  制表符、几何图形等区间；中文与全角标点不在其中，由字体栈里的下一项更纱黑体补上
- 字体栈：`'JetBrains Mono', 'Sarasa Gothic SC', ui-monospace, …`（覆盖 `--vp-font-family-mono`）

## 重新生成

```bash
# 默认子集（覆盖标准汉字，约 1.2MB/字重）
bash tools/build-fonts.sh

# 全 CJK 基本区（20,992 字，约 2.9MB/字重，含生僻字）
bash tools/build-fonts.sh --full

npm run build
```

需要 `gh`（或 python3）下载字体、`7z` 解包、`python3 -m pip install fonttools brotli`。
下载的 60MB 原始包会缓存在 `/tmp/sarasa-cache/`，重复运行不再下载；也可用
`SARASA_CACHE=/path/to/dir` 指定缓存目录。

## 为什么去掉 hinting

`--no-hinting` 让 woff2 从 1.9MB 降到 1.2MB；现代浏览器在 16–18px 下用灰度/次像素抗锯齿，
屏幕阅读不受影响。要恢复 hinting 就删掉脚本里的 `--no-hinting`（体积约 +60%）。

## 应用方式

`docs/.vitepress/theme/custom.css` 顶部：

- `@font-face` 声明 `'Sarasa Gothic SC'` 的 400 / 700 两个字重
- `@font-face` 声明 `'JetBrains Mono'` 的 400 字重
- 覆盖 VitePress 变量 `--vp-font-family-base`（正文、标题、导航）与
  `--vp-font-family-mono`（代码块、行内代码），前者以更纱黑体开头，后者以 JetBrains Mono 开头
