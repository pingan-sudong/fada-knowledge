#!/usr/bin/env python3
"""把网页端 index.html 打包成 APK 用的单文件版：内联 jsPDF、字体、数据。

离线 APK 不能走网络取 vendor/font_*.b64，所以必须把四套字体和 jsPDF 直接写进 HTML。
用法：python3 tools/inline_for_apk.py <输出路径>
字体子集由 tools/build_fonts.py 生成，缺字问题就出在这个环节，勿手工改 b64。
"""
import pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
FONTS = {"fangsong": "仿宋", "songti": "宋体", "kaiti": "楷体", "heiti": "黑体"}

def main(dst):
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    blocks = []
    for key in FONTS:
        b64 = (ROOT / "vendor" / f"font_{key}.b64").read_text().strip()
        blocks.append(f'<script type="text/plain" id="__lib_font_{key}">{b64}</script>')
    pdf = (ROOT / "vendor" / "jspdf.umd.min.js").read_text(encoding="utf-8")
    blocks.append(f'<script type="text/plain" id="__lib_jspdf">{pdf}</script>')
    inject = "\n".join(blocks) + "\n</body>"
    if "</body>" not in html:
        raise SystemExit("index.html 缺少 </body>")
    out = html.replace("</body>", inject, 1)
    pathlib.Path(dst).write_text(out, encoding="utf-8")
    print("写出", dst, round(len(out.encode()) / 1048576, 2), "MB")

if __name__ == "__main__":
    main(sys.argv[1])
