/* 拾光图库 · 离线缓存
   目的：手机上第二次打开、页与页之间来回翻的时候，样式、脚本和看过的图不再重新下载。
   规则：
     - 图片（assets/）：缓存优先，取到就直接用
     - 样式、脚本（css/ js/，地址里带 ?v= 版本号）：缓存优先
     - 页面（HTML）和清单（data/）：先走网络，网络慢或断了才用缓存的
   发布新版时把下面的 VER 改一下（和页面里的 ?v= 一起改），旧缓存会在下次打开时清掉。 */

var VER = '20261214f';
var CACHE = 'sg-' + VER;

var CORE = [
  './',
  'index.html',
  'avatars.html',
  'wallpapers.html',
  'sponsor.html',
  'about.html',
  'css/style.css?v=' + VER,
  'js/common.js?v=' + VER,
  'js/gallery.js?v=' + VER,
  'js/viewer.js?v=' + VER,
  'js/scrolltop.js?v=' + VER,
  'data/works.js'
];

/* ---------- 安装：先把常用的那份存下来 ---------- */
self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return Promise.all(CORE.map(function (url) {
        // 逐个存，一个失败不影响其他
        return cache.add(new Request(url, { cache: 'reload' })).catch(function () {});
      }));
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

/* ---------- 激活：清掉上一版留下的缓存 ---------- */
self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key !== CACHE && key.indexOf('sg-') === 0) return caches.delete(key);
        return null;
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

/* ---------- 取图：有缓存直接给 ---------- */
function cacheFirst(request) {
  return caches.match(request).then(function (hit) {
    if (hit) return hit;

    return fetch(request).then(function (res) {
      if (res && res.status === 200 && res.type === 'basic') {
        var copy = res.clone();
        caches.open(CACHE).then(function (cache) { cache.put(request, copy); }).catch(function () {});
      }
      return res;
    });
  });
}

/* ---------- 取页面和清单：先要新的，网络不行再给缓存 ---------- */
function networkFirst(request) {
  return new Promise(function (resolve, reject) {
    var settled = false;

    function fromCache() {
      return caches.match(request).then(function (hit) {
        if (hit) return hit;
        throw new Error('no cache');
      });
    }

    // 网太慢就别干等，缓存里有就先给
    var timer = setTimeout(function () {
      if (settled) return;
      fromCache().then(function (hit) {
        if (settled) return;
        settled = true;
        resolve(hit);
      }).catch(function () {});
    }, 1500);

    fetch(request).then(function (res) {
      clearTimeout(timer);
      if (res && res.status === 200 && res.type === 'basic') {
        var copy = res.clone();
        caches.open(CACHE).then(function (cache) { cache.put(request, copy); }).catch(function () {});
      }
      if (settled) return;
      settled = true;
      resolve(res);
    }).catch(function (err) {
      clearTimeout(timer);
      if (settled) return;
      fromCache().then(function (hit) {
        settled = true;
        resolve(hit);
      }).catch(function () {
        settled = true;
        reject(err);
      });
    });
  });
}

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;

  var url;
  try { url = new URL(request.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return;

  // 页面：换了图、改了字都要马上看到新的
  if (request.mode === 'navigate' ||
      (request.headers.get('accept') || '').indexOf('text/html') >= 0) {
    event.respondWith(networkFirst(request));
    return;
  }

  // 清单：新图加了要很快出现在列表里，也先走网络
  if (url.pathname.indexOf('/data/') >= 0) {
    event.respondWith(networkFirst(request));
    return;
  }

  // 图片、样式、脚本：有缓存就用缓存（样式脚本地址带版本号，不会拿到旧的）
  if (/\/(assets|css|js)\//.test(url.pathname)) {
    event.respondWith(cacheFirst(request));
  }
});