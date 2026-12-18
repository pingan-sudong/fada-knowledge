/* 法答网精选答问知识库 —— 导出模块（PDF / Markdown）
 * 交互：点导出按钮 → 弹窗（选范围：全部/批次/本篇；选格式：PDF/MD）→ 一键下载
 *       → 实时进度条 → 完成后可「打开文件」。
 * 原生(APK)：JS 生成内容 → base64 分块 → nativePromise('FileExporter') 写文件 + FileProvider 打开。
 * 网页端：保留 Blob + <a download> 兜底。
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
  function escHtml(s) { return String(s == null ? '' : s).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }); }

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
            setProgress(Math.round(basePct + spanPct * (idx + 1) / Math.max(total, 1)));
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
        return { opened: true };
      });
    }
    setStatus('已生成，正在下载…');
    return saveWeb(name, b64, mime).then(function () { return { opened: false }; });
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

  function canvasToPdf(canvas, doc, isFirst, W, H) {
    var img = canvas.toDataURL('image/jpeg', 0.92);
    if (!isFirst) doc.addPage();
    var imgH = H * (canvas.height / canvas.width);
    if (imgH > W * 1.414) imgH = W * 1.414;
    doc.addImage(img, 'JPEG', 0, 0, W, imgH);
  }

  async function doPDF(scope) {
    var r = resolveScope(scope);
    if (!r) { setStatus('该范围暂无数据'); return Promise.reject(new Error('no data')); }
    if (typeof html2canvas !== 'function') throw new Error('PDF 组件未加载');
    var jsPDFCtor = (window.jspdf && window.jspdf.jsPDF) || window.jsPDF;
    if (!jsPDFCtor) throw new Error('PDF 组件未加载');

    var CHUNK = 8;
    var chunks = [];
    for (var i = 0; i < r.list.length; i += CHUNK) chunks.push(r.list.slice(i, i + CHUNK));
    var doc = new jsPDFCtor({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    var W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
    var node = null;
    try {
      for (var c = 0; c < chunks.length; c++) {
        node = makePrintNode(chunks[c], c === 0 ? r.title : r.title + '（续）', c === 0 ? r.subtitle : '');
        var canvas = await html2canvas(node, { scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false });
        canvasToPdf(canvas, doc, c === 0, W, H);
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
      '<div style="width:100%;max-width:420px;background:#fff;border-radius:14px;padding:22px;box-shadow:0 10px 40px rgba(0,0,0,.3);font-family:inherit;color:#1b3a5c;">' +
        '<div style="font-size:18px;font-weight:700;margin-bottom:4px;">导出文档</div>' +
        '<div style="font-size:12px;color:#8492a3;margin-bottom:16px;">法答网精选答问 · 选择范围后一键下载</div>' +
        '<div style="font-size:13px;color:#5b6674;margin-bottom:6px;">下载范围</div>' +
        '<select id="expRange" style="width:100%;padding:10px;border:1px solid #d8dee7;border-radius:8px;font-size:14px;margin-bottom:16px;"></select>' +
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
      '</div>';
    document.body.appendChild(d);
    document.getElementById('expClose').onclick = function () { d.style.display = 'none'; };
    document.getElementById('expOpen').onclick = function () {
      var name = document.getElementById('expDialog').getAttribute('data-name') || '';
      var mime = document.getElementById('expDialog').getAttribute('data-mime') || 'application/pdf';
      if (isNative() && name) {
        window.Capacitor.nativePromise('FileExporter', 'open', { name: name, mime: mime }).catch(function () {});
        setStatus('正在打开文件…');
      }
    };
    document.getElementById('expGoPdf').onclick = function () { run('pdf'); };
    document.getElementById('expGoMd').onclick = function () { run('md'); };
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
    if (initialScope && initialScope.qa) {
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
    document.getElementById('expProgWrap').style.display = 'none';
    document.getElementById('expOpen').style.display = 'none';
    document.getElementById('expBar').style.width = '0%';
    document.getElementById('expPct').textContent = '0%';
    document.getElementById('expStatus').textContent = '选择范围后，点上方「一键下载」按钮';
    d.style.display = 'flex';
  }

  function currentScope() {
    var sel = document.getElementById('expRange');
    var v = sel.value;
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
    var task = fmt === 'pdf' ? doPDF(scope) : doMD(scope);
    Promise.resolve(task).then(function () {
      running = false;
      setProgress(100);
      setStatus(isNative() ? '✅ 已完成，文件已保存到下载目录' : '✅ 已完成，文件已下载');
      var r = resolveScope(scope);
      var ext = fmt === 'pdf' ? 'pdf' : 'md';
      var name = r ? r.base + '.' + ext : '';
      var d = document.getElementById('expDialog');
      d.setAttribute('data-name', name);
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
    count: function () { return getData().length; }
  };
})();
