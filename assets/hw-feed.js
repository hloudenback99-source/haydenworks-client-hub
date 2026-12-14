/* HW Feed — the shared HaydenWorks collective feed component.
   One dependency-free JavaScript file (DOM, no build step).
   Every HW webapp that carries HWFeed mounts THIS component
   against the ONE collective feed (Hayden's architecture ruling,
   2026-12-11; spec HWFEED-SPEC-v1, Hub DEC-0188): one event
   store, one publish path, one read endpoint, one component.
   Apps contribute placement only; no app generates, copies, or
   curates its own feed.

   The contract mirrors the HW Orb library's: the shell owns
   session, transport, and writes; the component receives data
   through callbacks and emits intent through callbacks; it holds
   no keys and talks to no network itself.

     HWFeed.create(rootEl, {
       loadFeed(params) -> Promise<{ items, unseenCount, state }>,
         // params: { mine: boolean, lanes: string[] } — the
         // mounter's lens for the read endpoint. Called once with
         // the default lens, then again with the remembered lens
         // when the stored filter prefs are non-default.
       saveState(patch) -> Promise,
         // the per-user state write (last_seen_at, filter_prefs,
         // collapsed, feed_enabled) behind POST /api/hwfeed/state.
       dismissItem(id) -> Promise,   // optional; personal items
         // render their Dismiss action only when this is wired.
       onNavigate(deepLink),         // optional; personal and
         // public items render View only when this is wired.
       labels: { ... },              // optional copy overrides.
     }) -> { destroy(), refresh(), isEnabled() }

   Presentation (spec, Presentation + Filtering):
   - Desktop: a floating widget card on the left (margin from the
     viewport edges, rounded card chrome, shadow, bounded height,
     internal scroll). It never joins the page layout and never
     pushes content aside. Collapsed it is a small floating pill
     (feed mark plus the new-item count, shown only when there
     are unseen items) in the same corner. The collapsed state is
     remembered per user (through saveState).
   - Mobile (viewport <= 480px): a full-height side panel sliding
     in from the left edge. No pill: an arrow tab pokes out from
     the left edge; tapping it expands the panel, and the arrow
     rides the panel's outer edge pointing inward to collapse it.
     A fresh mobile load starts collapsed; an explicit expand is
     the user's choice for that session and is not persisted.
   - Items: headline, subject label, relative time, lane tag.
     Personal items (visibility 'personal') carry an "Only you"
     badge and their small actions (View, Dismiss). The public
     stream and the viewer's personal items interleave by time;
     the server scopes personal items to their owner, so nothing
     here can render another user's personal item.
   - Filtering: ONE dropdown control with multi-select inside
     (All public news / My news / the four lanes, combinable —
     the union). The controls are collapsible and collapsed by
     default; the toggle carries a quiet dot when a non-default
     lens is active. The lens is remembered per user.
   - Ignore Feed: a quiet action in the feed's own controls. On
     confirm it writes feed_enabled false through saveState and
     the component removes itself entirely; the only way back is
     the Settings toggle in an app. When the stored state says
     feed_enabled is false, create() renders nothing and the
     handle's isEnabled() answers false.
   - Sizing follows the Standard 9 shared tokens; the register
     is the corporate business theme (the HWOrb business palette);
     motion is calm (no springs) and reduced-motion is respected.
   - Theming (Standard 12 themed release, 2026-12-13): the
     stylesheet below carries a light treatment keyed off the
     host's resolved-theme signal, the <html data-theme>
     attribute ("light" | "dark"). In light mode the card and
     the pill render on light grounds with dark ink; in dark
     mode (or with no attribute) the original dark palette is
     unchanged, rule for rule. Because the key is a CSS
     attribute selector on the root element, the component
     follows a host theme flip the moment the attribute
     changes: no re-mount, no re-read, no JS theme state of
     its own. Lane colors stay the HWOrb business palette in
     both themes: a lane's name is always written beside its
     color, so color is never the only signal.

   Loading: a plain script tag sets window.HWFeed; in Node the
   same guard fills module.exports under CommonJS, and the repo's
   suites evaluate the file in a vm context and read the global.
   No module system beyond that guard. */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module && module.exports) module.exports = api;
  if (root) root.HWFeed = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';

  var LANES = Object.freeze(['ClientHub', 'Affiliate', 'Engine', 'HW']);
  var LANE_LABELS = Object.freeze({
    ClientHub: 'Client Hub', Affiliate: 'Affiliate', Engine: 'Engine', HW: 'HaydenWorks',
  });
  /* Lane colors from the HWOrb business palette: staged slate,
     approved green, replied violet, contacted gold. */
  var LANE_COLORS = Object.freeze({
    ClientHub: '#6fa8bf', Affiliate: '#5da87c', Engine: '#9a86c4', HW: '#bfa26e',
  });
  var TYPE_LABELS = Object.freeze({
    milestone: 'Milestone', brand_launched: 'Brand launched', client_joined: 'New client',
    app_update: 'App update', partner_win: 'Partner win', engine_finish: 'Engine finish',
  });

  var DEFAULTS = Object.freeze({
    MOBILE_MAX_PX: 480,
    EMPTY_TEXT: 'Nothing new yet. Finished HaydenWorks activity will appear here.',
    TITLE: 'HWFeed',
  });

  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  /* Honest item age: relative while fresh, a plain date once it
     settles into history. */
  function relTime(iso, nowMs) {
    var t = Date.parse(iso || '');
    if (!t) return '';
    var diff = nowMs - t;
    if (diff < 60 * 1000) return 'just now';
    if (diff < 60 * 60 * 1000) return Math.floor(diff / 60000) + 'm ago';
    if (diff < 24 * 60 * 60 * 1000) return Math.floor(diff / 3600000) + 'h ago';
    if (diff < 7 * 24 * 60 * 60 * 1000) return Math.floor(diff / 86400000) + 'd ago';
    var d = new Date(t);
    return MONTHS[d.getMonth()] + ' ' + d.getDate() + ', ' + d.getFullYear();
  }

  var CSS = [
    '.hwf-root{position:fixed;left:16px;bottom:76px;z-index:48;pointer-events:none;',
    'font-family:Inter,ui-sans-serif,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#f4f7fd}',
    '.hwf-root *{box-sizing:border-box}',
    '.hwf-pill{pointer-events:auto;display:flex;align-items:center;gap:8px;cursor:pointer;',
    'background:rgba(16,24,39,.95);border:1px solid rgba(120,160,190,.22);border-radius:999px;',
    'padding:9px 14px;box-shadow:0 14px 34px rgba(0,0,0,.45);color:#f4f7fd;font-size:13px;font-weight:650}',
    '.hwf-pill-mark{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;',
    'border-radius:999px;background:#7fb3c8;color:#0a1420;font-size:11px;font-weight:800;letter-spacing:.4px}',
    '.hwf-badge{display:none;min-width:20px;text-align:center;padding:1px 6px;border-radius:999px;',
    'background:#7fb3c8;color:#0a1420;font-size:11px;font-weight:800}',
    '.hwf-badge.hwf-show{display:inline-block}',
    '.hwf-arrow{display:none}',
    '.hwf-card{pointer-events:auto;display:flex;flex-direction:column;width:min(340px,calc(100vw - 32px));',
    'max-height:min(600px,calc(100dvh - 92px));background:rgba(16,24,39,.95);',
    'border:1px solid rgba(120,160,190,.22);border-radius:14px;',
    'box-shadow:0 30px 80px rgba(0,0,0,.5),0 4px 18px rgba(0,0,0,.35);padding:18px}',
    '.hwf-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px}',
    '.hwf-title{font-size:15px;font-weight:700;letter-spacing:.2px}',
    '.hwf-collapse{flex:none;width:32px;height:32px;border-radius:10px;border:1px solid rgba(120,160,190,.22);',
    'background:rgba(22,35,58,.55);color:#f4f7fd;font-size:16px;cursor:pointer;line-height:1}',
    '.hwf-controls{position:relative;margin-bottom:10px}',
    '.hwf-filter-toggle{display:flex;align-items:center;gap:7px;cursor:pointer;padding:8px 10px;',
    'border-radius:10px;border:1px solid rgba(120,160,190,.22);background:rgba(22,35,58,.55);',
    'color:#f4f7fd;font-size:13px;font-weight:600}',
    '.hwf-dot{display:none;width:7px;height:7px;border-radius:999px;background:#7fb3c8}',
    '.hwf-dot.hwf-show{display:inline-block}',
    '.hwf-filter-panel{margin-top:8px;padding:10px;border:1px solid rgba(120,160,190,.22);',
    'border-radius:10px;background:rgba(10,18,32,.6)}',
    '.hwf-check{display:flex;align-items:center;gap:9px;padding:6px 2px;font-size:13px;cursor:pointer}',
    '.hwf-check input{width:16px;height:16px;accent-color:#7fb3c8}',
    '.hwf-filter-reset{margin-top:6px;padding:8px 10px;border:none;background:none;color:#aeb9c8;',
    'font-size:13px;font-weight:600;cursor:pointer}',
    '.hwf-list{overflow-y:auto;min-height:0;display:flex;flex-direction:column;gap:14px;padding-right:2px}',
    '.hwf-empty{font-size:13px;color:#9db0c6;line-height:1.5;padding:6px 0}',
    '.hwf-item{border:1px solid rgba(120,160,190,.22);border-radius:14px;padding:12px 14px;',
    'background:rgba(22,35,58,.45)}',
    '.hwf-item-top{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}',
    '.hwf-lane{font-size:11px;font-weight:800;letter-spacing:.6px;text-transform:uppercase}',
    '.hwf-subject{font-size:12px;color:#aeb9c8;font-weight:600}',
    '.hwf-time{margin-left:auto;font-size:12px;color:#8494a7}',
    '.hwf-headline{margin:6px 0 0;font-size:15px;font-weight:650;line-height:1.35}',
    '.hwf-detail{margin:4px 0 0;font-size:13px;color:#9db0c6;line-height:1.45}',
    '.hwf-actions{display:flex;align-items:center;gap:8px;margin-top:9px;flex-wrap:wrap}',
    '.hwf-onlyyou{font-size:11px;font-weight:700;letter-spacing:.4px;color:#0a1420;background:#9a86c4;',
    'border-radius:999px;padding:2px 8px}',
    '.hwf-act{padding:8px 10px;border-radius:10px;border:1px solid rgba(120,160,190,.22);',
    'background:rgba(22,35,58,.55);color:#f4f7fd;font-size:13px;font-weight:600;cursor:pointer}',
    '.hwf-foot{margin-top:12px;display:flex;align-items:center;gap:8px}',
    '.hwf-ignore{padding:8px 10px;border:none;background:none;color:#8494a7;font-size:13px;',
    'font-weight:600;cursor:pointer}',
    '.hwf-confirm-text{font-size:13px;color:#9db0c6;line-height:1.45}',
    '@media (max-width:480px){',
    '.hwf-root{left:0;bottom:auto;top:0}',
    '.hwf-pill{display:none}',
    '.hwf-arrow{display:flex;pointer-events:auto;position:fixed;left:0;top:50%;',
    'transform:translateY(-50%);width:24px;height:64px;align-items:center;justify-content:center;',
    'border:1px solid rgba(120,160,190,.22);border-left:none;border-radius:0 10px 10px 0;',
    'background:rgba(16,24,39,.95);color:#aeb9c8;font-size:15px;cursor:pointer;',
    'box-shadow:0 14px 34px rgba(0,0,0,.45);transition:left .25s ease}',
    '.hwf-root.hwf-open .hwf-arrow{left:min(340px,86vw)}',
    '.hwf-card{position:fixed;left:0;top:0;width:min(340px,86vw);height:100dvh;max-height:none;',
    'border-radius:0 14px 14px 0;transform:translateX(-106%);transition:transform .25s ease}',
    '.hwf-root.hwf-open .hwf-card{transform:translateX(0)}',
    '}',
    /* The light treatment (Standard 12): every rule keyed off
       the host's data-theme signal on <html>. The dark rules
       above are untouched; these overrides carry the same
       information and states on light grounds. */
    'html[data-theme="light"] .hwf-root{color:#16283f}',
    'html[data-theme="light"] .hwf-pill{background:rgba(255,255,255,.96);border-color:rgba(38,64,92,.25);',
    'color:#16283f;box-shadow:0 14px 34px rgba(23,43,66,.22)}',
    'html[data-theme="light"] .hwf-pill-mark{background:#227da8;color:#ffffff}',
    'html[data-theme="light"] .hwf-badge{background:#227da8;color:#ffffff}',
    'html[data-theme="light"] .hwf-card{background:rgba(255,255,255,.97);border-color:rgba(38,64,92,.25);',
    'box-shadow:0 30px 80px rgba(23,43,66,.22),0 4px 18px rgba(23,43,66,.12)}',
    'html[data-theme="light"] .hwf-collapse{background:rgba(23,43,66,.06);border-color:rgba(38,64,92,.25);color:#16283f}',
    'html[data-theme="light"] .hwf-filter-toggle{background:rgba(23,43,66,.06);border-color:rgba(38,64,92,.25);color:#16283f}',
    'html[data-theme="light"] .hwf-dot{background:#227da8}',
    'html[data-theme="light"] .hwf-filter-panel{background:rgba(23,43,66,.04);border-color:rgba(38,64,92,.25)}',
    'html[data-theme="light"] .hwf-check input{accent-color:#227da8}',
    'html[data-theme="light"] .hwf-filter-reset{color:#51677e}',
    'html[data-theme="light"] .hwf-empty{color:#51677e}',
    'html[data-theme="light"] .hwf-item{background:rgba(23,43,66,.04);border-color:rgba(38,64,92,.22)}',
    'html[data-theme="light"] .hwf-subject{color:#51677e}',
    'html[data-theme="light"] .hwf-time{color:#66798e}',
    'html[data-theme="light"] .hwf-detail{color:#51677e}',
    'html[data-theme="light"] .hwf-onlyyou{background:#6d5ba8;color:#ffffff}',
    'html[data-theme="light"] .hwf-act{background:rgba(23,43,66,.06);border-color:rgba(38,64,92,.25);color:#16283f}',
    'html[data-theme="light"] .hwf-ignore{color:#66798e}',
    'html[data-theme="light"] .hwf-confirm-text{color:#51677e}',
    'html[data-theme="light"] .hwf-arrow{background:rgba(255,255,255,.96);border-color:rgba(38,64,92,.25);',
    'color:#51677e;box-shadow:0 14px 34px rgba(23,43,66,.22)}',
    '@media (prefers-reduced-motion: reduce){',
    '.hwf-card,.hwf-arrow{transition:none}',
    '}',
  ].join('\n');

  var styleUsers = 0;
  function acquireStyle(doc) {
    styleUsers += 1;
    if (doc.getElementById && doc.getElementById('hwfeed-style')) return;
    var el = doc.createElement('style');
    el.id = 'hwfeed-style';
    el.textContent = CSS;
    (doc.head || doc.documentElement).appendChild(el);
  }
  function releaseStyle(doc) {
    styleUsers = Math.max(0, styleUsers - 1);
    if (styleUsers > 0) return;
    var el = doc.getElementById ? doc.getElementById('hwfeed-style') : null;
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }

  function create(rootEl, options) {
    options = options || {};
    var globalWin = typeof window !== 'undefined' ? window
      : (typeof globalThis !== 'undefined' ? globalThis : null);
    var win = options.window || globalWin;
    var doc = options.document || (win && win.document) || null;
    if (!rootEl || !doc || typeof options.loadFeed !== 'function') {
      return { destroy: function () {}, refresh: function () {}, isEnabled: function () { return false; } };
    }
    var labels = Object.assign({}, DEFAULTS, options.labels || {});
    var now = typeof options.now === 'function' ? options.now : function () { return Date.now(); };
    var saveState = typeof options.saveState === 'function' ? options.saveState : function () { return Promise.resolve(); };
    var dismissItem = typeof options.dismissItem === 'function' ? options.dismissItem : null;
    var onNavigate = typeof options.onNavigate === 'function' ? options.onNavigate : null;

    var destroyed = false;
    var enabled = false;       // the stored feed_enabled verdict, once known
    var loaded = false;        // a load has succeeded at least once
    var open = false;
    var filter = { mine: false, lanes: [] };
    var items = [];
    var unseenCount = 0;
    var filtersOpen = false;
    var ignoreConfirm = false;

    var rootNode = doc.createElement('div');
    rootNode.className = 'hwf-root';
    acquireStyle(doc);

    function isMobile() {
      if (win && typeof win.matchMedia === 'function') {
        try { return !!win.matchMedia('(max-width: ' + labels.MOBILE_MAX_PX + 'px)').matches; } catch (e) { /* fall through */ }
      }
      var w = win && typeof win.innerWidth === 'number' ? win.innerWidth : 1024;
      return w <= labels.MOBILE_MAX_PX;
    }

    function isDefaultFilter() {
      return !filter.mine && filter.lanes.length === 0;
    }

    function persist(patch) {
      try {
        var p = saveState(patch);
        if (p && typeof p.catch === 'function') p.catch(function () {});
      } catch (e) { /* state writes never break the host app */ }
    }

    function markSeen() {
      if (!unseenCount) return;
      unseenCount = 0;
      if (pillBadge) renderBadge(pillBadge);
      persist({ last_seen_at: 'now' });
    }

    function el(tag, cls, text) {
      var node = doc.createElement(tag);
      if (cls) node.className = cls;
      if (text != null) node.textContent = text;
      return node;
    }

    function renderBadge(badge) {
      badge.textContent = unseenCount > 0 ? String(unseenCount) : '';
      badge.className = 'hwf-badge' + (unseenCount > 0 ? ' hwf-show' : '');
    }

    function renderItems(list) {
      list.textContent = '';
      if (!items.length) {
        list.appendChild(el('div', 'hwf-empty', labels.EMPTY_TEXT));
        return;
      }
      items.forEach(function (item) {
        var card = el('article', 'hwf-item');
        var top = el('div', 'hwf-item-top');
        var lane = el('span', 'hwf-lane', LANE_LABELS[item.lane] || item.lane || '');
        lane.style.color = LANE_COLORS[item.lane] || '#8b98a8';
        top.appendChild(lane);
        if (item.subjectLabel) top.appendChild(el('span', 'hwf-subject', item.subjectLabel));
        var time = el('span', 'hwf-time', relTime(item.createdAt, now()));
        top.appendChild(time);
        card.appendChild(top);
        card.appendChild(el('p', 'hwf-headline', item.headline || ''));
        if (item.detail) card.appendChild(el('p', 'hwf-detail', item.detail));
        var personal = item.visibility === 'personal';
        if (personal || (item.deepLink && onNavigate)) {
          var actions = el('div', 'hwf-actions');
          if (personal) actions.appendChild(el('span', 'hwf-onlyyou', 'Only you'));
          if (item.deepLink && onNavigate) {
            var view = el('button', 'hwf-act', 'View');
            view.setAttribute('type', 'button');
            view.addEventListener('click', function () { onNavigate(item.deepLink); });
            actions.appendChild(view);
          }
          if (personal && dismissItem) {
            var dismiss = el('button', 'hwf-act', 'Dismiss');
            dismiss.setAttribute('type', 'button');
            dismiss.addEventListener('click', function () {
              items = items.filter(function (x) { return x.id !== item.id; });
              renderItems(list);
              try {
                var p = dismissItem(item.id);
                if (p && typeof p.catch === 'function') p.catch(function () { refresh(); });
              } catch (e) { refresh(); }
            });
            actions.appendChild(dismiss);
          }
          card.appendChild(actions);
        }
        list.appendChild(card);
      });
    }

    var pillBadge;
    var filterDot;
    var filterPanel;
    var listEl;
    var footEl;

    function renderFoot() {
      footEl.textContent = '';
      if (!ignoreConfirm) {
        var ignore = el('button', 'hwf-ignore', 'Ignore Feed');
        ignore.setAttribute('type', 'button');
        ignore.addEventListener('click', function () { ignoreConfirm = true; renderFoot(); });
        footEl.appendChild(ignore);
        return;
      }
      var wrap = el('div', null);
      wrap.appendChild(el('div', 'hwf-confirm-text',
        'Turn HWFeed off for your account in every HaydenWorks app? You can turn it back on in Settings.'));
      var row = el('div', 'hwf-actions');
      var off = el('button', 'hwf-act', 'Turn off');
      off.setAttribute('type', 'button');
      off.addEventListener('click', function () {
        persist({ feed_enabled: false });
        teardown();
      });
      var keep = el('button', 'hwf-act', 'Keep');
      keep.setAttribute('type', 'button');
      keep.addEventListener('click', function () { ignoreConfirm = false; renderFoot(); });
      row.appendChild(off);
      row.appendChild(keep);
      wrap.appendChild(row);
      footEl.appendChild(wrap);
    }

    function renderFilterPanel() {
      filterPanel.textContent = '';
      filterPanel.style.display = filtersOpen ? '' : 'none';
      if (!filtersOpen) return;
      var mineLabel = el('label', 'hwf-check');
      var mineBox = doc.createElement('input');
      mineBox.setAttribute('type', 'checkbox');
      mineBox.type = 'checkbox';
      mineBox.checked = !!filter.mine;
      mineBox.addEventListener('change', function () {
        filter = { mine: !!mineBox.checked, lanes: filter.lanes.slice() };
        applyFilter();
      });
      mineLabel.appendChild(mineBox);
      mineLabel.appendChild(el('span', null, 'My news'));
      filterPanel.appendChild(mineLabel);
      LANES.forEach(function (lane) {
        var label = el('label', 'hwf-check');
        var box = doc.createElement('input');
        box.setAttribute('type', 'checkbox');
        box.type = 'checkbox';
        box.checked = filter.lanes.indexOf(lane) >= 0;
        box.addEventListener('change', function () {
          var lanes = filter.lanes.slice();
          if (box.checked) { if (lanes.indexOf(lane) < 0) lanes.push(lane); }
          else { lanes = lanes.filter(function (l) { return l !== lane; }); }
          filter = { mine: filter.mine, lanes: lanes };
          applyFilter();
        });
        label.appendChild(box);
        label.appendChild(el('span', null, LANE_LABELS[lane]));
        filterPanel.appendChild(label);
      });
      var reset = el('button', 'hwf-filter-reset', 'All public news');
      reset.setAttribute('type', 'button');
      reset.addEventListener('click', function () {
        filter = { mine: false, lanes: [] };
        renderFilterPanel();
        applyFilter();
      });
      filterPanel.appendChild(reset);
    }

    function applyFilter() {
      filterDot.className = 'hwf-dot' + (isDefaultFilter() ? '' : ' hwf-show');
      persist({ filter_prefs: { mine: filter.mine, lanes: filter.lanes.slice() } });
      refresh();
    }

    function setOpen(next, opts) {
      opts = opts || {};
      open = !!next;
      rootNode.className = 'hwf-root' + (open ? ' hwf-open' : '');
      renderChrome();
      if (open) markSeen();
      if (!opts.skipPersist && !isMobile()) {
        persist({ collapsed: !open });
      }
    }

    var pillEl;
    var cardEl;
    function renderChrome() {
      if (!pillEl) return;
      if (isMobile()) {
        pillEl.style.display = 'none';
        cardEl.style.display = '';
      } else {
        pillEl.style.display = open ? 'none' : '';
        cardEl.style.display = open ? '' : 'none';
      }
      renderBadge(pillBadge);
    }

    function buildChrome() {
      rootNode.textContent = '';
      pillEl = el('button', 'hwf-pill');
      pillEl.setAttribute('type', 'button');
      pillEl.setAttribute('aria-label', 'Open HWFeed');
      pillEl.appendChild(el('span', 'hwf-pill-mark', 'HW'));
      pillBadge = el('span', 'hwf-badge', '');
      pillEl.appendChild(pillBadge);
      pillEl.addEventListener('click', function () { setOpen(true); });
      rootNode.appendChild(pillEl);

      var arrow = el('button', 'hwf-arrow', '›');
      arrow.setAttribute('type', 'button');
      arrow.setAttribute('aria-label', 'Toggle HWFeed');
      arrow.addEventListener('click', function () { setOpen(!open); });
      rootNode.appendChild(arrow);

      cardEl = el('section', 'hwf-card');
      cardEl.setAttribute('aria-label', labels.TITLE);
      var head = el('div', 'hwf-head');
      head.appendChild(el('span', 'hwf-title', labels.TITLE));
      var collapse = el('button', 'hwf-collapse', '–');
      collapse.setAttribute('type', 'button');
      collapse.setAttribute('aria-label', 'Collapse HWFeed');
      collapse.addEventListener('click', function () { setOpen(false); });
      head.appendChild(collapse);
      cardEl.appendChild(head);

      var controls = el('div', 'hwf-controls');
      var toggle = el('button', 'hwf-filter-toggle');
      toggle.setAttribute('type', 'button');
      toggle.appendChild(el('span', null, 'Filter'));
      filterDot = el('span', 'hwf-dot', '');
      toggle.appendChild(filterDot);
      toggle.addEventListener('click', function () {
        filtersOpen = !filtersOpen;
        renderFilterPanel();
      });
      controls.appendChild(toggle);
      filterPanel = el('div', 'hwf-filter-panel');
      controls.appendChild(filterPanel);
      cardEl.appendChild(controls);

      listEl = el('div', 'hwf-list');
      cardEl.appendChild(listEl);

      footEl = el('div', 'hwf-foot');
      cardEl.appendChild(footEl);
      rootNode.appendChild(cardEl);

      renderFilterPanel();
      renderFoot();
      renderChrome();
    }

    function teardown() {
      enabled = false;
      if (rootNode.parentNode) rootNode.parentNode.removeChild(rootNode);
    }

    function applyPayload(payload, isFirst) {
      if (!payload || typeof payload !== 'object') return false;
      var st = payload.state || {};
      if (st.feedEnabled === false) {
        teardown();
        return false;
      }
      enabled = true;
      loaded = true;
      unseenCount = typeof payload.unseenCount === 'number' ? payload.unseenCount : 0;
      items = Array.isArray(payload.items) ? payload.items : [];
      if (isFirst) {
        var prefs = st.filterPrefs || {};
        filter = {
          mine: prefs.mine === true,
          lanes: Array.isArray(prefs.lanes) ? prefs.lanes.filter(function (l) { return LANES.indexOf(l) >= 0; }) : [],
        };
        open = isMobile() ? false : st.collapsed !== true;
        buildChrome();
        rootNode.className = 'hwf-root' + (open ? ' hwf-open' : '');
        renderChrome();
        if (open) markSeen();
        if (!isDefaultFilter()) {
          // The remembered lens narrows the stream: load again
          // with it (the first load carried the default lens).
          refresh();
          return true;
        }
      }
      if (listEl) renderItems(listEl);
      if (pillBadge) renderBadge(pillBadge);
      if (filterDot) filterDot.className = 'hwf-dot' + (isDefaultFilter() ? '' : ' hwf-show');
      if (open) markSeen();
      return true;
    }

    function refresh() {
      if (destroyed) return Promise.resolve();
      var params = { mine: filter.mine, lanes: filter.lanes.slice() };
      var p;
      try { p = options.loadFeed(params); } catch (e) { return Promise.resolve(); }
      return Promise.resolve(p).then(function (payload) {
        if (destroyed) return;
        applyPayload(payload, !loaded);
      }).catch(function () { /* a failed load renders nothing new */ });
    }

    var onResize = function () { if (!destroyed && loaded) renderChrome(); };
    if (win && typeof win.addEventListener === 'function') win.addEventListener('resize', onResize);

    rootEl.appendChild(rootNode);
    // First load: the default lens. The stored prefs in the
    // payload restore the remembered lens (see applyPayload).
    var firstParams = { mine: false, lanes: [] };
    var first;
    try { first = options.loadFeed(firstParams); } catch (e) { first = null; }
    Promise.resolve(first).then(function (payload) {
      if (destroyed) return;
      applyPayload(payload, true);
    }).catch(function () { /* fail quiet: no feed surface at all */ });

    return {
      destroy: function () {
        if (destroyed) return;
        destroyed = true;
        if (win && typeof win.removeEventListener === 'function') win.removeEventListener('resize', onResize);
        teardown();
        releaseStyle(doc);
      },
      refresh: refresh,
      isEnabled: function () { return enabled && !destroyed; },
    };
  }

  return {
    create: create,
    relTime: relTime,
    LANES: LANES,
    LANE_LABELS: LANE_LABELS,
    LANE_COLORS: LANE_COLORS,
    TYPE_LABELS: TYPE_LABELS,
    DEFAULTS: DEFAULTS,
  };
});
