/* 法答网精选答问知识库 —— 导出模块（PDF / Markdown）
 * 整版 / 分篇（按批次、按单条）。纯前端生成，中文 PDF 通过 html2canvas 渲染保证可用，离线可用。
 */
(function () {
  'use strict';

  function getData() {
    var arr = (window.FADA_DATA || []).slice();
    // 优先使用 update.js 合并进的最新缓存（已经写入 window.FADA_DATA）
    arr.sort(function (a, b) { return b.batch - a.batch || String(a.id).localeCompare(String(b.id)); });
    return arr;
  }

  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function safeName(s) { return String(s).replace(/[\\/:*?"<>|]/g, '_').slice(0, 40); }

  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 1000);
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

  function exportMD(scope) {
    var all = getData();
    var list, title, subtitle, fname;
    if (scope.all) {
      list = all;
      title = '法答网精选答问知识库（全量）';
      subtitle = '全量收录 ' + all.length + ' 条问答';
      fname = '法答网精选答问_全量_' + all.length + '条_' + today() + '.md';
    } else if (scope.batch) {
      list = all.filter(function (q) { return q.batch == scope.batch; });
      if (!list.length) { alert('该批次暂无数据'); return; }
      title = '法答网精选答问 · 第' + scope.batch + '批';
      subtitle = (list[0].batchTitle || '') + '　共 ' + list.length + ' 条';
      fname = '法答网精选答问_第' + scope.batch + '批_' + today() + '.md';
    } else if (scope.qa) {
      var q = all.filter(function (x) { return x.id === scope.qa; })[0];
      if (!q) { alert('未找到该问答'); return; }
      list = [q];
      title = '法答网精选答问 · 第' + q.batch + '批';
      subtitle = q.batchTitle || '';
      fname = '法答网精选答问_' + q.id + '_' + today() + '.md';
    }
    var md = buildMarkdown(list, title, subtitle);
    downloadBlob(new Blob([md], { type: 'text/markdown;charset=utf-8' }), fname);
  }

  /* ---------------- PDF ---------------- */
  var pdfBusy = false;
  function setBusy(busy, label) {
    pdfBusy = busy;
    var bar = document.getElementById('exportBusy');
    if (bar) { bar.style.display = busy ? 'flex' : 'none'; }
    var txt = document.getElementById('exportBusyText');
    if (txt) txt.textContent = label || '';
    document.querySelectorAll('.export-btn').forEach(function (b) { b.disabled = busy; });
  }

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

  function escHtml(s) { return String(s == null ? '' : s).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }); }

  function canvasToPdf(canvas, doc, isFirst, W, H) {
    var img = canvas.toDataURL('image/jpeg', 0.92);
    if (!isFirst) doc.addPage();
    // 按宽度铺满 A4，按比例计算高度；过高时缩放适配单页
    var imgH = H * (canvas.height / canvas.width);
    if (imgH > W * 1.414) imgH = W * 1.414;
    doc.addImage(img, 'JPEG', 0, 0, W, imgH);
  }

  async function exportPDF(scope) {
    if (pdfBusy) return;
    var all = getData();
    var list, title, subtitle, fname;
    if (scope.all) {
      list = all;
      title = '法答网精选答问知识库（全量）';
      subtitle = '全量收录 ' + all.length + ' 条问答';
      fname = '法答网精选答问_全量_' + all.length + '条_' + today() + '.pdf';
    } else if (scope.batch) {
      list = all.filter(function (q) { return q.batch == scope.batch; });
      if (!list.length) { alert('该批次暂无数据'); return; }
      title = '法答网精选答问 · 第' + scope.batch + '批';
      subtitle = (list[0].batchTitle || '') + '　共 ' + list.length + ' 条';
      fname = '法答网精选答问_第' + scope.batch + '批_' + today() + '.pdf';
    } else if (scope.qa) {
      var q = all.filter(function (x) { return x.id === scope.qa; })[0];
      if (!q) { alert('未找到该问答'); return; }
      list = [q];
      title = '法答网精选答问 · 第' + q.batch + '批';
      subtitle = q.batchTitle || '';
      fname = '法答网精选答问_' + q.id + '_' + today() + '.pdf';
    }

    // 单条 / 小批量直接整页渲染；大批量分批渲染，避免超长 canvas 导致失败
    setBusy(true, '正在生成 PDF（0%）…');
    var node = null;
    try {
      if (typeof html2canvas !== 'function') throw new Error('PDF 组件未加载');
      var jsPDFCtor = (window.jspdf && window.jspdf.jsPDF) || window.jsPDF;
      if (!jsPDFCtor) throw new Error('PDF 组件未加载');

      var CHUNK = 8; // 每个 canvas 最多容纳的问答数
      var chunks = [];
      for (var i = 0; i < list.length; i += CHUNK) chunks.push(list.slice(i, i + CHUNK));

      var doc = new jsPDFCtor({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      var W = doc.internal.pageSize.getWidth();
      var H = doc.internal.pageSize.getHeight();
      var pageIdx = 0;
      for (var c = 0; c < chunks.length; c++) {
        node = makePrintNode(chunks[c], c === 0 ? title : title + '（续）', c === 0 ? subtitle : '');
        var canvas = await html2canvas(node, { scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false });
        canvasToPdf(canvas, doc, pageIdx === 0, W, H);
        pageIdx++;
        document.body.removeChild(node); node = null;
        setBusy(true, '正在生成 PDF（' + Math.round((c + 1) / chunks.length * 100) + '%）…');
      }
      doc.save(fname);
      setBusy(false, '');
    } catch (e) {
      if (node && node.parentNode) document.body.removeChild(node);
      setBusy(false, '');
      alert('PDF 生成失败：' + (e && e.message ? e.message : e));
    }
  }

  /* ---------------- 对外接口 ---------------- */
  window.FADAExport = {
    md: exportMD,
    pdf: exportPDF,
    count: function () { return getData().length; }
  };
})();
