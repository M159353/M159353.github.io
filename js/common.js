/* ==========================================================================
   拾光图库 · 全站公用脚本
   负责：清单解析、数量统计、返回顶部、图片加载失败占位、页脚年份
   ========================================================================== */

(function () {
  'use strict';

  var CATS = ['真人', '二次元'];

  /* ----------------------------------------------------------------------
     0. 滚动位置
        刷新、从别处进来都从顶部开始看；只有从大图点「返回列表」才接上次的位置。
        具体由 head 里的 js/scrolltop.js 在页面空白时就接管，这里不再重复处理
     ---------------------------------------------------------------------- */

  /* ----------------------------------------------------------------------
     1. 读清单（data/works.js 里的 window.SG_WORKS）
        每项是 { path, w, h }，也兼容只写路径的旧格式
        文件名就是信息：分类-标题.jpg
     ---------------------------------------------------------------------- */
  function toItem(raw) {
    var path = typeof raw === 'string' ? raw : (raw && raw.path) || '';
    var w = (raw && raw.w) || 0;
    var h = (raw && raw.h) || 0;

    // 列表里用的那张小图，放在 assets/thumbs/，和原图同名
    var thumb = (raw && raw.thumb) || path
      .replace('assets/avatars/', 'assets/thumbs/')
      .replace('assets/wallpapers/', 'assets/thumbs/');
    var tw = (raw && raw.tw) || 0;
    var th = (raw && raw.th) || 0;
    var color = (raw && raw.c) || '';

    var type = path.indexOf('assets/avatars/') === 0 ? 'avatar' : 'wallpaper';
    var base = path.split('/').pop().replace(/\.[^.]+$/, '');

    var category = '';
    for (var i = 0; i < CATS.length; i++) {
      if (base.indexOf(CATS[i]) === 0) { category = CATS[i]; break; }
    }

    // 去掉分类前缀后，如果紧跟「男」「女」，那就是性别，剩下的才是标题
    var rest = base.replace(/^(真人|二次元)[\s\-_]*/, '');
    var sex = '';
    var sexMatch = rest.match(/^(男|女)[\s\-_]+(.+)$/);
    if (sexMatch) {
      sex = sexMatch[1];
      rest = sexMatch[2];
    }

    var title = rest || base;

    // 长边在高就是竖屏，读不到尺寸的留空，两种方向里都不藏它
    var orient = '';
    if (w > 0 && h > 0) orient = h >= w ? 'v' : 'h';

    return {
      id: path,
      src: path,
      thumb: thumb,
      type: type,
      category: category,
      sex: sex,
      title: title,
      w: w,
      h: h,
      tw: tw,
      th: th,
      color: color,
      orient: orient
    };
  }

  function loadData() {
    var files = window.SG_WORKS || [];
    return Promise.resolve(files.map(toItem));
  }

  /* ----------------------------------------------------------------------
     2. 数量统计
     [data-count="all|avatar|wallpaper|真人|二次元"] 显示对应数量，
     可加 data-suffix="张" 补个单位
     ---------------------------------------------------------------------- */
  function countBy(key, list) {
    if (key === 'all') return list.length;
    if (key === 'avatar' || key === 'wallpaper') {
      return list.filter(function (it) { return it.type === key; }).length;
    }
    return list.filter(function (it) { return it.category === key; }).length;
  }

  function fillCounts(list) {
    Array.prototype.forEach.call(document.querySelectorAll('[data-count]'), function (el) {
      var n = countBy(el.getAttribute('data-count'), list);
      var suffix = el.getAttribute('data-suffix');
      var zero = el.getAttribute('data-zero');

      if (n === 0 && zero !== null) {
        el.textContent = zero;
        return;
      }
      el.textContent = n + (suffix ? ' ' + suffix : '');
    });
  }

  /* ----------------------------------------------------------------------
     3. 返回顶部按钮
     ---------------------------------------------------------------------- */
  var backTop = document.getElementById('backTop');

  if (backTop) {
    var toggleBackTop = function () {
      var top = window.pageYOffset || document.documentElement.scrollTop || 0;
      backTop.classList.toggle('is-show', top > 420);
    };

    window.addEventListener('scroll', toggleBackTop, { passive: true });
    toggleBackTop();

    backTop.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  /* ----------------------------------------------------------------------
     3.5 筛选条吸顶：页头多高算出来，滑到顶时给条阴影
     ---------------------------------------------------------------------- */
  var headerEl = document.querySelector('.site-header');
  var toolbarEl = document.querySelector('.toolbar');

  function headerHeight() {
    return headerEl ? headerEl.offsetHeight : 0;
  }

  function syncHeaderHeight() {
    document.documentElement.style.setProperty('--header-h', headerHeight() + 'px');
    updateStuck();
  }

  function updateStuck() {
    if (!toolbarEl) return;
    var top = toolbarEl.getBoundingClientRect().top;
    toolbarEl.classList.toggle('is-stuck', top <= headerHeight() + 1);
  }

  if (toolbarEl) {
    // 每帧最多算一次：滚动事件一秒能来几十个，每次都量一遍位置会拖慢滑动
    var stuckTick = false;

    function onScrollStuck() {
      if (stuckTick) return;
      stuckTick = true;
      window.requestAnimationFrame(function () {
        stuckTick = false;
        updateStuck();
      });
    }

    window.addEventListener('scroll', onScrollStuck, { passive: true });
    window.addEventListener('resize', syncHeaderHeight, { passive: true });
    window.addEventListener('load', syncHeaderHeight);
    syncHeaderHeight();
  }

  /* ----------------------------------------------------------------------
     4. 图片：加载成功标记，失败时显示占位
     事件委托，所有图片统一处理，新增图片不用改代码
     ---------------------------------------------------------------------- */
  document.addEventListener('load', function (event) {
    var img = event.target;
    if (img && img.tagName === 'IMG') {
      img.setAttribute('data-loaded', '1');
    }
  }, true);

  document.addEventListener('error', function (event) {
    var img = event.target;
    if (!img || img.tagName !== 'IMG' || img.getAttribute('data-failed') === '1') {
      return;
    }

    // 手机网络抖动很容易断一两张，先悄悄重试两次，别直接摊成空白
    var tries = parseInt(img.getAttribute('data-retry') || '0', 10);
    if (tries < 2) {
      var base = img.getAttribute('data-base-src');
      if (!base) {
        base = img.getAttribute('src') || '';
        img.setAttribute('data-base-src', base);
      }
      if (base) {
        img.setAttribute('data-retry', String(tries + 1));
        var sep = base.indexOf('?') >= 0 ? '&' : '?';
        var next = base + sep + 'again=' + (tries + 1) + '-' + Date.now();
        setTimeout(function () { img.src = next; }, tries === 0 ? 800 : 2400);
        return;
      }
    }

    img.setAttribute('data-failed', '1');

    // 单图页：图藏起来但保留占位，底下换成一句说明，页面不塌
    if (img.id === 'viewerImg') {
      img.style.visibility = 'hidden';
      var stage = img.closest('.viewer-stage') || img.parentElement;
      if (stage) stage.classList.add('is-broken');
    } else {
      img.style.display = 'none';
    }

    var box = img.parentElement;
    var fallback = box ? box.querySelector('.thumb-fallback') : null;
    if (fallback) fallback.removeAttribute('hidden');
  }, true);

  /* ----------------------------------------------------------------------
     4.5 单图页主图：先摆缩略图，原图在后台取回来再换上
         4K 的原图动辄一两兆，手机等它下完之前只能看着空白。
         小图 30KB 上下，先看清楚是哪张，原图到了再换，
         换完显示的还是原图，长按存下来的也是原图
     ---------------------------------------------------------------------- */
  var photo = document.getElementById('viewerImg');

  if (photo && photo.getAttribute('data-full')) {
    var fullSrc = photo.getAttribute('data-full');

    var pre = new Image();
    pre.decoding = 'async';
    pre.onload = function () {
      photo.removeAttribute('data-full');   // 已经是原图了，失败重试别再退回小图
      photo.setAttribute('src', fullSrc);
    };
    pre.onerror = function () {
      // 原图没取到就留着这张小图，不把图整没了
      photo.removeAttribute('data-full');
    };

    // 等页面自己先画完再开始取原图，小图才不会被 4K 挤在后面
    if (document.readyState === 'complete') {
      pre.src = fullSrc;
    } else {
      window.addEventListener('load', function () { pre.src = fullSrc; });
    }
  }

  /* ----------------------------------------------------------------------
     6. 离线缓存：换页、再打开时，样式脚本和看过的图不用重新下载
        只在 https 下注册；注册不上也不影响看图
     ---------------------------------------------------------------------- */
  if ('serviceWorker' in navigator &&
      (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    var swURL = location.pathname.indexOf('/p/') >= 0 ? '../sw.js' : 'sw.js';
    window.addEventListener('load', function () {
      navigator.serviceWorker.register(swURL).catch(function () { /* 没有就算了 */ });
    });
  }

  /* ----------------------------------------------------------------------
     5. 页脚年份
     ---------------------------------------------------------------------- */
  Array.prototype.forEach.call(document.querySelectorAll('[data-year]'), function (el) {
    el.textContent = String(new Date().getFullYear());
  });

  /* ----------------------------------------------------------------------
     6.5 单图页的上一张 / 下一张：跟着列表页的筛选走
         在列表页选了分类、男女，点进来翻的就该是同一批；没选就看同竖横
     ---------------------------------------------------------------------- */
  function listPathOf(listPage) {
    return location.pathname.replace(/\/p\/[^/]*$/, '/' + listPage);
  }

  // 列表页存的筛选条件：{ f: 分类, s: 男女, d: 竖横 }
  // 地址上带着就先认地址（点图时带过来了，翻页一路传下去，不会丢）
  function readFilter(listPage) {
    var q = null;
    try { q = new URLSearchParams(location.search); } catch (e) {}
    if (q) {
      var f = q.get('f'), s = q.get('s'), d = q.get('d');
      if (f || s || d) return { f: f || '全部', s: s || '', d: d || '' };
    }
    try {
      var raw = sessionStorage.getItem('sg:filter:' + listPathOf(listPage));
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  // 能翻的那一组：和列表页当时那一屏完全一样 ——
  // 同类型、同竖横、同分类、同男女，顺序也是后放的在前
  function neighbors(item, items, listPage, ignoreFilter) {
    var f = ignoreFilter ? null : readFilter(listPage);
    var dir = (f && f.d) || item.orient;

    var out = items.filter(function (it) {
      return it.type === item.type && it.orient === dir;
    });

    if (f && f.s) {
      out = out.filter(function (it) { return it.sex === f.s; });
    }
    if (f && f.f && f.f !== '全部') {
      out = out.filter(function (it) { return it.category === f.f; });
    }

    return out.reverse();   // 和列表一样，后放的在前
  }

  // 翻页时把筛选条件带在地址上
  var activeFilter = null;

  function filterQuery() {
    if (!activeFilter) return '';
    var parts = [];
    if (activeFilter.f && activeFilter.f !== '全部') {
      parts.push('f=' + encodeURIComponent(activeFilter.f));
    }
    if (activeFilter.s) parts.push('s=' + encodeURIComponent(activeFilter.s));
    if (activeFilter.d) parts.push('d=' + encodeURIComponent(activeFilter.d));
    return parts.length ? '?' + parts.join('&') : '';
  }

  function photoURL(item) {
    var base = item.id.split('/').pop().replace(/\.[^.]+$/, '');
    return encodeURIComponent(base) + '.html' + filterQuery();
  }

  function fixPhotoNav(listPage) {
    if (!document.getElementById('viewerImg')) return;

    var base = decodeURIComponent(location.pathname.split('/').pop()).replace(/\.html$/, '');

    loadData().then(function (items) {
      var cur = null;
      for (var i = 0; i < items.length; i++) {
        var name = items[i].id.split('/').pop().replace(/\.[^.]+$/, '');
        if (name === base) { cur = items[i]; break; }
      }
      if (!cur) return;

      activeFilter = readFilter(listPage);

      var list = neighbors(cur, items, listPage);
      var idx = list.indexOf(cur);

      if (idx < 0) {
        // 筛选里没有这张（换过分类、从别处进来），退回只看同竖横，别留一串错的链接
        activeFilter = null;
        list = neighbors(cur, items, listPage, true);
        idx = list.indexOf(cur);
      }
      if (idx < 0) return;

      var prev = idx > 0 ? list[idx - 1] : null;
      var next = idx < list.length - 1 ? list[idx + 1] : null;

      // 回列表时把筛选条件也带回去，点回还是刚才那一屏
      var back = document.querySelector('.viewer-back');
      if (back) {
        var href = (back.getAttribute('href') || '').split('?')[0];
        if (href) back.setAttribute('href', href + filterQuery());
      }

      var prev = idx > 0 ? list[idx - 1] : null;
      var next = idx < list.length - 1 ? list[idx + 1] : null;

      setStageNav(document.querySelector('.stage-prev'), prev);
      setStageNav(document.querySelector('.stage-next'), next);

      var links = document.querySelectorAll('.page-nav a');
      setPageNav(links[0], prev, '‹ 上一张');
      setPageNav(links[1], next, '下一张 ›');

      // 顺手把上一张、下一张的页面取一份放旁边，翻页几乎不用等
      Array.prototype.forEach.call(document.querySelectorAll('link[rel="prefetch"]'), function (l) {
        if (l.parentNode) l.parentNode.removeChild(l);
      });
      [prev, next].forEach(function (t) {
        if (!t) return;
        var tag = document.createElement('link');
        tag.rel = 'prefetch';
        tag.href = photoURL(t);
        document.head.appendChild(tag);
      });

      var count = document.querySelector('.page-nav-count');
      if (count) count.textContent = (idx + 1) + ' / ' + list.length;

      var viewerCount = document.querySelector('.viewer-count');
      if (viewerCount && cur.w > 0 && cur.h > 0) {
        viewerCount.textContent = '第 ' + (idx + 1) + ' 张，这一类一共 ' + list.length +
          ' 张 · ' + cur.w + ' × ' + cur.h;
      }
    }).catch(function () { /* 取不到就按页面自带的链接走 */ });
  }

  function setStageNav(btn, target) {
    if (!btn) return;
    if (target) {
      btn.href = photoURL(target);
      btn.removeAttribute('hidden');
      btn.removeAttribute('aria-disabled');
    } else {
      btn.removeAttribute('href');
      btn.setAttribute('aria-disabled', 'true');
      btn.setAttribute('hidden', 'hidden');
    }
  }

  function setPageNav(link, target, label) {
    if (!link) return;
    if (target) {
      link.href = photoURL(target);
      link.textContent = label;
      link.classList.remove('is-off');
      link.removeAttribute('aria-disabled');
    } else {
      link.removeAttribute('href');
      link.textContent = label;
      link.classList.add('is-off');
      link.setAttribute('aria-disabled', 'true');
    }
  }

  /* ----------------------------------------------------------------------
     7. 对外暴露的小工具
     ---------------------------------------------------------------------- */
  window.SG = {
    loadData: loadData,
    countBy: countBy,
    fillCounts: fillCounts,
    neighbors: neighbors,
    fixPhotoNav: fixPhotoNav,

    /* 转义 JSON 里的文字，防止特殊字符破坏页面 */
    esc: function (value) {
      if (value === null || value === undefined) return '';
      return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    },

    /* 取文件名，占位提示里显示该放哪个文件 */
    fileName: function (path) {
      if (!path) return '';
      var parts = String(path).split('/');
      return parts[parts.length - 1];
    }
  };

  // 页面里有数量占位就先填上（列表页由 gallery.js 再次渲染，结果一致）
  if (document.querySelector('[data-count]')) {
    loadData().then(fillCounts).catch(function () { /* 读取失败交给具体页面提示 */ });
  }
})();