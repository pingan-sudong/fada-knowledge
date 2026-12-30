/* 法答网精选答问知识库 —— 版本在线更新模块
 * 网页版：同源读取 version.json。
 * APK 环境：依次尝试候选线上地址读取 version.json（Gitee 优先，GitHub Pages 备用，workbuddy 兜底），
 *           与内置 APP_VERSION 对比；线上版本更高时提示下载安装。
 * 这样即便 GitHub Pages 尚未部署，旧版也能通过兜底地址收到更新提示。
 */
(function () {
  'use strict';

  // 内置版本号 —— 每次重新打包 APK / 发布网页时手工递增
  var APP_VERSION = '1.4.10';

  // 候选线上基址（按优先级）。用户名已设为 pingan-sudong。
  var CANDIDATES = [
    'https://gitee.com/sudong22/fada-knowledge/raw/master/',                // Gitee（国内主通道）
    'https://pingan-sudong.github.io/fada-knowledge/',                      // GitHub Pages（海外/备用）
    'https://a2180a04e7ff343b6.app.workbuddy.host/?sharecode=DL3U4NK3IF'  // workbuddy（兜底）
  ];

  function isNative() {
    return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  }
  function httpGet(url) {
    // Capacitor 各版本对 CapacitorHttp 暴露方式不同：逐一严格探测，
    // 只有当对象的 get 确实是函数时才认定为插件对象（切勿把 get 函数本身当作插件调用）。
    function pick(o) { return o && typeof o.get === 'function' ? o : null; }
    function fetchText(u) {
      return fetch(u, { cache: 'no-store' }).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.text();
      });
    }
    var H = null;
    var C = window.Capacitor;
    if (C && C.Plugins) H = pick(C.Plugins.CapacitorHttp) || pick(C.Plugins.Http);
    if (!H) H = pick(window.CapacitorHttp);
    if (H) {
      try {
        return Promise.resolve(H.get({ url: url, headers: {}, timeout: 15000 })).then(function (r) {
          return typeof r.data === 'string' ? r.data : JSON.stringify(r.data || {});
        }).catch(function () { return fetchText(url); });
      } catch (e) {}
    }
    return fetchText(url);
  }
  // 把候选基址拼成真正的 version.json 地址（保留 sharecode 等 query），并附加时间戳防缓存
  function manifestUrl(base) {
    var qi = base.indexOf('?');
    var path = (qi >= 0 ? base.slice(0, qi) : base).replace(/\/$/, '') + '/version.json';
    var query = qi >= 0 ? base.slice(qi + 1) : '';
    return path + '?' + (query ? query + '&' : '') + '_t=' + Date.now();
  }
  function cmp(a, b) {
    var pa = String(a || '').split('.').map(Number), pb = String(b || '').split('.').map(Number);
    for (var i = 0; i < Math.max(pa.length, pb.length); i++) {
      var x = pa[i] || 0, y = pb[i] || 0;
      if (x > y) return 1;
      if (x < y) return -1;
    }
    return 0;
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }); }

  function absApkUrl(apkUrl, base) {
    if (!apkUrl) return '';
    if (apkUrl.indexOf('http') === 0) return apkUrl;
    var b = base.split('?')[0].replace(/\/$/, '');
    var q = base.split('?')[1] || '';
    return b + '/' + apkUrl.replace(/^\.\//, '') + (q ? '?' + q : '');
  }

  // 原生下载器会把进度回传到 window.__apkProgress(pct, status)，这里更新弹窗进度条
  var _progressSink = null;
  window.__apkProgress = function (pct, status) {
    if (_progressSink) _progressSink(Number(pct) || 0, status || '');
  };

  function showUpdateDialog(info, base) {
    if (document.getElementById('updDialog')) return;
    var apkUrl = absApkUrl(info.apkUrl || '', base);
    var notes = (info.notes || '').replace(/\n/g, '；');

    var mask = document.createElement('div');
    mask.id = 'updDialog';
    mask.style.cssText = 'position:fixed;inset:0;z-index:10000;background:rgba(8,20,34,.6);display:flex;align-items:center;justify-content:center;padding:20px;font-family:inherit;';
    mask.innerHTML =
      '<div style="width:100%;max-width:380px;background:#fff;border-radius:16px;padding:26px 24px 22px;box-shadow:0 20px 60px rgba(0,0,0,.35);text-align:center;">' +
        '<div style="font-size:34px;line-height:1;margin-bottom:10px;">⬆️</div>' +
        '<div style="font-size:18px;font-weight:800;color:#1b3a5c;margin-bottom:6px;">发现新版本</div>' +
        '<div style="font-size:14px;color:#444;margin-bottom:4px;">新版本 v' + esc(info.version) + ' · 当前 v' + APP_VERSION + '</div>' +
        '<div id="updNotes" style="font-size:13px;color:#666;line-height:1.6;margin:10px 0 18px;max-height:96px;overflow:auto;">' + esc(notes) + '</div>' +
        '<div id="updActions" style="display:flex;gap:10px;">' +
          '<button id="updLater" style="flex:1;padding:11px;border:1px solid #c9d4e0;background:#fff;color:#5a6b7d;border-radius:9px;font-size:14px;cursor:pointer;">稍后</button>' +
          '<button id="updNow" style="flex:2;padding:11px;border:0;background:linear-gradient(135deg,#1b3a5c,#24496f);color:#fff;border-radius:9px;font-size:14px;font-weight:700;cursor:pointer;">立即更新</button>' +
        '</div>' +
        '<div id="updProgress" style="display:none;">' +
          '<div style="height:10px;background:#e8eef5;border-radius:6px;overflow:hidden;margin:6px 0 8px;">' +
            '<div id="updBar" style="height:100%;width:0%;background:linear-gradient(90deg,#c9a227,#e0bc3a);border-radius:6px;transition:width .25s;"></div>' +
          '</div>' +
          '<div id="updPct" style="font-size:15px;font-weight:700;color:#1b3a5c;margin:8px 0;">0%</div>' +
          '<div id="updStatus" style="font-size:12px;color:#7a8896;line-height:1.5;">准备下载…</div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(mask);

    var bar = document.getElementById('updBar');
    var pct = document.getElementById('updPct');
    var status = document.getElementById('updStatus');
    var actions = document.getElementById('updActions');
    var progress = document.getElementById('updProgress');

    _progressSink = function (p, st) {
      if (progress.style.display === 'none') return;
      bar.style.width = Math.max(0, Math.min(100, p)) + '%';
      pct.textContent = Math.round(p) + '%';
      if (st === 'downloading') status.textContent = '正在下载安装包… ' + Math.round(p) + '%';
      else if (st === 'installing') { status.textContent = '下载完成，正在打开安装界面…'; pct.textContent = '100%'; bar.style.width = '100%'; }
      else if (st === 'failed') { status.textContent = '下载失败，请检查网络后重试，或到通知栏查看'; }
      else if (st === 'done') status.textContent = '下载完成';
    };

    document.getElementById('updLater').onclick = function () {
      if (document.body.contains(mask)) document.body.removeChild(mask);
      _progressSink = null;
    };

    document.getElementById('updNow').onclick = function () {
      actions.style.display = 'none';
      progress.style.display = 'block';
      status.textContent = '正在准备下载…';
      var C = window.Capacitor;
      var native = !!(C && C.isNativePlatform && C.isNativePlatform());

      function startNativeDownload() {
        if (typeof C.nativePromise === 'function')
          return C.nativePromise('ApkUpdater', 'download', { url: apkUrl });
        return Promise.reject(new Error('无原生桥'));
      }

      if (native) {
        Promise.resolve(startNativeDownload()).then(function () {
          status.textContent = '已开始下载，请稍候…';
        }).catch(function (err) {
          status.textContent = '调起下载失败：' + ((err && err.message) || '未知');
        });
      } else {
        // 网页环境：直接用 <a download> 触发浏览器下载
        status.textContent = '网页环境：开始下载…';
        var a = document.createElement('a');
        a.href = apkUrl; a.download = ''; document.body.appendChild(a); a.click();
        document.body.removeChild(a);
      }
    };
  }

  // 兼容旧调用：showBanner 现在等价于弹窗
  function showBanner(info, base) { showUpdateDialog(info, base); }

  function decide(info, base, silent) {
    if (!info || !info.version) return { ok: false };
    var newer = cmp(info.version, APP_VERSION) > 0;
    if (newer && !silent) showBanner(info, base);
    // 带回下载信息，供"检查版本更新"按钮手动弹出带下载按钮的横幅
    return { ok: true, version: info.version, current: APP_VERSION, newer: newer,
             info: info, base: base, apkUrl: absApkUrl(info.apkUrl || '', base) };
  }

  // silent=true 时不弹横幅，只返回比较结果（供"检查版本更新"按钮显示状态）
  async function check(silent) {
    // 网页版：同源读取，线上受 sharecode 鉴权需补参数
    if (!isNative()) {
      try {
        var u = './version.json?_t=' + Date.now();
        if (location.protocol !== 'file:') {
          var mm = location.search.match(/[?&]sharecode=([^&]+)/);
          var sc = mm ? decodeURIComponent(mm[1]) : 'DL3U4NK3IF';
          u += '&sharecode=' + encodeURIComponent(sc);
        }
        var resp = await fetch(u, { cache: 'no-store' });
        return decide(await resp.json(), './', silent);
      } catch (e) { return { ok: false }; }
    }
    // APK：按候选地址依次尝试，任一成功即处理并停止
    for (var i = 0; i < CANDIDATES.length; i++) {
      var base = CANDIDATES[i];
      try {
        var txt = await httpGet(manifestUrl(base));
        var info = JSON.parse(txt);
        if (info && info.version) return decide(info, base, silent);
      } catch (e) { /* 该地址不可用，尝试下一个 */ }
    }
    return { ok: false };
  }

  window.FADAVersion = {
    check: check, current: APP_VERSION, candidates: CANDIDATES,
    showBanner: showBanner, showUpdateDialog: showUpdateDialog
  };
})();
