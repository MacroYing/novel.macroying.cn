#!/usr/bin/env bash
# 重新生成站内字体子集（更纱黑体 SC → woff2）
#
# 默认字符集：通用规范汉字表 8105 字 + GB2312 全集（含标点/全角/假名）+ 站点自身用字
# 需要：gh（或 python3）、7z、python3 + fonttools + brotli（pip install fonttools brotli）
#
# 用法：
#   bash tools/build-fonts.sh          # 默认子集（约 1.2MB/字重）
#   bash tools/build-fonts.sh --full   # 全 CJK 基本区（约 2.9MB/字重，含生僻字）
set -euo pipefail
cd "$(dirname "$0")/.."

VERSION=1.0.44
WIDTH=60
FEAT="kern,liga,ccmp,locl,calt"
FULL=0
[ "${1:-}" = "--full" ] && FULL=1

OUT=docs/public/fonts
CHARS=tools/fonts/subset-chars.txt
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

echo "==> 下载更纱黑体 SC $VERSION"
ASSET="SarasaGothicSC-TTF-$VERSION.7z"
URL="https://github.com/be5invis/Sarasa-Gothic/releases/download/v$VERSION/$ASSET"
CACHE="${SARASA_CACHE:-/tmp/sarasa-cache}"
if [ -f "$CACHE/$ASSET" ]; then
  echo "  使用缓存 $CACHE/$ASSET"
  cp "$CACHE/$ASSET" "$WORK/$ASSET"
elif command -v gh >/dev/null 2>&1; then
  gh release download "v$VERSION" -R be5invis/Sarasa-Gothic -p "$ASSET" -D "$WORK" --clobber
  mkdir -p "$CACHE" && cp "$WORK/$ASSET" "$CACHE/$ASSET" 2>/dev/null || true
else
  python3 - "$URL" "$WORK/$ASSET" <<'PY'
import sys, urllib.request
urllib.request.urlretrieve(sys.argv[1], sys.argv[2])
PY
fi

7z x -y -o"$WORK" "$WORK/$ASSET" SarasaGothicSC-Regular.ttf SarasaGothicSC-Bold.ttf >/dev/null

echo "==> 整理字符集（$CHARS）"
python3 - "$CHARS" <<'PY'
import glob, os, sys
path = sys.argv[1]
chars = set(open(path, encoding='utf-8').read())
def add_range(a, b):
    chars.update(chr(c) for c in range(a, b + 1))
add_range(0x20, 0x7E); add_range(0xA0, 0xFF)
add_range(0x2000, 0x206F); add_range(0x2100, 0x214F)
add_range(0x2190, 0x21FF); add_range(0x2200, 0x22FF)
add_range(0x2460, 0x24FF); add_range(0x25A0, 0x25FF)
add_range(0x3000, 0x303F); add_range(0xFE10, 0xFE1F)
add_range(0xFE30, 0xFE4F); add_range(0xFF00, 0xFFEF)
for pat in ('docs/**/*.md', 'docs/**/*.vue', 'docs/**/*.ts', 'docs/**/*.css',
            'docs/**/*.json', 'docs/**/*.mts', 'docs/**/*.js',
            '*.md', '*.mts', '*.json', '*.ts', '*.sh', 'tools/**/*.md', 'tools/**/*.sh'):
    for f in glob.glob(pat, recursive=True):
        if 'dist' in f or 'node_modules' in f:
            continue
        if os.path.isfile(f):
            chars.update(open(f, encoding='utf-8', errors='ignore').read())
old = set(open(path, encoding='utf-8').read())
new = ''.join(sorted(c for c in chars if c not in '\n\r\t'))
if new != ''.join(sorted(old)):
    open(path, 'w', encoding='utf-8').write(new)
    print('  字符集更新：%d → %d 个字符' % (len(old), len(new)))
else:
    print('  字符集未变化：%d 个字符' % len(old))
PY

mkdir -p "$OUT"
for W in Regular Bold; do
  L=$(echo "$W" | tr 'A-Z' 'a-z')
  echo "==> 子集 $W"
  if [ "$FULL" = "1" ]; then
    UNI="U+0020-007E,U+00A0-00FF,U+2000-206F,U+3000-303F,U+FF00-FFEF,U+4E00-9FFF"
    python3 -m fontTools.subset "$WORK/SarasaGothicSC-$W.ttf" \
      --unicodes="$UNI" --output-file="$WORK/$L.woff2" \
      --flavor=woff2 --layout-features="$FEAT" --no-hinting
  else
    python3 -m fontTools.subset "$WORK/SarasaGothicSC-$W.ttf" \
      --text-file="$CHARS" --output-file="$WORK/$L.woff2" \
      --flavor=woff2 --layout-features="$FEAT" --no-hinting
  fi

  HASH=$(sha256sum "$WORK/$L.woff2" | cut -c1-8)
  NAME="sarasa-gothic-sc-$L.$HASH.woff2"
  rm -f "$OUT"/sarasa-gothic-sc-"$L"*.woff2
  cp "$WORK/$L.woff2" "$OUT/$NAME"

  # 把自定义 CSS 里的字体地址换成带哈希的新文件名（避免旧缓存）
  python3 - "$L" "$NAME" <<'PY'
import re, sys
mod, name = sys.argv[1], sys.argv[2]
path = 'docs/.vitepress/theme/custom.css'
css = open(path, encoding='utf-8').read()
css = re.sub(r"/fonts/sarasa-gothic-sc-%s(\.[0-9a-f]{8})?\.woff2" % mod,
             "/fonts/%s" % name, css)
open(path, 'w', encoding='utf-8').write(css)
PY
done

ls -lh "$OUT"/sarasa-gothic-sc-*
echo "==> 完成，记得 npm run build"
