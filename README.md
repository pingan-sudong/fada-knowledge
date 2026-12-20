# 法答网精选答问知识库

最高人民法院「法答网精选答问」全量收录，当前 **182 条**（含第41批涉外海事海商专题，共 41 批、15 类部门法），按批次与部门法浏览，支持全文检索、在线自动同步官网、整版/分篇 PDF 与 Markdown 导出，电脑与手机自适应。**当前版本 v1.4.2（淡蓝简约图标）。**

## 功能

- **内容自动更新**：每次打开自动从最高人民法院官网（court.gov.cn）静默同步新批次，合并进本地缓存，无需手动操作。
- **真实版本更新检查**：APP / 网页启动联网读取线上 `version.json` 与内置版本比对，发现新版本弹窗提示下载安装；同一版本仅提示一次。支持离线时如实提示"无法确认新版本"。
- **导出中心**：整版 PDF / 整版 MD、按批次 PDF / MD、单篇 PDF / MD。中文 PDF 由本地 jsPDF + 子集化中文字体流式排版，按公文规范自适应分页，离线可用。
- **真实本地下载**（APP）：APP 内导出写入手机公共「下载」目录，退出后可在任意文件管理器查看并打开；网页版在系统浏览器为真实下载，微信内会如实提示"仅存入应用内"。
- **消息推送**：官网新批次以消息形式推送，点击已读后角标消失，每条只弹一次。
- **分页浏览**：内容分页显示，多余页码省略，自动适配屏幕。
- **响应式布局**：电脑、平板、手机自动适配。

## 在线地址（GitHub Pages，唯一入口）

网页在线地址统一为 GitHub Pages：

```
https://pingan-sudong.github.io/fada-knowledge/
```

> 二维码、宣传图、APP 版本检查、APK 下载，全部指向上述 GitHub Pages 地址，无需 sharecode。

## 目录结构

| 文件 | 说明 |
|------|------|
| `index.html` | 网页主程序（自包含单文件：界面 + 交互 + 数据 + PDF 库 + 中文字体 + 版本检查） |
| `data.js` | 全量问答数据（182 条，供旧版分文件结构兼容） |
| `update.js` / `version.js` | 官网同步模块 / 版本在线更新模块 |
| `version.json` | 版本清单（当前 v1.4.2） |
| `vendor/` | jsPDF、html2canvas 本地库（供旧版分文件结构兼容） |
| `MD问答库/` | 182 个 Markdown 问答文件（按批次分目录） |
| `法答网精选答问.apk` | 安卓安装包 v1.4.2（正式签名，淡蓝简约图标） |
| `法答网知识库_二维码宣传图.png` | 网页版二维码宣传图（v1.4.2，二维码与链接均指向 GitHub Pages） |

## 部署到 GitHub Pages

1. 仓库名 `fada-knowledge`，用户名 `pingan-sudong`。
2. 进入仓库 **Settings → Pages**，Source 选 **Deploy from a branch**，分支 `main`、目录 `/ (root)`，保存。
3. 等待部署完成，打开 `https://pingan-sudong.github.io/fada-knowledge/` 验证页面正常、数据为 182 条。
4. GitHub Pages 有约 10 分钟 CDN 缓存，刚推送后若看到旧内容，稍等即刷新；可用 `https://raw.githubusercontent.com/pingan-sudong/fada-knowledge/main/version.json` 核对仓库真相源。

### 地址配置说明

1. `version.js` 的 `CANDIDATES` 首个地址即 GitHub Pages：
   ```js
   'https://pingan-sudong.github.io/fada-knowledge/'
   ```
   GitHub Pages 是公开静态站，无需 sharecode。APP 内「版本在线更新」读取此地址的版本清单并下载 APK。

2. `version.json` 的 `apkUrl` 为 `./法答网精选答问.apk`，相对 GitHub Pages 地址，指向仓库内的 APK。

3. 二维码宣传图的二维码与图上电脑版链接文字，均已指向上述 GitHub Pages 地址。若用户名变化，需改 `version.js` 的地址并用新地址重新生成二维码宣传图。

## 数据来源与声明

数据来源：最高人民法院官网 · 法答网精选答问（court.gov.cn）。
本知识库为学习与研究用途整理，答疑意见著作权归最高人民法院及答疑专家所有；具体内容以官网原文为准。

## 安卓安装说明（签名冲突处理）

所有版本沿用同一正式签名密钥（`fada-release.jks`）。若版本升级可直接覆盖安装、不会丢数据（内容会自动从官网同步回来）。
若提示「签名冲突」，说明手机上装的是早期不同签名的版本，请先**卸载旧版**再安装。

> 签名密钥 `fada-release.jks` 请妥善保管，丢失后无法再用同一签名更新。
