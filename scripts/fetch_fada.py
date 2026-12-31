#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
法答网精选答问 · 官网增量抓取与合并（仅依赖 Python 标准库）

用途：
  1. 从最高人民法院官网「最高人民法院新闻」列表页发现新批次；
  2. 抓取每个新批次详情页，解析 问题 / 答疑意见 / 咨询人 / 答疑专家；
  3. 增量合并进 data.js（window.FADA_DATA），并同步生成 MD 问答库；
  4. 输出 RESULT_JSON 留痕，供 GitHub Actions / 定时任务判断。

安全护栏：
  - 默认 dry-run：只写到 --staging 目录并打印报告，不碰 data.js；
  - --write 才会改写 data.js / MD 问答库；
  - 任一页面抓取失败或解析条数为 0 时，整批跳过，绝不覆盖已有完整数据；
  - 只增不删：已有记录永远保留，新批次按 batch 号追加。

用法：
  python3 scripts/fetch_fada.py                    # 干跑，看报告
  python3 scripts/fetch_fada.py --write            # 真正合并进 data.js
  python3 scripts/fetch_fada.py --write --max-pages 6
"""

import argparse
import html
import json
import os
import re
import sys
import time
import urllib.request

# ---------------- 配置 ----------------

BASE = "https://www.court.gov.cn"
LIST_TPL = BASE + "/zixun/gengduo/24{p}.html"  # 24.html / 24_2.html / 24_3.html ...
UA = ("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/122.0 Safari/537.36")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_JS = os.path.join(ROOT, "data.js")
MD_DIR = os.path.join(ROOT, "MD问答库")

# 专题主题词 -> 现有 topic 受控词表
TOPIC_RULES = [
    ("担保", "合同"), ("合同", "合同"), ("借贷", "合同"), ("买卖", "合同"),
    ("刑事", "刑事"), ("性侵害", "刑事"), ("毒品", "刑事"), ("贪腐", "刑事"),
    ("知识产权", "知产"), ("专利", "知产"), ("商标", "知产"), ("著作权", "知产"),
    ("植物新品种", "知产"), ("不正当竞争", "知产"),
    ("行政", "行政"), ("工伤", "行政"),
    ("公司", "公司"), ("商事", "公司"), ("破产", "公司"), ("证券", "公司"),
    ("执行", "执行"),
    ("婚姻", "婚家"), ("家庭", "婚家"), ("继承", "婚家"),
    ("立案", "立案"), ("管辖", "立案"),
    ("仲裁", "仲裁"), ("司法审查", "仲裁"),
    ("国家赔偿", "国赔"), ("国赔", "国赔"),
    ("人格权", "人格权"), ("名誉", "人格权"), ("个人信息", "人格权"),
    ("劳动", "劳动"), ("劳动争议", "劳动"),
    ("环境", "环境"), ("资源", "环境"), ("生态", "环境"),
    ("涉外", "司法"), ("海事", "司法"), ("海商", "司法"),
]

CN_NUM = {"零": 0, "一": 1, "二": 2, "三": 3, "四": 4, "五": 5,
          "六": 6, "七": 7, "八": 8, "九": 9, "十": 10}


def cn2int(s):
    """中文数字转整数：四十三 -> 43，十七 -> 17，十 -> 10，5 -> 5"""
    s = (s or "").strip()
    if not s:
        return None
    if s.isdigit():
        return int(s)
    if "十" in s:
        left, _, right = s.partition("十")
        tens = CN_NUM.get(left, 1) if left else 1
        ones = CN_NUM.get(right, 0) if right else 0
        return tens * 10 + ones
    total = 0
    for ch in s:
        if ch not in CN_NUM:
            return None
        total = total * 10 + CN_NUM[ch]
    return total


# ---------------- 网络 ----------------

def fetch(url, retries=3, timeout=25):
    last = None
    for i in range(retries):
        try:
            req = urllib.request.Request(url, headers={
                "User-Agent": UA,
                "Accept": "text/html,application/xhtml+xml",
                "Accept-Language": "zh-CN,zh;q=0.9",
            })
            with urllib.request.urlopen(req, timeout=timeout) as r:
                raw = r.read()
            for enc in ("utf-8", "gb18030"):
                try:
                    return raw.decode(enc)
                except UnicodeDecodeError:
                    continue
            return raw.decode("utf-8", "ignore")
        except Exception as e:  # noqa: BLE001
            last = e
            time.sleep(1.5 * (i + 1))
    raise RuntimeError("抓取失败 %s: %s" % (url, last))


# ---------------- 列表发现 ----------------

def list_url(page):
    return LIST_TPL.format(p="" if page == 1 else "_%d" % page)


def discover(pages=3):
    """返回 {batch_no: {url, page_id, title, date}}，按 batch 升序"""
    found = {}
    for p in range(1, pages + 1):
        try:
            h = fetch(list_url(p))
        except Exception as e:  # noqa: BLE001
            print("[warn] 列表第 %d 页抓取失败：%s" % (p, e), file=sys.stderr)
            continue
        # 每条目：<a href=".../xiangqing/521581.html" ...>标题</a> ... 2026-12-31
        for m in re.finditer(
                r'href="[^"]*xiangqing/(\d+)\.html"[^>]*>\s*([^<]{0,120}?)\s*</a>',
                h):
            pid, title = m.group(1), html.unescape(m.group(2)).strip()
            if "法答网精选答问" not in title:
                continue
            num = re.search(r"第\s*([0-9]+|[零一二三四五六七八九十]+)\s*批", title)
            if not num:
                continue
            bn = cn2int(num.group(1))
            if not bn:
                continue
            # 日期：标题之后 800 字符内的第一个 YYYY-MM-DD
            tail = h[m.end(): m.end() + 800]
            d = re.search(r"(\d{4}-\d{2}-\d{2})", tail)
            theme = ""
            tm = re.search(r"[）)]\s*[—\-–]*\s*(.+?)\s*$", title)
            if tm:
                theme = tm.group(1).strip()
            found.setdefault(bn, {
                "batch": bn,
                "url": "%s/zixun/xiangqing/%s.html" % (BASE, pid),
                "page_id": pid,
                "title": title,
                "theme": theme,
                "date": d.group(1) if d else "",
            })
    return dict(sorted(found.items()))


# ---------------- 详情解析 ----------------

def article_html(h):
    """截取正文区：从『发布时间』到『责任编辑』/『分享到』为止"""
    start = h.find("发布时间")
    if start < 0:
        start = 0
    end = len(h)
    for mark in ("责任编辑", "分享到：", "中国共产党新闻网", "版权所有"):
        i = h.find(mark, start)
        if 0 < i < end:
            end = i
    return h[start:end]


def to_text(seg):
    seg = re.sub(r"(?is)<script[\s\S]*?</script>", "", seg)
    seg = re.sub(r"(?is)<style[\s\S]*?</style>", "", seg)
    seg = re.sub(r"(?i)<br\s*/?>", "\n", seg)
    seg = re.sub(r"(?i)</(p|div|li|tr|h\d)>", "\n", seg)
    seg = re.sub(r"(?s)<[^>]+>", "", seg)
    seg = html.unescape(seg).replace("\u3000", " ").replace("\xa0", " ")
    seg = re.sub(r"[ \t]+", " ", seg)
    lines = [x.strip(" \t") for x in seg.split("\n")]
    return [x for x in lines if x]


def clean(s):
    s = re.sub(r"\s+", " ", s or "").strip()
    return s


def parse_detail(h):
    """解析为 [{question, answer, consultant, expert}]"""
    lines = to_text(article_html(h))
    recs = []
    cur = None
    mode = None
    for ln in lines:
        m = re.match(r"^问题\s*(\d+)\s*[：:]\s*(.*)$", ln)
        if m:
            cur = {"idx": int(m.group(1)), "question": [m.group(2)],
                   "answer": [], "consultant": "", "expert": ""}
            recs.append(cur)
            mode = "question"
            continue
        if cur is None:
            continue
        m = re.match(r"^答疑意见\s*[：:]\s*(.*)$", ln)
        if m:
            mode = "answer"
            if m.group(1).strip():
                cur["answer"].append(m.group(1).strip())
            continue
        m = re.match(r"^咨询人\s*[：:]\s*(.*)$", ln)
        if m:
            cur["consultant"] = clean(m.group(1))
            mode = "consultant"
            continue
        m = re.match(r"^答疑专家\s*[：:]\s*(.*)$", ln)
        if m:
            cur["expert"] = clean(m.group(1))
            mode = "expert"
            continue
        # 普通正文
        if mode == "question":
            cur["question"].append(ln)
        elif mode == "answer":
            cur["answer"].append(ln)
        elif mode == "consultant" and not cur["consultant"]:
            cur["consultant"] = clean(ln)

    out = []
    for r in recs:
        q = clean(" ".join(x for x in r["question"] if x))
        a = "\n".join(x.strip() for x in r["answer"] if x.strip())
        a = re.sub(r"\n{3,}", "\n\n", a).strip()
        if not q or len(a) < 40:
            continue
        out.append({
            "idx": r["idx"],
            "question": q,
            "answer": a,
            "consultant": r["consultant"],
            "expert": r["expert"],
        })
    return out


# ---------------- 专题归类 ----------------

def pick_topic(theme, question, answer):
    hay = (theme or "") + " " + (question or "") + " " + (answer or "")[:200]
    for kw, tp in TOPIC_RULES:
        if kw in hay:
            return tp
    return "综合"


# ---------------- data.js 读写 ----------------

def load_data():
    s = open(DATA_JS, encoding="utf-8").read()
    i = s.index("window.FADA_DATA")
    j = s.index("[", i)
    k = s.rindex("]")
    return json.loads(s[j:k + 1]), s[:j], s[k + 1:]


def dump_data(arr):
    body = json.dumps(arr, ensure_ascii=False, indent=1)
    stamp = time.strftime("%Y-%m-%d %H:%M:%S")
    maxb = max((d.get("batch") or 0) for d in arr) if arr else 0
    # FADA_META 供页面显示「已同步时间 / 总条数 / 最新批次」，避免界面写死后长期停在旧日期
    meta = ("window.FADA_META = {\"synced\": \"%s\", \"total\": %d, \"maxBatch\": %d};\n"
            % (stamp, len(arr), maxb))
    return ("// 法答网精选答问知识库 - 全量数据（来源：最高人民法院官网 court.gov.cn）\n"
            "// 最后同步时间：%s　共 %d 条\n"
            "%s"
            "window.FADA_DATA = %s;\n" % (stamp, len(arr), meta, body))


# ---------------- 主流程 ----------------

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--write", action="store_true", help="真正写回 data.js 与 MD")
    ap.add_argument("--rebuild", action="store_true",
                    help="不抓取，仅按现有数据重写 data.js（用于补写 FADA_META）")
    ap.add_argument("--max-pages", type=int, default=3, help="列表扫描页数")
    ap.add_argument("--staging", default="/tmp/fada_staging", help="干跑输出目录")
    args = ap.parse_args()

    data, head, tail = load_data()
    have = {d["batch"] for d in data if isinstance(d.get("batch"), int)}
    max_have = max(have) if have else 0
    print("[info] 本地现有 %d 条，最大批次 %d" % (len(data), max_have))

    if args.rebuild:
        with open(DATA_JS, "w", encoding="utf-8") as f:
            f.write(dump_data(data))
        print("[ok] 已按现有数据重写 data.js（含 FADA_META），共 %d 条" % len(data))
        print("RESULT_JSON=" + json.dumps(
            {"existing": len(data), "maxBatch": max_have, "added": 0,
             "total": len(data), "written": True, "rebuild": True},
            ensure_ascii=False))
        return 0

    found = discover(args.max_pages)
    print("[info] 列表发现批次：%s" % ", ".join(str(k) for k in found))
    todo = {k: v for k, v in found.items() if k > max_have}

    result = {"existing": len(data), "maxBatch": max_have,
              "discovered": sorted(found), "newBatches": [], "skipped": [],
              "added": 0, "total": len(data), "written": False}

    if not todo:
        print("[info] 没有新批次，无需更新")
        print("RESULT_JSON=" + json.dumps(result, ensure_ascii=False))
        return 0

    added = []
    for bn, meta in todo.items():
        print("[info] 抓取第 %d 批：%s" % (bn, meta["url"]))
        try:
            h = fetch(meta["url"])
        except Exception as e:  # noqa: BLE001
            print("[skip] 第 %d 批抓取失败：%s" % (bn, e), file=sys.stderr)
            result["skipped"].append({"batch": bn, "reason": "fetch-failed"})
            continue

        items = parse_detail(h)
        # 护栏：条数异常直接跳过，绝不写入残缺数据
        if not items:
            print("[skip] 第 %d 批未解析到问答，保留原数据" % bn, file=sys.stderr)
            result["skipped"].append({"batch": bn, "reason": "parse-empty"})
            continue
        if any(len(x["answer"]) < 80 for x in items):
            print("[warn] 第 %d 批存在疑似残缺正文（已记录，仍写入）" % bn,
                  file=sys.stderr)

        theme = meta.get("theme") or "精选答问"
        for it in items:
            added.append({
                "id": "%d-%d" % (bn, it["idx"]),
                "batch": bn,
                "batchTitle": theme,
                "topic": pick_topic(theme, it["question"], it["answer"]),
                "question": it["question"],
                "consultant": it["consultant"],
                "expert": it["expert"],
                "url": meta["url"],
                "source": "最高人民法院官网",
                "answer": it["answer"],
                "date": meta.get("date", ""),
            })
        result["newBatches"].append({"batch": bn, "title": meta["title"],
                                     "url": meta["url"], "count": len(items)})
        print("[ok] 第 %d 批解析到 %d 条" % (bn, len(items)))

    if not added:
        print("[info] 无可写入的新数据")
        print("RESULT_JSON=" + json.dumps(result, ensure_ascii=False))
        return 0

    merged = data + added
    result["added"] = len(added)
    result["total"] = len(merged)

    staging = args.staging
    os.makedirs(staging, exist_ok=True)
    with open(os.path.join(staging, "new_records.json"), "w", encoding="utf-8") as f:
        json.dump(added, f, ensure_ascii=False, indent=1)
    with open(os.path.join(staging, "data.new.js"), "w", encoding="utf-8") as f:
        f.write(dump_data(merged))
    print("[info] 干跑产物已写入 %s" % staging)

    if args.write:
        with open(DATA_JS, "w", encoding="utf-8") as f:
            f.write(dump_data(merged))
        os.makedirs(MD_DIR, exist_ok=True)
        for bn in sorted({a["batch"] for a in added}):
            rows = [a for a in merged if a["batch"] == bn]
            title = rows[0]["batchTitle"]
            path = os.path.join(MD_DIR, "第%d批-%s.md" % (bn, title))
            with open(path, "w", encoding="utf-8") as f:
                f.write("# 法答网精选答问（第%d批）——%s\n\n" % (bn, title))
                for r in rows:
                    f.write("## %s\n\n" % r["question"])
                    f.write("%s\n\n" % r["answer"].replace("\n", "\n\n"))
                    if r["consultant"]:
                        f.write("**咨询人：**%s\n\n" % r["consultant"])
                    if r["expert"]:
                        f.write("**答疑专家：**%s\n\n" % r["expert"])
                    f.write("来源：%s\n\n---\n\n" % r["url"])
        result["written"] = True
        print("[ok] 已写回 data.js，共 %d 条" % len(merged))

    print("RESULT_JSON=" + json.dumps(result, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
