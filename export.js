/* 法答网精选答问知识库 —— 导出模块（PDF / Markdown）
 * 交互：点导出按钮 → 弹窗（选范围：全部/批次/本篇）→ 一键下载 PDF/MD
 *       → 实时进度条 → 完成后可「打开文件」；另有「已下载文件」入口可查看/再次打开。
 * 原生(APK)：JS 生成内容 → base64 分块 → nativePromise('FileExporter') 写文件 + FileProvider 打开。
 * 网页端：保留 Blob + <a download> 兜底。
 * PDF：按 A4 页面高度把 canvas 切片成多页，保持文字原始比例（不再压成一页）。
 */
(function () {
  'use strict';

  function getData() {
    var arr = (window.FADA_DATA || []).slice();
    arr.sort(function (a, b) { return b.batch - a.batch || String(a.id).localeCompare(String(b.id)); });
    return arr;
  }

  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function safeName(s) { return String(s).replace(/[\\/:*?"<>|]/g, '_').slice(0, 40); }
  function escHtml(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fmtSize(n) {
    n = Number(n) || 0;
    return n < 1024 ? n + ' B' : (n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(1) + ' MB');
  }
  function fmtTime(ms) {
    if (!ms) return '';
    var d = new Date(Number(ms));
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function isNative() {
    var C = window.Capacitor;
    return !!(C && typeof C.isNativePlatform === 'function' && C.isNativePlatform());
  }

  /* ---------------- base64 编码（UTF-8 中文安全） ---------------- */
  function strToBase64(str) {
    var bytes;
    if (typeof TextEncoder === 'function') {
      bytes = new TextEncoder().encode(str);
    } else {
      var enc = encodeURIComponent(str), b = [];
      for (var i = 0; i < enc.length; i++) {
        if (enc[i] === '%') { b.push(parseInt(enc.substr(i + 1, 2), 16)); i += 2; }
        else b.push(enc.charCodeAt(i));
      }
      bytes = new Uint8Array(b);
    }
    var bin = '';
    var CH = 0x8000;
    for (var j = 0; j < bytes.length; j += CH) {
      bin += String.fromCharCode.apply(null, bytes.subarray(j, j + CH));
    }
    return btoa(bin);
  }
  function abToBase64(buf) {
    var bytes = new Uint8Array(buf), bin = '', CH = 0x8000;
    for (var j = 0; j < bytes.length; j += CH) {
      bin += String.fromCharCode.apply(null, bytes.subarray(j, j + CH));
    }
    return btoa(bin);
  }

  /* ---------------- 保存 + 打开（原生/网页双通道） ---------------- */
  function setStatus(t) { var el = document.getElementById('expStatus'); if (el) el.textContent = t; }
  function setProgress(pct) {
    pct = Math.max(0, Math.min(100, Math.round(pct)));
    var bar = document.getElementById('expBar'), txt = document.getElementById('expPct');
    if (bar) bar.style.width = pct + '%';
    if (txt) txt.textContent = pct + '%';
  }

  function saveNative(name, b64, mime, basePct, spanPct) {
    var C = window.Capacitor;
    if (!C || typeof C.nativePromise !== 'function') return Promise.reject(new Error('无原生桥'));
    return C.nativePromise('FileExporter', 'begin', { name: name }).then(function () {
      var CH = 64 * 1024; // 每块 64KB base64，避免 bridge 单次传超大字符串
      var total = Math.ceil(b64.length / CH);
      var chain = Promise.resolve();
      for (var i = 0; i < total; i++) {
        (function (idx) {
          chain = chain.then(function () {
            return C.nativePromise('FileExporter', 'write', { chunk: b64.slice(idx * CH, (idx + 1) * CH) });
          }).then(function () {
            setProgress(basePct + spanPct * (idx + 1) / Math.max(total, 1));
          });
        })(i);
      }
      return chain;
    }).then(function () {
      return C.nativePromise('FileExporter', 'finish', { name: name, mime: mime });
    });
  }

  function saveWeb(name, b64, mime) {
    var bin = atob(b64), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    var blob = new Blob([bytes], { type: mime });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 1500);
    return Promise.resolve();
  }

  function deliver(name, b64, mime, basePct, spanPct) {
    if (isNative()) {
      return saveNative(name, b64, mime, basePct, spanPct).then(function () {
        setStatus('已保存到下载目录，正在打开文件…');
        return { opened: true, name: name, mime: mime };
      });
    }
    setStatus('已生成，正在下载…');
    return saveWeb(name, b64, mime).then(function () { return { opened: false, name: name, mime: mime }; });
  }

  /* ---------------- Markdown ---------------- */
  function itemMarkdown(q, idx) {
    var lines = [];
    lines.push('## ' + (idx ? idx + '. ' : '') + q.question);
    lines.push('');
    lines.push('**批次**：第' + q.batch + '批 · ' + (q.batchTitle || '') + '  ');
    lines.push('**部门法**：' + (q.topic || '') + (q.date ? '  ' : '') + (q.date ? '**发布日期**：' + q.date : ''));
    lines.push('');
    if (q.consultant) lines.push('**咨询人**：' + q.consultant + '  ');
    if (q.expert) lines.push('**答疑专家**：' + q.expert + '  ');
    if (q.consultant || q.expert) lines.push('');
    lines.push('### 答疑意见');
    lines.push('');
    lines.push(q.answer || '');
    lines.push('');
    if (q.url) lines.push('[查看原文](' + q.url + ')');
    lines.push('');
    return lines.join('\n');
  }

  function buildMarkdown(list, title, subtitle) {
    var out = [];
    out.push('# ' + title);
    if (subtitle) out.push(subtitle);
    out.push('');
    out.push('> 数据来源：最高人民法院官网 · 法答网精选答问（court.gov.cn）');
    out.push('> 导出日期：' + today() + '　共 ' + list.length + ' 条');
    out.push('');
    out.push('---');
    out.push('');
    var lastBatch = null;
    list.forEach(function (q, i) {
      if (q.batch !== lastBatch) {
        out.push('# 第' + q.batch + '批 · ' + (q.batchTitle || ''));
        out.push('');
        lastBatch = q.batch;
      }
      out.push(itemMarkdown(q, i + 1));
    });
    out.push('---');
    out.push('');
    out.push('本知识库为学习与研究用途整理，答疑意见著作权归最高人民法院及答疑专家所有；具体内容以官网原文为准。');
    return out.join('\n');
  }

  function resolveScope(scope) {
    var all = getData(), list, title, subtitle, base;
    if (scope.qa) {
      var q = all.filter(function (x) { return x.id === scope.qa; })[0];
      if (!q) return null;
      list = [q];
      title = '法答网精选答问 · 第' + q.batch + '批';
      subtitle = q.batchTitle || '';
      base = '法答网精选答问_' + q.id + '_' + today();
    } else if (scope.ids && scope.ids.length) {
      // 按勾选的 ID 列表导出（检索结果「全选/下载选中」）
      var idset = {}; scope.ids.forEach(function (id) { idset[String(id)] = 1; });
      list = all.filter(function (x) { return idset[String(x.id)]; });
      if (!list.length) return null;
      title = '法答网精选答问（已选 ' + list.length + ' 条）';
      subtitle = scope.label || '检索结果勾选导出';
      base = '法答网精选答问_选中' + list.length + '条_' + today();
    } else if (scope.kw) {
      // 按关键词导出（检索词一键下载全篇匹配结果）
      var low = String(scope.kw).toLowerCase();
      list = all.filter(function (x) {
        return ((x.question || '') + (x.answer || '') + (x.batchTitle || '') + (x.topic || '') +
          (x.consultant || '') + (x.expert || '')).toLowerCase().indexOf(low) >= 0;
      });
      if (!list.length) return null;
      title = '法答网精选答问（检索「' + scope.kw + '」）';
      subtitle = '关键词「' + scope.kw + '」匹配 ' + list.length + ' 条';
      base = '法答网精选答问_检索_' + safeName(scope.kw) + '_' + list.length + '条_' + today();
    } else if (scope.topic) {
      // 按主题/部门法导出：跨批次把该主题的全部问答打包
      list = all.filter(function (x) { return x.topic === scope.topic; });
      if (!list.length) return null;
      var bset = {}; list.forEach(function (x) { bset[x.batch] = 1; });
      var nb = Object.keys(bset).length;
      title = '法答网精选答问 · ' + scope.topic + '专题';
      subtitle = scope.topic + '　共 ' + list.length + ' 条 · 跨 ' + nb + ' 个批次';
      base = '法答网精选答问_' + safeName(scope.topic) + '_' + list.length + '条_' + today();
    } else if (scope.batch) {
      list = all.filter(function (q) { return q.batch == scope.batch; });
      if (!list.length) return null;
      title = '法答网精选答问 · 第' + scope.batch + '批';
      subtitle = (list[0].batchTitle || '') + '　共 ' + list.length + ' 条';
      base = '法答网精选答问_第' + scope.batch + '批_' + today();
    } else {
      list = all;
      title = '法答网精选答问知识库（全量）';
      subtitle = '全量收录 ' + all.length + ' 条问答';
      base = '法答网精选答问_全量_' + all.length + '条_' + today();
    }
    return { list: list, title: title, subtitle: subtitle, base: base };
  }

  function doMD(scope) {
    var r = resolveScope(scope);
    if (!r) { setStatus('该范围暂无数据'); return Promise.reject(new Error('no data')); }
    setProgress(5);
    setStatus('正在生成 Markdown…');
    var md = buildMarkdown(r.list, r.title, r.subtitle);
    setProgress(20);
    var b64 = strToBase64(md);
    setStatus('正在保存文件…');
    return deliver(r.base + '.md', b64, 'text/markdown;charset=utf-8', 20, 75);
  }

  /* ---------------- PDF ---------------- */
  function makePrintNode(list, title, subtitle) {
    var wrap = document.createElement('div');
    wrap.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px;background:#fff;color:#1a1a1a;font-family:"Noto Sans CJK SC","PingFang SC","Microsoft YaHei",sans-serif;';
    var html = '<div style="padding:40px 48px;">';
    html += '<div style="border-bottom:3px solid #1b3a5c;padding-bottom:18px;margin-bottom:26px;">';
    html += '<div style="font-size:13px;color:#c9a227;letter-spacing:2px;">最高人民法院 · 法答网精选答问</div>';
    html += '<h1 style="font-size:26px;margin:8px 0;color:#1b3a5c;">' + escHtml(title) + '</h1>';
    if (subtitle) html += '<div style="font-size:14px;color:#5b6674;">' + escHtml(subtitle) + '</div>';
    html += '<div style="font-size:12px;color:#98a1ab;margin-top:8px;">导出日期 ' + today() + ' · 共 ' + list.length + ' 条</div>';
    html += '</div>';
    var lastBatch = null;
    list.forEach(function (q, i) {
      if (q.batch !== lastBatch) {
        html += '<div style="background:#f5ecd2;color:#8a6d12;font-size:16px;font-weight:700;padding:8px 14px;border-radius:4px;margin:26px 0 14px;">第' + q.batch + '批 · ' + escHtml(q.batchTitle || '') + '</div>';
        lastBatch = q.batch;
      }
      html += '<div style="margin-bottom:26px;page-break-inside:avoid;">';
      html += '<div style="font-size:17px;font-weight:700;color:#1b3a5c;line-height:1.5;margin-bottom:8px;">' + (i + 1) + '. ' + escHtml(q.question) + '</div>';
      html += '<div style="font-size:11px;color:#8a929c;margin-bottom:10px;">' + (q.topic ? '部门法：' + escHtml(q.topic) : '') + (q.date ? '　发布：' + escHtml(q.date) : '') + (q.consultant ? '　咨询人：' + escHtml(q.consultant) : '') + (q.expert ? '　答疑专家：' + escHtml(q.expert) : '') + '</div>';
      html += '<div style="font-size:14px;line-height:1.85;color:#333;text-align:justify;white-space:pre-wrap;">' + escHtml(q.answer || '') + '</div>';
      if (q.url) html += '<div style="font-size:11px;color:#1a6fd4;margin-top:10px;">原文：' + escHtml(q.url) + '</div>';
      html += '</div>';
    });
    html += '<div style="border-top:1px solid #e5e2da;margin-top:30px;padding-top:14px;font-size:11px;color:#98a1ab;line-height:1.7;">数据来源：最高人民法院官网 · 法答网精选答问（court.gov.cn）<br>本知识库为学习与研究用途整理，答疑意见著作权归最高人民法院及答疑专家所有；具体内容以官网原文为准。</div>';
    html += '</div>';
    wrap.innerHTML = html;
    document.body.appendChild(wrap);
    return wrap;
  }

  /* 把整块 canvas 按 A4 页面高度切片：每片一页，文字保持原始比例，内容不丢失。
   * 关键修复：之前把整块压到一页（imgH 截断），导致文字挤成一团、超出丢失、PDF 无法查看。 */
  function canvasToPdf(doc, canvas, isFirst, W, H) {
    var cw = canvas.width, ch = canvas.height;
    // A4 一页(image 宽=W)在 canvas 坐标系里对应的高度
    var sliceH = Math.max(1, Math.floor(H * cw / W));
    var y = 0, first = isFirst, added = 0;
    while (y < ch) {
      var h = Math.min(sliceH, ch - y);
      var tmp = document.createElement('canvas');
      tmp.width = cw; tmp.height = h;
      var ctx = tmp.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, cw, h);
      ctx.drawImage(canvas, 0, y, cw, h, 0, 0, cw, h);
      var img = tmp.toDataURL('image/jpeg', 0.92);
      if (!first) doc.addPage();
      // 图片宽铺满 W，高度按原始宽高比，绝不压缩
      doc.addImage(img, 'JPEG', 0, 0, W, W * h / cw);
      y += h; first = false; added++;
    }
    return added;
  }

  // 动态补载 PDF 依赖：加载器竞态或 CDN 偶发失败时兜底，避免"PDF 组件未加载"
  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src; s.async = true;
      s.onload = resolve; s.onerror = function () { reject(new Error('加载失败: ' + src)); };
      document.head.appendChild(s);
    });
  }
  async function ensurePdfLibs() {
    var tries = [
      ['./vendor/html2canvas.min.js', './vendor/jspdf.umd.min.js'],
      ['vendor/html2canvas.min.js', 'vendor/jspdf.umd.min.js']
    ];
    for (var pass = 0; pass < tries.length; pass++) {
      if (typeof html2canvas !== 'function') { try { await loadScript(tries[pass][0]); } catch (e) {} }
      var C = (window.jspdf && window.jspdf.jsPDF) || window.jsPDF;
      if (!C) { try { await loadScript(tries[pass][1]); } catch (e) {} }
      if (typeof html2canvas === 'function' && ((window.jspdf && window.jspdf.jsPDF) || window.jsPDF)) return true;
    }
    return false;
  }

  async function doPDF(scope) {
    var r = resolveScope(scope);
    if (!r) { setStatus('该范围暂无数据'); return Promise.reject(new Error('no data')); }
    if (typeof html2canvas !== 'function' || !((window.jspdf && window.jspdf.jsPDF) || window.jsPDF)) {
      setStatus('正在加载 PDF 组件…');
      var ok = await ensurePdfLibs();
      if (!ok) throw new Error('PDF 组件未加载，请检查网络后重试');
    }
    var jsPDFCtor = (window.jspdf && window.jspdf.jsPDF) || window.jsPDF;
    if (!jsPDFCtor) throw new Error('PDF 组件未加载');

    var CHUNK = 6; // 每块渲染 6 条，避免单块 canvas 过高触发 WebView canvas 上限
    var chunks = [];
    for (var i = 0; i < r.list.length; i += CHUNK) chunks.push(r.list.slice(i, i + CHUNK));
    var doc = new jsPDFCtor({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    var W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
    var node = null;
    try {
      for (var c = 0; c < chunks.length; c++) {
        node = makePrintNode(chunks[c], c === 0 ? r.title : r.title + '（续）', c === 0 ? r.subtitle : '');
        var canvas = await html2canvas(node, { scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false });
        canvasToPdf(doc, canvas, c === 0, W, H);
        document.body.removeChild(node); node = null;
        setProgress(Math.round(5 + 70 * (c + 1) / chunks.length));
        setStatus('正在生成 PDF（' + Math.round((c + 1) / chunks.length * 100) + '%）…');
      }
    } catch (e) {
      if (node && node.parentNode) document.body.removeChild(node);
      throw e;
    }
    var buf = doc.output('arraybuffer');
    var b64 = abToBase64(buf);
    setStatus('正在保存 PDF 文件…');
    return deliver(r.base + '.pdf', b64, 'application/pdf', 75, 20);
  }

  /* ---------------- 导出弹窗 ---------------- */
  var dialogInited = false;
  function initDialog() {
    if (dialogInited || !document.body) return;
    dialogInited = true;
    var d = document.createElement('div');
    d.id = 'expDialog';
    d.style.cssText = 'position:fixed;inset:0;z-index:10000;background:rgba(10,20,35,.55);display:none;align-items:center;justify-content:center;padding:18px;';
    d.innerHTML =
      '<div id="expCard" style="width:100%;max-width:440px;max-height:88vh;overflow:auto;background:#fff;border-radius:14px;padding:20px;box-shadow:0 10px 40px rgba(0,0,0,.3);font-family:inherit;color:#1b3a5c;">' +
        '<div style="display:flex;align-items:flex-start;gap:10px;">' +
          '<div style="flex:1;">' +
            '<div id="expTitle" style="font-size:18px;font-weight:700;margin-bottom:4px;">导出文档</div>' +
            '<div style="font-size:12px;color:#8492a3;margin-bottom:14px;">法答网精选答问 · 选择范围后一键下载</div>' +
          '</div>' +
          '<button id="expTopClose" aria-label="关闭" style="width:32px;height:32px;flex:none;background:#eef2f7;color:#5b6674;border:0;border-radius:50%;font-size:20px;line-height:1;cursor:pointer;">×</button>' +
        '</div>' +
        '<div id="expMain">' +
          '<div id="expRangeLabel" style="font-size:13px;color:#5b6674;margin-bottom:6px;">下载范围</div>' +
          '<select id="expRange" style="width:100%;padding:10px;border:1px solid #d8dee7;border-radius:8px;font-size:14px;margin-bottom:14px;"></select>' +
          '<div id="expPickList" style="display:none;max-height:34vh;overflow:auto;border:1px solid #eef2f7;border-radius:8px;margin-bottom:14px;"></div>' +
          '<div style="display:flex;gap:10px;">' +
            '<button id="expGoPdf" style="flex:1;padding:12px;background:#1b3a5c;color:#fff;border:0;border-radius:8px;font-size:14px;font-weight:700;cursor:pointer;">一键下载 PDF</button>' +
            '<button id="expGoMd" style="flex:1;padding:12px;background:#c9a227;color:#1b3a5c;border:0;border-radius:8px;font-size:14px;font-weight:700;cursor:pointer;">一键下载 MD</button>' +
          '</div>' +
          '<div id="expProgWrap" style="display:none;margin-top:18px;">' +
            '<div style="display:flex;justify-content:space-between;font-size:12px;color:#5b6674;margin-bottom:6px;">' +
              '<span id="expStatus">准备中…</span><span id="expPct">0%</span>' +
            '</div>' +
            '<div style="height:8px;background:#eef2f7;border-radius:5px;overflow:hidden;">' +
              '<div id="expBar" style="height:100%;width:0%;background:linear-gradient(90deg,#1b3a5c,#c9a227);transition:width .2s;"></div>' +
            '</div>' +
            '<div style="display:flex;gap:10px;margin-top:14px;">' +
              '<button id="expOpen" style="flex:1;padding:10px;background:#2e7d5b;color:#fff;border:0;border-radius:8px;font-size:13px;font-weight:700;cursor:pointer;display:none;">打开文件</button>' +
              '<button id="expClose" style="flex:1;padding:10px;background:#eef2f7;color:#5b6674;border:0;border-radius:8px;font-size:13px;cursor:pointer;">关闭</button>' +
            '</div>' +
          '</div>' +
          '<div style="margin-top:16px;border-top:1px solid #eef2f7;padding-top:14px;">' +
            '<button id="expListBtn" style="width:100%;padding:10px;background:#f5ecd2;color:#8a6d12;border:0;border-radius:8px;font-size:13px;font-weight:700;cursor:pointer;">📁 查看已下载文件</button>' +
          '</div>' +
        '</div>' +
        '<div id="expFileView" style="display:none;">' +
          '<div id="expFileList" style="max-height:52vh;overflow:auto;margin-top:4px;"></div>' +
          '<button id="expFileBack" style="width:100%;margin-top:12px;padding:10px;background:#eef2f7;color:#5b6674;border:0;border-radius:8px;font-size:13px;cursor:pointer;">返回</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(d);

    // 关闭：顶部 ×、底部关闭、点遮罩空白处
    function close() { d.style.display = 'none'; }
    document.getElementById('expTopClose').onclick = close;
    document.getElementById('expClose').onclick = close;
    d.addEventListener('click', function (e) { if (e.target === d) close(); });

    document.getElementById('expOpen').onclick = function () {
      var name = d.getAttribute('data-name') || '';
      var mime = d.getAttribute('data-mime') || 'application/pdf';
      if (isNative() && name) {
        window.Capacitor.nativePromise('FileExporter', 'open', { name: name, mime: mime }).catch(function () {});
        setStatus('正在打开文件…');
      }
    };
    document.getElementById('expGoPdf').onclick = function () { run('pdf'); };
    document.getElementById('expGoMd').onclick = function () { run('md'); };

    document.getElementById('expListBtn').onclick = showFiles;
    document.getElementById('expFileBack').onclick = function () {
      document.getElementById('expMain').style.display = 'block';
      document.getElementById('expFileView').style.display = 'none';
      document.getElementById('expTitle').textContent = '导出文档';
    };
  }

  /* 已下载文件列表 */
  function showFiles() {
    document.getElementById('expMain').style.display = 'none';
    document.getElementById('expFileView').style.display = 'block';
    document.getElementById('expTitle').textContent = '已下载文件';
    var box = document.getElementById('expFileList');
    box.innerHTML = '<div style="font-size:13px;color:#8a929c;padding:10px 2px;">正在读取…</div>';
    if (!isNative()) {
      box.innerHTML = '<div style="font-size:13px;color:#8a929c;padding:10px 2px;">网页版请在浏览器下载管理中查看；APP 内可在此查看并打开已导出文件。</div>';
      return;
    }
    window.Capacitor.nativePromise('FileExporter', 'list', {}).then(function (r) {
      var files = (r && r.files) || [];
      if (!files.length) {
        box.innerHTML = '<div style="font-size:13px;color:#8a929c;padding:10px 2px;">下载目录暂无导出文件。保存位置：' + escHtml((r && r.dir) || '') + '</div>';
        return;
      }
      var html = '<div style="font-size:11px;color:#98a1ab;margin-bottom:8px;word-break:break-all;">保存位置：' + escHtml((r && r.dir) || '') + '</div>';
      files.forEach(function (f, i) {
        html += '<div style="display:flex;align-items:center;gap:8px;padding:10px 0;border-bottom:1px solid #eef2f7;">' +
          '<div style="flex:1;min-width:0;">' +
            '<div style="font-size:13px;font-weight:600;color:#1b3a5c;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + escHtml(f.name) + '</div>' +
            '<div style="font-size:11px;color:#98a1ab;margin-top:2px;">' + fmtSize(f.size) + ' · ' + fmtTime(f.mtime) + '</div>' +
          '</div>' +
          '<button data-fi="' + i + '" class="expFileOpen" style="flex:none;padding:7px 12px;background:#2e7d5b;color:#fff;border:0;border-radius:7px;font-size:12px;cursor:pointer;">打开</button>' +
        '</div>';
      });
      box.innerHTML = html;
      var btns = box.querySelectorAll('.expFileOpen');
      for (var k = 0; k < btns.length; k++) {
        (function (btn) {
          btn.onclick = function () {
            var f = files[Number(btn.getAttribute('data-fi'))];
            window.Capacitor.nativePromise('FileExporter', 'open', { name: f.name, mime: f.mime }).catch(function () {});
          };
        })(btns[k]);
      }
    }).catch(function (e) {
      box.innerHTML = '<div style="font-size:13px;color:#c0392b;padding:10px 2px;">读取失败：' + escHtml((e && e.message) || '未知') + '</div>';
    });
  }

  function showDialog(initialScope) {
    initDialog();
    var d = document.getElementById('expDialog');
    var sel = document.getElementById('expRange');
    var all = getData();
    var batches = [];
    all.forEach(function (q) { if (batches.indexOf(q.batch) < 0) batches.push(q.batch); });
    batches.sort(function (a, b) { return b - a; });
    var opts = '<option value="all">全部问答（' + all.length + '条）</option>';
    batches.forEach(function (b) { opts += '<option value="' + b + '">第' + b + '批</option>'; });
    sel.innerHTML = opts;
    // 每次打开先复位"已锁定条目"预览，非勾选场景不显示
    var plReset = document.getElementById('expPickList');
    if (plReset) { plReset.style.display = 'none'; plReset.innerHTML = ''; }
    // 动态范围：勾选的 ID 列表 / 关键词，作为置顶选项注入
    window.__expDynamic = null;
    if (initialScope && initialScope.ids && initialScope.ids.length) {
      window.__expDynamic = { ids: initialScope.ids.slice(), label: initialScope.label || '' };
      var dynLabel = initialScope.label || ('已选 ' + initialScope.ids.length + ' 条');
      // 勾选驱动：对象已确定，锁定为单一选项，不再让用户去批次下拉里重新选择
      sel.innerHTML = '<option value="__dynamic">' + escHtml(dynLabel) + '（已锁定，不再选批次）</option>';
      sel.value = '__dynamic';
      sel.disabled = true;
      // 列出将要下载的条目，让用户核对"下载对象"
      var idset = {}; initialScope.ids.forEach(function (i) { idset[String(i)] = 1; });
      var picked = all.filter(function (x) { return idset[String(x.id)]; });
      var pl = document.getElementById('expPickList');
      var ph = '<div style="padding:9px 11px;font-size:12px;color:#5b6674;border-bottom:1px solid #eef2f7;">'
        + '已锁定 <b style="color:#1b3a5c;">' + picked.length + '</b> 条勾选条目，仅下载以下内容：</div>';
      picked.forEach(function (x, i) {
        ph += '<div style="padding:7px 11px;font-size:12px;line-height:1.45;color:#33465e;border-bottom:1px solid #f3f6fa;">'
          + (i + 1) + '. ' + escHtml(String(x.question).length > 46 ? String(x.question).slice(0, 46) + '…' : x.question)
          + ' <span style="color:#98a1ab;">第' + x.batch + '批</span></div>';
      });
      pl.innerHTML = ph;
      pl.style.display = 'block';
    } else if (initialScope && initialScope.kw) {
      window.__expDynamic = { kw: initialScope.kw };
      sel.innerHTML = '<option value="__dynamic">检索「' + escHtml(initialScope.kw) + '」的结果</option>' + opts;
      sel.value = '__dynamic';
      sel.disabled = false;
    } else if (initialScope && initialScope.topic) {
      var tl = all.filter(function (x) { return x.topic === initialScope.topic; });
      var tbs = {}; tl.forEach(function (x) { tbs[x.batch] = 1; });
      window.__expDynamic = { topic: initialScope.topic };
      sel.innerHTML = '<option value="__dynamic">' + escHtml(initialScope.topic) + '专题（' + tl.length + '条 · 跨' + Object.keys(tbs).length + '批）</option>' + opts;
      sel.value = '__dynamic';
      sel.disabled = false;
    } else if (initialScope && initialScope.qa) {
      var q = all.filter(function (x) { return x.id === initialScope.qa; })[0];
      if (q) sel.innerHTML = '<option value="qa:' + q.id + '">本篇 · ' + escHtml(String(q.question).slice(0, 24)) + '</option>' + opts;
      sel.value = 'qa:' + initialScope.qa;
      sel.disabled = true;
    } else if (initialScope && initialScope.batch) {
      sel.value = String(initialScope.batch);
      sel.disabled = false;
    } else {
      sel.value = 'all';
      sel.disabled = false;
    }
    document.getElementById('expMain').style.display = 'block';
    document.getElementById('expFileView').style.display = 'none';
    document.getElementById('expTitle').textContent = '导出文档';
    document.getElementById('expProgWrap').style.display = 'none';
    document.getElementById('expOpen').style.display = 'none';
    document.getElementById('expBar').style.width = '0%';
    document.getElementById('expPct').textContent = '0%';
    document.getElementById('expStatus').textContent = '选择范围后，点上方「一键下载」按钮';
    running = false;
    d.style.display = 'flex';
  }

  function currentScope() {
    var sel = document.getElementById('expRange');
    var v = sel.value;
    if (v === '__dynamic' && window.__expDynamic) return window.__expDynamic;
    if (v.indexOf('qa:') === 0) return { qa: v.slice(3) };
    if (v === 'all') return { all: true };
    return { batch: v };
  }

  var running = false;
  function run(fmt) {
    if (running) return;
    running = true;
    document.getElementById('expProgWrap').style.display = 'block';
    document.getElementById('expOpen').style.display = 'none';
    setProgress(0);
    var scope = currentScope();
    var task;
    try {
      task = fmt === 'pdf' ? doPDF(scope) : doMD(scope);
    } catch (e) {
      running = false;
      setStatus('❌ 失败：' + ((e && e.message) || '未知错误'));
      return;
    }
    Promise.resolve(task).then(function (res) {
      running = false;
      setProgress(100);
      setStatus(isNative() ? '✅ 已完成，文件已保存到下载目录' : '✅ 已完成，文件已下载');
      var d = document.getElementById('expDialog');
      d.setAttribute('data-name', (res && res.name) || '');
      d.setAttribute('data-mime', fmt === 'pdf' ? 'application/pdf' : 'text/markdown');
      document.getElementById('expOpen').style.display = isNative() ? 'inline-block' : 'none';
    }).catch(function (e) {
      running = false;
      setStatus('❌ 失败：' + ((e && e.message) || '未知错误'));
    });
  }

  /* ---------------- 对外接口 ---------------- */
  window.FADAExport = {
    md: function (scope) { showDialog(scope || { all: true }); },
    pdf: function (scope) { showDialog(scope || { all: true }); },
    files: function () { initDialog(); showFiles(); var d = document.getElementById('expDialog'); if (d) d.style.display = 'flex'; },
    count: function () { return getData().length; }
  };
})();
