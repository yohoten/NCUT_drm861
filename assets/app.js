/* =========================================================
   861 机器学习 · 资料阅读室
   A self-contained PDF reading room built on PDF.js
   ========================================================= */
(function () {
  'use strict';

  const pdfjsLib = window.pdfjsLib;
  const SHELF_TITLE = document.title;

  /* ---------- 资料元数据 ---------- */
  let DOCS = [
    {
      id: 'notes',
      file: '北方工业大学861机器学习笔记.pdf',
      storagePath: 'notes.pdf',
      title: '861 机器学习笔记',
      kicker: '核心讲义',
      group: 'lecture',
      glyph: '记',
      tone: 'indigo',
      pages: 315,
      size: '3.1 MB',
      tags: ['主干', '全章节'],
      desc: '覆盖 861 考纲全部章节的课堂笔记，适合第一轮系统精读，把知识框架完整立起来。'
    },
    {
      id: 'basics',
      file: '机器学习基础笔记——从线性回归到 Transformer 的十三条主线.pdf',
      storagePath: 'basics.pdf',
      title: '从线性回归到 Transformer',
      kicker: '基础主线',
      group: 'lecture',
      glyph: '线',
      tone: 'olive',
      pages: 55,
      size: '3.2 MB',
      tags: ['直觉', '十三条主线'],
      desc: '用十三条主线把机器学习基础串起来，从线性回归一路梳理到 Transformer，适合建立直觉。'
    },
    {
      id: 'keypoints',
      file: '861机器学习_考点汇总与例题精讲.pdf',
      storagePath: 'keypoints.pdf',
      title: '考点汇总与例题精讲',
      kicker: '考点速查',
      group: 'lecture',
      glyph: '考',
      tone: 'clay',
      pages: 34,
      size: '1.5 MB',
      tags: ['高频', '例题'],
      desc: '按考点归并的核心结论与典型例题，冲刺阶段快速回看，查漏补缺。'
    },
    {
      id: 'bank',
      file: '北方工业大学861机器学习题库.pdf',
      storagePath: 'bank.pdf',
      title: '861 机器学习题库',
      kicker: '章节题库',
      group: 'practice',
      glyph: '题',
      tone: 'indigo',
      pages: 170,
      size: '1.7 MB',
      tags: ['刷题', '分章'],
      desc: '按题型整理的练习题与参考答案，适合第二轮刷题，用题目校准对概念的理解。'
    },
    {
      id: 'exams',
      file: '北方工业大学_861机器学习【2025-2026真题回忆版2套】.pdf',
      storagePath: 'exams.pdf',
      title: '2025–2026 真题回忆版',
      kicker: '真题回忆',
      group: 'practice',
      glyph: '真',
      tone: 'clay',
      pages: 20,
      size: '469 KB',
      tags: ['最新', '2 套'],
      desc: '最新两套真题回忆版，用于把握命题风格、题型分布与答题节奏，建议放在复习中后期。'
    },
    {
      id: 'mocks',
      file: '北方工业大学 861 机器学习模拟试卷（一）~（五）.pdf',
      storagePath: 'mocks.pdf',
      title: '模拟试卷（一）～（五）',
      kicker: '全真模拟',
      group: 'sprint',
      glyph: '模',
      tone: 'olive',
      pages: 54,
      size: '1.4 MB',
      tags: ['5 套', '计时'],
      desc: '五套完整模拟卷，建议按考试时间整卷计时训练，训练考场节奏与书写速度。'
    },
    {
      id: 'predict',
      file: '北方工业大学861机器学习押题卷（3套-试题版）.pdf',
      storagePath: 'predict.pdf',
      title: '押题卷（3 套 · 试题版）',
      kicker: '考前押题',
      group: 'sprint',
      glyph: '押',
      tone: 'indigo',
      pages: 12,
      size: '277 KB',
      tags: ['3 套', '自测'],
      desc: '三套精编押题卷，考前限时自测，重点核对高频考点是否真正掌握。'
    }
  ];

  const GROUPS = [
    { id: 'lecture', title: '讲义与考点', note: '先把框架立起来' },
    { id: 'practice', title: '题库与真题', note: '用题目校准理解' },
    { id: 'sprint', title: '模拟与押题', note: '考前限时训练' }
  ];

  let TOTAL_PAGES = DOCS.reduce(function (sum, d) { return sum + d.pages; }, 0);

  /* ---------- 小工具 ---------- */
  const $ = function (sel, root) { return (root || document).querySelector(sel); };
  const el = function (id) { return document.getElementById(id); };
  const clamp = function (v, min, max) { return Math.max(min, Math.min(max, v)); };
  const esc = function (s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  const escapeRegExp = function (s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };
  const icon = function (name, cls) {
    return '<svg class="' + (cls || 'icon') + '" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
  };

  const STORE_PREFIX = 'ncut861.reader.v1.';
  const store = {
    get: function (key, fallback) {
      try {
        const raw = localStorage.getItem(STORE_PREFIX + key);
        return raw === null ? fallback : JSON.parse(raw);
      } catch (e) { return fallback; }
    },
    set: function (key, value) {
      try { localStorage.setItem(STORE_PREFIX + key, JSON.stringify(value)); } catch (e) { /* ignore */ }
    }
  };

  const media = {
    mobileSidebar: window.matchMedia('(max-width: 900px)'),
    overlayPanel: window.matchMedia('(max-width: 1120px)')
  };

  const state = {
    docId: null,
    meta: null,
    docUrl: '',
    pdf: null,
    pages: [],
    currentPage: 1,
    zoom: 1,
    rotation: 0,
    fitScale: 1,
    docToken: 0,
    pendingPage: null,
    panelTab: null,
    searchQuery: '',
    searchResults: [],
    searchIndex: null,
    indexPromise: null,
    searchToken: 0,
    activeRenders: 0,
    renderQueue: [],
    saveTimer: null,
    hashTimer: null,
    resizeTimer: null,
    scrollRaf: 0,
    lastTarget: null,
    errorToastShown: false
  };

  /* ---------- DOM ---------- */
  const dom = {};
  [
    'shelfView', 'themeShelf', 'themeShelfUse', 'statDocs', 'statPages', 'continueSlot',
    'shelfGroups', 'shelfFilter', 'filterClear', 'filterEmpty',
    'readerView', 'sidebar', 'backHome', 'sidebarClose', 'sidebarList', 'helpBtn', 'sidebarPages',
    'sidebarToggle', 'docKicker', 'docTitle', 'prevPage', 'pageInput', 'pageCount', 'nextPage',
    'zoomOut', 'zoomLabel', 'zoomIn', 'rotateBtn', 'searchBtn', 'outlineBtn', 'themeReader',
    'themeReaderUse', 'fullscreenBtn', 'downloadBtn', 'stage', 'pages', 'stageError',
    'stageErrorText', 'retryBtn', 'toTop', 'readProgressBar', 'panel', 'tabOutline', 'tabSearch',
    'panelClose', 'outlinePane', 'searchPane', 'searchInput', 'searchClear', 'searchStatus',
    'searchResults', 'scrim', 'loading', 'loaderPct', 'loaderTitle', 'loaderSub', 'loaderBar',
    'helpModal', 'helpClose', 'toast', 'readerWatermark',
    'userMenuWrap', 'userBtn', 'userPopover', 'userAvatar', 'userEmail', 'userDisplay',
    'userRole', 'adminLink', 'logoutBtn'
  ].forEach(function (id) { dom[id] = el(id); });

  /* ---------- 主题 ---------- */
  const THEMES = ['light', 'sepia', 'dark'];
  const THEME_LABELS = { light: '日间', sepia: '护眼', dark: '夜间' };

  function applyTheme(theme, persist) {
    if (THEMES.indexOf(theme) === -1) theme = 'light';
    document.documentElement.dataset.theme = theme;
    const iconName = theme === 'dark' ? 'sun' : 'moon';
    [dom.themeShelfUse, dom.themeReaderUse].forEach(function (use) {
      if (use) use.setAttribute('href', '#i-' + iconName);
    });
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#121310' : theme === 'sepia' ? '#efe4cf' : '#f3efe6');
    if (persist) store.set('theme', theme);
  }

  function cycleTheme() {
    const current = document.documentElement.dataset.theme || 'light';
    const next = THEMES[(THEMES.indexOf(current) + 1) % THEMES.length];
    applyTheme(next, true);
    toast('主题：' + THEME_LABELS[next]);
  }

  /* ---------- 阅读进度 ---------- */
  function getProgress(id) {
    const p = store.get('progress.' + id, null);
    if (!p || typeof p.page !== 'number') return null;
    return p;
  }

  function progressPercent(p, doc) {
    if (!p) return 0;
    return clamp(Math.round((p.page / doc.pages) * 100), 1, 100);
  }

  function formatWhen(ts) {
    if (!ts) return '';
    const diff = Date.now() - ts;
    if (diff < 60e3) return '刚刚';
    if (diff < 3600e3) return Math.floor(diff / 60e3) + ' 分钟前';
    if (diff < 86400e3) return Math.floor(diff / 3600e3) + ' 小时前';
    if (diff < 7 * 86400e3) return Math.floor(diff / 86400e3) + ' 天前';
    return new Date(ts).toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' });
  }

  function latestProgress() {
    let best = null;
    DOCS.forEach(function (doc) {
      const p = getProgress(doc.id);
      if (p && (!best || (p.updated || 0) > (best.progress.updated || 0))) {
        best = { doc: doc, progress: p };
      }
    });
    return best;
  }

  /* ---------- 书架渲染 ---------- */
  function bookCard(doc) {
    const p = getProgress(doc.id);
    const pct = progressPercent(p, doc);
    return '<button class="book-card" type="button" data-doc="' + doc.id + '" aria-label="打开《' + esc(doc.title) + '》">' +
      '<span class="book-cover tone-' + doc.tone + '">' +
        '<span class="book-spine"></span>' +
        '<span class="book-glyph">' + doc.glyph + '</span>' +
        '<span class="book-format">PDF</span>' +
        '<span class="book-pages">' + doc.pages + ' 页</span>' +
      '</span>' +
      '<span class="book-body">' +
        '<span class="book-kicker">' + esc(doc.kicker) + '</span>' +
        '<span class="book-title">' + esc(doc.title) + '</span>' +
        '<span class="book-desc">' + esc(doc.desc) + '</span>' +
        '<span class="book-foot"><span>' + doc.size + '</span><span class="book-tags">' +
          doc.tags.map(function (t) { return '<i>' + esc(t) + '</i>'; }).join('') +
        '</span></span>' +
        (p ? '<span class="book-progress"><i style="width:' + pct + '%"></i></span>' +
             '<span class="book-resume">读到第 ' + p.page + ' 页 · ' + pct + '%</span>' : '') +
      '</span>' +
    '</button>';
  }

  function renderContinue() {
    if (!DOCS.length) {
      dom.continueSlot.innerHTML =
        '<div class="continue-card is-empty">' +
          '<div class="cc-eyebrow"><span class="cc-dot"></span>暂无可读资料</div>' +
          '<h3 class="cc-title">等待管理员授权</h3>' +
          '<p class="cc-sub">当前账号还没有被授予任何资料的查看权限。</p>' +
        '</div>';
      return;
    }
    const latest = latestProgress();
    if (latest) {
      const doc = latest.doc;
      const p = latest.progress;
      const pct = progressPercent(p, doc);
      dom.continueSlot.innerHTML =
        '<div class="continue-card">' +
          '<div class="cc-eyebrow"><span class="cc-dot"></span>继续上次阅读<em>' + pct + '%</em></div>' +
          '<h3 class="cc-title">' + esc(doc.title) + '</h3>' +
          '<p class="cc-sub">第 ' + p.page + ' 页 / 共 ' + doc.pages + ' 页 · ' + formatWhen(p.updated) + '</p>' +
          '<div class="cc-meter"><i style="width:' + pct + '%"></i></div>' +
          '<div class="cc-bottom"><span>' + pct + '% 已完成</span>' +
            '<button class="btn primary" type="button" data-doc="' + doc.id + '" data-page="' + p.page + '">继续阅读' + icon('chevron-right') + '</button>' +
          '</div>' +
        '</div>';
      return;
    }

    const first = DOCS[0];
    dom.continueSlot.innerHTML =
      '<div class="continue-card is-empty">' +
        '<div class="cc-eyebrow"><span class="cc-dot"></span>从这里开始</div>' +
        '<h3 class="cc-title">' + esc(first.title) + '</h3>' +
        '<p class="cc-sub">' + first.pages + ' 页 · 覆盖考纲全部章节</p>' +
        '<div class="cc-bottom" style="margin-top:22px"><span>建议第一轮精读</span>' +
          '<button class="btn primary" type="button" data-doc="' + first.id + '">开始阅读' + icon('chevron-right') + '</button>' +
        '</div>' +
      '</div>';
  }

  function renderShelf() {
    if (!DOCS.length) {
      dom.shelfGroups.innerHTML =
        '<div class="shelf-no-access">' +
          '<p class="shelf-no-access-mark">861</p>' +
          '<h3>当前账号暂无可查看的资料</h3>' +
          '<p>请联系管理员为你的账号开通资料权限，或确认登录邮箱是否正确。</p>' +
        '</div>';
      dom.statDocs.textContent = '00';
      dom.statPages.textContent = '0';
      dom.sidebarPages.textContent = '共 0 页';
      dom.continueSlot.innerHTML =
        '<div class="continue-card is-empty">' +
          '<div class="cc-eyebrow"><span class="cc-dot"></span>暂无可读资料</div>' +
          '<h3 class="cc-title">等待管理员授权</h3>' +
          '<p class="cc-sub">当前账号还没有被授予任何资料的查看权限。</p>' +
        '</div>';
      dom.filterEmpty.hidden = true;
      return;
    }

    dom.shelfGroups.innerHTML = GROUPS.map(function (group) {
      const docs = DOCS.filter(function (d) { return d.group === group.id; });
      return '<section class="shelf-group" data-group="' + group.id + '">' +
        '<div class="group-head"><h3>' + group.title + '</h3><span>' + group.note + '</span><em>' + docs.length + ' 份</em></div>' +
        '<div class="card-grid">' + docs.map(bookCard).join('') + '</div>' +
      '</section>';
    }).join('');

    dom.statDocs.textContent = String(DOCS.length).padStart(2, '0');
    dom.statPages.textContent = String(TOTAL_PAGES);
    dom.sidebarPages.textContent = '共 ' + TOTAL_PAGES + ' 页';
    renderContinue();
    applyShelfFilter();
  }

  function applyShelfFilter() {
    const q = dom.shelfFilter.value.trim().toLowerCase();
    let visible = 0;
    Array.prototype.forEach.call(document.querySelectorAll('.shelf-group'), function (group) {
      let groupVisible = 0;
      Array.prototype.forEach.call(group.querySelectorAll('.book-card'), function (card) {
        const doc = DOCS.find(function (d) { return d.id === card.dataset.doc; });
        const hay = doc ? [doc.title, doc.kicker, doc.desc, doc.tags.join(' ')].join(' ').toLowerCase() : '';
        const show = !q || hay.indexOf(q) !== -1;
        card.hidden = !show;
        if (show) groupVisible++;
      });
      group.hidden = groupVisible === 0;
      visible += groupVisible;
    });
    dom.filterEmpty.hidden = visible !== 0;
    dom.filterClear.hidden = !q;
  }

  /* ---------- 阅读器框架 ---------- */
  function showReader() {
    dom.shelfView.hidden = true;
    dom.readerView.hidden = false;
    document.body.classList.add('is-reading');
  }

  function showShelf(options) {
    options = options || {};
    state.docToken++;
    destroyDocument();
    state.docId = null;
    state.meta = null;
    state.docUrl = '';
    dom.readerView.hidden = true;
    dom.shelfView.hidden = false;
    document.body.classList.remove('is-reading');
    if (dom.readerWatermark) {
      dom.readerWatermark.innerHTML = '';
      dom.readerWatermark.classList.remove('is-visible');
    }
    closeSidebar();
    closePanel();
    renderShelf();
    document.title = SHELF_TITLE;
    if (options.history) {
      history.pushState(null, '', location.pathname + location.search);
    } else if (options.replaceHistory) {
      history.replaceState(null, '', location.pathname + location.search);
    }
  }

  function updateHeader() {
    const doc = state.meta;
    if (!doc) return;
    dom.docKicker.textContent = doc.kicker + ' · ' + doc.pages + ' 页';
    dom.docTitle.textContent = doc.title;
    dom.pageCount.textContent = String(doc.pages);
    if (state.docUrl) {
      dom.downloadBtn.href = state.docUrl;
      dom.downloadBtn.setAttribute('download', doc.file);
    } else {
      dom.downloadBtn.href = '#';
      dom.downloadBtn.removeAttribute('download');
    }
    const canDownload = !window.DRM861Auth || !window.DRM861Auth.enabled || window.DRM861Auth.canDownload(doc.id);
    dom.downloadBtn.hidden = !canDownload;
    document.title = doc.title + ' · 861 资料阅读室';
  }

  function updateWatermark() {
    const node = dom.readerWatermark;
    if (!node) return;
    const auth = window.DRM861Auth;
    if (!auth || !auth.enabled || !auth.profile) {
      node.innerHTML = '';
      node.classList.remove('is-visible');
      return;
    }
    const email = auth.profile.email || auth.profile.display_name || '已登录';
    const label = email + ' · ' + new Date().toLocaleString('zh-CN', { hour12: false });
    node.innerHTML = new Array(30).fill(0).map(function () {
      return '<span>' + esc(label) + '</span>';
    }).join('');
    node.classList.add('is-visible');
  }

  function renderSidebar() {
    dom.sidebarList.innerHTML = GROUPS.map(function (group) {
      const docs = DOCS.filter(function (d) { return d.group === group.id; });
      return '<div class="side-group"><p class="side-group-label">' + group.title + '</p>' +
        docs.map(function (doc) {
          const p = getProgress(doc.id);
          const active = doc.id === state.docId;
          return '<button class="side-doc' + (active ? ' is-active' : '') + '" type="button" data-doc="' + doc.id + '">' +
            '<span class="side-glyph tone-' + doc.tone + '">' + doc.glyph + '</span>' +
            '<span class="side-text"><strong>' + esc(doc.title) + '</strong><small>' +
              (p ? '读到 ' + p.page + ' 页 · ' : '') + doc.pages + ' 页' +
            '</small></span>' +
          '</button>';
        }).join('') +
      '</div>';
    }).join('');
  }

  /* ---------- 加载层 ---------- */
  function showLoading(title) {
    dom.loading.hidden = false;
    dom.loaderTitle.textContent = title;
    dom.loaderSub.textContent = '解析 PDF 结构…';
    dom.loaderPct.textContent = '0';
    dom.loaderBar.style.width = '0%';
  }

  function setLoading(pct, sub) {
    const p = clamp(Math.round(pct), 0, 100);
    dom.loaderBar.style.width = p + '%';
    dom.loaderPct.textContent = String(p);
    if (sub) dom.loaderSub.textContent = sub;
  }

  function hideLoading() {
    dom.loading.hidden = true;
  }

  function toast(message, duration) {
    dom.toast.textContent = message;
    dom.toast.classList.add('is-visible');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(function () {
      dom.toast.classList.remove('is-visible');
    }, duration || 2400);
  }

  /* ---------- 文档生命周期 ---------- */
  function destroyDocument() {
    state.docUrl = '';
    state.renderQueue.length = 0;
    state.pages.forEach(function (p) {
      p.token++;
      if (p.renderTask) { try { p.renderTask.cancel(); } catch (e) {} }
      if (p.textTask) { try { p.textTask.cancel(); } catch (e) {} }
    });
    state.pages = [];
    if (state.pdf) {
      try { state.pdf.destroy(); } catch (e) {}
      state.pdf = null;
    }
    dom.pages.innerHTML = '';
    state.searchIndex = null;
    state.indexPromise = null;
    state.searchQuery = '';
    state.searchResults = [];
    state.searchToken++;
    state.currentPage = 1;
    state.fitScale = 1;
    state.rotation = 0;
    state.zoom = 1;
    dom.searchInput.value = '';
    dom.searchResults.innerHTML = '';
    dom.searchClear.hidden = true;
    dom.searchStatus.textContent = '输入关键词，回车检索全文';
    dom.outlinePane.innerHTML = '<div class="pane-loading"><span class="mini-spinner"></span>正在读取目录…</div>';
    dom.stageError.hidden = true;
    dom.toTop.hidden = true;
    dom.readProgressBar.style.width = '0%';
    dom.pages.style.width = '';
  }

  async function openDoc(id, page, options) {
    options = options || {};
    const doc = DOCS.find(function (d) { return d.id === id; });
    if (!doc) return;

    if (!options.force && state.docId === id && state.pdf) {
      if (page) goToPage(page);
      closeSidebar();
      return;
    }
    if (!pdfjsLib) {
      toast('PDF 引擎加载失败，请刷新页面');
      return;
    }

    const token = ++state.docToken;
    const explicitPage = page || null;

    if (!options.keepHash) closePanel();
    closeSidebar();
    destroyDocument();

    state.docId = id;
    state.meta = doc;
    state.pendingPage = explicitPage;
    state.lastTarget = explicitPage || (getProgress(id) || {}).page || 1;
    state.searchToken++;
    state.zoom = 1;
    state.rotation = 0;

    showReader();
    updateHeader();
    updateWatermark();
    renderSidebar();
    monogramPageInput(1);
    dom.stage.scrollTop = 0;
    dom.stageError.hidden = true;
    showLoading('正在打开《' + doc.title + '》');
    setLoading(6, '连接文档…');

    const hash = '#doc=' + encodeURIComponent(id) + (explicitPage ? '&page=' + explicitPage : '');
    if (options.history === 'push') history.pushState(null, '', hash);
    else history.replaceState(null, '', hash);

    try {
      let docUrl = encodeURIComponent(doc.file);
      if (window.DRM861Auth && window.DRM861Auth.enabled) {
        setLoading(5, '验证访问权限…');
        docUrl = await window.DRM861Auth.getDocumentUrl(doc);
        if (token !== state.docToken) return;
      }

      state.docUrl = docUrl;
      updateHeader();

      if (window.DRM861Auth && window.DRM861Auth.enabled) {
        window.DRM861Auth.recordAudit(doc.id, 'open', explicitPage || state.lastTarget || 1);
      }

      const loadingTask = pdfjsLib.getDocument({
        url: docUrl,
        cMapUrl: 'vendor/pdfjs/cmaps/',
        cMapPacked: true,
        standardFontDataUrl: 'vendor/pdfjs/standard_fonts/',
        enableXfa: true
      });

      loadingTask.onProgress = function (data) {
        if (token !== state.docToken) return;
        if (data && data.total) {
          const ratio = clamp(data.loaded / data.total, 0, 1);
          setLoading(8 + ratio * 22, '下载文档 ' + Math.round(ratio * 100) + '%');
        }
      };

      const pdf = await loadingTask.promise;
      if (token !== state.docToken) { try { pdf.destroy(); } catch (e) {} return; }
      state.pdf = pdf;
      dom.pageCount.textContent = String(pdf.numPages);
      setLoading(32, '读取页面结构…');

      const count = pdf.numPages;
      const sizes = new Array(count);
      let done = 0;
      const indexes = Array.from({ length: count }, function (_, i) { return i; });
      await mapLimit(indexes, 6, async function (i) {
        const pdfPage = await pdf.getPage(i + 1);
        const vp = pdfPage.getViewport({ scale: 1 });
        sizes[i] = { w: vp.width, h: vp.height };
        done++;
        if (done % 4 === 0 || done === count) {
          if (token === state.docToken) {
            setLoading(32 + (done / count) * 60, '读取页面 ' + done + ' / ' + count);
          }
        }
      });

      if (token !== state.docToken) return;

      buildPages(sizes);

      let target = explicitPage;
      const saved = getProgress(id);
      if (!target && saved && saved.page) target = saved.page;
      if (!target) target = 1;
      target = clamp(target, 1, state.pages.length);
      state.currentPage = target;

      layoutPages();
      scrollToPageInstant(target);
      syncPageUI();
      saveProgress();
      updateVisiblePages();
      updateScrollProgress();
      hideLoading();

      if (!explicitPage && saved && saved.page > 1) {
        toast('已回到上次阅读的第 ' + target + ' 页');
      }

      loadOutline(token);
    } catch (err) {
      if (token !== state.docToken) return;
      console.error('[reader] 文档加载失败', err);
      hideLoading();
      state.pdf = null;
      dom.stageError.hidden = false;
      dom.stageErrorText.textContent = (err && err.message) ? ('错误信息：' + err.message) : '请检查网络连接后重试。';
      dom.pages.innerHTML = '';
    }
  }

  async function mapLimit(items, limit, fn) {
    let cursor = 0;
    const workers = [];
    const workerCount = Math.min(limit, items.length);
    for (let w = 0; w < workerCount; w++) {
      workers.push((async function () {
        while (true) {
          const index = cursor++;
          if (index >= items.length) return;
          await fn(items[index], index);
        }
      })());
    }
    await Promise.all(workers);
  }

  function buildPages(sizes) {
    dom.pages.innerHTML = '';
    const fragment = document.createDocumentFragment();
    const total = sizes.length;
    state.pages = sizes.map(function (size, i) {
      const num = i + 1;
      const wrap = document.createElement('article');
      wrap.className = 'page';
      wrap.dataset.page = String(num);

      const canvas = document.createElement('canvas');
      const textDiv = document.createElement('div');
      textDiv.className = 'textLayer';

      wrap.appendChild(canvas);
      wrap.appendChild(textDiv);

      const entry = {
        num: num,
        baseW: size.w,
        baseH: size.h,
        cssW: 300,
        cssH: 400,
        el: wrap,
        canvas: canvas,
        textDiv: textDiv,
        status: 'idle',
        sig: '',
        token: 0,
        top: 0,
        bottom: 0,
        queued: false,
        queuedSig: '',
        renderTask: null,
        textTask: null
      };

      fragment.appendChild(wrap);
      return entry;
    });
    dom.pages.appendChild(fragment);
  }

  function rotatedWidth(p) {
    return state.rotation % 180 === 0 ? p.baseW : p.baseH;
  }
  function rotatedHeight(p) {
    return state.rotation % 180 === 0 ? p.baseH : p.baseW;
  }

  function pagePadding() {
    const cs = getComputedStyle(dom.pages);
    return {
      left: parseFloat(cs.paddingLeft) || 0,
      right: parseFloat(cs.paddingRight) || 0
    };
  }

  function layoutPages() {
    if (!state.pages.length) return;
    const pad = pagePadding();
    const avail = Math.max(180, dom.stage.clientWidth - pad.left - pad.right);
    let maxW = 0;
    state.pages.forEach(function (p) { maxW = Math.max(maxW, rotatedWidth(p)); });
    if (!maxW) return;
    const fit = Math.min(avail - 4, 1080) / maxW;
    state.fitScale = fit;
    const scale = fit * state.zoom;
    state.pages.forEach(function (p) {
      p.cssW = Math.max(40, Math.round(rotatedWidth(p) * scale));
      p.cssH = Math.max(40, Math.round(rotatedHeight(p) * scale));
      p.el.style.width = p.cssW + 'px';
      p.el.style.height = p.cssH + 'px';
    });
    // 强制一次布局后缓存偏移，滚动时不再反复读取几何信息
    state.pages.forEach(function (p) {
      p.top = p.el.offsetTop;
      p.bottom = p.top + p.el.offsetHeight;
    });
  }

  function relayout() {
    if (!state.pages.length) return;
    const current = state.pages[state.currentPage - 1];
    let fraction = 0.1;
    if (current) {
      fraction = clamp((dom.stage.scrollTop - current.top) / Math.max(1, current.el.offsetHeight), 0, 1);
    }
    releaseAllRendered();
    layoutPages();
    if (current) {
      dom.stage.scrollTop = Math.max(0, current.top + current.el.offsetHeight * fraction);
    }
    updateVisiblePages();
  }

  function scrollToPageInstant(num) {
    const p = state.pages[num - 1];
    if (!p) return;
    dom.stage.scrollTop = Math.max(0, p.top - 16);
  }

  function goToPage(num, smooth) {
    if (!state.pages.length) return;
    const target = clamp(parseInt(num, 10) || 1, 1, state.pages.length);
    state.currentPage = target;
    const p = state.pages[target - 1];
    dom.stage.scrollTo({ top: Math.max(0, p.top - 16), behavior: smooth ? 'smooth' : 'auto' });
    syncPageUI();
    scheduleHashUpdate();
    scheduleSave();
    updateVisiblePages();
  }

  /* ---------- 渲染 ---------- */
  function dpr() {
    return Math.min(window.devicePixelRatio || 1, 2);
  }

  function desiredSig(p) {
    return p.cssW + 'x' + p.cssH + '@' + state.rotation + '/' + dpr().toFixed(2);
  }

  function enqueueRender(p) {
    if (!state.pdf || !p) return;
    const sig = desiredSig(p);
    if (p.status === 'rendered' && p.sig === sig) return;
    if (p.status === 'rendering' && p.sig === sig) return;
    if (p.queued && p.queuedSig === sig) return;
    p.queued = true;
    p.queuedSig = sig;
    state.renderQueue.push(p);
    pumpQueue();
  }

  function pumpQueue() {
    while (state.activeRenders < 2 && state.renderQueue.length) {
      const p = state.renderQueue.shift();
      if (!p) break;
      p.queued = false;
      if (!state.pages.includes(p) || !state.pdf) continue;
      const sig = desiredSig(p);
      if (p.status === 'rendered' && p.sig === sig) continue;
      state.activeRenders++;
      renderPage(p, sig).catch(function () {}).finally(function () {
        state.activeRenders = Math.max(0, state.activeRenders - 1);
        pumpQueue();
      });
    }
  }

  async function renderPage(p, sig) {
    if (!state.pdf) return;
    if (p.status === 'rendering' && p.sig === sig) return;

    if (p.status === 'rendering') {
      p.token++;
      if (p.renderTask) { try { p.renderTask.cancel(); } catch (e) {} }
      if (p.textTask) { try { p.textTask.cancel(); } catch (e) {} }
    }

    const myToken = ++p.token;
    const docToken = state.docToken;
    p.status = 'rendering';
    p.sig = sig;

    try {
      const pdfPage = await state.pdf.getPage(p.num);
      if (myToken !== p.token || docToken !== state.docToken) return;

      const rotatedW = rotatedWidth(p);
      const rotatedH = rotatedHeight(p);
      const scale = (p.cssW * dpr()) / rotatedW;
      const viewport = pdfPage.getViewport({ scale: scale, rotation: state.rotation });

      p.canvas.width = Math.max(1, Math.floor(viewport.width));
      p.canvas.height = Math.max(1, Math.floor(viewport.height));
      const ctx = p.canvas.getContext('2d', { alpha: false });

      const task = pdfPage.render({ canvasContext: ctx, viewport: viewport, intent: 'display' });
      p.renderTask = task;
      await task.promise;
      if (myToken !== p.token || docToken !== state.docToken) return;
      p.renderTask = null;
      p.el.classList.add('is-rendered');

      const textContent = await pdfPage.getTextContent();
      if (myToken !== p.token || docToken !== state.docToken) return;

      p.textDiv.replaceChildren();
      const cssScale = p.cssW / rotatedW;
      p.textDiv.style.setProperty('--scale-factor', String(cssScale));
      const textViewport = pdfPage.getViewport({ scale: cssScale, rotation: state.rotation });
      const textTask = pdfjsLib.renderTextLayer({
        textContentSource: textContent,
        container: p.textDiv,
        viewport: textViewport,
        textDivs: []
      });
      p.textTask = textTask;
      await textTask.promise;
      if (myToken !== p.token || docToken !== state.docToken) return;
      p.textTask = null;

      p.status = 'rendered';
      applyHighlights(p);
    } catch (err) {
      if (err && (err.name === 'RenderingCancelledException' || err.name === 'AbortException')) return;
      if (myToken !== p.token) return;
      p.status = 'error';
      console.warn('[reader] 第 ' + p.num + ' 页渲染失败', err);
      if (!state.errorToastShown) {
        state.errorToastShown = true;
        toast('部分页面渲染失败，可尝试刷新');
      }
    } finally {
      if (p.renderTask && myToken === p.token) p.renderTask = null;
    }
  }

  function releasePage(p) {
    if (!p || p.status === 'idle') return;
    p.token++;
    if (p.renderTask) { try { p.renderTask.cancel(); } catch (e) {} p.renderTask = null; }
    if (p.textTask) { try { p.textTask.cancel(); } catch (e) {} p.textTask = null; }
    p.canvas.width = 0;
    p.canvas.height = 0;
    p.textDiv.replaceChildren();
    p.el.classList.remove('is-rendered');
    p.status = 'idle';
    p.sig = '';
  }

  function releaseAllRendered() {
    state.pages.forEach(function (p) { releasePage(p); });
  }

  function updateVisiblePages() {
    if (!state.pages.length) return;
    const top = dom.stage.scrollTop;
    const bottom = top + dom.stage.clientHeight;
    const renderMargin = 900;
    const keepMargin = 2400;

    state.pages.forEach(function (p) {
      const pTop = p.top;
      const pBottom = p.bottom;
      const near = pBottom > top - renderMargin && pTop < bottom + renderMargin;
      if (near) {
        enqueueRender(p);
      } else if (p.status !== 'idle' && (pBottom < top - keepMargin || pTop > bottom + keepMargin)) {
        releasePage(p);
      }
    });
  }

  /* ---------- 滚动与页码 ---------- */
  function pageAtProbe() {
    if (!state.pages.length) return 1;
    const probe = dom.stage.scrollTop + Math.min(dom.stage.clientHeight * 0.35, 320);
    let lo = 0, hi = state.pages.length - 1, ans = 0;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const p = state.pages[mid];
      if (p.bottom > probe) { ans = mid; hi = mid - 1; }
      else lo = mid + 1;
    }
    return ans + 1;
  }

  function onScroll() {
    if (state.scrollRaf) return;
    state.scrollRaf = requestAnimationFrame(function () {
      state.scrollRaf = 0;
      if (dom.readerView.hidden || !state.pages.length) return;

      const current = pageAtProbe();
      if (current !== state.currentPage) {
        state.currentPage = current;
        syncPageUI();
        scheduleHashUpdate();
        scheduleSave();
      }
      updateScrollProgress();
      updateVisiblePages();
      dom.toTop.hidden = dom.stage.scrollTop < 500;
    });
  }

  function updateScrollProgress() {
    const max = dom.stage.scrollHeight - dom.stage.clientHeight;
    const ratio = max > 0 ? clamp(dom.stage.scrollTop / max, 0, 1) : 0;
    dom.readProgressBar.style.width = (ratio * 100).toFixed(2) + '%';
  }

  function syncPageUI() {
    if (document.activeElement !== dom.pageInput) {
      monogramPageInput(state.currentPage);
    }
    dom.prevPage.disabled = state.currentPage <= 1;
    dom.nextPage.disabled = state.currentPage >= state.pages.length;
  }

  function monogramPageInput(value) {
    dom.pageInput.value = String(value);
  }

  function scheduleSave() {
    clearTimeout(state.saveTimer);
    state.saveTimer = setTimeout(saveProgress, 500);
  }

  function saveProgress() {
    if (!state.docId || !state.pdf || !state.pages.length) return;
    store.set('progress.' + state.docId, {
      page: state.currentPage,
      total: state.pages.length,
      updated: Date.now()
    });
  }

  function scheduleHashUpdate() {
    clearTimeout(state.hashTimer);
    state.hashTimer = setTimeout(function () {
      if (!state.docId) return;
      history.replaceState(null, '', '#doc=' + encodeURIComponent(state.docId) + '&page=' + state.currentPage);
    }, 350);
  }

  /* ---------- 缩放与旋转 ---------- */
  function setZoom(value) {
    const next = clamp(Math.round(value * 100) / 100, 0.4, 4);
    if (next === state.zoom) return;
    state.zoom = next;
    dom.zoomLabel.textContent = Math.round(state.zoom * 100) + '%';
    relayout();
    scheduleSave();
  }

  function resetZoom() {
    state.zoom = 1;
    dom.zoomLabel.textContent = '100%';
    relayout();
  }

  function rotatePage() {
    state.rotation = (state.rotation + 90) % 360;
    relayout();
    toast('页面已旋转 90°');
  }

  /* ---------- 侧栏 / 面板 ---------- */
  function isMobileSidebar() { return media.mobileSidebar.matches; }
  function isOverlayPanel() { return media.overlayPanel.matches; }

  function openSidebar() {
    if (!isMobileSidebar()) return;
    dom.sidebar.classList.add('is-open');
    updateScrim();
  }

  function closeSidebar() {
    dom.sidebar.classList.remove('is-open');
    updateScrim();
  }

  function updateScrim() {
    const need = (isMobileSidebar() && dom.sidebar.classList.contains('is-open')) ||
      (!dom.panel.hidden && isOverlayPanel());
    dom.scrim.hidden = !need;
  }

  function setPanelTab(tab) {
    state.panelTab = tab;
    const outline = tab === 'outline';
    dom.tabOutline.classList.toggle('is-active', outline);
    dom.tabSearch.classList.toggle('is-active', !outline);
    dom.tabOutline.setAttribute('aria-selected', outline ? 'true' : 'false');
    dom.tabSearch.setAttribute('aria-selected', outline ? 'false' : 'true');
    dom.outlinePane.hidden = !outline;
    dom.searchPane.hidden = outline;
    dom.searchBtn.classList.toggle('is-active', !outline && !dom.panel.hidden);
    dom.outlineBtn.classList.toggle('is-active', outline && !dom.panel.hidden);
  }

  function openPanel(tab) {
    closeSidebar();
    dom.panel.hidden = false;
    setPanelTab(tab);
    updateScrim();
    if (tab === 'search') {
      setTimeout(function () { dom.searchInput.focus(); dom.searchInput.select(); }, 60);
    }
  }

  function closePanel() {
    dom.panel.hidden = true;
    state.panelTab = null;
    dom.searchBtn.classList.remove('is-active');
    dom.outlineBtn.classList.remove('is-active');
    updateScrim();
  }

  function togglePanel(tab) {
    if (!dom.panel.hidden && state.panelTab === tab) closePanel();
    else openPanel(tab);
  }

  /* ---------- 目录 ---------- */
  async function loadOutline(token) {
    if (!state.pdf) return;
    dom.outlinePane.innerHTML = '<div class="pane-loading"><span class="mini-spinner"></span>正在读取目录…</div>';
    try {
      const outline = await state.pdf.getOutline();
      if (token !== state.docToken) return;
      if (!outline || !outline.length) {
        dom.outlinePane.innerHTML = '<div class="outline-empty">这份 PDF 没有内置书签目录。<br>可以打开「全文搜索」定位关键词，或直接拖动阅读。</div>';
        return;
      }
      const flat = [];
      await walkOutline(outline, 0, flat, token);
      if (token !== state.docToken) return;

      dom.outlinePane.innerHTML = '<ul class="outline-list">' + flat.map(function (item) {
        const depth = Math.min(item.depth, 8);
        if (!item.page) {
          return '<li class="outline-item"><button type="button" disabled style="--depth:' + depth + ';opacity:.55">' + esc(item.title) + '</button></li>';
        }
        return '<li class="outline-item"><button type="button" data-page="' + item.page + '" title="' + esc(item.title) + '" style="--depth:' + depth + '">' +
          esc(item.title) + '<span>' + item.page + '</span></button></li>';
      }).join('') + '</ul>';
    } catch (err) {
      if (token !== state.docToken) return;
      dom.outlinePane.innerHTML = '<div class="outline-empty">目录读取失败。仍可直接滚动阅读或使用全文搜索。</div>';
    }
  }

  async function walkOutline(items, depth, out, token) {
    for (const item of items) {
      if (token !== state.docToken) return;
      let page = null;
      try {
        let dest = item.dest;
        if (typeof dest === 'string') dest = await state.pdf.getDestination(dest);
        if (Array.isArray(dest) && dest[0]) {
          const index = await state.pdf.getPageIndex(dest[0]);
          page = index + 1;
        }
      } catch (e) { /* ignore broken destination */ }
      out.push({ title: item.title || '未命名章节', depth: depth, page: page });
      if (item.items && item.items.length) {
        await walkOutline(item.items, depth + 1, out, token);
      }
    }
  }

  /* ---------- 全文搜索 ---------- */
  function scheduleSearch() {
    clearTimeout(scheduleSearch.timer);
    scheduleSearch.timer = setTimeout(function () {
      runSearch(dom.searchInput.value);
    }, 280);
  }

  async function ensureIndex() {
    if (state.searchIndex) return true;
    if (!state.indexPromise) {
      state.indexPromise = buildIndex().finally(function () { state.indexPromise = null; });
    }
    await state.indexPromise;
    return !!state.searchIndex;
  }

  async function buildIndex() {
    if (!state.pdf) return;
    const docId = state.docId;
    const total = state.pdf.numPages;
    const texts = new Array(total);
    let done = 0;
    dom.searchStatus.textContent = '正在建立全文索引 0 / ' + total + '…';
    try {
      await mapLimit(Array.from({ length: total }, function (_, i) { return i; }), 4, async function (i) {
        const page = await state.pdf.getPage(i + 1);
        const content = await page.getTextContent();
        texts[i] = content.items.map(function (it) { return it.str || ''; })
          .join('')
          .replace(/[\u00a0\s]+/g, ' ')
          .trim();
        done++;
        if (done % 8 === 0 && state.docId === docId) {
          dom.searchStatus.textContent = '正在建立全文索引 ' + done + ' / ' + total + '…';
        }
      });
    } catch (err) {
      if (state.docId === docId) dom.searchStatus.textContent = '索引建立失败，请重试。';
      return;
    }
    if (state.docId !== docId) return;
    state.searchIndex = texts;
  }

  async function runSearch(rawQuery) {
    const query = String(rawQuery || '').trim();
    const token = ++state.searchToken;
    state.searchQuery = query;
    clearAllHighlights();

    if (!query) {
      state.searchResults = [];
      dom.searchResults.innerHTML = '';
      dom.searchStatus.textContent = '输入关键词，回车检索全文';
      dom.searchClear.hidden = true;
      return;
    }

    dom.searchClear.hidden = false;
    dom.searchResults.innerHTML = '';
    dom.searchStatus.textContent = '正在检索…';

    if (!state.pdf) return;
    const ready = await ensureIndex();
    if (token !== state.searchToken) return;
    if (!ready || !state.searchIndex) return;

    const needle = query.toLowerCase();
    const results = [];
    let totalHits = 0;
    let pagesWithHits = 0;

    state.searchIndex.forEach(function (text, i) {
      if (!text) return;
      const lower = text.toLowerCase();
      let first = lower.indexOf(needle);
      if (first === -1) return;
      let count = 0;
      let idx = first;
      while (idx !== -1) {
        count++;
        idx = lower.indexOf(needle, idx + needle.length);
      }
      totalHits += count;
      pagesWithHits++;
      if (results.length < 150) {
        results.push({ page: i + 1, count: count, snippet: makeSnippet(text, first, needle.length) });
      }
    });

    if (token !== state.searchToken) return;
    state.searchResults = results;

    if (!totalHits) {
      dom.searchStatus.textContent = '没有找到「' + query + '」';
      dom.searchResults.innerHTML = '<div class="search-empty">可以换一个更短的关键词，或检查这份 PDF 是否为扫描件。</div>';
      return;
    }

    dom.searchStatus.textContent = '找到 ' + totalHits + ' 处匹配 · 分布在 ' + pagesWithHits + ' 页' +
      (pagesWithHits > results.length ? ' · 显示前 ' + results.length + ' 页' : '');
    dom.searchResults.innerHTML = results.map(function (r) {
      return '<button class="search-hit" type="button" data-page="' + r.page + '">' +
        '<span class="search-hit-head"><strong>第 ' + r.page + ' 页</strong><span>' + r.count + ' 处</span></span>' +
        '<p>' + markSnippet(r.snippet, query) + '</p>' +
      '</button>';
    }).join('');

    applyAllHighlights();
  }

  function makeSnippet(text, index, length) {
    const radius = 46;
    const start = Math.max(0, index - radius);
    const end = Math.min(text.length, index + length + radius);
    return (start > 0 ? '…' : '') + text.slice(start, end) + (end < text.length ? '…' : '');
  }

  function markSnippet(snippet, query) {
    const parts = snippet.split(new RegExp('(' + escapeRegExp(query) + ')', 'gi'));
    return parts.map(function (part, i) {
      return i % 2 === 1 ? '<mark>' + esc(part) + '</mark>' : esc(part);
    }).join('');
  }

  function clearAllHighlights() {
    if (!state.pages.length) return;
    state.pages.forEach(function (p) {
      if (p.textDiv.childNodes.length) applyHighlights(p, true);
    });
  }

  function applyAllHighlights() {
    state.pages.forEach(function (p) {
      if (p.status === 'rendered' && p.textDiv.childNodes.length) applyHighlights(p);
    });
  }

  function applyHighlights(p, forceClear) {
    const query = forceClear ? '' : state.searchQuery;
    const spans = p.textDiv.querySelectorAll('span');
    if (!spans.length) return;
    const needle = query.toLowerCase();

    Array.prototype.forEach.call(spans, function (span) {
      if (span.dataset.orig === undefined) span.dataset.orig = span.textContent;
      const original = span.dataset.orig;
      if (!original) return;

      if (!needle) {
        if (span.textContent !== original) span.textContent = original;
        return;
      }

      const lower = original.toLowerCase();
      let pos = 0;
      let index = lower.indexOf(needle, pos);
      if (index === -1) {
        if (span.textContent !== original) span.textContent = original;
        return;
      }

      const fragment = document.createDocumentFragment();
      while (index !== -1) {
        if (index > pos) fragment.appendChild(document.createTextNode(original.slice(pos, index)));
        const mark = document.createElement('mark');
        mark.className = 'hl';
        mark.textContent = original.slice(index, index + needle.length);
        fragment.appendChild(mark);
        pos = index + needle.length;
        index = lower.indexOf(needle, pos);
      }
      if (pos < original.length) fragment.appendChild(document.createTextNode(original.slice(pos)));
      span.replaceChildren(fragment);
    });
  }

  /* ---------- 全屏 / 帮助 ---------- */
  async function toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch (e) {
      toast('当前浏览器不支持全屏');
    }
  }

  function openHelp() {
    dom.helpModal.hidden = false;
  }
  function closeHelp() {
    dom.helpModal.hidden = true;
  }

  /* ---------- 路由 ---------- */
  function parseHash() {
    const raw = location.hash.replace(/^#/, '');
    if (!raw) return { id: null, page: null };
    const params = new URLSearchParams(raw);
    const id = params.get('doc');
    const page = parseInt(params.get('page'), 10);
    return { id: id, page: Number.isFinite(page) ? page : null };
  }

  function routeFromHash(initial) {
    const route = parseHash();
    if (route.id && DOCS.some(function (d) { return d.id === route.id; })) {
      openDoc(route.id, route.page, { history: 'none', keepHash: true });
    } else if (!initial) {
      showShelf({ replaceHistory: false });
    }
  }

  /* ---------- 账号菜单 ---------- */
  function updateUserMenu() {
    const auth = window.DRM861Auth;
    if (!auth || !auth.enabled || !auth.profile) {
      if (dom.userMenuWrap) dom.userMenuWrap.hidden = true;
      return;
    }

    const profile = auth.profile;
    const email = profile.email || '已登录';
    const name = profile.display_name || email;
    dom.userMenuWrap.hidden = false;
    dom.userEmail.textContent = email;
    dom.userDisplay.textContent = name;
    dom.userAvatar.textContent = String(name || 'U').trim().charAt(0).toUpperCase() || 'U';
    dom.userRole.textContent = auth.role === 'admin' ? '管理员' : '只读账号';
    dom.adminLink.hidden = auth.role !== 'admin';
  }

  function closeUserMenu() {
    if (!dom.userPopover) return;
    dom.userPopover.hidden = true;
    if (dom.userBtn) dom.userBtn.setAttribute('aria-expanded', 'false');
  }

  /* ---------- 事件 ---------- */
  function bindEvents() {
    if (dom.userBtn) {
      dom.userBtn.addEventListener('click', function (event) {
        event.stopPropagation();
        const open = dom.userPopover.hidden;
        dom.userPopover.hidden = !open;
        dom.userBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
    }
    if (dom.userPopover) {
      dom.userPopover.addEventListener('click', function (event) { event.stopPropagation(); });
    }
    if (dom.logoutBtn) {
      dom.logoutBtn.addEventListener('click', function () {
        closeUserMenu();
        if (window.DRM861Auth) window.DRM861Auth.signOut();
      });
    }
    document.addEventListener('click', closeUserMenu);

    dom.downloadBtn.addEventListener('click', function () {
      if (state.docId && window.DRM861Auth && window.DRM861Auth.enabled) {
        window.DRM861Auth.recordAudit(state.docId, 'download', state.currentPage);
      }
    });

    [dom.themeShelf, dom.themeReader].forEach(function (btn) {
      if (btn) btn.addEventListener('click', cycleTheme);
    });

    dom.shelfFilter.addEventListener('input', applyShelfFilter);
    dom.filterClear.addEventListener('click', function () {
      dom.shelfFilter.value = '';
      applyShelfFilter();
      dom.shelfFilter.focus();
    });

    dom.backHome.addEventListener('click', function () {
      showShelf({ history: true });
    });

    dom.sidebarToggle.addEventListener('click', openSidebar);
    dom.sidebarClose.addEventListener('click', closeSidebar);
    dom.scrim.addEventListener('click', function () { closeSidebar(); closePanel(); });

    dom.prevPage.addEventListener('click', function () { goToPage(state.currentPage - 1); });
    dom.nextPage.addEventListener('click', function () { goToPage(state.currentPage + 1); });
    dom.pageInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        goToPage(dom.pageInput.value);
        dom.pageInput.blur();
      } else if (e.key === 'Escape') {
        syncPageUI();
        dom.pageInput.blur();
      }
    });
    dom.pageInput.addEventListener('focus', function () { dom.pageInput.select(); });
    dom.pageInput.addEventListener('blur', syncPageUI);

    dom.zoomIn.addEventListener('click', function () { setZoom(state.zoom + 0.1); });
    dom.zoomOut.addEventListener('click', function () { setZoom(state.zoom - 0.1); });
    dom.zoomLabel.addEventListener('click', resetZoom);
    dom.rotateBtn.addEventListener('click', rotatePage);

    dom.searchBtn.addEventListener('click', function () { togglePanel('search'); });
    dom.outlineBtn.addEventListener('click', function () { togglePanel('outline'); });
    dom.tabOutline.addEventListener('click', function () { setPanelTab('outline'); });
    dom.tabSearch.addEventListener('click', function () { setPanelTab('search'); dom.searchInput.focus(); });
    dom.panelClose.addEventListener('click', closePanel);

    dom.searchInput.addEventListener('input', scheduleSearch);
    dom.searchInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        clearTimeout(scheduleSearch.timer);
        runSearch(dom.searchInput.value);
      }
    });
    let composing = false;
    dom.searchInput.addEventListener('compositionstart', function () { composing = true; });
    dom.searchInput.addEventListener('compositionend', function () {
      composing = false;
      scheduleSearch();
    });
    dom.searchClear.addEventListener('click', function () {
      dom.searchInput.value = '';
      runSearch('');
      dom.searchInput.focus();
    });

    dom.searchResults.addEventListener('click', function (e) {
      const hit = e.target.closest('[data-page]');
      if (!hit) return;
      goToPage(parseInt(hit.dataset.page, 10));
      if (isOverlayPanel()) closePanel();
    });

    dom.outlinePane.addEventListener('click', function (e) {
      const hit = e.target.closest('[data-page]');
      if (!hit) return;
      goToPage(parseInt(hit.dataset.page, 10));
      if (isOverlayPanel()) closePanel();
    });

    dom.sidebarList.addEventListener('click', function (e) {
      const hit = e.target.closest('[data-doc]');
      if (!hit) return;
      const id = hit.dataset.doc;
      if (id === state.docId) { closeSidebar(); return; }
      openDoc(id, null, { history: 'push' });
    });

    document.addEventListener('click', function (e) {
      const hit = e.target.closest('[data-doc]');
      if (!hit) return;
      const id = hit.dataset.doc;
      const page = parseInt(hit.dataset.page, 10) || null;
      if (dom.readerView.hidden) {
        openDoc(id, page, { history: 'push' });
      }
    });

    dom.stage.addEventListener('scroll', onScroll, { passive: true });
    dom.toTop.addEventListener('click', function () { dom.stage.scrollTo({ top: 0, behavior: 'smooth' }); });

    dom.fullscreenBtn.addEventListener('click', toggleFullscreen);
    document.addEventListener('fullscreenchange', function () {
      dom.fullscreenBtn.classList.toggle('is-active', !!document.fullscreenElement);
    });

    dom.helpBtn.addEventListener('click', openHelp);
    dom.helpClose.addEventListener('click', closeHelp);
    dom.helpModal.addEventListener('click', function (e) { if (e.target === dom.helpModal) closeHelp(); });

    dom.retryBtn.addEventListener('click', function () {
      if (!state.docId) return;
      openDoc(state.docId, state.pendingPage, { force: true, history: 'none', keepHash: true });
    });

    dom.stage.addEventListener('wheel', function (e) {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      setZoom(state.zoom + (e.deltaY < 0 ? 0.1 : -0.1));
    }, { passive: false });

    window.addEventListener('hashchange', function () {
      const route = parseHash();
      if (!route.id) {
        if (state.docId) showShelf({ replaceHistory: false });
        return;
      }
      if (route.id !== state.docId) {
        openDoc(route.id, route.page, { history: 'none', keepHash: true });
      } else if (route.page) {
        goToPage(route.page);
      }
    });

    window.addEventListener('beforeunload', saveProgress);

    document.addEventListener('keydown', onKeyDown);

    if (window.ResizeObserver) {
      const ro = new ResizeObserver(function () {
        clearTimeout(state.resizeTimer);
        state.resizeTimer = setTimeout(function () {
          if (!state.pages.length || dom.readerView.hidden) return;
          relayout();
          updateScrim();
        }, 160);
      });
      ro.observe(dom.stage);
    } else {
      window.addEventListener('resize', function () {
        clearTimeout(state.resizeTimer);
        state.resizeTimer = setTimeout(function () {
          if (!state.pages.length || dom.readerView.hidden) return;
          relayout();
          updateScrim();
        }, 160);
      });
    }

    media.overlayPanel.addEventListener('change', updateScrim);
    media.mobileSidebar.addEventListener('change', function () {
      if (!media.mobileSidebar.matches) closeSidebar();
      updateScrim();
    });
  }

  function onKeyDown(e) {
    if (e.key === 'Escape') {
      if (!dom.helpModal.hidden) { closeHelp(); return; }
      if (!dom.panel.hidden) { closePanel(); return; }
      closeSidebar();
      return;
    }

    if (dom.readerView.hidden) return;
    if (!dom.helpModal.hidden) return;

    const target = e.target;
    const typing = target && target.closest && target.closest('input, textarea, select, [contenteditable="true"]');
    if (typing) return;

    if (e.ctrlKey || e.metaKey) {
      if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        openPanel('search');
      }
      return;
    }

    const key = e.key;
    if (key === 'ArrowRight' || key === 'j' || key === 'J') {
      e.preventDefault();
      goToPage(state.currentPage + 1, true);
    } else if (key === 'ArrowLeft' || key === 'k' || key === 'K') {
      e.preventDefault();
      goToPage(state.currentPage - 1, true);
    } else if (key === 'Home') {
      e.preventDefault();
      goToPage(1);
    } else if (key === 'End') {
      e.preventDefault();
      goToPage(state.pages.length);
    } else if (key === '+' || key === '=') {
      e.preventDefault();
      setZoom(state.zoom + 0.1);
    } else if (key === '-' || key === '_') {
      e.preventDefault();
      setZoom(state.zoom - 0.1);
    } else if (key === '0') {
      e.preventDefault();
      resetZoom();
    } else if (key === 's' || key === 'S') {
      e.preventDefault();
      openPanel('search');
    } else if (key === 'o' || key === 'O') {
      e.preventDefault();
      togglePanel('outline');
    } else if (key === 't' || key === 'T') {
      e.preventDefault();
      cycleTheme();
    } else if (key === 'f' || key === 'F') {
      e.preventDefault();
      toggleFullscreen();
    } else if (key === '?') {
      e.preventDefault();
      openHelp();
    }
  }

  /* ---------- 启动 ---------- */
  async function init() {
    const storedTheme = store.get('theme', null);
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    applyTheme(storedTheme || (prefersDark ? 'dark' : 'light'), false);

    const auth = window.DRM861Auth;
    if (auth) {
      let authState = null;
      try {
        authState = await auth.init();
      } catch (error) {
        console.error('[auth] 初始化失败', error);
        authState = { enabled: true, authenticated: false };
      }
      if (authState && authState.enabled && !authState.authenticated) return;

      DOCS = auth.filterDocs(DOCS);
      TOTAL_PAGES = DOCS.reduce(function (sum, d) { return sum + d.pages; }, 0);
    }

    updateUserMenu();
    renderShelf();
    bindEvents();

    if (pdfjsLib) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdfjs/pdf.worker.min.js';
    }

    const route = parseHash();
    if (route.id && DOCS.some(function (d) { return d.id === route.id; })) {
      openDoc(route.id, route.page, { history: 'none', keepHash: true });
    } else {
      showShelf({ replaceHistory: false });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { void init(); });
  } else {
    void init();
  }
})();
