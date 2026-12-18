# 法答网精选答问知识库

最高人民法院「法答网精选答问」全量收录，当前 **182 条**（含第41批涉外海事海商专题），按批次与部门法浏览，支持全文检索、在线自动同步官网、整版/分篇 PDF 与 Markdown 导出，电脑与手机自适应。

## 功能

- **内容自动更新**：每次打开自动从最高人民法院官网（court.gov.cn）静默同步新批次，合并进本地缓存，无需手动操作。
- **版本在线更新**：APP 启动检查线上 `version.json`，发现新版本提示下载安装。
- **导出中心**：整版 PDF / 整版 MD、按批次 PDF / MD、单篇 PDF / MD。中文 PDF 由本地 jsPDF + html2canvas 渲染，离线可用。
- **分页浏览**：电脑每页 12 条、平板 8 条、手机 5 条，自动适配屏幕。
- **响应式布局**：电脑与手机自动适配。

## 目录结构

| 文件 | 说明 |
|------|------|
| `index.html` | 网页主程序（界面 + 交互 + 分页 + 导出中心） |
| `data.js` | 全量问答数据（182 条） |
| `update.js` | 官网内容自动同步模块 |
| `version.js` / `version.json` | 版本在线更新模块与版本清单 |
| `export.js` | PDF / Markdown 导出模块 |
| `vendor/` | jsPDF、html2canvas 本地库（离线可用） |
| `MD问答库/` | 182 个 Markdown 问答文件（按批次分目录） |
| `法答网精选答问.apk` | 安卓安装包 v1.2.0（正式签名） |
| `法答网知识库_二维码宣传图.png` | 网页版二维码宣传图 |

## 在线地址（GitHub Pages）

网页在线地址已统一改为 GitHub Pages：

```
https://pingan-sudong.github.io/fada-knowledge/
```

> 说明：仓库名 `fada-knowledge` 已确定；用户名已确定为 `pingan-sudong`（通过 GitHub 令牌验证获取）。
> **如果你的 GitHub 用户名发生变化**，按需修改下面的地址即可：
> - `version.js` 的 `ONLINE_BASE`
> - `法答网知识库_二维码宣传图.png`（需用新地址重新生成二维码，见下）

二维码宣传图 `法答网知识库_二维码宣传图.png` 的二维码与图上电脑版链接文字，均已指向上述 GitHub Pages 地址。

## 部署到 GitHub Pages

1. 用本目录内容创建公开仓库，仓库名 `fada-knowledge`。
2. 进入仓库 **Settings → Pages**，Source 选择 **Deploy from a branch**，分支选 `main`、目录选 `/ (root)`，保存。
3. 等待部署完成，打开 `https://<你的用户名>.github.io/fada-knowledge/` 验证页面正常、数据为 182 条。
4. 部署成功后二维码即可扫码访问。

### 地址配置说明

1. `version.js` 顶部的 `ONLINE_BASE` 已设为 GitHub Pages 地址（保留末尾 `/`）：
   ```js
   var ONLINE_BASE = 'https://pingan-sudong.github.io/fada-knowledge/';
   ```
   GitHub Pages 是公开静态站，无需 sharecode。APP 内的「版本在线更新」读取此地址的版本清单并下载 APK。

2. `version.json` 的 `apkUrl` 为 `./法答网精选答问.apk`，相对 GitHub Pages 地址，指向仓库内的 APK。

3. 若用户名发生变化，改完 `ONLINE_BASE` 后重新提交推送即可。

## 数据来源与声明

数据来源：最高人民法院官网 · 法答网精选答问（court.gov.cn）。
本知识库为学习与研究用途整理，答疑意见著作权归最高人民法院及答疑专家所有；具体内容以官网原文为准。

## 安卓安装说明（签名冲突处理）

新版 v1.2.0 使用正式签名密钥（`fada-release.jks`，指纹 SHA-256 以 `d00b049d` 开头）。
若手机上装有旧签名版本，会提示「签名冲突」——请先**卸载旧版**再安装新版；因换签名首次无法直接覆盖。
此后本仓库所有版本沿用同一签名密钥，可直接覆盖升级、不会丢数据（内容会自动从官网同步回来）。

> 签名密钥 `fada-release.jks` 请妥善保管，丢失后无法再用同一签名更新。
