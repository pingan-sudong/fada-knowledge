# 法答网精选答问知识库

> ✅ **当前正式版：v1.4.12（versionCode 31，191 篇）**。
> **最新安装包不在本仓库**，请到 Gitee 发布页下载：https://gitee.com/sudong22/fada-knowledge/releases/tag/v1.4.12-code31
> 本仓库内保留的 `法答网精选答问.apk` 仅为 **v1.4.8 历史存档**（该版本已作废，**不要分发给顾客**）；已装旧版的用户请在 APP 内点「检查更新」，或直接从上面的 Gitee 链接装新版，收藏与阅读记录会保留。


把最高人民法院「法答网」精选答问整理成一个免费、可离线、多端通用的知识库。

**在线使用**：https://pingan-sudong.github.io/fada-knowledge/
**国内镜像 / APK 下载**：https://gitee.com/sudong22/fada-knowledge

## 当前版本 v1.4.12

- **多手机屏幕适配**：流式字号（clamp）、100dvh 全屏高度、刘海/手势条安全区、横屏矮屏单列、折叠屏展开态加宽；280–430px 主流机型与 844×390 横屏实测无横向溢出。网页版与 APK 同步生效。
- **PDF 导出排版修复（1.4.7）**：行尾不再冲出右边界、首行缩进 2 字生效、行距固定 28pt/每面 22 行、页码回到底边 7mm、条目改「问：/答：」；字体子集重建为 3942 字，修复"奸淫幼女"等字被吞掉的漏字问题。数据更新后必须跑 `python3 tools/build_fonts.py` 重建字体。
- **版本口径统一 1.4.7**：弹窗、version.js、README、APK 四处一致；网页端不再展示版本号，版本卡片与启动检查只在 APK 内生效。
- **国内下载通道**：APK 更新检查改为 Gitee 优先（`gitee.com/sudong22/fada-knowledge`），GitHub Pages 备用，workbuddy 兜底。
- **平板竖屏全适配**：响应式断点下调至 768px，iPad 竖屏（768 / 820 / 834px）与横屏均显示两列布局；网页版与 APK 同步生效。
- 淡蓝简约版应用图标，桌面辨识度更高。
- 真实版本联网检查，同一版本只提醒一次。
- 真实本地下载：文件写入手机公共下载目录，退出网页仍可打开。
- 修复导出内容 undefined、通知重复弹出、PDF 排版溢出等问题。

## 内容

- 182 条精选答问，覆盖 41 批权威发布、15 类部门法，数据来自最高人民法院官网，随官网新批次自动同步。
- 全文检索、按部门法 / 批次浏览、勾选批量导出 PDF / MD（公文式排版）、应用内阅读。

## 多端使用

| 设备 | 用法 |
|---|---|
| 安卓 | 在本页下载 APK 安装，可离线使用；也可直接用浏览器打开网址 |
| 苹果 iPhone / iPad | Safari 打开网址，添加到主屏幕，像 App 一样使用 |
| 鸿蒙 | 浏览器直接打开网址；旧版鸿蒙也可安装 APK |
| 平板（iPad / 安卓平板） | 浏览器打开网址，竖屏横屏均自动两列适配 |
| 电脑 / Mac | 浏览器打开网址，无需安装；**请勿把 APK 当电脑软件安装** |

> 所有设备统一使用同一网址：https://pingan-sudong.github.io/fada-knowledge/

## 说明

内容仅供学习研究，不构成法律意见，具体案件请结合案情判断。数据版权归最高人民法院所有。

## 文件

- `index.html`：完整应用（自包含，含数据 / 字体 / PDF 组件）
- `法答网精选答问.apk`：**v1.4.8 历史存档（已作废，请勿分发）**，正式版不放本仓库
- Gitee 发布页（唯一推荐下载入口，当前 v1.4.12）：https://gitee.com/sudong22/fada-knowledge/releases
- `version.json`：版本真相源，供联网检查使用
- `法答网知识库_二维码宣传图.png` / `法答网知识库_多端使用说明.png`：宣传物料

## 自动更新通道（2026-12-31 重建）

```
最高人民法院官网「最高人民法院新闻」列表 (court.gov.cn/zixun/gengduo/24*.html)
   └─ scripts/fetch_fada.py   发现新批次 → 抓详情 → 解析 → 校验 → 增量合并
        ├─ data.js（window.FADA_META + window.FADA_DATA）
        ├─ MD问答库/第N批-主题.md
        └─ RESULT_JSON 留痕
   └─ .github/workflows/sync-fada.yml   每天 09:30（北京时间）自动跑，有新批次才提交
        └─ GitHub Pages / jsDelivr CDN
             └─ APP 与网页端启动时自动拉取，条数变多即刷新
```

**手动补抓**
```bash
python3 scripts/fetch_fada.py                    # 干跑，输出到 /tmp/fada_staging
python3 scripts/fetch_fada.py --write            # 合并进 data.js 与 MD 问答库
python3 scripts/fetch_fada.py --rebuild          # 不抓取，仅按现有数据重写 data.js
python3 scripts/fetch_fada.py --write --max-pages 12   # 全量回补历史批次
```

**分发通道实测结论（重要）**

| 通道 | 结果 | 用途 |
|---|---|---|
| `cdn.jsdelivr.net/gh/...` | 200，约 1.4s | **内容同步首选** |
| `pingan-sudong.github.io` | 200 | 内容同步备用 / 网页入口 |
| `raw.githubusercontent.com` | 200（国内常被墙） | 最后兜底 |
| `gitee.com/.../raw/master/data.js` | **HTTP 451 内容违规拦截** | 不可用于内容同步 |
| `gitee.com/.../raw/master/version.json` | 200 | 版本清单主通道 |
| `*.app.workbuddy.host` | 超时，域名已失效 | 已从代码中移除 |

> 版本清单仍走 Gitee（国内快）；**内容数据不能走 Gitee raw**，其 `data.js` 长期返回 451。
