/* 法答网精选答问知识库 —— 版本在线更新模块
 * 网页版：同源读取 version.json。
 * APK 环境：依次尝试候选线上地址读取 version.json（GitHub 优先，workbuddy 兜底），
 *           与内置 APP_VERSION 对比；线上版本更高时提示下载安装。
 * 这样即便 GitHub Pages 尚未部署，旧版也能通过兜底地址收到更新提示。
 */
(function () {
  'use strict';

  // 内置版本号 —— 每次重新打包 APK / 发布网页时手工递增
  var APP_VERSION = '1.3.7';

  // 候选线上基址（按优先级）。用户名已设为 pingan-sudong。
  var CANDIDATES = [
    'https://pingan-sudong.github.io/fada-knowledge/',                       // GitHub Pages（主）
    'https://a2180a04e7ff343b6.app.workbuddy.host/?sharecode=DL3U4NK3IF' // workbuddy（兜底，仍在线）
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

  function showBanner(info, base) {
    if (document.getElementById('verBanner')) return;
    var apkUrl = absApkUrl(info.apkUrl || '', base);
    var bar = document.createElement('div');
    bar.id = 'verBanner';
    bar.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:9999;background:linear-gradient(135deg,#1b3a5c,#24496f);color:#fff;padding:14px 18px;box-shadow:0 -3px 16px rgba(0,0,0,.25);display:flex;flex-direction:column;align-items:center;gap:8px;font-family:inherit;';
    var notes = (info.notes || '').replace(/\n/g, '；');
    bar.innerHTML =
      '<div style="width:100%;max-width:720px;display:flex;align-items:center;gap:14px;flex-wrap:wrap;justify-content:center;">' +
        '<div style="flex:1;min-width:240px;">' +
          '<div style="font-size:14px;font-weight:700;">发现新版本 v' + esc(info.version) + '（当前 v' + APP_VERSION + '）</div>' +
          '<div style="font-size:12px;color:#c7d6e8;margin-top:3px;">' + esc(notes) + '</div>' +
        '</div>' +
        (apkUrl ? '<a id="verDownload" href="' + esc(apkUrl).replace(/"/g, '&quot;') + '" download style="background:#c9a227;color:#1b3a5c;font-weight:700;font-size:14px;text-decoration:none;padding:10px 20px;border-radius:7px;white-space:nowrap;cursor:pointer;">下载安装新版</a>' : '') +
        '<button id="verClose" style="background:transparent;border:1px solid #6a86a6;color:#c7d6e8;font-size:13px;padding:9px 14px;border-radius:7px;cursor:pointer;">稍后</button>' +
      '</div>' +
      '<div id="verDiag" style="font-size:11px;color:#9fc0e0;width:100%;max-width:720px;text-align:center;">v14 · 点「下载安装新版」可查看状态</div>';
    document.body.appendChild(bar);
    document.getElementById('verClose').onclick = function () { bar.style.display = 'none'; };
    var dlink = document.getElementById('verDownload');
    var diag = document.getElementById('verDiag');
    function say(t) { if (diag) diag.textContent = t; }
    if (dlink && apkUrl) {
      dlink.addEventListener('click', function (e) {
        var C = window.Capacitor;
        var native = !!(C && C.isNativePlatform && C.isNativePlatform());
        if (!native) { say('网页环境：开始下载…'); return; }  // 网页端保留 <a download> 默认行为
        e.preventDefault();  // 安卓 WebView 不支持 <a download>

        // 三级兜底，按可靠性排序；每一步状态都写入横幅诊断行，真机测试可直接看到卡在哪一步。
        // ① 自研 UrlOpener 插件：Intent.ACTION_VIEW 交给系统，立即 resolve，最可靠；
        // ② Capacitor 官方 Browser 插件（若 JS 层恰好已加载）；
        // ③ location.href 直接跳转（最后兜底）。
        function step1() {
          say('① 正在调起系统浏览器（UrlOpener）…');
          if (typeof C.nativePromise === 'function') {
            return C.nativePromise('UrlOpener', 'open', { url: apkUrl });
          }
          return Promise.reject(new Error('无 nativePromise'));
        }
        function step2() {
          say('② 改用 Browser 插件…');
          var B = C.Plugins && C.Plugins.Browser;
          if (B && typeof B.open === 'function') return B.open({ url: apkUrl });
          if (typeof C.nativePromise === 'function') return C.nativePromise('Browser', 'open', { url: apkUrl });
          return Promise.reject(new Error('无 Browser 插件'));
        }
        function step3() {
          say('③ 直接跳转本页…');
          try { location.href = encodeURI(apkUrl); } catch (e2) {}
        }
        try {
          Promise.resolve(step1()).then(function () {
            say('✅ 已调起系统浏览器，请在浏览器中完成下载安装');
          }).catch(function (e1) {
            Promise.resolve(step2()).then(function () {
              say('✅ 已调起应用内浏览器，请在浏览器中完成下载安装');
            }).catch(function (e2) {
              step3();
              say('③ 已尝试直接跳转：' + ((e2 && e2.message) || '未知'));
            });
          });
        } catch (e3) {
          say('异常：' + ((e3 && e3.message) || '未知'));
          step3();
        }
      });
    }
  }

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

  window.FADAVersion = { check: check, current: APP_VERSION, candidates: CANDIDATES, showBanner: showBanner };
})();
