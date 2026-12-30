#!/usr/bin/env python3
"""生成 PDF 导出用的中文字体子集（写入 vendor/font_*.b64）。

为什么要有这个脚本：
  jsPDF 只能嵌入 TTF，且必须自带字形；内嵌字体一旦缺字，导出正文会静默漏字
  （旧版子集只有 1757 字，"奸淫幼女"导出成"女"）。所以每次数据集更新后必须重跑本脚本，
  以「GB2312 一级汉字 3755 ∪ 当前 data.js 全部字符 ∪ 标点/ASCII」重建子集。

依赖：pip install fonttools；源字体（均为 OFL/免费授权，不入库，首次运行自动下载）
  仿宋 → 朱雀仿宋 ZhuqueFangsong（开源仿宋，SIL OFL）
  宋体 → 思源宋体 Medium
  楷体 → 霞鹜文楷 Regular
  黑体 → 思源黑体 Bold
用法：python3 tools/build_fonts.py
"""
import base64, pathlib, subprocess, sys, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
CACHE = pathlib.Path("/tmp/fada_fonts")
SRC = {
    "NotoSerifSC-VF.ttf": "https://raw.githubusercontent.com/google/fonts/main/ofl/notoserifsc/NotoSerifSC%5Bwght%5D.ttf",
    "NotoSansSC-VF.ttf": "https://raw.githubusercontent.com/google/fonts/main/ofl/notosanssc/NotoSansSC%5Bwght%5D.ttf",
    "LXGWWenKai-Regular.ttf": "https://github.com/lxgw/LxgwWenKai/releases/download/v1.510/LXGWWenKai-Regular.ttf",
    "ZhuqueFangsong-Regular.ttf": "https://github.com/TrionesType/zhuque/releases/download/v0.212/ZhuqueFangsong-v0.212.zip",
}
PLAN = [("fangsong", "ZhuqueFangsong-Regular.ttf", None), ("songti", "NotoSerifSC-VF.ttf", 500),
        ("kaiti", "LXGWWenKai-Regular.ttf", None), ("heiti", "NotoSansSC-VF.ttf", 700)]

def fetch(name):
    CACHE.mkdir(parents=True, exist_ok=True)
    p = CACHE / name
    if p.exists():
        return p
    print("下载", name)
    url = SRC[name]
    if url.endswith(".zip"):
        import io, zipfile
        raw = urllib.request.urlopen(url).read()
        z = zipfile.ZipFile(io.BytesIO(raw))
        inner = [n for n in z.namelist() if n.lower().endswith(".ttf")]
        p.write_bytes(z.read(inner[0]))
    else:
        urllib.request.urlretrieve(url, p)
    return p

def charset():
    chars = set()
    for hi in range(0xB0, 0xD8):          # GB2312 一级汉字
        for lo in range(0xA1, 0xFF):
            try: chars.add(bytes([hi, lo]).decode("gb2312"))
            except Exception: pass
    data = (ROOT / "data.js").read_text(encoding="utf-8", errors="ignore")
    chars |= set(data)
    chars |= set("　·—“”‘’…－（）《》〈〉【】〔〕、。，；：？！")
    chars |= set(chr(c) for c in range(0x20, 0x7F))
    CACHE.mkdir(parents=True, exist_ok=True)
    uni = CACHE / "unicodes.txt"
    uni.write_text(",".join("U+%04X" % ord(c) for c in sorted(chars)))
    print("子集字符数", len(chars))
    return uni

def main():
    from fontTools.ttLib import TTFont
    from fontTools.varLib.instancer import instantiateVariableFont
    uni = charset()
    for key, srcname, wght in PLAN:
        src = fetch(srcname)
        tmp = CACHE / f"{key}_static.ttf"
        f = TTFont(src)
        if wght is not None and "fvar" in f:
            instantiateVariableFont(f, {"wght": wght}, inplace=True, updateFontNames=False)
        f.save(tmp)
        out = CACHE / f"{key}.ttf"
        subprocess.run(["pyftsubset", str(tmp), f"--output-file={out}", f"--unicodes-file={uni}",
                        "--layout-features=", "--drop-tables+=GSUB,GPOS,GDEF,BASE,vhea,vmtx,VORG,MATH",
                        "--no-hinting", "--no-glyph-names"], check=True)
        b64 = base64.b64encode(out.read_bytes()).decode()
        (ROOT / "vendor" / f"font_{key}.b64").write_text(b64)
        print(f"{key}: {out.stat().st_size//1024} KB 字节 → b64 {len(b64)//1024} KB")

if __name__ == "__main__":
    sys.exit(main())
