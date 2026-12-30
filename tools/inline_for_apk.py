#!/usr/bin/env python3
"""把网页端 index.html 打包成 APK 用的单文件版：内联 jsPDF、字体、数据。

离线 APK 不能走网络取 vendor/font_*.b64，所以必须把四套字体和 jsPDF 直接写进 HTML。
用法：python3 tools/inline_for_apk.py <输出路径>

⚠️ 历史坑（v1.4.8 事故，务必保留本条注释）：
  旧实现用 html.replace("</body>", inject, 1) 找注入点。但 jsPDF 源码内部含有
  PDFObject.embed 的 HTML 模板字符串，其中就带 </body>（网页版 index.html 的首个
  </body> 出现在 47536 字节处，属于 jsPDF 的 JS 字符串）。替换落在这里会把内联块
  插进 jsPDF 的字符串中间，并提前闭合 <script type="text/plain">，导致浏览器把
  jsPDF 剩余源码当 HTML 解析：iframe src="'+(e.pdfJsUrl||"… 被当成真地址去请求
  https://localhost/'+(e.pdfJsUrl%7C%7C…，报 net::ERR_INVALID_RESPONSE，页面变成
  满屏压缩 JS 源码。
  正确做法：注入点必须取**最后一个** </body>（rindex），且网页版已自带的块不得重复注入。

⚠️ 第二个坑（v1.4.10）：
  网页版靠 <script src="./data.js?v=186"></script> 取数据，但 APK 的 assets/public 里并没有 data.js，
  于是安卓端打开后数据为空（或只剩 localStorage 旧缓存），"检查官网更新"也拿不到基线。
  现改为把 data.js 全文内联进单文件页（替换掉外部引用），彻底消除路径依赖。
"""
import pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
FONTS = {"fangsong": "仿宋", "songti": "宋体", "kaiti": "楷体", "heiti": "黑体"}


def font_block(key):
    b64 = (ROOT / "vendor" / f"font_{key}.b64").read_text().strip()
    return f'<script type="text/plain" id="__lib_font_{key}">{b64}</script>'


def inline_data(html):
    """把 <script src="./data.js..."></script> 替换为内联数据块。"""
    import re
    data = (ROOT / "data.js").read_text(encoding="utf-8")
    if "</script" in data:
        raise SystemExit("data.js 内含 </script，无法安全内联")
    pat = re.compile(r'<script src="\./data\.js[^"]*"[^>]*></script>')
    if not pat.search(html):
        if 'id="__fada_data"' in html:
            return html                                   # 已内联
        raise SystemExit("index.html 里找不到 data.js 引用，无法内联")
    block = '<script id="__fada_data">\n' + data + '\n</script>'
    # 必须用 lambda：re.sub 的替换串会把 data.js 里的 \\n 解释成换行，导致字符串被截断
    return pat.sub(lambda m: block, html, count=1)


def jspdf_block():
    pdf = (ROOT / "vendor" / "jspdf.umd.min.js").read_text(encoding="utf-8")
    return f'<script type="text/plain" id="__lib_jspdf">{pdf}</script>'


def verify(html):
    """每个内联块必须唯一且内容长度正确，块内不得含 </script。"""
    import re
    want = {"__lib_jspdf": len((ROOT / "vendor" / "jspdf.umd.min.js").read_text(encoding="utf-8"))}
    for key in FONTS:
        want[f"__lib_font_{key}"] = len((ROOT / "vendor" / f"font_{key}.b64").read_text().strip())
    # 字体 b64 无换行，长度必须精确；jsPDF 可能因换行符规范化差几十字节，给 2% 容差
    tol = {"__lib_jspdf": 0.02}
    blocks = dict(re.findall(r'<script type="text/plain" id="(__lib_[a-z_]+)">(.*?)</script>', html, re.S))
    for bid, exp in want.items():
        if bid not in blocks:
            raise SystemExit(f"缺块 {bid}")
        if abs(len(blocks[bid]) - exp) > exp * tol.get(bid, 0):
            raise SystemExit(f"{bid} 长度 {len(blocks[bid])} 与期望 {exp} 不符，可能被截断或注入点错位")
    for bid in blocks:
        if "</script" in blocks[bid]:
            raise SystemExit(f"{bid} 内含 </script，会提前闭合")
    if html.count("</body>") == 0:
        raise SystemExit("缺少 </body>")
    # 数据必须内联且完整（data.js 里含裸换行，不能按严格 JSON 解析，改用条目计数比对）
    m = re.search(r'<script id="__fada_data">(.*?)</script>', html, re.S)
    if not m:
        raise SystemExit("数据块缺失（__fada_data）")
    if "window.FADA_DATA" not in m.group(1):
        raise SystemExit("数据块内找不到 window.FADA_DATA 赋值")
    n = m.group(1).count('"id":"') + m.group(1).count('"id": "')
    src = (ROOT / "data.js").read_text(encoding="utf-8")
    src_n = src.count('"id":"') + src.count('"id": "')
    if n != src_n or n == 0:
        raise SystemExit(f"内联条数 {n} 与 data.js {src_n} 不一致")
    print("内联数据条数", n)


def main(dst):
    html = inline_data((ROOT / "index.html").read_text(encoding="utf-8"))
    need = []
    for key in FONTS:
        if f'id="__lib_font_{key}"' not in html:
            need.append(font_block(key))
    if 'id="__lib_jspdf"' not in html:
        need.append(jspdf_block())
    if not need:
        raise SystemExit("网页版已含全部内联块，无需生成")
    i = html.rindex("</body>")           # 必须最后一个，见文件头注释
    out = html[:i] + "\n" + "\n".join(need) + "\n" + html[i:]
    verify(out)
    pathlib.Path(dst).write_text(out, encoding="utf-8")
    print("写出", dst, round(len(out.encode()) / 1048576, 2), "MB", "注入块数", len(need))


if __name__ == "__main__":
    main(sys.argv[1])
