/* ==========================================================================
   拾光图库 · 列表页脚本
   读 data/works.js 里的清单，渲染卡片，按真人 / 二次元筛选
   页面用 #grid 上的 data-type 控制显示哪一类：
     data-type="avatar|wallpaper"
   ========================================================================== */

(function () {
  'use strict';

  var grid = document.getElementById('grid');
  if (!grid) return;

  var fixedType = grid.getAttribute('data-type') || '';

  var stateEl = document.getElementById('gridState');
  var filtersEl = document.getElementById('filters');
  var subEl = document.getElementById('filtersSub');
  var segEl = document.getElementById('seg');

  var ALL = null;          // 全部素材
  var BASE = [];           // 当前页面范围内的素材（头像页就只含头像）
  var currentFilter = '全部';
  var currentSex = '';     // 男 / 女 / 空 = 不限
  var currentDir = segEl ? 'v' : '';   // 竖版 v / 横版 h；有分段控件的页面必选其一

  /* 筛选条件记一笔：点开图再回来，还是刚才那一批 */
  var filterKey = 'sg:filter:' + location.pathname;
  try {
    var savedFilter = JSON.parse(sessionStorage.getItem(filterKey) || 'null');
    if (savedFilter) {
      currentFilter = savedFilter.f || '全部';
      currentSex = savedFilter.s || '';
      if (segEl) {
        currentDir = savedFilter.d === 'h' ? 'h' : 'v';
      } else {
        currentDir = savedFilter.d || '';
      }
    }
  } catch (e) {}

  /* 地址上带了分类 / 男女 / 竖横（从单图页点「返回列表」回来），以地址为准 */
  try {
    var q = new URLSearchParams(location.search);
    if (q.get('f')) currentFilter = q.get('f');
    if (q.get('s')) currentSex = q.get('s');
    if (q.get('d')) {
      currentDir = q.get('d') === 'h' ? 'h' : 'v';
      if (!segEl) currentDir = '';
    }
  } catch (e) {}

  function saveFilter() {
    try {
      sessionStorage.setItem(filterKey, JSON.stringify({
        f: currentFilter, s: currentSex, d: currentDir
      }));
    } catch (e) {}
  }

  /* ---------- 取数据（common.js 里已缓存，不会重复请求） ---------- */
  window.SG.loadData()
    .then(function (list) {
      ALL = list;
      BASE = fixedType ? ALL.filter(function (it) { return it.type === fixedType; }) : ALL;

      window.SG.fillCounts(ALL);
      renderChipCounts();
      bindFilter();
      renderActiveChip();
      renderActiveSub();
      renderGrid();
      restoreScroll();
    })
    .catch(function (err) {
      if (stateEl) {
        stateEl.innerHTML =
          '<span class="state-title">素材列表没加载出来</span>' +
          '<span>如果是直接双击打开的页面，浏览器会拦着不让读文件，' +
          '用本地服务器打开一下就好。</span>';
        stateEl.removeAttribute('hidden');
      }
      if (window.console) console.warn('[拾光图库] 数据加载失败：', err);
    });

  /* ---------- 筛选 ---------- */
  function bindFilter() {
    if (filtersEl) {
      filtersEl.addEventListener('click', function (e) {
        var btn = e.target.closest('.chip');
        if (!btn || btn.classList.contains('is-empty')) return;

        /* 分类只挑一个：点别的就换过去，点已经选中的那个就退回「不限」，两页一样 */
        var raw = btn.getAttribute('data-filter') || '全部';
        var next = (raw === currentFilter && raw !== '全部') ? '全部' : raw;
        if (next === currentFilter) return;      // 本来就在「不限」，点了不用重绘

        currentFilter = next;
        renderActiveChip();
        renderChipCounts();
        renderGrid();
        flashGrid();
        saveFilter();
      });
    }

    /* 男女：和上面那排互不影响，点一下加上，再点一下取消 */
    if (subEl) {
      subEl.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-sex]');
        if (!btn || btn.classList.contains('is-empty')) return;
        var sex = btn.getAttribute('data-sex');
        currentSex = currentSex === sex ? '' : sex;
        renderActiveSub();
        renderChipCounts();
        renderGrid();
        flashGrid();
        saveFilter();
      });
    }

    /* 竖版 / 横版 分段：一次只摆一种比例 */
    if (segEl) {
      segEl.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-seg]');
        if (!btn) return;
        var dir = btn.getAttribute('data-seg');
        if (dir === currentDir) return;
        currentDir = dir;
        renderActiveSub();
        renderChipCounts();
        renderGrid();
        flashGrid();
        saveFilter();
      });
    }

    // 空结果里的「看全部」按钮
    document.addEventListener('click', function (e) {
      var reset = e.target.closest('[data-reset-filter]');
      if (!reset) return;
      e.preventDefault();
      currentFilter = '全部';
      currentSex = '';
      // 壁纸页必须留在一个分段里，回竖版，不能两版混着排
      currentDir = segEl ? 'v' : '';
      renderActiveChip();
      renderActiveSub();
      renderChipCounts();
      renderGrid();
      flashGrid();
      saveFilter();
    });
  }

  /* 换分类后，让列表有一次看得见的刷新：
     内容淡入，并且列表不在视野里时带过去 */
  function flashGrid() {
    grid.classList.remove('is-swap');
    void grid.offsetWidth;
    grid.classList.add('is-swap');

    var box = grid.getBoundingClientRect();
    var toolbar = filtersEl ? filtersEl.getBoundingClientRect() : box;
    var headerEl = document.querySelector('.site-header');
    var headerH = headerEl ? headerEl.offsetHeight : 0;

    if (box.top < headerH + 60 || box.top > window.innerHeight - 140) {
      var target = window.scrollY + box.top - (headerH + toolbar.height + 28);
      window.scrollTo({ top: Math.max(target, 0), behavior: 'auto' });
    }
  }

  function renderActiveChip() {
    if (!filtersEl) return;
    Array.prototype.forEach.call(filtersEl.querySelectorAll('.chip'), function (chip) {
      var on = chip.getAttribute('data-filter') === currentFilter;
      chip.classList.toggle('is-active', on);
      chip.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function renderActiveSub() {
    if (subEl) {
      Array.prototype.forEach.call(subEl.querySelectorAll('[data-sex]'), function (chip) {
        var on = chip.getAttribute('data-sex') === currentSex;
        chip.classList.toggle('is-active', on);
        chip.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }
    if (segEl) {
      Array.prototype.forEach.call(segEl.querySelectorAll('[data-seg]'), function (btn) {
        var on = btn.getAttribute('data-seg') === currentDir;
        btn.classList.toggle('is-active', on);
        btn.setAttribute('aria-selected', on ? 'true' : 'false');
      });
    }
  }

  /* ---------- 数量统计 ---------- */
  function matchedByCat(it) {
    return currentFilter === '全部' || it.category === currentFilter;
  }

  // 按钮上的数字就是「点下去会剩几张」；算出 0 的那个点不动，
  // 这样任何点法都不会点进一片空白，也不用再解释「为什么是空的」
  function markEmpty(el, n) {
    var chip = el.closest ? el.closest('.chip') : null;
    if (!chip) return;
    var off = n === 0;
    chip.classList.toggle('is-empty', off);
    chip.setAttribute('aria-disabled', off ? 'true' : 'false');
    if (off) {
      chip.setAttribute('title', '这个组合还没有图，换个条件');
    } else {
      chip.removeAttribute('title');
    }
  }

  // 筛选按钮上的数字，按当前页面范围统计，分类和男女各带对方的条件
  function renderChipCounts() {
    // 有分段控件的页面，所有数字都只算当前这一段
    function inSeg(it) {
      return !segEl || it.orient === currentDir;
    }

    // 分类：跟着当前选中的性别一起算
    Array.prototype.forEach.call(document.querySelectorAll('[data-chip-count]'), function (el) {
      var key = el.getAttribute('data-chip-count');
      var n = BASE.filter(function (it) {
        if (!inSeg(it)) return false;
        if (currentSex && it.sex !== currentSex) return false;
        return key === 'all' || it.category === key;
      }).length;
      el.textContent = n;
      markEmpty(el, n);
    });

    // 男女：跟着当前分类一起算
    Array.prototype.forEach.call(document.querySelectorAll('[data-sex-count]'), function (el) {
      var key = el.getAttribute('data-sex-count');
      var n = BASE.filter(function (it) {
        return inSeg(it) && matchedByCat(it) && it.sex === key;
      }).length;
      el.textContent = n;
      markEmpty(el, n);
    });

    // 分段按钮上的总数
    Array.prototype.forEach.call(document.querySelectorAll('[data-seg-count]'), function (el) {
      var key = el.getAttribute('data-seg-count');
      var n = BASE.filter(function (it) { return it.orient === key; }).length;
      el.textContent = n;
    });
  }

  /* ---------- 列表 ---------- */
  function renderGrid() {
    var list = BASE.filter(function (it) {
      if (!matchedByCat(it)) return false;
      if (currentSex && it.sex !== currentSex) return false;
      if (currentDir && it.orient !== currentDir) return false;
      return true;
    }).reverse();   // 清单是按放图先后排的，倒过来就是后放的在前

    if (!list.length) {
      // 正常点选不会走到这里（数字为 0 的按钮点不动）。
      // 留着是防旧链接、旧记忆里的条件：直接退回不限，不让人对着空白页
      if (currentFilter !== '全部' || currentSex) {
        currentFilter = '全部';
        currentSex = '';
        renderActiveChip();
        renderActiveSub();
        renderChipCounts();
        renderGrid();
        return;
      }

      grid.innerHTML = '';
      var filtered = BASE.length && (!segEl && currentDir);
      showState(
        filtered ? '这个条件还没有图' : '还没有放图',
        filtered ? '换个条件看看，或者点下面回到全部。' : '图放进去就会出现在这里。',
        !!filtered
      );
      return;
    }

    if (stateEl) {
      stateEl.setAttribute('hidden', 'hidden');
      stateEl.classList.remove('is-empty');
    }

    grid.innerHTML = list.map(function (it, i) {
      return cardHTML(it, i);
    }).join('');

    watchImgs();
    loadNear();
  }

  /* 列表里的图自己管加载：滑到附近才取，不指望浏览器自带的懒加载。
     手机上有浏览器的懒加载会漏，滑过去了还是块纯色，点进去才看见图 */
  var watcher = null;

  function loadNear() {
    var imgs = grid.querySelectorAll('img[data-src]');
    if (!imgs.length) return;

    var line = window.innerHeight + 1200;   // 提前一屏多开始取，滑到就是现成的
    Array.prototype.forEach.call(imgs, function (img) {
      if (img.getBoundingClientRect().top > line) return;
      var src = img.getAttribute('data-src');
      if (!src) return;
      img.removeAttribute('data-src');
      img.setAttribute('src', src);
    });
  }

  function watchImgs() {
    if (watcher) {
      watcher.disconnect();
      watcher = null;
    }

    var imgs = grid.querySelectorAll('img[data-src]');
    if (!imgs.length) return;

    // 老浏览器没有 IntersectionObserver，就按位置算
    if (!('IntersectionObserver' in window)) {
      loadNear();
      return;
    }

    watcher = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var img = entry.target;
        var src = img.getAttribute('data-src');
        if (src) {
          img.removeAttribute('data-src');
          img.setAttribute('src', src);
        }
        watcher.unobserve(img);
      });
    }, { rootMargin: '1200px 0px' });

    Array.prototype.forEach.call(imgs, function (img) { watcher.observe(img); });
  }

  /* 兜一层：滚动时再按位置补一遍，观察器没来得及回调的也能补上 */
  var nearTick = false;
  window.addEventListener('scroll', function () {
    if (nearTick) return;
    nearTick = true;
    window.requestAnimationFrame(function () {
      nearTick = false;
      loadNear();
    });
  }, { passive: true });

  /* 从详情页退回来时，有的手机浏览器会直接把上次的列表还原，
     图片不重新请求，看着像只剩刚看过的那一张。回来就重画一遍。
     重画会改变高度，所以顺手把滚动位置放回原处。 */
  var scrollKey = 'sg:scroll:' + location.pathname;
  var savedY = 0;
  try {
    savedY = parseInt(sessionStorage.getItem(scrollKey) || '0', 10) || 0;
  } catch (e) { savedY = 0; }

  function restoreScroll() {
    if (!savedY) return;
    // 只有刚才是点「返回列表」回来的才接着上次的位置；
    // 刷新、清空条件重进、从别处过来，都从顶部开始（由 js/scrolltop.js 判定）
    if (!window.SG_ALLOW_RESTORE) {
      savedY = 0;
      try { sessionStorage.removeItem(scrollKey); } catch (e) {}
      return;
    }
    window.scrollTo(0, savedY);
  }

  window.addEventListener('pageshow', function (e) {
    if (!e.persisted || !BASE.length) return;
    // 按浏览器返回键从缓存里回来，位置是原来那个，接着用
    window.SG_ALLOW_RESTORE = true;
    renderGrid();
    restoreScroll();
  });

  // 点开某张之前记下位置，回来才不会跳回顶部
  var saveTimer = 0;
  window.addEventListener('scroll', function () {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      try { sessionStorage.setItem(scrollKey, String(window.scrollY)); } catch (e) {}
    }, 150);
  }, { passive: true });

  document.addEventListener('click', function (e) {
    if (!e.target.closest('.card')) return;
    try { sessionStorage.setItem(scrollKey, String(window.scrollY)); } catch (err) {}
  });

  // 当前选中的分类、男女，挂到单图页地址后面（不带就没选，等于全部）
  function filterQuery() {
    var parts = [];
    if (currentFilter && currentFilter !== '全部') {
      parts.push('f=' + encodeURIComponent(currentFilter));
    }
    if (currentSex) parts.push('s=' + encodeURIComponent(currentSex));
    if (segEl && currentDir) parts.push('d=' + encodeURIComponent(currentDir));
    return parts.length ? '?' + parts.join('&') : '';
  }

  // 读图用的替代文字：二次元女头像 · 樱花，比只写「头像」更容易被搜到
  function altText(item) {
    var who = (item.category || '') + (item.sex || '');
    var kind = item.type === 'avatar' ? '头像' : '壁纸';
    var head = who ? who + kind : kind;
    return item.title ? head + ' · ' + item.title : head;
  }

  function cardHTML(item, index) {
    var esc = window.SG.esc;
    var alt = esc(altText(item));
    // 第一屏那几张直接取，后面的先放着，等滑到附近再由 watchImgs 取
    var first = (index || 0) < 8;
    var srcAttr = first
      ? ' src="' + esc(item.thumb) + '"'
      : ' data-src="' + esc(item.thumb) + '"';
    var priority = (index || 0) === 0 ? ' fetchpriority="high"' : '';

    // 缩略图还没下来的时候，先铺这张图自己的主色，不白闪
    var styleAttr = item.color ? ' style="--c:' + item.color + '"' : '';

    // 列表里放的是小图，尺寸按小图写，加载完页面不会跳一下
    var size = item.tw > 0 && item.th > 0
      ? ' width="' + item.tw + '" height="' + item.th + '"'
      : (item.w > 0 && item.h > 0 ? ' width="' + item.w + '" height="' + item.h + '"' : '');

    // 每张图有自己的静态地址，转发出去带标题和预览图；
    // 后面挂上当前的分类和男女，点进去翻页才知道该翻哪一批
    var pageHref = 'p/' + encodeURIComponent(
      item.id.split('/').pop().replace(/\.[^.]+$/, '')
    ) + '.html' + filterQuery();

    return '<a class="card" href="' + pageHref + '" aria-label="看' + alt + '大图">' +
        '<div class="thumb"' + styleAttr + '>' +
          '<img' + srcAttr + ' alt="' + alt + '"' + size + ' decoding="async"' + priority + '>' +
          '<span class="thumb-fallback" hidden>' +
            '<span class="ph-mark"></span>' +
            '<span class="ph-text">稍后补上</span>' +
          '</span>' +
        '</div>' +
      '</a>';
  }

  function showState(title, desc, withReset) {
    if (!stateEl) return;
    stateEl.classList.add('is-empty');
    stateEl.innerHTML =
      '<span class="state-title">' + window.SG.esc(title) + '</span>' +
      '<span>' + window.SG.esc(desc) + '</span>' +
      (withReset ? '<button class="btn" type="button" data-reset-filter>看全部</button>' : '');
    stateEl.removeAttribute('hidden');
  }
})();