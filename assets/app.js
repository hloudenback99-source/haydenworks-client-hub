

/* HW Client Hub, reconciled source, Phase 1 (2026-11-18).
   Base behavior: canonical v1.2.2 standalone. Merged from the ZIP package:
   strict absolute-URL validation for embedded/linked sources, validated
   gallery and embed sources with configuration-needed fallbacks, and the
   config-needed detail in missing-action messaging. ZIP data files supply
   the v1.2.2 state and rules. Hello physics, timing, and presentation are
   the canonical implementation, unchanged. See evidence/phase1-diff-inventory.md. */
/* De-brand route 1 (Hayden, 2026-11-25): the shell embeds only the
   neutral placeholder state (window.CLIENT_HUB_STATE, from
   src/data/client-state.placeholder.json). It names no client and
   renders until a signed-in client's own workspace loads from
   GET /api/hub/state and replaces it in page memory. DATA is
   therefore replaceable render state, not a constant; a loaded
   tenant state is held only for the tenant it was fetched for, and
   signing out restores the placeholder. */
let DATA = window.CLIENT_HUB_STATE;
const SHELL_PLACEHOLDER_STATE = window.CLIENT_HUB_STATE;
const CONFIG = window.CLIENT_HUB_CONFIG || {};
const $ = (id) => document.getElementById(id);
const esc = (str='') => String(str).replace(/[&<>'"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
const INTRO_UNTOUCHED_MS = 4000;
const INTRO_POST_TAP_MS = 800;
const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
/* ---------------- Theme (Canonical UI Standard 12, 2026-12-12;
   design plan/THEME-MODE-DESIGN.md) ----------------
   The choice (light, dark, system) lives on the hwfeed person
   state (Contract A, ruled 2026-12-12): read as state.uiTheme on
   GET /api/hwfeed, written as { ui_theme } through the same state
   endpoint the feed component uses. The platform side verified
   live 2026-12-12 (migration 044 applied; GET returns uiTheme,
   POST accepts ui_theme), so THEME_PROFILE_SYNC ships ON; a
   non-2xx answer on a ui_theme post flips it off for the session
   and the device-local mirror stands alone, per the design's
   fail-soft. The mirror (localStorage, the CHOICE only) exists
   for one job: the pre-paint script in index.html reads it so a
   returning user never flashes the wrong theme. The profile wins
   on every read: hwfeedLoadFeed and openSettings adopt
   state.uiTheme over the mirror. The demo never touches the
   store: no Settings door, no adoption, no posts. */
const THEME_CHOICES = ['light', 'dark', 'system'];
const THEME_MIRROR_KEY = 'clienthub.ui_theme';
const THEME_META_COLORS = { dark: '#04070d', light: '#e9eff7' };
let themeChoice = 'system';
let themeResolved = 'dark';
let THEME_PROFILE_SYNC = true;
let themeMediaQuery = null;
function themeNormalize(choice){ return THEME_CHOICES.includes(choice) ? choice : 'system'; }
function themeSystemResolved(){
  try{
    const mq = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)');
    return mq && mq.matches ? 'dark' : 'light';
  }catch(e){ return 'dark'; }
}
function themeResolve(choice){
  const c = themeNormalize(choice);
  return c === 'system' ? themeSystemResolved() : c;
}
function themeMirrorRead(){
  try{
    const ls = window.localStorage;
    if(!ls || typeof ls.getItem !== 'function') return null;
    const v = ls.getItem(THEME_MIRROR_KEY);
    return THEME_CHOICES.includes(v) ? v : null;
  }catch(e){ return null; }
}
function themeMirrorWrite(choice){
  try{
    const ls = window.localStorage;
    if(ls && typeof ls.setItem === 'function') ls.setItem(THEME_MIRROR_KEY, themeNormalize(choice));
  }catch(e){ /* the mirror is a pre-paint convenience only */ }
}
function themeApplyMeta(){
  if(typeof document.querySelectorAll !== 'function') return;
  const color = THEME_META_COLORS[themeResolved] || THEME_META_COLORS.dark;
  const metas = document.querySelectorAll('meta[name="theme-color"]');
  if(metas && typeof metas.forEach === 'function') metas.forEach(m => { if(m && typeof m.setAttribute === 'function') m.setAttribute('content', color); });
}
function themeApply(choice){
  themeChoice = themeNormalize(choice);
  themeResolved = themeResolve(themeChoice);
  const root = document.documentElement;
  if(root){
    if(root.dataset) root.dataset.theme = themeResolved;
    if(typeof root.setAttribute === 'function') root.setAttribute('data-theme', themeResolved);
  }
  themeApplyMeta();
  return themeResolved;
}
function getThemeChoice(){ return themeChoice; }
function getThemeResolved(){ return themeResolved; }
function getThemeProfileSync(){ return THEME_PROFILE_SYNC; }
/* Boot resolution: the mirror's choice, else System. The
   pre-paint script has already applied the same rule before
   first paint; this re-asserts it once the shell is running and
   arms the OS-change listener (System only: a fixed Light or
   Dark choice ignores the OS, per the design). */
function themeInit(){
  themeApply(themeMirrorRead() || 'system');
  try{
    if(window.matchMedia){
      themeMediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      const onChange = () => { if(themeChoice === 'system'){ themeApply('system'); refreshConstellationHero(); } };
      if(themeMediaQuery && typeof themeMediaQuery.addEventListener === 'function') themeMediaQuery.addEventListener('change', onChange);
      else if(themeMediaQuery && typeof themeMediaQuery.addListener === 'function') themeMediaQuery.addListener(onChange);
    }
  }catch(e){ /* a host without matchMedia keeps the boot resolution */ }
  return themeResolved;
}
/* Profile adoption: the served uiTheme replaces the mirror's
   choice on every feed or Settings read. Never runs in the demo
   (the demo makes no reads). */
function themeAdoptProfile(uiTheme){
  if(hubDemoMode) return themeResolved;
  if(typeof uiTheme !== 'string' || !uiTheme) return themeResolved;
  themeApply(themeNormalize(uiTheme));
  themeMirrorWrite(themeChoice);
  return themeResolved;
}
/* The Settings Appearance control's act: apply at once, mirror
   for pre-paint, post to the profile when sync is on. A failed
   post keeps the local application and flips sync off for the
   session (the design's fail-soft); it never blocks the choice. */
async function setThemeChoice(choice, fetchFn){
  const next = themeNormalize(choice);
  themeApply(next);
  themeMirrorWrite(next);
  /* Keep the Settings snapshot in step: the post below lands
     asynchronously and its completion re-renders the Settings
     screen from hwfeedSettingsData, whose theme field was
     captured when the screen opened. Without this sync the
     re-render rebuilt the Appearance select from the stale
     opening value, so the control showed the previous choice
     while the applied (and persisted) theme was the new one
     (live defect, 2026-12-12). */
  if(hwfeedSettingsData) hwfeedSettingsData.theme = next;
  refreshConstellationHero();
  if(hubDemoMode) return { ok: true, demo: true };
  if(THEME_PROFILE_SYNC){
    const res = await hwfeedSaveState({ ui_theme: next }, fetchFn);
    if(!res || !res.ok) THEME_PROFILE_SYNC = false;
  }
  if(hubFocusScreen === 'settings') renderFocus('settings', focusOrigin);
  return { ok: true };
}
let focusOrigin = 'scene-menu';
let helloTimer = null;
let statusTimer = null;

function showScene(id){
  /* Every navigation clears the previous screen's action toast
     (toast hygiene, deeper-pass fix 2026-12-01; clearStatus is
     defined with setStatus below). */
  clearStatus();
  const target = $(id) ? id : 'scene-menu';
  if(target !== 'scene-menu' && target !== 'scene-focus' && conciergePopupOpen){ closeConciergePopup({ restoreFocus: false }); }
  if(target !== 'scene-focus' && circuitIntroIsOpen){ closeCircuitIntro({ restoreFocus: false }); }
  /* Standard 5 (2026-12-08): the App Status panel closes on any
     screen change, and so does the Report popup. The explainer
     panel (fleet GUI ruling 2026-12-15) follows the same rule. */
  if(appStatusOpen){ closeAppStatusPanel(); }
  if(appExplainOpen){ closeAppExplainPanel(); }
  if(appReportOpen){ closeAppReportPopup({ restoreFocus: false }); }
  document.querySelectorAll('.scene').forEach(s => s.classList.toggle('active', s.id === target));
  const scene = $(target);
  if(scene){ scene.scrollTop = 0; }
  if(target === 'scene-menu') closeBoardSelection();
  updatePageNavVisibility(target);
  updateConciergeVisibility(target);
  updateNotifVisibility(target);
  updateAppClusterVisibility(target);
  updateHwFeedVisibility(target);
  updateFloatNavVisibility();
  /* The journey road is measured from rendered medallions, which
     only have real positions once the menu scene is visible; redraw
     it on the next frame after every return to the menu. */
  if(target === 'scene-menu' && typeof requestAnimationFrame === 'function'){ requestAnimationFrame(() => drawJourneyRoad()); }
  /* The hero head is only measurable once the menu scene is
     visible; sync the orb layer's view inset on every arrival
     (fleet GUI ruling 2026-12-15, HWOrb 1.10.0). */
  if(target === 'scene-menu'){ syncHeroViewInset(); }
}
function updateConciergeVisibility(sceneId){
  const btn = $('conciergeBtn');
  if(!btn) return;
  /* Demo mode (Standard 7, 2026-12-10): the Concierge float is
     absent in demo. A demo visitor has no account, so a Concierge
     message from the demo would be orphaned; the demo's contact
     actions answer with the demo notice instead (see the demo
     block below). */
  const show = !hubDemoMode && (sceneId === 'scene-menu' || sceneId === 'scene-focus');
  btn.classList.toggle('hidden', !show);
}
function openConcierge(){
  return openConciergePopup();
}
/* Standard 6 (Hayden, 2026-12-10; plan/CANONICAL-UI-STANDARDS.md):
   any page or popup whose content scrolls long carries a floating
   Back or Close, aligned to a viewport corner and reachable at
   every scroll depth; a control that lives only inside the page
   flow does not comply. Short content is exempt, so both controls
   here are overflow-gated: each appears exactly when the live
   surface's scroll is long enough to strand the user away from
   its in-flow control, measured on the surface, never assumed.
   - Pages: ONE floating Back pill, fixed bottom-left (the
     bottom-right corner belongs to the Concierge stack: Concierge
     on top, App Status and Report below it, 2026-12-09 ruling),
     created once by boot. On a focused screen it shows when the
     focus scene overflows and runs the exact Back to Hub behavior
     (goBackFromFocus, the handler boot binds to #backToMenu). On
     the hub home it stands in for the bottom-left account stack
     (Switch brand, Sign out, Asset Bank): those buttons are
     positioned inside the scrolling scene and scroll off with the
     content (probe-measured, CLIENTOS-0009), so the pill shows
     only once the stack has left the viewport, and its click is
     Switch brand's own action, the picker. The picker is every
     signed-in user's landing, so that return exists whenever
     Switch brand itself would show.
   - Popups: each overlay (Concierge, Report, Circuit intro)
     carries a floating Close pinned by script to its card's
     top-right corner (syncPopupFloatClose). It renders only
     while the card actually overflows AND the in-flow head
     Close starts scrolling out of the card's visible area, so
     the two never overlap: the head Close serves at the top,
     the float takes over at depth and closes the popup.
   While any popup is open the page-level pill hides outright,
   the same discipline the popups already apply to the other
   floating controls (2026-12-02). */
let floatNavBtn = null;
let floatNavMode = null;
function sceneOverflowPx(scene){
  if(!scene) return 0;
  const own = (scene.scrollHeight || 0) - (scene.clientHeight || 0);
  if(own > 0) return own;
  /* Narrow regime (max-width 980px): the scenes flow in the page
     and the page itself scrolls. Which element carries the
     height differs by browser (body in this shell's narrow
     layout, the document element elsewhere), so the page height
     is the max across all three candidates. The inactive scenes
     are display:none, so the page's overflow belongs to the one
     scene on screen. */
  const doc = typeof document !== 'undefined' ? document : null;
  let sh = 0;
  if(doc){
    if(doc.documentElement) sh = Math.max(sh, doc.documentElement.scrollHeight || 0);
    if(doc.body) sh = Math.max(sh, doc.body.scrollHeight || 0);
    if(doc.scrollingElement) sh = Math.max(sh, doc.scrollingElement.scrollHeight || 0);
  }
  const page = sh - ((typeof window !== 'undefined' && window.innerHeight) || 0);
  return page > 0 ? page : 0;
}
function updateFloatNavVisibility(){
  const btn = floatNavBtn;
  if(!btn) return;
  let show = false;
  let mode = null;
  if(!conciergePopupOpen && !appReportOpen && !circuitIntroIsOpen && !hwfeedPanelOpen && !boardPanelOpen && !isDemoNoticeOpen()){
    const id = activeSceneId();
    if(id === 'scene-focus'){
      if(sceneOverflowPx($('scene-focus')) > 24){ show = true; mode = 'focus'; }
    } else if(id === 'scene-menu'){
      const menu = $('scene-menu');
      if(switchBrandBtn && !switchBrandBtn.classList.contains('hidden') && sceneOverflowPx(menu) > 24){
        const r = typeof switchBrandBtn.getBoundingClientRect === 'function' ? switchBrandBtn.getBoundingClientRect() : null;
        const stackVisible = !!r && r.bottom > 0 && r.top < ((typeof window !== 'undefined' && window.innerHeight) || 0);
        if(!stackVisible){ show = true; mode = 'menu'; }
      }
    }
  }
  floatNavMode = show ? mode : null;
  btn.textContent = mode === 'menu' ? '← Switch brand' : '← Back';
  btn.setAttribute('aria-label', mode === 'menu' ? 'Back to the brand picker' : 'Back to the previous screen');
  btn.classList.toggle('hidden', !show);
  syncFeedBackStack();
}

/* HWFeed bottom-left stacking (CLIENTOS-0027, 2026-12-15): the
   fleet HWFeed release docks its collapsed pill at the bottom
   LEFT on every viewport (component-side: bottom 80px desktop,
   68px phone; the phone left-edge arrow tab is retired). That
   corner is also the Standard 6 floating Back pill's home, so
   the two stack, the arrangement HWHQ ships: the feed pill
   directly above the Back pill with a small gap computed from
   the real pill heights, measured live from the two rects at
   every sync, never a hardcoded height. The gap itself (8px)
   is the component's own design gap (its phone slot is cut for
   a Back pill plus 8px). Two moves, one per geometry:
   - Where the feed-anchored Back position (feed pill bottom
     edge + gap + the Back pill's measured height) keeps the
     Back pill at or above its natural stylesheet offset, the
     Back pill takes that inline bottom and the gap is exact.
   - Where it would push the Back pill BELOW its natural offset
     (a safe-area inset does that on notched phones), the Back
     pill keeps its stylesheet position and the feed root is
     lifted by inline bottom instead: natural offset + Back
     height + gap, so the gap stays exact there too.
   Every other state (feed pill absent, hidden, disabled, or
   torn down; Back pill hidden; the feed panel open, which
   already hides the Back pill) clears both inline bottoms and
   the stylesheet positions stand. The component file itself is
   vendored byte-identical and never edited; both overrides are
   host-side inline styles on nodes the shell owns or hosts. */
const FEED_BACK_STACK_GAP_PX = 8;
let floatNavNaturalBottomPx = null;
let floatNavNaturalWidthPx = null;
function syncFeedBackStack(){
  const btn = floatNavBtn;
  if(!btn || !btn.style) return;
  /* A width change can cross the stylesheet's own breakpoints
     (the Back pill's natural offset differs on phone widths);
     drop the overrides and the cached floor and re-measure. */
  const vwNow = (typeof window !== 'undefined' && window.innerWidth) || 0;
  if(vwNow && floatNavNaturalWidthPx !== null && vwNow !== floatNavNaturalWidthPx){
    if(btn.style.bottom) btn.style.bottom = '';
    floatNavNaturalBottomPx = null;
  }
  if(vwNow) floatNavNaturalWidthPx = vwNow;
  const feedRoot = (hwfeedRootEl && typeof hwfeedRootEl.querySelector === 'function')
    ? hwfeedRootEl.querySelector('.hwf-root') : null;
  /* Rail-aware left offsets (CLIENTOS-0028 live fix, 2026-12-15):
     the left page rail (styles.css .page-nav, its width the
     --pagenav-rail-w token) stands over this corner whenever
     a hub is open, and the pair's natural lefts (the feed pill
     at 16px, the Back pill at 22px) slide under it, so live
     the pill rendered clipped by the rail. While the rail is
     present the pair shifts right to the rail's width plus
     the usual 16px gap (62px at the token's 46px), the width
     read back from the same CSS variable the rail and the
     scenes' left clearance use, so the three can never drift;
     while the panel is expanded the pair rides the panel's
     outer edge instead (panel width plus 16px, the same value
     the stylesheet's pagenav-open rule computes from
     --pagenav-w, set inline here so it holds from the first
     frame, before the width transition settles); with no rail
     (the picker, the sign-in scenes, signed out) both inline
     lefts clear and the stylesheet positions stand, so
     teardown and picker geometry are untouched. This block
     runs BEFORE the bottom geometry's early returns below on
     purpose: the feed pill needs its offset even when the
     Back pill is hidden, and the Back pill needs it even when
     the feed is absent. The corner holds ONLY this pair now:
     the scene's account controls (Switch brand, Sign out)
     moved into the expanded panel's footer in the relocation
     fix (CLIENTOS-0028, 2026-12-15), after two rounds of
     per-viewport offsets still left them colliding with the
     pill at an 856x1758 live check; nothing else is offset
     here. */
  const stackBody = (typeof document !== 'undefined' && document.body && document.body.classList) ? document.body : null;
  const railPresent = !!stackBody && stackBody.classList.contains('pagenav-visible');
  const panelOpen = !!stackBody && stackBody.classList.contains('pagenav-open');
  const stackLeftPx = panelOpen ? pageNavExpandedWidthPx() + 16 : (railPresent ? pageNavRailWidthPx() + 16 : null);
  const stackLeft = stackLeftPx === null ? '' : `${stackLeftPx}px`;
  if(btn.style) btn.style.left = stackLeft;
  if(feedRoot && feedRoot.style) feedRoot.style.left = stackLeft;
  const clearFeedLift = () => { if(feedRoot && feedRoot.style && feedRoot.style.bottom) feedRoot.style.bottom = ''; };
  const clearAll = () => { if(btn.style.bottom) btn.style.bottom = ''; clearFeedLift(); };
  if(btn.classList.contains('hidden')){ clearAll(); return; }
  if(!hwfeedRootEl || hwfeedRootEl.classList.contains('hidden') || !feedRoot){ clearAll(); return; }
  const pill = typeof feedRoot.querySelector === 'function' ? feedRoot.querySelector('.hwf-pill') : null;
  if(!pill || typeof pill.getBoundingClientRect !== 'function' || typeof btn.getBoundingClientRect !== 'function'){ clearAll(); return; }
  const vh = (typeof window !== 'undefined' && window.innerHeight) || 0;
  if(!vh){ clearAll(); return; }
  /* While no inline bottom is set on the Back pill, its measured
     offset IS the stylesheet offset (safe-area included); keep
     it as the floor for this layout. */
  if(!btn.style.bottom){
    const naturalRect = btn.getBoundingClientRect();
    if(naturalRect.height > 0 && isFinite(naturalRect.bottom)) floatNavNaturalBottomPx = Math.round(vh - naturalRect.bottom);
  }
  const feedRect = pill.getBoundingClientRect();
  const backRect = btn.getBoundingClientRect();
  if(!(feedRect.height > 0) || !(backRect.height > 0) || !isFinite(feedRect.bottom) || !isFinite(backRect.bottom)){ clearAll(); return; }
  const natural = (typeof floatNavNaturalBottomPx === 'number') ? floatNavNaturalBottomPx : Math.round(vh - backRect.bottom);
  const feedAnchored = Math.round(vh - feedRect.bottom - FEED_BACK_STACK_GAP_PX - backRect.height);
  if(feedAnchored >= natural){
    clearFeedLift();
    btn.style.bottom = feedAnchored + 'px';
  } else {
    if(btn.style.bottom) btn.style.bottom = '';
    feedRoot.style.bottom = Math.round(natural + backRect.height + FEED_BACK_STACK_GAP_PX) + 'px';
  }
}
function goBackFromFocus(){
  /* Admin Overview (2026-12-01): it is opened from the picker and
     its Back returns to the picker, not to the scene the focus
     chrome would otherwise restore. renderTenantPicker re-renders
     the entries (and the Admin overview entry, while the account
     still administers a brand) from the entries already held. */
  if(hubFocusScreen === 'admin-overview'){ renderTenantPicker(); return; }
  /* Notifications (2026-12-01): opened from the picker, the
     center's Back returns to the picker, like the Admin
     overview; opened from a brand hub it falls through to the
     normal focus-origin return. */
  if(hubFocusScreen === 'notifications' && hubNotifFromPicker){ renderTenantPicker(); return; }
  /* Settings (DEC-0188): opened from the picker, its Back returns
     to the picker too; opened from a hub's account stack it falls
     through to the normal focus-origin return. */
  if(hubFocusScreen === 'settings' && hwfeedSettingsFromPicker){ renderTenantPicker(); return; }
  showScene(focusOrigin || 'scene-menu'); setStatus('Returning to previous Client Hub screen.'); focusEl($('packageTitle'));
}
function floatNavClick(){
  if(floatNavMode === 'menu'){ showTenantPicker(); return; }
  goBackFromFocus();
}
function syncPopupFloatClose(overlay){
  if(!overlay || typeof overlay.querySelector !== 'function') return;
  const card = overlay.querySelector('.concierge-popup-card, .circuit-intro-card');
  const btn = overlay.querySelector('[data-float-close]');
  if(!card || !btn) return;
  if(typeof card.addEventListener === 'function' && !(card.dataset && card.dataset.floatCloseScrollBound)){
    if(card.dataset) card.dataset.floatCloseScrollBound = '1';
    card.addEventListener('scroll', () => syncPopupFloatClose(overlay));
  }
  const over = (card.scrollHeight || 0) - (card.clientHeight || 0);
  let show = over > 8;
  if(show && typeof card.getBoundingClientRect === 'function'){
    const cardRect = card.getBoundingClientRect();
    btn.style.top = (cardRect.top + 10) + 'px';
    btn.style.left = (cardRect.right - 52) + 'px';
    if(typeof card.querySelector === 'function'){
      const headClose = card.querySelector('[data-concierge-close], [data-app-report-close], [data-circuit-intro-close]');
      if(headClose && typeof headClose.getBoundingClientRect === 'function'){
        show = headClose.getBoundingClientRect().top <= cardRect.top + 2;
      }
    }
  }
  btn.classList.toggle('hidden', !show);
}
/* Notifications bell visibility (2026-12-01, plan section 2.7):
   the bell renders only when the notifications read has succeeded
   at least once (hubNotifAvailable) for a signed-in session, on
   the hub home and focused screens, the picker included (the
   picker is a scene-focus screen). A fail-closed read (501) never
   sets the flag, so in the shipped-dark posture the bell does not
   render at all. The full block lives with the overview code
   below; updateNotifVisibility is defined there and hoisted. */
function updateNotifVisibility(sceneId){
  const btn = $('notifBtn');
  if(!btn) return;
  const id = sceneId || activeSceneId();
  /* Demo mode (Standard 7): the bell arms on the in-memory demo
     notifications instead of a session token (there is none). */
  const show = (hubNotifAvailable || hubNotifFailed) && (!!hubSessionToken || hubDemoMode) && (id === 'scene-menu' || id === 'scene-focus');
  btn.classList.toggle('hidden', !show);
  btn.classList.toggle('unavailable', !hubNotifAvailable && hubNotifFailed);
  btn.setAttribute('aria-label', !hubNotifAvailable && hubNotifFailed ? 'Notifications: updates could not be loaded' : 'Notifications: open your updates');
  renderNotifBadge();
  renderWorkingPanel();
}
function renderNotifBadge(){
  const btn = $('notifBtn');
  if(btn) btn.dataset.unread = String(hubNotifUnread);
  if(notifBadgeEl){
    notifBadgeEl.textContent = hubNotifUnread > 99 ? '99+' : String(hubNotifUnread);
    notifBadgeEl.classList.toggle('hidden', !(hubNotifAvailable && hubNotifUnread > 0));
  }
}
function activeSceneId(){
  const active = document.querySelector('.scene.active');
  return active ? active.id : 'scene-menu';
}
/* Phase 7 (Scope J): focus management for scene changes. Scenes are
   shown and hidden with display:none, so a control that triggers a
   scene change ends up inside hidden markup and keyboard focus would
   be lost to the document body. After a scene change, focus moves to
   the heading of the scene that opened (both headings carry
   tabindex="-1" from the build). Guarded: hosts without a focus
   method (test stubs) simply skip the move. */
function focusEl(el){ if(el && typeof el.focus === 'function'){ el.focus(); } }
function setStatus(message){
  const box = $('actionStatus');
  if(!box) return;
  box.textContent = message;
  box.classList.add('show');
  clearTimeout(statusTimer);
  statusTimer = setTimeout(()=>box.classList.remove('show'), 3200);
}
/* Toast hygiene (deeper-pass fix, 2026-12-01): the action toast is
   a momentary announcement, not a fixture. showScene clears it on
   every navigation and signOutHub clears it outright, so a stale
   "Returning..." message can never persist across screens or sit
   on the signed-out Login screen. Handlers that announce a
   navigation set their toast AFTER showScene, so the message still
   shows briefly on the screen it announced, as designed. */
function clearStatus(){
  clearTimeout(statusTimer);
  const box = $('actionStatus');
  if(!box) return;
  box.textContent = '';
  box.classList.remove('show');
}
function validUrl(url){
  try{ const parsed = new URL(String(url || ''), window.location.href); return parsed.protocol === 'https:' || parsed.protocol === 'http:'; }
  catch(e){ return false; }
}
function external(url){
  try{ const parsed = new URL(String(url || '')); return (parsed.protocol === 'https:' || parsed.protocol === 'http:') ? parsed.href : ''; }
  catch(e){ return ''; }
}
function actionMessage(label, need){ setStatus(need ? `${label} is not configured yet. Needed: ${need}. Confirm before external release.` : `${label} is not configured yet. Confirm the missing URL before external release.`); }
function linkCard(label, description, url){
  const safe = external(url);
  if(!safe){ return `<button class="link-card missing" type="button" data-action-message="${esc(label)}" data-config-needed="${esc(label)} destination URL"><div><strong>${esc(label)}</strong><span>${esc(description || 'Configuration needed')}</span></div><b>Needs config</b></button>`; }
  return `<a class="link-card" href="${esc(safe)}" target="_blank" rel="noopener noreferrer" data-track-link="${esc(label)}"><div><strong>${esc(label)}</strong><span>${esc(description || 'Open source file')}</span></div><b>↗</b></a>`;
}
function miniLink(label, url){
  const safe = external(url);
  if(!safe){ return `<button class="btn small ghost missing" type="button" data-action-message="${esc(label)}" data-config-needed="${esc(label)} destination URL">${esc(label)} · Needs config</button>`; }
  return `<a class="btn small ghost" href="${esc(safe)}" target="_blank" rel="noopener noreferrer" data-track-link="${esc(label)}">${esc(label)} ↗</a>`;
}
function checks(items, warn=false){ return `<div class="checks">${items.map(i => `<div class="check ${warn?'warn':''}"><b>${warn?'!':'✓'}</b><span>${esc(i)}</span></div>`).join('')}</div>`; }
function gallery(items, opts){
  /* Brand Concepts loading and status (visual fix pass,
     2026-12-02): images decode asynchronously and fade in on load
     (the binding in bindDynamicActions adds the loaded class; the
     fixed-height .asset-img box already reserved the space, so
     nothing shifts). A concept card carries a status label only
     when the tenant state records one (a status string, or chosen
     set true); no label is invented here.
     Concept approval surface v1 (2026-12-04): when the caller may
     record a pick (conceptPickCanAct), each card also carries its
     pick action; the chosen card's action offers the update. The
     Chosen label itself still comes only from recorded state: the
     server projects the journal's latest concept.pick.record onto
     the state (chosen set true), never from a local flag. */
  const canPick = Boolean(opts && opts.canPick);
  return `<div class="gallery">${items.map(item => { const src = external(item.native_url); const media = src ? `<img data-gallery-img src="${esc(src)}" alt="${esc(item.label)}" loading="lazy" decoding="async">` : `<div class="img-fallback" role="note">Preview not configured<span>${esc(item.label)} image URL is missing or invalid.</span></div>`; const status = typeof item.status === 'string' && item.status ? item.status : item.chosen === true ? 'Chosen' : ''; const statusHtml = status ? `<span class="asset-status">${esc(status)}</span>` : ''; const pickBtn = canPick ? `<button class="btn small" type="button" data-concept-pick="${esc(item.label)}">${item.chosen === true ? 'Update pick' : 'Choose this concept'}</button>` : ''; return `<article class="asset"><div class="asset-img">${media}</div><footer><strong>${esc(item.label)}</strong>${statusHtml}${miniLink('Open', item.url)}${pickBtn}</footer></article>`; }).join('')}</div>`;
}
function opportunityCards(items){
  return `<div class="opp-list">${items.map((o, i) => `<article class="opp${boardSelectedIndex === i ? ' selected' : ''}" id="board-record-${i}" data-board-record="${i}" data-board-select="${i}" tabindex="0" role="button" aria-pressed="${boardSelectedIndex === i ? 'true' : 'false'}" aria-label="Select ${esc(o.contact || 'Opportunity')}"><div><h3>${esc(o.contact || 'Opportunity')}</h3><p>${esc(o.summary || '')}</p><div class="opp-meta"><span class="badge green">${esc(o.status||'New')}</span><span class="badge">${esc(o.strength||'Review')}</span><span class="badge gold">${esc(o.market||'Market')}</span><span class="badge">${esc(o.source||'Source')}</span></div></div><div class="opp-actions">${miniLink('Source', o.source_url)}</div></article>`).join('')}</div>`;
}
function embedCard(e){
  /* Documents rework (Hayden ruling, 2026-12-01): Drive folders are
     never embedded. A folder embed returns a Google 403 to any
     viewer who is not signed in to an account the folder is shared
     with, and finalized brand kits are viewed only in Drive, never
     rendered in the app. A folder entry (its type names the folder)
     renders a link-out card instead: the entry's note (tenant-state
     copy) says where the content lives, and an optional screen key
     points the reader at the in-app screen where the same content
     is reviewed (the Concepts Folder entry points at Brand
     Concepts). File previews (the PDFs) still embed below. */
  if(String(e.type || '').includes('folder')){
    const folder = external(e.fallback_url) || external(e.url);
    if(!folder){ return `<article class="embed-card"><div class="route-banner"><div><p class="kicker">Drive Folder</p><h3>${esc(e.label)}</h3></div></div><button class="link-card missing" type="button" data-action-message="${esc(e.label)}" data-config-needed="${esc(e.label)} folder URL"><div><strong>Folder link unavailable</strong><span>Configuration needed</span></div><b>Needs config</b></button></article>`; }
    const review = e.screen ? `<div class="screen-actions" style="margin-top:16px"><button type="button" class="btn small ghost" data-screen="${esc(e.screen)}">Review in the app</button></div>` : '';
    return `<article class="embed-card"><div class="route-banner"><div><p class="kicker">Drive Folder</p><h3>${esc(e.label)}</h3></div>${miniLink('Open in Drive', folder)}</div>${e.note ? `<p>${esc(e.note)}</p>` : ''}${review}</article>`;
  }
  const preview = external(e.url);
  if(!preview){ return `<article class="embed-card"><div class="route-banner"><div><p class="kicker">Native Preview</p><h3>${esc(e.label)}</h3></div>${miniLink('Open Source', e.fallback_url)}</div><button class="link-card missing" type="button" data-action-message="${esc(e.label)} preview" data-config-needed="${esc(e.label)} preview URL"><div><strong>Preview unavailable</strong><span>Configuration needed</span></div><b>Needs config</b></button></article>`; }
  return `<article class="embed-card"><div class="route-banner"><div><p class="kicker">Native Preview</p><h3>${esc(e.label)}</h3></div>${miniLink('Open Source', e.fallback_url)}</div><div class="embed-wrap"><iframe src="${esc(preview)}" title="${esc(e.label)}" loading="lazy"></iframe></div></article>`;
}
/* Progress Journey (Hayden, 2026-11-29): the dashboard below the
   status card is a winding journey map (build.py wraps the map in
   the journey structure where the phase-dash used to sit). Each of
   the six phases is a world on a serpentine road: a medallion plus
   a card carrying the phase's what-to-expect line (the copy the
   phase tabs showed), its milestones from the tenant state's
   journey data, and its screens as chips that navigate exactly like
   the old nav buttons did. Phase state derives from the client's
   current phase (defaultHubPhase): phases before it are Complete,
   it is In progress, later phases are Ahead (the client-facing
   label since the 2026-12-01 deeper-pass fix; the internal state
   key stays 'locked', meaning not yet reached, and the ahead
   phases' screens stay open and usable). The road is generated
   at runtime from the rendered medallion positions
   (drawJourneyRoad); the trophy at the end of the road opens the
   Achievements screen. The phase definitions live here in the
   shell; the tenant-state inputs are current_state.phase (which
   world is current), the journey milestones, and the achievements
   catalog. The status card above the map and the floating Concierge
   button are untouched. */
const HUB_PHASES = [
  { key: 'all', label: 'All', side: 'left', screens: null, expect: 'Every part of your hub in one view. Choose a phase tab to see what happens at that stage, with only its screens below.' },
  { key: 'onboarding', label: 'Onboarding', side: 'left', screens: ['documents'], expect: 'We collect your logins, brand materials, and goals, and set up your private workspace.' },
  { key: 'brand', label: 'Brand', side: 'left', screens: ['brand_assets', 'brand_concepts'], expect: 'Your logo, colors, and concepts are created and refined here until they are unmistakably yours.' },
  { key: 'website', label: 'Website', side: 'left', screens: ['website'], expect: 'Your site is designed and built, then sent to you for review before anything goes live.' },
  { key: 'launch', label: 'Launch', side: 'right', screens: [], expect: 'Final checks and the hand-off of your finished assets.' },
  { key: 'growth', label: 'Growth', side: 'right', screens: ['opportunity_hq', 'opportunity_board'], expect: 'Your Opportunity HQ board: live demand in your market, qualified and routed to you.' },
  { key: 'support', label: 'Support', side: 'right', screens: [], expect: 'Support from a person: your orientation and Help Desk sessions. The Help Desk lives in the Help button in the corner, with your credits and sessions tracked there.' },
];
let hubPhase = null;
function hubPhaseByKey(key){ return HUB_PHASES.find(p => p.key === key) || HUB_PHASES[0]; }
function getHubPhase(){ return hubPhase || defaultHubPhase(); }
/* The served state spells phases in the app's own vocabulary:
   ONBOARDING in the starter template, and the progress rail's
   BRANDING, WEB DEV, and HAND-OFF spellings in built packages.
   Match case-insensitively and map those spellings onto the tab
   keys; anything missing or unrecognized defaults to All. */
function defaultHubPhase(){
  const raw = String((DATA.current_state && DATA.current_state.phase) || '').trim().toUpperCase();
  const aliases = { 'ALL': 'all', 'ONBOARDING': 'onboarding', 'BRAND': 'brand', 'BRANDING': 'brand', 'WEBSITE': 'website', 'WEB DEV': 'website', 'WEBDEV': 'website', 'WEB DEVELOPMENT': 'website', 'LAUNCH': 'launch', 'HAND-OFF': 'launch', 'HANDOFF': 'launch', 'HAND OFF': 'launch', 'GROWTH': 'growth', 'SUPPORT': 'support' };
  return aliases[raw] || 'all';
}
/* Journey rendering. Worlds alternate sides down the map; the
   current phase's medallion carries the "You are here" marker with
   the client's initials (owner name first, then client name). */
const PHASE_ACCENTS = { onboarding: '#6cb4f5', brand: '#b18cff', website: '#37c8b4', launch: '#f0c979', growth: '#7ed07e', support: '#f58fb0' };
const JOURNEY_ICONS = {
  check: 'M9.5 16.2 5.3 12l-1.4 1.4 5.6 5.6 12-12L20.1 5.6z',
  flag: 'M6 3h2v18H6zM10 4h9l-2.5 4L19 12h-9z',
  lock: 'M12 2a5 5 0 0 0-5 5v3H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1V7a5 5 0 0 0-5-5zm-3 8V7a3 3 0 1 1 6 0v3z',
  bank: 'M12 2 3 7v2h18V7zm-7 7v8H3v2h18v-2h-2V9h-3v8h-3V9h-3v8H7z',
  globe: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm7 6h-3a15 15 0 0 0-1.3-3.3A8 8 0 0 1 19 8zM12 4a14 14 0 0 1 1.9 4h-3.8A14 14 0 0 1 12 4zM5 8a8 8 0 0 1 3.3-3.3A15 15 0 0 0 7 8zm-1 4a8 8 0 0 1 .3-2h3.4a17 17 0 0 0 0 4H4.3a8 8 0 0 1-.3-2zm4.3 7.3A15 15 0 0 1 7 16H5a8 8 0 0 0 3.3 3.3zM10 14h4a17 17 0 0 1-2 4.5A17 17 0 0 1 10 14zm0-2a17 17 0 0 1 0-4h4a17 17 0 0 1 0 4zm2 7.9A14 14 0 0 0 13.9 16h3.8A8 8 0 0 1 12 19.9zM16.3 14a17 17 0 0 0 0-4h3.4a8 8 0 0 1 0 4z',
  doc: 'M6 2h9l5 5v15H6zm8 1.5V8h4.5zM9 12h6v2H9zm0 4h6v2H9z',
  box: 'M12 3 2 8.5 12 14l10-5.5zM4 12.7V17l8 4.5 8-4.5v-4.3L12 17z',
  link: 'M10.6 13.4a4 4 0 0 0 5.7 0l3-3a4 4 0 1 0-5.7-5.7l-1.5 1.5 1.4 1.4 1.5-1.5a2 2 0 1 1 2.9 2.9l-3 3a2 2 0 0 1-2.9 0zM13.4 10.6a4 4 0 0 0-5.7 0l-3 3a4 4 0 1 0 5.7 5.7l1.5-1.5-1.4-1.4-1.5 1.5a2 2 0 1 1-2.9-2.9l3-3a2 2 0 0 1 2.9 0z',
  bolt: 'M13 2 4 14h6l-1 8 9-12h-6z',
  key: 'M21 10h-8.35C12.24 6.99 9.55 5 6.5 5 3.46 5 1 7.46 1 10.5S3.46 16 6.5 16c.7 0 1.38-.11 2-.32L11 18.17V21h4v-4h3v-3h3v-4zM6.5 13C5.12 13 4 11.88 4 10.5S5.12 8 6.5 8 9 9.12 9 10.5 7.88 13 6.5 13z',
  star: 'M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.2 5.9 20.6l1.4-6.8L2.2 9.1l6.9-.8z',
  home: 'M4 20V10l8-6 8 6v10h-6v-6H10v6z',
  bulb: 'M5 20h14v2H5zM12 2a7 7 0 0 1 7 7c0 2.4-1.2 3.9-2.3 5.2-.9 1-1.7 1.9-1.7 3.3h-6c0-1.4-.8-2.3-1.7-3.3C6.2 12.9 5 11.4 5 9a7 7 0 0 1 7-7z',
  play: 'M8 5v14l11-7z',
  list: 'M4 5h16v2H4zm0 6h16v2H4zm0 6h10v2H4z',
  trophy: 'M6 2h12v2h4v3a5 5 0 0 1-5 5h-.42A6 6 0 0 1 13 15.92V18h4v2H7v-2h4v-2.08A6 6 0 0 1 7.42 12H7a5 5 0 0 1-5-5V4h4zm-2 4v1a3 3 0 0 0 3 3V6zm16 0h-3v4a3 3 0 0 0 3-3z',
};
function journeyIcon(name){ return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${JOURNEY_ICONS[name] || JOURNEY_ICONS.star}"/></svg>`; }
function journeyPhases(){ return HUB_PHASES.filter(p => p.key !== 'all'); }
function journeyPhaseKey(raw){
  const want = String(raw || '').trim().toLowerCase();
  const hit = journeyPhases().find(p => p.key === want || p.label.toLowerCase() === want);
  return hit ? hit.key : '';
}
function journeyEntries(){
  const byKey = {};
  (Array.isArray(DATA.journey) ? DATA.journey : []).forEach(j => { const k = j && journeyPhaseKey(j.phase); if(k) byKey[k] = Array.isArray(j.milestones) ? j.milestones : []; });
  const cur = journeyPhases().findIndex(p => p.key === defaultHubPhase());
  return journeyPhases().map((p, i) => ({ phase: p, state: cur >= 0 && i < cur ? 'done' : i === cur ? 'current' : 'locked', milestones: byKey[p.key] || [] }));
}
/* Render ordering (deeper-pass fix, 2026-12-01): the map and the
   catalog sort at render time only; the synced state arrays keep
   their canonical order untouched. Milestones inside a world read
   as a timeline: done first, by Delivered date ascending (the
   state date is the sync's "MMM D, YYYY" display string; the sort
   is stable, so same-day milestones keep canonical order), done
   with no date after the dated ones in canonical order, then the
   current milestone, then the rest in canonical order. */
function journeyMilestoneStatus(m){ return m && m.status === 'done' ? 'done' : m && m.status === 'current' ? 'now' : 'todo'; }
function journeySortedMilestones(milestones){
  const dated = [], dateless = [], current = [], todo = [];
  (Array.isArray(milestones) ? milestones : []).forEach(m => {
    const s = journeyMilestoneStatus(m);
    if(s === 'done'){
      const t = m && m.date ? Date.parse(m.date) : NaN;
      if(Number.isNaN(t)) dateless.push(m); else dated.push({ m, t });
    }
    else if(s === 'now') current.push(m);
    else todo.push(m);
  });
  dated.sort((a, b) => a.t - b.t);
  return [...dated.map(d => d.m), ...dateless, ...current, ...todo];
}
function journeyInitials(){
  const name = String((DATA.client && (DATA.client.owner_name || DATA.client.client_name)) || '').trim();
  const words = name.split(/\s+/).filter(Boolean);
  if(!words.length) return 'You';
  return words.slice(0, 2).map(w => w.charAt(0).toUpperCase()).join('');
}
function journeyMilestoneHtml(m, phaseState){
  const status = m && m.status === 'done' ? 'done' : m && m.status === 'current' ? 'now' : 'todo';
  /* The milestone's own state decides its label (fix pass,
     2026-11-29): a done milestone reads as done in any phase, with
     its Delivered date when it has one and no word when it does
     not (the Access granted presentation); a current milestone
     reads In progress wherever it sits. Only an unfinished
     milestone borrows the phase wording: Up next in the current
     phase, Ahead in an ahead one (the phase word was Locked until
     the 2026-12-01 deeper-pass fix renamed the label: ahead
     phases' screens are open and usable, so Locked misled).
     Before the fix pass a done milestone inside a locked phase
     (First lead worked, in Growth) inherited the phase label and
     was mislabeled with it even though its badge was already
     earned. */
  /* Estimated dates and held milestones (Hayden, 2026-12-03): a
     date the sync marked estimated renders with an "est." suffix
     so it never reads as a recorded delivery date; a milestone
     the sync marked held reads On hold ahead of every other
     label, including a date it may also carry. */
  const when = m && m.held ? 'On hold' : m && m.date ? String(m.date) + (m.date_estimated ? ' est.' : '') : status === 'done' ? '' : status === 'now' ? 'In progress' : phaseState === 'current' ? 'Up next' : phaseState === 'locked' ? 'Ahead' : '';
  return `<div class="journey-mile ${status}"><span class="journey-mile-title"><span class="journey-dot"></span>${esc(m ? m.title : '')}</span>${when ? `<span class="journey-when">${esc(when)}</span>` : ''}</div>`;
}
function journeyWorldHtml(entry, index){
  const p = entry.phase;
  const acc = PHASE_ACCENTS[p.key] || '#f0c979';
  /* Ahead worlds pin their medallion to the left (deeper-pass fix,
     2026-12-01): the serpentine alternation put Growth's lock
     medallion on the left and Support's on the right, so the two
     ahead medallions disagreed with each other. Across the six
     worlds the sides tie (three left, three right), so the tie
     breaks left, matching Growth; done and current worlds keep
     alternating. The road is measured from the rendered
     medallions, so it follows the pinned side on its own. The
     dimmed medallion treatment for ahead worlds is unchanged. */
  const side = entry.state === 'locked' ? 'left' : index % 2 === 0 ? 'left' : 'right';
  const stateLabel = entry.state === 'done' ? 'Complete' : entry.state === 'current' ? 'In progress' : 'Ahead';
  const medalIcon = entry.state === 'done' ? 'check' : entry.state === 'current' ? 'flag' : 'lock';
  const navByScreen = {};
  (DATA.navigation || []).forEach(n => { navByScreen[n.screen] = n; });
  const chips = (p.screens || []).filter(s => navByScreen[s]).map(s => `<button type="button" class="journey-chip" data-screen="${esc(s)}">${esc(navByScreen[s].label)}</button>`).join('');
  const here = entry.state === 'current' ? `<div class="journey-here"><div class="journey-avatar">${esc(journeyInitials())}</div><div class="journey-here-tag">You are here</div></div>` : '';
  return `<div class="journey-world ${side} ${entry.state}" style="--acc:${acc}" data-journey-phase="${esc(p.key)}"><div class="journey-medal-wrap">${here}<div class="journey-medal">${journeyIcon(medalIcon)}</div></div><div class="journey-card"><div class="journey-card-head"><span class="journey-name">${esc(p.label)}</span><span class="journey-state">${stateLabel}</span></div><p class="journey-expect">${esc(p.expect)}</p><div class="journey-miles">${journeySortedMilestones(entry.milestones).map(m => journeyMilestoneHtml(m, entry.state)).join('')}</div><div class="journey-chips">${chips}</div></div></div>`;
}
/* ------------------------------------------------------------------
   Journey Remodel (2026-12-04, plan/JOURNEY-REMODEL-DESIGN.md):
   schema 1.3 states carry the journey as per-service TRACKS (the
   union of the client's package), a state-based White Label Bonus
   track, and the Help Desk adjunct. Rendering is dual-shape: a
   state whose journey is the legacy phase array renders exactly
   as before through the functions above; a 1.3 state renders
   through the functions below. Design section 2's rules bind the
   1.3 path: the dashboard hero is the client's single next step
   with its one primary action; one compact world row per track
   with its own fraction; a track world shows only that track's
   steps in SOP order; the Help Desk adjunct is a chip at the end
   of the worlds whose SOP path carries one, never a step and
   never in a fraction; the White Label world is state-based, not
   fraction-based. CREDIT RULE (design 5.3): journey steps carry
   credits "never"; a journey booking action renders a plain
   Calendly link and has no route to the Help Desk ledger. The
   only exception is the D13 per-tenant, per-track override in
   client.journey_call_charges, set by HaydenWorks alone: when it
   is set for a track, that track's call steps book through the
   Help Desk with the charge named before booking. */
const HUB_TRACKS = [
  { key: 'onboarding', label: 'Onboarding', accent: '#6cb4f5', expect: 'We collect your logins, brand materials, and goals, and set up your private workspace.', screens: ['documents'] },
  { key: 'branding', label: 'Branding', accent: '#b18cff', expect: 'Your logo, colors, and concepts are created and refined here until they are unmistakably yours.', screens: ['brand_assets', 'brand_concepts'] },
  { key: 'webdev', label: 'Web Dev', accent: '#37c8b4', expect: 'Your site is designed and built, then sent to you for review before anything goes live.', screens: ['website'] },
  { key: 'hqbuild', label: 'HQ Build', accent: '#f0c979', expect: 'Your Opportunity HQ is built, calibrated, and switched on, then your first leads are worked with you.', screens: ['opportunity_hq', 'opportunity_board'] },
  { key: 'aiengine', label: 'AI Engine', accent: '#7ed07e', expect: 'Your AI Engine is designed, built, tested, and handed off, working your market while you sleep.', screens: [] },
  { key: 'smbuild', label: 'SM Build', accent: '#f58fb0', expect: 'Your social engine is built from a content blueprint and handed off with a strategy.', screens: [] },
  { key: 'white_label', label: 'White Label Bonus', accent: '#f0c979', expect: 'Capital partner routes under your own brand, worked at your pace through the Circuit.', screens: ['circuit'] },
];
/* Help Desk adjunct (removed, fleet GUI ruling 2026-12-15): the
   journey view used to close the Onboarding, Web Dev, AI Engine,
   and SM Build worlds with a Help Desk adjunct block (orientation
   and first-session status) and an Open Help Desk door. The Help
   Desk now lives permanently in the Help button (the Concierge
   popup), so the journey renders no adjunct and no Help Desk
   door. The served helpdesk_adjunct data still arrives with the
   tenant state; it seeds nothing here now. The Help Desk screen
   itself is unchanged. */
function isJourneyV13(){ return !!(DATA.journey && !Array.isArray(DATA.journey) && Array.isArray(DATA.journey.tracks)); }
function hubTrackByKey(key){ return HUB_TRACKS.find(t => t.key === key) || null; }
function journeyCallCharged(trackKey){
  const charges = (DATA.client && DATA.client.journey_call_charges) || {};
  const v = charges[trackKey];
  return v === true || !!(v && typeof v === 'object' && (v.charged === true || v.enabled === true));
}
function journeyTrackEntries(){
  const byKey = {};
  (Array.isArray(DATA.journey && DATA.journey.tracks) ? DATA.journey.tracks : []).forEach(t => { if(t && t.track) byKey[t.track] = t; });
  const entries = [];
  for(const def of HUB_TRACKS){
    const raw = byKey[def.key];
    if(!raw) continue;
    const steps = Array.isArray(raw.steps) ? raw.steps : [];
    entries.push({ track: def, raw, steps, done: steps.filter(s => s && s.status === 'done').length, total: steps.length, trackStatus: raw.status || null, state: 'locked' });
  }
  const service = entries.filter(e => e.track.key !== 'white_label');
  const active = service.find(e => e.steps.some(s => s && s.status === 'current'))
    || service.find(e => e.trackStatus === 'in_progress')
    || service.find(e => e.trackStatus !== 'complete');
  for(const e of entries){
    if(e.track.key === 'white_label'){
      e.state = ['circuit_active', 'awaiting_links', 'post_in_progress', 'routes_live'].includes(e.trackStatus) ? 'current' : 'locked';
    } else if(e.trackStatus === 'complete') e.state = 'done';
    else e.state = e === active ? 'current' : 'locked';
  }
  return entries;
}
function journeyNextStep(entries){
  const active = (entries || journeyTrackEntries()).find(e => e.track.key !== 'white_label' && e.state === 'current');
  if(!active) return null;
  const step = active.steps.find(s => s && s.status === 'current') || active.steps.find(s => s && s.status !== 'done');
  return step ? { entry: active, step } : null;
}
/* Header journey progress (Hayden, 2026-12-04): the header
   figure is computed from the served journey itself, done steps
   over total steps across the client's tracks, so it can never
   disagree with the map below it. The legacy
   current_state.overall_progress field is NOT read: the remodel
   orphaned it (it read 0% for migrated tenants whose journeys
   were well advanced). A step counts when its status is "done";
   a track with zero steps (the state-based White Label world)
   contributes nothing. Legacy phase-array states count their
   milestones the same way. */
function journeyProgress(){
  let done = 0, total = 0;
  if(isJourneyV13()){
    (DATA.journey.tracks || []).forEach(t => {
      const steps = Array.isArray(t && t.steps) ? t.steps : [];
      total += steps.length;
      done += steps.filter(s => s && s.status === 'done').length;
    });
  } else {
    (Array.isArray(DATA.journey) ? DATA.journey : []).forEach(j => {
      const ms = Array.isArray(j && j.milestones) ? j.milestones : [];
      total += ms.length;
      done += ms.filter(m => m && m.status === 'done').length;
    });
  }
  return total ? Math.round((done / total) * 100) : 0;
}
function journeyStepVideoHtml(step){
  /* RENDER RULE (design section 6, D10): a slot with no delivered
     video renders NOTHING. No placeholder, no "coming soon". A
     delivered video is data on the step ({ title, url,
     delivered_at }); only then does the Watch line exist. */
  const v = step && step.video;
  if(!v || typeof v !== 'object' || !v.url) return '';
  return `<div class="journey-step-video"><a href="${esc(v.url)}" target="_blank" rel="noopener noreferrer">Watch: ${esc(v.title || 'Video')}</a></div>`;
}
function journeyStepActionHtml(step, trackKey){
  if(!step || step.status === 'done' || step.held) return '';
  if(step.calendly){
    if(journeyCallCharged(trackKey)){
      /* D13 override: this track's calls book through the Help
         Desk session mechanics, and the charge is named to the
         client BEFORE booking, never discovered after. */
      return `<div class="journey-step-action"><button type="button" class="btn small" data-screen="helpdesk">Book through the Help Desk</button><span class="journey-cal-note">${esc(step.calendly.name)} · ${step.calendly.minutes} min · Under your plan's journey-call setting, this call books through the Help Desk and uses Help Desk credits</span></div>`;
    }
    return `<div class="journey-step-action"><a class="btn small" href="${esc(step.calendly.url)}" target="_blank" rel="noopener noreferrer">Book the call</a><span class="journey-cal-note">${esc(step.calendly.name)} · ${step.calendly.minutes} min · Included with your package, never charged to Help Desk credits</span></div>`;
  }
  if(step.key === 'branding.concept_batches' || step.key === 'branding.logo_approved'){
    return `<div class="journey-step-action"><button type="button" class="btn small ghost" data-screen="brand_concepts">Review the concepts</button></div>`;
  }
  if(step.key === 'branding.brand_kit_delivered'){
    return `<div class="journey-step-action"><button type="button" class="btn small ghost" data-screen="brand_assets">View your brand kit</button></div>`;
  }
  if(step.key === 'onboarding.intake_materials'){
    return `<div class="journey-step-action"><button type="button" class="btn small ghost" data-screen="documents">Open your documents</button></div>`;
  }
  return '';
}
function journeyStepHtml(step, entry){
  const status = step && step.status === 'done' ? 'done' : step && step.status === 'current' ? 'now' : 'todo';
  const when = step && step.held ? 'On hold' : step && step.date ? String(step.date) + (step.date_estimated ? ' est.' : '') : status === 'done' ? '' : status === 'now' ? 'In progress' : entry.state === 'current' ? 'Up next' : 'Ahead';
  /* Admin per-step widget (2026-12-06, plan/ADMIN-JOURNEY-EDIT-
     DESIGN.md Parts A/B/C): in the Full journey view only (the
     Limited hero carries no admin actions in v1, D-A3), an admin
     sees the step's admin markers and the expanded guide widget
     with the step actions; the step's own title row is the
     Guide toggle (Hayden, 2026-12-06 live review). Clients
     never see any of it: their served state carries no
     annotations and the gate below is admin-only. */
  const admin = journeyViewMode === 'full' ? stepAdminStepHtml(`hub:${entry.track.key}`, hubActiveTenant, step, entry.track.key) : '';
  const guideAttrs = journeyViewMode === 'full' ? stepGuideAttrs(`hub:${entry.track.key}`, hubActiveTenant, step && step.key) : '';
  return `<div class="journey-mile ${status}${guideAttrs ? ' step-guide-title' : ''}"${guideAttrs}><span class="journey-mile-title"><span class="journey-dot"></span>${esc(step ? step.title : '')}${stepGuideChevron(guideAttrs)}</span>${when ? `<span class="journey-when">${esc(when)}</span>` : ''}</div>${journeyStepVideoHtml(step)}${journeyStepActionHtml(step, entry.track.key)}${admin}`;
}
/* journeyAdjunctHtml removed with the adjunct (fleet GUI ruling
   2026-12-15; see the note at the HUB_TRACKS block). The adjunct's
   video chip went with it: it was a door rendered inside the
   adjunct block, and the Help Desk screen keeps its own video
   slot in the served state. */
function whiteLabelUnmetGatesShell(){
  const g = (DATA.white_label && DATA.white_label.gates) || {};
  const unmet = [];
  if(g.payment_standing !== 'paid_in_full' && g.payment_standing !== 'plan_current') unmet.push('payment');
  if(g.website_standing !== 'hw_site_in_launch_or_live' && g.website_standing !== 'external_site_obtained') unmet.push('website');
  return unmet;
}
function circuitCatalogPartners(){ return (CONFIG.circuit && Array.isArray(CONFIG.circuit.partners)) ? CONFIG.circuit.partners : []; }
function circuitInstance(partnerId){
  const wl = DATA.white_label || {};
  const pathways = wl.pathways && typeof wl.pathways === 'object' ? wl.pathways : {};
  return pathways[partnerId] || null;
}
function circuitNextSuggested(){
  /* The next partner to work, in the flow's own order (WLC flow,
     2026-12-04): the first partner in catalog order that is
     neither applied nor skipped and not already approved or
     live; when every partner is decided, the earliest skipped
     partner, whose revisit is still ahead. */
  for(const p of circuitCatalogPartners()){
    const inst = circuitInstance(p.id);
    if(!inst || inst.status === 'not_started') return p;
  }
  for(const p of circuitCatalogPartners()){
    const inst = circuitInstance(p.id);
    if(inst && inst.status === 'skipped') return p;
  }
  return null;
}
function journeyWhiteLabelBodyHtml(entry){
  const wl = DATA.white_label || {};
  const pathways = wl.pathways && typeof wl.pathways === 'object' ? Object.values(wl.pathways) : [];
  const count = (s) => pathways.filter(p => p && p.status === s).length;
  const counts = `${count('applied')} applied · ${count('approved')} approved · ${count('link_live')} live`;
  const eligible = !!(wl.gates && wl.gates.bonus_in_package === true && wl.gates.approved === true);
  let line = '';
  if(entry.trackStatus === 'not_eligible') line = 'Your White Label Bonus is not active yet. HaydenWorks confirms eligibility here first.';
  else if(entry.trackStatus === 'gathering_site') line = 'First, your website: HaydenWorks obtains or connects the site your partner links will live on. The Circuit opens right after.';
  else if(entry.trackStatus === 'gates_unmet') line = 'One gate is still open before the Circuit starts. Open the Circuit to see exactly what unblocks it.';
  else if(entry.trackStatus === 'circuit_active') line = `The Circuit is open. ${counts}.`;
  else if(entry.trackStatus === 'awaiting_links') line = `Approvals are coming in. ${counts}. Add each approval link in the Circuit as it arrives.`;
  else if(entry.trackStatus === 'post_in_progress') line = `HaydenWorks is wiring your submitted links into your site. ${counts}.`;
  else if(entry.trackStatus === 'routes_live') line = `${count('link_live')} route${count('link_live') === 1 ? '' : 's'} live under your brand. ${counts}.`;
  const next = ['circuit_active', 'awaiting_links'].includes(entry.trackStatus) ? circuitNextSuggested() : null;
  const chip = eligible && entry.trackStatus !== 'not_eligible'
    ? `<div class="journey-chips"><button type="button" class="journey-chip" data-screen="circuit">Open the Circuit</button></div>` : '';
  /* The White Label track-level guide (design C5): no steps, so
     no Part A/B actions; the track name in the card head is the
     Guide toggle and expands the track's SOP and completion
     checklist for an admin. */
  const guide = journeyViewMode === 'full' ? whiteLabelGuideHtml() : '';
  return `<p class="journey-expect">${esc(line)}</p>${next ? `<p class="journey-expect">Next suggested partner: ${esc(next.name)}</p>` : ''}${chip}${guide}`;
}
/* The White Label guide's toggle control is the track name in
   the world card head (Hayden, 2026-12-06 live review, same
   rule as the step rows): whiteLabelGuideAttrs returns the
   attribute string the card head carries when the guide may be
   expanded, else ''. The guide has no override line item: its
   state is derived, never set by hand. */
function whiteLabelGuideAttrs(){
  if(journeyViewMode !== 'full') return '';
  if(!journeyStepCanAct(hubActiveTenant)) return '';
  if(!(hubStepGuide && hubStepGuide.whiteLabel)) return '';
  const open = stepGuideExpanded.get('hub:white_label') === 'white_label';
  return ` data-step-guide="1" data-guide-container="hub:white_label" data-guide-step="white_label" role="button" tabindex="0" aria-expanded="${open ? 'true' : 'false'}"`;
}
function whiteLabelGuideHtml(){
  if(!journeyStepCanAct(hubActiveTenant)) return '';
  const g = hubStepGuide && hubStepGuide.whiteLabel;
  if(!g) return '';
  if(stepGuideExpanded.get('hub:white_label') !== 'white_label') return '';
  const items = Array.isArray(g.complete)
    ? g.complete.filter(i => typeof i === 'string' && i.trim())
    : (g.checks ? [g.checks] : []);
  return `<div class="step-guide"><div class="step-guide-block"><h4>Our SOP</h4><p>${esc(g.sop)}</p></div><div class="step-guide-block"><h4>How to complete</h4>${stepGuideListHtml(items)}</div></div>`;
}
/* Completed-group collapse (Hayden, 2026-12-06): in the hub's
   Full journey view and in the admin Board timeline, a track's
   or column's completed steps form a group under a "Completed
   · N" toggle; collapsing hides the done rows in that group
   only. The choice is page memory only (the session), keyed
   per track (hub:<track key>) or per column (board:<tenant>):
   the same keys the step guide uses for its containers, so
   collapsing a group also closes a guide expanded on one of
   its steps, and the step stays closed when the group expands
   again. The toggle is a plain view control over rows already
   on screen: it carries no admin data and renders the same for
   a client viewing their own journey. Limited view never
   renders it (the Limited list carries no completed group).
   DEFAULTS (Hayden, 2026-12-06 evening live review): in ADMIN
   view a group starts COLLAPSED. That is every Board group
   (the overview is an admin-only surface) and every hub group
   while the viewer holds an admin membership on the open hub
   (journeyStepCanAct). A client session keeps the expanded
   start both surfaces originally shipped with. A manual
   toggle in the session always wins over the default: the
   two sets below record the explicit choices (an explicit
   collapse, an explicit expansion), and isCompletedCollapsed
   consults them before the default. */
const completedCollapsedGroups = new Set();
const completedExpandedGroups = new Set();
function completedDefaultCollapsed(group){
  if(group.startsWith('board:')) return true;
  if(group.startsWith('hub:')) return journeyStepCanAct(hubActiveTenant);
  return false;
}
function isCompletedCollapsed(group){
  if(completedExpandedGroups.has(group)) return false;
  if(completedCollapsedGroups.has(group)) return true;
  return completedDefaultCollapsed(group);
}
function getCompletedCollapsedGroups(){ return [...completedCollapsedGroups]; }
function getCompletedExpandedGroups(){ return [...completedExpandedGroups]; }
function completedToggleHtml(group, count){
  const open = !isCompletedCollapsed(group);
  return `<button type="button" class="completed-toggle" data-completed-toggle="${esc(group)}" aria-expanded="${open ? 'true' : 'false'}">Completed · ${count}<span class="completed-chevron" aria-hidden="true">▾</span></button>`;
}
function completedGroupDoneKeys(group){
  if(group.startsWith('board:')){
    const entry = (Array.isArray(hubOverviewEntries) ? hubOverviewEntries : []).find(e => e.tenant === group.slice(6));
    return entry ? boardHistorySteps(entry).map(s => s.key) : [];
  }
  if(group.startsWith('hub:')){
    const entry = journeyTrackEntries().find(e => `hub:${e.track.key}` === group);
    return entry ? entry.steps.filter(s => s && s.status === 'done').map(s => s.key) : [];
  }
  return [];
}
function toggleCompletedGroup(group){
  if(!group) return;
  /* The toggle flips the EFFECTIVE state (default included)
     and records the outcome as the session's explicit choice,
     so the viewer's pick wins over the default from here on. */
  const collapse = !isCompletedCollapsed(group);
  completedCollapsedGroups.delete(group);
  completedExpandedGroups.delete(group);
  if(collapse){
    completedCollapsedGroups.add(group);
    /* Collapsing the group collapses any step widget open
       inside it: the guide expansion (and an admin form riding
       it) belongs to a row that is leaving the screen, so it
       closes rather than reopening itself when the group
       expands again. */
    const doneKeys = completedGroupDoneKeys(group);
    if(stepGuideExpanded.get(group) && doneKeys.includes(stepGuideExpanded.get(group))) stepGuideExpanded.delete(group);
    if(stepGuideForm && stepGuideForm.container === group && doneKeys.includes(stepGuideForm.step)){ stepGuideForm = null; stepAdminStateName = 'ready'; }
  } else {
    completedExpandedGroups.add(group);
  }
  if(group.startsWith('board:')) renderFocus('admin-overview', activeSceneId());
  else renderJourney();
}
function journeyTrackStepsHtml(entry){
  /* Full view only: the track's done steps sit behind the
     Completed toggle, placed at the first done step's own
     position in the list, so the visible order of the open
     steps never changes and, with the group expanded, every
     step renders in SOP order exactly as before. Collapsing
     skips the done rows (a guide open on one was already
     closed by toggleCompletedGroup). Tracks with no done
     step, and the Limited view, render the plain list. */
  const steps = Array.isArray(entry.steps) ? entry.steps : [];
  const doneCount = steps.filter(s => s && s.status === 'done').length;
  if(journeyViewMode !== 'full' || !doneCount) return steps.map(s => journeyStepHtml(s, entry)).join('');
  const group = `hub:${entry.track.key}`;
  const collapsed = isCompletedCollapsed(group);
  const parts = [];
  let togglePlaced = false;
  for(const s of steps){
    const isDone = !!(s && s.status === 'done');
    if(isDone && !togglePlaced){ parts.push(completedToggleHtml(group, doneCount)); togglePlaced = true; }
    if(isDone && collapsed) continue;
    parts.push(journeyStepHtml(s, entry));
  }
  return parts.join('');
}
function journeyTrackWorldHtml(entry, index){
  const def = entry.track;
  const side = entry.state === 'locked' ? 'left' : index % 2 === 0 ? 'left' : 'right';
  const medalIcon = entry.state === 'done' ? 'check' : entry.state === 'current' ? 'flag' : 'lock';
  const here = entry.state === 'current' && def.key !== 'white_label' ? `<div class="journey-here"><div class="journey-avatar">${esc(journeyInitials())}</div><div class="journey-here-tag">You are here</div></div>` : '';
  if(def.key === 'white_label'){
    const stateLabel = { not_eligible: 'Not active', gates_unmet: 'Gate open', gathering_site: 'Getting your website', circuit_active: 'Open', awaiting_links: 'Collecting links', post_in_progress: 'Wiring in progress', routes_live: 'Routes live' }[entry.trackStatus] || 'Not active';
    const wlGuideAttrs = whiteLabelGuideAttrs();
    return `<div class="journey-world ${side} ${entry.state}" style="--acc:${def.accent}" data-journey-track="white_label"><div class="journey-medal-wrap">${here}<div class="journey-medal">${journeyIcon('link')}</div></div><div class="journey-card"><div class="journey-card-head${wlGuideAttrs ? ' step-guide-title' : ''}"${wlGuideAttrs}><span class="journey-name">${esc(def.label)}${stepGuideChevron(wlGuideAttrs)}</span><span class="journey-state">${esc(stateLabel)}</span></div>${journeyWhiteLabelBodyHtml(entry)}</div></div>`;
  }
  const stateLabel = entry.state === 'done' ? 'Complete' : entry.state === 'current' ? 'In progress' : 'Ahead';
  const navByScreen = {};
  (DATA.navigation || []).forEach(n => { navByScreen[n.screen] = n; });
  const chips = (def.screens || []).filter(s => navByScreen[s]).map(s => `<button type="button" class="journey-chip" data-screen="${esc(s)}">${esc(navByScreen[s].label)}</button>`).join('');
  return `<div class="journey-world ${side} ${entry.state}" style="--acc:${def.accent}" data-journey-track="${esc(def.key)}"><div class="journey-medal-wrap">${here}<div class="journey-medal">${journeyIcon(medalIcon)}</div></div><div class="journey-card"><div class="journey-card-head"><span class="journey-name">${esc(def.label)}</span><span class="journey-state">${stateLabel} · ${entry.done} of ${entry.total}</span></div><p class="journey-expect">${esc(def.expect)}</p><div class="journey-miles">${journeyTrackStepsHtml(entry)}</div><div class="journey-chips">${chips}</div></div></div>`;
}
function journeyHeroHtml(entries){
  const next = journeyNextStep(entries);
  if(!next){
    const anyOpen = (entries || []).some(e => e.track.key !== 'white_label' && e.state !== 'done');
    if(!anyOpen && (entries || []).length) return `<div class="journey-hero done"><div class="journey-hero-kicker">Your journey</div><div class="journey-hero-title">Every step in your tracks is complete</div><p class="journey-hero-sub">Your worlds below hold the full record.</p></div>`;
    return '';
  }
  const { entry, step } = next;
  return `<div class="journey-hero"><div class="journey-hero-kicker">Your next step · ${esc(entry.track.label)}</div><div class="journey-hero-title">${esc(step.title)}</div><p class="journey-hero-sub">${entry.done} of ${entry.total} steps done in ${esc(entry.track.label)}.${step.held ? ' This step is on hold right now.' : ''}</p>${journeyStepVideoHtml(step)}${journeyStepActionHtml(step, entry.track.key)}</div>`;
}
/* Journey view modes (Hayden, 2026-12-04, plan/JOURNEY-REMODEL-
   DESIGN.md JOURNEY VIEW MODES): the Journey display carries a
   View dropdown (Canonical UI Standard 2: multi-option selectors
   are dropdowns), Limited or Full. Limited is the DEFAULT at
   sign-in and shows the hero plus only the current phase; Full
   renders the whole map exactly as it rendered before the modes
   existed. The choice lives in page memory only (shell session
   behavior, no server state) and the selector governs the track
   list alone: Achievements and the Circuit screen render
   identically in both modes. */
let journeyViewMode = 'limited';
function getJourneyViewMode(){ return journeyViewMode; }
function setJourneyViewMode(mode){
  journeyViewMode = mode === 'full' ? 'full' : 'limited';
  renderJourney();
  updateFloatNavVisibility();
}
function journeyViewSelectorHtml(){
  return `<div class="journey-viewbar"><label class="journey-view-label" for="journeyViewSelect">View</label><select id="journeyViewSelect" class="journey-view-select" data-journey-view-select aria-label="Journey view"><option value="limited"${journeyViewMode === 'limited' ? ' selected' : ''}>Limited</option><option value="full"${journeyViewMode === 'full' ? ' selected' : ''}>Full</option></select></div>`;
}
function journeyLimitedEntries(entries){
  /* The current phase is the hero's own track: journeyNextStep
     picks it, so the Limited list and the hero can never
     disagree. When no next step exists the fallbacks mirror the
     hero's own cases: the current track if one is marked, else
     the final track when every track is complete (the hero then
     reads journey-complete), else the first unfinished track.
     The White Label world is state-based, carries no steps, and
     is the Circuit's only door on the map, so it stays visible
     in both modes alongside the current phase. */
  const next = journeyNextStep(entries);
  let current = next ? next.entry : null;
  if(!current){
    const service = entries.filter(e => e.track.key !== 'white_label');
    current = service.find(e => e.state === 'current')
      || (service.length && service.every(e => e.state === 'done') ? service[service.length - 1] : null)
      || service.find(e => e.state !== 'done')
      || null;
  }
  return entries.filter(e => e === current || e.track.key === 'white_label');
}
function journeyShownEntries(entries){
  return journeyViewMode === 'full' ? entries : journeyLimitedEntries(entries);
}
function bindJourneyViewSelect(){
  const sel = typeof document.querySelector === 'function' ? document.querySelector('[data-journey-view-select]') : null;
  if(!sel || sel.dataset.hubBound) return;
  sel.dataset.hubBound = '1';
  sel.addEventListener('change', () => setJourneyViewMode(sel.value));
}
function journeyAchievements(){ return Array.isArray(DATA.achievements) ? DATA.achievements : []; }
/* Catalog ordering (deeper-pass fix, 2026-12-01): badges group by
   phase in journey order; inside a phase the phase badge leads,
   then the milestone badges in the same milestone order the world
   cards use (journeySortedMilestones). The two maps mirror the
   sync's derivation tables (tools/notion-journey-sync.mjs
   PHASE_BADGES and MILESTONE_BADGES): they are how the shell knows
   which badge is a phase badge and which milestone a badge
   mirrors, without changing the synced catalog's own order in the
   state data. Badges the maps do not know keep their relative
   order at the end of their phase group; badges with an unknown
   phase go last, in state order. */
const JOURNEY_PHASE_BADGES = { 'First Steps': 'onboarding', 'Brand Forged': 'brand', 'Site Live': 'website', 'Launched': 'launch', 'Growth Engine': 'growth', 'Fully Supported': 'support' };
const JOURNEY_MILESTONE_BADGES = { 'Kickoff Held': 'Kickoff call held', 'Intake Complete': 'Intake complete', 'Access Granted': 'Access granted', 'Brand Kit Delivered': 'Brand kit delivered', 'Domain Connected': 'Domain connected', 'Opportunity HQ Live': 'Opportunity HQ live', 'Hub Unlocked': 'Client Hub live', 'First Lead In': 'First lead in', 'Hand-Off Complete': 'Hand-off session', 'First Lead Worked': 'First lead worked', '25 Leads Reviewed': '25 leads reviewed' };
const JOURNEY_TRACK_BADGE_GROUPS = [
  { key: 'onboarding', label: 'Onboarding', accent: '#6cb4f5' },
  { key: 'branding', label: 'Branding', accent: '#b18cff' },
  { key: 'webdev', label: 'Web Dev', accent: '#37c8b4' },
  { key: 'hqbuild', label: 'HQ Build', accent: '#f0c979' },
  { key: 'aiengine', label: 'AI Engine', accent: '#7ed07e' },
  { key: 'smbuild', label: 'SM Build', accent: '#f58fb0' },
  { key: 'helpdesk', label: 'Help Desk', accent: '#f58fb0' },
  { key: 'white_label', label: 'White Label Bonus', accent: '#f0c979' },
];
function journeySortedAchievements(){
  if(isJourneyV13()){
    /* 1.3 catalog ordering: badges group by track in track order;
       inside a group the state order stands, which is the sync's
       catalog order (track badge first, then its step badges in
       SOP order). Frozen badges keep their verbatim records; the
       sort moves nothing but position. */
    const groupIndex = (a) => {
      const i = JOURNEY_TRACK_BADGE_GROUPS.findIndex(g => g.key === (a && a.track));
      return i < 0 ? Number.MAX_SAFE_INTEGER : i;
    };
    return journeyAchievements().map((a, i) => ({ a, i })).sort((x, y) => (groupIndex(x.a) - groupIndex(y.a)) || (x.i - y.i)).map(o => o.a);
  }
  const phases = journeyPhases();
  const orderByPhase = {};
  journeyEntries().forEach(e => { orderByPhase[e.phase.key] = journeySortedMilestones(e.milestones).map(m => String((m && m.title) || '').trim().toLowerCase()); });
  const rank = (a) => {
    const key = journeyPhaseKey(a && a.phase);
    const pi = key ? phases.findIndex(p => p.key === key) : -1;
    if(pi < 0 || !a) return [Number.MAX_SAFE_INTEGER, 2, 0];
    if(JOURNEY_PHASE_BADGES[a.name] === key) return [pi, 0, 0];
    const mt = JOURNEY_MILESTONE_BADGES[a.name];
    if(mt){ const mi = (orderByPhase[key] || []).indexOf(mt.trim().toLowerCase()); return [pi, 1, mi < 0 ? Number.MAX_SAFE_INTEGER : mi]; }
    return [pi, 2, 0];
  };
  return journeyAchievements().map((a, i) => ({ a, i, r: rank(a) })).sort((x, y) => (x.r[0] - y.r[0]) || (x.r[1] - y.r[1]) || (x.r[2] - y.r[2]) || (x.i - y.i)).map(o => o.a);
}
/* Verdict-first home line (RES-0001 Phase 3, 2026-12-12): one
   composed line above the journey hero: what is in motion, what
   is waiting on the client, what completed most recently. Every
   clause traces to a served field: the in-motion clause is the
   hero's own next step; the waiting clause exists only for a
   step whose own action surface belongs to the client (a call to
   book, concepts to review, a kit or documents to open, exactly
   the steps journeyStepActionHtml renders an action for); the
   latest clause is the done step with the newest served date. A
   source that is missing contributes nothing, and no clause is
   ever inferred: no composite score, no guessed state. The demo
   composes the same line from its fictional state. */
function journeyVerdictClauses(){
  const clauses = [];
  if(isJourneyV13()){
    const entries = journeyTrackEntries();
    const next = journeyNextStep(entries);
    let waiting = null;
    for(const e of entries){
      if(e.track.key === 'white_label') continue;
      for(const st of e.steps){
        if(st && st.status !== 'done' && journeyStepActionHtml(st, e.track.key)){
          if(!waiting || st.status === 'current') waiting = { entry: e, step: st };
          if(waiting && waiting.step.status === 'current') break;
        }
      }
      if(waiting && waiting.step.status === 'current') break;
    }
    if(waiting) clauses.push({ kind: 'waiting', label: 'Waiting on you', text: `${waiting.step.title} (${waiting.entry.track.label})` });
    if(next && (!waiting || next.step !== waiting.step)) clauses.push({ kind: 'now', label: 'In motion', text: `${next.step.title} (${next.entry.track.label})` });
    let latest = null;
    for(const e of entries){
      for(const st of e.steps){
        if(st && st.status === 'done' && st.date){
          const t = Date.parse(st.date);
          if(Number.isFinite(t) && (!latest || t > latest.t)) latest = { t, title: st.title, date: st.date };
        }
      }
    }
    if(latest) clauses.push({ kind: 'latest', label: 'Most recently completed', text: `${latest.title} (${notifDateLabel(latest.date)})` });
    return clauses;
  }
  const entries = journeyEntries();
  let latest = null;
  for(const e of entries){
    for(const m of (e.milestones || [])){
      if(m && m.status === 'done' && m.date){
        const t = Date.parse(m.date);
        if(Number.isFinite(t) && (!latest || t > latest.t)) latest = { t, title: m.title, date: m.date };
      }
    }
  }
  if(latest) clauses.push({ kind: 'latest', label: 'Most recently completed', text: `${latest.title} (${notifDateLabel(latest.date)})` });
  return clauses;
}
function journeyVerdictHtml(){
  const clauses = journeyVerdictClauses();
  if(!clauses.length) return '';
  return `<p class="home-verdict" data-home-verdict>${clauses.map(c => `<strong>${esc(c.label)}:</strong> ${esc(c.text)}`).join(' · ')}</p>`;
}
/* Journey freshness (RES-0001 Phase 3): the as-of line under the
   verdict, computed from the served state's own timestamps: the
   state's generated_at when it parses, else the newest step or
   milestone date it carries. The cadence named is the honest one
   (the journey convergence runs hourly). A payload with no
   usable timestamp shows no line rather than a fabricated one. */
function journeyFreshnessText(){
  let t = DATA && DATA.generated_at ? Date.parse(DATA.generated_at) : NaN;
  if(!Number.isFinite(t)){
    const dates = [];
    if(isJourneyV13()){
      for(const e of journeyTrackEntries()) for(const st of e.steps) if(st && st.date) dates.push(st.date);
    } else {
      for(const e of journeyEntries()) for(const m of (e.milestones || [])) if(m && m.date) dates.push(m.date);
    }
    for(const d of dates){ const p = Date.parse(d); if(Number.isFinite(p) && (!Number.isFinite(t) || p > t)) t = p; }
  }
  if(!Number.isFinite(t)) return '';
  return `Journey status as of ${notifDateLabel(new Date(t).toISOString())} · Updates hourly`;
}
function journeyFreshnessHtml(){
  const text = journeyFreshnessText();
  return text ? `<p class="home-freshness" data-journey-freshness>${esc(text)}</p>` : '';
}
/* Working-surface home (RES-0020 application map, Client Hub
   section; Standard 13 adoption, 2026-12-14): the hub home opens
   on the client's working surface, not a menu of sections. The
   panel is the home's first block (its host sits above the
   status card in scene-menu) and composes only served state:
   the Opportunity Board's status from the served opportunities
   array (the same array the board screen and the constellation
   hero read, so the CLIENTOS-0022 live read lights this line up
   with no new fetch and no freshness claim of its own; the
   board's as-of line stays on the board screen), the rows for
   what is waiting on the client (an unpicked concept set, the
   unread notification count; a row whose count is zero is
   omitted, never shown as a zero), and the verdict and
   freshness lines, which moved here from the journey render so
   the in-motion story opens the hub too (moved, not duplicated:
   the journey render no longer carries them). A source that is
   missing contributes nothing and no row is ever inferred. */
function workingBoardStatus(){
  const items = (DATA && DATA.native_display && Array.isArray(DATA.native_display.opportunities)) ? DATA.native_display.opportunities : [];
  const counts = [];
  const seen = new Map();
  for(const o of items){
    const status = o && o.status ? String(o.status) : 'New';
    if(!seen.has(status)){ seen.set(status, counts.length); counts.push({ status, count: 0 }); }
    counts[seen.get(status)].count += 1;
  }
  return { total: items.length, counts };
}
function workingPanelHtml(){
  const board = workingBoardStatus();
  const boardLine = board.total
    ? `${board.total} record${board.total === 1 ? '' : 's'} · ${board.counts.map(c => `${esc(c.status)} ${c.count}`).join(' · ')}`
    : 'Your board is empty for now';
  const rows = [`<button type="button" class="work-row" data-screen="opportunity_board" data-working-board><span class="work-row-label">Opportunity Board</span><span class="work-row-line">${boardLine}</span></button>`];
  const conceptItems = (DATA && DATA.native_display && Array.isArray(DATA.native_display.concept_assets)) ? DATA.native_display.concept_assets : [];
  if(conceptItems.length && !activeConceptPick()){
    rows.push(`<button type="button" class="work-row" data-screen="brand_concepts" data-working-waiting="concepts"><span class="work-row-label">Waiting on you</span><span class="work-row-line">Choose your concept · ${conceptItems.length} to review</span></button>`);
  }
  if(hubNotifUnread > 0){
    rows.push(`<button type="button" class="work-row" data-open-notifications="1" data-working-waiting="notifications"><span class="work-row-label">Waiting on you</span><span class="work-row-line">${hubNotifUnread} unread update${hubNotifUnread === 1 ? '' : 's'}</span></button>`);
  }
  return `<section class="work-panel" data-working-panel>${rows.join('')}${journeyVerdictHtml()}${journeyFreshnessHtml()}</section>`;
}
function renderWorkingPanel(){
  const host = $('workingPanel');
  if(!host) return;
  host.innerHTML = workingPanelHtml();
  bindScreenButtons();
  bindDynamicActions();
}
function journeyTrophyHtml(){
  const list = journeyAchievements();
  const earned = list.filter(a => a && a.status === 'earned').length;
  return `<button type="button" class="journey-trophy" data-screen="achievements"><span class="journey-trophy-medal">${journeyIcon('trophy')}</span><span class="journey-trophy-name">Achievements</span><span class="journey-trophy-sub">${earned} of ${list.length} earned · Tap to open the catalog</span></button>`;
}
function renderJourney(){
  const host = $('journeyWorlds');
  if(!host) return;
  renderFloorCtrl();
  renderWorkingPanel();
  if(isJourneyV13()){
    const entries = journeyTrackEntries();
    host.innerHTML = journeyHeroHtml(entries) + journeyShownEntries(entries).map(journeyTrackWorldHtml).join('') + journeyTrophyHtml();
  } else {
    host.innerHTML = journeyEntries().map(journeyWorldHtml).join('') + journeyTrophyHtml();
  }
  bindScreenButtons();
  bindJourneyViewSelect();
  bindDynamicActions();
  drawJourneyRoad();
}
/* The generated road: a smooth path through the world medallions
   (Catmull-Rom spline expressed as cubic Beziers, endpoints
   duplicated). journeyRoadPath and journeyRoadSegments are pure so
   the harness can exercise them directly; drawJourneyRoad feeds
   them the measured medallion centers and rebuilds the SVG. The
   completed overlay runs from the start through the current
   phase's medallion; a stone sits at each midpoint between worlds,
   tinted with the next phase's accent once that stretch of road
   has been traveled (the next world reached), grey before. The
   full path runs one stretch further, from the last medallion
   down to the trophy medal at the end of the Achievements bar
   (fix pass, 2026-11-29), so the journey visibly ends at the
   trophy; that final stretch is always ahead styling, never part
   of the completed overlay, and carries no stone. */
const jnum = (n) => Math.round(n * 100) / 100;
function journeyRoadPath(points){
  if(!points.length) return '';
  if(points.length === 1) return `M ${jnum(points[0].x)} ${jnum(points[0].y)}`;
  const pts = [points[0], ...points, points[points.length - 1]];
  let d = `M ${jnum(points[0].x)} ${jnum(points[0].y)}`;
  for(let i = 1; i < pts.length - 2; i++){
    const p0 = pts[i - 1], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2];
    const c1x = p1.x + (p2.x - p0.x) / 6, c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6, c2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${jnum(c1x)} ${jnum(c1y)}, ${jnum(c2x)} ${jnum(c2y)}, ${jnum(p2.x)} ${jnum(p2.y)}`;
  }
  return d;
}
function journeyRoadSegments(points, currentIndex, endPoint){
  const full = journeyRoadPath(endPoint ? [...points, endPoint] : points);
  const done = currentIndex >= 0 ? journeyRoadPath(points.slice(0, currentIndex + 1)) : '';
  const stones = [];
  for(let i = 0; i < points.length - 1; i++){
    stones.push({ x: jnum((points[i].x + points[i + 1].x) / 2), y: jnum((points[i].y + points[i + 1].y) / 2), complete: currentIndex >= i + 1, nextIndex: i + 1 });
  }
  return { full, done, stones };
}
function drawJourneyRoad(){
  const svg = $('journeyRoad'), map = $('journeyMap');
  if(!svg || !map) return;
  const medals = document.querySelectorAll('.journey-medal');
  if(!medals || medals.length < 2){ svg.innerHTML = ''; return; }
  const mapRect = map.getBoundingClientRect();
  if(!mapRect.width || !mapRect.height){ svg.innerHTML = ''; return; }
  const centerOf = el => { const r = el.getBoundingClientRect(); return { x: jnum(r.left - mapRect.left + r.width / 2), y: jnum(r.top - mapRect.top + r.height / 2) }; };
  const points = Array.from(medals).map(centerOf);
  const trophyMedal = typeof document.querySelector === 'function' ? document.querySelector('.journey-trophy-medal') : null;
  const endPoint = trophyMedal ? centerOf(trophyMedal) : null;
  const entries = isJourneyV13()
    ? journeyShownEntries(journeyTrackEntries()).map(e => ({ state: e.state, accent: e.track.accent }))
    : journeyEntries().map(e => ({ state: e.state, accent: PHASE_ACCENTS[e.phase.key] || '#f0c979' }));
  const cur = entries.findIndex(e => e.state === 'current');
  const seg = journeyRoadSegments(points, cur, endPoint);
  svg.setAttribute('viewBox', `0 0 ${jnum(mapRect.width)} ${jnum(mapRect.height)}`);
  const stones = seg.stones.map(s => `<circle cx="${s.x}" cy="${s.y}" r="4.5" fill="${s.complete ? (entries[s.nextIndex].accent || '#f0c979') : '#2b4066'}"/>`).join('');
  svg.innerHTML = `<path d="${seg.full}" fill="none" stroke="rgba(159,178,204,.35)" stroke-width="4" stroke-dasharray="3 11" stroke-linecap="round" vector-effect="non-scaling-stroke"/><path class="journey-road-done" d="${seg.done}" fill="none" stroke="#d9a441" stroke-width="5" stroke-linecap="round" vector-effect="non-scaling-stroke"/>${stones}`;
}
function achievementBadgeHtml(a){
  if(isJourneyV13()){
    const group = JOURNEY_TRACK_BADGE_GROUPS.find(g => g.key === (a && a.track)) || null;
    const acc = group ? group.accent : '#f0c979';
    const phaseLabel = group ? group.label : '';
    const earned = !!a && a.status === 'earned';
    return `<article class="ach-badge ${earned ? 'earned' : 'locked'}" style="--acc:${acc}"><div class="ach-medal">${journeyIcon((a && a.icon) || 'star')}</div><div class="ach-name">${esc(a ? a.name : '')}</div><div class="ach-phase">${esc(phaseLabel)}</div>${earned ? `<div class="ach-date">${a.date ? `Earned ${esc(a.date)}${a.date_estimated ? ' est.' : ''}` : 'Earned'}</div>` : `<div class="ach-req">${esc((a && a.requirement) || '')}</div>`}</article>`;
  }
  const key = journeyPhaseKey(a && a.phase);
  const acc = PHASE_ACCENTS[key] || '#f0c979';
  const phaseLabel = key ? hubPhaseByKey(key).label : String((a && a.phase) || '');
  const earned = !!a && a.status === 'earned';
  /* Earned with no date (visual fix pass, 2026-12-02, data check
     D2): a milestone badge mirrors a milestone the tracker marks
     Done with no Delivered date (Access granted, First lead worked
     on CGF). The date is never invented; the badge reads "Earned"
     alone, the same presentation the journey map gives a dateless
     done milestone, instead of "Earned" followed by a blank.
     Since Hayden's 2026-12-03 estimated-dates ruling, a badge
     whose milestone carries a sync estimate shows that date with
     an "est." suffix; a badge with no date at all still reads
     "Earned" alone. */
  return `<article class="ach-badge ${earned ? 'earned' : 'locked'}" style="--acc:${acc}"><div class="ach-medal">${journeyIcon((a && a.icon) || 'star')}</div><div class="ach-name">${esc(a ? a.name : '')}</div><div class="ach-phase">${esc(phaseLabel)}</div>${earned ? `<div class="ach-date">${a.date ? `Earned ${esc(a.date)}${a.date_estimated ? ' est.' : ''}` : 'Earned'}</div>` : `<div class="ach-req">${esc((a && a.requirement) || '')}</div>`}</article>`;
}
function achievementsHtml(){
  const list = journeySortedAchievements();
  const earned = list.filter(a => a && a.status === 'earned').length;
  const pct = list.length ? Math.round((earned / list.length) * 100) : 0;
  return `<div class="ach-head"><p class="ach-sub">${earned} of ${list.length} earned · ${esc(DATA.client.client_name)}</p><div class="ach-bar"><div style="width:${pct}%"></div></div></div><div class="ach-grid">${list.map(achievementBadgeHtml).join('')}</div>`;
}
function bindScreenButtons(){
  document.querySelectorAll('[data-screen]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => renderFocus(btn.dataset.screen, activeSceneId())); });
}
function renderBase(){
  $('clientName').textContent = DATA.client.client_name;
  $('ownerName').textContent = DATA.client.owner_name;
  /* Visual fix pass (2026-12-02, data check D1): the dashboard
     heading names the client's own hub, so it reads from
     client_name. It used to read package_name, which is package
     data (the HaydenWorks package the client bought, GBrands Lite
     for all three first tranche tenants) and so titled every
     dashboard with the package instead of the business: Come Get
     Funded's dashboard read "GBrands Lite Client Hub".
     package_name itself is unchanged and stays in the state as
     package data; only the heading's source field changes. */
  /* Hayden (2026-12-06): the heading is the brand name alone;
     the " Client Hub" suffix after it goes away. */
  $('packageTitle').textContent = `${DATA.client.client_name}`;
  $('clientMessage').textContent = DATA.current_state.client_message;
  $('phaseName').textContent = DATA.current_state.phase.replace('-', ' ');
  $('stepName').textContent = DATA.current_state.status_label;
  const journeyPct = journeyProgress();
  $('progressText').textContent = `Journey ${journeyPct}%`;
  $('progressBar').style.width = `${journeyPct}%`;
  $('progressBar').setAttribute('aria-valuenow', String(journeyPct));
  if(hubPhase === null) hubPhase = defaultHubPhase();
  renderJourney();
}
function bindDynamicActions(){
  document.querySelectorAll('[data-action-message]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => actionMessage(btn.dataset.actionMessage || 'This action', btn.dataset.configNeeded || '')); });
  document.querySelectorAll('[data-track-link]').forEach(link => { if(link.dataset.hubBound) return; link.dataset.hubBound = '1'; link.addEventListener('click', () => setStatus(`Opening ${link.dataset.trackLink}.`)); });
  document.querySelectorAll('[data-return-menu]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { showScene('scene-menu'); setStatus('Returning to the Client Hub menu.'); focusEl($('packageTitle')); }); });
  document.querySelectorAll('[data-concierge-send]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { const field = $('conciergeMessage'); submitConciergeInquiry(null, field ? field.value : ''); }); });
  document.querySelectorAll('[data-concept-pick]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { openConceptPick(btn.dataset.conceptPick || ''); }); });
  document.querySelectorAll('[data-concept-pick-confirm]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { submitConceptPick(null); }); });
  document.querySelectorAll('[data-concept-pick-cancel]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { cancelConceptPick(); }); });
  document.querySelectorAll('[data-open-notifications]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { openNotifications(null); }); });
  document.querySelectorAll('[data-board-select]').forEach(card => { if(card.dataset.hubBound) return; card.dataset.hubBound = '1'; card.addEventListener('click', (ev) => { if(ev && ev.target && typeof ev.target.closest === 'function' && ev.target.closest('a, button')) return; selectBoardRecord(Number(card.dataset.boardSelect), card); }); card.addEventListener('keydown', (ev) => { if(ev && (ev.key === 'Enter' || ev.key === ' ') && ev.target === card){ if(typeof ev.preventDefault === 'function') ev.preventDefault(); selectBoardRecord(Number(card.dataset.boardSelect), card); } }); });
  document.querySelectorAll('[data-asset-band-chip]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { setAssetBankBand(btn.dataset.assetBandChip || 'all'); }); });
  document.querySelectorAll('[data-circuit-add]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { openCircuitAdd(btn.dataset.circuitAdd || ''); }); });
  document.querySelectorAll('[data-circuit-add-open]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { const sel = $('circuitAddPartnerSelect'); openCircuitAdd(sel ? String(sel.value || '') : ''); }); });
  document.querySelectorAll('[data-circuit-remove]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { submitCircuitRemove(null, btn.dataset.circuitRemove || ''); }); });
  document.querySelectorAll('[data-circuit-toggle]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { submitCircuitToggle(null); }); });
  document.querySelectorAll('[data-circuit-submit-confirm]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { submitCircuitAdd(null); }); });
  document.querySelectorAll('[data-circuit-submit-cancel]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { cancelCircuitAdd(); }); });
  document.querySelectorAll('[data-circuit-enter]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { enterCircuitFlow(btn.dataset.circuitEnter || ''); }); });
  document.querySelectorAll('[data-circuit-status]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { backToCircuitStatus(); }); });
  document.querySelectorAll('[data-circuit-integration]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { openCircuitIntegration(); }); });
  document.querySelectorAll('[data-circuit-mark]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { submitCircuitMark(null, btn.dataset.circuitPartner || '', btn.dataset.circuitMark || ''); }); });
  document.querySelectorAll('[data-circuit-intro]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { openCircuitIntro(); }); });
  document.querySelectorAll('[data-helpdesk-load]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { loadHelpDesk(null); }); });
  document.querySelectorAll('[data-hd-kind]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { captureHelpDeskIntake(); const flow = helpdeskFlowCurrent(); flow.kind = btn.dataset.hdKind; flow.slot = null; flow.slots = null; flow.slotsState = 'idle'; flow.idemKey = null; renderHelpDeskFlowInto(); }); });
  document.querySelectorAll('[data-hd-to-step2]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { captureHelpDeskIntake(); const flow = helpdeskFlowCurrent(); flow.step = 2; flow.message = ''; renderHelpDeskFlowInto(); if(!helpdeskBalanceData) loadHelpDesk(null); loadHelpDeskAvailability(null); }); });
  document.querySelectorAll('[data-hd-slot]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { const flow = helpdeskFlowCurrent(); flow.slot = btn.dataset.hdSlot; if(!flow.idemKey) flow.idemKey = newConciergeKey(); flow.step = 3; flow.message = ''; renderHelpDeskFlowInto(); }); });
  document.querySelectorAll('[data-hd-back-step1]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { const flow = helpdeskFlowCurrent(); if(flow.mode === 'reschedule'){ helpdeskFlowStart('book', null); } else { flow.step = 1; } renderHelpDeskFlowInto(); }); });
  document.querySelectorAll('[data-hd-back-step2]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { const flow = helpdeskFlowCurrent(); flow.step = 2; flow.message = ''; renderHelpDeskFlowInto(); }); });
  document.querySelectorAll('[data-hd-retry-slots]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { loadHelpDeskAvailability(null); }); });
  document.querySelectorAll('[data-hd-confirm]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { submitHelpDeskBooking(null); }); });
  document.querySelectorAll('[data-hd-reschedule]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { startHelpDeskReschedule(btn.dataset.hdReschedule); }); });
  document.querySelectorAll('[data-hd-cancel]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { if(hubDemoMode){ demoNotice(DEMO_CONTACT_NOTICE); return; } helpdeskCancelArmedId = btn.dataset.hdCancel; renderHelpDeskNextSessionInto(); }); });
  document.querySelectorAll('[data-hd-cancel-yes]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { cancelHelpDeskBooking(btn.dataset.hdCancelYes, null); }); });
  document.querySelectorAll('[data-hd-cancel-no]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { helpdeskCancelArmedId = null; renderHelpDeskNextSessionInto(); }); });
  document.querySelectorAll('[data-app-report-open]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { openAppReport(); }); });
  document.querySelectorAll('[data-concierge-sessions-load]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { loadConciergeSessions(null); }); });
  document.querySelectorAll('[data-purchase-option]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { purchaseOptionClick(btn.dataset.purchaseOption || ''); }); });
  document.querySelectorAll('[data-picker-tenant]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { selectPickerTenant(btn.dataset.pickerTenant); }); });
  document.querySelectorAll('[data-admin-overview]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { openAdminOverview(); }); });
  document.querySelectorAll('[data-settings]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { openSettings(); }); });
  document.querySelectorAll('[data-settings-feed-toggle]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { toggleSettingsFeed(); }); });
  document.querySelectorAll('[data-theme-select]').forEach(sel => { if(sel.dataset.hubBound) return; sel.dataset.hubBound = '1'; sel.addEventListener('change', () => { setThemeChoice(sel.value); }); });
  document.querySelectorAll('[data-conn-settings]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { if(hubDemoMode){ demoNotice(DEMO_CONTACT_NOTICE); return; } openSettings(); }); });
  document.querySelectorAll('[data-notif-filter-select]').forEach(sel => { if(sel.dataset.hubBound) return; sel.dataset.hubBound = '1'; sel.addEventListener('change', () => { refreshNotificationsView({ ...hubNotifFilter, type: sel.value || 'all' }); }); });
  document.querySelectorAll('[data-notif-view-select]').forEach(sel => { if(sel.dataset.hubBound) return; sel.dataset.hubBound = '1'; sel.addEventListener('change', () => { refreshNotificationsView({ ...hubNotifFilter, view: sel.value || 'active' }); }); });
  document.querySelectorAll('[data-notif-read-all]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { markAllNotificationsRead(null); }); });
  document.querySelectorAll('[data-notif-action]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { setNotificationState(btn.dataset.notifId || '', btn.dataset.notifAction || '', null); }); });
  document.querySelectorAll('[data-overview-tenant]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { selectPickerTenant(btn.dataset.overviewTenant); }); });
  document.querySelectorAll('[data-board-view]').forEach(sel => { if(sel.dataset.hubBound) return; sel.dataset.hubBound = '1'; sel.addEventListener('change', () => { setOverviewViewMode(sel.value); }); });
  document.querySelectorAll('[data-board-sort]').forEach(sel => { if(sel.dataset.hubBound) return; sel.dataset.hubBound = '1'; sel.addEventListener('change', () => { setBoardSort(sel.value); }); });
  document.querySelectorAll('[data-board-phase]').forEach(sel => { if(sel.dataset.hubBound) return; sel.dataset.hubBound = '1'; sel.addEventListener('change', () => { setBoardPhaseFilter(sel.value); }); });
  document.querySelectorAll('[data-board-attention]').forEach(sel => { if(sel.dataset.hubBound) return; sel.dataset.hubBound = '1'; sel.addEventListener('change', () => { setBoardAttentionFilter(sel.value); }); });
  document.querySelectorAll('[data-board-toggle]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { toggleBoardColumn(btn.dataset.boardToggle); }); });
  document.querySelectorAll('[data-board-scroll]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { scrollBoardBy(Number(btn.dataset.boardScroll || 0)); }); });
  document.querySelectorAll('.board-scroll').forEach(strip => { if(strip.dataset.hubBound) return; strip.dataset.hubBound = '1';
    /* Side-scroll navigation (see the helpers at boardHtml):
       the chevron buttons' dim state tracks the strip's ends
       on scroll and on render; the pointer handlers give the
       strip drag-to-scroll, and the capture-phase click
       listener swallows the one click a finished drag would
       otherwise fire into whatever it started on. */
    strip.addEventListener('scroll', () => { updateBoardNavButtons(strip); }, { passive: true });
    strip.addEventListener('pointerdown', (ev) => { boardDragPress(strip, ev); });
    strip.addEventListener('pointermove', (ev) => { boardDragMove(strip, ev); });
    strip.addEventListener('pointerup', () => { boardDragRelease(strip); });
    strip.addEventListener('pointercancel', () => { boardDragRelease(strip); });
    strip.addEventListener('click', (ev) => { if(boardDragClickGuard(strip)){ ev.preventDefault(); ev.stopPropagation(); } }, true);
    bindBoardResizeHook();
    updateBoardNavButtons(strip);
    boardNavRefreshSoon();
  });
  document.querySelectorAll('[data-completed-toggle]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { toggleCompletedGroup(btn.dataset.completedToggle || ''); }); });
  document.querySelectorAll('[data-step-guide]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1';
    /* The toggle control is the step's own title row. Drag
       discrimination (Hayden's standing swipe-plus-drag rule):
       a press that travels is a scroll or drag, not a tap, and
       must not toggle the guide (stepGuideClickToggles). The
       row is a div with button semantics, so Enter and Space
       activate it from the keyboard; a native button element
       would fire its own click for those keys and is left to
       do so. */
    btn.addEventListener('pointerdown', (ev) => { btn.dataset.px = String(ev.clientX ?? ''); btn.dataset.py = String(ev.clientY ?? ''); });
    btn.addEventListener('click', (ev) => {
      if(!stepGuideClickToggles(btn, ev)) return;
      toggleStepGuide(btn.dataset.guideContainer || '', btn.dataset.guideStep || '');
    });
    btn.addEventListener('keydown', (ev) => {
      if(btn.tagName === 'BUTTON') return;
      if(ev.key !== 'Enter' && ev.key !== ' ') return;
      ev.preventDefault();
      toggleStepGuide(btn.dataset.guideContainer || '', btn.dataset.guideStep || '');
    }); });
  document.querySelectorAll('[data-step-act]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { openStepAdminForm(btn.dataset.stepAct || '', btn.dataset.actContainer || '', btn.dataset.actTenant || '', btn.dataset.actTrack || '', btn.dataset.actStep || ''); }); });
  document.querySelectorAll('[data-step-act-confirm]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { submitStepAdminAction(null); }); });
  document.querySelectorAll('[data-step-act-cancel]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { cancelStepAdminForm(); }); });
  document.querySelectorAll('[data-gallery-img]').forEach(img => { if(img.dataset.hubBound) return; img.dataset.hubBound = '1'; img.addEventListener('error', () => { const note = document.createElement('div'); note.className = 'img-fallback'; note.textContent = 'Preview unavailable. The source image could not be loaded.'; img.replaceWith(note); setStatus('A preview image could not be loaded. The source may need checking.'); }); img.addEventListener('load', () => { img.classList.add('loaded'); }); if(img.complete && img.naturalWidth){ img.classList.add('loaded'); } });
  /* Screen buttons also appear inside focused-screen bodies (the
     Documents folder cards point at in-app review screens since the
     2026-12-01 documents rework), not only in the journey map, so
     every dynamic bind pass binds them too. bindScreenButtons is
     hubBound-guarded, so repeat calls never double-bind. */
  bindScreenButtons();
}
function setFocus(title, kicker, subtitle, body){
  $('focusTitle').textContent = title;
  $('focusKicker').textContent = kicker;
  $('focusSubtitle').textContent = subtitle || '';
  $('focusBody').innerHTML = body;
  bindDynamicActions();
  showScene('scene-focus');
  /* The bind above measured any board strip while this scene
     was still hidden (all metrics 0, both chevrons disabled);
     re-measure now that the scene is shown and laid out. */
  boardNavRefreshSoon();
  focusEl($('focusTitle'));
}
function renderFocus(screen, origin){
  /* Standard 14 (CLIENTOS-0028): a board selection belongs to
     the board screen; any navigation clears it. */
  closeBoardSelection();
  focusOrigin = origin && origin !== 'scene-focus' ? origin : 'scene-menu';
  hubFocusScreen = screen;
  const L = DATA.links, N = DATA.native_display, S = DATA.source_summary;
  const unresolved = S.unresolved_external_release_items || [];
  if(screen === 'opportunity_hq'){
    /* Declutter + Notion purge (Hayden, 2026-12-03): the old HQ
       navigation card linked out to five Notion surfaces. No hub
       control may redirect to Notion; the webapp replaces Notion
       visually, so this screen carries the status card and one
       door to the live HQ workspace at hq.haydenworks.us. */
    return setFocus('Opportunity HQ', `${DATA.client.client_name} HQ`, '', `
      <div class="screen-grid">
        <article class="card"><h2>HQ status</h2><p>${esc(S.opportunity_hq_status)}</p><div class="pills">${S.provider_pathways.map(p=>`<span class="pill">${esc(p)}</span>`).join('')}</div></article>
        <article class="card"><h2>HQ navigation</h2><div class="link-list">
          ${linkCard('Open your HQ','Your live HQ workspace',L.opportunity_hq_lite)}
        </div></article>
      </div>`);
  }
  if(screen === 'opportunity_board'){
    /* The Opportunity Board is the list of native record cards
       over the served array; see boardScreenHtml. */
    return setFocus('Opportunity Board', 'Native board preview', '', boardScreenHtml());
  }
  if(screen === 'brand_assets'){
    /* Documents rework (Hayden ruling, 2026-12-01): finalized brand
       kits are viewed only in Drive, never rendered in the app, so
       this screen no longer renders the native_display.brand_assets
       file tiles. It is a single link out to the tenant's own assets
       folder (links.assets_folder); a state with no folder link gets
       linkCard's configuration-needed card. Concepts stay viewable
       in-app on the Brand Concepts screen. */
    return setFocus('Brand Assets', 'Drive-backed asset bank', 'Your finalized brand files.', `
      <article class="card"><h2>Your brand kit lives in Drive</h2><p>Your finalized logos, banners, and icons are viewed in Drive, not in the app. That keeps your approved brand kit private to your business.</p><div class="link-list">${linkCard('View in Drive', 'Open your Brand Assets folder in Drive', L.assets_folder)}</div></article>`);
  }
  if(screen === 'brand_concepts'){
    /* Concept approval surface v1 (2026-12-04,
       plan/CONCEPT-APPROVAL-SURFACE.md): the gallery plus, for a
       write role (client_operator, scanner_owner, or admin) with
       the write contract present, the pick actions and the confirm
       form (conceptScreenHtml and the concept pick client below).
       Viewers and tenants without concept assets see the gallery
       exactly as before. */
    return setFocus('Brand Concepts', 'Concept review archive', '', conceptScreenHtml());
  }
  if(screen === 'website'){
    /* Tenant-state website URL build (2026-11-27): the published site
       URL is the signed-in tenant's own links.site_public from their
       loaded state, never a shared config value (the hub-config
       client_website_url key is gone). A state with no URL renders
       the neutral not-connected card; there is no fallback. */
    const publishedCard = external(L.site_public)
      ? `<article class="card"><h2>Published website</h2><div class="link-list">${linkCard('Open Published Website','Public site',L.site_public)}</div></article>`
      : `<article class="card"><h2>Published website</h2><p>No website is connected to this workspace yet. When your site is published, its link will appear here.</p></article>`;
    return setFocus('Website Build', 'Google Sites asset', 'Your published website.', `
      <div class="screen-grid">
        ${publishedCard}
      </div>`);
  }
  if(screen === 'documents'){
    return setFocus('Documents', 'PDF previews and Drive folders', '', `
      <div class="embed-grid">${N.embeds.map(embedCard).join('')}</div>`);
  }
  if(screen === 'helpdesk'){
    /* Declutter (Hayden, 2026-12-03): the in-screen Concierge form
       duplicated the floating Concierge popup, which is now the
       only messaging surface. This screen keeps booking and the
       credit cards, and points at the popup in one quiet line.
       Simplified flow (2026-12-10, DEC-0182 standard): the screen
       is, top to bottom, Your next session, Book a session (the
       three-step in-app flow), Your credits. The external Book
       Help Desk Calendly link is retired; booking happens here,
       backstage, through the function's booking acts. The credits
       and the bookings load on arrival, never behind a click. */
    const hdCards = helpdeskCardsHtml();
    const rendered = setFocus('Help Desk', 'Support routing', 'Book a session or check your credits.', `
      <div class="screen-grid">
        <article class="card"><h2>Your next session</h2><div id="helpdeskNextSession">${renderHelpDeskNextSession()}</div></article>
      </div>
      <div class="screen-grid" style="margin-top:16px">
        <article class="card"><h2>Book a session</h2><p>${esc(CONFIG.helpdesk_positioning || 'Your complimentary on-call help desk provided by HaydenWorks.')}</p><div id="helpdeskBookingFlow">${renderHelpDeskBookingFlow()}</div><div class="screen-actions"><button class="btn ghost" type="button" data-app-report-open="1">Report a bug or suggestion</button></div></article>
      </div>
      <div class="screen-grid" style="margin-top:16px">${hdCards}</div>
      <p class="quiet">Questions between sessions? Tap the Help button in the corner to message us.</p>`);
    loadHelpDesk(null);
    loadHelpDeskBookings(null);
    return rendered;
  }
  if(screen === 'circuit'){
    /* The Circuit (Journey Remodel, 2026-12-04; WLC flow,
       2026-12-04): the eighth screen, present only for White
       Label clients. Tenants without the track never see a route
       to it (no nav entry, no world chip); a direct render for
       such a tenant gets the screen's own not-on-your-package
       card from circuitScreenHtml. For an open Circuit the
       screen is the White Label Status page (or the sub-view in
       circuitView), titled for the view on show, and the first
       entry opens the intro window over it. */
    const circuitTitle = !circuitIsOpen() ? 'White Label Circuit'
      : circuitView === 'integration' ? 'My Integration List'
      : circuitView === 'flow' && circuitFlowCategory ? `${CIRCUIT_CATEGORY_LABELS[circuitFlowCategory]} Circuit`
      : 'White Label Status';
    const rendered = setFocus(circuitTitle, 'White Label Bonus', 'Capital partner routes under your brand, worked at your pace.', circuitScreenHtml());
    maybeOpenCircuitIntro();
    return rendered;
  }
  if(screen === 'asset_bank'){
    /* Asset Bank (Hayden, 2026-12-04): the grouping place for
       every asset delivered to this brand, rendered from the
       tenant state's asset_bank block (authored by the state
       pipeline from the delivery records). Phases render as
       drop-down sections in journey order, and only when they
       hold a linked asset; the renderer invents nothing. */
    return setFocus('Asset Bank', 'Your delivered assets', 'Everything HaydenWorks has delivered for this brand, grouped by phase.', assetBankHtml());
  }
  if(screen === 'achievements'){
    return setFocus('Achievements', 'Your journey', 'Every badge you have earned, and the ones still ahead.', achievementsHtml());
  }
  if(screen === 'admin-overview'){
    /* Admin Overview (2026-12-01): rendered from the entries the
       opener fetched (openAdminOverview); a re-render after a state
       reload reuses the cached read rather than refetching. Back
       from this screen returns to the picker (see the backToMenu
       binding in boot), never to a brand dashboard it did not come
       from. */
    return setFocus('Admin overview', 'HaydenWorks admin', 'Every brand you administer, and where each one stands.', overviewHtml());
  }
  if(screen === 'settings'){
    /* Settings (DEC-0188, 2026-12-11): the slim person-scoped
       screen that carries the account-level HWFeed on/off toggle
       (the only way back from the component's Ignore Feed) and
       the user's achievements list. It is shaped to be absorbed
       by the future Account page build: a simple stacked record
       of cards, no dashboard density. Data loads through
       openSettings; this branch renders whatever the last load
       holds, with honest loading and unavailable states. */
    return setFocus('Settings', 'Your account', 'Your feed setting and everything you have earned.', settingsHtml());
  }
  if(screen === 'connections'){
    /* Connections (Canonical UI Standard 11, DEC-0195/DEC-0196,
       2026-12-12; plan/CONNECTIONS-SURFACE-DESIGN.md): the full
       catalog for this brand: every service and partner the hub
       can connect, each with its honest state derived from the
       served state, and every action landing on the existing
       screen that owns the real flow. The static entries render
       from DATA at once; the two live lines (the Help Desk
       balance and the account feed switch) load on arrival
       through loadConnectionsDynamic, the Help Desk screen's
       load-on-arrival pattern. */
    const rendered = setFocus('Connections', 'Your services and partners', 'Everything this hub connects to, and where each one stands.', connectionsHtml());
    loadConnectionsDynamic(null);
    return rendered;
  }
  if(screen === 'notifications'){
    /* Notifications center (2026-12-01): rendered from the read the
       opener fetched (openNotifications); state actions re-fetch
       and re-render through this same branch. Back returns to the
       picker when the center was opened there (see the backToMenu
       binding in boot). */
    return setFocus('Notifications', 'Your updates', 'Updates from your brands and the HaydenWorks team.', notificationsHtml());
  }
  return setFocus('Screen not found', 'Unknown route', 'This screen key is not recognized in the current Client Hub configuration.', `
    <article class="card"><h2>Configuration check</h2><p>The requested Client Hub screen key was <strong>${esc(screen || 'blank')}</strong>. Use the Hub menu to continue.</p><div class="screen-actions"><button class="btn primary" type="button" data-return-menu="1">Return to Hub</button></div></article>`);
}

/* Phase 3 (Scope E): Secure Access session client.
   This client talks to the Client Hub backend contract implemented in
   repo/server/client-hub/ (GET /api/me on CONFIG.auth.client_hub_api_base)
   and renders the auth state machine truthfully. Rules it cannot break:
   - A signed-in state is rendered ONLY after a 200 from /api/me whose
     tenant list includes the configured tenant slug. Nothing else, no
     button click, no local flag, can produce it.
   - A missing auth config ends in missing-config. No fake login success.

   Auth surface (2026-11-23): the panel now carries the sign-in surface
   the Phase 3 client always assumed would hand it a token. Credentials
   are entered in the Secure Access form and sent directly to Supabase
   Auth over HTTPS (POST /auth/v1/token?grant_type=password on
   CONFIG.auth.supabase_url, with the public publishable key). Invite
   and password-recovery links land back on this shell with the session
   in the URL hash; the shell strips the hash at once, holds the token
   as a pending credential, and lets the client set a password
   (PUT /auth/v1/user) before any /api/me check runs. Forgot password
   posts to /auth/v1/recover with this page as the redirect target.
   - Credentials and tokens live in page memory only: never in browser
     storage, never in Notion or Drive records, never logged, never
     rendered. Passwords are read from the form at submit and forgotten. */
let hubAuthStateName = 'signed-out';
let hubSessionToken = null;
let hubAuthIdentity = null;
let hubAuthPending = false;
let authPanelEl = null;
let authStatusEl = null;
/* Auth surface state: the panel mode is separate from the /api/me
   state machine. 'signin' is the resting mode; 'set-password' follows
   an invite or recovery landing; 'link-expired' follows a hash error;
   'reset-sent' follows a successful recover request. The pending
   credential is the invite or recovery token, held only until the
   password is set. authFormEls holds the panel's element references,
   built once by createAuthPanel. */
let hubAuthMode = 'signin';
let hubPendingCredential = null;
let hubAuthNotice = null;
let hubCredPending = false;
let authFormEls = null;
/* Picker release (plan/PICKER-DESIGN.md): the served memberships the
   picker offers, and the tenant the user has opened. The active
   tenant stays null until the user picks an entry: no tenant-scoped
   call is made before that, so no tenant data loads before
   selection. Picker-first flow (Hayden, 2026-11-25): sign-in never
   resolves a tenant on its own, however many served memberships the
   account holds; every sign-in lands on the picker, the HWHQ Choose
   pattern. */
let hubMemberships = [];
let hubPickerEntries = [];
let hubActiveTenant = null;
let hubServedSlugs = null;
let switchBrandBtn = null;
let assetBankBtn = null;
const AUTH_STATE_MESSAGES = {
  'signed-out': 'Not signed in. Sign in with your email and password to open your hub.',
  'pending': 'Checking secure access.',
  'signed-in': 'Signed in.',
  'picker': 'Signed in. Choose your brand to continue.',
  'denied': 'This account is not connected to a client workspace yet. If that looks wrong, contact HaydenWorks.',
  'expired': 'Your session has expired. Sign in again to continue.',
  'tampered': 'The session token was rejected as invalid. It may have been altered, or issued for a different service.',
  'backend-unreachable': 'The secure access service could not be reached. Check your connection, then try again.',
  'missing-config': 'Secure access is not configured yet. Configuration is needed before sign-in can work.'
};
function authConfig(){ return CONFIG.auth || null; }
function classifyAuthStatus(status, error){
  if(status === 501 || error === 'auth_not_configured') return 'missing-config';
  if(status === 403) return 'denied';
  if(status === 401){
    if(error === 'token_expired') return 'expired';
    if(error === 'not_signed_in') return 'signed-out';
    return 'tampered';
  }
  return 'backend-unreachable';
}
function getHubAuthState(){ return hubAuthStateName; }
function setHubSessionToken(token){ hubSessionToken = token || null; }
function renderAuthPanel(){
  if(!authPanelEl || !authStatusEl) return;
  authPanelEl.dataset.authState = hubAuthStateName;
  authPanelEl.dataset.authMode = hubAuthMode;
  let message = AUTH_STATE_MESSAGES[hubAuthStateName] || AUTH_STATE_MESSAGES['signed-out'];
  if(hubAuthMode === 'set-password') message = 'Choose a new password to finish setting up your access.';
  if(hubAuthMode === 'link-expired') message = 'This sign-in link has expired or is no longer valid. Enter your email below and choose Forgot password to get a new link.';
  if(hubAuthMode === 'reset-sent') message = 'Check your email for the password reset link. It brings you back here to choose a new password.';
  if(hubAuthStateName === 'picker' && hubAuthIdentity){
    message = `Signed in as ${hubAuthIdentity.email || 'verified account'}. Choose your brand to continue.`;
  }
  if(hubAuthStateName === 'signed-in' && hubAuthIdentity){
    const roles = (hubAuthIdentity.tenants || []).map(t => t.role).filter(Boolean).join(', ');
    const activeEntry = hubPickerEntries.find(e => e.tenant === hubActiveTenant) || null;
    const accessLabel = activeEntry ? (activeEntry.name || activeEntry.tenant) : 'Client Hub';
    message = `Signed in as ${hubAuthIdentity.email || 'verified account'}. Tenant access: ${accessLabel}. Roles: ${roles || 'member'}.`;
  }
  if(hubAuthNotice) message = hubAuthNotice;
  authStatusEl.textContent = message;
  if(authFormEls){
    const busy = hubAuthPending || hubCredPending;
    const showSignIn = (hubAuthMode === 'signin' || hubAuthMode === 'link-expired')
      && hubAuthStateName !== 'pending' && hubAuthStateName !== 'signed-in' && hubAuthStateName !== 'picker';
    authFormEls.signInWrap.classList.toggle('hidden', !showSignIn);
    authFormEls.setPwWrap.classList.toggle('hidden', hubAuthMode !== 'set-password');
    authFormEls.modeActions.classList.toggle('hidden', !(hubAuthMode === 'reset-sent' || hubAuthMode === 'link-expired'));
    authFormEls.signOutBtn.classList.toggle('hidden', !(hubAuthStateName === 'signed-in' || hubAuthStateName === 'picker'));
    /* Demo mode (Standard 7): the panel's sign-out control is the
       demo's exit while the demo runs, and the View the demo entry
       shows exactly when the sign-in form does (signed out). */
    authFormEls.signOutBtn.textContent = hubDemoMode ? 'Exit demo' : 'Sign out';
    if(authFormEls.demoWrap){
      authFormEls.demoWrap.classList.toggle('hidden', !showSignIn);
    }
    if(authFormEls.stateRetryBtn){
      authFormEls.stateRetryBtn.classList.toggle('hidden', !(hubStateLoadStatus === 'error' && hubActiveTenant));
      authFormEls.stateRetryBtn.disabled = hubStateLoadStatus === 'loading';
    }
    authFormEls.signInBtn.disabled = busy;
    authFormEls.forgotBtn.disabled = busy;
    authFormEls.setPwBtn.disabled = busy;
  }
  updateSwitchBrandVisibility();
  updateSignOutVisibility();
  updateAssetBankVisibility();
  updateConnectionsDoorVisibility();
}
/* The Switch brand control is the in-hub route back to the picker.
   It originally showed only for multi-brand accounts, when the
   picker was a multi-brand-only screen. Under the picker-first flow
   (2026-11-25) every signed-in user lands on the picker, so the
   control shows whenever at least one served brand exists: hiding
   it from a single-brand user would leave sign-out as their only
   route back to a screen they now pass through at every sign-in.
   HWHQ renders its Switch HQ control the same way. */
function updateSwitchBrandVisibility(){
  if(!switchBrandBtn) return;
  /* Demo mode (Standard 7): no Switch brand in demo. The demo is
     a single fictional brand and the picker is not part of it;
     hiding the button also retires the Standard 6 menu-mode
     pill, which keys off this button's visibility. */
  const show = !hubDemoMode && hubPickerEntries.length > 0 && hubAuthStateName !== 'signed-out';
  switchBrandBtn.classList.toggle('hidden', !show);
  updateFloatNavVisibility();
}
/* The Asset Bank control (Hayden, 2026-12-04): the third control
   in the dashboard's bottom-left stack, under Sign out and Switch
   brand. The bank is per-tenant state, so unlike Switch brand it
   shows only once a tenant hub is actually open (signed in with a
   loaded tenant state): on the picker there is no single brand
   whose assets it could show. */
function updateAssetBankVisibility(){
  if(!assetBankBtn) return;
  const show = hubAuthStateName === 'signed-in' && !!hubStateTenant;
  assetBankBtn.classList.toggle('hidden', !show);
}
/* Sign-out controls (visual fix pass, 2026-12-02): until now the
   only Sign out lived inside the Secure Access panel, which sits
   on the sign-in scene, so a signed-in client on the picker, a
   dashboard, or a focused screen had no way out short of closing
   the tab. boot builds two quiet text controls on the same rule
   as the panel's own button (visible in the picker and signed-in
   states, hidden otherwise): one in the focused-screen header
   beside Back to Hub, which covers the picker, the overview, the
   notifications center, and every focused screen, and one with
   Switch brand in the left panel's footer (relocation fix,
   CLIENTOS-0028, 2026-12-15; it began on the dashboard, stacked
   with Switch brand in the bottom-left account corner, and moved
   with it). Both run the same signOutHub and then show the
   sign-in scene, which is where the panel's button already was. */
let hubSignOutBtns = [];
function updateSignOutVisibility(){
  const show = hubAuthStateName === 'signed-in' || hubAuthStateName === 'picker';
  hubSignOutBtns.forEach(b => { if(b){ b.classList.toggle('hidden', !show); b.textContent = hubDemoMode ? 'Exit demo' : 'Sign out'; } });
}
async function signOutFromHub(){
  await signOutHub();
  showScene('scene-access');
}
function getHubPickerEntries(){ return hubPickerEntries; }
function getHubActiveTenant(){ return hubActiveTenant; }
function activeTenantSlug(){
  if(hubActiveTenant) return hubActiveTenant;
  const cfg = authConfig();
  return (cfg && cfg.tenant_slug) || '';
}
function setHubAuthState(name, identity){
  hubAuthStateName = name;
  hubAuthIdentity = identity || null;
  hubAuthNotice = null;
  renderAuthPanel();
  /* HWFeed (DEC-0188): the mount follows the session. A landing
     on the picker or a hub mounts the feed (mountHwFeed guards
     demo and token presence itself); leaving the session tears
     it down so no other identity's feed can survive sign-out. */
  if(name === 'picker' || name === 'signed-in'){ mountHwFeed(); }
  else if(name === 'signed-out' || name === 'denied' || name === 'missing-config'){ teardownHwFeed(); }
  updateSettingsDoorVisibility();
}
function getHubAuthMode(){ return hubAuthMode; }
function getHubAuthNotice(){ return hubAuthNotice; }
/* A flow-specific truthful message (a server error description, a
   mismatch warning, a sent confirmation) shown ahead of the state
   message until the next state change clears it. */
function authNotice(text){
  hubAuthNotice = text || null;
  renderAuthPanel();
}
function supabaseAuthConfig(){
  const cfg = authConfig();
  if(!cfg || !cfg.supabase_url || !cfg.supabase_publishable_key) return null;
  return { url: cfg.supabase_url, key: cfg.supabase_publishable_key };
}
function supabaseAuthError(body, fallback){
  if(body && typeof body === 'object'){
    if(typeof body.error_description === 'string' && body.error_description) return body.error_description;
    if(typeof body.msg === 'string' && body.msg) return body.msg;
    if(typeof body.message === 'string' && body.message) return body.message;
  }
  return fallback;
}
function clearAuthPasswordFields(){
  if(!authFormEls) return;
  if(authFormEls.pwInput) authFormEls.pwInput.value = '';
  if(authFormEls.newPwInput) authFormEls.newPwInput.value = '';
  if(authFormEls.confirmPwInput) authFormEls.confirmPwInput.value = '';
}
async function checkHubSession(fetchFn){
  const cfg = authConfig();
  if(!cfg || !cfg.client_hub_api_base){ setHubAuthState('missing-config'); return hubAuthStateName; }
  if(!hubSessionToken){ setHubAuthState('signed-out'); return hubAuthStateName; }
  const doFetch = fetchFn || (typeof window !== 'undefined' ? window.fetch : null);
  if(!doFetch){ setHubAuthState('backend-unreachable'); return hubAuthStateName; }
  if(hubAuthPending) return hubAuthStateName;
  hubAuthPending = true;
  setHubAuthState('pending');
  try{
    const res = await doFetch(`${cfg.client_hub_api_base}/api/me`, { headers: { Authorization: `Bearer ${hubSessionToken}` } });
    let body = {};
    try{ body = await res.json(); }catch(e){ body = {}; }
    if(res.status === 200){
      const tenants = Array.isArray(body.tenants) ? body.tenants : [];
      hubMemberships = tenants;
      const served = await servedTenantSlugs(doFetch, cfg);
      const servedSet = served && served.length ? served : (cfg.tenant_slug ? [cfg.tenant_slug] : []);
      hubPickerEntries = tenants.filter(t => servedSet.includes(t.tenant));
      if(!hubPickerEntries.length){ setHubAuthState('denied'); }
      else {
        /* Picker-first flow (Hayden, 2026-11-25): at least one served
           membership always lands on the picker, even a single one.
           The brand's state loads only when its entry is picked
           (selectPickerTenant), never here. */
        hubActiveTenant = null;
        setHubAuthState('picker', { email: body.email || '', tenants });
        await loadPickerBadges(doFetch);
        renderTenantPicker();
        /* Notifications: the aggregate read arms the bell on the
           picker. It never throws and a fail-closed read simply
           leaves the bell unrendered. */
        await loadNotifications(doFetch, 'all');
      }
    } else {
      setHubAuthState(classifyAuthStatus(res.status, body && body.error));
    }
  }catch(e){
    setHubAuthState('backend-unreachable');
  }
  hubAuthPending = false;
  renderAuthPanel();
  return hubAuthStateName;
}
/* Picker release: the served tenant slugs come from the function's
   public config (the tenant directory the Client Hub serves). Any
   failure or unexpected shape returns null and the caller falls back
   to the configured pilot slug: the picker never invents a served
   tenant. A good read is cached for the page session. */
async function servedTenantSlugs(fetchFn, cfg){
  if(hubServedSlugs && hubServedSlugs.length) return hubServedSlugs;
  const doFetch = fetchFn || (typeof window !== 'undefined' ? window.fetch : null);
  if(!doFetch || !cfg || !cfg.client_hub_api_base) return null;
  try{
    const res = await doFetch(`${cfg.client_hub_api_base}/api/config`);
    if(res.status !== 200) return null;
    const body = await res.json();
    const slugs = (Array.isArray(body.tenants) ? body.tenants : []).map(t => t && t.slug).filter(Boolean);
    if(slugs.length) hubServedSlugs = slugs;
    return slugs.length ? slugs : null;
  }catch(e){
    return null;
  }
}
/* Picker release: merge the server's answers-waiting counts into the
   picker entries. A failed or unconfigured badge read leaves the
   entries badgeless: counts are rendered only from a real 200. */
async function loadPickerBadges(fetchFn){
  if(!hubSessionToken || !hubPickerEntries.length) return hubPickerEntries;
  const cfg = authConfig();
  if(!cfg || !cfg.client_hub_api_base) return hubPickerEntries;
  const doFetch = fetchFn || (typeof window !== 'undefined' ? window.fetch : null);
  if(!doFetch) return hubPickerEntries;
  try{
    const res = await doFetch(`${cfg.client_hub_api_base}/api/picker/badges`, { headers: { Authorization: `Bearer ${hubSessionToken}` } });
    if(res.status === 200){
      const body = await res.json();
      const bySlug = new Map((Array.isArray(body.tenants) ? body.tenants : []).map(t => [t.tenant, t.badge]));
      for(const entry of hubPickerEntries){
        if(bySlug.has(entry.tenant)) entry.badge = bySlug.get(entry.tenant);
      }
    }
  }catch(e){ /* badgeless entries are the truthful fallback */ }
  return hubPickerEntries;
}
function pickerEntriesHtml(){
  return hubPickerEntries.map(e => {
    const badge = e.badge > 0 ? `<span class="picker-badge">${e.badge} answer${e.badge === 1 ? '' : 's'} waiting</span>` : '';
    const status = e.entitlementStatus ? `<span class="picker-status">${esc(e.entitlementStatus)}</span>` : '';
    /* Entry face (picker-first build, 2026-11-25): name and status
       lead, the HWHQ Choose pattern. The role is not rendered here;
       it stays in the entry data and in the Secure Access panel's
       Roles line. */
    return `<button type="button" class="picker-entry" data-picker-tenant="${esc(e.tenant)}"><strong>${esc(e.name || e.tenant)}</strong>${status}${badge}</button>`;
  }).join('');
}
/* Admin Overview (2026-12-01,
   plan/ADMIN-OVERVIEW-AND-NOTIFICATIONS-PLAN.md section 1): the
   picker carries one extra entry, above the brand entries, when
   the signed-in account administers at least one served brand.
   Visibility is served-set based, exactly like the server filter:
   hubPickerEntries only ever holds served memberships, so an admin
   role on an OppHQ-side tenant alone never reaches this list and
   never shows the entry. The entry's own data comes from
   GET /api/hub/overview, fetched when the entry is opened, never
   at picker render: the picker stays exactly as fast and as
   truthful as it was, and the counts shown are always a live read. */
function pickerAdminEntryHtml(){
  if(!hubPickerEntries.some(e => e.role === 'admin')) return '';
  return `<button type="button" class="picker-entry picker-admin" data-admin-overview="1"><strong>Admin overview</strong><span class="picker-admin-sub">All brands you administer</span></button>`;
}
let hubOverviewEntries = null;
let hubOverviewLoading = false;
function getHubOverviewLoading(){ return hubOverviewLoading; }
/* Reserved-space loading frame (RES-0001 Phase 4): the Board's
   column geometry, held while the overview read is in flight, so
   the screen never sits blank through a long read. */
function overviewSkeletonHtml(){
  const col = `<div class="skel-col"><div class="skel-line w70"></div><div class="skel-line w40"></div><div class="skel-line"></div><div class="skel-line w55"></div><div class="skel-line"></div></div>`;
  return `<div class="skel-board" data-overview-skeleton="1" role="status" aria-label="Loading the overview">${col}${col}${col}</div>`;
}
let hubStepGuide = null;
let hubJourneyProblems = [];
function getHubOverviewEntries(){ return hubOverviewEntries; }
function getHubStepGuide(){ return hubStepGuide; }
function getHubJourneyProblems(){ return hubJourneyProblems; }
/* Overview read, the loadPickerBadges posture: a failed or
   unconfigured read leaves hubOverviewEntries null and the screen
   renders the brands it can name from the picker entries with an
   unavailable note; counts are rendered only from a real 200. */
async function loadHubOverview(fetchFn){
  hubOverviewEntries = null;
  if(!hubSessionToken) return hubOverviewEntries;
  const cfg = authConfig();
  if(!cfg || !cfg.client_hub_api_base) return hubOverviewEntries;
  const doFetch = fetchFn || (typeof window !== 'undefined' ? window.fetch : null);
  if(!doFetch) return hubOverviewEntries;
  try{
    const res = await doFetch(`${cfg.client_hub_api_base}/api/hub/overview`, { headers: { Authorization: `Bearer ${hubSessionToken}` } });
    if(res.status === 200){
      const body = await res.json();
      if(body && Array.isArray(body.tenants)) hubOverviewEntries = body.tenants;
      if(body && body.stepGuide) hubStepGuide = body.stepGuide;
      hubJourneyProblems = body && Array.isArray(body.journeyProblems) ? body.journeyProblems : [];
    }
  }catch(e){ /* the unavailable render is the truthful fallback */ }
  return hubOverviewEntries;
}
async function openAdminOverview(fetchFn){
  /* The screen opens at once on the reserved-space frame; the
     read then lands and the screen re-renders with its rows. */
  hubOverviewLoading = true;
  renderFocus('admin-overview', activeSceneId());
  await loadHubOverview(fetchFn || null);
  hubOverviewLoading = false;
  return renderFocus('admin-overview', activeSceneId());
}
/* The overview entry's legacy phase arrives in the served state's
   own spelling (the same vocabulary defaultHubPhase reads:
   ONBOARDING in the starter template, HAND-OFF and friends in
   built packages). Since the 2026-12-06 single-source fix the
   card names the board projection's phase; this helper serves
   only the board-less fallback path, resolving the legacy value
   to the canonical phase name the rest of the hub uses (HAND-OFF
   reads as Launch) so the card can name the phase plainly. A
   missing value, or one the alias table does not know, yields an
   empty string and the card renders no phase line at all. */
function overviewPhaseName(raw){
  const aliases = { 'ONBOARDING': 'onboarding', 'BRAND': 'brand', 'BRANDING': 'brand', 'WEBSITE': 'website', 'WEB DEV': 'website', 'WEBDEV': 'website', 'WEB DEVELOPMENT': 'website', 'LAUNCH': 'launch', 'HAND-OFF': 'launch', 'HANDOFF': 'launch', 'HAND OFF': 'launch', 'GROWTH': 'growth', 'SUPPORT': 'support' };
  const key = aliases[String(raw || '').trim().toUpperCase()];
  const phase = key ? HUB_PHASES.find(p => p.key === key) : null;
  return phase ? phase.label : '';
}
/* Cards and Board read ONE source (fix pass, 2026-12-06): the
   card's phase, progress, milestone counts, badge counts, and
   current step all come from the overview payload's board
   projection (entry.board), the same figures the Board column
   renders, so the two views can never disagree. The legacy entry
   fields (phase, overallProgress, journey, achievements) are a
   state's authored leftovers: one served state's current_state
   still carries phase HAND-OFF and overall_progress 96 while its
   computed journey truth is HQ Build at 78%, and the card read
   the leftovers until this pass. The status label is an authored
   state field with no board counterpart and still rides the
   status line, whose phase segment now names the board phase.
   A payload without a board projection (none the current
   function serves) falls back to the legacy fields exactly as
   the card read them before. */
function overviewCardHtml(entry){
  const name = esc(entry.name || entry.tenant);
  if(!entry.stateAvailable){
    return `<article class="card overview-card"><h2>${name}</h2><p class="quiet">State not wired yet</p></article>`;
  }
  const board = entry.board && typeof entry.board === 'object' ? entry.board : null;
  let phaseLabel = '';
  let phaseName = '';
  let progress = 0;
  let milestonesDone = 0;
  let milestonesTotal = 0;
  let badgesEarned = 0;
  let badgesTotal = 0;
  let currentTitle = null;
  if(board){
    const bProgress = board.progress || { done: 0, total: 0, percent: 0 };
    const bBadges = board.badges || { earned: 0, total: 0 };
    const boardPhase = board.currentPhase ? board.currentPhase.label
      : (bProgress.total > 0 && bProgress.done === bProgress.total ? 'Complete' : '');
    phaseLabel = boardPhase ? esc(String(boardPhase)) : '';
    phaseName = boardPhase;
    progress = bProgress.percent ?? 0;
    milestonesDone = bProgress.done ?? 0;
    milestonesTotal = bProgress.total ?? 0;
    badgesEarned = bBadges.earned ?? 0;
    badgesTotal = bBadges.total ?? 0;
    currentTitle = board.currentStep ? board.currentStep.title : null;
  }else{
    phaseLabel = entry.phase ? esc(String(entry.phase).replace('-', ' ')) : '';
    phaseName = overviewPhaseName(entry.phase);
    progress = entry.overallProgress ?? 0;
    const journey = entry.journey || { milestonesDone: 0, milestonesTotal: 0, currentMilestone: null };
    const achievements = entry.achievements || { earned: 0, total: 0 };
    milestonesDone = journey.milestonesDone;
    milestonesTotal = journey.milestonesTotal;
    badgesEarned = achievements.earned;
    badgesTotal = achievements.total;
    currentTitle = journey.currentMilestone;
  }
  const statusLine = [phaseLabel, entry.statusLabel ? esc(entry.statusLabel) : ''].filter(Boolean).join(' · ');
  const current = currentTitle ? ` · Current: ${esc(currentTitle)}` : '';
  return `<article class="card overview-card"><h2>${name}</h2>${statusLine ? `<p>${statusLine}</p>` : ''}${phaseName ? `<p class="quiet">Phase: ${esc(phaseName)}</p>` : ''}<p>Progress ${progress}%</p><div class="progress"><div class="bar" role="progressbar" aria-label="Progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress}" style="width:${progress}%"></div></div><p>Milestones ${milestonesDone} of ${milestonesTotal}${current}</p><p>Badges ${badgesEarned} of ${badgesTotal}</p><div class="screen-actions"><button class="btn primary" type="button" data-overview-tenant="${esc(entry.tenant)}">Open hub</button></div></article>`;
}
function overviewHtml(){
  if(hubOverviewLoading) return overviewSkeletonHtml();
  if(Array.isArray(hubOverviewEntries)){
    if(!hubOverviewEntries.length){
      return `<article class="card"><h2>No brands to administer</h2><p>This account does not administer any Client Hub brand yet.</p></article>`;
    }
    return journeyProblemsHtml() + overviewToolbarHtml() + (overviewViewMode === 'board'
      ? boardHtml()
      : `<div class="overview-list">${hubOverviewEntries.map(overviewCardHtml).join('')}</div>`);
  }
  /* Unavailable: name the administered brands from the picker
     entries (data the shell already holds truthfully) and say the
     counts could not be read. No counts, no open control: opening
     stays a picker action from here. */
  const named = hubPickerEntries.filter(e => e.role === 'admin');
  const cards = named.map(e => `<article class="card overview-card"><h2>${esc(e.name || e.tenant)}</h2><p class="quiet">Counts unavailable. Open this brand from the picker to see its hub.</p></article>`).join('');
  return `<p class="overview-note">Overview unavailable. The live read did not complete, so no counts are shown.</p><div class="overview-list">${cards}</div>`;
}
/* Admin Board View (2026-12-06, plan/ADMIN-BOARD-VIEW-DESIGN.md):
   a second view on the admin overview beside the cards: one
   column per administered brand in a horizontally scrolling row,
   each column headed by the brand's facts and carrying a
   vertical journey timeline. Collapsed, a timeline reads now,
   next, then the completed history most recent first; the
   column's expand control inserts the full remaining sequence
   between next and history, and collapsing restores the short
   form. Sort and filters are dropdowns (Canonical UI Standard
   2). Everything derives from the overview payload's board
   projection, whose current and next steps are the server-side
   mirror of the client hub's own hero computation, so a column
   can never disagree with the client's hub. View state (mode,
   sort, filters, expanded columns) lives in page memory only:
   the session, never persisted. */
let overviewViewMode = 'cards';
let boardSortMode = 'newest';
let boardPhaseFilter = 'all';
let boardAttentionFilter = 'all';
const boardExpandedTenants = new Set();
const BOARD_PHASE_OPTIONS = [
  ['all', 'All phases'], ['onboarding', 'Onboarding'], ['branding', 'Branding'], ['webdev', 'Web Dev'],
  ['hqbuild', 'HQ Build'], ['aiengine', 'AI Engine'], ['smbuild', 'SM Build'], ['white_label', 'White Label'],
];
const BOARD_STUCK_MS = 14 * 24 * 3600 * 1000;
function getOverviewViewMode(){ return overviewViewMode; }
function setOverviewViewMode(mode){
  overviewViewMode = mode === 'board' ? 'board' : 'cards';
  renderFocus('admin-overview', activeSceneId());
}
function getBoardState(){ return { sort: boardSortMode, phase: boardPhaseFilter, attention: boardAttentionFilter, expanded: [...boardExpandedTenants] }; }
function setBoardSort(value){
  boardSortMode = ['newest', 'oldest', 'progress-desc', 'progress-asc', 'name'].includes(value) ? value : 'newest';
  renderFocus('admin-overview', activeSceneId());
}
function setBoardPhaseFilter(value){
  boardPhaseFilter = value || 'all';
  renderFocus('admin-overview', activeSceneId());
}
function setBoardAttentionFilter(value){
  boardAttentionFilter = value || 'all';
  renderFocus('admin-overview', activeSceneId());
}
function toggleBoardColumn(tenant){
  if(boardExpandedTenants.has(tenant)) boardExpandedTenants.delete(tenant);
  else boardExpandedTenants.add(tenant);
  renderFocus('admin-overview', activeSceneId());
}
function overviewToolbarHtml(){
  const view = `<label class="board-control">View <select class="board-select" data-board-view aria-label="Overview view"><option value="cards"${overviewViewMode === 'cards' ? ' selected' : ''}>Cards</option><option value="board"${overviewViewMode === 'board' ? ' selected' : ''}>Board</option></select></label>`;
  if(overviewViewMode !== 'board') return `<div class="board-toolbar">${view}</div>`;
  const sortOptions = [['newest', 'Newest clients'], ['oldest', 'Oldest clients'], ['progress-desc', 'Progress, high to low'], ['progress-asc', 'Progress, low to high'], ['name', 'Brand name A to Z']]
    .map(([v, l]) => `<option value="${v}"${boardSortMode === v ? ' selected' : ''}>${l}</option>`).join('');
  const phaseOptions = BOARD_PHASE_OPTIONS
    .map(([v, l]) => `<option value="${v}"${boardPhaseFilter === v ? ' selected' : ''}>${l}</option>`).join('');
  const attentionOptions = [['all', 'All clients'], ['stuck', 'Stuck'], ['helpdesk', 'Help Desk appointment upcoming']]
    .map(([v, l]) => `<option value="${v}"${boardAttentionFilter === v ? ' selected' : ''}>${l}</option>`).join('');
  return `<div class="board-toolbar">${view}<label class="board-control">Sort <select class="board-select" data-board-sort aria-label="Sort brands">${sortOptions}</select></label><label class="board-control">Phase <select class="board-select" data-board-phase aria-label="Filter by phase">${phaseOptions}</select></label><label class="board-control">Attention <select class="board-select" data-board-attention aria-label="Filter by attention">${attentionOptions}</select></label></div>`;
}
function boardIsStuck(entry){
  const b = entry && entry.board;
  if(!b) return false;
  const ref = b.lastProgressAt || b.provisionedAt;
  if(!ref) return false;
  const t = Date.parse(ref);
  return !Number.isNaN(t) && (Date.now() - t) >= BOARD_STUCK_MS;
}
function boardVisibleEntries(){
  let list = (Array.isArray(hubOverviewEntries) ? hubOverviewEntries : []).slice();
  if(boardPhaseFilter !== 'all') list = list.filter(e => !!(e.board && e.board.currentPhase && e.board.currentPhase.key === boardPhaseFilter));
  if(boardAttentionFilter === 'stuck') list = list.filter(boardIsStuck);
  if(boardAttentionFilter === 'helpdesk') list = list.filter(e => !!(e.board && e.board.helpDeskUpcoming));
  const byName = (a, b) => String(a.name || a.tenant).localeCompare(String(b.name || b.tenant));
  const since = (e) => { const t = e.board && e.board.clientSince ? Date.parse(e.board.clientSince) : NaN; return Number.isNaN(t) ? null : t; };
  const pct = (e) => (e.board ? e.board.progress.percent : -1);
  if(boardSortMode === 'progress-desc') list.sort((a, b) => (pct(b) - pct(a)) || byName(a, b));
  else if(boardSortMode === 'progress-asc') list.sort((a, b) => (pct(a) - pct(b)) || byName(a, b));
  else if(boardSortMode === 'name') list.sort(byName);
  else {
    /* Client-age sorts, Newest (the default) and Oldest (sort
       fix, 2026-12-06): clientSince is the client's evidenced
       start (the earliest dated completed step). A tenant with
       no dated completed step carries null and sorts LAST in
       both directions; dated ties and the dateless keep
       served-directory order (the index tiebreak), never an
       alphabetical shuffle. */
    const dir = boardSortMode === 'oldest' ? 1 : -1;
    list = list.map((e, i) => ({ e, i })).sort((x, y) => {
      const a = since(x.e), b = since(y.e);
      if(a == null && b == null) return x.i - y.i;
      if(a == null) return 1;
      if(b == null) return -1;
      return dir * (a - b) || (x.i - y.i);
    }).map(({ e }) => e);
  }
  return list;
}
function boardStepWhen(step){
  if(step.held) return 'On hold';
  if(step.date) return String(step.date) + (step.dateEstimated ? ' est.' : '');
  return '';
}
function boardStepHtml(step, kind, tenant){
  const cls = kind === 'done' ? 'done' : kind === 'now' ? 'now' : 'todo';
  const tag = kind === 'now' ? '<span class="board-step-tag">Now</span>' : kind === 'next' ? '<span class="board-step-tag">Next</span>' : '';
  const when = boardStepWhen(step);
  const admin = tenant ? stepAdminStepHtml(`board:${tenant}`, tenant, step, step.track) : '';
  /* The step's own title row is the Guide toggle (Hayden,
     2026-12-06 live review), same as the hub's Full journey
     view; the expanded widget renders beneath the row. */
  const guideAttrs = tenant ? stepGuideAttrs(`board:${tenant}`, tenant, step && step.key) : '';
  return `<div class="journey-mile ${cls} board-mile${guideAttrs ? ' step-guide-title' : ''}"${guideAttrs}><span class="journey-mile-title"><span class="journey-dot"></span>${esc(step.title || '')}${stepGuideChevron(guideAttrs)}</span>${tag}${when ? `<span class="journey-when">${esc(when)}</span>` : ''}</div>${admin}`;
}
function boardHistorySteps(entry){
  /* Completed history, most recent first: dated steps by date
     descending, then dateless completions in journey order. */
  const steps = entry.board && Array.isArray(entry.board.steps) ? entry.board.steps : [];
  const done = steps.filter(s => s.status === 'done');
  const dated = done.filter(s => s.date && !Number.isNaN(Date.parse(s.date)))
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  const dateless = done.filter(s => !(s.date && !Number.isNaN(Date.parse(s.date))));
  return [...dated, ...dateless];
}
function boardRemainingSteps(entry){
  /* The full remaining sequence after the next step, in journey
     order: every open step past the current one, minus the next
     step itself (the collapsed form already shows it). */
  const steps = entry.board && Array.isArray(entry.board.steps) ? entry.board.steps : [];
  const curIdx = steps.findIndex(s => s.status === 'current');
  if(curIdx < 0) return [];
  return steps.slice(curIdx + 1).filter(s => s.status !== 'done').slice(1);
}
function boardTimelineHtml(entry){
  const b = entry.board;
  const parts = [];
  if(b.currentStep) parts.push(boardStepHtml(b.currentStep, 'now', entry.tenant));
  if(b.nextStep) parts.push(boardStepHtml(b.nextStep, 'next', entry.tenant));
  if(!b.currentStep && !b.nextStep && b.progress.total > 0 && b.progress.done === b.progress.total){
    parts.push('<p class="board-all-done">Every step complete</p>');
  }
  if(boardExpandedTenants.has(entry.tenant)){
    for(const s of boardRemainingSteps(entry)) parts.push(boardStepHtml(s, 'todo', entry.tenant));
  }
  const history = boardHistorySteps(entry);
  if(history.length){
    /* The completed history is a collapsible group (Hayden,
       2026-12-06): the "Completed · N" toggle heads it, and
       collapsing hides the done rows in this column only;
       Now/Next and the remaining-sequence expand are
       unaffected. */
    parts.push(completedToggleHtml(`board:${entry.tenant}`, history.length));
    if(!isCompletedCollapsed(`board:${entry.tenant}`)){
      for(const s of history) parts.push(boardStepHtml(s, 'done', entry.tenant));
    }
  }
  return parts.join('');
}
function boardColumnHtml(entry){
  const name = esc(entry.name || entry.tenant);
  const open = `<div class="screen-actions"><button class="btn primary" type="button" data-overview-tenant="${esc(entry.tenant)}">Open hub</button></div>`;
  if(!entry.stateAvailable || !entry.board){
    return `<article class="board-col"><h3>${name}</h3><p class="quiet">State not wired yet</p>${open}</article>`;
  }
  const b = entry.board;
  const phaseLabel = b.currentPhase ? b.currentPhase.label : (b.progress.total > 0 && b.progress.done === b.progress.total ? 'Complete' : null);
  const expanded = boardExpandedTenants.has(entry.tenant);
  const hasMore = boardRemainingSteps(entry).length > 0;
  return `<article class="board-col"><header class="board-head"><h3>${name}</h3>${b.owner ? `<p class="board-owner">${esc(b.owner)}</p>` : ''}${phaseLabel ? `<p class="quiet">Phase: ${esc(phaseLabel)}</p>` : ''}<p>Progress ${b.progress.percent}%</p><div class="progress"><div class="bar" role="progressbar" aria-label="Progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${b.progress.percent}" style="width:${b.progress.percent}%"></div></div><p>Milestones ${b.progress.done} of ${b.progress.total}</p><p>Badges ${b.badges.earned} of ${b.badges.total}</p>${b.helpDeskUpcoming ? '<p class="board-hd">Help Desk appointment upcoming</p>' : ''}${open}</header>${hasMore ? `<button type="button" class="btn small ghost board-toggle" data-board-toggle="${esc(entry.tenant)}" aria-expanded="${expanded ? 'true' : 'false'}">${expanded ? 'Show less' : 'Show full timeline'}</button>` : ''}<div class="board-timeline">${boardTimelineHtml(entry)}</div></article>`;
}
function boardHtml(){
  const visible = boardVisibleEntries();
  const filtered = boardPhaseFilter !== 'all' || boardAttentionFilter !== 'all';
  const count = filtered ? `<p class="overview-note">Showing ${visible.length} of ${hubOverviewEntries.length} brands</p>` : '';
  if(!visible.length){
    return `${count}<article class="card"><h2>No brands match</h2><p>No administered brand fits the current filters.</p></article>`;
  }
  return `${count}<div class="board-wrap"><button type="button" class="board-nav board-nav-prev" data-board-scroll="-1" aria-label="Scroll the board left">‹</button><div class="board-scroll"><div class="board-row">${visible.map(boardColumnHtml).join('')}</div></div><button type="button" class="board-nav board-nav-next" data-board-scroll="1" aria-label="Scroll the board right">›</button></div>`;
}
/* Board side-scroll navigation (Hayden, 2026-12-06 evening
   live review: the strip scrolled in theory but could not
   actually be navigated across). Three aids, Board view only:
   edge-pinned chevron buttons that page the strip by roughly
   one column per click and dim at the end they cannot move
   past; drag-to-scroll on the strip itself (Hayden's standing
   rule: every swipe also works as a drag); and a visible,
   styled horizontal scrollbar (styles.css). The helpers are
   element-first so the harness can drive them with a stub
   strip: boardColumnStep measures the first column (the CSS
   contract, 264px column + 12px row gap, is the fallback),
   boardScrollTarget clamps the destination to the strip's
   ends, and boardNavState reports which ends are reached.
   LIVE FAILURE AND FIX (2026-12-06, lane owner's real-browser
   check of the first ship): the chevrons rendered permanently
   disabled and the next chevron sat at the far end of the
   content. Root cause was layout, not these helpers: the
   focus shell is a grid whose single implicit column sized
   to the board's max-content, so .focus-body, .board-wrap,
   and the strip itself grew to the full content width
   (measured 4,658px in a 1,174px shell), the strip never
   overflowed (scrollWidth == clientWidth), the scene became
   the horizontal scroller instead, and state computed at
   bind time (scene still display:none) read the same
   no-overflow. Fixed at the root in styles.css
   (.focus-shell gets grid-template-columns:minmax(0,1fr)
   and .focus-body gets min-width:0, so the strip is
   constrained to the shell and overflows for real). The
   board row itself carries width:max-content and 56px of
   inline padding at both ends, which makes those gutters
   part of the scrollable content and keeps the first and
   last columns clear of the mid-height chevrons at both
   scroll ends. The nav state is re-measured after the
   scene shows, on scroll, on resize, and after paging
   (boardNavRefreshSoon). */
const BOARD_COLUMN_FALLBACK_PX = 264;
const BOARD_COLUMN_GAP_PX = 12;
function boardColumnStep(strip){
  let w = 0;
  if(strip && typeof strip.querySelector === 'function'){
    const col = strip.querySelector('.board-col');
    if(col && typeof col.getBoundingClientRect === 'function') w = col.getBoundingClientRect().width || 0;
  }
  return (w > 0 ? w : BOARD_COLUMN_FALLBACK_PX) + BOARD_COLUMN_GAP_PX;
}
function boardScrollMax(strip){
  if(!strip) return 0;
  return Math.max(0, (strip.scrollWidth || 0) - (strip.clientWidth || 0));
}
function boardScrollTarget(strip, dir){
  if(!strip) return 0;
  const step = boardColumnStep(strip) * (dir < 0 ? -1 : 1);
  return Math.min(boardScrollMax(strip), Math.max(0, (strip.scrollLeft || 0) + step));
}
function boardNavState(strip){
  if(!strip) return { atStart: true, atEnd: true };
  return { atStart: (strip.scrollLeft || 0) <= 0, atEnd: (strip.scrollLeft || 0) >= boardScrollMax(strip) };
}
function scrollBoardBy(dir, strip){
  const el = strip || (typeof document !== 'undefined' && typeof document.querySelector === 'function' ? document.querySelector('.board-scroll') : null);
  if(!el) return null;
  el.scrollLeft = boardScrollTarget(el, dir);
  updateBoardNavButtons(el);
  boardNavRefreshSoon();
  return el.scrollLeft;
}
/* Nav state must be (re)measured only once the strip is laid
   out: setFocus binds (and measures) while the focus scene is
   still display:none, where every metric reads 0 and both
   chevrons compute as disabled, and a viewport resize changes
   the overflow without any scroll event. This schedules the
   same measurement for the next frame, when layout is real;
   in non-browser hosts it runs immediately. The window resize
   hook is bound once, the first time a strip is bound. */
function boardNavRefreshSoon(){
  if(typeof requestAnimationFrame === 'function'){ requestAnimationFrame(() => { updateBoardNavButtons(); }); }
  else { updateBoardNavButtons(); }
}
let boardResizeHookBound = false;
function bindBoardResizeHook(){
  if(boardResizeHookBound) return;
  boardResizeHookBound = true;
  if(typeof window !== 'undefined' && window && typeof window.addEventListener === 'function'){
    window.addEventListener('resize', () => { updateBoardNavButtons(); });
  }
}
function updateBoardNavButtons(strip){
  if(typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
  const el = strip || (typeof document.querySelector === 'function' ? document.querySelector('.board-scroll') : null);
  const st = boardNavState(el);
  document.querySelectorAll('[data-board-scroll]').forEach(btn => {
    btn.disabled = Number(btn.dataset.boardScroll || 0) < 0 ? st.atStart : st.atEnd;
  });
}
/* Drag-to-scroll on the board strip: a press that travels
   horizontally scrolls the strip instead of activating what
   it started on. The press records its start point and the
   strip's scroll position; travel past the same 6px threshold
   the step-guide tap guard uses marks the gesture a drag,
   the strip follows the travel, and release arms a one-shot
   click guard: the click the browser fires on release is
   swallowed at the strip in the capture phase, so it never
   reaches the step title rows, the Completed toggles, the
   column expand, or Open hub. A press that never travels is
   a clean tap and clicks through untouched, and a press that
   starts on a form field starts no drag at all (text
   selection in the step admin form keeps working). Touch
   keeps its native swipe scroll; the pointer handlers cover
   mouse and pen drags.
   NO POINTER CAPTURE ON PRESS (2026-12-06 live fix): taking
   capture in boardDragPress retargets the whole gesture,
   including the release click, to the strip element, so a
   clean tap's click never reaches the title rows' and
   toggles' own listeners and every control inside the strip
   goes dead. Capture is taken only in boardDragMove, at the
   moment a gesture becomes a real drag, so the drag tracks
   smoothly while a tap stays a normal click on its target. */
let boardDrag = null;
let boardDragGuardUntil = 0;
function boardDragPress(strip, ev){
  if(!strip || !ev || !Number.isFinite(ev.clientX)) return false;
  if(ev.pointerType === 'mouse' && Number.isFinite(ev.button) && ev.button !== 0) return false;
  const t = ev.target;
  if(t && typeof t.closest === 'function' && t.closest('input, textarea, select')) return false;
  boardDrag = { strip, startX: ev.clientX, startLeft: strip.scrollLeft || 0, dragged: false, pointerId: ev.pointerId, captured: false };
  return true;
}
function boardDragMove(strip, ev){
  if(!boardDrag || boardDrag.strip !== strip || !ev || !Number.isFinite(ev.clientX)) return false;
  const dx = ev.clientX - boardDrag.startX;
  if(Math.abs(dx) > 6 && !boardDrag.dragged){
    boardDrag.dragged = true;
    /* The gesture is a drag now, and only now: take pointer
       capture so the strip keeps receiving the move/up events
       even if the pointer leaves it. Capture taken at press
       time would retarget a clean tap's click to the strip
       and kill the controls inside it (see the block comment
       above); capture taken here only affects a gesture whose
       click the guard below swallows anyway. */
    if(!boardDrag.captured && typeof strip.setPointerCapture === 'function' && boardDrag.pointerId !== undefined){
      try { strip.setPointerCapture(boardDrag.pointerId); boardDrag.captured = true; } catch(e) { /* capture is a nicety, not a requirement */ }
    }
  }
  if(boardDrag.dragged){
    strip.scrollLeft = Math.min(boardScrollMax(strip), Math.max(0, boardDrag.startLeft - dx));
    if(strip.classList && typeof strip.classList.add === 'function') strip.classList.add('board-dragging');
    updateBoardNavButtons(strip);
  }
  return boardDrag.dragged;
}
function boardDragRelease(strip){
  if(!boardDrag || boardDrag.strip !== strip) return false;
  const wasDrag = boardDrag.dragged;
  boardDrag = null;
  if(strip && strip.classList && typeof strip.classList.remove === 'function') strip.classList.remove('board-dragging');
  if(wasDrag) boardDragGuardUntil = Date.now() + 800;
  return wasDrag;
}
function boardDragClickGuard(strip){
  if(boardDragGuardUntil && Date.now() <= boardDragGuardUntil){ boardDragGuardUntil = 0; return true; }
  return false;
}
/* Notifications (2026-12-01,
   plan/ADMIN-OVERVIEW-AND-NOTIFICATIONS-PLAN.md section 2.7;
   contract in plan/NOTIFICATIONS-SHARED-CONTRACT-PENDING.md): the
   bell and notification center over the shared store's three
   routes (GET /api/notifications, POST /api/notifications/read-all,
   POST /api/notifications/{id}/state), mirroring the HWHQ center:
   HQ + type filters, an Active/Archived toggle, mark-all-read, and
   per-row Read / Archive / Ignore / Report actions. The store is
   scoped server-side to the caller's own identity; the shell only
   ever renders what its own read returned.
   FAIL CLOSED: the read answers 501 notifications_not_configured
   until the store is wired at activation. On a 501 the loader
   marks the feature unavailable and the bell does not render at
   all (the task brief's rule; plan 2.7's earlier "badgeless bell"
   wording is superseded by it). Any other failure changes nothing:
   the last good read stays on screen rather than a guessed one. */
let hubNotifications = null;
let hubNotifUnread = 0;
let hubNotifAvailable = false;
/* A read that was attempted and failed (not the 501 feature-off
   answer): the bell shows its honest unavailable state instead of
   vanishing, so a broken read never reads as no news (RES-0001
   Phase 4, 2026-12-12). */
let hubNotifFailed = false;
function getNotifFailed(){ return hubNotifFailed; }
/* Ranked order (RES-0001 Phase 4): needs-attention first (list
   deadlines, going-stale, payment/term), then unread, then the
   rest; the served order stands inside each rank. Duplicates
   collapse on type + tenant + ref where the payload carries a
   ref (the subject key); a payload without one is never merged
   on a guess. Pure: the harness exercises it directly. */
const NOTIF_ATTENTION_TYPES = ['list_deadline', 'stale_lead', 'payment_term'];
function notifRank(n){
  if(n && NOTIF_ATTENTION_TYPES.includes(n.type)) return 0;
  if(n && n.state === 'unread') return 1;
  return 2;
}
function rankedNotifications(list){
  const seen = new Set();
  const kept = [];
  for(const n of (Array.isArray(list) ? list : [])){
    if(!n) continue;
    if(typeof n.ref === 'string' && n.ref){
      const key = `${n.type || ''}|${n.tenant || ''}|${n.ref}`;
      if(seen.has(key)) continue;
      seen.add(key);
    }
    kept.push(n);
  }
  return kept.map((n, i) => ({ n, i, r: notifRank(n) })).sort((a, b) => (a.r - b.r) || (a.i - b.i)).map(o => o.n);
}
let hubNotifFilter = { type: 'all', view: 'active' };
let hubNotifScope = 'all';
let hubNotifFromPicker = false;
let notifBadgeEl = null;
/* Visual fix pass (2026-12-02): filter and view changes re-render
   at once under a loading note, then again when the read lands.
   The store round trip takes seconds (it is Notion-backed), and
   the old handlers awaited it before rendering anything, so the
   Archived toggle looked like it had ignored the first click and
   only answered a second one. hubNotifLoadSeq keeps a slow read
   from an earlier tap from overwriting a newer tap's render. */
let hubNotifLoading = false;
let hubNotifLoadSeq = 0;
const NOTIF_TYPE_LABELS = { system_update: 'System update', new_leads: 'New leads', list_deadline: 'List deadline', help_desk_call: 'Help Desk', concierge_response: 'Concierge', payment_term: 'Payment or term', stale_lead: 'Going stale' };
const NOTIF_FILTERS = [['all', 'All'], ['system_update', 'System updates'], ['new_leads', 'New leads'], ['list_deadline', 'List deadlines'], ['help_desk_call', 'Help Desk'], ['concierge_response', 'Concierge'], ['payment_term', 'Payments & terms'], ['stale_lead', 'Going stale']];
const NOTIF_SOURCE_LABELS = { hwhq: 'HWHQ', client_hub: 'Client Hub' };
function getHubNotifications(){ return hubNotifications; }
function getHubNotifUnread(){ return hubNotifUnread; }
function getNotifAvailable(){ return hubNotifAvailable; }
/* Notifications read, the loadPickerBadges posture hardened: it
   never throws (callers include the session check and tenant
   entry, which must never fail over a notifications read), a 501
   retires the feature for the session, and any other failure
   leaves the current state untouched. */
async function loadNotifications(fetchFn, scope){
  /* Demo mode (Standard 7): the center reads the in-memory demo
     seed through the same filter the live read applies server
     side. No token exists and no request is made. */
  if(hubDemoMode){
    hubNotifAvailable = true;
    hubNotifications = demoFilterNotifications();
    hubNotifUnread = demoUnreadCount();
    updateNotifVisibility(activeSceneId());
    return hubNotifications;
  }
  if(!hubSessionToken){
    hubNotifAvailable = false;
    hubNotifFailed = false;
    hubNotifications = null;
    hubNotifUnread = 0;
    updateNotifVisibility(activeSceneId());
    return null;
  }
  const cfg = authConfig();
  if(!cfg || !cfg.client_hub_api_base) return hubNotifications;
  const doFetch = fetchFn || (typeof window !== 'undefined' ? window.fetch : null);
  if(!doFetch) return hubNotifications;
  const tenantScope = scope || hubNotifScope || 'all';
  const query = `tenant=${encodeURIComponent(tenantScope)}&type=${encodeURIComponent(hubNotifFilter.type)}&view=${encodeURIComponent(hubNotifFilter.view)}`;
  try{
    const res = await doFetch(`${cfg.client_hub_api_base}/api/notifications?${query}`, { headers: { Authorization: `Bearer ${hubSessionToken}` } });
    if(res.status === 501){
      hubNotifAvailable = false;
      hubNotifFailed = false;
      hubNotifications = null;
      hubNotifUnread = 0;
      updateNotifVisibility(activeSceneId());
      return null;
    }
    if(res.status !== 200){ hubNotifFailed = true; updateNotifVisibility(activeSceneId()); return hubNotifications; }
    const body = await res.json();
    hubNotifAvailable = true;
    hubNotifFailed = false;
    hubNotifications = Array.isArray(body.notifications) ? body.notifications : [];
    hubNotifUnread = Number(body.unreadCount) || 0;
    hubNotifScope = tenantScope;
  }catch(e){ hubNotifFailed = true; }
  updateNotifVisibility(activeSceneId());
  return hubNotifications;
}
async function openNotifications(fetchFn){
  /* Back from the center returns to the picker when it was opened
     there (the picker is a focused screen with no focus screen of
     its own), otherwise to wherever Back normally lands. */
  hubNotifFromPicker = activeSceneId() === 'scene-focus' && hubFocusScreen === null;
  await loadNotifications(fetchFn || null, hubNotifScope);
  return renderFocus('notifications', activeSceneId());
}
function notifDateLabel(iso){
  if(!iso) return '';
  const d = new Date(iso);
  if(Number.isNaN(d.getTime())) return '';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}
function notificationRowHtml(n){
  const meta = [NOTIF_TYPE_LABELS[n.type] || 'Update', NOTIF_SOURCE_LABELS[n.source] || 'HWHQ', n.tenantName || '', notifDateLabel(n.createdAt)].filter(Boolean).join(' · ');
  const actions = [];
  if(n.state === 'unread') actions.push(`<button class="btn small ghost" type="button" data-notif-action="read" data-notif-id="${esc(n.id)}">Read</button>`);
  if(hubNotifFilter.view !== 'archived') actions.push(`<button class="btn small ghost" type="button" data-notif-action="archived" data-notif-id="${esc(n.id)}">Archive</button>`);
  actions.push(`<button class="btn small ghost" type="button" data-notif-action="ignored" data-notif-id="${esc(n.id)}">Ignore</button>`);
  actions.push(`<button class="btn small ghost" type="button" data-notif-action="reported" data-notif-id="${esc(n.id)}">Report</button>`);
  return `<article class="card notif-row${n.state === 'unread' ? ' unread' : ''}"><h3>${esc(n.title || 'Update')}</h3>${n.body ? `<p>${esc(n.body)}</p>` : ''}<p class="quiet">${esc(meta)}</p><div class="screen-actions">${actions.join('')}</div></article>`;
}
function notificationsHtml(){
  if(!hubNotifAvailable){
    if(hubNotifFailed){
      return `<article class="card"><h2>Notifications could not be loaded</h2><p>Your updates could not be loaded just now. Head back and open Notifications again in a moment.</p></article>`;
    }
    return `<article class="card"><h2>Notifications are not available yet</h2><p>Your updates will appear here once notifications are switched on for your hub.</p></article>`;
  }
  /* Canonical filter standard (Hayden, 2026-12-03): any filter with
     more than one option is a dropdown, on every HaydenWorks webapp.
     The type filter (eight options) and the Active/Archived view
     filter are both selects; Mark all read stays a button because it
     is an action, not a filter. */
  const typeOptions = NOTIF_FILTERS.map(([key, label]) => `<option value="${key}"${hubNotifFilter.type === key ? ' selected' : ''}>${label}</option>`).join('');
  const typeSelect = `<label class="notif-filter-label">Type <select class="notif-filter-select" data-notif-filter-select aria-label="Filter notifications by type">${typeOptions}</select></label>`;
  const viewSelect = `<label class="notif-filter-label">View <select class="notif-filter-select" data-notif-view-select aria-label="Choose active or archived notifications"><option value="active"${hubNotifFilter.view === 'active' ? ' selected' : ''}>Active</option><option value="archived"${hubNotifFilter.view === 'archived' ? ' selected' : ''}>Archived</option></select></label>`;
  const readAll = hubNotifUnread > 0 ? `<button class="btn small ghost" type="button" data-notif-read-all="1">Mark all read</button>` : '';
  const rows = rankedNotifications(hubNotifications || []).map(notificationRowHtml).join('');
  const empty = hubNotifFilter.view === 'archived'
    ? `<article class="card"><h2>Nothing archived</h2><p>Updates you archive will be kept here.</p></article>`
    : `<article class="card"><h2>You are all caught up</h2><p>New updates from your brands and the HaydenWorks team will appear here.</p></article>`;
  const loading = `<article class="card"><h2>Loading updates</h2><p>Your updates are loading.</p></article>`;
  /* Visual fix pass (2026-12-02): Mark all read rides in the same
     group as the Active and Archived toggle instead of sitting
     alone at the far right of its own row when the row wraps. */
  return `<div class="notif-filters">${typeSelect}${viewSelect}</div><div class="notif-tools"><div class="pills">${readAll}</div></div><div class="notif-list">${hubNotifLoading ? loading : (rows || empty)}</div>`;
}
/* Filter and view changes (visual fix pass, 2026-12-02): the new
   filter applies and the center re-renders immediately under a
   loading note, so the toggle answers the first click; the read
   then lands and the center re-renders with its rows. A tap that
   is superseded by a newer one does not render over it. */
async function refreshNotificationsView(nextFilter){
  hubNotifFilter = nextFilter;
  const seq = ++hubNotifLoadSeq;
  hubNotifLoading = true;
  if(hubFocusScreen === 'notifications') renderFocus('notifications', focusOrigin);
  await loadNotifications(null, hubNotifScope);
  if(seq !== hubNotifLoadSeq) return;
  hubNotifLoading = false;
  if(hubFocusScreen === 'notifications') renderFocus('notifications', focusOrigin);
}
/* One state change through the shared route, then a refresh so
   the badge and the center agree with the store. A failed change
   leaves the screen as it was. */
async function setNotificationState(id, state, fetchFn){
  /* Demo mode (Standard 7): the state change lands on the
     in-memory demo seed only, and the center and badge re-derive
     from it. Nothing is posted and nothing persists. */
  if(hubDemoMode){
    const n = (demoNotificationsSeed || []).find(x => x && x.id === id);
    if(n) n.state = state;
    hubNotifications = demoFilterNotifications();
    hubNotifUnread = demoUnreadCount();
    updateNotifVisibility(activeSceneId());
    if(hubFocusScreen === 'notifications') renderFocus('notifications', focusOrigin);
    return true;
  }
  const cfg = authConfig();
  if(!cfg || !cfg.client_hub_api_base || !hubSessionToken || !id) return false;
  const doFetch = fetchFn || (typeof window !== 'undefined' ? window.fetch : null);
  if(!doFetch) return false;
  /* Optimistic apply (RES-0001 Phase 4): the row and the badge
     move at once; the snapshot restores them whole if the write
     does not land. In the Active view an archived row leaves the
     list at once, as the server's own filter would show it. */
  const snapshot = { list: hubNotifications, unread: hubNotifUnread };
  if(Array.isArray(hubNotifications)){
    const target = hubNotifications.find(n => n && n.id === id);
    if(target){
      const wasUnread = target.state === 'unread';
      hubNotifications = hubNotifications
        .map(n => (n && n.id === id) ? { ...n, state } : n)
        .filter(n => !(hubNotifFilter.view === 'active' && n && n.id === id && state === 'archived'));
      if(wasUnread && state !== 'unread') hubNotifUnread = Math.max(0, hubNotifUnread - 1);
      updateNotifVisibility(activeSceneId());
      if(hubFocusScreen === 'notifications') renderFocus('notifications', focusOrigin);
    }
  }
  try{
    const res = await doFetch(`${cfg.client_hub_api_base}/api/notifications/${encodeURIComponent(id)}/state`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${hubSessionToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ state }),
    });
    if(res.status !== 200) throw new Error('state write did not land');
  }catch(e){
    hubNotifications = snapshot.list;
    hubNotifUnread = snapshot.unread;
    updateNotifVisibility(activeSceneId());
    if(hubFocusScreen === 'notifications') renderFocus('notifications', focusOrigin);
    return false;
  }
  await loadNotifications(doFetch, hubNotifScope);
  if(hubFocusScreen === 'notifications') renderFocus('notifications', focusOrigin);
  return true;
}
async function markAllNotificationsRead(fetchFn){
  /* Demo mode (Standard 7): mark-all-read settles on the
     in-memory demo seed only. */
  if(hubDemoMode){
    (demoNotificationsSeed || []).forEach(n => { if(n && n.state === 'unread') n.state = 'read'; });
    hubNotifications = demoFilterNotifications();
    hubNotifUnread = demoUnreadCount();
    updateNotifVisibility(activeSceneId());
    if(hubFocusScreen === 'notifications') renderFocus('notifications', focusOrigin);
    return true;
  }
  const cfg = authConfig();
  if(!cfg || !cfg.client_hub_api_base || !hubSessionToken) return false;
  const doFetch = fetchFn || (typeof window !== 'undefined' ? window.fetch : null);
  if(!doFetch) return false;
  /* Optimistic apply, same discipline as the single-row change. */
  const snapshot = { list: hubNotifications, unread: hubNotifUnread };
  if(Array.isArray(hubNotifications)){
    hubNotifications = hubNotifications.map(n => (n && n.state === 'unread') ? { ...n, state: 'read' } : n);
    hubNotifUnread = 0;
    updateNotifVisibility(activeSceneId());
    if(hubFocusScreen === 'notifications') renderFocus('notifications', focusOrigin);
  }
  try{
    const res = await doFetch(`${cfg.client_hub_api_base}/api/notifications/read-all`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${hubSessionToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(hubNotifScope === 'all' ? {} : { tenant: hubNotifScope }),
    });
    if(res.status !== 200) throw new Error('read-all did not land');
  }catch(e){
    hubNotifications = snapshot.list;
    hubNotifUnread = snapshot.unread;
    updateNotifVisibility(activeSceneId());
    if(hubFocusScreen === 'notifications') renderFocus('notifications', focusOrigin);
    return false;
  }
  await loadNotifications(doFetch, hubNotifScope);
  if(hubFocusScreen === 'notifications') renderFocus('notifications', focusOrigin);
  return true;
}
/* The picker is a focused screen in the menu's style, reached through
   the same setFocus path as every other focused screen (heading
   focus per Phase 7). Its Back path returns to Secure Access when
   no tenant has been opened yet; once a brand's state has loaded
   in this session, Back returns to that brand's dashboard instead
   (deeper-pass fix, 2026-12-01: the picker reached through Switch
   brand used to land the user on the Login screen even with a hub
   open). hubStateTenant carries exactly that fact, and sign-out
   clears it, so a signed-out session never points Back at a
   dashboard. */
function renderTenantPicker(){
  focusOrigin = hubStateTenant ? 'scene-menu' : 'scene-access';
  hubFocusScreen = null;
  return setFocus('Choose your brand', 'Your HaydenWorks brands and projects', 'Pick the brand or project you want to open.', `<div class="picker-list">${pickerAdminEntryHtml()}${pickerSettingsEntryHtml()}${pickerEntriesHtml()}</div>`);
}
/* Switch refresh (picker-first build, 2026-11-25): re-resolve the
   memberships through /api/me, the same resolution the session check
   runs, so names and statuses on the picker are current when it
   re-opens (the HWHQ Switch pattern). A failed refresh, or one that
   resolves to no served entry, keeps the last known entries rather
   than stranding a signed-in user on an empty picker; a good
   refresh replaces the entries wholesale and the badges are re-read
   against them by loadPickerBadges. */
async function refreshPickerEntries(fetchFn){
  const cfg = authConfig();
  if(!cfg || !cfg.client_hub_api_base || !hubSessionToken) return hubPickerEntries;
  const doFetch = fetchFn || (typeof window !== 'undefined' ? window.fetch : null);
  if(!doFetch) return hubPickerEntries;
  try{
    const res = await doFetch(`${cfg.client_hub_api_base}/api/me`, { headers: { Authorization: `Bearer ${hubSessionToken}` } });
    if(res.status !== 200) return hubPickerEntries;
    let body = {};
    try{ body = await res.json(); }catch(e){ body = {}; }
    const tenants = Array.isArray(body.tenants) ? body.tenants : [];
    const served = await servedTenantSlugs(doFetch, cfg);
    const servedSet = served && served.length ? served : (cfg.tenant_slug ? [cfg.tenant_slug] : []);
    const entries = tenants.filter(t => servedSet.includes(t.tenant));
    if(entries.length){
      hubMemberships = tenants;
      hubPickerEntries = entries;
      if(hubAuthIdentity) hubAuthIdentity = { email: body.email || hubAuthIdentity.email || '', tenants };
    }
  }catch(e){ /* keep the last known entries */ }
  return hubPickerEntries;
}
/* Switch path: re-resolve the memberships, refresh the badges, and
   re-open the picker. The session token is never touched here;
   switching brands is not signing out. */
async function showTenantPicker(fetchFn){
  await refreshPickerEntries(fetchFn || null);
  await loadPickerBadges(fetchFn || null);
  renderTenantPicker();
  await loadNotifications(fetchFn || null, 'all');
  return hubPickerEntries;
}
/* Entering a tenant: record the last-opened marker through the
   Phase 4 write contract (which clears the badge server-side for
   the next visit), then load the tenant's own workspace state
   (loadHubState) and only then commit the tenant, clear the badge
   locally, and open the menu. A failed marker write never blocks
   entry; the badge simply reappears next time rather than the user
   being locked out of their own hub over a bookkeeping write. A
   failed state load DOES block entry: the active tenant is left
   unchanged, so the shell never renders one tenant's state under
   another tenant's session, and the picker stays up so the same
   tap retries the load. */
async function selectPickerTenant(slug, fetchFn){
  const entry = hubPickerEntries.find(e => e.tenant === slug) || null;
  if(!entry) return null;
  const doFetch = fetchFn || (typeof window !== 'undefined' ? window.fetch : null);
  if(hubSessionToken){
    const cfg = authConfig();
    if(cfg && cfg.client_hub_api_base && doFetch){
      try{
        await doFetch(`${cfg.client_hub_api_base}/api/hub/writes`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${hubSessionToken}`, 'Content-Type': 'application/json', 'Idempotency-Key': newConciergeKey() },
          body: JSON.stringify({ tenant: slug, action: 'picker.tenant.open', data: {} })
        });
      }catch(e){ /* entry proceeds; see the note above */ }
    }
  }
  const loaded = await loadHubState(slug, doFetch);
  if(!loaded) return null;
  hubActiveTenant = slug;
  /* Help Desk tenant scoping (live fix, 2026-12-10): the loaded
     credit record belongs to the tenant it was loaded under, so
     entering a different tenant clears it wholesale; the Help
     Desk then loads this tenant's own record on open. */
  if(slug !== helpdeskDataTenant) resetHelpDeskState();
  entry.badge = 0;
  setHubAuthState('signed-in', hubAuthIdentity);
  showScene('scene-menu');
  /* Notifications: entering a brand scopes the bell to that brand
     (awaited, so the badge the user first sees is this brand's). */
  await loadNotifications(doFetch, slug);
  setStatus(`Opening ${entry.name || slug}.`);
  focusEl($('packageTitle'));
  return entry;
}
/* Login demo (Canonical UI Standard 7, Hayden 2026-12-10;
   plan/CANONICAL-UI-STANDARDS.md): the HWHQ login demo (live
   2026-12-08, Demo Funding Co) generalized to the Client Hub.
   "View the demo" sits under the sign-in form, reachable signed
   out, and opens this shell's real interface on an entirely
   fictional client: Harbor Lane Funding, invented whole for the
   demo (the fixture below is authored from scratch; no real
   tenant's state is read, copied, or derived, and every email,
   link, and counterparty in it is an example.com invention).
   The gates, and where each one is enforced:
   - No account, no sign-in, no authenticated API calls: entering
     the demo performs no fetch of any kind. The state, the
     notifications, the Help Desk record, and the concierge
     sessions are in-memory seeds built here; every loader that
     would normally call the function API checks hubDemoMode
     first (loadNotifications, loadHelpDesk, loadConciergeSessions,
     loadAppStatus) and serves its seed instead.
   - Demo pill and banner visible at all times: boot builds the
     fixed banner (the gold Demo pill rides in it), shown for
     exactly the demo's lifetime.
   - Interactions work in memory and persist nothing: navigation,
     journey views, filters, and notification state changes act
     on the seeds; the shell writes nothing to browser storage
     (it never does) and nothing to the server. Exit clears the
     whole mode through the shared sign-out reset, so the next
     real sign-in starts from the same clean state a cold load
     has: zero residue.
   - Contact and outbound actions are inert with the explicit
     notice (DEMO_CONTACT_NOTICE), in the HQ form: the write
     clients answer with demoNotice (submitConciergeInquiry,
     submitConceptPick, circuitWrite, submitAppReport,
     purchaseOptionClick, submitStepAdminAction), and every
     outbound link in the demo is intercepted at the document
     level in boot, so no Calendly booking, Drive folder, site,
     or source link can leave the demo either.
   - The Concierge float is absent (updateConciergeVisibility,
     openConciergePopup). App Status stays readable on a canned
     illustrative record; its Report submit is inert like every
     other contact action.
   - The demo is a CLIENT view only: the demo identity carries a
     client_operator role on the one fictional brand, the picker
     and Switch brand never render, and no admin surface (the
     overview, the step guide, the Board) can be reached. The
     constellation hero renders the fictional journey through the
     same payload builder a real sign-in uses, because the demo
     state commits through applyHubState like any loaded state. */
const DEMO_TENANT = 'demo-showcase';
const DEMO_NAME = 'Harbor Lane Funding';
const DEMO_OWNER = 'Dana Whitfield';
const DEMO_CONTACT_NOTICE = 'Demo mode: contact actions are off. Sign in to work your real hub.';
let hubDemoMode = false;
let demoNotificationsSeed = null;
let demoBannerEl = null;
let demoNoticeEls = null; /* { root, text, closeBtn } once boot builds the overlay */
function getHubDemoMode(){ return hubDemoMode; }
function demoDayLabel(daysAgo){
  const d = new Date(Date.now() - daysAgo * 86400000);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}
function demoIso(daysAgo){ return new Date(Date.now() - daysAgo * 86400000).toISOString(); }
/* The fictional workspace, in the served v1.3 state format, built
   fresh on every entry (dates relative to now, so the demo always
   reads like a live mid-journey hub): Onboarding and Branding
   complete, Web Dev in progress on the concept design, HQ Build
   ahead, the White Label Circuit open with one link in, eight
   badges earned, a Help Desk record, documents, an asset bank,
   and four sample board records. Every name, amount, and note is
   invented; the only real values are the product's own (the
   HaydenWorks Calendly event names the journey's call steps
   carry everywhere, and the shared Circuit catalog the screen
   reads from config, never from this fixture). */
function buildDemoState(){
  const step = (key, title, status, daysAgo, calendly) => {
    const s = { key, title, status, date: daysAgo == null ? null : demoDayLabel(daysAgo), video: null, credits: 'never' };
    if(calendly) s.calendly = calendly;
    return s;
  };
  const cal = (name, minutes, url) => ({ name, minutes, url });
  return {
    achievements: [
      { name: 'First Steps', track: 'onboarding', icon: 'flag', status: 'earned', date: demoDayLabel(51), requirement: 'Complete the Onboarding track' },
      { name: 'Brand Forged', track: 'branding', icon: 'bank', status: 'earned', date: demoDayLabel(28), requirement: 'Complete the Branding track' },
      { name: 'Site Live', track: 'webdev', icon: 'globe', status: 'locked', date: null, requirement: 'Complete the Web Dev track' },
      { name: 'HQ Operator', track: 'hqbuild', icon: 'bolt', status: 'locked', date: null, requirement: 'Complete the HQ Build track' },
      { name: 'Engine Online', track: 'aiengine', icon: 'bulb', status: 'locked', date: null, requirement: 'Complete the AI Engine track' },
      { name: 'Social Engine Live', track: 'smbuild', icon: 'play', status: 'locked', date: null, requirement: 'Complete the SM Build track' },
      { name: 'Kickoff Held', track: 'onboarding', icon: 'check', status: 'earned', date: demoDayLabel(52), requirement: 'Hold your onboarding call' },
      { name: 'Intake Complete', track: 'onboarding', icon: 'doc', status: 'earned', date: demoDayLabel(55), requirement: 'Finish your intake' },
      { name: 'Access Granted', track: 'onboarding', icon: 'home', status: 'earned', date: demoDayLabel(54), requirement: 'Get your workspace access' },
      { name: 'Hub Unlocked', track: 'onboarding', icon: 'key', status: 'earned', date: demoDayLabel(51), requirement: 'Open your Client Hub' },
      { name: 'Brand Kit Delivered', track: 'branding', icon: 'box', status: 'earned', date: demoDayLabel(30), requirement: 'Receive your brand kit' },
      { name: 'Domain Connected', track: 'webdev', icon: 'link', status: 'locked', date: null, requirement: 'Connect your domain' },
      { name: 'Opportunity HQ Live', track: 'hqbuild', icon: 'bolt', status: 'locked', date: null, requirement: 'Switch on Opportunity HQ' },
      { name: 'First Lead In', track: 'hqbuild', icon: 'star', status: 'locked', date: null, requirement: 'Receive your first lead' },
      { name: 'First Lead Worked', track: 'hqbuild', icon: 'star', status: 'locked', date: null, requirement: 'Approve or pass your first lead' },
      { name: '25 Leads Reviewed', track: 'hqbuild', icon: 'list', status: 'locked', date: null, requirement: 'Review 25 leads on your board' },
      { name: 'Hand-Off Complete', track: 'hqbuild', icon: 'play', status: 'locked', date: null, requirement: 'Finish a hand-off session' },
      { name: 'Fully Supported', track: 'helpdesk', icon: 'trophy', status: 'earned', date: demoDayLabel(35), requirement: 'Complete Help Desk orientation and your first Help Desk session' },
      { name: 'Routes Live', track: 'white_label', icon: 'link', status: 'locked', date: null, requirement: 'Get your first white label route live' }
    ],
    build: 'Client Hub demo fixture (Standard 7): fictional data authored for the login demo; not a client record',
    client: {
      access_model: 'Demo workspace: fictional data, held in page memory only',
      client_id: DEMO_TENANT,
      client_name: DEMO_NAME,
      client_slug: DEMO_TENANT,
      deal_stage: 'Active build (demo)',
      owner_name: DEMO_OWNER,
      package_key: 'gbrands_core',
      package_name: 'GBrands Core',
      service_package: 'GBrands',
      journey_tracks: [
        { track: 'onboarding', status: 'complete' },
        { track: 'branding', status: 'complete' },
        { track: 'webdev', status: 'in_progress' },
        { track: 'hqbuild', status: 'not_started' },
        { track: 'white_label', status: 'circuit_active' }
      ],
      journey_call_charges: {}
    },
    current_state: {
      client_message: 'Welcome back, Dana. Your site concept is in design now, and your White Label Circuit is open.',
      internal_status: 'demo_fixture_not_a_client_record',
      overall_progress: 53,
      phase: 'WEB DEV',
      phase_progress: 43,
      status_label: 'Concept design in progress',
      step_key: 'webdev.concept_design'
    },
    environment: 'login_demo_in_memory',
    generated_at: 'Demo fixture: built in your browser when the demo opens. Nothing was fetched and nothing is stored.',
    journey: {
      tracks: [
        { track: 'onboarding', status: 'complete', steps: [
          step('onboarding.initiated', 'Onboarding started', 'done', 58),
          step('onboarding.intake_materials', 'Intake complete', 'done', 55),
          step('onboarding.access_granted', 'Access granted', 'done', 54),
          step('onboarding.onboarding_call', 'Onboarding call held', 'done', 52, cal('HaydenWorks Client Onboarding', 30, 'https://calendly.com/haydenloudenback/haydenworks-client-onboarding')),
          step('onboarding.hub_live', 'Client Hub live', 'done', 51)
        ] },
        { track: 'branding', status: 'complete', steps: [
          step('branding.initiated', 'Branding started', 'done', 48),
          step('branding.materials_received', 'Materials received', 'done', 46),
          step('branding.exploration_call', 'Branding Exploration Call held', 'done', 44, cal('HaydenWorks Branding Exploration Call', 60, 'https://calendly.com/haydenloudenback/haydenworks-branding-exploration-call')),
          step('branding.concept_batches', 'Concept batches delivered', 'done', 38),
          step('branding.logo_approved', 'Logo suite approved', 'done', 33),
          step('branding.final_approval_call', 'Branding Final Approval Call held', 'done', 31, cal('HaydenWorks Branding Final Approval Call', 30, 'https://calendly.com/haydenloudenback/haydenworks-branding-final-approval-call')),
          step('branding.brand_kit_delivered', 'Brand kit delivered', 'done', 30),
          step('branding.final_brand_call', 'Final Brand Call and hand-off held', 'done', 28, cal('HaydenWorks Final Brand Call', 30, 'https://calendly.com/haydenloudenback/haydenworks-final-brand-call'))
        ] },
        { track: 'webdev', status: 'in_progress', steps: [
          step('webdev.initiated', 'Web Dev started', 'done', 21),
          step('webdev.materials_received', 'Materials received', 'done', 18),
          step('webdev.exploration_call', 'Web Dev Exploration Call held', 'done', 14, cal('HaydenWorks Web Dev Exploration Call', 60, 'https://calendly.com/haydenloudenback/haydenworks-web-dev-exploration-call')),
          step('webdev.concept_design', 'Concept design delivered', 'current', null),
          step('webdev.final_approval_call', 'Web Dev Final Approval Call held', 'todo', null, cal('HaydenWorks Web Dev Final Approval Call', 30, 'https://calendly.com/haydenloudenback/haydenworks-web-dev-final-approval-call')),
          step('webdev.domain_connected', 'Domain connected', 'todo', null),
          step('webdev.launch_handoff', 'Site launched and handed off', 'todo', null)
        ] },
        { track: 'hqbuild', status: 'not_started', steps: [
          step('hqbuild.initiated', 'HQ Build started', 'todo', null),
          step('hqbuild.materials_received', 'Materials received', 'todo', null),
          step('hqbuild.discovery_call', 'HQ Discovery Call held', 'todo', null, cal('HaydenWorks HQ Discovery Call', 60, 'https://calendly.com/haydenloudenback/haydenworks-hq-discovery-call')),
          step('hqbuild.build_out', 'HQ build out complete', 'todo', null),
          step('hqbuild.hq_live', 'Opportunity HQ live', 'todo', null),
          step('hqbuild.onboarding_call', 'HQ Onboarding Call and hand-off held', 'todo', null, cal('HaydenWorks HQ Onboarding Call', 30, 'https://calendly.com/haydenloudenback/haydenworks-hq-onboarding-call')),
          step('hqbuild.first_lead_in', 'First lead in', 'todo', null),
          step('hqbuild.first_lead_worked', 'First lead worked', 'todo', null),
          step('hqbuild.leads_reviewed_25', '25 leads reviewed', 'todo', null),
          step('hqbuild.board_rhythm', 'Weekly board rhythm', 'todo', null)
        ] },
        { track: 'white_label', status: 'circuit_active', steps: [] }
      ],
      helpdesk_adjunct: {
        orientation: { status: 'done', date: demoDayLabel(52) },
        first_session: { status: 'done', date: demoDayLabel(35) },
        video: null
      }
    },
    links: {
      assets_folder: 'https://example.com/harbor-lane-funding/brand-assets',
      assets_folder_embed: '',
      brand_breakdown_pdf: '',
      brand_breakdown_preview: '',
      client_drive_folder: 'https://example.com/harbor-lane-funding/drive',
      concepts_folder: 'https://example.com/harbor-lane-funding/concepts',
      concepts_folder_embed: '',
      insights: '',
      internal_control: '',
      opportunity_board: '',
      opportunity_dashboard: '',
      opportunity_hq_lite: 'https://example.com/harbor-lane-funding/hq',
      provider_funding_insights: '',
      regene_notion_page: '',
      site_edit: '',
      site_public: 'https://example.com/harbor-lane-funding/site',
      sm_pro_blueprint_pdf: '',
      sm_pro_blueprint_preview: '',
      targeting_scanner_status: ''
    },
    native_display: {
      brand_assets: [],
      concept_assets: [
        { label: 'A1: Harbor Mark', type: 'image/png', batch: 'A', round: '1', url: 'https://example.com/harbor-lane-funding/concepts/a1', native_url: 'https://example.com/harbor-lane-funding/concepts/a1.png', display: 'native_image', chosen: true, status: 'Chosen' },
        { label: 'A2: Lantern Wordmark', type: 'image/png', batch: 'A', round: '1', url: 'https://example.com/harbor-lane-funding/concepts/a2', native_url: 'https://example.com/harbor-lane-funding/concepts/a2.png', display: 'native_image' },
        { label: 'B1: Compass Script', type: 'image/png', batch: 'B', round: '1', url: 'https://example.com/harbor-lane-funding/concepts/b1', native_url: 'https://example.com/harbor-lane-funding/concepts/b1.png', display: 'native_image' }
      ],
      embeds: [
        { type: 'drive_folder_link', label: 'Client Drive Folder', url: '', fallback_url: 'https://example.com/harbor-lane-funding/drive', note: 'Your working files and shared documents live in this folder.', screen: '' },
        { type: 'drive_folder_link', label: 'Brand Assets Folder', url: '', fallback_url: 'https://example.com/harbor-lane-funding/brand-assets', note: 'Your finalized brand kit lives here, ready to download.', screen: '' },
        { type: 'drive_folder_link', label: 'Concepts Folder', url: '', fallback_url: 'https://example.com/harbor-lane-funding/concepts', note: 'Every concept batch, including the ones you passed on.', screen: 'brand_concepts' }
      ],
      opportunities: [
        { contact: 'Marisol Vega', summary: 'Owns three rentals outside Tampa and asked about a DSCR refinance.', status: 'New', strength: 'Strong', market: 'Tampa, FL', source: 'Demo board', source_url: 'https://example.com/harbor-lane-funding/board/1' },
        { contact: 'Deacon Pryor', summary: 'Under contract on a duplex in Columbus and comparing bridge options.', status: 'Reviewing', strength: 'Review', market: 'Columbus, OH', source: 'Demo board', source_url: 'https://example.com/harbor-lane-funding/board/2' },
        { contact: 'Alma Reyes', summary: 'Portfolio owner in Phoenix lining up a cash-out refinance.', status: 'Approved', strength: 'Strong', market: 'Phoenix, AZ', source: 'Demo board', source_url: 'https://example.com/harbor-lane-funding/board/3' },
        { contact: 'Whit Callahan', summary: 'First-time fix and flip borrower in Charlotte, gathering documents.', status: 'New', strength: 'Early', market: 'Charlotte, NC', source: 'Demo board', source_url: 'https://example.com/harbor-lane-funding/board/4' }
      ]
    },
    navigation: [
      { description: 'Open your HQ', key: 'opportunity_hq', label: 'Opportunity HQ', screen: 'opportunity_hq' },
      { description: 'Latest records', key: 'opportunity_board', label: 'Opportunity Board', screen: 'opportunity_board' },
      { description: 'Logos, banners, and icons', key: 'brand_assets', label: 'Brand Assets', screen: 'brand_assets' },
      { description: 'Concept previews', key: 'brand_concepts', label: 'Brand Concepts', screen: 'brand_concepts' },
      { description: 'Your published site', key: 'website', label: 'Website Build', screen: 'website' },
      { description: 'Files and previews', key: 'documents', label: 'Documents', screen: 'documents' },
      { description: 'Book a session', key: 'helpdesk', label: 'Help Desk', screen: 'helpdesk' }
    ],
    asset_bank: [
      { phase: 'onboarding', label: 'Welcome packet', note: 'Your onboarding packet and next steps', url: 'https://example.com/harbor-lane-funding/assets/welcome-packet' },
      { phase: 'branding', label: 'Brand kit (logo suite)', note: 'Final logos, banners, and icons', url: 'https://example.com/harbor-lane-funding/brand-assets' },
      { phase: 'branding', label: 'Brand Breakdown', note: 'Colors, fonts, and voice for Harbor Lane Funding', url: 'https://example.com/harbor-lane-funding/assets/brand-breakdown' },
      { phase: 'webdev', label: 'Site concept A1', note: 'The homepage concept in design now', url: 'https://example.com/harbor-lane-funding/concepts/a1' }
    ],
    schema_version: '1.3',
    scope: {
      included: ['A fictional sample workspace rendered by the real Client Hub interface'],
      excluded: ['Any real client data: the demo never reads a real workspace']
    },
    source_summary: {
      launched: '',
      opportunity_hq_status: 'Your Opportunity HQ build starts after your site launches. This demo shows sample wording; a live hub shows your real HQ status here.',
      provider_pathways: ['DSCR lending', 'Bridge loans', 'Fix and flip'],
      unresolved_external_release_items: []
    },
    white_label: {
      status: 'circuit_active',
      gates: { bonus_in_package: true, approved: true, payment_standing: 'plan_current', website_standing: 'hw_site_in_launch_or_live' },
      pathways: {
        'deal-funding-360': { status: 'link_submitted' },
        'vontive': { status: 'applied' },
        'breeze-financial': { status: 'skipped' }
      },
      integration: {
        complete: false,
        entries: [
          { partner_id: 'deal-funding-360', link: 'https://example.com/harbor-lane-funding/partner-link', submitted_date: demoDayLabel(9), intake_ref: 'hub' }
        ]
      },
      intro_seen: true
    }
  };
}
/* The demo's notification seed and the in-memory read the center
   runs against it: the live read's filter semantics (type, and
   the active/archived view) applied to the seed, nothing fetched. */
function demoNotifications(){
  return [
    { id: 'demo-notif-1', type: 'system_update', source: 'client_hub', tenantName: DEMO_NAME, title: 'Your site concept is in design', body: 'Sample update: the Harbor Lane Funding homepage concept is being designed now.', createdAt: demoIso(1), state: 'unread' },
    { id: 'demo-notif-2', type: 'new_leads', source: 'hwhq', tenantName: DEMO_NAME, title: 'New sample records on your board', body: 'Sample update: your Opportunity Board shows how new records arrive once your HQ is live.', createdAt: demoIso(2), state: 'unread' },
    { id: 'demo-notif-3', type: 'help_desk_call', source: 'client_hub', tenantName: DEMO_NAME, title: 'Your first Help Desk session is complete', body: 'Sample update: orientation and your first session are done. Your credit record shows the details.', createdAt: demoIso(35), state: 'read' },
    { id: 'demo-notif-4', type: 'system_update', source: 'client_hub', tenantName: DEMO_NAME, title: 'Welcome to Harbor Lane Funding', body: 'Sample update: your hub opened with onboarding complete and branding under way.', createdAt: demoIso(51), state: 'archived' }
  ];
}
function demoFilterNotifications(){
  const seed = demoNotificationsSeed || [];
  return seed.filter(n => {
    if(!n) return false;
    if(hubNotifFilter.view === 'archived'){ if(n.state !== 'archived') return false; }
    else if(n.state === 'archived' || n.state === 'ignored' || n.state === 'reported') return false;
    if(hubNotifFilter.type !== 'all' && n.type !== hubNotifFilter.type) return false;
    return true;
  });
}
function demoUnreadCount(){
  return (demoNotificationsSeed || []).filter(n => n && n.state === 'unread').length;
}
/* The demo's Help Desk record: a welcome grant of 6 credits, one
   standard session used, one standard session booked ahead (its
   credit on hold), 4 available. Invented and internally
   consistent; the history and the demo bookings tell the same
   story the buckets do. (The held booking joined the seed with
   the simplified flow, 2026-12-10, so the demo's Your next
   session card carries its Reschedule and Cancel buttons; both
   answer with the demo notice, like every demo write control.) */
function demoHelpDeskBalance(){
  const now = new Date();
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  return {
    buckets: {
      premium: { label: 'Help Desk Premium', assigned: false, available: 0, monthlyAllowance: 4, serviceMonth: ym },
      purchased: { available: 0, held: 0 },
      subscription: { available: 0, held: 0 },
      grant: { available: 4, held: 1, nextExpiresAt: null }
    },
    totalAvailable: 4,
    totalHeld: 1,
    overdraftOutstanding: 0,
    subscriptionStatus: { active: false, creditsPerMonth: 4, nextRolloverAt: null },
    lastSession: { sessionKind: 'standard', completedAt: demoIso(35), credits: 1 }
  };
}
/* The demo's one upcoming booking, in the booking view's shape:
   the standard session the demo balance holds a credit for. */
function demoHelpDeskBookings(){
  return [{
    bookingId: 'demo-booking-1', sessionKind: 'standard', credits: 1,
    scheduledFor: demoIso(-3), state: 'reserved',
    intake: { purpose: 'Walkthrough', relatedTo: DEMO_NAME, description: 'Review the new lender page together', priority: 2 },
    cancelPreview: { withinFreeWindow: true, businessMinutesRemaining: 4320 }
  }];
}
/* The demo's invented open times for the booking flow's step 2:
   three days out, three times a day, built in memory. No fetch
   of any kind stands behind them. */
function demoHelpDeskSlots(kind){
  const minutes = kind === 'extended' || kind === 'emergency_extended' ? 60 : 30;
  const slots = [];
  for(const d of [1, 2, 3]){
    for(const h of [10, 13, 15]){
      const start = new Date();
      start.setDate(start.getDate() + d);
      start.setHours(h, 0, 0, 0);
      slots.push({ startTime: start.toISOString(), endTime: new Date(start.getTime() + minutes * 60000).toISOString() });
    }
  }
  return slots;
}
function demoHelpDeskHistory(){
  return [
    { explanation: 'Help Desk session (standard), 1 credit used', kind: 'session', effectiveAt: demoIso(35) },
    { explanation: 'Welcome grant of Help Desk credits', kind: 'grant', effectiveAt: demoIso(52) }
  ];
}
function demoConciergeSessions(){
  return [
    { id: 'demo-session-1', startedAt: demoIso(6), outcome: 'open', messageCount: 1, messages: [
      { createdAt: demoIso(6), message: 'Hi! When the site is ready, can we add a page for our DSCR loans?' }
    ], resolution: null },
    { id: 'demo-session-2', startedAt: demoIso(20), outcome: 'answered', messageCount: 2, messages: [
      { createdAt: demoIso(20), message: 'The logo concepts just landed. We love the direction of A1.' },
      { createdAt: demoIso(20), message: 'Following up: A1 is our pick whenever you are ready for the next step.' }
    ], resolution: { outcome: 'answered', resolutionText: 'Your pick of A1 was recorded and the brand kit build started from it.', resolvedBy: 'HaydenWorks', resolvedAt: demoIso(19) } }
  ];
}
function renderDemoBanner(){
  if(demoBannerEl) demoBannerEl.classList.toggle('hidden', !hubDemoMode);
}
/* The one notice the demo's inert controls answer with: a shared
   overlay in the Circuit intro's idiom, built once by boot. Its
   Close (or the backdrop, or Escape) returns to whatever was on
   screen; nothing about the demo changes when it closes. */
function demoNotice(text){
  if(!demoNoticeEls){ setStatus(text); return; }
  demoNoticeEls.text.textContent = text;
  demoNoticeEls.root.classList.remove('hidden');
  setOverlayOpen('demo-notice', true);
  focusEl(demoNoticeEls.closeBtn);
}
function closeDemoNotice(){
  if(demoNoticeEls) demoNoticeEls.root.classList.add('hidden');
  setOverlayOpen('demo-notice', false);
}
function isDemoNoticeOpen(){
  return !!(demoNoticeEls && !demoNoticeEls.root.classList.contains('hidden'));
}
/* Enter the demo from the login screen: no account, no token, no
   fetch of any kind. The fictional identity carries one
   client_operator membership on the fictional brand (enough for
   the client view's own gates, never an admin surface), the
   seeds load, the fixture commits through applyHubState like
   any loaded workspace (so the constellation hero renders it
   through the same payload builder), and the hub home opens
   under the banner. */
function enterDemo(){
  if(hubDemoMode) return DATA;
  hubDemoMode = true;
  const identity = { email: 'dana@harborlanefunding.example.com', tenants: [{ tenant: DEMO_TENANT, role: 'client_operator', name: DEMO_NAME }] };
  hubAuthIdentity = identity;
  hubMemberships = identity.tenants.slice();
  hubPickerEntries = [{ tenant: DEMO_TENANT, name: DEMO_NAME, role: 'client_operator' }];
  hubActiveTenant = DEMO_TENANT;
  hubStateTenant = DEMO_TENANT;
  hubStateLoadStatus = 'loaded';
  demoNotificationsSeed = demoNotifications();
  hubNotifications = demoFilterNotifications();
  hubNotifAvailable = true;
  hubNotifUnread = demoUnreadCount();
  hubNotifScope = DEMO_TENANT;
  helpdeskBalanceData = demoHelpDeskBalance();
  helpdeskHistoryData = demoHelpDeskHistory();
  helpdeskBookingsData = demoHelpDeskBookings();
  helpdeskDataTenant = DEMO_TENANT;
  helpdeskBookingsStateName = 'loaded';
  conciergeSessionsData = demoConciergeSessions();
  setHubAuthState('signed-in', identity);
  applyHubState(buildDemoState());
  renderDemoBanner();
  showScene('scene-menu');
  setStatus('You are viewing the demo. Everything here is sample data.');
  focusEl($('packageTitle'));
  return DATA;
}
/* Exit demo: the seeds are dropped and the shared sign-out reset
   (signOutHub, reached with the mode already off so its own demo
   branch does not re-enter) returns the shell to the neutral
   placeholder and the signed-out state, then the login screen
   shows. A real sign-in afterwards starts from exactly the state
   a cold load has: no demo tenant in the picker, no demo state
   anywhere, nothing stored. */
async function exitDemo(){
  if(!hubDemoMode) return hubAuthStateName;
  hubDemoMode = false;
  demoNotificationsSeed = null;
  helpdeskBalanceData = null;
  helpdeskHistoryData = null;
  helpdeskBookingsData = null;
  helpdeskDataTenant = null;
  helpdeskBookingsStateName = 'idle';
  helpdeskFlow = null;
  helpdeskCancelArmedId = null;
  helpdeskActMessage = '';
  conciergeSessionsData = null;
  conciergeSessionSelectedId = null;
  closeDemoNotice();
  await signOutHub();
  renderDemoBanner();
  showScene('scene-access');
  authNotice('Demo closed. Nothing from the demo was saved. Sign in to work your real hub.');
  return hubAuthStateName;
}

/* Live workspace loading (de-brand route 1, Hayden 2026-11-25):
   after authentication resolves a tenant, the shell fetches that
   tenant's own state from GET /api/hub/state (the Phase 3 contract:
   ?tenant=<slug>, Bearer token, 200 { tenant, state }) and renders
   it in place of the placeholder. The response is accepted only
   when its tenant matches the requested slug, so a state can never
   be rendered under another tenant's session. On any failure the
   shell keeps whatever it already renders (the placeholder, or the
   previously loaded tenant's own state during a switch attempt),
   records the error for the Secure Access panel's Try again
   control, and shows a neutral message: no client data is ever
   fabricated or borrowed. */
let hubStateLoadStatus = 'idle';
let hubStateTenant = null;
let hubFocusScreen = null;
function getHubState(){ return DATA; }
function getHubStateLoadStatus(){ return hubStateLoadStatus; }
function getHubStateTenant(){ return hubStateTenant; }
/* Replace the render state and re-render everything derived from
   it: the dashboard card, phase tabs, and nav (renderBase, which
   also re-derives the default phase selection), plus the focused
   screen when one is open. */
function applyHubState(state){
  DATA = state;
  hubPhase = null;
  renderBase();
  if(activeSceneId() === 'scene-focus' && hubFocusScreen){ renderFocus(hubFocusScreen, focusOrigin); }
  refreshConstellationHero();
  updateFloatNavVisibility();
}

/* ------------------------------------------------------------------
   HWFeed (DEC-0188, 2026-12-11; spec
   ~/workspace/haydenworks/hwfeed/HWFEED-SPEC-v1-2026-12-11.md;
   mount survey plan/HWFEED-MOUNT-SURVEY.md): the first mount of
   the HWHQ lane's shared feed component in this shell, plus the
   Settings screen that carries the account-level feed toggle and
   the user's achievements.

   The component (shared/hw-feed.js in opportunityhq-next,
   dependency-free UMD) owns the forms (desktop floating widget
   card with pill collapse; mobile full-height left drawer with
   its edge arrow tab), the filter UI, Ignore Feed, and the
   unseen pill count. This host owns the session, the transport,
   and the mount: it creates the root once in boot, lazy-loads
   the component the way the shell lazy-loads the orb layer, and
   hands the component its four callbacks (loadFeed, saveState,
   dismissItem, onNavigate). The feed is account-scoped: the
   component assumes no tenant context anywhere, the read is
   session-scoped, and the mount lives on the picker and inside
   hubs alike. It never mounts in the demo (the demo makes zero
   API calls) and renders nothing while the account's feed is
   turned off; the Settings screen below still works then,
   because it is the only way back on.

   Transport: the ohq function on the same Supabase project (the
   functions base with the client-hub function name swapped for
   ohq), the hub session token as the Bearer credential, filters
   applied server-side from the component's params. */

const HWFEED_COMPONENT_URL = './assets/hw-feed.js';
const HWFEED_FOCUS_SCREENS = ['opportunity_hq', 'opportunity_board', 'brand_assets', 'brand_concepts', 'website', 'documents', 'helpdesk', 'circuit', 'asset_bank', 'achievements', 'connections'];
let hwfeedRootEl = null;
let settingsBtn = null;
let hwfeedHandle = null;
let hwfeedLayerPromise = null;
let hwfeedMountPromise = null;
let hwfeedMountSeq = 0;
let hwfeedPanelOpen = false;
let hwfeedEnabled = null;
let hwfeedStateCache = null;
let hwfeedSettingsFromPicker = false;
let hwfeedSettingsData = null;

/* The ohq functions base, derived from the client-hub base the
   shell is configured with (same project, sibling function).
   Null when the config is missing or the base does not carry
   the expected shape: every feed call then fails soft. */
function hwfeedApiBase(){
  const cfg = authConfig();
  if(!cfg || !cfg.client_hub_api_base) return null;
  const base = String(cfg.client_hub_api_base).replace(/\/client-hub\/?$/, '/ohq');
  return base.endsWith('/ohq') ? base : null;
}

/* One JSON call against the ohq function with the hub session
   token. Resolves { status, body } or null on any failure
   (demo, no session, no config, network): callers render their
   honest fallback from null. Never called in the demo. */
async function hwfeedFetchJson(path, init, fetchFn){
  if(hubDemoMode) return null;
  const base = hwfeedApiBase();
  if(!base || !hubSessionToken) return null;
  const doFetch = fetchFn || (typeof window !== 'undefined' ? window.fetch : null);
  if(!doFetch) return null;
  try{
    const res = await doFetch(`${base}${path}`, {
      ...(init || {}),
      headers: { Authorization: `Bearer ${hubSessionToken}`, ...((init && init.headers) || {}) },
    });
    let body = null;
    try{ body = await res.json(); }catch(e){ body = null; }
    return { status: res.status, body };
  }catch(e){ return null; }
}

/* The component's read. The component's params pass through
   untouched (mine and lanes only; the server applies them);
   the payload returns as served. A failed read answers the
   empty payload over the last known state, so the component
   renders its empty state instead of breaking. A successful
   read refreshes the host's copy of the account feed state,
   which is what updateHwFeedVisibility and Settings read. */
async function hwfeedLoadFeed(params, fetchFn){
  const fallback = {
    items: [],
    unseenCount: 0,
    state: hwfeedStateCache || { filterPrefs: null, collapsed: false, feedEnabled: hwfeedEnabled !== false },
  };
  const p = params && typeof params === 'object' ? params : {};
  const parts = [];
  if(p.mine === true || p.mine === 1 || p.mine === '1') parts.push('mine=1');
  const lanes = Array.isArray(p.lanes) ? p.lanes.filter(Boolean).join(',') : (typeof p.lanes === 'string' ? p.lanes : '');
  if(lanes) parts.push(`lanes=${encodeURIComponent(lanes)}`);
  const res = await hwfeedFetchJson(`/api/hwfeed${parts.length ? `?${parts.join('&')}` : ''}`, null, fetchFn);
  if(!res || res.status !== 200 || !res.body || typeof res.body !== 'object') return fallback;
  if(res.body.state && typeof res.body.state === 'object'){
    hwfeedStateCache = res.body.state;
    hwfeedEnabled = res.body.state.feedEnabled !== false;
    themeAdoptProfile(res.body.state.uiTheme);
    updateHwFeedVisibility();
  }
  return res.body;
}

/* The component's state write (and the Settings toggle's):
   a partial patch posted as-is. The host applies the
   feed_enabled consequence only on a 2xx answer: off hides the
   widget everywhere; on mounts it if it is not mounted yet. */
async function hwfeedSaveState(patch, fetchFn){
  const res = await hwfeedFetchJson('/api/hwfeed/state', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch || {}),
  }, fetchFn);
  const ok = !!res && res.status >= 200 && res.status < 300;
  if(ok && patch && typeof patch.ui_theme === 'string' && hwfeedStateCache){
    hwfeedStateCache = { ...hwfeedStateCache, uiTheme: themeNormalize(patch.ui_theme) };
  }
  if(ok && patch && Object.prototype.hasOwnProperty.call(patch, 'feed_enabled')){
    hwfeedEnabled = patch.feed_enabled !== false;
    if(hwfeedStateCache) hwfeedStateCache = { ...hwfeedStateCache, feedEnabled: hwfeedEnabled };
    updateHwFeedVisibility();
    if(hwfeedEnabled){
      /* Turning the feed back on (the Settings toggle is the
         only way back, and it lands here): a live, still-enabled
         handle just re-reads on refresh. But a handle whose
         component turned itself off for Ignore Feed has already
         removed its own root node from the document, and a
         refresh cannot re-attach it, so that handle is destroyed
         and the mount is rebuilt fresh. With no handle, mount. */
      if(hwfeedHandle && typeof hwfeedHandle.isEnabled === 'function' && !hwfeedHandle.isEnabled()){
        try{ hwfeedHandle.destroy(); }catch(e){ /* a broken component cannot block the remount */ }
        hwfeedHandle = null;
        mountHwFeed(fetchFn);
      }
      else if(hwfeedHandle){ try{ hwfeedHandle.refresh(); }catch(e){ /* the handle re-reads on its own schedule too */ } }
      else mountHwFeed(fetchFn);
    }
  }
  return { ok, ...(res && res.body && typeof res.body === 'object' ? res.body : {}) };
}

/* The dismiss adapter (HWFeed contract, confirmed by the HWHQ
   lane 2026-12-11): POST /api/hwfeed/dismiss on the ohq
   function, session auth, JSON { id }. Owner-only server-side:
   it sets dismissed_at only where the event is personal and
   owned by the caller; anything else answers 404 with no state
   change. Success answers { ok: true }. Kept as one small named
   function so the host's dismiss path has exactly one shape. */
async function HWFEED_DISMISS(id, fetchFn){
  if(!id) return { ok: false };
  const res = await hwfeedFetchJson('/api/hwfeed/dismiss', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id }),
  }, fetchFn);
  return { ok: !!res && res.status >= 200 && res.status < 300 };
}

/* Deep links route the way the shell routes its own links: an
   absolute http(s) link opens in a new tab (the linkCard
   behavior); an in-app route (a bare focus screen key, or the
   same key behind a focus: prefix) renders that screen in
   place. Anything else is not a route this shell knows and is
   ignored rather than guessed at. */
function hwfeedNavigate(link){
  if(!link || typeof link !== 'string') return;
  const ext = external(link);
  if(ext){
    if(typeof window !== 'undefined' && typeof window.open === 'function') window.open(ext, '_blank', 'noopener');
    return;
  }
  const m = /^(?:focus:)?([a-z_]+)$/.exec(link.trim());
  if(m && HWFEED_FOCUS_SCREENS.includes(m[1])) renderFocus(m[1], activeSceneId());
}

/* Lazy component load, the orb layer's pattern: one script
   element, resolved from window.HWFeed, failing soft to null
   (no mount) when the file or the global is absent, which is
   the truth until the vendored component ships. A failed load
   clears the cached promise so a later sign-in can retry. */
function hwfeedEnsureLayer(){
  if(typeof window !== 'undefined' && window.HWFeed) return Promise.resolve(window.HWFeed);
  if(hwfeedLayerPromise) return hwfeedLayerPromise;
  const promise = new Promise((resolve) => {
    let settled = false;
    const done = (lib) => { if(!settled){ settled = true; resolve(lib || null); } };
    try{
      if(typeof document === 'undefined' || typeof document.createElement !== 'function'){ done(null); return; }
      const script = document.createElement('script');
      script.src = HWFEED_COMPONENT_URL;
      script.async = true;
      script.onload = () => done(typeof window !== 'undefined' ? window.HWFeed || null : null);
      script.onerror = () => done(null);
      const parent = document.head || document.body;
      if(!parent || typeof parent.appendChild !== 'function'){ done(null); return; }
      parent.appendChild(script);
      setTimeout(() => done(typeof window !== 'undefined' ? window.HWFeed || null : null), 3000);
    }catch(e){ done(null); }
  });
  hwfeedLayerPromise = promise.then((lib) => { if(!lib && hwfeedLayerPromise) hwfeedLayerPromise = null; return lib; });
  return hwfeedLayerPromise;
}

/* Mount once per session: created on the boot root with the
   four host callbacks. Repeat calls while a handle lives just
   re-apply visibility (tenant switches never remount: the feed
   is account-scoped). Demo and signed-out states never mount. */
async function mountHwFeed(fetchFn){
  if(hubDemoMode){ teardownHwFeed(); return null; }
  if(!hubSessionToken) return null;
  if(hwfeedHandle){ updateHwFeedVisibility(); return hwfeedHandle; }
  if(hwfeedMountPromise) return hwfeedMountPromise;
  const seq = ++hwfeedMountSeq;
  hwfeedMountPromise = (async () => {
    try{
      const lib = await hwfeedEnsureLayer();
      if(seq !== hwfeedMountSeq) return null;
      if(hubDemoMode || !hubSessionToken) return null;
      if(!lib || typeof lib.create !== 'function' || !hwfeedRootEl) return null;
      try{
        hwfeedHandle = lib.create(hwfeedRootEl, {
          loadFeed: (params) => hwfeedLoadFeed(params, fetchFn),
          saveState: (patch) => hwfeedSaveState(patch, fetchFn),
          dismissItem: (id) => HWFEED_DISMISS(id, fetchFn),
          onNavigate: (link) => hwfeedNavigate(link),
        });
      }catch(e){ hwfeedHandle = null; }
      if(hwfeedHandle) hwfeedStartPanelObserver();
      updateHwFeedVisibility();
      return hwfeedHandle;
    }finally{ hwfeedMountPromise = null; }
  })();
  return hwfeedMountPromise;
}

function teardownHwFeed(){
  hwfeedStopPanelObserver();
  hwfeedMountSeq += 1;
  if(hwfeedHandle){ try{ hwfeedHandle.destroy(); }catch(e){ /* a broken component cannot block sign-out */ } hwfeedHandle = null; }
  hwfeedPanelOpen = false;
  hwfeedEnabled = null;
  hwfeedStateCache = null;
  hwfeedSettingsData = null;
  if(hwfeedRootEl){
    hwfeedRootEl.innerHTML = '';
    hwfeedRootEl.classList.add('hidden');
  }
  /* The stack overrides go with the feed: the Back pill returns
     to its stylesheet corner position (CLIENTOS-0027). */
  syncFeedBackStack();
}

/* The one visibility hook, called from showScene with the
   target like its siblings: the root shows only on the picker,
   menu, and focus scenes, only while a live mount exists under
   a signed-in session, never in the demo, and never while the
   account's feed is off (the read state is the authority; the
   component self-hides too, and the host enforces it so an off
   account shows no pill, tab, or signal anywhere). */
function updateHwFeedVisibility(sceneId){
  const root = hwfeedRootEl;
  if(!root) return;
  const scene = sceneId || activeSceneId();
  let show = false;
  if(hwfeedHandle && hubSessionToken && !hubDemoMode && hwfeedEnabled !== false){
    if(scene === 'scene-access' || scene === 'scene-menu' || scene === 'scene-focus') show = true;
  }
  root.classList.toggle('hidden', !show);
  syncFeedBackStack();
}

/* The component signals its panel open state by toggling the
   'hwf-open' class on its own root node (the node it appends
   inside this host root); it emits no custom events. A
   MutationObserver on the host root (wired in boot, re-armed on
   mount, disconnected on teardown) watches the subtree's class
   changes and feeds the verdict here. While the panel is open
   the Standard 6 floating Back pill hides: the panel owns the
   left edge until it closes. */
function hwfeedSetPanelOpen(open){
  hwfeedPanelOpen = !!open;
  setOverlayOpen('hwfeed', hwfeedPanelOpen);
  updateFloatNavVisibility();
}
let hwfeedPanelObserver = null;
function hwfeedSyncPanelOpen(){
  if(!hwfeedRootEl || typeof hwfeedRootEl.querySelector !== 'function') return;
  const open = !!hwfeedRootEl.querySelector('.hwf-open');
  if(open !== hwfeedPanelOpen) hwfeedSetPanelOpen(open);
}
function hwfeedStartPanelObserver(){
  if(hwfeedPanelObserver || !hwfeedRootEl || typeof MutationObserver === 'undefined') return;
  try{
    hwfeedPanelObserver = new MutationObserver(() => { hwfeedSyncPanelOpen(); syncFeedBackStack(); });
    hwfeedPanelObserver.observe(hwfeedRootEl, { attributes: true, attributeFilter: ['class'], childList: true, subtree: true });
  }catch(e){ hwfeedPanelObserver = null; }
}
function hwfeedStopPanelObserver(){
  if(!hwfeedPanelObserver) return;
  try{ hwfeedPanelObserver.disconnect(); }catch(e){ /* already gone */ }
  hwfeedPanelObserver = null;
}
function isHwfeedPanelOpen(){ return hwfeedPanelOpen; }
function getHwfeedHandle(){ return hwfeedHandle; }

/* ================= GUI Template v1 adoption (Standard 14,
   RES-0022; CLIENTOS-0028, 2026-12-15) =================
   Design record: plan/GUI-TEMPLATE-ADOPTION.md. The hub's four
   declared choices: floor = the Client working surface (the hub
   home, working panel dominant with the journey constellation
   below it); operation edge = FOOTER by variance (the floor is
   a working panel, so its operations are the working panel's
   contextual action rows; no generic chrome row is invented);
   selection = heads-up then panel, built for Opportunity Board
   records; generalized widget placements = the Dec 15, 2026
   placements plus the panel law below. Where the template and
   an earlier standard disagree on layout, the template wins. */

/* ---- The blue layer: one overlay registry (template
   Section 6). Every overlay's existing open and close path
   reports into this registry; applyBlueLayer is the ONE place
   that decides what the generalized widgets do while something
   is open: they hide, except the widget that owns the open
   panel (the App cluster for its own status and explainer
   panels, the HWFeed root for its own panel), and except the
   bottom-left pair (HWFeed pill, Back pill) while the left page
   panel is expanded, which rides the panel's outer edge on
   wide screens and hides under it on phone widths (the CSS
   carries those two geometries). When the last overlay closes,
   every override clears and the Dec 15 stacking stands exactly
   as shipped. Notifications is a full page in this shell, not
   a popup; opening it runs the normal navigation discipline,
   which closes every open panel, so nothing superimposes over
   it either. ---- */
const hubOverlayState = new Set();
function setOverlayOpen(name, open){
  const had = hubOverlayState.has(name);
  if(open) hubOverlayState.add(name); else hubOverlayState.delete(name);
  if(had !== !!open || open) applyBlueLayer();
}
function isOverlayOpen(name){ return hubOverlayState.has(name); }
function anyOverlayOpen(){ return hubOverlayState.size > 0; }
function getOpenOverlays(){ return [...hubOverlayState]; }
/* The expanded panel's width is a CSS constant per geometry
   (styles.css .page-nav.expanded: 248px on wide screens,
   min(78vw, 280px) at phone widths), never a live measurement.
   The first version of this code measured the element inside
   applyBlueLayer, which runs in the same task that toggles the
   expanded class, while the width transition (.22s) is still
   on its first frame: the rect read the collapsed 46px, so
   --pagenav-w stuck at 46px, the ride landed at left 62px
   under the panel's 248px footprint, and the pair ghosted
   through the panel's then-translucent background (the
   CLIENTOS-0028 live-verification defect, reproduced and fixed
   2026-12-15; see evidence/gui-template-adoption-build-2026-12-15.md,
   LIVE FIX). The value therefore comes from this formula, which
   mirrors the stylesheet; the transitionend backstop in the
   panel's boot block re-measures once the width settles and
   corrects the variable to the rendered truth. Keep the
   formula in step with the .page-nav.expanded widths. */
function pageNavExpandedWidthPx(){
  const vw = (typeof window !== 'undefined' && window.innerWidth) || 0;
  if(vw && vw <= 700) return Math.min(Math.round(vw * 0.78), 280);
  return 248;
}
/* The collapsed rail's width is a stylesheet token
   (--pagenav-rail-w, styles.css :root): the rail's own width
   and the scenes' left clearance both read it in CSS, and
   this reads it back for the corner pair's offset, so all
   three derive from the one value and can never drift
   (CLIENTOS-0028 relocation fix, 2026-12-15). The fallback
   mirrors the token for worlds without computed style (the
   harness stub). */
function pageNavRailWidthPx(){
  let raw = '';
  try{
    const win = typeof window !== 'undefined' ? window : null;
    const doc = typeof document !== 'undefined' ? document : null;
    const gcs = (win && typeof win.getComputedStyle === 'function') ? win.getComputedStyle : null;
    if(gcs && doc && doc.documentElement) raw = String(gcs(doc.documentElement).getPropertyValue('--pagenav-rail-w') || '');
  }catch(e){ raw = ''; }
  const n = parseFloat(raw);
  return isFinite(n) && n > 0 ? Math.round(n) : 46;
}
function applyBlueLayer(){
  const body = typeof document !== 'undefined' ? document.body : null;
  if(!body || !body.classList) return;
  body.classList.toggle('overlay-open', hubOverlayState.size > 0);
  body.classList.toggle('overlay-owner-feed', hubOverlayState.has('hwfeed'));
  body.classList.toggle('overlay-owner-cluster', hubOverlayState.has('appstatus') || hubOverlayState.has('explainer'));
  body.classList.toggle('pagenav-open', hubOverlayState.has('pagenav'));
  if(hubOverlayState.has('pagenav')){
    const root = document.documentElement;
    if(root && root.style && typeof root.style.setProperty === 'function') root.style.setProperty('--pagenav-w', `${pageNavExpandedWidthPx()}px`);
  }
}

/* ---- A. The left edge panel (template Section 4): app pages.
   A slim rail at the left edge, collapsed by default; expanded,
   one button per main page. The buttons open the existing focus
   screens through the same render paths the retired doors used.
   The panel shows only while a brand hub is open (a signed-in
   session with a loaded tenant, the demo included); the picker
   is pre-hub and keeps its own Settings door, and the panel
   never appears there or on the sign-in scenes. ---- */
let pageNavEl = null;
let pageNavToggleEl = null;
let pageNavPanelEl = null;
let pageNavFooterEl = null;
let pageNavBtns = {};
let pageNavExpanded = false;
const PAGENAV_PAGES = [
  { key: 'home', label: 'Home' },
  { key: 'opportunity_board', label: 'Opportunity Board' },
  { key: 'asset_bank', label: 'Asset Bank' },
  { key: 'connections', label: 'Connections' },
  { key: 'settings', label: 'Settings' },
  { key: 'admin-overview', label: 'Admin overview', admin: true },
];
function pageNavIsAdmin(){
  const entry = (hubPickerEntries || []).find(e => e && e.tenant === hubActiveTenant) || null;
  return Boolean(entry && entry.role === 'admin');
}
function pageNavShouldShow(){
  const id = activeSceneId();
  if(id !== 'scene-menu' && id !== 'scene-focus') return false;
  /* The picker renders into the focus scene with no focus
     screen of its own; it is pre-hub and is not paneled. */
  if(id === 'scene-focus' && hubFocusScreen === null) return false;
  return hubAuthStateName === 'signed-in' && !!hubStateTenant;
}
function updatePageNavVisibility(sceneId){
  if(!pageNavEl) return;
  const show = pageNavShouldShow();
  pageNavEl.classList.toggle('hidden', !show);
  const body = typeof document !== 'undefined' ? document.body : null;
  if(body && body.classList) body.classList.toggle('pagenav-visible', show);
  if(!show){ if(pageNavExpanded) setPageNavExpanded(false); return; }
  const scene = sceneId || activeSceneId();
  for(const p of PAGENAV_PAGES){
    const btn = pageNavBtns[p.key];
    if(!btn) continue;
    let visible = true;
    if(p.admin) visible = pageNavIsAdmin();
    /* The demo has no account, so it has no Settings door
       anywhere (the standing demo rule); its other doors
       navigate the demo's own screens. */
    if(p.key === 'settings' && hubDemoMode) visible = false;
    btn.classList.toggle('hidden', !visible);
    const current = p.key === 'home' ? scene === 'scene-menu' : hubFocusScreen === p.key;
    if(current) btn.setAttribute('aria-current', 'page'); else if(typeof btn.removeAttribute === 'function') btn.removeAttribute('aria-current');
  }
  /* The rail's arrival or departure moves the bottom-left
     corner pair (CLIENTOS-0028 live fix, 2026-12-15): re-run
     the stacking sync so the pair's left offsets follow the
     rail even when no other sync fires on this path. */
  syncFeedBackStack();
}
function setPageNavExpanded(open){
  const next = !!open && !!pageNavEl && !pageNavEl.classList.contains('hidden');
  pageNavExpanded = next;
  if(pageNavEl) pageNavEl.classList.toggle('expanded', next);
  if(pageNavToggleEl) pageNavToggleEl.setAttribute('aria-expanded', String(next));
  setOverlayOpen('pagenav', next);
  updateFloatNavVisibility();
}
function togglePageNav(){ setPageNavExpanded(!pageNavExpanded); }
function isPageNavExpanded(){ return pageNavExpanded; }
function pageNavNavigate(key){
  setPageNavExpanded(false);
  if(key === 'home'){
    hubFocusScreen = null;
    showScene('scene-menu');
    setStatus('Returning to your hub home.');
    focusEl($('packageTitle'));
    return;
  }
  if(key === 'opportunity_board'){ renderFocus('opportunity_board', 'scene-menu'); return; }
  if(key === 'asset_bank'){ renderFocus('asset_bank', 'scene-menu'); return; }
  if(key === 'connections'){ openConnections(); return; }
  if(key === 'settings'){ openSettings(); return; }
  if(key === 'admin-overview'){ openAdminOverview(); return; }
}

/* ---- B. The floor control strip (template Section 3): the
   header edge of the home floor, opposite the declared footer
   operations. It carries the floor's name and the journey view
   switcher (moved here from the journey render), shapes the
   floor only, and carries no page doors and no operations. The
   element is created by boot as the menu layout's first child,
   so the generated template markup is untouched. ---- */
let floorCtrlEl = null;
function floorCtrlHtml(){
  const name = (DATA && DATA.client && DATA.client.client_name) || 'Your hub';
  return `<span class="floor-strip-name">${esc(name)} <span class="floor-strip-kind">working surface</span></span>${journeyViewSelectorHtml()}`;
}
function renderFloorCtrl(){
  if(!floorCtrlEl) return;
  floorCtrlEl.innerHTML = floorCtrlHtml();
}

/* ---- C. Board two-level selection (template Section 5).
   Level 1: tapping a record card selects it and opens the
   heads-up popup directly above the card, carrying exactly the
   record's contact (name), one label (its market), one status,
   and a View more button; it stays until dismissed or View
   more is chosen. Level 2: View more dismisses the popup and
   opens the right-hand info panel with every served field that
   is present (missing fields are omitted, never fabricated)
   and an Actions section at the bottom (Open source, and Open
   in Notion when a notion link exists; the section renders
   only when an action exists). Navigation clears the
   selection. In the demo the same selection runs on the
   fictional records and its links stay inert under the demo's
   document-level contact gate. ---- */
let boardSelectedIndex = -1;
let boardPopupEl = null;
let boardPanelEl = null;
let boardPanelOpen = false;
function boardRecords(){
  return (DATA && DATA.native_display && Array.isArray(DATA.native_display.opportunities)) ? DATA.native_display.opportunities : [];
}
function boardHeadsUpHtml(o){
  return `<div class="board-popup-head"><h3 class="board-popup-name">${esc(o.contact || 'Opportunity')}</h3><button class="board-popup-close" type="button" data-board-popup-close="1" aria-label="Dismiss record summary">✕</button></div><p class="board-popup-label">${esc(o.market || 'Market')}</p><p class="board-popup-status"><span class="badge green">${esc(o.status || 'New')}</span></p><div class="screen-actions"><button class="btn small primary" type="button" data-board-view-more="1">View more</button></div>`;
}
function boardPanelHtml(o){
  const rows = [];
  const row = (key, value) => { if(value !== undefined && value !== null && String(value).trim() !== '') rows.push(`<div class="board-info-row"><span class="board-info-key">${esc(key)}</span><span class="board-info-value">${esc(String(value))}</span></div>`); };
  row('Contact', o.contact);
  row('Market', o.market);
  row('Source', o.source);
  row('Strength', o.strength);
  row('Status', o.status);
  row('Summary', o.summary);
  if(o.id) row('Record ID', o.id);
  if(o.updated_at) row('Updated', notifDateLabel(o.updated_at) || o.updated_at);
  const actions = [];
  if(o.source_url && validUrl(o.source_url)) actions.push(`<a class="btn small" href="${esc(o.source_url)}" target="_blank" rel="noopener">Open source</a>`);
  if(o.notion_url && validUrl(o.notion_url)) actions.push(`<a class="btn small ghost" href="${esc(o.notion_url)}" target="_blank" rel="noopener">Open in Notion</a>`);
  return `<div class="board-info-head"><h2 id="boardInfoTitle" tabindex="-1">${esc(o.contact || 'Opportunity')}</h2><button class="btn small ghost" type="button" data-board-panel-close="1" aria-label="Close record details">Close</button></div><div class="board-info-rows">${rows.join('')}</div>${actions.length ? `<div class="board-info-actions"><h3>Actions</h3><div class="screen-actions">${actions.join('')}</div></div>` : ''}`;
}
function bindBoardPopupActions(){
  document.querySelectorAll('[data-board-view-more]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { openBoardPanel(); }); });
  document.querySelectorAll('[data-board-popup-close]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { closeBoardSelection(); }); });
}
function bindBoardPanelActions(){
  document.querySelectorAll('[data-board-panel-close]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { closeBoardPanel(); }); });
}
function positionBoardPopup(anchor){
  const pop = boardPopupEl;
  if(!pop) return;
  if(!anchor || typeof anchor.getBoundingClientRect !== 'function' || typeof window === 'undefined') return;
  const r = anchor.getBoundingClientRect();
  if(!(r.width > 0)) return;
  const vw = window.innerWidth || 0;
  const pr = typeof pop.getBoundingClientRect === 'function' ? pop.getBoundingClientRect() : null;
  const pw = (pr && pr.width) || 280;
  const ph = (pr && pr.height) || 150;
  let left = r.left + (r.width - pw) / 2;
  left = Math.max(8, Math.min(left, Math.max(8, vw - pw - 8)));
  let top = r.top - ph - 10;
  if(top < 8) top = r.bottom + 10;
  pop.style.left = `${Math.round(left)}px`;
  pop.style.top = `${Math.round(top)}px`;
}
function selectBoardRecord(index, cardEl){
  const items = boardRecords();
  const o = items[index];
  if(!o){ closeBoardSelection(); return; }
  if(boardPanelOpen) closeBoardPanel();
  boardSelectedIndex = index;
  if(typeof document !== 'undefined' && typeof document.querySelectorAll === 'function'){
    document.querySelectorAll('[data-board-select]').forEach(c => { const on = Number(c.dataset.boardSelect) === index; c.classList.toggle('selected', on); c.setAttribute('aria-pressed', on ? 'true' : 'false'); });
  }
  if(boardPopupEl){
    boardPopupEl.innerHTML = boardHeadsUpHtml(o);
    bindBoardPopupActions();
    boardPopupEl.classList.remove('hidden');
    const anchor = cardEl || (typeof document !== 'undefined' && typeof document.querySelector === 'function' ? document.querySelector(`[data-board-select="${index}"]`) : null);
    positionBoardPopup(anchor);
  }
}
function openBoardPanel(){
  const o = boardRecords()[boardSelectedIndex];
  if(!o || !boardPanelEl) return;
  if(boardPopupEl) boardPopupEl.classList.add('hidden');
  boardPanelEl.innerHTML = boardPanelHtml(o);
  bindBoardPanelActions();
  boardPanelEl.classList.remove('hidden');
  boardPanelOpen = true;
  setOverlayOpen('boardpanel', true);
  updateFloatNavVisibility();
  if(typeof boardPanelEl.querySelector === 'function') focusEl(boardPanelEl.querySelector('#boardInfoTitle'));
}
function closeBoardPanel(){
  if(boardPanelEl) boardPanelEl.classList.add('hidden');
  const wasOpen = boardPanelOpen;
  boardPanelOpen = false;
  setOverlayOpen('boardpanel', false);
  updateFloatNavVisibility();
  return { closed: wasOpen };
}
function closeBoardSelection(){
  boardSelectedIndex = -1;
  if(boardPopupEl) boardPopupEl.classList.add('hidden');
  closeBoardPanel();
  if(typeof document !== 'undefined' && typeof document.querySelectorAll === 'function'){
    document.querySelectorAll('[data-board-select]').forEach(c => { c.classList.remove('selected'); c.setAttribute('aria-pressed', 'false'); });
  }
}
function isBoardPopupOpen(){ return !!(boardPopupEl && !boardPopupEl.classList.contains('hidden')); }
function isBoardPanelOpen(){ return boardPanelOpen; }
function getBoardSelectedIndex(){ return boardSelectedIndex; }
function handleBoardSelectionKeydown(event){
  if(!event || event.key !== 'Escape') return false;
  if(boardPanelOpen){ closeBoardPanel(); return true; }
  if(isBoardPopupOpen()){ closeBoardSelection(); return true; }
  if(pageNavExpanded){ setPageNavExpanded(false); return true; }
  return false;
}

/* ---------------- Settings (Build 2) ----------------
   The slim person-scoped screen: door label "Settings", entered
   from the picker entry every signed-in user gets and from the
   menu scene's account stack. Sections, in order: the HWFeed
   toggle, then "Your achievements". The screen is shaped to be
   absorbed by the future Account page build (a simple stacked
   record, one focus per screen). In the demo there is no door:
   the demo has no account. */

function pickerSettingsEntryHtml(){
  if(hubDemoMode) return '';
  return `<button type="button" class="picker-entry" data-settings="1"><strong>Settings</strong><span class="picker-admin-sub">Appearance, feed, and your achievements</span></button>`;
}

function updateSettingsDoorVisibility(){
  if(!settingsBtn) return;
  const show = !hubDemoMode && !!hubSessionToken && (hubAuthStateName === 'signed-in' || hubAuthStateName === 'picker');
  settingsBtn.classList.toggle('hidden', !show);
}

/* The achievements read: the viewer's own, all time, newest
   first. Resolves the item list, or null when the read did not
   land (the screen renders its honest unavailable state). */
async function loadHwfeedAchievements(fetchFn){
  const res = await hwfeedFetchJson('/api/hwfeed/achievements', null, fetchFn);
  if(!res || res.status !== 200) return null;
  if(Array.isArray(res.body)) return res.body;
  if(res.body && Array.isArray(res.body.items)) return res.body.items;
  return null;
}

async function openSettings(fetchFn){
  if(hubDemoMode) return null;
  hwfeedSettingsFromPicker = activeSceneId() !== 'scene-menu';
  hwfeedSettingsData = { feedEnabled: null, achievements: null, loading: true, theme: themeChoice };
  renderFocus('settings', activeSceneId());
  /* The toggle's current state comes from a feed read payload,
     per the contract; a read that does not land leaves the
     toggle in its honest could-not-be-loaded state. */
  const res = await hwfeedFetchJson('/api/hwfeed', null, fetchFn);
  let enabled = null;
  if(res && res.status === 200 && res.body && res.body.state && typeof res.body.state === 'object'){
    hwfeedStateCache = res.body.state;
    hwfeedEnabled = res.body.state.feedEnabled !== false;
    enabled = hwfeedEnabled;
    themeAdoptProfile(res.body.state.uiTheme);
  }
  const achievements = await loadHwfeedAchievements(fetchFn);
  hwfeedSettingsData = { feedEnabled: enabled, achievements, loading: false, theme: themeChoice };
  if(hubFocusScreen === 'settings') renderFocus('settings', focusOrigin);
  return hwfeedSettingsData;
}

/* The toggle: writes feed_enabled through the same state
   endpoint the component's Ignore Feed uses, and applies the
   answer locally only when the write landed. Turning the feed
   back on remounts the widget (hwfeedSaveState carries that);
   turning it off hides it in every scene at once. */
async function toggleSettingsFeed(fetchFn){
  const d = hwfeedSettingsData;
  if(!d || d.feedEnabled === null) return;
  const next = !d.feedEnabled;
  const res = await hwfeedSaveState({ feed_enabled: next }, fetchFn);
  if(res && res.ok){
    d.feedEnabled = next;
    if(hubFocusScreen === 'settings') renderFocus('settings', focusOrigin);
  }
}

function hwfeedRelativeTime(iso){
  const t = Date.parse(iso || '');
  if(!Number.isFinite(t)) return '';
  const diff = Date.now() - t;
  if(diff < 60 * 1000) return 'just now';
  if(diff < 60 * 60 * 1000) return `${Math.floor(diff / 60000)}m ago`;
  if(diff < 24 * 60 * 60 * 1000) return `${Math.floor(diff / 3600000)}h ago`;
  if(diff < 7 * 24 * 60 * 60 * 1000) return `${Math.floor(diff / 86400000)}d ago`;
  try{ return new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); }catch(e){ return ''; }
}

function settingsHtml(){
  const d = hwfeedSettingsData || { feedEnabled: null, achievements: null, loading: false };
  /* While the reads are in flight both sections show neutral
     loading copy only; the could-not-be-loaded states below are
     reserved for a read that actually failed, so the screen
     never flashes an error that flips to content a beat later
     (the HWHQ lane's flag, 2026-12-11). */
  if(d.loading){
    return `<div class="screen-grid"><article class="card"><h2>HWFeed</h2><p>Loading…</p></article></div><div class="screen-grid" style="margin-top:16px"><article class="card"><h2>Appearance</h2><p>Loading…</p></article></div><div class="screen-grid" style="margin-top:16px"><article class="card"><h2>Your achievements</h2><p>Loading…</p></article></div>`;
  }
  const appearanceCard = `<article class="card"><h2>Appearance</h2><p>Choose how the hub looks. Your choice is saved to your profile and honored on every HaydenWorks app you sign into. System follows your device setting.</p><label class="quiet" for="themeSelect">Theme</label><select id="themeSelect" class="theme-select" data-theme-select aria-label="Theme">${[['system', 'System'], ['light', 'Light'], ['dark', 'Dark']].map(([v, l]) => `<option value="${v}"${(themeChoice || d.theme) === v ? ' selected' : ''}>${l}</option>`).join('')}</select></article>`;
  const feedCard = d.feedEnabled === null
    ? `<article class="card"><h2>HWFeed</h2><p>Your feed setting could not be loaded just now. Head back and try Settings again in a moment.</p></article>`
    : `<article class="card"><h2>HWFeed</h2><p>The HWFeed is the live stream of finished HaydenWorks activity: client milestones, new brands launching, and app updates as they ship.</p><p>${d.feedEnabled ? 'Your feed is on.' : 'Your feed is off. While it is off, the feed stays hidden in every HaydenWorks app, with no widget, pill, or tab, until you turn it back on here.'}</p><div class="screen-actions"><button class="btn" type="button" data-settings-feed-toggle="1">${d.feedEnabled ? 'Turn the feed off' : 'Turn the feed on'}</button></div></article>`;
  let achCard;
  if(d.achievements === null){
    achCard = `<article class="card"><h2>Your achievements</h2><p>Your achievements could not be loaded just now.</p></article>`;
  } else if(!d.achievements.length){
    achCard = `<article class="card"><h2>Your achievements</h2><p>No achievements yet. As your milestones complete, they will be listed here.</p></article>`;
  } else {
    achCard = `<article class="card"><h2>Your achievements</h2>${d.achievements.map(a => `<div class="hd-entry"><b>${esc((a && a.headline) || '')}</b><span>${esc(hwfeedRelativeTime(a && a.createdAt))}${a && a.lane ? ` · ${esc(a.lane)}` : ''}</span></div>`).join('')}</article>`;
  }
  return `<div class="screen-grid">${feedCard}</div><div class="screen-grid" style="margin-top:16px">${appearanceCard}</div><div class="screen-grid" style="margin-top:16px">${achCard}</div>`;
}
function getHwfeedSettingsData(){ return hwfeedSettingsData; }

/* ---------------- Connections (Standard 11) ----------------
   The full-catalog connections view (Canonical UI Standard 11,
   Hayden 2026-12-12, DEC-0195 as corrected by DEC-0196; design
   plan/CONNECTIONS-SURFACE-DESIGN.md). One focus screen,
   `connections`, listing every connection this brand's hub has
   or could have: the HaydenWorks services, the White Label
   Circuit's capital partners, and the one account-level entry
   (the activity feed, whose switch lives in Settings). Every
   state derives from data the function already serves (the hub
   state, the Help Desk balance read, the HWFeed read); no
   function change, no invented integration, and no dead button:
   each entry's action opens the existing screen that owns the
   real flow (Standard 11's no-dead-buttons rule). States are
   exactly the standard's three (Connected, Available,
   Unavailable / Coming soon with the reason); partner progress
   (applied, link submitted, approved) rides under Available
   with the progress word on the line (lane decision under the
   standard, recorded in the design file). Within each group,
   entries sort Connected first, then Available, then
   Unavailable, catalog order preserved inside a state. The door
   is the fifth control in the hub's bottom-left account stack;
   connection state is per-brand, so the screen is NOT inside
   the person-scoped Settings screen. In the demo the surface
   renders from the canned state like every demo screen: the
   entries navigate, the Help Desk line reads the demo balance,
   no feed read happens, and the feed entry's action answers
   with the demo notice. */

let connectionsBtn = null;
/* The feed entry's read state: 'loading' until the read lands,
   then true/false (the account's feed switch), or 'error' when
   the read did not land; the entry then keeps an honest
   could-not-be-loaded line and its action still opens Settings.
   connectionsFeedKey remembers which session the landed read
   belongs to, so a state-refresh re-render of this screen does
   not refetch what it already knows. */
let connectionsFeedState = 'loading';
let connectionsFeedKey = null;
let connectionsFeedSeq = 0;

function updateConnectionsDoorVisibility(){
  if(!connectionsBtn) return;
  /* The Asset Bank rule: connection state is per-tenant, so the
     door shows only once a tenant hub is actually open (the
     demo's fictional hub included). */
  const show = hubAuthStateName === 'signed-in' && !!hubStateTenant;
  connectionsBtn.classList.toggle('hidden', !show);
}

const CONN_STATE_ORDER = { connected: 0, available: 1, unavailable: 2 };
const CONN_STATE_LABELS = { connected: 'Connected', available: 'Available', unavailable: 'Unavailable' };
function connChipHtml(state, stateLabel){
  return `<span class="conn-chip ${esc(state)}">${esc(stateLabel || CONN_STATE_LABELS[state] || state)}</span>`;
}
function connEntryHtml(e){
  const chip = e.dynamic === 'feed'
    ? `<span id="connFeedChip">${connChipHtml(e.state, e.stateLabel)}</span>`
    : connChipHtml(e.state, e.stateLabel);
  const line = e.dynamic === 'helpdesk'
    ? `<p id="connHelpdeskLine">${esc(e.line)}</p>`
    : e.dynamic === 'feed'
      ? `<p id="connFeedLine">${esc(e.line)}</p>`
      : `<p>${esc(e.line)}</p>`;
  const action = e.actionSettings
    ? `<div class="screen-actions"><button class="btn small" type="button" data-conn-settings="1">${esc(e.actionLabel)}</button></div>`
    : `<div class="screen-actions"><button class="btn small" type="button" data-screen="${esc(e.actionScreen)}">${esc(e.actionLabel)}</button></div>`;
  return `<article class="card conn-entry"><div class="conn-head"><h3>${esc(e.name)}</h3>${chip}</div>${line}${action}</article>`;
}
function connSortEntries(entries){
  return entries.map((e, i) => ({ e, i }))
    .sort((a, b) => ((CONN_STATE_ORDER[a.e.state] ?? 3) - (CONN_STATE_ORDER[b.e.state] ?? 3)) || (a.i - b.i))
    .map(x => x.e);
}
function connGroupHtml(title, entries, note){
  if(!entries.length) return '';
  return `<h2 class="conn-group-title">${esc(title)}</h2>${note ? `<p class="quiet conn-group-note">${esc(note)}</p>` : ''}<div class="conn-list">${connSortEntries(entries).map(connEntryHtml).join('')}</div>`;
}
function connectionsHasHqBuildTrack(){
  const fromJourney = Array.isArray(DATA.journey && DATA.journey.tracks) && DATA.journey.tracks.some(t => t && t.track === 'hqbuild');
  const fromClient = Array.isArray(DATA.client && DATA.client.journey_tracks) && DATA.client.journey_tracks.some(t => t && t.track === 'hqbuild');
  return !!(fromJourney || fromClient);
}
function connectionsHelpdeskLineText(){
  if(helpdeskBalanceData && helpdeskDataTenant === activeTenantSlug() && helpdeskBalanceData.totalAvailable != null){
    return `You have ${helpdeskBalanceData.totalAvailable} credit${helpdeskBalanceData.totalAvailable === 1 ? '' : 's'} available${helpdeskBalanceData.totalHeld ? `, ${helpdeskBalanceData.totalHeld} on hold` : ''}. Book a session or check your credits in Help Desk.`;
  }
  if(!hubSessionToken && !hubDemoMode) return 'Sign in to see your credit balance.';
  return 'Loading your credit balance…';
}
function connectionsServiceEntries(){
  const L = DATA.links || {}, S = DATA.source_summary || {}, N = DATA.native_display || {};
  const entries = [];
  /* Opportunity HQ: connected when the hub carries the live HQ
     link; the status line is the served HQ status text, with
     the board count as the fallback line. */
  if(external(L.opportunity_hq_lite)){
    const opps = Array.isArray(N.opportunities) ? N.opportunities : [];
    const statusText = typeof S.opportunity_hq_status === 'string' && S.opportunity_hq_status.trim() ? S.opportunity_hq_status.trim()
      : opps.length ? `${opps.length} record${opps.length === 1 ? '' : 's'} on your board.`
      : 'Your Opportunity HQ is live.';
    entries.push({ name: 'Opportunity HQ', state: 'connected', line: statusText, actionScreen: 'opportunity_hq', actionLabel: 'Open Opportunity HQ' });
  } else if(connectionsHasHqBuildTrack()){
    entries.push({ name: 'Opportunity HQ', state: 'unavailable', stateLabel: 'Coming soon', line: 'Your Opportunity HQ is in build. It connects here when it goes live.', actionScreen: 'opportunity_hq', actionLabel: 'See HQ status' });
  } else {
    entries.push({ name: 'Opportunity HQ', state: 'unavailable', line: 'Not part of your current package.', actionScreen: 'opportunity_hq', actionLabel: 'See HQ status' });
  }
  /* Help Desk: connected for every tenant while the contract is
     present (the shell's own presence rule); the live status
     line is the loaded balance, refreshed by
     loadConnectionsDynamic into #connHelpdeskLine. */
  if(!helpdeskContractPresent()){
    entries.push({ name: 'Help Desk', state: 'unavailable', line: 'Not configured for this hub.', actionScreen: 'helpdesk', actionLabel: 'Open Help Desk' });
  } else {
    entries.push({ name: 'Help Desk', state: 'connected', line: connectionsHelpdeskLineText(), actionScreen: 'helpdesk', actionLabel: 'Open Help Desk', dynamic: 'helpdesk' });
  }
  /* Your website: the website screen's own two states. */
  if(external(L.site_public)){
    entries.push({ name: 'Your website', state: 'connected', line: 'Your published website is connected to this hub.', actionScreen: 'website', actionLabel: 'Open Website' });
  } else {
    entries.push({ name: 'Your website', state: 'unavailable', stateLabel: 'Coming soon', line: 'In build; it connects here when published.', actionScreen: 'website', actionLabel: 'See Website status' });
  }
  /* Brand files: the tenant's own Drive folder, or the
     brand_assets screen's configuration-needed state. */
  if(external(L.assets_folder)){
    entries.push({ name: 'Brand files (Google Drive)', state: 'connected', line: 'Your finalized brand files live in your Drive folder.', actionScreen: 'brand_assets', actionLabel: 'Open Brand Assets' });
  } else {
    entries.push({ name: 'Brand files (Google Drive)', state: 'unavailable', line: 'Not connected yet.', actionScreen: 'brand_assets', actionLabel: 'Open Brand Assets' });
  }
  return entries;
}
/* Why every partner is unavailable while the Circuit's gates
   stand: the Circuit screen's own gate wording, derived from
   the same gates the screen reads. */
function connectionsGateReason(){
  const gates = (DATA.white_label && DATA.white_label.gates) || {};
  const eligible = gates.bonus_in_package === true && gates.approved === true;
  if(!eligible) return 'Your White Label Bonus has not been approved yet, so the Circuit stays closed.';
  const status = circuitTrackStatus();
  if(status === 'gathering_site') return 'First, your website: HaydenWorks obtains or connects the site your partner links will live on. The Circuit opens right after.';
  if(status === 'gates_unmet'){
    const unmet = whiteLabelUnmetGatesShell();
    if(unmet.includes('payment') && unmet.includes('website')) return 'Two gates are still open: your payment standing and your website. Open the Circuit to see exactly what unblocks it.';
    if(unmet.includes('payment')) return 'One gate is still open: your payment standing. Open the Circuit to see exactly what unblocks it.';
    if(unmet.includes('website')) return 'One gate is still open: your website. Open the Circuit to see exactly what unblocks it.';
    return 'One gate is still open before the Circuit starts. Open the Circuit to see exactly what unblocks it.';
  }
  return 'The Circuit is not open yet.';
}
const CONN_PARTNER_PROGRESS = { applied: 'Applied', link_submitted: 'Link submitted', approved: 'Approved' };
function connectionsPartnerGroups(){
  const wl = DATA.white_label;
  if(!wl || typeof wl !== 'object'){
    /* No Circuit record at all: one honest entry in place of
       the twenty, exactly the case the circuit screen's own
       not-on-your-package card covers. */
    return [{ title: 'Capital partners', entries: [{ name: 'White Label Circuit', state: 'unavailable', line: 'Not part of your current package.', actionScreen: 'circuit', actionLabel: 'See the Circuit' }] }];
  }
  const gates = wl.gates || {};
  const eligible = gates.bonus_in_package === true && gates.approved === true;
  const status = circuitTrackStatus();
  const gated = !eligible || status === 'not_eligible' || status === 'gates_unmet' || status === 'gathering_site';
  const gateReason = gated ? connectionsGateReason() : '';
  const groupDefs = [
    { category: 'real_estate', title: 'Capital partners · Real estate lending' },
    { category: 'business', title: 'Capital partners · Business lending' },
  ];
  return groupDefs.map(({ category, title }) => ({
    title,
    entries: circuitCategoryPartners(category).map(p => {
      if(gated) return { name: p.name, state: 'unavailable', line: gateReason, actionScreen: 'circuit', actionLabel: 'Open the Circuit' };
      const s = circuitPartnerStatus(p.id);
      if(s === 'link_live') return { name: p.name, state: 'connected', line: 'Live on your site under your brand.', actionScreen: 'circuit', actionLabel: 'Open in the Circuit' };
      if(CONN_PARTNER_PROGRESS[s]) return { name: p.name, state: 'available', line: `${CONN_PARTNER_PROGRESS[s]}. Continue in the Circuit to pick up where you left off.`, actionScreen: 'circuit', actionLabel: 'Continue in the Circuit' };
      if(s === 'closed') return { name: p.name, state: 'unavailable', line: 'This pathway is closed.', actionScreen: 'circuit', actionLabel: 'Open the Circuit' };
      return { name: p.name, state: 'available', line: p.description || 'You can apply with this partner through the Circuit.', actionScreen: 'circuit', actionLabel: 'Open in the Circuit' };
    }),
  }));
}
/* The feed entry's chip and line for each read state. In the
   demo the view is the demo's: no read stands behind it, and
   the copy says where the switch lives in a live hub. */
function connectionsFeedView(){
  if(hubDemoMode) return { state: 'available', stateLabel: null, line: 'Account setting. In your live hub, the feed switch lives in Settings.' };
  if(connectionsFeedState === true) return { state: 'connected', stateLabel: null, line: 'Account setting. Your feed is on; manage it in Settings.' };
  if(connectionsFeedState === false) return { state: 'available', stateLabel: null, line: 'Account setting. Your feed is off; turn it back on in Settings.' };
  if(connectionsFeedState === 'error') return { state: 'available', stateLabel: null, line: 'Account setting. Your feed setting could not be loaded just now; open Settings to check.' };
  return { state: 'available', stateLabel: null, line: 'Account setting. Loading your current setting…' };
}
function connectionsFeedEntry(){
  const v = connectionsFeedView();
  return { name: 'HaydenWorks activity feed', state: v.state, stateLabel: v.stateLabel, line: v.line, actionSettings: true, actionLabel: 'Open Settings', dynamic: 'feed' };
}
function connectionsHtml(){
  const partnerGroups = connectionsPartnerGroups();
  const wl = DATA.white_label;
  const wiringNote = wl && typeof wl === 'object' && wl.integration && wl.integration.complete === true
    ? 'Integration complete: HaydenWorks is wiring your routes.'
    : '';
  const parts = [connGroupHtml('Your HaydenWorks services', connectionsServiceEntries())];
  partnerGroups.forEach((g, idx) => { parts.push(connGroupHtml(g.title, g.entries, idx === 0 ? wiringNote : '')); });
  parts.push(connGroupHtml('Your account', [connectionsFeedEntry()]));
  return parts.join('');
}
function updateConnectionsHelpdeskLine(){
  const el = $('connHelpdeskLine');
  if(!el) return;
  if(helpdeskBalanceData && helpdeskDataTenant === activeTenantSlug() && helpdeskBalanceData.totalAvailable != null){
    el.textContent = connectionsHelpdeskLineText();
    return;
  }
  if(getHelpDeskState() === 'failure') el.textContent = 'Your credit balance could not be loaded just now. Open Help Desk to check your credits.';
  else if(getHelpDeskState() === 'missing-config') el.textContent = 'Not configured for this hub.';
}
function updateConnectionsFeedEntry(){
  const chip = $('connFeedChip');
  const line = $('connFeedLine');
  if(!chip && !line) return;
  const v = connectionsFeedView();
  if(chip) chip.innerHTML = connChipHtml(v.state, v.stateLabel);
  if(line) line.textContent = v.line;
}
/* The screen's two live reads, kicked on arrival by the
   renderFocus branch (and re-kicked harmlessly by a
   state-refresh re-render: the balance comes from the Help
   Desk tenant-tagged cache when it already stands, and the
   feed read is keyed to the session so a landed read is not
   refetched). Both updaters re-check that the connections
   screen is still the one showing before they touch it. */
async function loadConnectionsDynamic(fetchFn){
  if(helpdeskContractPresent()){
    if(helpdeskBalanceData && helpdeskDataTenant === activeTenantSlug()){
      if(hubFocusScreen === 'connections') updateConnectionsHelpdeskLine();
    } else {
      await loadHelpDesk(fetchFn || null);
      if(hubFocusScreen === 'connections') updateConnectionsHelpdeskLine();
    }
  }
  if(hubDemoMode){
    connectionsFeedState = 'demo';
    if(hubFocusScreen === 'connections') updateConnectionsFeedEntry();
    return connectionsFeedState;
  }
  const key = `${activeTenantSlug()}|${hubSessionToken ? 'session' : 'none'}`;
  if(connectionsFeedKey === key && connectionsFeedState !== 'loading'){
    if(hubFocusScreen === 'connections') updateConnectionsFeedEntry();
    return connectionsFeedState;
  }
  connectionsFeedKey = key;
  /* A later kick supersedes this one: the renderFocus branch
     kicks with the ambient fetch and an opener may immediately
     re-kick with an explicit one, and the slower answer must
     not overwrite the fresher state. */
  const feedSeq = ++connectionsFeedSeq;
  const res = await hwfeedFetchJson('/api/hwfeed', null, fetchFn);
  if(feedSeq !== connectionsFeedSeq) return connectionsFeedState;
  if(res && res.status === 200 && res.body && res.body.state && typeof res.body.state === 'object'){
    hwfeedStateCache = res.body.state;
    hwfeedEnabled = res.body.state.feedEnabled !== false;
    connectionsFeedState = hwfeedEnabled;
  } else {
    /* A read that did not land does not hold the key: the entry
       shows its could-not-be-loaded line, and a later arrival
       on this screen retries the read. */
    connectionsFeedState = 'error';
    connectionsFeedKey = null;
  }
  if(hubFocusScreen === 'connections') updateConnectionsFeedEntry();
  return connectionsFeedState;
}
function openConnections(fetchFn){
  connectionsFeedState = hubDemoMode ? 'demo' : 'loading';
  connectionsFeedKey = null;
  renderFocus('connections', activeSceneId());
  /* The renderFocus branch already kicked the dynamic loads
     with the ambient fetch; an explicit fetch (the harness's
     spy) re-runs them so the injected transport is the one the
     reads land through. */
  if(fetchFn) return loadConnectionsDynamic(fetchFn);
  return connectionsFeedState;
}
function getConnectionsFeedState(){ return connectionsFeedState; }
/* ------------------------------------------------------------------
   Constellation hero (2026-12-10, the constellation design record in plan/):
   the HWOrb canvas layer (the shared orb library, vendored
   verbatim at assets/hw-orb.js per ORB-LIBRARY.md) mounted as
   the hub home's hero, rendering
   the signed-in client's own journey as a constellation: one band
   per journey stage, one dot per step, their own Opportunity
   Board records when their served state carries them, and their
   earned achievements as star points, around a core that
   brightens with journey progress.

   HARD BOUNDARY: the payload is built ONLY from DATA, the state
   this session already loaded for its own tenant from
   GET /api/hub/state, and only from fields the hub already renders
   for that client (step key/title/status/held/date, earned
   achievement name/track/date, board contact/status). No new
   fetch, no new route, no other tenant, nothing internal. The
   layer holds no keys, fetches nothing, and writes nothing; the
   shell owns session, data, and every consequence of its events.

   FALLBACK: the hero is an additive sibling block on the home.
   It is created only after a real tenant state loads, reveals
   its canvas only when the layer is created with data, and
   collapses to a one-line note if the layer cannot load or run.
   The header card, the journey map, and every navigation path
   are never touched by this code, so the standard home renders
   complete with or without it.

   INTERACTION (design sections 4A/4B): the layer renders hover
   popups from each record's label + statusLine, the nested Orb
   model on expansion, band migration on stage change, and
   grab-drag with dwell re-anchor as its own internal view state
   (never a server write, never the shell's business). Selection
   surfaces here as the panel with the record's plain-view data
   and the one-tap-deeper doors to the existing plain views. The
   engagement pull is driven ONLY by diffing successive served
   states under this session (a step completing, a badge earned,
   a board record changing state), sent to the layer as field
   events typed with this surface's own engagementTypes — real
   served changes only; there is no feed of in-flight work here,
   by the standing boundary. */
const CONSTELLATION_LAYER_URL = './assets/hw-orb.js';
const CONSTELLATION_LAYER_TIMEOUT_MS = 20000;
let constellationEls = null; /* { root, stage, note, popup, caption, actions, canvas } */
let constellationLayer = null; /* the HWOrb instance */
let constellationLayerGround = null; /* the ground the live layer was created with (Standard 12 Phase 3 re-ground) */
let constellationLayerStatus = 'idle'; /* idle | loading | ready | failed */
let constellationLayerTimer = null;
let constellationTenant = null;
let constellationPayload = null; /* last payload built for the live tenant */
let constellationPrevStates = null; /* id -> state at the previous build (change diff) */
let constellationDotsById = {}; /* id -> { dot, title, sub, events } for panel lines + orb records */
let constellationSelected = '';
let constellationPopupId = ''; /* touch beat-one dot awaiting beat two */
let constellationSyncingLayer = false; /* re-entrancy guard for expand/collapse sync */
let constellationResizeBound = false;

function constellationMotion(){
  try{
    if(typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 'reduced';
  }catch(e){ /* no preference readable: full motion */ }
  return 'full';
}
/* The engagement pull's diff (design 4A.4): every dot, in
   payload order, whose SERVED state just changed the way the
   client surface marks — a step completing, a badge newly
   earned, a board record changing state — typed with this
   surface's engagementTypes. Empty on a first build (no
   previous snapshot) and when nothing changed: real served
   changes only, never simulated. Pure, so the harness can
   drive it. */
function constellationDetectChanges(prevStates, dots){
  if(!prevStates || !Array.isArray(dots)) return [];
  const changes = [];
  for(const d of dots){
    if(!d || !d.id) continue;
    const before = prevStates[d.id];
    if(d.kind === 'step' && before && before !== 'done' && d.state === 'done') changes.push({ id: d.id, type: 'step-completed' });
    else if(d.kind === 'badge' && !before) changes.push({ id: d.id, type: 'badge-earned' });
    else if(d.kind === 'board' && before && before !== d.state) changes.push({ id: d.id, type: 'board-changed' });
  }
  return changes;
}
/* The payload builder. Pure over the given state (defaults to the
   live DATA / hubStateTenant) so the harness can drive it with a
   fixture. Field whitelist per the design record: nothing outside
   what the hub already renders for this client is read. A dot's
   "orbit" counts the client-visible history points its selection
   orb carries: a step's served date and its hold, a badge's
   earned date; board records carry none (no timestamps served). */
function buildConstellationPayload(state, tenant){
  const S = state || DATA;
  const slug = tenant || hubStateTenant;
  if(!S || !slug || S === SHELL_PLACEHOLDER_STATE) return null;
  const clusters = [];
  const dots = [];
  const clusterKeys = new Set();
  const addCluster = (key, label, accent) => {
    if(clusterKeys.has(key)) return;
    clusterKeys.add(key);
    clusters.push({ key, label, accent });
  };
  const saved = DATA;
  try{
    /* journeyTrackEntries() reads the global DATA; run it against
       the state under construction, then restore. DATA is only
       ever this session's own tenant state. */
    DATA = S;
    if(isJourneyV13()){
      for(const e of journeyTrackEntries()){
        if(e.track.key === 'white_label') continue; /* gate block: no steps, no dots */
        if(!e.steps.length) continue;
        addCluster(e.track.key, e.track.label, e.track.accent);
        for(const s of e.steps){
          if(!s || !s.key) continue;
          dots.push({
            id: 'step:' + s.key, kind: 'step', cluster: e.track.key,
            state: s.held ? 'held' : (s.status === 'done' ? 'done' : s.status === 'current' ? 'current' : 'todo'),
            label: s.title || '',
            orbit: (s.date ? 1 : 0) + (s.held ? 1 : 0),
          });
        }
      }
    }
    const progress = journeyProgress() / 100;
    DATA = saved;
    (Array.isArray(S.achievements) ? S.achievements : []).forEach(a => {
      if(!a || a.status !== 'earned' || !a.name) return;
      if(!clusterKeys.has(a.track)) return; /* a star lives in its track's cluster */
      dots.push({ id: 'badge:' + a.name, kind: 'badge', cluster: a.track, state: 'earned', label: a.name, orbit: 1 });
    });
    const opps = (S.native_display && Array.isArray(S.native_display.opportunities)) ? S.native_display.opportunities : [];
    if(opps.length){
      addCluster('board', 'Opportunity Board', '#f0c979');
      opps.forEach((o, i) => {
        if(!o) return;
        dots.push({
          id: 'board:' + i, kind: 'board', cluster: 'board',
          state: String(o.status || 'New').toLowerCase(),
          label: o.contact || 'Opportunity',
          orbit: 0,
        });
      });
    }
    return { tenant: slug, progress, motion: constellationMotion(), clusters, dots };
  }catch(e){
    DATA = saved;
    return null;
  }
}
/* Popup/panel lines for a dot, in the plain views' own words.
   Built alongside the live payload so hover, the touch beats,
   and the selection panel can never disagree with the lists. */
function constellationIndexDots(payload){
  const byId = {};
  if(!payload) { constellationDotsById = byId; return; }
  const clusterLabels = {};
  for(const c of payload.clusters || []) clusterLabels[c.key] = c.label;
  const S = DATA;
  const saved = DATA;
  try{
    DATA = S;
    const entries = isJourneyV13() ? journeyTrackEntries() : [];
    DATA = saved;
    const stepWhen = {};
    const stepEvents = {};
    for(const e of entries){
      for(const s of e.steps || []){
        if(!s || !s.key) continue;
        stepWhen['step:' + s.key] = constellationStepWhen(s, e);
        /* The record's client-visible history, from the served
           fields only (design section 3): its date, and its hold.
           These feed the layer's nested Orb model. */
        const evs = [];
        if(s.date) evs.push({ type: 'step-completed', at: String(s.date) });
        if(s.held) evs.push({ type: 'step-held', at: s.date ? String(s.date) : '' });
        stepEvents['step:' + s.key] = evs;
      }
    }
    for(const d of payload.dots || []){
      let sub = '';
      let events = [];
      if(d.kind === 'step'){ sub = `${clusterLabels[d.cluster] || ''} · ${stepWhen[d.id] || ''}`; events = stepEvents[d.id] || []; }
      else if(d.kind === 'badge'){
        const a = (Array.isArray(S.achievements) ? S.achievements : []).find(x => x && x.name === d.label);
        sub = 'Achievement · ' + (a && a.date ? `Earned ${a.date}` : 'Earned');
        events = [{ type: 'badge-earned', at: a && a.date ? String(a.date) : '' }];
      }
      else if(d.kind === 'board'){
        const opps = (S.native_display && Array.isArray(S.native_display.opportunities)) ? S.native_display.opportunities : [];
        const o = opps[Number(d.id.slice('board:'.length))];
        sub = 'Opportunity Board · ' + ((o && o.status) || 'New');
        events = []; /* no timestamps are served for board records */
      }
      byId[d.id] = { dot: d, title: d.label || '', sub, events };
    }
  }catch(e){ /* lines are an enhancement; the field still renders */ }
  constellationDotsById = byId;
}
/* ------------------------------------------------------------------
   Opportunity Board screen: the served native_display.opportunities
   array rendered as the list of native record cards (the board's
   shipped face). The list is the record system of record
   (Standard 10); every record renders as its own card. */
/* Board freshness (live board read, CLIENTOS-0022): the served
   state's board_as_of is the platform read's own timestamp,
   passed through by the function (HUB-BOARD-CONTRACT v1). The
   line renders only when a usable stamp was served: the seed
   payload carries none, a failed live read serves null, and the
   demo never sets one, so all three stay lineless rather than
   showing a fabricated freshness. */
function boardFreshnessHtml(){
  const asOf = (DATA && DATA.native_display) ? DATA.native_display.board_as_of : null;
  if(!asOf) return '';
  const t = Date.parse(asOf);
  if(!Number.isFinite(t)) return '';
  return `<p class="home-freshness" data-board-freshness>Board as of ${esc(notifDateLabel(new Date(t).toISOString()))}</p>`;
}
function boardScreenHtml(){
  const items = (DATA && DATA.native_display && Array.isArray(DATA.native_display.opportunities)) ? DATA.native_display.opportunities : [];
  if(!items.length){
    return boardFreshnessHtml() + `<article class="card"><h2>Your board is empty for now</h2><p>When records land on your Opportunity Board, they will show here.</p></article>`;
  }
  return boardFreshnessHtml() + opportunityCards(items);
}
function getConstellationGround(){ return { layerGround: constellationLayerGround, layerStatus: constellationLayerStatus, resolved: themeResolved }; }

/* ------------------------------------------------------------------
   The HWOrb translator: the internal payload (above) rendered
   into the shared orb library's shape (design section 3). Bands
   outermost to innermost carry stage; states are keyed
   compositely ("<status>:<track>") so the track accent language
   survives inside the library's state -> {band, color} map. */
function constellationMixHex(hex, other, t){
  const parse = (h) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(h || ''));
    if(!m) return [0, 0, 0];
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const a = parse(hex), b = parse(other);
  const c = a.map((v, i) => Math.round(v + (b[i] - v) * t));
  return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
}
/* Corporate stylization (Hayden's ruling, 2026-12-10, Floor Feed
   orb addendum): on the business webapps the orb reads corporate,
   not gamified. Since HWOrb 1.2.0 the library's business theme
   (its default, named explicitly in the options below) carries
   that register natively: flattened band anchor tables, the
   precise easeOutCubic snap, the business backdrop washes, fine
   guide rings, tightened core glow, and comets off. The 1.0.0-era
   host overrides that compensated for the unthemed library
   (flattened band size/brightness/halo/speed, the explicit
   comets switch) are retired; the theme owns them now. What
   stays the host's is its own hues: this surface's states are
   per-track composites the theme palette cannot key, so state,
   family, and core colors remain the hub's own, desaturated
   toward their own gray at one uniform ratio, so color and
   radius carry state and stage, never heat theatre. See the
   design record, section 4B. */
const CONSTELLATION_TONE = 0.5;
/* The tone pass, with the ground parameter the theme design
   settled (plan/THEME-MODE-DESIGN.md section 2; Standard 12
   Phase 3, 2026-12-13): the desaturation toward the hue's own
   gray is ground-independent, but on a light ground the toned
   result is then mixed toward the deep ink pole so host-carried
   state, family, and core colors hold the same legibility the
   business palette has on dark. Dark behavior is byte-identical
   to the pre-Phase-3 pass. The ground defaults to the shell's
   resolved theme, so every existing caller follows the theme;
   callers may name a ground explicitly. */
const CONSTELLATION_LIGHT_INK = '#16283f';
const CONSTELLATION_LIGHT_TONE_MIX = 0.28;
function constellationTone(hex, t, ground){
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
  if(!m) return hex;
  const n = parseInt(m[1], 16);
  const rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const gray = Math.round(0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]);
  const c = rgb.map(v => Math.round(v + (gray - v) * t));
  const toned = '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
  const g = ground === 'light' || ground === 'dark' ? ground : themeResolved;
  return g === 'light' ? constellationMixHex(toned, CONSTELLATION_LIGHT_INK, CONSTELLATION_LIGHT_TONE_MIX) : toned;
}
/* The two pole mixes in buildOrbOptions are ground-sensitive in
   the same way (design section 2): the 'current' mix whitens the
   accent on dark and darkens it on light; the 'todo' mix sinks
   the accent toward the dark pole on dark and mutes it toward
   the white pole on light. */
function constellationCurrentMix(accent){
  return themeResolved === 'light' ? constellationMixHex(accent, CONSTELLATION_LIGHT_INK, 0.18) : constellationMixHex(accent, '#ffffff', 0.18);
}
function constellationTodoMix(accent){
  return themeResolved === 'light' ? constellationMixHex(accent, '#ffffff', 0.62) : constellationMixHex(accent, '#04070d', 0.62);
}
function constellationOrbStateOf(d){
  if(d.kind === 'badge') return 'earned:' + d.cluster;
  if(d.kind === 'board') return d.state === 'new' ? 'board:new' : 'board:other';
  return d.state + ':' + d.cluster;
}
/* Phone-width test for the orb decisions (fleet GUI ruling
   2026-12-15): the same 560px breakpoint the shell's mobile media
   queries use. Read at layer construction time only. */
function orbViewportNarrow(){
  return typeof window !== 'undefined' && typeof window.innerWidth === 'number' && window.innerWidth <= 560;
}
/* The view inset the hero passes on phone widths (HWOrb 1.10.0
   viewInsetTop; fleet GUI ruling 2026-12-15, library-side update
   the same day): the library defines the inset as the px at the
   top of the viewport occupied above the field. On the hub home
   that is the hero's own head block (kicker + subtitle) sitting
   above the stage, so its measured height is the inset: the
   field centre rises by half of it, into the middle of the
   visible band, and the upward pan bound widens by the full
   inset. Desktop passes zero, which the library defines as
   exactly the pre-1.10.0 geometry. Measured at construction
   time, like ground. An unmeasurable head passes zero. */
function heroViewInsetTop(){
  if(!orbViewportNarrow()) return 0;
  try{
    const head = typeof document !== 'undefined' && typeof document.querySelector === 'function' ? document.querySelector('.constellation-head') : null;
    const h = head && typeof head.offsetHeight === 'number' ? head.offsetHeight : 0;
    return h > 0 ? Math.round(h) : 0;
  }catch(e){ return 0; }
}
/* Live inset sync (HWOrb 1.10.0 setViewInsetTop): the layer is
   often created while the menu scene is not yet visible, and a
   head inside a display:none scene measures zero, so the
   construction-time inset can land at zero. Every arrival at
   the menu scene, and the end of layer creation, re-measures
   and hands the layer the current inset; the library re-clamps
   the pan against the new bound. Guarded end to end: the inset
   is an enhancement and never breaks navigation. */
function syncHeroViewInset(){
  try{
    if(!constellationLayer || constellationLayerStatus !== 'ready' || typeof constellationLayer.setViewInsetTop !== 'function') return;
    const next = heroViewInsetTop();
    if(typeof constellationLayer.viewInsetTop === 'function' && constellationLayer.viewInsetTop() === next) return;
    constellationLayer.setViewInsetTop(next);
  }catch(e){ /* guarded: see above */ }
}
function buildOrbOptions(payloadOverride){
  const payload = payloadOverride || constellationPayload;
  const states = {};
  if(payload){
    for(const c of payload.clusters || []){
      if(c.key === 'board') continue;
      states['done:' + c.key] = { band: 'done', color: constellationTone(c.accent, CONSTELLATION_TONE) };
      states['current:' + c.key] = { band: 'working', color: constellationTone(constellationCurrentMix(c.accent), CONSTELLATION_TONE) };
      states['todo:' + c.key] = { band: 'ahead', color: constellationTone(constellationTodoMix(c.accent), CONSTELLATION_TONE) };
      states['held:' + c.key] = { band: 'held', color: constellationTone('#a89a7d', 0.35) };
      states['earned:' + c.key] = { band: 'done', color: constellationTone('#ffe9a8', CONSTELLATION_TONE) };
    }
  }
  states['board:new'] = { band: 'working', color: constellationTone('#f0c979', CONSTELLATION_TONE) };
  states['board:other'] = { band: 'ahead', color: constellationTone('#8a744a', 0.35) };
  const brand = (DATA && DATA.client && (DATA.client.client_name || DATA.client.brand_name)) || 'Your journey';
  const firstTrack = payload ? (payload.clusters || []).find(c => c.key !== 'board') : null;
  return {
    /* The library's corporate register, named rather than ridden
       (HWOrb 1.2.0): the business theme is the library default;
       naming it keeps this surface's contract explicit. The
       painted background is the 1.2.0 backdrop this hero has
       always rendered (business washes, grain, vignette); the
       transparent mode is for hosts that own their backdrop. */
    theme: 'business',
    background: 'painted',
    /* Orb on mobile (fleet GUI ruling 2026-12-15, library-side
       update the same day): the hero passes viewInsetTop, the
       HWOrb 1.10.0 mechanism (the library is vendored at 1.12.0,
       byte-identical, never edited; 1.12.0 since the CLIENTOS-0027
       vendoring of 2026-12-15): on phone widths the
       measured hero head height (heroViewInsetTop), zero on
       desktop. The fit option is not passed: the library default
       geometry stands, and at zero inset it is exactly the
       pre-1.10.0 geometry. The interim shell-side cover fit
       staged earlier the same day is superseded by this wiring
       and removed; the record is in
       evidence/fleet-gui-rulings-build-2026-12-15.md. The
       library's 1.11.0 bandAt probe is not wired: the hub has no
       banded orb view (the Asset Bank popup is the shell's DOM
       implementation; the hero is not Show-rail banded). */
    viewInsetTop: heroViewInsetTop(),
    /* Standard 12 Phase 3 (2026-12-13): the library's ground
       signal is the host's RESOLVED theme. The library resolves
       it for real (the ground contract carried unchanged from
       1.8.0 through the 1.11.0 re-vendor, CLIENTOS-0026, and
       the 1.12.0 re-vendor, CLIENTOS-0027):
       ground 'light' selects the businessLight
       constant set (near-white base, slate ring ink, dark slate
       labels, glow as a saturated halo), 'dark' is the shipped
       dark set, and stats().ground reports what was resolved.
       Ground is a construction-time constant set in the library,
       so a theme flip re-creates the layer (see
       refreshConstellationHero's re-ground step); there is no
       live toggle to call. The host passes NO effects option:
       the library default stands untouched on this surface
       (the 0.5 fleet default is an HWHQ shell/state-layer
       choice; its fleet-wide extension is Hayden's open call,
       not ruled, recorded in
       evidence/phase3-orb-180-2026-12-13.md). */
    ground: themeResolved,
    /* Bands outermost to innermost carry stage (design 4B); the
       lo/hi fractions are the design's annuli, and they are all
       the host passes: size, brightness, halo, and drift speed
       resolve from the business theme's flattened anchor tables
       per band position (near-uniform dots, tight glow, calm
       drift), which the library owns since its themed release. */
    bands: [
      { key: 'ahead', label: 'Ahead', lo: 0.74, hi: 0.98 },
      { key: 'held', label: 'On hold', lo: 0.66, hi: 0.74 },
      { key: 'working', label: 'In progress', lo: 0.56, hi: 0.66 },
      { key: 'done', label: 'Done', lo: 0.36, hi: 0.54 },
    ],
    states,
    defaultState: firstTrack ? 'todo:' + firstTrack.key : 'board:other',
    core: { label: brand, sublabel: 'Your journey', color: constellationTone('#36ccff', 0.62) },
    engagementTypes: ['step-completed', 'badge-earned', 'board-changed'],
    families: { completion: constellationTone('#7ee2a8', CONSTELLATION_TONE), milestone: constellationTone('#ffe9a8', CONSTELLATION_TONE), attention: constellationTone('#f0c979', CONSTELLATION_TONE) },
    eventFamilies: { 'step-completed': 'completion', 'step-held': 'attention', 'badge-earned': 'milestone', 'board-changed': 'attention' },
    /* The shared tuned constants (ORB-LIBRARY.md), named rather
       than ridden so this surface's contract is explicit. Comets
       are not named: the business theme's default is off, which
       is design 4B's calm rule, and the theme owns it now. */
    holdMs: 8000,
    dwellMs: 1000,
    dragThresholdPx: 6,
    tapSlopPx: 8,
    hitRadiusPx: 16,
    maxDots: 400,
    expandCap: 60,
    reducedMotion: payload ? payload.motion === 'reduced' : constellationMotion() === 'reduced',
    onSelect: (id, info) => constellationHandleTap(String(id || ''), info && info.kind === 'touch' ? 'touch' : 'mouse'),
    onHover: (id, point) => onConstellationHover(id ? String(id) : null, point),
    onExpand: () => { /* the panel already follows onSelect */ },
    onCollapse: () => { if(!constellationSyncingLayer) constellationClearSelection(true); },
  };
}
function buildOrbData(changes, payloadOverride){
  const payload = payloadOverride || constellationPayload;
  if(!payload) return null;
  const records = (payload.dots || []).map(d => {
    const meta = constellationDotsById[d.id] || {};
    return {
      id: d.id,
      state: constellationOrbStateOf(d),
      label: d.label || '',
      statusLine: meta.sub || '',
      events: Array.isArray(meta.events) ? meta.events : [],
    };
  });
  const events = (changes || []).map(c => {
    const meta = constellationDotsById[c.id] || {};
    const own = (meta.events || []).find(e => e.type === c.type);
    return { recordId: c.id, type: c.type, at: own && own.at ? own.at : new Date().toISOString() };
  });
  /* Volume is the caller's unit (ORB-LIBRARY.md): the library's
     core intensity runs 0.35 + 0.55 * clamp(volume / 40), so the
     journey progress fraction is handed over in fortieths and
     the core fills with light across exactly the journey. */
  return { records, events, volume: payload.progress * 40 };
}
function constellationStepWhen(step, entry){
  /* The journey list's own state line (journeyStepHtml), reused so
     a tap caption can never disagree with the list below it. */
  if(step.held) return 'On hold';
  if(step.date) return String(step.date) + (step.date_estimated ? ' est.' : '');
  if(step.status === 'done') return 'Done';
  if(step.status === 'current') return 'In progress';
  return entry && entry.state === 'current' ? 'Up next' : 'Ahead';
}
function ensureConstellationHero(){
  if(constellationEls) return constellationEls;
  if(typeof document === 'undefined' || typeof document.querySelector !== 'function') return null;
  const layout = document.querySelector('.menu-layout');
  if(!layout || typeof layout.insertBefore !== 'function' || typeof document.createElement !== 'function') return null;
  const root = document.createElement('section');
  root.className = 'constellation-hero';
  root.id = 'constellationHero';
  root.setAttribute('aria-label', 'Your journey as a constellation');
  const head = document.createElement('div');
  head.className = 'constellation-head';
  head.innerHTML = '<p class="kicker">Your constellation</p><p class="constellation-sub">Every light is a step on your journey.</p>';
  const stage = document.createElement('div');
  stage.className = 'constellation-stage';
  const note = document.createElement('p');
  note.className = 'constellation-note';
  note.textContent = 'Loading your constellation…';
  stage.appendChild(note);
  const canvas = document.createElement('canvas');
  canvas.className = 'constellation-canvas';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Your journey constellation');
  canvas.style.display = 'none';
  stage.appendChild(canvas);
  const popup = document.createElement('div');
  popup.className = 'constellation-popup';
  popup.style.display = 'none';
  stage.appendChild(popup);
  const caption = document.createElement('p');
  caption.className = 'constellation-caption';
  caption.setAttribute('role', 'status');
  caption.setAttribute('aria-live', 'polite');
  const actions = document.createElement('div');
  actions.className = 'constellation-actions';
  actions.style.display = 'none';
  root.appendChild(head);
  root.appendChild(stage);
  root.appendChild(caption);
  root.appendChild(actions);
  /* Mount order (RES-0020 placement fix, 2026-12-14): the hub
     home opens on the working surface, so the hero mounts
     immediately AFTER the working panel host, never ahead of
     it. Inserting at the layout's firstChild was correct until
     the panel host took that slot (v1.2.12); live verification
     of that publish found the hero above the panel. The anchor
     is the panel host's next sibling; when the host is absent
     the hero keeps its original firstChild mount. */
  let heroAnchor = layout.firstChild || null;
  const layoutKids = layout.children || [];
  for(let i = 0; i < layoutKids.length; i++){
    if(layoutKids[i] && layoutKids[i].id === 'workingPanel'){ heroAnchor = layoutKids[i + 1] || null; break; }
  }
  layout.insertBefore(root, heroAnchor);
  constellationEls = { root, stage, note, popup, caption, actions, canvas };
  return constellationEls;
}
/* The layer lifecycle: load the vendored HWOrb file lazily,
   create the instance on the hero canvas, and push the
   translated data. Any failure lands in the fallback: the
   standard home renders complete. */
function constellationEnsureLayer(){
  if(constellationLayerStatus === 'ready' || constellationLayerStatus === 'loading' || constellationLayerStatus === 'failed') return;
  if(typeof window !== 'undefined' && window.HWOrb && typeof window.HWOrb.create === 'function'){
    constellationCreateLayer();
    return;
  }
  if(typeof document === 'undefined' || typeof document.createElement !== 'function' || !document.head){
    constellationFallback();
    return;
  }
  constellationLayerStatus = 'loading';
  const script = document.createElement('script');
  script.src = CONSTELLATION_LAYER_URL;
  script.async = true;
  script.onload = () => {
    if(typeof window !== 'undefined' && window.HWOrb && typeof window.HWOrb.create === 'function') constellationCreateLayer();
    else constellationFallback();
  };
  script.onerror = () => constellationFallback();
  document.head.appendChild(script);
  constellationLayerTimer = setTimeout(() => {
    if(constellationLayerStatus !== 'ready') constellationFallback();
  }, CONSTELLATION_LAYER_TIMEOUT_MS);
}
function constellationCreateLayer(){
  try{
    if(!constellationEls || !constellationEls.canvas) return;
    const layer = window.HWOrb.create(constellationEls.canvas, buildOrbOptions());
    if(!layer || typeof layer.setData !== 'function'){ constellationFallback(); return; }
    constellationLayer = layer;
    constellationLayerGround = themeResolved;
    constellationLayerStatus = 'ready';
    if(constellationLayerTimer){ clearTimeout(constellationLayerTimer); constellationLayerTimer = null; }
    if(!constellationResizeBound && typeof window !== 'undefined' && typeof window.addEventListener === 'function'){
      constellationResizeBound = true;
      window.addEventListener('resize', () => {
        if(constellationLayer){ try{ constellationLayer.resize(); }catch(e){ /* resize is best-effort */ } }
      });
    }
    constellationEls.note.style.display = 'none';
    constellationEls.canvas.style.display = 'block';
    /* If the menu is already visible at creation, the head
       measures for real here; the showScene sync covers the
       created-while-hidden case (fleet GUI ruling 2026-12-15). */
    syncHeroViewInset();
    constellationPushData([]);
    if(constellationSelected && constellationDotsById[constellationSelected]){
      try{ constellationLayer.expandRecord(constellationSelected); }catch(e){ /* selection is an enhancement */ }
    }
  }catch(e){ constellationFallback(); }
}
function constellationPushData(changes){
  if(!constellationLayer || constellationLayerStatus !== 'ready') return;
  const data = buildOrbData(changes || []);
  if(!data) return;
  try{ constellationLayer.setData(data); }catch(e){ /* a layer fault never breaks the home */ }
}
/* Hover popup (design 4A.2): the layer reports hover (id +
   canvas point); the shell renders the popup as HTML over the
   stage with the record's plain-view line — the words stay the
   lists' own. Touch never hovers (the library sees to that). */
function onConstellationHover(id, point){
  if(!constellationEls || !constellationEls.popup) return;
  const popup = constellationEls.popup;
  const meta = id ? constellationDotsById[id] : null;
  if(!meta || !point || !isFinite(point.x) || !isFinite(point.y)){ popup.style.display = 'none'; return; }
  popup.innerHTML = '';
  const strong = document.createElement('strong');
  strong.textContent = meta.title;
  const span = document.createElement('span');
  span.textContent = meta.sub;
  popup.appendChild(strong);
  popup.appendChild(span);
  popup.style.left = point.x + 'px';
  popup.style.top = point.y + 'px';
  popup.style.display = 'block';
}
function constellationHidePopup(){
  if(constellationEls && constellationEls.popup) constellationEls.popup.style.display = 'none';
}
/* Tap routing (design 4A.2): a mouse click selects directly (the
   hover already served beat one); a touch tap shows the record's
   line in the panel first, and a second tap on the same dot — or
   the panel's Open button — selects. */
function constellationHandleTap(id, kind){
  if(!id){ constellationClearSelection(); return; }
  const meta = constellationDotsById[id];
  if(!meta) return;
  if(kind === 'touch' && constellationSelected !== id && constellationPopupId !== id){
    constellationPopupId = id;
    constellationPanelShow(meta, [{ label: 'Open', onClick: () => constellationSelect(id) }]);
    return;
  }
  constellationSelect(id);
}
function constellationPanelShow(meta, buttons){
  if(!constellationEls) return;
  const { caption, actions } = constellationEls;
  caption.innerHTML = '';
  const strong = document.createElement('strong');
  strong.textContent = meta.title;
  caption.appendChild(strong);
  if(meta.sub){
    const span = document.createElement('span');
    span.textContent = ' · ' + meta.sub;
    caption.appendChild(span);
  }
  actions.innerHTML = '';
  for(const b of buttons || []){
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn small ghost constellation-action';
    btn.textContent = b.label;
    btn.addEventListener('click', b.onClick);
    actions.appendChild(btn);
  }
  actions.style.display = (buttons && buttons.length) ? 'flex' : 'none';
}
function constellationPanelClear(){
  if(!constellationEls) return;
  constellationEls.caption.textContent = '';
  constellationEls.actions.innerHTML = '';
  constellationEls.actions.style.display = 'none';
}
/* Selection (design 4A.1): the layer expands the record's own
   Orb model; the panel carries its plain-view data and the
   one-tap-deeper door to the existing plain view for that item.
   onSelect from the layer lands here; the panel's Close and the
   layer's own collapse stay in sync through the guard flag. */
function constellationSelect(id){
  if(!id){ constellationClearSelection(); return; }
  const meta = constellationDotsById[id];
  if(!meta) return;
  constellationSelected = id;
  constellationPopupId = '';
  constellationHidePopup();
  if(constellationLayer && constellationLayerStatus === 'ready'){
    constellationSyncingLayer = true;
    try{ constellationLayer.expandRecord(id); }catch(e){ /* the panel still carries the record */ }
    constellationSyncingLayer = false;
  }
  const dot = meta.dot;
  let door = null;
  if(dot.kind === 'step'){
    door = { label: 'View in your journey list', onClick: () => {
      const cluster = dot.cluster;
      constellationClearSelection();
      let el = document.querySelector(`[data-journey-track="${cluster}"]`);
      /* The home's default LIMITED view renders only the current
         track's world; a step on any other track needs the FULL
         list for its world to exist. Widen the list (the shell's
         own view control) so the door always lands somewhere. */
      if(!el && typeof setJourneyViewMode === 'function'){
        setJourneyViewMode('full');
        el = document.querySelector(`[data-journey-track="${cluster}"]`);
      }
      if(el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ behavior: constellationMotion() === 'reduced' ? 'auto' : 'smooth', block: 'start' });
    } };
  } else if(dot.kind === 'badge'){
    door = { label: 'View in Achievements', onClick: () => { constellationClearSelection(); renderFocus('achievements', 'scene-menu'); } };
  } else if(dot.kind === 'board'){
    door = { label: 'Open the Opportunity Board', onClick: () => { constellationClearSelection(); renderFocus('opportunity_board', 'scene-menu'); } };
  }
  const buttons = [];
  if(door) buttons.push(door);
  buttons.push({ label: 'Close', onClick: () => constellationClearSelection() });
  constellationPanelShow(meta, buttons);
}
function constellationClearSelection(fromLayer){
  constellationSelected = '';
  constellationPopupId = '';
  constellationHidePopup();
  if(!fromLayer && constellationLayer && constellationLayerStatus === 'ready'){
    constellationSyncingLayer = true;
    try{ constellationLayer.collapseRecord(); }catch(e){ /* panel state is the shell's own */ }
    constellationSyncingLayer = false;
  }
  constellationPanelClear();
}
function constellationFallback(){
  if(!constellationEls) return;
  if(constellationLayerTimer){ clearTimeout(constellationLayerTimer); constellationLayerTimer = null; }
  if(constellationLayer){ try{ constellationLayer.destroy(); }catch(e){ /* already gone */ } constellationLayer = null; }
  constellationLayerGround = null;
  constellationLayerStatus = 'failed';
  const els = constellationEls;
  if(els.canvas) els.canvas.style.display = 'none';
  if(els.popup) els.popup.style.display = 'none';
  constellationPanelClear();
  els.note.style.display = '';
  els.note.textContent = 'Your constellation could not load. Your journey below is complete and current.';
  els.root.classList.add('is-fallback');
}
function teardownConstellationHero(){
  if(constellationLayerTimer){ clearTimeout(constellationLayerTimer); constellationLayerTimer = null; }
  if(constellationLayer){ try{ constellationLayer.destroy(); }catch(e){ /* already gone */ } constellationLayer = null; }
  constellationLayerGround = null;
  constellationLayerStatus = 'idle';
  if(constellationEls && constellationEls.root){
    try{ constellationEls.root.remove(); }catch(e){ if(constellationEls.root.parentNode) constellationEls.root.parentNode.removeChild(constellationEls.root); }
  }
  constellationEls = null;
  constellationTenant = null;
  constellationPayload = null;
  constellationPrevStates = null;
  constellationDotsById = {};
  constellationSelected = '';
  constellationPopupId = '';
}
/* Called from applyHubState, the single state-commit point: mount
   on the first real tenant state, rebuild on a tenant switch, and
   re-post the payload on every state refresh once booted. Each
   rebuild diffs against the previous payload's states to drive
   the engagement pull (design 4A.4: served changes only). Any
   failure here must never reach the home render, so the body is
   guarded end to end. */
function refreshConstellationHero(){
  try{
    if(!hubStateTenant || DATA === SHELL_PLACEHOLDER_STATE){ teardownConstellationHero(); return; }
    if(constellationTenant && constellationTenant !== hubStateTenant) teardownConstellationHero();
    /* Standard 12 Phase 3 re-ground (2026-12-13): HWOrb's ground
       is a construction-time constant set, not a live toggle, so
       when the resolved theme has flipped since the live layer
       was created, the layer is destroyed and re-created with
       the new ground on this same refresh (both theme acts,
       setThemeChoice and the System OS listener, already route
       through here). No reload, no data loss: the payload below
       re-posts to the fresh layer. */
    if(constellationLayer && constellationLayerGround && constellationLayerGround !== themeResolved){
      if(constellationLayerTimer){ clearTimeout(constellationLayerTimer); constellationLayerTimer = null; }
      try{ constellationLayer.destroy(); }catch(e){ /* already gone */ }
      constellationLayer = null;
      constellationLayerGround = null;
      constellationLayerStatus = 'idle';
    }
    if(!ensureConstellationHero()) return;
    constellationTenant = hubStateTenant;
    const payload = buildConstellationPayload();
    if(payload){
      /* The change diff (design 4A.4) runs against the previous
         payload's served states; the changes ride the next
         setData as field events, so the layer's engagement pull
         fires on real served changes only. A state change also
         re-bands the dot in the layer (design 4B). */
      const changes = constellationDetectChanges(constellationPrevStates, payload.dots);
      const states = {};
      for(const d of payload.dots) states[d.id] = d.state;
      constellationPrevStates = states;
      constellationPayload = payload;
      constellationIndexDots(payload);
      if(constellationSelected && !constellationDotsById[constellationSelected]) constellationClearSelection();
      constellationEnsureLayer();
      constellationPushData(changes);
    }
  }catch(e){ /* the hero never breaks the home */ }
}
async function loadHubState(slug, fetchFn){
  const tenant = slug || hubActiveTenant;
  if(!tenant || !hubSessionToken) return null;
  const cfg = authConfig();
  const doFetch = fetchFn || (typeof window !== 'undefined' ? window.fetch : null);
  if(!cfg || !cfg.client_hub_api_base || !doFetch){ hubStateLoadStatus = 'error'; return null; }
  hubStateLoadStatus = 'loading';
  renderAuthPanel();
  setStatus('Loading your workspace.');
  try{
    const res = await doFetch(`${cfg.client_hub_api_base}/api/hub/state?tenant=${encodeURIComponent(tenant)}`, { headers: { Authorization: `Bearer ${hubSessionToken}` } });
    let body = {};
    try{ body = await res.json(); }catch(e){ body = {}; }
    if(res.status !== 200 || !body || body.tenant !== tenant || !body.state || typeof body.state !== 'object'){
      throw new Error('hub state unavailable');
    }
    hubStateTenant = tenant;
    hubStateLoadStatus = 'loaded';
    if(body.stepGuide) hubStepGuide = body.stepGuide;
    if(hubAuthNotice){ hubAuthNotice = null; }
    applyHubState(body.state);
    renderAuthPanel();
    return DATA;
  }catch(e){
    hubStateLoadStatus = 'error';
    setStatus('Your workspace could not be loaded. Check your connection, then try again.');
    authNotice('You are signed in, but your workspace could not be loaded. Nothing from another account is shown. Use Try again to reload your workspace.');
    return null;
  }
}
function retryHubStateLoad(fetchFn){
  if(!hubActiveTenant) return Promise.resolve(null);
  return loadHubState(hubActiveTenant, fetchFn);
}
/* Auth surface flows. Each accepts an optional fetch implementation,
   following the checkHubSession convention, so the harnesses can drive
   them with stubs. None of them stores, logs, or renders a credential:
   the password arguments are used to build one request body and then
   dropped, and the issued token goes only to setHubSessionToken. */
function parseAuthHash(hash){
  const out = {};
  const raw = String(hash || '').replace(/^#/, '');
  if(!raw) return out;
  for(const pair of raw.split('&')){
    if(!pair) continue;
    const eq = pair.indexOf('=');
    const key = eq === -1 ? pair : pair.slice(0, eq);
    const value = eq === -1 ? '' : pair.slice(eq + 1);
    try{ out[decodeURIComponent(key)] = decodeURIComponent(value.replace(/\+/g, ' ')); }catch(e){ /* a malformed pair is ignored, never guessed */ }
  }
  return out;
}
/* Invite and recovery landing, run once from boot before the panel
   renders. The hash is stripped immediately so the credential never
   sits in the address bar or history. A hash error (an expired or
   already used link) renders the truthful expired state and makes no
   request of any kind. */
function initAuthFromLocation(){
  const loc = (typeof window !== 'undefined' && window.location) || null;
  if(!loc || typeof loc.hash !== 'string' || !loc.hash) return hubAuthMode;
  const params = parseAuthHash(loc.hash);
  const stripHash = () => {
    if(typeof window !== 'undefined' && window.history && typeof window.history.replaceState === 'function'){
      try{ window.history.replaceState(null, '', (loc.pathname || '/') + (loc.search || '')); }catch(e){ /* the credential stays in memory either way */ }
    }
  };
  if(params.error || params.error_code){
    stripHash();
    hubAuthMode = 'link-expired';
    return hubAuthMode;
  }
  if(params.access_token && (params.type === 'invite' || params.type === 'recovery')){
    stripHash();
    hubPendingCredential = params.access_token;
    hubAuthMode = 'set-password';
  }
  return hubAuthMode;
}
async function signInWithPassword(email, password, fetchFn){
  const sb = supabaseAuthConfig();
  if(!sb){ setHubAuthState('missing-config'); return hubAuthStateName; }
  const cleanEmail = String(email || '').trim();
  if(!cleanEmail || !password){
    setHubAuthState('signed-out');
    authNotice('Enter your email and password to sign in.');
    return hubAuthStateName;
  }
  const doFetch = fetchFn || (typeof window !== 'undefined' ? window.fetch : null);
  if(!doFetch){ setHubAuthState('backend-unreachable'); return hubAuthStateName; }
  hubCredPending = true;
  setHubAuthState('pending');
  try{
    const res = await doFetch(`${sb.url}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { apikey: sb.key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: cleanEmail, password })
    });
    let body = {};
    try{ body = await res.json(); }catch(e){ body = {}; }
    hubCredPending = false;
    clearAuthPasswordFields();
    if(res.status === 200 && body && body.access_token){
      setHubSessionToken(body.access_token);
      return await checkHubSession(doFetch);
    }
    setHubAuthState('signed-out');
    authNotice(supabaseAuthError(body, 'Sign-in failed. Check your email and password, then try again.'));
    return hubAuthStateName;
  }catch(e){
    hubCredPending = false;
    clearAuthPasswordFields();
    setHubAuthState('backend-unreachable');
    return hubAuthStateName;
  }
}
async function submitHubPasswordSet(newPassword, confirmPassword, fetchFn){
  if(!hubPendingCredential){
    authNotice('There is no password setup in progress. Sign in, or use Forgot password to get a fresh link.');
    return hubAuthMode;
  }
  if(!newPassword){
    authNotice('Enter a new password.');
    return hubAuthMode;
  }
  if(newPassword !== confirmPassword){
    authNotice('The two passwords do not match. Enter them again.');
    return hubAuthMode;
  }
  const sb = supabaseAuthConfig();
  if(!sb){ setHubAuthState('missing-config'); return hubAuthStateName; }
  const doFetch = fetchFn || (typeof window !== 'undefined' ? window.fetch : null);
  if(!doFetch){ authNotice('The password could not be set because the service could not be reached. Try again.'); return hubAuthMode; }
  hubCredPending = true;
  renderAuthPanel();
  try{
    const res = await doFetch(`${sb.url}/auth/v1/user`, {
      method: 'PUT',
      headers: { apikey: sb.key, Authorization: `Bearer ${hubPendingCredential}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: newPassword })
    });
    let body = {};
    try{ body = await res.json(); }catch(e){ body = {}; }
    hubCredPending = false;
    clearAuthPasswordFields();
    if(res.status === 200){
      const token = hubPendingCredential;
      hubPendingCredential = null;
      hubAuthMode = 'signin';
      setHubSessionToken(token);
      await checkHubSession(doFetch);
      return hubAuthStateName;
    }
    authNotice(supabaseAuthError(body, 'The password could not be set. The link may have expired; use Forgot password to get a fresh one.'));
    return hubAuthMode;
  }catch(e){
    hubCredPending = false;
    clearAuthPasswordFields();
    authNotice('The password could not be set because the service could not be reached. Try again.');
    return hubAuthMode;
  }
}
async function requestHubPasswordReset(email, fetchFn){
  const cleanEmail = String(email || '').trim();
  if(!cleanEmail){
    authNotice('Enter your email above, then choose Forgot password.');
    return hubAuthMode;
  }
  const sb = supabaseAuthConfig();
  if(!sb){ setHubAuthState('missing-config'); return hubAuthStateName; }
  const doFetch = fetchFn || (typeof window !== 'undefined' ? window.fetch : null);
  if(!doFetch){ setHubAuthState('backend-unreachable'); return hubAuthStateName; }
  const loc = (typeof window !== 'undefined' && window.location) || null;
  const redirectTo = loc && loc.origin && loc.pathname ? loc.origin + loc.pathname : (loc ? loc.href : '');
  hubCredPending = true;
  renderAuthPanel();
  try{
    const res = await doFetch(`${sb.url}/auth/v1/recover?redirect_to=${encodeURIComponent(redirectTo)}`, {
      method: 'POST',
      headers: { apikey: sb.key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: cleanEmail })
    });
    let body = {};
    try{ body = await res.json(); }catch(e){ body = {}; }
    hubCredPending = false;
    if(res.status === 200){
      hubAuthMode = 'reset-sent';
      authNotice('Check your email for the password reset link. It brings you back here to choose a new password.');
      return hubAuthMode;
    }
    authNotice(supabaseAuthError(body, 'The reset email could not be sent. Check the email address, then try again.'));
    return hubAuthMode;
  }catch(e){
    hubCredPending = false;
    setHubAuthState('backend-unreachable');
    return hubAuthStateName;
  }
}
/* Sign out: best-effort server logout with the token before it is
   cleared, then every in-memory trace of the session is dropped and
   the panel returns to the signed-out sign-in form. */
async function signOutHub(fetchFn){
  /* Demo mode (Standard 7): every sign-out control is the demo's
     exit while the demo runs. exitDemo clears the whole mode and
     lands back here for the shared reset with the mode already
     off, so this branch runs exactly once per exit. */
  if(hubDemoMode) return exitDemo();
  const token = hubSessionToken;
  const sb = supabaseAuthConfig();
  const doFetch = fetchFn || (typeof window !== 'undefined' ? window.fetch : null);
  if(token && sb && doFetch){
    try{
      await doFetch(`${sb.url}/auth/v1/logout`, { method: 'POST', headers: { apikey: sb.key, Authorization: `Bearer ${token}` } });
    }catch(e){ /* local sign-out proceeds; the token is dropped either way */ }
  }
  setHubSessionToken(null);
  hubPendingCredential = null;
  hubAuthMode = 'signin';
  hubMemberships = [];
  hubPickerEntries = [];
  hubActiveTenant = null;
  /* The loaded workspace leaves with the session: the render state
     returns to the neutral placeholder, so a signed-out shell shows
     no client's data. */
  hubStateTenant = null;
  hubStateLoadStatus = 'idle';
  hubPhase = null;
  hubFocusScreen = null;
  /* Notifications leave with the session: no other identity's
     updates or counts may survive on the signed-out shell. */
  hubNotifications = null;
  hubNotifUnread = 0;
  hubNotifAvailable = false;
  hubNotifFilter = { type: 'all', view: 'active' };
  hubNotifScope = 'all';
  hubNotifFromPicker = false;
  hubNotifLoading = false;
  updateNotifVisibility('scene-access');
  DATA = SHELL_PLACEHOLDER_STATE;
  teardownConstellationHero();
  teardownHwFeed();
  renderBase();
  clearAuthPasswordFields();
  /* The action toast leaves with the session too (toast hygiene,
     deeper-pass fix 2026-12-01): nothing announced while signed in
     may still be showing on the signed-out Login screen. */
  clearStatus();
  setHubAuthState('signed-out');
  authNotice('You are signed out.');
  return hubAuthStateName;
}
function attemptHubSignIn(fetchFn){
  const cfg = authConfig();
  if(!cfg || !cfg.client_hub_api_base){ setHubAuthState('missing-config'); setStatus('Secure access is not configured yet.'); return Promise.resolve(hubAuthStateName); }
  if(!hubSessionToken){ setHubAuthState('signed-out'); authNotice('Sign in with your email and password to continue.'); setStatus('Sign in with your email and password to continue.'); return Promise.resolve(hubAuthStateName); }
  return checkHubSession(fetchFn);
}
/* Canonical HaydenWorks login standard (Hayden, 2026-12-03): every
   password field on every HaydenWorks webapp carries a Show/Hide
   reveal toggle, because all the apps share the same login accounts
   and the login must feel the same everywhere. The toggle flips the
   input between password and text in place; it never reads, stores,
   or submits the value itself. */
function wrapPasswordInput(input){
  const wrap = document.createElement('div');
  wrap.className = 'auth-pw-wrap';
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'auth-pw-toggle';
  toggle.textContent = 'Show';
  toggle.setAttribute('aria-label', 'Show password');
  toggle.setAttribute('aria-pressed', 'false');
  toggle.addEventListener('click', () => {
    const reveal = input.type === 'password';
    input.type = reveal ? 'text' : 'password';
    toggle.textContent = reveal ? 'Hide' : 'Show';
    toggle.setAttribute('aria-label', reveal ? 'Hide password' : 'Show password');
    toggle.setAttribute('aria-pressed', reveal ? 'true' : 'false');
  });
  wrap.appendChild(input);
  wrap.appendChild(toggle);
  return wrap;
}
function createAuthPanel(){
  const panel = document.createElement('div');
  panel.id = 'authPanel';
  panel.className = 'auth-panel';
  const title = document.createElement('p');
  title.className = 'kicker';
  title.textContent = 'Secure Access status';
  authStatusEl = document.createElement('p');
  authStatusEl.className = 'auth-status';
  panel.appendChild(title);
  panel.appendChild(authStatusEl);
  const els = {};
  /* Sign-in form. The values are read at submit and handed to
     signInWithPassword or requestHubPasswordReset; the shell keeps no
     copy of them beyond the input elements themselves. */
  const signInWrap = document.createElement('div');
  signInWrap.className = 'auth-form';
  const emailLabel = document.createElement('label');
  emailLabel.htmlFor = 'authEmail';
  emailLabel.textContent = 'Email';
  const emailInput = document.createElement('input');
  emailInput.id = 'authEmail';
  emailInput.className = 'auth-input';
  emailInput.type = 'email';
  emailInput.autocomplete = 'username';
  const pwLabel = document.createElement('label');
  pwLabel.htmlFor = 'authPassword';
  pwLabel.textContent = 'Password';
  const pwInput = document.createElement('input');
  pwInput.id = 'authPassword';
  pwInput.className = 'auth-input';
  pwInput.type = 'password';
  pwInput.autocomplete = 'current-password';
  const signInBtn = document.createElement('button');
  signInBtn.id = 'authSignInBtn';
  signInBtn.type = 'button';
  signInBtn.className = 'btn primary';
  signInBtn.textContent = 'Sign in';
  signInBtn.addEventListener('click', () => { signInWithPassword(emailInput.value || '', pwInput.value || ''); });
  const forgotBtn = document.createElement('button');
  forgotBtn.id = 'authForgotBtn';
  forgotBtn.type = 'button';
  forgotBtn.className = 'btn ghost';
  forgotBtn.textContent = 'Forgot password';
  forgotBtn.addEventListener('click', () => { requestHubPasswordReset(emailInput.value || ''); });
  pwInput.addEventListener('keydown', (ev) => { if(ev.key === 'Enter'){ signInWithPassword(emailInput.value || '', pwInput.value || ''); } });
  const signInActions = document.createElement('div');
  signInActions.className = 'screen-actions';
  signInActions.appendChild(signInBtn);
  signInActions.appendChild(forgotBtn);
  signInWrap.appendChild(emailLabel);
  signInWrap.appendChild(emailInput);
  signInWrap.appendChild(pwLabel);
  signInWrap.appendChild(wrapPasswordInput(pwInput));
  signInWrap.appendChild(signInActions);
  panel.appendChild(signInWrap);
  /* Demo entry (Standard 7, 2026-12-10): "View the demo" under
     the sign-in form, reachable signed out. It opens the hub's
     real interface on an entirely fictional in-memory client
     (see the demo block below): no account, no sign-in, and no
     API call of any kind. renderAuthPanel shows it exactly when
     the sign-in form shows. */
  const demoWrap = document.createElement('div');
  demoWrap.className = 'auth-demo';
  const demoBtn = document.createElement('button');
  demoBtn.id = 'authDemoBtn';
  demoBtn.type = 'button';
  demoBtn.className = 'btn ghost';
  demoBtn.textContent = 'View the demo';
  demoBtn.addEventListener('click', () => { enterDemo(); });
  const demoNote = document.createElement('p');
  demoNote.className = 'auth-demo-note';
  demoNote.textContent = 'See the hub with sample data. No account needed.';
  demoWrap.appendChild(demoBtn);
  demoWrap.appendChild(demoNote);
  panel.appendChild(demoWrap);
  /* Set-password form, shown only after an invite or recovery
     landing put a pending credential in memory. */
  const setPwWrap = document.createElement('div');
  setPwWrap.className = 'auth-form hidden';
  const newPwLabel = document.createElement('label');
  newPwLabel.htmlFor = 'authNewPassword';
  newPwLabel.textContent = 'New password';
  const newPwInput = document.createElement('input');
  newPwInput.id = 'authNewPassword';
  newPwInput.className = 'auth-input';
  newPwInput.type = 'password';
  newPwInput.autocomplete = 'new-password';
  const confirmPwLabel = document.createElement('label');
  confirmPwLabel.htmlFor = 'authConfirmPassword';
  confirmPwLabel.textContent = 'Confirm new password';
  const confirmPwInput = document.createElement('input');
  confirmPwInput.id = 'authConfirmPassword';
  confirmPwInput.className = 'auth-input';
  confirmPwInput.type = 'password';
  confirmPwInput.autocomplete = 'new-password';
  const setPwBtn = document.createElement('button');
  setPwBtn.id = 'authSetPasswordBtn';
  setPwBtn.type = 'button';
  setPwBtn.className = 'btn primary';
  setPwBtn.textContent = 'Set password';
  setPwBtn.addEventListener('click', () => { submitHubPasswordSet(newPwInput.value || '', confirmPwInput.value || ''); });
  confirmPwInput.addEventListener('keydown', (ev) => { if(ev.key === 'Enter'){ submitHubPasswordSet(newPwInput.value || '', confirmPwInput.value || ''); } });
  const setPwActions = document.createElement('div');
  setPwActions.className = 'screen-actions';
  setPwActions.appendChild(setPwBtn);
  setPwWrap.appendChild(newPwLabel);
  setPwWrap.appendChild(wrapPasswordInput(newPwInput));
  setPwWrap.appendChild(confirmPwLabel);
  setPwWrap.appendChild(wrapPasswordInput(confirmPwInput));
  setPwWrap.appendChild(setPwActions);
  panel.appendChild(setPwWrap);
  /* Mode actions: the way back to the plain sign-in form from the
     expired-link and reset-sent modes. */
  const modeActions = document.createElement('div');
  modeActions.className = 'screen-actions hidden';
  const backBtn = document.createElement('button');
  backBtn.id = 'authBackToSignInBtn';
  backBtn.type = 'button';
  backBtn.className = 'btn ghost';
  backBtn.textContent = 'Back to sign in';
  backBtn.addEventListener('click', () => { hubAuthMode = 'signin'; hubAuthNotice = null; renderAuthPanel(); });
  modeActions.appendChild(backBtn);
  panel.appendChild(modeActions);
  /* Hayden, 2026-11-23: the manual secure-access check button is
     removed entirely. It was a Phase 3 leftover; the check runs
     automatically after every sign-in and password set through
     attemptHubSignIn / checkHubSession, so the actions row carries
     only Sign out. */
  const actions = document.createElement('div');
  actions.className = 'screen-actions';
  const signOutBtn = document.createElement('button');
  signOutBtn.id = 'authSignOutBtn';
  signOutBtn.type = 'button';
  signOutBtn.className = 'btn ghost hidden';
  signOutBtn.textContent = 'Sign out';
  signOutBtn.addEventListener('click', () => { signOutHub(); });
  actions.appendChild(signOutBtn);
  /* Workspace load retry (de-brand route 1): visible only while a
     signed-in tenant's state load sits in its error state. */
  const stateRetryBtn = document.createElement('button');
  stateRetryBtn.id = 'authStateRetryBtn';
  stateRetryBtn.type = 'button';
  stateRetryBtn.className = 'btn ghost hidden';
  stateRetryBtn.textContent = 'Try again';
  stateRetryBtn.addEventListener('click', () => { retryHubStateLoad(); });
  actions.appendChild(stateRetryBtn);
  panel.appendChild(actions);
  els.signInWrap = signInWrap;
  els.demoWrap = demoWrap;
  els.setPwWrap = setPwWrap;
  els.modeActions = modeActions;
  els.signInBtn = signInBtn;
  els.forgotBtn = forgotBtn;
  els.setPwBtn = setPwBtn;
  els.signOutBtn = signOutBtn;
  els.stateRetryBtn = stateRetryBtn;
  els.emailInput = emailInput;
  els.pwInput = pwInput;
  els.newPwInput = newPwInput;
  els.confirmPwInput = confirmPwInput;
  authFormEls = els;
  return panel;
}

/* Phase 4 (Scope F): concierge client.
   Submits inquiries to the shared concierge contract implemented in
   repo/server/client-hub/ (POST /api/concierge/inquiries on
   CONFIG.auth.client_hub_api_base), carrying the configured source
   identifier from CONFIG.concierge. Rules it cannot break:
   - The form renders only when the backend contract is present in
     configuration (API base plus source identifier). Without the
     contract the card renders its disabled or configuration-needed
     states instead, exactly as Phase 2 required.
   - A sent state is rendered ONLY from a real backend response
     carrying a receipt (201, or 200 with duplicate: true). No click,
     timer, or local flag can produce it.
   - No session token, no request: a send attempt without the Phase 3
     in-memory token ends in the unauthorized state. The token is
     never stored, logged, or rendered by this client either.
   - One idempotency key per composed message: the key is created
     when a message is first submitted, reused across retries of
     that same message, and replaced after a successful send or when
     the message text changes, so a retry cannot double-post and an
     edit is never mistaken for a replay. */
let conciergeStateName = 'ready';
let conciergeReceipt = null;
let conciergePending = false;
let conciergeDraftKey = null;
let conciergeDraftText = null;
let conciergeKeyCounter = 0;
const CONCIERGE_STATE_MESSAGES = {
  'missing-config': 'Concierge messaging is not configured in this build yet.',
  'unauthorized': 'Secure access is not active, so the concierge cannot take your message yet. When live access is connected and you are signed in, this form sends.',
  'ready': 'Your message goes to the HaydenWorks team, and we reply to every message.',
  'pending': 'Sending your message to the concierge.',
  'sent': 'Message recorded.',
  'failure': 'Your message could not be recorded. You can try sending it again.'
};
function conciergeConfig(){ return CONFIG.concierge || null; }
function conciergeContractPresent(){
  const cfg = authConfig();
  const concierge = conciergeConfig();
  return Boolean(cfg && cfg.client_hub_api_base && concierge && concierge.source_identifier);
}
function conciergeInitialState(){
  if(!conciergeContractPresent()) return 'missing-config';
  if(!hubSessionToken) return 'unauthorized';
  return 'ready';
}
function getConciergeState(){ return conciergeStateName; }
function getConciergeReceipt(){ return conciergeReceipt; }
function renderConciergeStatus(){
  let message = CONCIERGE_STATE_MESSAGES[conciergeStateName] || CONCIERGE_STATE_MESSAGES.ready;
  if(conciergeStateName === 'sent' && conciergeReceipt){
    message = conciergeReceipt.duplicate
      ? `That message was already recorded. Receipt ${conciergeReceipt.id}.`
      : `Message recorded. Receipt ${conciergeReceipt.id}.`;
  }
  const el = $('conciergeStatus');
  if(el){
    el.dataset.conciergeState = conciergeStateName;
    el.textContent = message;
  }
  const btn = $('conciergeSendBtn');
  if(btn){ btn.disabled = conciergePending; }
  const popupStatus = $('conciergePopupStatus');
  if(popupStatus){
    popupStatus.dataset.conciergeState = conciergeStateName;
    popupStatus.textContent = message;
  }
  const popupBtn = $('conciergePopupSendBtn');
  if(popupBtn){ popupBtn.disabled = conciergePending; }
}
function setConciergeState(name, receipt){
  conciergeStateName = name;
  if(receipt !== undefined) conciergeReceipt = receipt;
  renderConciergeStatus();
}
function newConciergeKey(){
  const c = (typeof window !== 'undefined' && window.crypto) || (typeof crypto !== 'undefined' ? crypto : null);
  if(c && typeof c.randomUUID === 'function') return c.randomUUID();
  conciergeKeyCounter += 1;
  return `hub-concierge-${Date.now()}-${conciergeKeyCounter}`;
}
async function submitConciergeInquiry(fetchFn, message, options){
  /* Demo mode (Standard 7): contact actions are inert and answer
     with the demo notice. Nothing is composed into a request. */
  if(hubDemoMode){ demoNotice(DEMO_CONTACT_NOTICE); return conciergeStateName; }
  if(!conciergeContractPresent()){ setConciergeState('missing-config'); return conciergeStateName; }
  const text = String(message == null ? '' : message).trim();
  if(!text){ setConciergeState(hubSessionToken ? 'ready' : 'unauthorized'); setStatus('Write a message first, then send it to the concierge.'); return conciergeStateName; }
  if(!hubSessionToken){ setConciergeState('unauthorized'); return conciergeStateName; }
  if(conciergePending) return conciergeStateName;
  const doFetch = fetchFn || (typeof window !== 'undefined' ? window.fetch : null);
  if(!doFetch){ setConciergeState('failure'); return conciergeStateName; }
  if(conciergeDraftKey === null || conciergeDraftText !== text){ conciergeDraftKey = newConciergeKey(); conciergeDraftText = text; }
  conciergePending = true;
  setConciergeState('pending');
  try{
    const cfg = authConfig();
    const concierge = conciergeConfig();
    /* Escalation (simplified flow standard, 2026-12-10): the
       composer's emergency choice is real. The popup passes its
       checkbox through options.emergency; checked sends the
       escalation as requested and emergency, unchecked keeps the
       standing no-escalation shape. Callers that pass no option
       (the retired in-screen form's binding) keep the default. */
    const escalation = options && options.emergency ? { requested: true, emergency: true } : { requested: false, emergency: false };
    const payload = { tenant: activeTenantSlug(), source: concierge.source_identifier, message: text, escalation };
    if(options && options.chatSession){
      if(!conciergeChatSessionId) conciergeChatSessionId = newChatSessionId();
      payload.chatSessionId = conciergeChatSessionId;
    }
    const res = await doFetch(`${cfg.client_hub_api_base}/api/concierge/inquiries`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${hubSessionToken}`, 'Content-Type': 'application/json', 'Idempotency-Key': conciergeDraftKey },
      body: JSON.stringify(payload)
    });
    let body = {};
    try{ body = await res.json(); }catch(e){ body = {}; }
    if(res.status === 201 || res.status === 200){
      conciergeDraftKey = null;
      conciergeDraftText = null;
      setConciergeState('sent', body.receipt || null);
    } else if(res.status === 401 || res.status === 403){
      setConciergeState('unauthorized');
    } else {
      setConciergeState('failure');
    }
  }catch(e){
    setConciergeState('failure');
  }
  conciergePending = false;
  renderConciergeStatus();
  return conciergeStateName;
}

/* Admin per-step widget (2026-12-06, plan/ADMIN-JOURNEY-EDIT-
   DESIGN.md Parts A, B, and C): the Guide toggle on journey step
   rows in the admin surfaces (Board timeline steps, and the
   opened hub's Full journey view), the expanded guide (our SOP,
   the How to complete checklist), and inside it the admin
   actions: Mark done / Reopen (journey.step.set) and Send to
   Delivery Engine (delivery.bump). The toggle control is the
   step's own title row (Hayden, 2026-12-06 live review), not a
   separate Guide button. Rules it cannot break, mirroring the
   concept pick client:
   - Everything renders only for an admin membership on the
     tenant, with the write contract present; the guide content
     itself arrives only on admin responses (the server sends no
     stepGuide field to anyone else), and the server strips the
     admin_set / delivery annotations from non-admin state reads,
     so no marker can leak to a client.
   - A recorded state renders ONLY from a real backend response
     carrying a receipt; the step's new status, markers, and
     counts render from the reloaded server state or overview
     after that response. No click or local flag produces them.
   - One idempotency key per opened form, minted when the form
     opens and reused across its retries.
   - Accordion: one expanded step per container (a Board column,
     a journey track world); expansion is page memory only. */
const stepGuideExpanded = new Map();
let stepGuideForm = null;
let stepAdminStateName = 'ready';
let stepAdminPending = false;
let stepAdminLastResult = null;
const STEP_ADMIN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function journeyStepCanAct(tenant){
  if(!hubSessionToken) return false;
  const cfg = authConfig();
  if(!cfg || !cfg.client_hub_api_base) return false;
  const entry = hubPickerEntries.find(e => e.tenant === (tenant || hubActiveTenant)) || null;
  return Boolean(entry && entry.role === 'admin');
}
function getStepAdminState(){ return stepAdminStateName; }
function stepGuideEntry(stepKey){
  return hubStepGuide && hubStepGuide.steps ? hubStepGuide.steps[stepKey] || null : null;
}
/* The step guide's toggle control is the step's own title row
   (Hayden, 2026-12-06 live review: the milestone name itself is
   the widget that is tapped to expand the info, not a separate
   Guide button beneath the step). stepGuideAttrs returns the
   attribute string the title row carries when this viewer may
   expand the step's guide, else ''. The row is a div carrying
   button semantics (role, tabindex) with aria-expanded on the
   control itself; the [data-step-guide] binding activates it by
   tap (drag-discriminated) and by Enter / Space. Clients never
   receive the attributes: the gate is admin-only and the guide
   content itself only arrives on admin responses. */
function stepGuideAttrs(container, tenant, stepKey){
  if(!stepKey || !journeyStepCanAct(tenant) || !stepGuideEntry(stepKey)) return '';
  const open = stepGuideExpanded.get(container) === stepKey;
  return ` data-step-guide="1" data-guide-container="${esc(container)}" data-guide-step="${esc(stepKey)}" role="button" tabindex="0" aria-expanded="${open ? 'true' : 'false'}"`;
}
function stepGuideChevron(attrs){
  return attrs ? '<span class="step-guide-chevron" aria-hidden="true">▾</span>' : '';
}
function stepDisplayToIso(display){
  const m = /^([A-Z][a-z]{2}) (\d{1,2}), (\d{4})$/.exec(String(display || '').trim());
  if(!m) return null;
  const mo = STEP_ADMIN_MONTHS.indexOf(m[1]);
  if(mo === -1) return null;
  return `${m[3]}-${String(mo + 1).padStart(2, '0')}-${String(+m[2]).padStart(2, '0')}`;
}
function stepIsoToDisplay(iso){
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  if(!m) return null;
  return `${STEP_ADMIN_MONTHS[+m[2] - 1]} ${+m[3]}, ${m[1]}`;
}
function stepMarkerLinesHtml(step){
  const adminSet = step.admin_set || step.adminSet || null;
  const delivery = step.delivery || null;
  const lines = [];
  if(adminSet){
    const when = stepIsoToDisplay(adminSet.at) || '';
    const tracker = adminSet.tracker === 'failed' ? ' · Tracker sync failed'
      : adminSet.tracker === 'synced' ? ' · Tracker synced' : ' · Tracker pending';
    lines.push(`Set by admin${when ? ` · ${when}` : ''}${tracker}`);
  }
  if(delivery){
    if(delivery.status === 'sent') lines.push(`Sent to Delivery Engine${delivery.delId ? ` · ${delivery.delId}` : ''}${delivery.at ? ` · ${stepIsoToDisplay(delivery.at) || ''}` : ''}`);
    else if(delivery.status === 'bumped') lines.push(`Bumped ${delivery.delId || 'Delivery Engine entry'}${delivery.at ? ` · ${stepIsoToDisplay(delivery.at) || ''}` : ''}`);
    else if(delivery.status === 'failed') lines.push('Delivery failed');
    else lines.push('Delivery pending');
  }
  return lines.map(l => `<p class="step-marker">${esc(l)}</p>`).join('');
}
function stepAdminStepHtml(container, tenant, step, trackKey){
  if(!step || !step.key) return '';
  if(!journeyStepCanAct(tenant)) return '';
  const markers = stepMarkerLinesHtml(step);
  const last = stepAdminLastResult && stepAdminLastResult.step === step.key && stepAdminLastResult.container === container
    ? `<p class="concierge-status step-admin-status">${esc(stepAdminLastResult.text)}</p>` : '';
  const guide = stepGuideEntry(step.key);
  if(!guide) return markers + last;
  /* No toggle button here (Hayden, 2026-12-06 live review):
     the step's own title row is the toggle (stepGuideAttrs,
     rendered by the row's owner); this block renders the
     markers and, when the step is expanded, the guide widget
     beneath the row. */
  const open = stepGuideExpanded.get(container) === step.key;
  if(!open) return markers + last;
  return markers + stepGuideWidgetHtml(container, tenant, step, trackKey, guide) + last;
}
/* The completion checklist for a guide entry (Hayden,
   2026-12-06): the entry's complete array (the real-world
   actions, then the registration evidence the hub requires),
   with the payload's override line riding as the final item
   (the admin Mark done route). A pre-checklist payload that
   still carries the old checks paragraph renders it as a
   single item, so the widget survives either serve order. */
function stepGuideItems(guide){
  const base = Array.isArray(guide.complete)
    ? guide.complete.filter(i => typeof i === 'string' && i.trim())
    : (guide.checks ? [guide.checks] : []);
  const extra = hubStepGuide && hubStepGuide.overrideCheckLine ? [hubStepGuide.overrideCheckLine] : [];
  return [...base, ...extra];
}
function stepGuideListHtml(items){
  if(!items.length) return '';
  return `<ul class="step-guide-list">${items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>`;
}
function stepGuideWidgetHtml(container, tenant, step, trackKey, guide){
  return `<div class="step-guide"><div class="step-guide-block"><h4>Our SOP</h4><p>${esc(guide.sop)}</p></div><div class="step-guide-block"><h4>How to complete</h4>${stepGuideListHtml(stepGuideItems(guide))}</div>${stepAdminActionsHtml(container, tenant, step, trackKey)}</div>`;
}
function stepAdminStatusMessage(){
  if(stepAdminStateName === 'recorded' && stepAdminLastResult) return stepAdminLastResult.text;
  return {
    'ready': '',
    'pending': 'Recording.',
    'unauthorized': 'Secure access is not active, so this cannot be recorded yet.',
    'failure': 'That could not be recorded. You can try again.',
    'conflict': 'That step is already in that state.',
  }[stepAdminStateName] || '';
}
function stepAdminActionsHtml(container, tenant, step, trackKey){
  const form = stepGuideForm && stepGuideForm.container === container && stepGuideForm.step === step.key ? stepGuideForm : null;
  if(form) return stepAdminFormHtml(form, step);
  const doneBtn = step.status === 'done'
    ? `<button type="button" class="btn small" data-step-act="reopen" data-act-container="${esc(container)}" data-act-tenant="${esc(tenant || '')}" data-act-track="${esc(trackKey || step.track || '')}" data-act-step="${esc(step.key)}">Reopen</button>`
    : `<button type="button" class="btn small" data-step-act="done" data-act-container="${esc(container)}" data-act-tenant="${esc(tenant || '')}" data-act-track="${esc(trackKey || step.track || '')}" data-act-step="${esc(step.key)}">Mark done</button>`;
  return `<div class="screen-actions step-admin-actions">${doneBtn}<button type="button" class="btn small ghost" data-step-act="bump" data-act-container="${esc(container)}" data-act-tenant="${esc(tenant || '')}" data-act-track="${esc(trackKey || step.track || '')}" data-act-step="${esc(step.key)}">Send to Delivery Engine</button></div>`;
}
function stepAdminFormHtml(form, step){
  const status = `<p class="concierge-status step-admin-status" data-step-admin-state="${esc(stepAdminStateName)}">${esc(stepAdminStatusMessage())}</p>`;
  const noteField = `<label class="quiet" for="stepAdminNote">Note (optional)</label><textarea id="stepAdminNote" rows="2"></textarea>`;
  if(form.kind === 'done'){
    const derivedDate = step.derived && step.date ? stepDisplayToIso(step.date) : null;
    const today = new Date().toISOString().slice(0, 10);
    return `<div class="concierge-form step-admin-form"><label class="quiet" for="stepAdminDate">Completion date</label><input type="date" id="stepAdminDate" value="${esc(derivedDate || today)}">${noteField}<div class="screen-actions"><button type="button" class="btn primary" data-step-act-confirm="1" ${stepAdminPending ? 'disabled' : ''}>Confirm</button><button type="button" class="btn ghost" data-step-act-cancel="1">Cancel</button></div>${status}</div>`;
  }
  if(form.kind === 'reopen'){
    const denom = step.key === 'hqbuild.hq_live'
      ? `<p>This step also carries the post-launch steps: reopening it removes First lead in, First lead worked, 25 leads reviewed, and Weekly board rhythm from the counted set until HQ is live again.</p>` : '';
    return `<div class="concierge-form step-admin-form"><p>Reopen "${esc(step.title || '')}"? Its progress stops counting until it is completed again, and steps that were completed only because of it may revert.</p>${denom}${noteField}<div class="screen-actions"><button type="button" class="btn primary" data-step-act-confirm="1" ${stepAdminPending ? 'disabled' : ''}>Confirm reopen</button><button type="button" class="btn ghost" data-step-act-cancel="1">Cancel</button></div>${status}</div>`;
  }
  const delivery = step.delivery || null;
  const openLine = delivery && delivery.delId && (delivery.status === 'sent' || delivery.status === 'bumped')
    ? `<p>${esc(delivery.delId)} is already open for this step; sending again bumps it.</p>` : '';
  return `<div class="concierge-form step-admin-form"><p>Send "${esc(step.title || '')}" to the Delivery Engine for a status check?</p>${openLine}${noteField}<div class="screen-actions"><button type="button" class="btn primary" data-step-act-confirm="1" ${stepAdminPending ? 'disabled' : ''}>Send</button><button type="button" class="btn ghost" data-step-act-cancel="1">Cancel</button></div>${status}</div>`;
}
function rerenderStepAdminSurface(container){
  if(String(container || '').startsWith('board:')) renderFocus('admin-overview', activeSceneId());
  else renderJourney();
}
function toggleStepGuide(container, stepKey){
  if(stepGuideExpanded.get(container) === stepKey) stepGuideExpanded.delete(container);
  else stepGuideExpanded.set(container, stepKey);
  rerenderStepAdminSurface(container);
}
/* Drag discrimination for the title-row toggle (Hayden's
   standing swipe-plus-drag rule): a press that travels is a
   scroll or drag, not a tap, and must not toggle the guide.
   The binding records the pointerdown point on the control;
   a click whose point moved more than a few px from it is a
   drag. Keyboard activation records no pointer point (and a
   keyboard click carries no travel), so it always toggles. */
function stepGuideClickToggles(btn, ev){
  const px = Number(btn && btn.dataset ? btn.dataset.px : NaN);
  const py = Number(btn && btn.dataset ? btn.dataset.py : NaN);
  if(!Number.isFinite(px) || !Number.isFinite(py) || !ev || !Number.isFinite(ev.clientX) || !Number.isFinite(ev.clientY)) return true;
  return Math.abs(ev.clientX - px) <= 6 && Math.abs(ev.clientY - py) <= 6;
}
function openStepAdminForm(kind, container, tenant, track, stepKey){
  stepGuideForm = { kind, container, tenant, track, step: stepKey, draftKey: newConciergeKey() };
  stepAdminStateName = 'ready';
  rerenderStepAdminSurface(container);
}
function cancelStepAdminForm(){
  const container = stepGuideForm ? stepGuideForm.container : null;
  stepGuideForm = null;
  stepAdminStateName = 'ready';
  if(container) rerenderStepAdminSurface(container);
}
async function submitStepAdminAction(fetchFn){
  /* Demo mode (Standard 7): the demo is a client view and the
     admin surfaces never render in it; this gate is defense in
     depth so no path can post a write from the demo. */
  if(hubDemoMode){ demoNotice(DEMO_CONTACT_NOTICE); return stepAdminStateName; }
  const form = stepGuideForm;
  if(!form || stepAdminPending) return stepAdminStateName;
  if(!journeyStepCanAct(form.tenant)){ stepAdminStateName = 'unauthorized'; rerenderStepAdminSurface(form.container); return stepAdminStateName; }
  const doFetch = fetchFn || (typeof window !== 'undefined' ? window.fetch : null);
  if(!doFetch){ stepAdminStateName = 'failure'; rerenderStepAdminSurface(form.container); return stepAdminStateName; }
  const noteField = $('stepAdminNote');
  const note = noteField ? String(noteField.value || '').trim() : '';
  let action;
  let data;
  if(form.kind === 'done'){
    const dateField = $('stepAdminDate');
    data = { track: form.track, step: form.step, done: true, date: dateField ? String(dateField.value || '') : '' };
    action = 'journey.step.set';
  } else if(form.kind === 'reopen'){
    data = { track: form.track, step: form.step, done: false };
    action = 'journey.step.set';
  } else {
    data = { track: form.track, step: form.step };
    action = 'delivery.bump';
  }
  if(note) data.note = note;
  stepAdminPending = true;
  stepAdminStateName = 'pending';
  rerenderStepAdminSurface(form.container);
  try{
    const cfg = authConfig();
    const tenant = form.tenant || activeTenantSlug();
    const res = await doFetch(`${cfg.client_hub_api_base}/api/hub/writes`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${hubSessionToken}`, 'Content-Type': 'application/json', 'Idempotency-Key': form.draftKey },
      body: JSON.stringify({ tenant, action, data })
    });
    let body = {};
    try{ body = await res.json(); }catch(e){ body = {}; }
    if(res.status === 201 || res.status === 200){
      const receiptId = body.receipt && body.receipt.id ? body.receipt.id : '';
      let text;
      if(action === 'delivery.bump'){
        const d = body.delivery || {};
        if(d.status === 'sent') text = `Sent to Delivery Engine${d.delId ? ` · ${d.delId}` : ''}. Receipt ${receiptId}.`;
        else if(d.status === 'bumped') text = `Bumped ${d.delId || 'the open Delivery Engine entry'}. Receipt ${receiptId}.`;
        else text = `Recorded in the hub. Delivery to the queue is pending; the hourly pass retries it. Receipt ${receiptId}.`;
      } else {
        text = body.duplicate
          ? `That was already recorded. Receipt ${receiptId}.`
          : `Recorded. Receipt ${receiptId}.${body.tracker === 'pending' ? ' Tracker sync pending.' : ''}`;
      }
      stepAdminLastResult = { container: form.container, step: form.step, text };
      stepAdminStateName = 'recorded';
      stepGuideForm = null;
      /* Rendered truth comes from the reload: the Board refetches
         the overview, the hub refetches the tenant state, exactly
         like the concept pick and circuit clients. */
      if(form.container.startsWith('board:')){
        await loadHubOverview(doFetch);
        renderFocus('admin-overview', activeSceneId());
      } else {
        await loadHubState(activeTenantSlug(), doFetch);
        renderJourney();
      }
    } else if(res.status === 401 || res.status === 403){
      stepAdminStateName = 'unauthorized';
      rerenderStepAdminSurface(form.container);
    } else if(res.status === 409){
      stepAdminStateName = 'conflict';
      rerenderStepAdminSurface(form.container);
    } else {
      stepAdminStateName = 'failure';
      rerenderStepAdminSurface(form.container);
    }
  }catch(e){
    stepAdminStateName = 'failure';
    rerenderStepAdminSurface(form.container);
  }
  stepAdminPending = false;
  return stepAdminStateName;
}
function journeyProblemsHtml(){
  if(!Array.isArray(hubJourneyProblems) || !hubJourneyProblems.length) return '';
  const labels = { tracker_sync_failed: 'Tracker sync failed', tracker_row_ambiguous: 'Tracker row ambiguous', delivery_failed: 'Delivery failed' };
  const rows = hubJourneyProblems.map(pr => `<p class="journey-problem"><strong>${esc(pr.tenant || '')}</strong> · ${esc(pr.step || '')} · ${esc(labels[pr.problem] || pr.problem || '')}</p>`).join('');
  return `<article class="card journey-problems"><h2>Journey problems</h2>${rows}</article>`;
}

/* Concept approval surface v1 (2026-12-04,
   plan/CONCEPT-APPROVAL-SURFACE.md; DEC-0165): the concept pick
   client. A signed-in user with a write role picks a concept on
   the Brand Concepts screen; the pick records through the same
   Phase 4 write contract as everything else in this file
   (POST /api/hub/writes, action concept.pick.record, source
   'hub'), and the server projects the journal's latest pick back
   onto the tenant state, which is what lights up the gallery's
   Chosen label. Rules it cannot break, mirroring the concierge
   client above:
   - The actions render only when the write contract is present
     (API base plus the in-memory session token) AND the caller's
     membership on the active tenant is a write role for the
     action (client_operator, scanner_owner, or admin, matching
     the server role matrix). Viewers see the concepts and the
     recorded pick, no actions.
   - A recorded state is rendered ONLY from a real backend
     response carrying a receipt (201, or 200 with duplicate:
     true), and the Chosen label renders only from the reloaded
     server state after that response. No click or local flag can
     produce either.
   - One idempotency key per composed pick: created when a pick is
     first submitted, reused across retries of that same pick, and
     replaced after a successful record or when the concept or the
     note changes, so a retry cannot double-record and an edit is
     never mistaken for a replay.
   - Batch and round are read from the tenant's own concept asset
     record when it declares them; the batch also derives from the
     label's own code (the "A1:" prefix, the "Batch A" board), the
     same code the DEC-0165 email asks the client to reply with.
     Nothing is invented: an asset that declares neither carries a
     null batch and round on the record. */
let conceptPickStateName = 'ready';
let conceptPickReceipt = null;
let conceptPickPending = false;
let conceptPickDraftLabel = null;
let conceptPickDraftKey = null;
let conceptPickDraftText = null;
const CONCEPT_PICK_STATE_MESSAGES = {
  'ready': 'Your pick is recorded in your hub, and the HaydenWorks team works from it.',
  'pending': 'Recording your pick.',
  'recorded': 'Pick recorded.',
  'unauthorized': 'Secure access is not active, so your pick cannot be recorded yet. When live access is connected and you are signed in, this form sends.',
  'failure': 'Your pick could not be recorded. You can try confirming it again.'
};
function getConceptPickState(){ return conceptPickStateName; }
function getConceptPickReceipt(){ return conceptPickReceipt; }
function conceptPickCanAct(){
  if(!hubSessionToken) return false;
  const cfg = authConfig();
  if(!cfg || !cfg.client_hub_api_base) return false;
  const entry = hubPickerEntries.find(e => e.tenant === hubActiveTenant) || null;
  /* The gate matches the server's role matrix for
     concept.pick.record (writes.mjs): client_operator,
     scanner_owner, and admin may record a pick. v1 shipped this
     shell gate narrowed to client_operator only, which hid the
     pick actions from the operator roles the record type exists
     for (an admin logging an email pick, per DEC-0165); widened
     2026-12-06 after a live admin attempt found no controls. */
  return Boolean(entry && (entry.role === 'client_operator' || entry.role === 'scanner_owner' || entry.role === 'admin'));
}
function conceptAssetByLabel(label){
  const items = (DATA.native_display && DATA.native_display.concept_assets) || [];
  return items.find(i => i && i.label === label) || null;
}
function conceptBatchOf(item){
  if(!item) return null;
  if(typeof item.batch === 'string' && item.batch.trim()) return item.batch.trim();
  const label = String(item.label || '');
  const board = label.match(/^Batch\s+([A-Za-z0-9]+)\b/);
  if(board) return board[1];
  const code = label.match(/^([A-Za-z])\d+\s*:/);
  if(code) return code[1];
  return null;
}
function conceptRoundOf(item){
  if(!item) return null;
  if(typeof item.round === 'string' && item.round.trim()) return item.round.trim();
  if(typeof item.round === 'number' && Number.isFinite(item.round)) return String(item.round);
  return null;
}
/* Optimistic concept pick (RES-0001 Phase 4, 2026-12-12): the
   pick the client just made, held locally while its write is in
   flight. activeConceptPick reads it ahead of the served state,
   so the pick shows at once; the server's journal receipt stays
   the only recorded fact (the state reload on success replaces
   the overlay with the projection, and a failure clears the
   overlay and reopens the form with the draft intact). */
let conceptPickOptimistic = null;
let conceptPickDraftNote = '';
function activeConceptPick(){
  if(conceptPickOptimistic && conceptPickOptimistic.conceptLabel) return conceptPickOptimistic;
  const N = DATA.native_display || {};
  if(N.concept_pick && typeof N.concept_pick === 'object' && N.concept_pick.conceptLabel) return N.concept_pick;
  const items = Array.isArray(N.concept_assets) ? N.concept_assets : [];
  const chosen = items.find(i => i && i.chosen === true);
  return chosen ? { conceptLabel: chosen.label } : null;
}
function conceptPickStatusMessage(){
  if(conceptPickStateName === 'recorded' && conceptPickReceipt){
    return conceptPickReceipt.duplicate
      ? `That pick was already recorded. Receipt ${conceptPickReceipt.id}.`
      : `Pick recorded. Receipt ${conceptPickReceipt.id}.`;
  }
  return CONCEPT_PICK_STATE_MESSAGES[conceptPickStateName] || CONCEPT_PICK_STATE_MESSAGES.ready;
}
function renderConceptPickStatus(){
  for(const id of ['conceptPickStatus', 'conceptPickIntroStatus']){
    const el = $(id);
    if(el){
      el.dataset.conceptPickState = conceptPickStateName;
      el.textContent = conceptPickStatusMessage();
    }
  }
  const btn = $('conceptPickConfirmBtn');
  if(btn){ btn.disabled = conceptPickPending; }
}
function setConceptPickState(name, receipt){
  conceptPickStateName = name;
  if(receipt !== undefined) conceptPickReceipt = receipt;
  renderConceptPickStatus();
}
function conceptPickFormHtml(){
  const item = conceptAssetByLabel(conceptPickDraftLabel);
  const batch = conceptBatchOf(item);
  return `<article class="card"><h2>Confirm your pick</h2><p>Your pick: <strong>${esc(conceptPickDraftLabel)}</strong>${batch ? ` <span class="quiet">(Batch ${esc(batch)})</span>` : ''}</p><div class="concierge-form"><label class="quiet" for="conceptPickNote">Note (optional)</label><textarea id="conceptPickNote" rows="3" placeholder="Finalists, element callouts, anything we should know">${esc(conceptPickDraftNote)}</textarea><div class="screen-actions"><button class="btn primary" type="button" id="conceptPickConfirmBtn" data-concept-pick-confirm="1">Confirm pick</button><button class="btn ghost" type="button" data-concept-pick-cancel="1">Cancel</button></div><p class="concierge-status" id="conceptPickStatus" data-concept-pick-state="${esc(conceptPickStateName)}">${esc(conceptPickStatusMessage())}</p></div></article>`;
}
function conceptScreenHtml(){
  const items = (DATA.native_display && DATA.native_display.concept_assets) || [];
  /* The pick surface follows the assets: a tenant with no concept
     assets on file gets the plain gallery, no invitation to pick
     from an empty set. */
  const canPick = conceptPickCanAct() && items.length > 0;
  let head = '';
  if(conceptPickDraftLabel && canPick){
    head = conceptPickFormHtml();
  } else if(canPick){
    const active = activeConceptPick();
    head = `<article class="card"><h2>Your concept pick</h2><p>${active ? `Your recorded pick is <strong>${esc(active.conceptLabel)}</strong>. You can change it at any time: update it below, or choose a different concept.` : 'When you are ready, choose the concept you want to move forward with. You can change your pick here at any time.'}</p><p class="concierge-status" id="conceptPickIntroStatus" data-concept-pick-state="${esc(conceptPickStateName)}">${esc(conceptPickStatusMessage())}</p></article>`;
  }
  return `${head}${gallery(items, { canPick })}`;
}
function openConceptPick(label){
  if(!label) return;
  conceptPickDraftLabel = label;
  if(conceptPickStateName !== 'pending') setConceptPickState('ready', null);
  renderFocus('brand_concepts', activeSceneId());
}
function cancelConceptPick(){
  conceptPickDraftLabel = null;
  conceptPickDraftNote = '';
  renderFocus('brand_concepts', activeSceneId());
}
async function submitConceptPick(fetchFn){
  /* Demo mode (Standard 7): the pick submission is a contact
     action; inert, with the demo notice. The pick form itself
     opens and reads normally in the demo. */
  if(hubDemoMode){ demoNotice(DEMO_CONTACT_NOTICE); return conceptPickStateName; }
  const label = conceptPickDraftLabel;
  if(!label) return conceptPickStateName;
  if(!conceptPickCanAct()){ setConceptPickState('unauthorized'); return conceptPickStateName; }
  if(conceptPickPending) return conceptPickStateName;
  const doFetch = fetchFn || (typeof window !== 'undefined' ? window.fetch : null);
  if(!doFetch){ setConceptPickState('failure'); return conceptPickStateName; }
  const field = $('conceptPickNote');
  const note = field ? String(field.value || '').trim() : '';
  conceptPickDraftNote = note;
  const item = conceptAssetByLabel(label);
  const data = { conceptLabel: label, batch: conceptBatchOf(item), round: conceptRoundOf(item), source: 'hub' };
  if(note) data.note = note;
  const draftText = `${label}\n${note}`;
  if(conceptPickDraftKey === null || conceptPickDraftText !== draftText){ conceptPickDraftKey = newConciergeKey(); conceptPickDraftText = draftText; }
  conceptPickPending = true;
  /* Optimistic apply: the pick shows at once (the form closes,
     the recorded-pick line carries the new label under the
     pending status), and reconciles when the write lands. */
  conceptPickOptimistic = { conceptLabel: label, pending: true };
  conceptPickDraftLabel = null;
  setConceptPickState('pending');
  renderFocus('brand_concepts', activeSceneId());
  try{
    const cfg = authConfig();
    const res = await doFetch(`${cfg.client_hub_api_base}/api/hub/writes`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${hubSessionToken}`, 'Content-Type': 'application/json', 'Idempotency-Key': conceptPickDraftKey },
      body: JSON.stringify({ tenant: activeTenantSlug(), action: 'concept.pick.record', data })
    });
    let body = {};
    try{ body = await res.json(); }catch(e){ body = {}; }
    if(res.status === 201 || res.status === 200){
      conceptPickOptimistic = null;
      conceptPickDraftKey = null;
      conceptPickDraftText = null;
      conceptPickDraftNote = '';
      setConceptPickState('recorded', body.receipt || null);
      /* The Chosen label renders only from the backend: reload the
         active tenant's state (the same post-write refresh the
         concierge client runs) so it comes from the server's
         projection of the journal record. A failed reload leaves
         the recorded status standing; the label catches up on the
         next load. */
      await loadHubState(activeTenantSlug(), doFetch);
      renderFocus('brand_concepts', activeSceneId());
    } else if(res.status === 401 || res.status === 403){
      conceptPickOptimistic = null;
      conceptPickDraftLabel = label;
      setConceptPickState('unauthorized');
      renderFocus('brand_concepts', activeSceneId());
    } else {
      /* Rollback: the overlay clears, the form reopens with the
         draft (label and note) intact, and no receipt exists. */
      conceptPickOptimistic = null;
      conceptPickDraftLabel = label;
      setConceptPickState('failure');
      renderFocus('brand_concepts', activeSceneId());
    }
  }catch(e){
    conceptPickOptimistic = null;
    conceptPickDraftLabel = label;
    setConceptPickState('failure');
    renderFocus('brand_concepts', activeSceneId());
  }
  conceptPickPending = false;
  renderConceptPickStatus();
  return conceptPickStateName;
}
function getConceptPickOptimistic(){ return conceptPickOptimistic; }

/* White Label Circuit client (Journey Remodel, 2026-12-04;
   plan/JOURNEY-REMODEL-DESIGN.md section 3, D1 ruled Option A,
   plus Hayden's second Circuit ruling of 2026-12-04: the
   integration list and the Integration complete toggle; the WLC
   flow build of the same day, plan/WLC-FLOW-DESIGN.md, reworks
   the screen into the intro window, the White Label Status
   landing page, and the one-by-one apply flows).
   - The screen renders only for a tenant whose state carries a
     white_label record; the catalog is shared config
     (CONFIG.circuit.partners), the per-client pathway state and
     the integration list render ONLY from the served state (the
     backend projection of the tenant's circuit journal), never
     from a click or a local flag.
   - The five acts (add a link, remove a link, flip Integration
     complete, mark a pathway, record the intro seen) post
     through the Phase 4 write contract as circuit.link.submit,
     circuit.link.remove, circuit.integration.set,
     circuit.pathway.mark, and circuit.intro.seen, with the
     concept pick client's discipline: actions only for a
     client_operator (or above) with the contract present, one
     idempotency key per composed act reused across its retries,
     and a state reload after every recorded act so what renders
     is the server's projection.
   - Integration complete is the client's own gate for
     HaydenWorks: while it is off, HaydenWorks wires nothing. The
     toggle's rendered state comes from the served projection,
     never from the click. */
let circuitStateName = 'ready';
let circuitReceipt = null;
let circuitPending = false;
let circuitDraftPartnerId = null;
let circuitDraftKey = null;
let circuitDraftText = null;
/* WLC flow (plan/WLC-FLOW-DESIGN.md, Hayden 2026-12-04): the
   Circuit screen is three views over the same served record: the
   White Label Status landing page, the integration list as a
   sub-view, and the one-by-one apply flow per circuit. The view
   state is page memory only (like the journey view mode): the
   resume point itself is never stored here, it is recomputed
   from the served pathway marks on every render, so leaving
   mid-flow and coming back lands exactly where the journal says
   the client left off. The intro window opens once per tenant
   (the served white_label.intro_seen is the durable fact; the
   shown-tenant marker below only stops a session re-opening it
   for a viewer who cannot record it, or after a failed record). */
let circuitView = 'status';
let circuitFlowCategory = null;
let circuitFlowPartnerId = null;
let circuitIntroIsOpen = false;
let circuitIntroShownTenant = null;
const CIRCUIT_STATE_MESSAGES = {
  'ready': 'Your Circuit changes are recorded in your hub, and the HaydenWorks team works from them.',
  'pending': 'Recording.',
  'recorded': 'Recorded.',
  'unauthorized': 'Secure access is not active, so this cannot be recorded yet. When live access is connected and you are signed in, this sends.',
  'failure': 'That could not be recorded. You can try again.'
};
function getCircuitState(){ return circuitStateName; }
function getCircuitReceipt(){ return circuitReceipt; }
function circuitCanAct(){
  if(!hubSessionToken) return false;
  const cfg = authConfig();
  if(!cfg || !cfg.client_hub_api_base) return false;
  const entry = hubPickerEntries.find(e => e.tenant === hubActiveTenant) || null;
  return Boolean(entry && (entry.role === 'client_operator' || entry.role === 'scanner_owner' || entry.role === 'admin'));
}
function circuitStatusMessage(){
  if(circuitStateName === 'recorded' && circuitReceipt){
    return circuitReceipt.duplicate
      ? `That was already recorded. Receipt ${circuitReceipt.id}.`
      : `Recorded. Receipt ${circuitReceipt.id}.`;
  }
  return CIRCUIT_STATE_MESSAGES[circuitStateName] || CIRCUIT_STATE_MESSAGES.ready;
}
function renderCircuitStatus(){
  for(const id of ['circuitStatus', 'circuitIntroStatus']){
    const el = $(id);
    if(el){
      el.dataset.circuitState = circuitStateName;
      el.textContent = circuitStatusMessage();
    }
  }
  const btn = $('circuitSubmitBtn');
  if(btn){ btn.disabled = circuitPending; }
}
function setCircuitState(name, receipt){
  circuitStateName = name;
  if(receipt !== undefined) circuitReceipt = receipt;
  renderCircuitStatus();
}
function circuitPartnerName(partnerId){
  const p = circuitCatalogPartners().find(x => x.id === partnerId);
  return p ? p.name : partnerId;
}
function circuitLandingHtml(){
  const partners = circuitCatalogPartners();
  const names = (cat) => partners.filter(p => p.category === cat).map(p => p.name).join(', ');
  const est = DATA.circuit_estimate;
  const estLine = est && Number.isFinite(est.estimated_total)
    ? `<p>About ${est.estimated_total} white label accounts are active across HaydenWorks clients (estimated).</p>` : '';
  return `<article class="card"><h2>What the Circuit is</h2><p>The White Label Circuit is a set of capital partners whose funding routes can run under your own brand. You apply to each partner at your own pace, one at a time. When a partner approves you, add the white label link or partner code they give you to your integration list here. When your set is final, mark Integration complete, and HaydenWorks wires those routes into your website under your brand.</p>${estLine}<div class="screen-grid"><article class="card"><h2>Real estate lending</h2><p>${esc(names('real_estate'))}</p></article><article class="card"><h2>Business lending</h2><p>${esc(names('business'))}</p></article></div></article>`;
}
function circuitGateLinesHtml(){
  const unmet = whiteLabelUnmetGatesShell();
  const lines = [];
  if(unmet.includes('payment')) lines.push('Payment standing: your package is not yet paid in full or on a current plan. Bringing the plan current opens this gate.');
  if(unmet.includes('website')) lines.push('Website: there is no website for your links yet. HaydenWorks first obtains or connects your site (White Label Onboarding), and the Circuit starts once a site exists.');
  return lines.map(l => `<p>${esc(l)}</p>`).join('');
}
const CIRCUIT_PATHWAY_LABELS = { not_started: 'Not started', applied: 'Applied', skipped: 'Skipped for now', approved: 'Approved', link_submitted: 'Link received', link_live: 'Live on your site', closed: 'Closed' };
const CIRCUIT_CATEGORY_LABELS = { real_estate: 'Real Estate', business: 'Business' };
/* Pathway statuses that end the flow's interest in a partner:
   the partner is decided or beyond the client's own acts. A
   skipped partner is worked for progress purposes but stays in
   the flow queue, behind every unworked partner (the wrap). */
const CIRCUIT_DECIDED_STATUSES = ['applied', 'approved', 'link_submitted', 'link_live', 'closed'];
function circuitPartnerStatus(partnerId){
  const inst = circuitInstance(partnerId);
  return inst && inst.status ? inst.status : 'not_started';
}
function circuitCategoryPartners(category){
  return circuitCatalogPartners().filter(p => p.category === category);
}
function circuitCategoryProgress(category){
  const partners = circuitCategoryPartners(category);
  const statuses = partners.map(p => circuitPartnerStatus(p.id));
  const count = (s) => statuses.filter(x => x === s).length;
  return {
    total: partners.length,
    worked: statuses.filter(s => CIRCUIT_DECIDED_STATUSES.includes(s) || s === 'skipped').length,
    applied: count('applied'),
    /* Approved counts every partner who reached approval,
       including the ones whose link is already in or live. */
    approved: count('approved') + count('link_submitted') + count('link_live'),
    live: count('link_live'),
    skipped: count('skipped'),
  };
}
/* The flow queue for one circuit, in work order: every unworked
   partner in catalog order, then every skipped partner in
   catalog order (the wrap that revisits skips last). */
function circuitFlowQueue(category){
  const partners = circuitCategoryPartners(category);
  const unworked = partners.filter(p => { const s = circuitPartnerStatus(p.id); return s !== 'skipped' && !CIRCUIT_DECIDED_STATUSES.includes(s); });
  const skipped = partners.filter(p => circuitPartnerStatus(p.id) === 'skipped');
  return [...unworked, ...skipped];
}
/* The partner the flow shows: the explicitly opened one while it
   is still in the queue, otherwise the resume point (the head of
   the queue). Null when the circuit is fully worked. */
function circuitFlowCurrent(){
  if(!circuitFlowCategory) return null;
  const partners = circuitCategoryPartners(circuitFlowCategory);
  if(!partners.length) return null;
  const queue = circuitFlowQueue(circuitFlowCategory);
  if(!queue.length) return null;
  const partner = queue.find(p => p.id === circuitFlowPartnerId) || queue[0];
  return { partner, index: partners.indexOf(partner), total: partners.length };
}
function getCircuitView(){ return circuitView; }
function enterCircuitFlow(category){
  if(category !== 'real_estate' && category !== 'business') return;
  circuitFlowCategory = category;
  circuitFlowPartnerId = null;
  circuitView = 'flow';
  renderFocus('circuit', activeSceneId());
}
function openCircuitIntegration(){
  circuitView = 'integration';
  renderFocus('circuit', activeSceneId());
}
function backToCircuitStatus(){
  circuitView = 'status';
  circuitFlowPartnerId = null;
  renderFocus('circuit', activeSceneId());
}
function circuitIntegrationHtml(){
  const wl = DATA.white_label || {};
  const integration = wl.integration && typeof wl.integration === 'object' ? wl.integration : {};
  const entries = circuitIntegrationEntries();
  const complete = integration.complete === true;
  const canAct = circuitCanAct();
  const rows = entries.map(e => `<div class="circuit-entry"><span class="circuit-entry-name">${esc(circuitPartnerName(e.partner_id))}</span><span class="circuit-entry-link">${esc(e.link || '')}</span><span class="circuit-entry-meta">${e.optimistic ? 'Recording…' : `${e.submitted_date ? `Received ${esc(e.submitted_date)}` : ''}${e.intake_ref === 'hub' ? ' · Added in your hub' : ' · Added by the HaydenWorks team'}`}</span>${canAct && !e.optimistic && e.intake_ref === 'hub' ? `<button type="button" class="btn small ghost" data-circuit-remove="${esc(e.partner_id)}">Remove</button>` : ''}</div>`).join('');
  /* The add control (WLC flow, 2026-12-04): approvals are added
     from this list, as they were from the partner cards before
     the flow rework, with the partner chosen from a dropdown
     (Canonical UI Standard 2). Only partners whose standing can
     still take a first link are offered: not started, applied,
     or approved. */
  const addable = canAct ? circuitCatalogPartners().filter(p => ['not_started', 'applied', 'approved'].includes(circuitPartnerStatus(p.id))) : [];
  const addControl = addable.length
    ? `<div class="concierge-form"><label class="quiet" for="circuitAddPartnerSelect">Add an approval link</label><select id="circuitAddPartnerSelect">${addable.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select><div class="screen-actions"><button type="button" class="btn ghost" data-circuit-add-open="1">Add your approval link</button></div></div>` : '';
  const toggle = canAct
    ? `<div class="screen-actions"><button type="button" class="btn ${complete ? 'ghost' : 'primary'}" data-circuit-toggle="1">${complete ? 'Turn Integration complete off' : 'Mark Integration complete'}</button></div>` : '';
  return `<article class="card"><h2>Your integration list</h2><p>${complete
    ? 'Integration complete is ON. HaydenWorks is wiring the links below into your site. You can keep editing the list, and turning this off pauses any further wiring.'
    : 'Integration complete is OFF. HaydenWorks holds and wires nothing until you turn it on. Add each approval link as it arrives, then mark Integration complete when your set is final.'}</p>${entries.length ? `<div class="circuit-entries">${rows}</div>` : '<p class="quiet">No links yet. When a partner approves you, add the link or code they give you here.</p>'}${addControl}${toggle}<p class="concierge-status" id="circuitIntroStatus" data-circuit-state="${esc(circuitStateName)}">${esc(circuitStatusMessage())}</p></article>`;
}
function circuitFormHtml(){
  const p = circuitCatalogPartners().find(x => x.id === circuitDraftPartnerId);
  if(!p) return '';
  return `<article class="card"><h2>Add your ${esc(p.name)} approval link</h2><p>Paste the white label or referral link, or the partner code, from your ${esc(p.name)} approval. It joins your integration list right away. HaydenWorks wires it into your site once you mark Integration complete.</p><div class="concierge-form"><label class="quiet" for="circuitLink">Approval link or partner code</label><input id="circuitLink" type="text" placeholder="https://... or your partner code"><label class="quiet" for="circuitNote">Note (optional)</label><textarea id="circuitNote" rows="2" placeholder="Anything we should know about this approval"></textarea><div class="screen-actions"><button class="btn primary" type="button" id="circuitSubmitBtn" data-circuit-submit-confirm="1">Add to integration list</button><button class="btn ghost" type="button" data-circuit-submit-cancel="1">Cancel</button></div><p class="concierge-status" id="circuitStatus" data-circuit-state="${esc(circuitStateName)}">${esc(circuitStatusMessage())}</p></div></article>`;
}
/* The derived White Label track status the screen keys on: the
   served white_label.status, with the journey track's copy as
   the fallback, exactly as the pre-flow screen read it. */
function circuitTrackStatus(){
  const wl = DATA.white_label || {};
  const trackEntry = (Array.isArray(DATA.journey && DATA.journey.tracks) ? DATA.journey.tracks : []).find(t => t && t.track === 'white_label');
  return wl.status || (trackEntry && trackEntry.status) || null;
}
/* Whether the Circuit itself is open for this tenant (eligible,
   no gate standing): the intro window and the flow are offered
   only then; the gate views below keep their existing messaging
   and offer neither (plan/WLC-FLOW-DESIGN.md). */
function circuitIsOpen(){
  const wl = DATA.white_label;
  if(!wl || typeof wl !== 'object') return false;
  const gates = wl.gates || {};
  if(!(gates.bonus_in_package === true && gates.approved === true)) return false;
  const status = circuitTrackStatus();
  return status !== 'gates_unmet' && status !== 'gathering_site' && status !== 'not_eligible';
}
function circuitStandingHtml(){
  const wl = DATA.white_label || {};
  const pathways = wl.pathways && typeof wl.pathways === 'object' ? Object.values(wl.pathways) : [];
  const count = (s) => pathways.filter(x => x && x.status === s).length;
  const next = circuitNextSuggested();
  const est = DATA.circuit_estimate;
  const estLine = est && Number.isFinite(est.estimated_total)
    ? `<p>About ${est.estimated_total} white label accounts are active across HaydenWorks clients (estimated).</p>` : '';
  return `<article class="card"><h2>Where your Circuit stands</h2><p>${count('applied')} applied · ${count('approved')} approved · ${count('link_submitted')} links received · ${count('link_live')} live on your site.</p>${next ? `<p>Next suggested partner: <strong>${esc(next.name)}</strong>. Work one partner at a time, at your own pace.</p>` : '<p>Every partner in the catalog is underway or decided.</p>'}${estLine}</article>`;
}
function circuitCircuitCardHtml(category){
  const label = CIRCUIT_CATEGORY_LABELS[category] || category;
  const prog = circuitCategoryProgress(category);
  const btnLabel = prog.worked === 0 ? `Start the ${label} Circuit` : prog.worked >= prog.total ? 'Review' : 'Resume';
  return `<article class="card circuit-circuit-card"><h2>${esc(label)} Circuit</h2><p>${prog.worked} of ${prog.total} partners worked · ${prog.applied} applied · ${prog.approved} approved · ${prog.live} live on your site${prog.skipped ? ` · ${prog.skipped} skipped for now` : ''}.</p><div class="screen-actions"><button type="button" class="btn primary" data-circuit-enter="${esc(category)}">${esc(btnLabel)}</button></div></article>`;
}
/* The White Label Status page (WLC flow, 2026-12-04): the main
   landing page for the in-hub Circuit. Standing first, then one
   card per circuit with its own progress and its one Start,
   Resume, or Review button, then the doors to the integration
   list and the intro window. */
function circuitStatusHtml(){
  return `${circuitStandingHtml()}
    <div class="screen-grid">${circuitCircuitCardHtml('real_estate')}${circuitCircuitCardHtml('business')}</div>
    <article class="card"><h2>Your approvals and wiring</h2><p>Approvals come back to you from each partner. Add every approval link or partner code to your integration list, and mark Integration complete there when your set is final. HaydenWorks wires nothing until you do.</p><div class="screen-actions"><button type="button" class="btn primary" data-circuit-integration="1">My Integration List</button><button type="button" class="btn ghost" data-circuit-intro="1">How the Circuit works</button></div><p class="concierge-status" id="circuitStatus" data-circuit-state="${esc(circuitStateName)}">${esc(circuitStatusMessage())}</p></article>`;
}
function circuitIntegrationViewHtml(){
  return `<div class="screen-actions circuit-back-row"><button type="button" class="btn ghost" data-circuit-status="1">Back to White Label Status</button></div>
    ${circuitFormHtml()}
    ${circuitIntegrationHtml()}`;
}
/* One partner, full screen (the OppHQ saved-list pattern): the
   partner's facts, its standing, and the acts that belong to
   that standing. The Apply door opens the partner's own site;
   the hub records only the client's word for what happened
   there (I applied, Skip for now), never a submission. */
function circuitFlowPartnerHtml(p, cur){
  const inst = circuitInstance(p.id);
  const status = circuitPartnerStatus(p.id);
  const canAct = circuitCanAct();
  const dates = [
    inst && inst.applied_date ? `Applied ${inst.applied_date}` : '',
    inst && inst.approved_date ? `Approved ${inst.approved_date}` : '',
    inst && inst.link_submitted_date ? `Link received ${inst.link_submitted_date}` : '',
    inst && inst.link_live_date ? `Live ${inst.link_live_date}` : '',
  ].filter(Boolean).join(' · ');
  const actions = [];
  if(status !== 'closed' && status !== 'link_live'){
    actions.push(`<a class="btn small" href="${esc(p.hw_referral_url || p.pathway_url)}" target="_blank" rel="noopener noreferrer">Apply</a>`);
  }
  if(canAct && status === 'not_started'){
    actions.push(`<button type="button" class="btn small primary" data-circuit-mark="applied" data-circuit-partner="${esc(p.id)}">I applied</button>`);
    actions.push(`<button type="button" class="btn small ghost" data-circuit-mark="skipped" data-circuit-partner="${esc(p.id)}">Skip for now</button>`);
  }
  if(canAct && status === 'skipped'){
    actions.push(`<button type="button" class="btn small primary" data-circuit-mark="applied" data-circuit-partner="${esc(p.id)}">I applied</button>`);
  }
  if(canAct && (status === 'applied' || status === 'approved')){
    actions.push(`<button type="button" class="btn small ghost" data-circuit-add="${esc(p.id)}">Add your approval link</button>`);
  }
  if(status === 'link_submitted'){
    actions.push(`<button type="button" class="btn small ghost" data-circuit-integration="1">Open my integration list</button>`);
  }
  const standing = status === 'skipped' ? '<p>You skipped this one for now. It stays in your circuit, behind the partners you have not worked yet, whenever you are ready.</p>'
    : status === 'applied' ? `<p>You marked this one applied${inst && inst.marked_date ? ` on ${esc(inst.marked_date)}` : ''}. When the approval comes back to you, add its link or code here.</p>`
    : status === 'link_submitted' ? '<p>Your approval link for this partner is on your integration list.</p>'
    : status === 'link_live' ? '<p>This route is live on your site under your brand.</p>'
    : status === 'closed' ? '<p>This pathway is closed.</p>' : '';
  const form = circuitDraftPartnerId === p.id ? circuitFormHtml() : '';
  return `<article class="card circuit-partner"><p class="quiet">Partner ${cur.index + 1} of ${cur.total} · ${esc(CIRCUIT_CATEGORY_LABELS[p.category] || p.category)} Circuit</p><h2>${esc(p.name)}</h2><p>${esc(p.description || '')}</p><div class="pills"><span class="pill">${esc(CIRCUIT_PATHWAY_LABELS[status] || status)}</span>${dates ? `<span class="pill">${esc(dates)}</span>` : ''}</div>${p.notes ? `<p class="quiet">Needs: ${esc(p.notes)}</p>` : ''}${standing}${actions.length ? `<div class="screen-actions">${actions.join('')}</div>` : ''}<p class="concierge-status" id="circuitStatus" data-circuit-state="${esc(circuitStateName)}">${esc(circuitStatusMessage())}</p></article>${form}`;
}
function circuitFlowHtml(){
  const label = CIRCUIT_CATEGORY_LABELS[circuitFlowCategory] || '';
  const back = `<div class="screen-actions circuit-back-row"><button type="button" class="btn ghost" data-circuit-status="1">Back to White Label Status</button></div>`;
  const cur = circuitFlowCurrent();
  if(!cur){
    const prog = circuitCategoryProgress(circuitFlowCategory);
    return `${back}<article class="card"><h2>${esc(label)} Circuit complete</h2><p>You have worked every partner in this circuit: ${prog.applied} applied · ${prog.approved} approved · ${prog.live} live on your site. Approvals and links live on your integration list, and HaydenWorks wires them into your site once you mark Integration complete there.</p><div class="screen-actions"><button type="button" class="btn primary" data-circuit-integration="1">My Integration List</button></div></article>`;
  }
  return `${back}${circuitFlowPartnerHtml(cur.partner, cur)}`;
}
function circuitScreenHtml(){
  const wl = DATA.white_label;
  if(!wl || typeof wl !== 'object'){
    return `<article class="card"><h2>Not on your package</h2><p>The White Label Circuit is part of the White Label Bonus, which is not in your current package.</p></article>`;
  }
  const landing = circuitLandingHtml();
  const gates = wl.gates || {};
  const eligible = gates.bonus_in_package === true && gates.approved === true;
  if(!eligible){
    return `${landing}<article class="card"><h2>The Circuit is not open yet</h2><p>Your White Label Bonus has not been approved yet, so the Circuit stays closed. When HaydenWorks approves the bonus, this screen opens with your White Label Status page.</p></article>`;
  }
  const status = circuitTrackStatus();
  if(status === 'gates_unmet' || status === 'gathering_site'){
    return `${landing}<article class="card"><h2>Almost there: one gate is still open</h2>${circuitGateLinesHtml()}<p>When the gate clears, this screen opens with your White Label Status page and your integration list.</p></article>`;
  }
  if(circuitView === 'integration') return circuitIntegrationViewHtml();
  if(circuitView === 'flow' && circuitFlowCategory) return circuitFlowHtml();
  return circuitStatusHtml();
}
/* Asset Bank (Hayden, 2026-12-04; plan/ASSET-BANK-DESIGN.md):
   the phases are the journey's phases in journey order, keyed by
   the asset record's own phase value (the mapping is data, not
   code: an asset moves phases by changing its record). An asset
   renders only when its record carries a usable link, and a
   phase renders only when at least one of its assets does: no
   placeholder sections, no unlinked entries, nothing the client
   was not actually delivered (Canonical Standard 3; the D10
   empty-slots principle). Destinations are the client's own
   delivered assets (Drive documents and folders, their website,
   their Facebook page, their HQ and engine surfaces); a Notion
   link never renders here (Canonical Standard 4). */
const ASSET_BANK_PHASES = [
  { key: 'onboarding', label: 'Onboarding' },
  { key: 'branding', label: 'Branding' },
  { key: 'webdev', label: 'Web Dev' },
  { key: 'hqbuild', label: 'HQ Build' },
  { key: 'ai_engine', label: 'AI Engine' },
  { key: 'sm_build', label: 'SM Build' },
  { key: 'white_label', label: 'White Label' },
];
/* Standard 13 banding on the Asset Bank (RES-0020 application
   map adoption, 2026-12-14): the phase groups are banded by
   deliverable status, with a Show chip rail at the screen's
   working controls. The derivation is this lane's, recorded in
   evidence/res0020-standard13-build-2026-12-14.md and flagged
   for Hayden's override: a group is Delivered when every asset
   record in it carries a url; In production when it is not
   fully delivered and (any record carries a url OR any journey
   step in the group's phase is current); otherwise Queued.
   The banding composes with the D10 rule above, it does not
   repeal it: a group renders only when at least one of its
   records is linked, unlinked records never render, and the
   rail counts the groups on screen. Selecting a chip lights
   its band and ghosts the others (dimmed, never removed, still
   fully tappable); All restores every group at full strength.
   The choice is view state only, held in page memory like the
   journey view mode, never persisted. */
const ASSET_BANK_BANDS = [
  { key: 'delivered', label: 'Delivered' },
  { key: 'production', label: 'In production' },
  { key: 'queued', label: 'Queued' },
];
/* Asset phases spell two journey tracks differently (the asset
   record's vocabulary is the state pipeline's; the track keys
   are the journey's). */
const ASSET_PHASE_TRACK_KEY = { ai_engine: 'aiengine', sm_build: 'smbuild' };
/* Legacy (pre-1.3) journeys name the same ground differently
   again; only the phases with a legacy namesake can carry a
   current-step signal there. */
const ASSET_PHASE_LEGACY_KEY = { branding: 'brand', webdev: 'website' };
let assetBankBand = 'all';
function getAssetBankBand(){ return assetBankBand; }
function setAssetBankBand(band){
  assetBankBand = ASSET_BANK_BANDS.some(b => b.key === band) ? band : 'all';
  if(hubFocusScreen === 'asset_bank') renderFocus('asset_bank', activeSceneId());
  return assetBankBand;
}
function assetBankLinked(a){
  return !!(a && typeof a.url === 'string' && a.url.trim() !== '' && external(a.url));
}
function assetPhaseHasCurrentStep(phaseKey){
  if(isJourneyV13()){
    const entry = journeyTrackEntries().find(e => e.track.key === (ASSET_PHASE_TRACK_KEY[phaseKey] || phaseKey));
    return !!(entry && entry.steps.some(s => s && s.status === 'current'));
  }
  const entry = journeyEntries().find(e => e.phase.key === (ASSET_PHASE_LEGACY_KEY[phaseKey] || phaseKey));
  return !!(entry && (entry.milestones || []).some(m => m && m.status === 'current'));
}
function assetBankGroupBand(phaseKey, records){
  const linkedCount = records.filter(assetBankLinked).length;
  if(records.length && linkedCount === records.length) return 'delivered';
  if(linkedCount || assetPhaseHasCurrentStep(phaseKey)) return 'production';
  return 'queued';
}
function assetBankGroups(){
  const bank = Array.isArray(DATA.asset_bank) ? DATA.asset_bank : [];
  const groups = [];
  for(const phase of ASSET_BANK_PHASES){
    const records = bank.filter(a => a && a.phase === phase.key);
    const linked = records.filter(assetBankLinked);
    if(!linked.length) continue;
    groups.push({ phase, records, linked, band: assetBankGroupBand(phase.key, records) });
  }
  return groups;
}
function assetBandRailHtml(groups){
  const counts = { all: groups.length, delivered: 0, production: 0, queued: 0 };
  for(const g of groups) counts[g.band] += 1;
  const chip = (key, label) => `<button type="button" class="asset-band-chip" data-asset-band-chip="${key}" aria-pressed="${assetBankBand === key ? 'true' : 'false'}">${label} <span class="asset-band-count">${counts[key]}</span></button>`;
  return `<div class="asset-band-rail" data-asset-band-rail><span class="asset-band-rail-label">Show</span>${chip('all', 'All')}${ASSET_BANK_BANDS.map(b => chip(b.key, b.label)).join('')}</div>`;
}
function assetBankHtml(){
  const groups = assetBankGroups();
  if(!groups.length){
    return `<article class="card"><h2>Nothing here yet</h2><p>No assets yet. Delivered assets will appear here.</p></article>`;
  }
  let opened = false;
  const sections = groups.map(g => {
    const entries = g.linked.map(a => linkCard(a.label || 'Delivered asset', a.note || 'Open asset', a.url)).join('');
    const openAttr = opened ? '' : ' open';
    opened = true;
    const ghost = assetBankBand !== 'all' && g.band !== assetBankBand ? ' asset-ghost' : '';
    const bandLabel = (ASSET_BANK_BANDS.find(b => b.key === g.band) || {}).label || '';
    return `<details class="asset-phase${ghost}" data-asset-band="${g.band}"${openAttr}><summary><span>${esc(g.phase.label)}</span><span class="asset-band-tag">${esc(bandLabel)}</span><span class="asset-phase-count">${g.linked.length} ${g.linked.length === 1 ? 'asset' : 'assets'}</span></summary><div class="asset-phase-body"><div class="link-list">${entries}</div></div></details>`;
  }).join('');
  return `${assetBandRailHtml(groups)}<div class="asset-bank">${sections}</div>`;
}
/* Band label popup (Standard 13 amendment: "Band label popup on
   hold or hover in empty space", Hayden 2026-12-15): on a banded
   view, holding (touch or mouse press) or hovering in a band's
   empty space for over a second shows a temporary popup at the
   cursor naming the band exactly as the view's Show rail names
   it; it clears on release, on move-off, and on moving onto a
   card, and hovering a card keeps the card's own behavior. The
   hub carries no orb floor views (the board-records orb is dead
   and the constellation hero is the journey view, not a
   Show-rail banded view), so the Asset Bank is this surface's
   adoption: a band group's empty space is its header (summary)
   and its non-card area, and an asset card is a .link-card. The
   popup is a boot-level element (bandLabelPopup) driven by one
   delegated pointer path; the arm is generation-guarded so a
   cancelled arm can never fire late. Reduced Motion does not
   exempt the popup; its fade uses the chrome motion tokens,
   which the shell's reduced-motion rules already flatten. */
const ASSET_BAND_POPUP_DELAY_MS = 1000;
let assetBandHover = null;
let assetBandHoverGen = 0;
let assetBandPopupBand = null;
function assetBandLabel(bandKey){
  const b = ASSET_BANK_BANDS.find(x => x.key === bandKey);
  return b ? b.label : '';
}
function assetBandGroupOf(el){
  let n = el, depth = 0;
  while(n && depth < 14){
    if(n.classList && n.classList.contains('asset-phase') && n.dataset && n.dataset.assetBand) return n;
    n = n.parentElement; depth += 1;
  }
  return null;
}
function assetBandInCard(el){
  let n = el, depth = 0;
  while(n && depth < 14){
    if(n.classList && n.classList.contains('link-card')) return true;
    if(n.classList && n.classList.contains('asset-phase')) return false;
    n = n.parentElement; depth += 1;
  }
  return false;
}
function assetBandHoverArm(bandKey, x, y){
  hideAssetBandPopup();
  const gen = ++assetBandHoverGen;
  assetBandHover = { band: bandKey, x, y, gen };
  setTimeout(() => {
    if(!assetBandHover || assetBandHover.gen !== gen) return;
    showAssetBandPopup(assetBandHover.band, assetBandHover.x, assetBandHover.y);
  }, ASSET_BAND_POPUP_DELAY_MS);
}
function assetBandHoverCancel(){
  assetBandHoverGen += 1;
  assetBandHover = null;
  hideAssetBandPopup();
}
function assetBandPointerTrack(target, x, y){
  const group = target ? assetBandGroupOf(target) : null;
  if(!group || assetBandInCard(target)){ assetBandHoverCancel(); return null; }
  const band = group.dataset.assetBand;
  if(assetBandHover && assetBandHover.band === band){
    assetBandHover.x = x; assetBandHover.y = y;
    moveAssetBandPopup(x, y);
    return band;
  }
  if(assetBandPopupBand === band){ moveAssetBandPopup(x, y); return band; }
  assetBandHoverArm(band, x, y);
  return band;
}
function showAssetBandPopup(bandKey, x, y){
  const popup = $('bandLabelPopup');
  if(!popup) return;
  assetBandPopupBand = bandKey;
  popup.textContent = assetBandLabel(bandKey);
  popup.classList.remove('hidden');
  moveAssetBandPopup(x, y);
}
function moveAssetBandPopup(x, y){
  const popup = $('bandLabelPopup');
  if(!popup || popup.classList.contains('hidden')) return;
  const w = typeof window !== 'undefined' && window.innerWidth ? window.innerWidth : 0;
  const px = w && x > w - 160 ? Math.max(8, x - 140) : x + 14;
  popup.style.left = `${px}px`;
  popup.style.top = `${y + 16}px`;
}
function hideAssetBandPopup(){
  assetBandPopupBand = null;
  const popup = $('bandLabelPopup');
  if(popup) popup.classList.add('hidden');
}
function isAssetBandPopupVisible(){ return assetBandPopupBand !== null; }
function getAssetBandPopupBand(){ return assetBandPopupBand; }
function openCircuitAdd(partnerId){
  if(!partnerId) return;
  circuitDraftPartnerId = partnerId;
  if(circuitStateName !== 'pending') setCircuitState('ready', null);
  renderFocus('circuit', activeSceneId());
}
function cancelCircuitAdd(){
  circuitDraftPartnerId = null;
  renderFocus('circuit', activeSceneId());
}
/* Optimistic Circuit entries (RES-0001 Phase 4, 2026-12-12):
   links added in this session whose writes are still in flight.
   The integration list renders the served entries plus these;
   an entry drops out of the overlay the moment the served
   projection carries it (same partner and link), and a failed
   write removes it and reopens the form. */
let circuitOptimisticEntries = [];
function circuitIntegrationEntries(){
  const wl = DATA.white_label || {};
  const integration = wl.integration && typeof wl.integration === 'object' ? wl.integration : {};
  const served = Array.isArray(integration.entries) ? integration.entries : [];
  const extra = circuitOptimisticEntries.filter(o => !served.some(e => e && e.partner_id === o.partner_id && e.link === o.link));
  return [...served, ...extra];
}
function getCircuitOptimisticEntries(){ return circuitOptimisticEntries; }
async function circuitWrite(fetchFn, action, data, draftText, opts){
  /* Demo mode (Standard 7): every Circuit act (add or remove a
     link, the Integration complete toggle, a pathway mark, the
     intro seen record) posts through here, and in the demo every
     one is inert with the demo notice. The flow's navigation
     stays live; only the writes are off. */
  if(hubDemoMode){ demoNotice(DEMO_CONTACT_NOTICE); return circuitStateName; }
  if(!circuitCanAct()){ setCircuitState('unauthorized'); return circuitStateName; }
  if(circuitPending) return circuitStateName;
  const doFetch = fetchFn || (typeof window !== 'undefined' ? window.fetch : null);
  if(!doFetch){ setCircuitState('failure'); return circuitStateName; }
  if(circuitDraftKey === null || circuitDraftText !== draftText){ circuitDraftKey = newConciergeKey(); circuitDraftText = draftText; }
  circuitPending = true;
  /* Optimistic apply (link adds only): the entry joins the
     integration list at once under a Recording note, and the
     form closes. Reconciliation is the state reload on success;
     a failure removes the entry and reopens the form. */
  const optimisticEntry = opts && opts.optimisticLink
    ? { partner_id: opts.optimisticLink.partnerId, link: opts.optimisticLink.link, note: opts.optimisticLink.note || null, submitted_date: null, intake_ref: 'hub', optimistic: true }
    : null;
  if(optimisticEntry){
    circuitOptimisticEntries = [...circuitOptimisticEntries, optimisticEntry];
    circuitDraftPartnerId = null;
  }
  setCircuitState('pending');
  if(optimisticEntry) renderFocus('circuit', activeSceneId());
  try{
    const cfg = authConfig();
    const res = await doFetch(`${cfg.client_hub_api_base}/api/hub/writes`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${hubSessionToken}`, 'Content-Type': 'application/json', 'Idempotency-Key': circuitDraftKey },
      body: JSON.stringify({ tenant: activeTenantSlug(), action, data })
    });
    let body = {};
    try{ body = await res.json(); }catch(e){ body = {}; }
    if(res.status === 201 || res.status === 200){
      if(optimisticEntry) circuitOptimisticEntries = circuitOptimisticEntries.filter(o => o !== optimisticEntry);
      circuitDraftKey = null;
      circuitDraftText = null;
      circuitDraftPartnerId = null;
      setCircuitState('recorded', body.receipt || null);
      /* What renders comes from the backend: reload the active
         tenant's state so the pathway state, the integration
         list, and the toggle all read from the server's
         projection of the journal. A failed reload leaves the
         recorded status standing; the screen catches up on the
         next load. The intro seen record is the one exception to
         the re-render (opts.stay): the Status page is already on
         screen under the closing window, and a close that
         happened because the user navigated away must never pull
         them back to this screen. */
      await loadHubState(activeTenantSlug(), doFetch);
      if(!opts || opts.stay !== true) renderFocus('circuit', activeSceneId());
    } else if(res.status === 401 || res.status === 403){
      if(optimisticEntry){ circuitOptimisticEntries = circuitOptimisticEntries.filter(o => o !== optimisticEntry); circuitDraftPartnerId = optimisticEntry.partner_id; }
      setCircuitState('unauthorized');
      if(optimisticEntry) renderFocus('circuit', activeSceneId());
    } else {
      if(optimisticEntry){ circuitOptimisticEntries = circuitOptimisticEntries.filter(o => o !== optimisticEntry); circuitDraftPartnerId = optimisticEntry.partner_id; }
      setCircuitState('failure');
      if(optimisticEntry) renderFocus('circuit', activeSceneId());
    }
  }catch(e){
    if(optimisticEntry){ circuitOptimisticEntries = circuitOptimisticEntries.filter(o => o !== optimisticEntry); circuitDraftPartnerId = optimisticEntry.partner_id; }
    setCircuitState('failure');
    if(optimisticEntry) renderFocus('circuit', activeSceneId());
  }
  circuitPending = false;
  renderCircuitStatus();
  return circuitStateName;
}
async function submitCircuitAdd(fetchFn){
  const partnerId = circuitDraftPartnerId;
  if(!partnerId) return circuitStateName;
  const linkField = $('circuitLink');
  const link = linkField ? String(linkField.value || '').trim() : '';
  if(!link){ setCircuitState('failure'); return circuitStateName; }
  const noteField = $('circuitNote');
  const note = noteField ? String(noteField.value || '').trim() : '';
  const data = { partnerId, link };
  if(note) data.note = note;
  return circuitWrite(fetchFn, 'circuit.link.submit', data, `${partnerId}\n${link}\n${note}`, { optimisticLink: { partnerId, link, note } });
}
async function submitCircuitRemove(fetchFn, partnerId){
  if(!partnerId) return circuitStateName;
  return circuitWrite(fetchFn, 'circuit.link.remove', { partnerId }, `remove:${partnerId}`);
}
async function submitCircuitToggle(fetchFn){
  const integration = (DATA.white_label && DATA.white_label.integration) || {};
  const next = integration.complete !== true;
  return circuitWrite(fetchFn, 'circuit.integration.set', { complete: next }, `toggle:${next}`);
}
async function submitCircuitMark(fetchFn, partnerId, mark){
  if(!partnerId || !['applied', 'skipped', 'unmark'].includes(mark)) return circuitStateName;
  /* Advancing is a projection question, not a pointer question:
     the write reloads the served state and the re-rendered flow
     recomputes its current partner from the queue, so the next
     partner shown is exactly the server's resume point. */
  return circuitWrite(fetchFn, 'circuit.pathway.mark', { partnerId, mark }, `mark:${partnerId}:${mark}`);
}
async function submitCircuitIntroSeen(fetchFn){
  return circuitWrite(fetchFn, 'circuit.intro.seen', {}, 'intro:seen', { stay: true });
}

/* The Circuit intro window (WLC flow, 2026-12-04): the first
   thing a client sees on their first Circuit entry, and one
   link away forever after ("How the Circuit works" on the
   Status page). Short and plain by design: what the Circuit is,
   the two circuits, one partner at a time, approvals come back
   to the client, the integration list, and the Integration
   complete gate for HaydenWorks wiring. Closing the window is
   the seen record (circuit.intro.seen); the durable fact is the
   served white_label.intro_seen, and the session marker only
   keeps the window from re-opening for someone who cannot
   record it. Gate-closed tenants never see it (circuitIsOpen). */
function circuitIntroHtml(){
  return `<p>The White Label Circuit is a set of capital partners whose funding routes can run under your own brand, on your own website.</p>
    <p>There are two circuits, Real Estate and Business, with ten partners each. You work through one circuit at a time, one partner at a time, and apply on each partner's own site. Your hub keeps your place, so you can leave and pick right back up where you left off.</p>
    <p>When a partner approves you, the approval comes back to you. Add the white label link or partner code they give you to your integration list here.</p>
    <p>When your set is final, mark Integration complete on your integration list. Only then does HaydenWorks wire your approved routes into your website.</p>`;
}
function bindCircuitIntroActions(){
  document.querySelectorAll('[data-circuit-intro-close]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { closeCircuitIntro(); }); });
  document.querySelectorAll('[data-circuit-intro-done]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { closeCircuitIntro(); }); });
  document.querySelectorAll('[data-float-close="circuit"]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { closeCircuitIntro(); }); });
}
function openCircuitIntro(){
  const popup = $('circuitIntroPopup');
  if(!popup) return { opened: false, reason: 'missing-popup' };
  popup.innerHTML = `<div class="circuit-intro-card"><div class="concierge-popup-head"><h2 id="circuitIntroTitle" tabindex="-1">Welcome to the White Label Circuit</h2><div class="concierge-popup-actions"><button class="btn small ghost" type="button" data-circuit-intro-close="1" aria-label="Close the Circuit introduction">Close</button></div></div><div class="circuit-intro-body">${circuitIntroHtml()}<div class="screen-actions"><button class="btn primary" type="button" data-circuit-intro-done="1">Go to my White Label Status</button></div></div></div><button class="popup-float-close hidden" type="button" data-float-close="circuit" aria-label="Close the Circuit introduction">✕</button>`;
  popup.classList.remove('hidden');
  circuitIntroIsOpen = true;
  setOverlayOpen('circuit', true);
  bindCircuitIntroActions();
  /* Standard 6: the page-level floating Back hides under this
     overlay, and the intro's own floating Close syncs to the
     card's overflow now that it is laid out. */
  if(floatNavBtn) floatNavBtn.classList.add('hidden');
  syncPopupFloatClose(popup);
  focusEl($('circuitIntroTitle'));
  return { opened: true };
}
function isCircuitIntroOpen(){ return circuitIntroIsOpen; }
function closeCircuitIntro(opts){
  const popup = $('circuitIntroPopup');
  const wasOpen = circuitIntroIsOpen;
  if(popup) popup.classList.add('hidden');
  circuitIntroIsOpen = false;
  setOverlayOpen('circuit', false);
  circuitIntroShownTenant = hubActiveTenant;
  /* Closing records the seen fact when the caller can write and
     the served record does not already carry it. The record is
     fire-and-forget from here: the Status page is already on
     screen underneath, and the write's own reload refreshes the
     served flag for the next entry. */
  const wl = DATA.white_label;
  if(wasOpen && circuitCanAct() && !(wl && wl.intro_seen === true)){
    submitCircuitIntroSeen(null);
  }
  updateFloatNavVisibility();
  if(!opts || opts.restoreFocus !== false) focusEl($('focusTitle'));
  return { closed: wasOpen };
}
function handleCircuitIntroKeydown(event){
  if(event && event.key === 'Escape' && circuitIntroIsOpen){
    if(typeof event.preventDefault === 'function') event.preventDefault();
    closeCircuitIntro();
  }
  if(event && event.key === 'Tab' && circuitIntroIsOpen){
    return trapDialogTab(event, $('circuitIntroPopup'));
  }
  return false;
}
function maybeOpenCircuitIntro(){
  if(circuitIntroIsOpen) return;
  if(!circuitIsOpen()) return;
  const wl = DATA.white_label;
  if(wl.intro_seen === true) return;
  if(circuitIntroShownTenant !== null && circuitIntroShownTenant === hubActiveTenant) return;
  openCircuitIntro();
}

/* Follow-up release (2026-11-20, plan/FOLLOWUP-DESIGN.md): the
   Concierge pop-up chat box, the Help Desk purchase surface, and the
   concierge sessions record.
   - The Concierge button (chat bubble identifier, Hayden's Nov 23
     directive superseding his Nov 20 bow tie directive, which had
     superseded the DEC-0101 identifier) opens an overlay
     dialog. The chat inside it sends through the exact Phase 4
     inquiry contract above; the only addition is the optional
     chatSessionId that groups one popup conversation into one
     session in the record.
   - Focus discipline follows Phase 7: opening moves focus to the
     popup title, closing returns focus to the Concierge button,
     Escape closes, and the Visit Help Desk header button closes the
     popup as it navigates.
   - The purchase surface is configuration-driven and truthful:
     while live charges are disabled its buttons are disabled and it
     says so. No fake checkout, no success state; the only credit
     path stays the Phase 6 signed-webhook issuance.
   - Part B (doc 09, 2026-11-27): configuration may additionally
     enable a TEST posture (purchase.test_mode_enabled), in which
     the option buttons call the backend checkout endpoint for a
     test-mode checkout session and are labeled as test. The shipped
     configuration leaves test mode off, and live charges stay
     disabled in every posture.
   - The sessions record reads GET /api/concierge/sessions, which is
     scoped server-side to the caller's own sessions. A loaded state
     renders only from a real 200 response. */
let conciergePopupOpen = false;
let conciergeChatSessionId = null;
function newChatSessionId(){
  return `hub-chat-${newConciergeKey().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60)}`;
}
function isConciergePopupOpen(){ return conciergePopupOpen; }
function getConciergeChatSessionId(){ return conciergeChatSessionId; }
/* Contact card (RES-0020 application map, Client Hub section,
   2026-12-14): the person surface is a card, not a chart. The
   Concierge opens on the card for the human behind it: name,
   role, and the last touch, with the record behind the tap (the
   card focuses the composer below it). The last touch is the
   newest message timestamp in the loaded concierge thread data
   (the sessions record); when no thread data is loaded, or it
   carries no message timestamp, the line is omitted, never
   invented. In the demo the card carries the demo's own contact
   shape and no last touch; the popup itself still never opens
   in the demo (Standard 7), so the variant exists for the
   surface's completeness and makes no calls. */
function conciergeLastTouchLabel(){
  let latest = null;
  for(const s of (Array.isArray(conciergeSessionsData) ? conciergeSessionsData : [])){
    for(const m of (s && Array.isArray(s.messages) ? s.messages : [])){
      const t = m && m.createdAt ? Date.parse(m.createdAt) : NaN;
      if(Number.isFinite(t) && (latest === null || t > latest)) latest = t;
    }
  }
  return latest === null ? '' : notifDateLabel(new Date(latest).toISOString());
}
function conciergeContactCardHtml(){
  if(hubDemoMode){
    return `<button type="button" class="contact-card" data-concierge-contact-card><span class="contact-card-main"><strong>HaydenWorks Concierge</strong><span class="contact-card-role">Your support team</span></span></button>`;
  }
  const last = conciergeLastTouchLabel();
  return `<button type="button" class="contact-card" data-concierge-contact-card><span class="contact-card-main"><strong>Hayden Loudenback</strong><span class="contact-card-role">Founder, HaydenWorks · your lead</span></span>${last ? `<span class="contact-card-touch">Last touch ${esc(last)}</span>` : ''}</button>`;
}
function conciergePopupBodyHtml(){
  const card = conciergeContactCardHtml();
  const stateName = conciergeInitialState();
  if(stateName === 'missing-config'){
    return card + `<p>Concierge messaging is not configured in this build yet, so no message can be sent from this chat today and no chat success is shown. Booking a Help Desk session is the working route.</p>`;
  }
  if(stateName === 'unauthorized'){
    return card + `<p>Secure access is not active, so the concierge cannot take your message yet. When live access is connected and you are signed in, this chat sends to the shared concierge.</p><p class="concierge-status" id="conciergePopupStatus" data-concierge-state="${conciergeStateName}">${esc(CONCIERGE_STATE_MESSAGES[conciergeStateName] || CONCIERGE_STATE_MESSAGES.unauthorized)}</p>`;
  }
  return card + `<div class="concierge-form"><label class="quiet" for="conciergePopupMessage">Your message</label><textarea id="conciergePopupMessage" rows="4" placeholder="What do you need?"></textarea><label class="concierge-emergency"><input type="checkbox" id="conciergePopupEmergency"> This is an emergency: my business is blocked</label><div class="screen-actions"><button class="btn primary" type="button" id="conciergePopupSendBtn" data-concierge-popup-send="1">Send concierge message</button></div><p class="concierge-status" id="conciergePopupStatus" data-concierge-state="${conciergeStateName}">${esc(CONCIERGE_STATE_MESSAGES[conciergeStateName] || CONCIERGE_STATE_MESSAGES.ready)}</p></div>`;
}
function renderConciergePopupBody(){
  const body = $('conciergePopupBody');
  if(!body) return;
  body.innerHTML = conciergePopupBodyHtml();
  renderConciergeStatus();
  bindConciergePopupActions();
  syncPopupFloatClose($('conciergePopup'));
}
function bindConciergePopupActions(){
  document.querySelectorAll('[data-concierge-popup-send]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { const field = $('conciergePopupMessage'); const emergencyBox = $('conciergePopupEmergency'); submitConciergeInquiry(null, field ? field.value : '', { chatSession: true, emergency: !!(emergencyBox && emergencyBox.checked) }); }); });
  document.querySelectorAll('[data-concierge-close]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { closeConciergePopup(); }); });
  document.querySelectorAll('[data-float-close="concierge"]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { closeConciergePopup(); }); });
  document.querySelectorAll('[data-concierge-helpdesk]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { visitHelpDeskFromConcierge(); }); });
  document.querySelectorAll('[data-concierge-contact-card]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { const field = $('conciergePopupMessage'); if(field && typeof field.focus === 'function') field.focus(); }); });
}
function openConciergePopup(){
  /* Demo mode (Standard 7): the Concierge float is absent in
     demo, so the popup has no opener; this guard keeps it that
     way on every path. */
  if(hubDemoMode) return { opened: false, reason: 'demo' };
  const popup = $('conciergePopup');
  if(!popup) return { opened: false, reason: 'missing-popup' };
  renderConciergePopupBody();
  popup.classList.remove('hidden');
  conciergePopupOpen = true;
  setOverlayOpen('concierge', true);
  /* Visual fix pass (2026-12-02): while the panel is open, the
     floating controls it sits over (the Concierge button, the
     notifications bell, Switch brand) are hidden outright. The
     panel's dim layer let their labels peek through at the corner
     and read as part of the panel; hidden, nothing underneath is
     visible or clickable. closeConciergePopup restores each one
     through the same visibility rules that placed it. */
  const conciergeBtnEl = $('conciergeBtn');
  if(conciergeBtnEl) conciergeBtnEl.classList.add('hidden');
  const notifBtnEl = $('notifBtn');
  if(notifBtnEl) notifBtnEl.classList.add('hidden');
  if(switchBrandBtn) switchBrandBtn.classList.add('hidden');
  if(assetBankBtn) assetBankBtn.classList.add('hidden');
  /* Standard 5: the status panel closes and the cluster hides
     under this overlay too, restored by closeConciergePopup. */
  closeAppStatusPanel();
  const appClusterEl = $('appCluster');
  if(appClusterEl) appClusterEl.classList.add('hidden');
  /* Standard 6: the page-level floating Back hides under this
     overlay too, and the popup's own floating Close syncs to the
     card's overflow now that the overlay is laid out. */
  if(floatNavBtn) floatNavBtn.classList.add('hidden');
  syncPopupFloatClose(popup);
  focusEl($('conciergePopupTitle'));
  return { opened: true };
}
function closeConciergePopup(options){
  const popup = $('conciergePopup');
  if(popup) popup.classList.add('hidden');
  const wasOpen = conciergePopupOpen;
  conciergePopupOpen = false;
  setOverlayOpen('concierge', false);
  conciergeChatSessionId = null;
  /* Restore the floating controls the open panel hid, each through
     its own visibility rule for the scene now showing. */
  updateConciergeVisibility(activeSceneId());
  updateNotifVisibility(activeSceneId());
  updateSwitchBrandVisibility();
  updateAssetBankVisibility();
  updateAppClusterVisibility(activeSceneId());
  updateFloatNavVisibility();
  if(wasOpen && !(options && options.restoreFocus === false)) focusEl($('conciergeBtn'));
  return { closed: wasOpen };
}
/* Dialog focus trap (RES-0001 Phase 1, 2026-12-12): Tab and
   Shift+Tab cycle inside an open dialog instead of escaping to
   the page behind it. The cycle is the dialog's focusable
   controls in document order, the dialog title included (it is
   the landing focus on open). Hidden and disabled controls are
   skipped. Hosts without a real focus model (test stubs) simply
   skip the move. */
function dialogFocusable(container){
  if(!container || typeof container.querySelectorAll !== 'function') return [];
  const nodes = container.querySelectorAll('a[href], button, input, select, textarea, [tabindex]');
  const out = [];
  if(nodes && typeof nodes.forEach === 'function'){
    nodes.forEach(el => {
      if(!el || el.disabled) return;
      if(el.classList && el.classList.contains('hidden')) return;
      const ti = typeof el.getAttribute === 'function' ? el.getAttribute('tabindex') : null;
      if(ti !== null && Number(ti) < -1) return;
      out.push(el);
    });
  }
  return out;
}
function trapDialogTab(event, container){
  if(!event || event.key !== 'Tab' || !container) return false;
  const items = dialogFocusable(container);
  if(!items.length) return true;
  const active = typeof document !== 'undefined' ? document.activeElement : null;
  const idx = items.indexOf(active);
  let next;
  if(event.shiftKey) next = idx <= 0 ? items[items.length - 1] : items[idx - 1];
  else next = (idx < 0 || idx === items.length - 1) ? items[0] : items[idx + 1];
  if(typeof event.preventDefault === 'function') event.preventDefault();
  focusEl(next);
  return true;
}
function handleConciergePopupKeydown(event){
  if(event && event.key === 'Escape' && conciergePopupOpen){
    closeConciergePopup();
    return true;
  }
  if(event && event.key === 'Tab' && conciergePopupOpen){
    return trapDialogTab(event, $('conciergePopup'));
  }
  return false;
}
function visitHelpDeskFromConcierge(){
  closeConciergePopup({ restoreFocus: false });
  if(activeSceneId() === 'scene-focus' && $('focusTitle') && $('focusTitle').textContent === 'Help Desk'){
    setStatus('Help Desk is already open.');
    return { navigated: false, alreadyOpen: true };
  }
  renderFocus('helpdesk', activeSceneId());
  setStatus('Opening Help Desk from Concierge.');
  return { navigated: true };
}

/* App Status + Report cluster (Standard 5, Hayden, 2026-12-08;
   the HWHQ reference pattern): a fixed bottom-right cluster on
   EVERY screen, the login and Hello screens included. The App
   Status button carries the status dot (green operational, amber
   updating, red issue, gray unknown) and opens the status panel
   anchored above the cluster; the Report button carries a bug
   icon and opens the report form in the shared popup machinery
   (the Concierge popup's overlay idiom). The panel closes on its
   Close button, Escape, an outside click, and any screen change
   (showScene). The status read is PUBLIC (GET /api/app-status,
   no token), so the dot and panel work signed out; a 503 or any
   failure renders the honest "Status unavailable right now". The
   report form files POST /api/app-reports: the kind is a
   DROPDOWN (Standard 2), the email field shows only when signed
   out (a signed-in report already carries the account, stamped
   server-side from the token), and the app key is stamped by the
   server, never sent. Tokens live in page memory only, so the
   login-screen path is the anonymous path by design. Nothing
   here links out anywhere; there are no Notion links. */
let appStatusData = null;
let appStatusOpen = false;
let appExplainOpen = false;
let appReportOpen = false;
const APP_STATUS_HEADLINES = {
  operational: 'Client Hub is operational',
  updating: 'Client Hub is being updated',
  issue: 'Client Hub has an issue right now'
};
const APP_REPORT_BUG_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.2 3.5 11.4 6.6M14.8 3.5l-2.2 3.1"/><path d="M12 6.5a5.6 5.6 0 0 1 5.6 5.6v2.4a5.6 5.6 0 0 1-11.2 0v-2.4A5.6 5.6 0 0 1 12 6.5Z"/><path d="M12 6.5v14"/><path d="M6.6 11.5H3M6.9 15.8 3.6 17.6M17.4 11.5H21M17.1 15.8l3.3 1.8"/></svg>';
function appStatusWhen(iso){
  if(!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}
function appStatusPanelHtml(){
  const head = `<div class="concierge-popup-head"><h2 id="appStatusTitle" tabindex="-1">App Status</h2><div class="concierge-popup-actions"><button class="btn small ghost" type="button" data-app-status-close="1" aria-label="Close app status">Close</button></div></div>`;
  const s = appStatusData;
  if(!s) return `${head}<p class="concierge-status">Loading.</p>`;
  if(s.error) return `${head}<p class="concierge-status">Status unavailable right now</p>`;
  const headline = s.headline || APP_STATUS_HEADLINES[s.state] || 'App Status';
  const lastWhat = s.last_change_what || 'No update recorded yet';
  const lastWhen = appStatusWhen(s.last_change_at);
  const nextWhat = s.next_change_what;
  const nextWhen = appStatusWhen(s.next_change_at);
  const nextLine = nextWhat ? `${esc(nextWhat)}${nextWhen ? ` · ${esc(nextWhen)}` : ' · date to be announced'}` : 'Nothing scheduled yet';
  return `${head}<p class="app-status-headline">${esc(headline)}</p><div class="app-status-rows"><div class="app-status-row"><span class="app-status-key">Last update</span><span class="app-status-value">${esc(lastWhat)}${lastWhen ? ` · ${esc(lastWhen)}` : ''}</span></div><div class="app-status-row"><span class="app-status-key">Next update</span><span class="app-status-value">${nextLine}</span></div></div>`;
}
function renderAppCluster(){
  const dot = $('appStatusDot');
  if(dot){
    const state = appStatusData && !appStatusData.error ? appStatusData.state : null;
    dot.className = `app-dot${state && APP_STATUS_HEADLINES[state] ? ` ${state}` : ''}`;
  }
  const btn = $('appStatusBtn');
  if(btn) btn.setAttribute('aria-expanded', String(appStatusOpen));
  const panel = $('appStatusPanel');
  if(panel){
    panel.classList.toggle('hidden', !appStatusOpen);
    if(appStatusOpen){
      panel.innerHTML = appStatusPanelHtml();
      document.querySelectorAll('[data-app-status-close]').forEach(b => { if(b.dataset.hubBound) return; b.dataset.hubBound = '1'; b.addEventListener('click', () => { closeAppStatusPanel(); focusEl($('appStatusBtn')); }); });
    }
  }
  setOverlayOpen('appstatus', appStatusOpen);
  setOverlayOpen('explainer', appExplainOpen);
  const explainBtn = $('appExplainBtn');
  if(explainBtn) explainBtn.setAttribute('aria-expanded', String(appExplainOpen));
  const explainPanel = $('appExplainPanel');
  if(explainPanel){
    explainPanel.classList.toggle('hidden', !appExplainOpen);
    if(appExplainOpen){
      explainPanel.innerHTML = appExplainPanelHtml();
      document.querySelectorAll('[data-app-explain-close]').forEach(b => { if(b.dataset.hubBound) return; b.dataset.hubBound = '1'; b.addEventListener('click', () => { closeAppExplainPanel(); focusEl($('appExplainBtn')); }); });
    }
  }
}
function updateAppClusterVisibility(sceneId){
  const cluster = $('appCluster');
  if(!cluster) return;
  /* The cluster itself never hides (Standard 5: every screen,
     login included); only its stack position changes: on the hub
     screens it takes the corner BELOW the Concierge button
     (placement ruling, 2026-12-09: the Concierge sits on top,
     always), carrying the below class so the status panel
     anchors above the whole stack; everywhere else it takes
     the corner itself and the panel anchors above its row.
     The Concierge button and the notifications bell render only
     on those hub scenes, so their CSS offsets shift up by the
     cluster's height plus a gap and the bell keeps its existing
     offset above the Concierge. While a popup overlay is open,
     the popup's opener hides it outright and its closer restores
     it through here. */
  if(appReportOpen || conciergePopupOpen){ cluster.classList.add('hidden'); return; }
  cluster.classList.remove('hidden');
  const id = sceneId || activeSceneId();
  cluster.classList.toggle('below', id === 'scene-menu' || id === 'scene-focus');
}
async function loadAppStatus(fetchFn){
  /* Demo mode (Standard 7): App Status stays readable, but the
     demo makes no API calls at all, the status endpoint
     included, so the panel reads a canned operational record
     labeled as illustrative. The Report control stays visible
     and its submit answers with the demo notice (submitAppReport). */
  if(hubDemoMode){
    appStatusData = { state: 'operational', headline: 'Client Hub is operational', last_change_what: 'Demo mode: this status panel is illustrative', last_change_at: null, next_change_what: null, next_change_at: null };
    renderAppCluster();
    return appStatusData;
  }
  const cfg = authConfig();
  const doFetch = fetchFn || (typeof window !== 'undefined' ? window.fetch : null);
  if(!cfg || !cfg.client_hub_api_base || !doFetch){ appStatusData = { error: true }; renderAppCluster(); return appStatusData; }
  try{
    const res = await doFetch(`${cfg.client_hub_api_base}/api/app-status`);
    if(res.status === 200){ appStatusData = await res.json(); }
    else { appStatusData = { error: true }; }
  }catch(e){ appStatusData = { error: true }; }
  renderAppCluster();
  return appStatusData;
}
function toggleAppStatusPanel(){
  appStatusOpen = !appStatusOpen;
  if(appStatusOpen) appExplainOpen = false;
  renderAppCluster();
  if(appStatusOpen) loadAppStatus();
}
/* "What am I looking at?" explainer (fleet GUI ruling 2026-12-15):
   the shell carried no explainer widget before this ruling, so
   this is the lane's minimal standard form, flagged for Hayden's
   correction. A "?" button sits in the App cluster row (Standard
   5 cluster: every screen, login and demo included, mobile and
   desktop), and its panel names the current screen and shows that
   screen's existing descriptive copy, read live from the shell's
   own headings and subtitles at open time. No new explanatory
   prose is written for any screen: a focus screen shows its
   title and its subtitle, the hub home shows its package title
   and its client message line, the sign-in and picker screens
   show their card heading and subtitle, and the intro shows its
   greeting and its sub-line. Where a screen carries no
   descriptive copy, the panel shows its title only. The panel
   shares the status panel's anchoring and the cluster's
   close-on-navigation discipline; the two panels never open at
   once. */
function explainerContent(){
  const id = activeSceneId();
  if(id === 'scene-focus'){
    const t = $('focusTitle'), s = $('focusSubtitle');
    return { title: t && t.textContent.trim() ? t.textContent.trim() : 'This screen', desc: s ? s.textContent.trim() : '' };
  }
  if(id === 'scene-menu'){
    const t = $('packageTitle'), s = $('clientMessage');
    return { title: t && t.textContent.trim() ? t.textContent.trim() : 'Your hub', desc: s ? s.textContent.trim() : '' };
  }
  if(id === 'scene-access'){
    const h = typeof document.querySelector === 'function' ? document.querySelector('#scene-access .access-card h1') : null;
    const p = typeof document.querySelector === 'function' ? document.querySelector('#scene-access .access-card .subtitle') : null;
    return { title: h && h.textContent.trim() ? h.textContent.trim() : 'Login', desc: p ? p.textContent.trim() : '' };
  }
  const h = typeof document.querySelector === 'function' ? document.querySelector('#scene-hello .hello') : null;
  const sub = typeof document.querySelector === 'function' ? document.querySelector('#scene-hello .hello-sub') : null;
  return { title: h && h.textContent.trim() ? h.textContent.trim() : 'Hello.', desc: sub ? sub.textContent.trim() : '' };
}
function appExplainPanelHtml(){
  const c = explainerContent();
  const head = `<div class="concierge-popup-head"><span class="kicker">What am I looking at?</span><div class="concierge-popup-actions"><button class="btn small ghost" type="button" data-app-explain-close="1" aria-label="Close explainer">Close</button></div></div>`;
  return `${head}<h2 class="app-explain-title">${esc(c.title)}</h2>${c.desc ? `<p class="app-explain-desc">${esc(c.desc)}</p>` : ''}`;
}
function toggleAppExplainPanel(){
  appExplainOpen = !appExplainOpen;
  if(appExplainOpen) appStatusOpen = false;
  renderAppCluster();
}
function isAppExplainOpen(){ return appExplainOpen; }
function closeAppExplainPanel(){
  if(!appExplainOpen) return;
  appExplainOpen = false;
  renderAppCluster();
}
function closeAppStatusPanel(){
  if(!appStatusOpen) return;
  appStatusOpen = false;
  renderAppCluster();
}
function handleAppClusterKeydown(event){
  if(event && event.key === 'Tab' && appReportOpen){
    return trapDialogTab(event, $('appReportPopup'));
  }
  if(!event || event.key !== 'Escape') return false;
  if(appReportOpen){ closeAppReportPopup(); return true; }
  if(appExplainOpen){ closeAppExplainPanel(); focusEl($('appExplainBtn')); return true; }
  if(appStatusOpen){ closeAppStatusPanel(); focusEl($('appStatusBtn')); return true; }
  return false;
}
function handleAppClusterDocumentClick(event){
  if(!appStatusOpen && !appExplainOpen) return;
  const cluster = $('appCluster');
  if(cluster && event && event.target && typeof cluster.contains === 'function' && cluster.contains(event.target)) return;
  closeAppStatusPanel();
  closeAppExplainPanel();
}
function appReportBodyHtml(){
  const signedOut = !hubSessionToken;
  return `<div class="concierge-form"><label class="quiet" for="appReportKind">Type</label><select id="appReportKind" class="app-report-select" aria-label="Report type"><option value="issue">Issue</option><option value="suggestion">Suggestion</option></select><label class="quiet" for="appReportBody">Details</label><textarea id="appReportBody" rows="4" placeholder="What happened, or what would help?"></textarea>${signedOut ? `<label class="quiet" for="appReportEmail">Your email, so we can follow up</label><input type="email" id="appReportEmail" class="app-report-input" autocomplete="email">` : ''}<div class="screen-actions"><button class="btn primary" type="button" data-app-report-send="1">Send report</button></div><p class="concierge-status" id="appReportStatus"></p></div>`;
}
function renderAppReportBody(){
  const body = $('appReportPopupBody');
  if(!body) return;
  body.innerHTML = appReportBodyHtml();
  bindAppReportPopupActions();
  syncPopupFloatClose($('appReportPopup'));
}
function bindAppReportPopupActions(){
  document.querySelectorAll('[data-app-report-send]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { submitAppReport(null); }); });
  document.querySelectorAll('[data-app-report-close]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { closeAppReportPopup(); }); });
  document.querySelectorAll('[data-float-close="report"]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { closeAppReportPopup(); }); });
}
function openAppReport(){
  closeAppStatusPanel();
  closeAppExplainPanel();
  const popup = $('appReportPopup');
  if(!popup) return { opened: false, reason: 'missing-popup' };
  renderAppReportBody();
  popup.classList.remove('hidden');
  appReportOpen = true;
  setOverlayOpen('report', true);
  /* Same overlay discipline as the Concierge popup: the floating
     controls under the dim layer hide outright while it is open,
     the cluster included, and closeAppReportPopup restores each
     through its own visibility rule. */
  const conciergeBtnEl = $('conciergeBtn');
  if(conciergeBtnEl) conciergeBtnEl.classList.add('hidden');
  const notifBtnEl = $('notifBtn');
  if(notifBtnEl) notifBtnEl.classList.add('hidden');
  if(switchBrandBtn) switchBrandBtn.classList.add('hidden');
  if(assetBankBtn) assetBankBtn.classList.add('hidden');
  const appClusterEl = $('appCluster');
  if(appClusterEl) appClusterEl.classList.add('hidden');
  /* Standard 6: same overlay discipline as the Concierge popup. */
  if(floatNavBtn) floatNavBtn.classList.add('hidden');
  syncPopupFloatClose(popup);
  focusEl($('appReportTitle'));
  return { opened: true };
}
function closeAppReportPopup(options){
  const popup = $('appReportPopup');
  if(popup) popup.classList.add('hidden');
  const wasOpen = appReportOpen;
  appReportOpen = false;
  setOverlayOpen('report', false);
  updateConciergeVisibility(activeSceneId());
  updateNotifVisibility(activeSceneId());
  updateSwitchBrandVisibility();
  updateAssetBankVisibility();
  updateAppClusterVisibility(activeSceneId());
  updateFloatNavVisibility();
  if(wasOpen && !(options && options.restoreFocus === false)) focusEl($('appReportBtn'));
  return { closed: wasOpen };
}
async function submitAppReport(fetchFn){
  /* Demo mode (Standard 7): the Report form opens and reads in
     the demo, but its submit is a contact action: inert, with
     the demo notice. (HWHQ's demo keeps its Report as a live
     path; the Client Hub demo makes no API calls at all, so the
     notice is this surface's form of the same gate.) */
  if(hubDemoMode){ demoNotice(DEMO_CONTACT_NOTICE); return 'demo'; }
  const statusEl = $('appReportStatus');
  const bodyEl = $('appReportBody');
  const text = bodyEl ? bodyEl.value.trim() : '';
  if(!text){ if(statusEl) statusEl.textContent = 'Please add a few details first.'; focusEl(bodyEl); return 'empty'; }
  const cfg = authConfig();
  if(!cfg || !cfg.client_hub_api_base){ if(statusEl) statusEl.textContent = 'Report sending is not configured in this build yet.'; return 'missing-config'; }
  const doFetch = fetchFn || (typeof window !== 'undefined' ? window.fetch : null);
  if(!doFetch){ if(statusEl) statusEl.textContent = 'We could not send that. Please try again.'; return 'failure'; }
  const kindEl = $('appReportKind');
  const payload = { kind: kindEl ? kindEl.value : 'issue', body: text };
  const emailEl = $('appReportEmail');
  if(emailEl && emailEl.value.trim()) payload.contact_email = emailEl.value.trim();
  const headers = { 'Content-Type': 'application/json' };
  if(hubSessionToken) headers.Authorization = `Bearer ${hubSessionToken}`;
  if(statusEl) statusEl.textContent = 'Sending...';
  try{
    const res = await doFetch(`${cfg.client_hub_api_base}/api/app-reports`, { method: 'POST', headers, body: JSON.stringify(payload) });
    if(res.status === 201){
      const body = $('appReportPopupBody');
      if(body) body.innerHTML = '<p class="app-report-success">Thanks, this went straight to the Client Hub team.</p>';
      syncPopupFloatClose($('appReportPopup'));
      return 'sent';
    }
    let errBody = {};
    try{ errBody = await res.json(); }catch(e){ errBody = {}; }
    if(statusEl){
      statusEl.textContent = errBody && errBody.error === 'body_too_long'
        ? 'That is too long. Please trim it to 2000 characters or fewer.'
        : errBody && errBody.error === 'invalid_contact_email'
          ? 'That email does not look right. Check it and try again.'
          : 'We could not send that. Please try again.';
    }
    return 'failure';
  }catch(e){
    if(statusEl) statusEl.textContent = 'We could not send that. Please try again.';
    return 'failure';
  }
}

/* Purchase surface (follow-up design section 3). State is a pure
   function of configuration: shipped configuration is
   not-available; enabling billing later is configuration (the live
   flags plus a checkout URL), not a rebuild. */
function purchaseConfig(root){
  const cfg = root || CONFIG;
  return (cfg.helpdesk && cfg.helpdesk.purchase) || {};
}
function purchaseControlState(root){
  const cfg = root || CONFIG;
  const hd = cfg.helpdesk || {};
  const purchase = purchaseConfig(cfg);
  const enabled = cfg.live_billing_controls_enabled === true && hd.live_charges_enabled === true && purchase.live_charges_enabled === true;
  if(enabled){
    if(!purchase.checkout_url) return { state: 'missing-config', enabled: false, checkoutUrl: null };
    return { state: 'ready', enabled: true, checkoutUrl: purchase.checkout_url };
  }
  /* Part B test posture (doc 09): with test_mode_enabled set in
     configuration and the Hub API connected, the purchase control
     talks to the backend checkout endpoint (POST
     /api/billing/checkout), which creates a TEST-mode
     session. No live flag is involved, liveChargesEnabled stays
     false everywhere, and no real charge is possible in this
     state; the shipped configuration leaves test mode off. */
  if(purchase.test_mode_enabled === true){
    const apiBase = cfg.auth && cfg.auth.client_hub_api_base;
    if(!apiBase) return { state: 'missing-config', enabled: false, checkoutUrl: null };
    return { state: 'test-ready', enabled: true, testMode: true, checkoutUrl: null };
  }
  return { state: 'not-available', enabled: false, checkoutUrl: null };
}
function formatPrice(cents){
  if(cents == null || !Number.isFinite(Number(cents))) return '';
  const dollars = Number(cents) / 100;
  return Number.isInteger(dollars) ? `$${dollars}` : `$${dollars.toFixed(2)}`;
}
function purchaseOptionsHtml(){
  const purchase = purchaseConfig();
  const options = Array.isArray(purchase.options) ? purchase.options : [];
  const st = purchaseControlState();
  const note = st.state === 'ready'
    ? 'Checkout opens on the next page. Credits are added only after payment is confirmed, never by the checkout page itself.'
    : st.state === 'test-ready'
      ? 'Test mode: these buttons open a test checkout through your Hub. No real charge is possible, and credits are added only after the test payment is confirmed.'
      : st.state === 'missing-config'
        ? 'Purchases are not available yet: checkout is not configured for this build.'
        : 'Purchases are not available yet. Live billing has not been turned on, so no charge can be made from this page.';
  if(!options.length) return `<p class="quiet" data-purchase-note="1">${note}</p>`;
  const rows = options.map(o => `<div class="hd-purchase-row"><span>${esc(o.label || o.id || 'Credits')}</span><span>${esc(formatPrice(o.price_cents))}</span><button class="btn small ${st.enabled ? 'primary' : 'ghost'}" type="button" data-purchase-option="${esc(o.id || '')}"${st.enabled ? '' : ' disabled'}>${st.testMode ? 'Buy (test)' : 'Buy'}</button></div>`).join('');
  return `${rows}<p class="quiet" data-purchase-note="1">${note}</p>`;
}
/* The configuration option ids name the doc 09 checkout skus the
   checkout endpoint accepts. An option with no sku mapping can
   never start a checkout. */
const PURCHASE_OPTION_SKUS = { 'pack-5': 'pack5', 'pack-10': 'pack10', 'pack-25': 'pack25', 'subscription': 'sub' };
function purchaseSkuForOption(optionId){
  return PURCHASE_OPTION_SKUS[optionId] || null;
}
/* Part B test checkout: ask the Hub backend to create a
   TEST-mode Checkout Session for the signed-in tenant, then open
   the hosted URL it returns. This records nothing and grants
   nothing locally: credits can only ever arrive through the
   signed webhook after the test payment confirms. Any failure
   lands on a truthful not-available message; no charge is ever
   claimed or implied. */
async function startTestCheckout(optionId, fetchFn){
  const st = purchaseControlState();
  if(st.state !== 'test-ready') return st;
  const sku = purchaseSkuForOption(optionId);
  if(!sku){
    setStatus('That purchase option is not available. No charge was made.');
    return { state: 'test-unavailable' };
  }
  if(!hubSessionToken){
    setStatus('Sign in before starting a test checkout. No charge was made.');
    return { state: 'unauthorized' };
  }
  const doFetch = fetchFn || (typeof window !== 'undefined' ? window.fetch : null);
  if(!doFetch){
    setStatus('Test checkout is not available yet. No charge was made.');
    return { state: 'test-unavailable' };
  }
  try{
    const cfg = authConfig();
    const res = await doFetch(`${cfg.client_hub_api_base}/api/billing/checkout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${hubSessionToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ tenant: activeTenantSlug(), sku })
    });
    if(res.status !== 200) throw new Error('checkout failed');
    const body = await res.json();
    if(!body || typeof body.url !== 'string' || !body.url) throw new Error('checkout failed');
    if(typeof window !== 'undefined' && typeof window.open === 'function'){
      window.open(body.url, '_blank', 'noopener');
    }
    return { state: 'test-checkout', checkoutUrl: body.url, sessionId: body.sessionId || null };
  }catch(e){
    setStatus('Test checkout is not available yet. No charge was made.');
    return { state: 'test-unavailable' };
  }
}
function purchaseOptionClick(optionId){
  /* Demo mode (Standard 7): purchases are outbound actions;
     inert, with the demo notice. (The shipped configuration
     keeps the control disabled anyway; the gate holds if that
     ever changes.) */
  if(hubDemoMode){ demoNotice(DEMO_CONTACT_NOTICE); return null; }
  const st = purchaseControlState();
  if(st.state === 'test-ready'){
    return startTestCheckout(optionId);
  }
  if(st.state !== 'ready'){
    setStatus('Purchases are not available yet. No charge can be made from this page.');
    return st;
  }
  if(typeof window !== 'undefined' && typeof window.open === 'function'){
    window.open(st.checkoutUrl, '_blank', 'noopener');
  }
  return st;
}

/* Concierge sessions record (follow-up design sections 5 to 7). */
let conciergeSessionsStateName = 'unauthorized';
let conciergeSessionsData = null;
let conciergeSessionSelectedId = null;
let conciergeSessionsPending = false;
const CONCIERGE_SESSIONS_STATE_MESSAGES = {
  'missing-config': 'Concierge sessions are not configured in this build yet.',
  'unauthorized': 'Secure access is not active, so your concierge sessions cannot load yet. When live access is connected and you are signed in, your session record shows here.',
  'ready': 'Your concierge sessions can load now.',
  'pending': 'Loading your concierge sessions.',
  'loaded': 'Your concierge sessions are loaded.',
  'failure': 'Your concierge sessions could not be loaded. The concierge service may not be connected in this build yet.'
};
const CONCIERGE_OUTCOME_LABELS = { open: 'Open', answered: 'Answered', escalated: 'Escalated', closed: 'Closed' };
function conciergeSessionsInitialState(){
  if(!helpdeskContractPresent()) return 'missing-config';
  if(hubDemoMode) return 'ready';
  if(!hubSessionToken) return 'unauthorized';
  return 'ready';
}
function getConciergeSessionsState(){ return conciergeSessionsStateName; }
function getConciergeSessions(){ return conciergeSessionsData; }
function renderConciergeSessionsStatus(){
  const el = document.querySelector('[data-concierge-sessions-status]');
  if(el){
    el.dataset.conciergeSessionsState = conciergeSessionsStateName;
    el.textContent = CONCIERGE_SESSIONS_STATE_MESSAGES[conciergeSessionsStateName] || CONCIERGE_SESSIONS_STATE_MESSAGES.ready;
  }
}
function setConciergeSessionsState(name){
  conciergeSessionsStateName = name;
  renderConciergeSessionsStatus();
}
async function loadConciergeSessions(fetchFn){
  if(!helpdeskContractPresent()){ setConciergeSessionsState('missing-config'); return conciergeSessionsStateName; }
  /* Demo mode (Standard 7): the sessions record is the in-memory
     demo seed. No token, no request. */
  if(hubDemoMode){
    conciergeSessionsData = demoConciergeSessions();
    setConciergeSessionsState('loaded');
    renderConciergeSessionsList();
    return conciergeSessionsStateName;
  }
  if(!hubSessionToken){ setConciergeSessionsState('unauthorized'); return conciergeSessionsStateName; }
  if(conciergeSessionsPending) return conciergeSessionsStateName;
  const doFetch = fetchFn || (typeof window !== 'undefined' ? window.fetch : null);
  if(!doFetch){ setConciergeSessionsState('failure'); return conciergeSessionsStateName; }
  conciergeSessionsPending = true;
  setConciergeSessionsState('pending');
  let outcome = 'failure';
  try{
    const cfg = authConfig();
    const slug = encodeURIComponent(activeTenantSlug());
    const res = await doFetch(`${cfg.client_hub_api_base}/api/concierge/sessions?tenant=${slug}`, { headers: { Authorization: `Bearer ${hubSessionToken}` } });
    if(res.status === 401 || res.status === 403){
      outcome = 'unauthorized';
    } else if(res.status === 200){
      const body = await res.json();
      conciergeSessionsData = Array.isArray(body.sessions) ? body.sessions : [];
      outcome = 'loaded';
    }
  }catch(e){
    outcome = 'failure';
  }
  conciergeSessionsPending = false;
  setConciergeSessionsState(outcome);
  renderConciergeSessionsList();
  return conciergeSessionsStateName;
}
function renderConciergeSessionsList(){
  const box = document.querySelector('[data-concierge-sessions-list]');
  if(!box) return;
  if(!Array.isArray(conciergeSessionsData)){ box.innerHTML = ''; return; }
  if(!conciergeSessionsData.length){
    box.innerHTML = '<p class="quiet">No concierge sessions yet. Messages you send to the concierge appear here.</p>';
    return;
  }
  box.innerHTML = conciergeSessionsData.map(sd => {
    const count = sd.messageCount != null ? sd.messageCount : (Array.isArray(sd.messages) ? sd.messages.length : 0);
    return `<button class="hd-session-row" type="button" data-concierge-session="${esc(sd.id)}"><strong>${esc(String(sd.startedAt || '').slice(0, 10))}</strong><span>${count} message${count === 1 ? '' : 's'}</span><span>${esc(CONCIERGE_OUTCOME_LABELS[sd.outcome] || 'Open')}</span></button>`;
  }).join('');
  bindConciergeSessionButtons();
}
function bindConciergeSessionButtons(){
  document.querySelectorAll('[data-concierge-session]').forEach(btn => { if(btn.dataset.hubBound) return; btn.dataset.hubBound = '1'; btn.addEventListener('click', () => { selectConciergeSession(btn.dataset.conciergeSession); }); });
}
function selectConciergeSession(id){
  const found = (conciergeSessionsData || []).find(sd => sd.id === id) || null;
  conciergeSessionSelectedId = found ? found.id : null;
  renderConciergeSessionDetail();
  return found;
}
function renderConciergeSessionDetail(){
  const box = document.querySelector('[data-concierge-session-detail]');
  if(!box) return;
  const session = (conciergeSessionsData || []).find(sd => sd.id === conciergeSessionSelectedId) || null;
  if(!session){ box.innerHTML = ''; return; }
  const lines = (session.messages || []).map(m => `<div class="hd-transcript-line"><span>${esc(String(m.createdAt || '').slice(0, 16).replace('T', ' '))}</span><p>${esc(m.message || '')}</p></div>`).join('');
  let resolutionHtml;
  if(session.resolution){
    const r0 = session.resolution;
    resolutionHtml = `<div class="hd-resolution"><h4>Resolution: ${esc(CONCIERGE_OUTCOME_LABELS[r0.outcome] || r0.outcome || '')}</h4><p>${esc(r0.resolutionText || '')}</p><p class="quiet">Resolved by ${esc(r0.resolvedBy || 'HaydenWorks')} on ${esc(String(r0.resolvedAt || '').slice(0, 10))}.</p></div>`;
  } else {
    resolutionHtml = '<p class="quiet">No resolution recorded yet. This session is still open.</p>';
  }
  box.innerHTML = `<div class="hd-session-detail"><h4>Session from ${esc(String(session.startedAt || '').slice(0, 10))}</h4>${lines}${resolutionHtml}</div>`;
}

/* Phase 5 (Scope G): Help Desk credit surfaces.
   Loads the derived balance and history from the Help Desk contract
   implemented in repo/server/client-hub/ (GET /api/helpdesk/balance
   and /api/helpdesk/history on CONFIG.auth.client_hub_api_base) and
   renders them on the Help Desk screen. Rules it cannot break:
   - Shadow truthfulness: the balance is whatever the backend derived
     from the credit ledger (never typed in, never computed locally).
     UI cleanup (2026-11-29): the Shadow banner and the disabled Buy
     credits control are gone from the card; one quiet line states
     that balances are records only, and the purchase section renders
     only when purchaseControlState() reports it enabled.
   - A loaded state is rendered ONLY from real 200 responses. No
     token, no request: a load attempt without the Phase 3 in-memory
     token ends in the unauthorized state.
   - Premium renders as its own block with its label, the remaining
     credits in the current monthly allowance, and the reset rule,
     separate from purchased, subscription, and granted balances. */
let helpdeskStateName = 'unauthorized';
let helpdeskBalanceData = null;
let helpdeskHistoryData = null;
/* The tenant the loaded Help Desk record (balance, history,
   bookings, flow) belongs to (live fix, 2026-12-10). Set by every
   successful loadHelpDesk / loadHelpDeskBookings; entering a
   different tenant clears the record wholesale
   (resetHelpDeskState), so one tenant's credits, sessions, or
   flow can never render under another tenant's name. */
let helpdeskDataTenant = null;
let helpdeskPending = false;
const HELPDESK_STATE_MESSAGES = {
  'missing-config': 'Credit balances are not configured in this build yet.',
  'unauthorized': 'Secure access is not active, so your credit record cannot load yet. When live access is connected and you are signed in, your balance and history show here.',
  'ready': 'Your credit record can load now.',
  'pending': 'Loading your credit record.',
  'loaded': 'Credit record loaded. Balances are derived from the credit ledger, never typed in.',
  'failure': 'Your credit record could not be loaded. The Help Desk service may not be connected in this build yet.',
  'payment-pending': 'Payment confirmation is pending. Credits are added only after the payment is confirmed, never by this page returning from checkout. Use Check credit balance to see the confirmed record.'
};
/* Phase 6 (Scope H): the checkout return path, deliberately
   powerless. A browser return from checkout is never authority to
   issue credits: it records nothing, grants nothing, and does not
   refresh optimistically. It only selects the payment-pending
   state above when the address carries the checkout=return
   marker, so a returning buyer sees a truthful pending message
   while the confirmed record catches up through the webhook. (The
   disabled Buy credits control this comment once described was
   removed in the 2026-11-29 UI cleanup; purchases render only when
   purchaseControlState() enables them.) */
function checkoutReturnState(search){
  if(typeof search !== 'string' || !search) return null;
  const q = search.charAt(0) === '?' ? search.slice(1) : search;
  if(!q) return null;
  const pairs = q.split('&');
  for(const pair of pairs){
    const eq = pair.indexOf('=');
    const k = eq < 0 ? pair : pair.slice(0, eq);
    const v = eq < 0 ? '' : pair.slice(eq + 1);
    if(k === 'checkout' && v === 'return') return 'payment-pending';
  }
  return null;
}
function currentCheckoutSearch(){
  try{ return (typeof window !== 'undefined' && window.location && window.location.search) || ''; }catch(e){ return ''; }
}
function applyCheckoutReturn(search){
  const stateName = checkoutReturnState(typeof search === 'string' ? search : currentCheckoutSearch());
  if(stateName) setHelpDeskState(stateName);
  return stateName;
}
function helpdeskContractPresent(){
  const cfg = authConfig();
  return Boolean(cfg && cfg.client_hub_api_base && CONFIG.helpdesk);
}
function helpdeskInitialState(){
  if(!helpdeskContractPresent()) return 'missing-config';
  /* Demo mode (Standard 7): the demo's credit record is the
     in-memory seed, already loaded; the card opens on it. */
  if(hubDemoMode) return 'loaded';
  if(!hubSessionToken) return 'unauthorized';
  return 'ready';
}
/* Balance freshness (HD-GUI-20261212-001 Change 3, 2026-12-12):
   the moment the balance on screen was read, and whether a
   reserve or release is in flight. The Your credits card and
   booking step 2 both render them, so the two surfaces never
   disagree silently. */
let helpdeskBalanceAsOf = null;
let helpdeskActPending = false;
function getHelpDeskBalanceAsOf(){ return helpdeskBalanceAsOf; }
function getHelpDeskActPending(){ return helpdeskActPending; }
function helpdeskAsOfLabel(){
  if(!helpdeskBalanceAsOf) return '';
  const d = new Date(helpdeskBalanceAsOf);
  if(Number.isNaN(d.getTime())) return '';
  return `Balance as of ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
}
function helpdeskFreshnessHtml(){
  const bits = [];
  const asof = helpdeskAsOfLabel();
  if(asof) bits.push(`<p class="hd-asof">${esc(asof)}</p>`);
  if(helpdeskActPending || helpdeskPending) bits.push('<p class="hd-pending">Update pending…</p>');
  return bits.join('');
}
function getHelpDeskState(){ return helpdeskStateName; }
function getHelpDeskBalance(){ return helpdeskBalanceData; }
function getHelpDeskHistory(){ return helpdeskHistoryData; }
function serviceMonthLabel(ym){
  const names = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const m = /^(\d{4})-(\d{2})$/.exec(String(ym || ''));
  if(!m) return 'this service month';
  return `${names[Number(m[2]) - 1] || ''} ${m[1]}`.trim();
}
function renderHelpDeskBuckets(balance){
  if(!balance || !balance.buckets) return '<p class="quiet">No balance loaded yet. Use Check credit balance to see your credits.</p>';
  const b = balance.buckets;
  const prem = b.premium || {};
  /* The Premium block renders only for a tenant Premium is
     assigned to (DEC-0142: the balance payload carries the
     assignment as buckets.premium.assigned). An unassigned
     tenant's payload still carries the bucket at zero, and
     rendering the block for them would show a "0 of 4" line for
     an allowance they do not have. */
  let html = prem.assigned === true ? `<div class="hd-bucket premium"><div class="hd-bucket-head"><strong>${esc(prem.label || 'Help Desk Premium')}</strong><span class="hd-tag gold">Premium</span><span class="badge gold">Separate allowance</span></div><p>${prem.available != null ? prem.available : 0} of ${prem.monthlyAllowance != null ? prem.monthlyAllowance : 4} call credits remain for ${esc(serviceMonthLabel(prem.serviceMonth))}.</p><p class="quiet">This allowance resets each service month and never rolls over. It is kept separate from every other credit balance.</p>${prem.expiresAt ? `<p class="quiet">This service month ends ${esc(String(prem.expiresAt).slice(0, 10))}; unused Premium calls expire then.</p>` : ''}</div>` : '';
  const row = (label, bucket, meta) => {
    const avail = bucket && bucket.available != null ? bucket.available : 0;
    const held = bucket && bucket.held ? ` <span class="hd-tag">On hold ${bucket.held}</span>` : '';
    return `<div class="hd-bucket"><strong>${label}</strong><span>${avail} available${held}</span>${meta ? `<span class="hd-meta">${esc(meta)}</span>` : ''}</div>`;
  };
  const expiryMeta = (bucket) => (bucket && bucket.nextExpiresAt ? `Next expiry ${String(bucket.nextExpiresAt).slice(0, 10)}` : '');
  const subMeta = [b.subscription && b.subscription.rolloverDate ? `Rolls over ${String(b.subscription.rolloverDate).slice(0, 10)}, up to the cap of 8 credits` : '', expiryMeta(b.subscription)].filter(Boolean).join(' · ');
  html += row('Purchased credits', b.purchased, expiryMeta(b.purchased)) + row('Subscription credits', b.subscription, subMeta) + row('Granted credits', b.grant, expiryMeta(b.grant));
  if(balance.subscriptionStatus){
    const ss = balance.subscriptionStatus;
    html += `<p class="quiet">Subscription: ${ss.active ? `active, ${ss.creditsPerMonth != null ? ss.creditsPerMonth : 4} credits per month` : 'not active'}${ss.nextRolloverAt ? `. Next rollover ${String(ss.nextRolloverAt).slice(0, 10)}` : ''}.</p>`;
  }
  if(balance.lastSession){
    const ls = balance.lastSession;
    html += `<p class="quiet">Last Help Desk call: ${esc(ls.sessionKind || 'session')} session on ${esc(String(ls.completedAt || '').slice(0, 10))}, ${ls.credits != null ? ls.credits : 0} credit${ls.credits === 1 ? '' : 's'} used.</p>`;
  } else if(balance.lastSession === null){
    html += '<p class="quiet">No completed Help Desk calls yet.</p>';
  }
  html += `<p class="quiet">Total available: ${balance.totalAvailable != null ? balance.totalAvailable : 0} credits${balance.totalHeld ? `, ${balance.totalHeld} on hold` : ''}.</p>`;
  if(balance.overdraftOutstanding > 0) html += `<p class="quiet">An emergency overdraft of ${balance.overdraftOutstanding} credit${balance.overdraftOutstanding === 1 ? '' : 's'} is outstanding. New credits repay it first.</p>`;
  html += helpdeskFreshnessHtml();
  return html;
}
function renderHelpDeskHistory(entries){
  if(!Array.isArray(entries)) return '<p class="quiet">No history loaded yet.</p>';
  if(!entries.length) return '<p class="quiet">No credit activity yet.</p>';
  return entries.map(e => `<div class="hd-entry"><b>${esc(e.explanation || e.kind || 'Entry')}</b><span>${esc(String(e.effectiveAt || '').slice(0, 10))}</span></div>`).join('');
}
/* The credit rules (DEC-0182 as amended by HD-GUI-20261212-001,
   2026-12-12): no standing rules paragraph on the glance screen.
   Each rule surfaces at the moment it governs: the free-cancel
   window at cancel and reschedule, the shortfall terms at
   booking step 2, the emergency overdraft note on emergency
   session kinds only. Credit expiry already surfaces per bucket
   in the balance render (the Next expiry lines). The session
   lengths and hold mechanics ride the step copy itself. */
const HELPDESK_RULE_CANCEL = 'Cancel or reschedule free up to 4 business hours before your session; inside that window, or if you do not show, the held credits are used.';
const HELPDESK_RULE_SHORTFALL = 'A shortfall means the credits this session holds are more than your available balance, so the session cannot book yet. Add credits and you can pick your time right here.';
const HELPDESK_RULE_OVERDRAFT = 'If your balance runs short, an emergency session can use the one-credit emergency overdraft; new credits repay it first.';
function helpdeskCardsHtml(){
  helpdeskStateName = checkoutReturnState(currentCheckoutSearch()) || helpdeskInitialState();
  return `<article class="card"><h2>Your credits</h2><p class="concierge-status" id="helpdeskStatus" data-helpdesk-state="${helpdeskStateName}">${esc(HELPDESK_STATE_MESSAGES[helpdeskStateName])}</p><div id="helpdeskBuckets">${renderHelpDeskBuckets(null)}</div><div class="screen-actions"><button class="btn ghost" type="button" data-helpdesk-load="1">Check credit balance</button></div>${purchaseControlState().enabled ? `<div class="hd-purchase"><h3>Buy more credits</h3>${purchaseOptionsHtml()}</div>` : ''}</article><article class="card"><h2>Credit history</h2><div id="helpdeskHistoryList">${renderHelpDeskHistory(null)}</div></article><article class="card"><h2>Concierge sessions</h2><p>Your past concierge messages and how each was resolved.</p><p class="concierge-status" data-concierge-sessions-status="1">${esc(CONCIERGE_SESSIONS_STATE_MESSAGES[conciergeSessionsInitialState()])}</p><div class="screen-actions"><button class="btn ghost" type="button" data-concierge-sessions-load="1">View concierge sessions</button></div><div data-concierge-sessions-list="1"></div><div data-concierge-session-detail="1"></div></article>`;
}
function renderHelpDeskStatus(){
  const el = $('helpdeskStatus');
  if(el){
    el.dataset.helpdeskState = helpdeskStateName;
    el.textContent = HELPDESK_STATE_MESSAGES[helpdeskStateName] || HELPDESK_STATE_MESSAGES.ready;
  }
  const buckets = $('helpdeskBuckets');
  if(buckets && helpdeskBalanceData) buckets.innerHTML = renderHelpDeskBuckets(helpdeskBalanceData);
  const list = $('helpdeskHistoryList');
  if(list && helpdeskHistoryData) list.innerHTML = renderHelpDeskHistory(helpdeskHistoryData);
}
function setHelpDeskState(name){
  helpdeskStateName = name;
  renderHelpDeskStatus();
}
/* Clear the whole Help Desk record (live fix, 2026-12-10):
   balance, history, bookings, the booking flow, and the act
   surfaces return to their unloaded state and the tenant tag
   clears, mirroring the exitDemo reset block. Called when the
   active tenant changes away from the tenant the record was
   loaded under (selectPickerTenant), so the next Help Desk open
   loads the new tenant's own record from the function. */
function resetHelpDeskState(){
  helpdeskBalanceData = null;
  helpdeskBalanceAsOf = null;
  helpdeskActPending = false;
  helpdeskHistoryData = null;
  helpdeskBookingsData = null;
  helpdeskBookingsStateName = 'idle';
  helpdeskFlow = null;
  helpdeskCancelArmedId = null;
  helpdeskActMessage = '';
  helpdeskDataTenant = null;
  helpdeskStateName = helpdeskInitialState();
}
async function loadHelpDesk(fetchFn){
  if(!helpdeskContractPresent()){ setHelpDeskState('missing-config'); return helpdeskStateName; }
  /* Demo mode (Standard 7): the balance and history are the
     in-memory demo seed. No token, no request. */
  if(hubDemoMode){
    helpdeskBalanceData = demoHelpDeskBalance();
    helpdeskHistoryData = demoHelpDeskHistory();
    helpdeskBalanceAsOf = new Date().toISOString();
    helpdeskDataTenant = activeTenantSlug();
    setHelpDeskState('loaded');
    return helpdeskStateName;
  }
  if(!hubSessionToken){ setHelpDeskState('unauthorized'); return helpdeskStateName; }
  if(helpdeskPending) return helpdeskStateName;
  const doFetch = fetchFn || (typeof window !== 'undefined' ? window.fetch : null);
  if(!doFetch){ setHelpDeskState('failure'); return helpdeskStateName; }
  /* Tenant race guard (live fix, 2026-12-10): the slug is captured
     before the fetch, the responses are staged locally, and they
     commit only if that tenant is still the active one when they
     land. A load that finishes after a brand switch is discarded
     whole, so a slow record can never land on the new tenant's
     surfaces. */
  const slugAtStart = activeTenantSlug();
  helpdeskPending = true;
  setHelpDeskState('pending');
  let outcome = 'failure';
  let loadedBalance = null;
  let loadedHistory = null;
  try{
    const cfg = authConfig();
    const slug = encodeURIComponent(slugAtStart);
    const headers = { Authorization: `Bearer ${hubSessionToken}` };
    const balRes = await doFetch(`${cfg.client_hub_api_base}/api/helpdesk/balance?tenant=${slug}`, { headers });
    if(balRes.status === 401 || balRes.status === 403){
      outcome = 'unauthorized';
    } else if(balRes.status === 200){
      const balBody = await balRes.json();
      const histRes = await doFetch(`${cfg.client_hub_api_base}/api/helpdesk/history?tenant=${slug}`, { headers });
      if(histRes.status === 200){
        const histBody = await histRes.json();
        loadedBalance = balBody.balance || null;
        loadedHistory = Array.isArray(histBody.entries) ? histBody.entries : [];
        outcome = 'loaded';
      }
    }
  }catch(e){
    outcome = 'failure';
  }
  helpdeskPending = false;
  if(activeTenantSlug() !== slugAtStart) return helpdeskStateName;
  if(outcome === 'loaded'){
    helpdeskBalanceData = loadedBalance;
    helpdeskHistoryData = loadedHistory;
    helpdeskBalanceAsOf = new Date().toISOString();
    helpdeskDataTenant = slugAtStart;
  }
  setHelpDeskState(outcome);
  /* Simplified flow: if the booking flow is standing on the time
     step when the balance lands, re-render it so the balance line
     and the shortfall state reflect the loaded record, never a
     stale loading line. */
  if(helpdeskFlow && helpdeskFlow.step >= 2) renderHelpDeskFlowInto();
  return helpdeskStateName;
}

/* Simplified flow (2026-12-10, DEC-0182 standard): the booking
   surface. The three steps live entirely on this screen; the
   function's booking acts do the backstage work (the calendar
   booking through the Calendly Scheduling API and the credit
   reserve in the same act, with the draw across buckets planned
   server-side in the standing order). The shell never asks the
   client to pick a bucket, never shows a booking reference, and
   never sends the client to Calendly. Errors render in plain
   words, never raw codes. Live billing stays off (separate
   Hayden call): the shortfall step offers the packs with the
   manual record-and-confirm fallback. */
const HELPDESK_KIND_CHOICES = [
  { kind: 'standard', label: 'Standard session', detail: 'Up to 30 minutes', cost: 1, emergency: false },
  { kind: 'extended', label: 'Extended session', detail: 'Up to 60 minutes', cost: 2, emergency: false },
  { kind: 'emergency_standard', label: 'Emergency: my business is blocked', detail: 'Standard length, up to 30 minutes', cost: 2, emergency: true },
  { kind: 'emergency_extended', label: 'Emergency: my business is blocked', detail: 'Extended length, up to 60 minutes', cost: 3, emergency: true }
];
let helpdeskBookingsData = null;
let helpdeskBookingsStateName = 'idle';
let helpdeskBookingsPending = false;
let helpdeskFlow = null;
let helpdeskCancelArmedId = null;
let helpdeskActMessage = '';
function helpdeskKindChoice(kind){ return HELPDESK_KIND_CHOICES.find(c => c.kind === kind) || HELPDESK_KIND_CHOICES[0]; }
function helpdeskKindCost(kind){ return helpdeskKindChoice(kind).cost; }
function helpdeskIsEmergency(kind){ return String(kind || '').indexOf('emergency') === 0; }
function helpdeskKindLabel(kind){
  const c = helpdeskKindChoice(kind);
  if(c.emergency) return kind === 'emergency_extended' ? 'Emergency session (extended length)' : 'Emergency session (standard length)';
  return c.label;
}
function getHelpDeskBookings(){ return helpdeskBookingsData; }
function getHelpDeskBookingsState(){ return helpdeskBookingsStateName; }
function getHelpDeskFlow(){ return helpdeskFlowCurrent(); }
function helpdeskCanCover(kind){
  const bal = helpdeskBalanceData;
  if(!bal || bal.totalAvailable == null) return null;
  const cost = helpdeskKindCost(kind);
  if(helpdeskIsEmergency(kind)) return bal.totalAvailable - cost >= -1;
  return bal.totalAvailable >= cost;
}
function helpdeskWhenLabel(iso){
  const d = new Date(iso);
  if(Number.isNaN(d.getTime())) return String(iso || '');
  return d.toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}
function helpdeskDayLabel(iso){
  const d = new Date(iso);
  if(Number.isNaN(d.getTime())) return String(iso || '');
  return d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
}
function helpdeskTimeLabel(iso){
  const d = new Date(iso);
  if(Number.isNaN(d.getTime())) return String(iso || '');
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}
function helpdeskPlainError(status, body){
  const code = body && body.error;
  if(status === 401 || status === 403) return 'Secure access is not active, so this cannot be recorded right now.';
  if(code === 'insufficient_credits') return 'Your balance no longer covers this session. Add credits or pick a different session type.';
  if(code === 'calendly_not_configured' || code === 'write_store_not_configured') return 'Booking is not fully set up yet. Message the Concierge and we will book it with you.';
  if(code === 'calendly_unavailable') return 'The calendar could not take that time. Pick another time and try again.';
  if(code === 'reservation_not_active') return 'That session is no longer active, so nothing changed.';
  if(code === 'reservation_not_found') return 'That session could not be found. Your list has been refreshed.';
  return 'That did not go through. Nothing was held or changed. Try again.';
}
function helpdeskFlowStart(mode, booking){
  const entry = (hubPickerEntries || []).find(e => e.tenant === activeTenantSlug());
  helpdeskFlow = {
    /* The tenant this flow belongs to (live fix, 2026-12-10):
       helpdeskFlowCurrent restarts the flow when the active
       tenant no longer matches the stamp. */
    tenant: activeTenantSlug(),
    mode: mode || 'book',
    rescheduleFrom: booking ? booking.bookingId : null,
    kind: booking ? booking.sessionKind : 'standard',
    step: booking ? 2 : 1,
    intake: booking && booking.intake
      ? { purpose: booking.intake.purpose || '', relatedTo: booking.intake.relatedTo || '', description: booking.intake.description || '', priority: booking.intake.priority || 2 }
      : { purpose: '', relatedTo: entry ? entry.name : '', description: '', priority: 2 },
    slots: null, slotsState: 'idle', slot: null, idemKey: null, pending: false, message: ''
  };
  return helpdeskFlow;
}
function helpdeskFlowCurrent(){
  /* Tenant self-guard (live fix, 2026-12-10): a flow belongs to
     the tenant it was started under. If the active tenant has
     moved on, the flow restarts for the tenant on screen rather
     than rendering the previous tenant's step, kind, slots,
     intake, or idempotency key under the new tenant's name. */
  if(!helpdeskFlow || helpdeskFlow.tenant !== activeTenantSlug()) helpdeskFlowStart('book', null);
  return helpdeskFlow;
}
function captureHelpDeskIntake(){
  const flow = helpdeskFlowCurrent();
  const p = $('hdIntakePurpose'); if(p) flow.intake.purpose = String(p.value || '').trim().slice(0, 500);
  const r = $('hdIntakeRelated'); if(r) flow.intake.relatedTo = String(r.value || '').trim().slice(0, 500);
  const d = $('hdIntakeDescription'); if(d) flow.intake.description = String(d.value || '').trim().slice(0, 500);
  const pr = $('hdIntakePriority'); if(pr) flow.intake.priority = Number(pr.value) || 2;
}
function renderHelpDeskNextSession(){
  if(!helpdeskContractPresent()) return '<p class="quiet">Booking is not configured in this build yet.</p>';
  if(helpdeskBookingsStateName === 'unauthorized') return '<p class="quiet">Sign in to see your booked sessions.</p>';
  if(helpdeskBookingsStateName === 'failure') return '<p class="quiet">Your booked sessions could not be loaded right now.</p>';
  if(!Array.isArray(helpdeskBookingsData)) return '<p class="quiet">Loading your sessions.</p>';
  const upcoming = helpdeskBookingsData.filter(b => b && b.state === 'reserved').slice().sort((a, b) => String(a.scheduledFor).localeCompare(String(b.scheduledFor)));
  const msg = helpdeskActMessage ? `<p class="hd-flow-msg">${esc(helpdeskActMessage)}</p>` : '';
  if(!upcoming.length) return msg + '<p class="quiet">No sessions booked.</p>';
  return msg + upcoming.map(b => {
    const armed = helpdeskCancelArmedId === b.bookingId;
    const late = !!(b.cancelPreview && b.cancelPreview.withinFreeWindow === false);
    const confirmHtml = armed ? `<div class="hd-cancel-confirm"><p>${late ? `This session starts in under 4 business hours, so cancelling now uses the ${b.credits} credit${b.credits === 1 ? '' : 's'} held for it.` : `Cancel this session? It is more than 4 business hours before it starts, so the ${b.credits} credit${b.credits === 1 ? '' : 's'} held for it go back to your balance.`}</p><div class="screen-actions"><button class="btn small primary" type="button" data-hd-cancel-yes="${esc(b.bookingId)}">Yes, cancel it</button><button class="btn small ghost" type="button" data-hd-cancel-no="1">Keep it</button></div></div>` : '';
    return `<div class="hd-booking"><div class="hd-booking-main"><strong>${esc(helpdeskKindLabel(b.sessionKind))}</strong><span>${esc(helpdeskWhenLabel(b.scheduledFor))}</span><span class="hd-meta">${b.credits} credit${b.credits === 1 ? '' : 's'} held</span> <span class="hd-tag">On hold</span></div><div class="screen-actions"><button class="btn small" type="button" data-hd-reschedule="${esc(b.bookingId)}">Reschedule</button><button class="btn small ghost" type="button" data-hd-cancel="${esc(b.bookingId)}">Cancel</button></div>${confirmHtml}</div>`;
  }).join('');
}
function renderHelpDeskNextSessionInto(){
  const el = $('helpdeskNextSession');
  if(el){ el.innerHTML = renderHelpDeskNextSession(); bindDynamicActions(); }
}
function setHelpDeskBookingsState(name){
  helpdeskBookingsStateName = name;
  renderHelpDeskNextSessionInto();
}
function renderHelpDeskFlowInto(){
  const el = $('helpdeskBookingFlow');
  if(el){ el.innerHTML = renderHelpDeskBookingFlow(); bindDynamicActions(); }
}
function helpdeskStep1Html(flow){
  const choice = (c) => `<button class="hd-kind${flow.kind === c.kind ? ' selected' : ''}" type="button" data-hd-kind="${c.kind}"><strong>${esc(c.label)}</strong><span>${esc(c.detail)} · ${c.cost} credit${c.cost === 1 ? '' : 's'}</span></button>`;
  const main = HELPDESK_KIND_CHOICES.filter(c => !c.emergency).map(choice).join('');
  const emg = HELPDESK_KIND_CHOICES.filter(c => c.emergency).map(choice).join('');
  return `<div class="hd-step"><h3>Step 1: What do you need?</h3><div class="hd-kinds">${main}</div><div class="hd-kinds">${emg}</div><p class="quiet">Emergency sessions get scheduling-queue priority inside business hours. ${esc(HELPDESK_RULE_OVERDRAFT)}</p><div class="hd-intake"><label class="quiet" for="hdIntakePurpose">What is this session for?</label><input id="hdIntakePurpose" type="text" value="${esc(flow.intake.purpose)}"><label class="quiet" for="hdIntakeRelated">Which brand or system does this relate to?</label><input id="hdIntakeRelated" type="text" value="${esc(flow.intake.relatedTo)}"><label class="quiet" for="hdIntakeDescription">Describe what you need help with</label><textarea id="hdIntakeDescription" rows="3">${esc(flow.intake.description)}</textarea><label class="quiet" for="hdIntakePriority">Priority</label><select id="hdIntakePriority"><option value="1"${flow.intake.priority === 1 ? ' selected' : ''}>Highest</option><option value="2"${flow.intake.priority === 2 ? ' selected' : ''}>Normal</option><option value="3"${flow.intake.priority === 3 ? ' selected' : ''}>Low</option></select></div>${flow.message ? `<p class="hd-flow-msg">${esc(flow.message)}</p>` : ''}<div class="screen-actions"><button class="btn primary" type="button" data-hd-to-step2="1">Pick a time</button></div></div>`;
}
function helpdeskShortfallHtml(flow){
  const cost = helpdeskKindCost(flow.kind);
  const bal = helpdeskBalanceData;
  const have = bal && bal.totalAvailable != null ? bal.totalAvailable : 0;
  const purchase = purchaseConfig();
  const packs = (Array.isArray(purchase.options) ? purchase.options : []).filter(o => o.kind === 'pack');
  const rows = packs.map(o => `<div class="hd-purchase-row"><span>${esc(o.label || o.id || 'Credits')}</span><span>${esc(formatPrice(o.price_cents))}</span></div>`).join('');
  return `<div class="hd-shortfall"><p class="hd-shortfall-label"><span class="hd-tag gold">Shortfall</span></p><p>This session holds ${cost} credit${cost === 1 ? '' : 's'} and you have ${have}. Add credits and you can pick your time right here.</p><p class="quiet">${esc(HELPDESK_RULE_SHORTFALL)}</p>${rows}<p class="quiet">To add credits today, tell us which pack you want and we will record your purchase and confirm by email. The Help button in the corner is the fastest way to tell us.</p></div>`;
}
function helpdeskStep2Html(flow){
  const cost = helpdeskKindCost(flow.kind);
  const bal = helpdeskBalanceData;
  const balLine = flow.mode === 'reschedule'
    ? `<p class="hd-balance-line">Your ${cost} held credit${cost === 1 ? '' : 's'} carry across to the new time.</p><p class="quiet">${esc(HELPDESK_RULE_CANCEL)}</p>`
    : bal && bal.totalAvailable != null
      ? `<p class="hd-balance-line">You have ${bal.totalAvailable} credit${bal.totalAvailable === 1 ? '' : 's'}; this session holds ${cost}.</p>`
      : '<p class="hd-balance-line">Loading your balance.</p>';
  let body = '';
  if(flow.mode !== 'reschedule' && helpdeskCanCover(flow.kind) === false){
    body = helpdeskShortfallHtml(flow);
  } else if(flow.slotsState === 'failure'){
    body = `<p class="hd-flow-msg">${esc(flow.message || 'Open times could not be loaded.')}</p><div class="screen-actions"><button class="btn ghost" type="button" data-hd-retry-slots="1">Try again</button></div>`;
  } else if(!Array.isArray(flow.slots)){
    body = '<p class="quiet">Loading open times.</p>';
  } else if(!flow.slots.length){
    body = '<p class="quiet">No open times in the next two weeks for this session length. Message the Concierge and we will find a time with you.</p>';
  } else {
    const groups = new Map();
    for(const s of flow.slots){
      const day = helpdeskDayLabel(s.startTime);
      if(!groups.has(day)) groups.set(day, []);
      groups.get(day).push(s);
    }
    body = [...groups.entries()].map(([day, slots]) => `<p class="hd-slot-day">${esc(day)}</p><div class="hd-slot-row">${slots.map(s => `<button class="hd-slot${flow.slot === s.startTime ? ' selected' : ''}" type="button" data-hd-slot="${esc(s.startTime)}">${esc(helpdeskTimeLabel(s.startTime))}</button>`).join('')}</div>`).join('');
  }
  const emgNote = flow.mode !== 'reschedule' && helpdeskIsEmergency(flow.kind) ? `<p class="quiet">${esc(HELPDESK_RULE_OVERDRAFT)}</p>` : '';
  return `<div class="hd-step"><h3>Step 2: Pick a time</h3>${balLine}${helpdeskFreshnessHtml()}${emgNote}${body}<div class="screen-actions"><button class="btn ghost" type="button" data-hd-back-step1="1">Back</button></div></div>`;
}
function helpdeskStep3Html(flow){
  const cost = helpdeskKindCost(flow.kind);
  const summary = flow.mode === 'reschedule'
    ? `Move your ${helpdeskKindLabel(flow.kind)} to ${helpdeskWhenLabel(flow.slot)}. The ${cost} credit${cost === 1 ? '' : 's'} already held carry across.`
    : `${helpdeskKindLabel(flow.kind)} on ${helpdeskWhenLabel(flow.slot)}. ${cost} credit${cost === 1 ? '' : 's'} held when you confirm.`;
  return `<div class="hd-step"><h3>Step 3: Confirm</h3><p class="hd-summary">${esc(summary)}</p>${flow.message ? `<p class="hd-flow-msg">${esc(flow.message)}</p>` : ''}<div class="screen-actions"><button class="btn primary" type="button" data-hd-confirm="1"${flow.pending ? ' disabled' : ''}>${flow.pending ? 'Booking...' : (flow.mode === 'reschedule' ? 'Confirm the move' : 'Confirm booking')}</button><button class="btn ghost" type="button" data-hd-back-step2="1">Back</button></div></div>`;
}
function renderHelpDeskBookingFlow(){
  if(!helpdeskContractPresent()) return '<p class="quiet">Booking is not configured in this build yet.</p>';
  const flow = helpdeskFlowCurrent();
  if(flow.step === 2) return helpdeskStep2Html(flow);
  if(flow.step === 3) return helpdeskStep3Html(flow);
  return helpdeskStep1Html(flow);
}
async function loadHelpDeskBookings(fetchFn){
  if(!helpdeskContractPresent()){ setHelpDeskBookingsState('missing-config'); return helpdeskBookingsStateName; }
  if(hubDemoMode){ helpdeskBookingsData = demoHelpDeskBookings(); helpdeskDataTenant = activeTenantSlug(); setHelpDeskBookingsState('loaded'); return helpdeskBookingsStateName; }
  if(!hubSessionToken){ setHelpDeskBookingsState('unauthorized'); return helpdeskBookingsStateName; }
  if(helpdeskBookingsPending) return helpdeskBookingsStateName;
  const doFetch = fetchFn || (typeof window !== 'undefined' ? window.fetch : null);
  if(!doFetch){ setHelpDeskBookingsState('failure'); return helpdeskBookingsStateName; }
  /* Tenant race guard (live fix, 2026-12-10): same capture-and-
     discard rule as loadHelpDesk; a bookings list that lands
     after a brand switch is dropped, never committed. */
  const slugAtStart = activeTenantSlug();
  helpdeskBookingsPending = true;
  let outcome = 'failure';
  let loadedBookings = null;
  try{
    const cfg = authConfig();
    const res = await doFetch(`${cfg.client_hub_api_base}/api/helpdesk/bookings?tenant=${encodeURIComponent(slugAtStart)}`, { headers: { Authorization: `Bearer ${hubSessionToken}` } });
    if(res.status === 401 || res.status === 403){
      outcome = 'unauthorized';
    } else if(res.status === 200){
      const body = await res.json();
      loadedBookings = Array.isArray(body.bookings) ? body.bookings : [];
      outcome = 'loaded';
    }
  }catch(e){
    outcome = 'failure';
  }
  helpdeskBookingsPending = false;
  if(activeTenantSlug() !== slugAtStart) return helpdeskBookingsStateName;
  if(outcome === 'loaded'){
    helpdeskBookingsData = loadedBookings;
    helpdeskDataTenant = slugAtStart;
  }
  setHelpDeskBookingsState(outcome);
  return helpdeskBookingsStateName;
}
async function loadHelpDeskAvailability(fetchFn){
  const flow = helpdeskFlowCurrent();
  if(hubDemoMode){ flow.slots = demoHelpDeskSlots(flow.kind); flow.slotsState = 'loaded'; renderHelpDeskFlowInto(); return flow.slotsState; }
  if(!helpdeskContractPresent()){ flow.slotsState = 'failure'; flow.message = 'Booking is not fully set up yet. Message the Concierge and we will book it with you.'; renderHelpDeskFlowInto(); return flow.slotsState; }
  if(!hubSessionToken){ flow.slotsState = 'failure'; flow.message = 'Secure access is not active, so open times cannot load.'; renderHelpDeskFlowInto(); return flow.slotsState; }
  const doFetch = fetchFn || (typeof window !== 'undefined' ? window.fetch : null);
  if(!doFetch){ flow.slotsState = 'failure'; flow.message = 'Open times could not be loaded.'; renderHelpDeskFlowInto(); return flow.slotsState; }
  flow.slotsState = 'pending';
  flow.slots = null;
  renderHelpDeskFlowInto();
  try{
    const cfg = authConfig();
    const from = new Date().toISOString();
    const to = new Date(Date.now() + 14 * 86400000).toISOString();
    const q = `tenant=${encodeURIComponent(activeTenantSlug())}&kind=${encodeURIComponent(flow.kind)}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
    const res = await doFetch(`${cfg.client_hub_api_base}/api/helpdesk/availability?${q}`, { headers: { Authorization: `Bearer ${hubSessionToken}` } });
    let body = {};
    try{ body = await res.json(); }catch(e){ body = {}; }
    if(res.status === 200 && Array.isArray(body.slots)){
      flow.slots = body.slots;
      flow.slotsState = 'loaded';
    } else {
      flow.slotsState = 'failure';
      /* The availability read gets its own plain copy: the
         shared mapper's calendly_unavailable line ("The calendar
         could not take that time") belongs to the Confirm step,
         where a picked time was refused; at this step nothing
         was picked yet, so the failure reads as what it is. */
      flow.message = body && body.error === 'calendly_unavailable'
        ? 'Open times could not be loaded. Try again.'
        : helpdeskPlainError(res.status, body);
    }
  }catch(e){
    flow.slotsState = 'failure';
    flow.message = 'Open times could not be loaded.';
  }
  renderHelpDeskFlowInto();
  return flow.slotsState;
}
async function submitHelpDeskBooking(fetchFn){
  const flow = helpdeskFlowCurrent();
  if(hubDemoMode){ demoNotice(DEMO_CONTACT_NOTICE); return 'demo'; }
  if(flow.pending) return 'pending';
  if(!helpdeskContractPresent()){ flow.message = 'Booking is not fully set up yet. Message the Concierge and we will book it with you.'; renderHelpDeskFlowInto(); return 'missing-config'; }
  if(!hubSessionToken){ flow.message = 'Secure access is not active, so this booking cannot be recorded.'; renderHelpDeskFlowInto(); return 'unauthorized'; }
  const doFetch = fetchFn || (typeof window !== 'undefined' ? window.fetch : null);
  if(!doFetch){ flow.message = 'That booking did not go through. Nothing was held. Try again.'; renderHelpDeskFlowInto(); return 'failure'; }
  if(!flow.idemKey) flow.idemKey = newConciergeKey();
  flow.pending = true;
  flow.message = '';
  renderHelpDeskFlowInto();
  /* Optimistic hold (HD-GUI-20261212-001 Change 2, 2026-12-12):
     the held credit visibly moves into the reservation at once:
     the balance line drops and the on-hold total rises before
     the booking act answers, under the plain pending state. The
     snapshot restores the exact prior balance if the act does
     not land; the per-bucket draw stays the server's to plan and
     reconciles on the reload that follows a landed booking.
     Reschedules carry their credits across, so only the pending
     state applies there. */
  const isMoveEarly = flow.mode === 'reschedule';
  let balanceSnapshot = null;
  if(!isMoveEarly && helpdeskBalanceData && helpdeskBalanceData.totalAvailable != null){
    balanceSnapshot = helpdeskBalanceData;
    const cost = helpdeskKindCost(flow.kind);
    helpdeskBalanceData = {
      ...helpdeskBalanceData,
      totalAvailable: helpdeskBalanceData.totalAvailable - cost,
      totalHeld: (helpdeskBalanceData.totalHeld || 0) + cost,
    };
  }
  helpdeskActPending = true;
  renderHelpDeskStatus();
  let outcome = 'failure';
  try{
    const cfg = authConfig();
    const isMove = flow.mode === 'reschedule';
    const url = isMove
      ? `${cfg.client_hub_api_base}/api/helpdesk/bookings/${encodeURIComponent(flow.rescheduleFrom)}/reschedule`
      : `${cfg.client_hub_api_base}/api/helpdesk/bookings`;
    const payload = isMove
      ? { tenant: activeTenantSlug(), startTime: flow.slot }
      : { tenant: activeTenantSlug(), sessionKind: flow.kind, startTime: flow.slot, intake: flow.intake };
    const res = await doFetch(url, { method: 'POST', headers: { Authorization: `Bearer ${hubSessionToken}`, 'Content-Type': 'application/json', 'Idempotency-Key': flow.idemKey }, body: JSON.stringify(payload) });
    let body = {};
    try{ body = await res.json(); }catch(e){ body = {}; }
    if(res.status === 200 || res.status === 201){
      outcome = 'booked';
      balanceSnapshot = null;
      const cost = helpdeskKindCost(flow.kind);
      helpdeskActMessage = isMove
        ? 'Moved. Your session now shows the new time above.'
        : `Booked. Your session is in Your next session above, and ${cost} credit${cost === 1 ? '' : 's'} are on hold.`;
      helpdeskFlowStart('book', null);
      loadHelpDeskBookings(fetchFn);
      loadHelpDesk(fetchFn);
    } else {
      flow.message = helpdeskPlainError(res.status, body);
    }
  }catch(e){
    flow.message = 'That booking did not go through. Nothing was held. Try again.';
  }
  if(balanceSnapshot){
    /* Rollback: the optimistic hold never landed, so the exact
       prior balance returns. */
    helpdeskBalanceData = balanceSnapshot;
  }
  helpdeskActPending = false;
  flow.pending = false;
  renderHelpDeskStatus();
  renderHelpDeskFlowInto();
  renderHelpDeskNextSessionInto();
  return outcome;
}
async function cancelHelpDeskBooking(bookingId, fetchFn){
  if(hubDemoMode){ demoNotice(DEMO_CONTACT_NOTICE); return 'demo'; }
  if(!hubSessionToken){ helpdeskActMessage = 'Secure access is not active, so this cancel cannot be recorded.'; renderHelpDeskNextSessionInto(); return 'unauthorized'; }
  const doFetch = fetchFn || (typeof window !== 'undefined' ? window.fetch : null);
  if(!doFetch){ helpdeskActMessage = 'That cancel did not go through. Nothing changed. Try again.'; renderHelpDeskNextSessionInto(); return 'failure'; }
  /* Optimistic release (HD-GUI-20261212-001 Changes 2 and 3):
     the session leaves the list and its held credits return to
     the balance at once (a late cancel's credits are used, per
     its preview, so only the hold drops there), under the plain
     pending state. The snapshots restore both surfaces whole if
     the act does not land. */
  const cancelSnapshot = { balance: helpdeskBalanceData, bookings: helpdeskBookingsData };
  const cancelTarget = (helpdeskBookingsData || []).find(b => b && b.bookingId === bookingId);
  if(cancelTarget && helpdeskBalanceData && helpdeskBalanceData.totalAvailable != null){
    const late = !!(cancelTarget.cancelPreview && cancelTarget.cancelPreview.withinFreeWindow === false);
    helpdeskBalanceData = {
      ...helpdeskBalanceData,
      totalAvailable: late ? helpdeskBalanceData.totalAvailable : helpdeskBalanceData.totalAvailable + (cancelTarget.credits || 0),
      totalHeld: Math.max(0, (helpdeskBalanceData.totalHeld || 0) - (cancelTarget.credits || 0)),
    };
    helpdeskBookingsData = (helpdeskBookingsData || []).filter(b => b !== cancelTarget);
  }
  helpdeskActPending = true;
  renderHelpDeskStatus();
  renderHelpDeskNextSessionInto();
  let outcome = 'failure';
  try{
    const cfg = authConfig();
    const res = await doFetch(`${cfg.client_hub_api_base}/api/helpdesk/bookings/${encodeURIComponent(bookingId)}/cancel`, { method: 'POST', headers: { Authorization: `Bearer ${hubSessionToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ tenant: activeTenantSlug() }) });
    let body = {};
    try{ body = await res.json(); }catch(e){ body = {}; }
    if(res.status === 200){
      helpdeskActPending = false;
      outcome = body.outcome || 'cancelled';
      helpdeskActMessage = body.outcome === 'cancelled_late'
        ? `Cancelled. The ${body.creditsUsed} credit${body.creditsUsed === 1 ? '' : 's'} held for it were used, per the late-cancel rule.`
        : `Cancelled. ${body.creditsReleased} credit${body.creditsReleased === 1 ? '' : 's'} went back to your balance.`;
      helpdeskCancelArmedId = null;
      loadHelpDeskBookings(fetchFn);
      loadHelpDesk(fetchFn);
    } else {
      helpdeskActMessage = helpdeskPlainError(res.status, body);
    }
  }catch(e){
    helpdeskActMessage = 'That cancel did not go through. Nothing changed. Try again.';
  }
  if(outcome === 'failure'){
    helpdeskBalanceData = cancelSnapshot.balance;
    helpdeskBookingsData = cancelSnapshot.bookings;
    helpdeskActPending = false;
    renderHelpDeskStatus();
  }
  renderHelpDeskNextSessionInto();
  return outcome;
}
function startHelpDeskReschedule(bookingId){
  if(hubDemoMode){ demoNotice(DEMO_CONTACT_NOTICE); return 'demo'; }
  const booking = (helpdeskBookingsData || []).find(b => b.bookingId === bookingId);
  if(!booking) return 'missing';
  helpdeskFlowStart('reschedule', booking);
  helpdeskActMessage = '';
  renderHelpDeskFlowInto();
  renderHelpDeskNextSessionInto();
  const el = $('helpdeskBookingFlow');
  if(el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'start' });
  loadHelpDeskAvailability(null);
  return 'started';
}

function setupHelloPhysics(){
  /* Hello restraint (RES-0001 Phase 2, 2026-12-12): the intro
     physics interaction is retired. The Hello veil is the
     state-load cover only: it shows, then yields to Secure
     Access on the standing untouched timer. No tap-to-play, no
     physics. (The function's name is the boot hook's; the
     behavior it names is gone on purpose.) */
  scheduleHello(INTRO_UNTOUCHED_MS);
}
function scheduleHello(ms){
  clearTimeout(helloTimer);
  helloTimer = setTimeout(()=>showScene('scene-access'), ms);
}
function boot(){
  themeInit();
  renderBase();
  setupHelloPhysics();
  /* The generated journey road follows the rendered layout, so a
     viewport change redraws it from the fresh medallion positions. */
  if(typeof window !== 'undefined' && typeof window.addEventListener === 'function'){ window.addEventListener('resize', () => drawJourneyRoad()); }
  /* The Back behavior lives in goBackFromFocus (Standard 6 block,
     top of file) so the in-flow header button and the floating
     Back pill run the exact same navigation. */
  $('backToMenu').addEventListener('click', goBackFromFocus);
  const conciergeBtn = document.createElement('button');
  conciergeBtn.id = 'conciergeBtn';
  conciergeBtn.type = 'button';
  conciergeBtn.className = 'concierge-btn hidden';
  conciergeBtn.setAttribute('aria-label', 'Help: open the concierge chat and Help Desk');
  conciergeBtn.innerHTML = '<span class="concierge-mark" aria-hidden="true">💬</span><span>Help</span>';
  conciergeBtn.addEventListener('click', openConcierge);
  document.body.appendChild(conciergeBtn);
  /* Notifications bell (2026-12-01): stacked above the Concierge
     button in the same corner. It starts hidden and is shown only
     by updateNotifVisibility once a notifications read has
     succeeded for a signed-in session; in the shipped-dark
     posture (the read fails closed) it never renders. */
  const notifBtn = document.createElement('button');
  notifBtn.id = 'notifBtn';
  notifBtn.type = 'button';
  notifBtn.className = 'notif-btn hidden';
  notifBtn.setAttribute('aria-label', 'Notifications: open your updates');
  notifBtn.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path></svg>';
  notifBadgeEl = document.createElement('span');
  notifBadgeEl.className = 'notif-badge hidden';
  notifBtn.appendChild(notifBadgeEl);
  notifBtn.addEventListener('click', () => { openNotifications(); });
  document.body.appendChild(notifBtn);
  const conciergePopup = document.createElement('div');
  conciergePopup.id = 'conciergePopup';
  conciergePopup.className = 'concierge-popup hidden';
  conciergePopup.setAttribute('role', 'dialog');
  conciergePopup.setAttribute('aria-modal', 'true');
  conciergePopup.setAttribute('aria-labelledby', 'conciergePopupTitle');
  conciergePopup.innerHTML = '<div class="concierge-popup-card"><div class="concierge-popup-head"><h2 id="conciergePopupTitle" tabindex="-1">Concierge</h2><div class="concierge-popup-actions"><button class="btn small primary" type="button" data-concierge-helpdesk="1">Visit Help Desk</button><button class="btn small ghost" type="button" data-concierge-close="1" aria-label="Close concierge chat">Close</button></div></div><div class="concierge-popup-body" id="conciergePopupBody"></div></div><button class="popup-float-close hidden" type="button" data-float-close="concierge" aria-label="Close concierge chat">✕</button>';
  conciergePopup.addEventListener('keydown', handleConciergePopupKeydown);
  document.body.appendChild(conciergePopup);
  if(typeof document.addEventListener === 'function'){ document.addEventListener('keydown', handleConciergePopupKeydown); }
  bindConciergePopupActions();
  /* Circuit intro window (WLC flow, 2026-12-04): a centered
     overlay in the Concierge popup's idiom, created empty and
     filled by openCircuitIntro each time it opens, so its copy
     lives in exactly one place (circuitIntroHtml). It starts
     hidden and opens only from a Circuit entry or the Status
     page's How the Circuit works link. */
  const circuitIntroPopup = document.createElement('div');
  circuitIntroPopup.id = 'circuitIntroPopup';
  circuitIntroPopup.className = 'circuit-intro hidden';
  circuitIntroPopup.setAttribute('role', 'dialog');
  circuitIntroPopup.setAttribute('aria-modal', 'true');
  circuitIntroPopup.setAttribute('aria-labelledby', 'circuitIntroTitle');
  circuitIntroPopup.addEventListener('keydown', handleCircuitIntroKeydown);
  document.body.appendChild(circuitIntroPopup);
  if(typeof document.addEventListener === 'function'){ document.addEventListener('keydown', handleCircuitIntroKeydown); }
  /* Demo banner and notice (Standard 7, 2026-12-10): the banner
     is created once, fixed at the top center, and shown for
     exactly the demo's lifetime (renderDemoBanner): the gold
     Demo pill and the sample-data line, with the Exit demo
     control, visible on every screen while the demo runs. The
     notice overlay is the Circuit intro's idiom (dim layer,
     centered card), built empty and filled by demoNotice; every
     inert contact or outbound action in the demo answers with
     it. The document-level click interceptor is the outbound
     half of the same gate: while the demo runs, any http(s)
     anchor (a Calendly booking, a Drive folder, a published
     site, a board source link) is stopped and answered with
     the notice, so nothing can leave the demo. Internal
     navigation (data-screen and friends) is not an anchor and
     is never touched. */
  demoBannerEl = document.createElement('div');
  demoBannerEl.id = 'demoBanner';
  demoBannerEl.className = 'demo-banner hidden';
  const demoPill = document.createElement('span');
  demoPill.className = 'demo-pill';
  demoPill.textContent = 'Demo';
  const demoBannerText = document.createElement('span');
  demoBannerText.className = 'demo-banner-text';
  demoBannerText.textContent = 'You are viewing a demo with sample data. Nothing here is a real client workspace.';
  const demoExitBtn = document.createElement('button');
  demoExitBtn.type = 'button';
  demoExitBtn.className = 'demo-exit-btn';
  demoExitBtn.textContent = 'Exit demo';
  demoExitBtn.addEventListener('click', () => { exitDemo(); });
  demoBannerEl.appendChild(demoPill);
  demoBannerEl.appendChild(demoBannerText);
  demoBannerEl.appendChild(demoExitBtn);
  document.body.appendChild(demoBannerEl);
  const demoNoticeRoot = document.createElement('div');
  demoNoticeRoot.id = 'demoNotice';
  demoNoticeRoot.className = 'demo-notice hidden';
  demoNoticeRoot.setAttribute('role', 'dialog');
  demoNoticeRoot.setAttribute('aria-modal', 'true');
  demoNoticeRoot.setAttribute('aria-labelledby', 'demoNoticeTitle');
  const demoNoticeCard = document.createElement('div');
  demoNoticeCard.className = 'demo-notice-card';
  const demoNoticeTitle = document.createElement('h2');
  demoNoticeTitle.id = 'demoNoticeTitle';
  demoNoticeTitle.textContent = 'Demo';
  const demoNoticeText = document.createElement('p');
  demoNoticeText.className = 'demo-notice-text';
  const demoNoticeClose = document.createElement('button');
  demoNoticeClose.type = 'button';
  demoNoticeClose.className = 'btn primary';
  demoNoticeClose.textContent = 'Close';
  demoNoticeClose.addEventListener('click', () => { closeDemoNotice(); });
  demoNoticeCard.appendChild(demoNoticeTitle);
  demoNoticeCard.appendChild(demoNoticeText);
  demoNoticeCard.appendChild(demoNoticeClose);
  demoNoticeRoot.appendChild(demoNoticeCard);
  demoNoticeRoot.addEventListener('click', (ev) => { if(ev && ev.target === demoNoticeRoot) closeDemoNotice(); });
  document.body.appendChild(demoNoticeRoot);
  demoNoticeEls = { root: demoNoticeRoot, text: demoNoticeText, closeBtn: demoNoticeClose };
  if(typeof document.addEventListener === 'function'){
    document.addEventListener('keydown', (ev) => { if(ev && ev.key === 'Escape' && isDemoNoticeOpen()) closeDemoNotice(); });
    document.addEventListener('click', (ev) => {
      if(!hubDemoMode) return;
      const target = ev && ev.target;
      const anchor = target && typeof target.closest === 'function' ? target.closest('a[href]') : null;
      if(!anchor) return;
      const href = typeof anchor.getAttribute === 'function' ? String(anchor.getAttribute('href') || '') : '';
      if(/^https?:\/\//i.test(href)){ ev.preventDefault(); ev.stopPropagation(); demoNotice(DEMO_CONTACT_NOTICE); }
    }, true);
  }
  /* App Status + Report cluster (Standard 5, 2026-12-08): created
     once and never removed, so it sits on every screen including
     Login and Hello. The status panel is the cluster's own child,
     anchored above the button row by CSS. No fetch fires at boot:
     the auth landings keep their no-requests discipline, so the
     status read happens when the panel opens (and the dot keeps
     the last read state for the page session). */
  const appCluster = document.createElement('div');
  appCluster.id = 'appCluster';
  appCluster.className = 'app-cluster';
  appCluster.innerHTML = '<div id="appStatusPanel" class="app-status-panel hidden" role="dialog" aria-label="App Status"></div><div id="appExplainPanel" class="app-status-panel hidden" role="dialog" aria-label="What am I looking at?"></div><div class="app-cluster-row"><button id="appStatusBtn" type="button" class="app-cluster-btn" aria-label="App Status" aria-expanded="false"><span id="appStatusDot" class="app-dot"></span></button><button id="appExplainBtn" type="button" class="app-cluster-btn app-explain-btn" aria-label="What am I looking at?" aria-expanded="false">?</button><button id="appReportBtn" type="button" class="app-cluster-btn" aria-label="Report a bug or suggestion">' + APP_REPORT_BUG_ICON + '</button></div>';
  document.body.appendChild(appCluster);
  const appStatusBtnEl = $('appStatusBtn');
  if(appStatusBtnEl) appStatusBtnEl.addEventListener('click', () => { toggleAppStatusPanel(); });
  const appExplainBtnEl = $('appExplainBtn');
  if(appExplainBtnEl) appExplainBtnEl.addEventListener('click', () => { toggleAppExplainPanel(); });
  const appReportBtnEl = $('appReportBtn');
  if(appReportBtnEl) appReportBtnEl.addEventListener('click', () => { openAppReport(); });
  /* Report popup (Standard 5): the Concierge popup's overlay
     idiom, created empty and filled by openAppReport each time it
     opens, so the signed-out email field logic lives in exactly
     one place (appReportBodyHtml). */
  const appReportPopup = document.createElement('div');
  appReportPopup.id = 'appReportPopup';
  appReportPopup.className = 'concierge-popup hidden';
  appReportPopup.setAttribute('role', 'dialog');
  appReportPopup.setAttribute('aria-modal', 'true');
  appReportPopup.setAttribute('aria-labelledby', 'appReportTitle');
  appReportPopup.innerHTML = '<div class="concierge-popup-card"><div class="concierge-popup-head"><h2 id="appReportTitle" tabindex="-1">Report</h2><div class="concierge-popup-actions"><button class="btn small ghost" type="button" data-app-report-close="1" aria-label="Close report form">Close</button></div></div><div class="concierge-popup-body" id="appReportPopupBody"></div></div><button class="popup-float-close hidden" type="button" data-float-close="report" aria-label="Close report form">✕</button>';
  appReportPopup.addEventListener('keydown', handleAppClusterKeydown);
  document.body.appendChild(appReportPopup);
  bindAppReportPopupActions();
  if(typeof document.addEventListener === 'function'){
    document.addEventListener('keydown', handleAppClusterKeydown);
    document.addEventListener('click', handleAppClusterDocumentClick);
  }
  /* Band label popup (Standard 13 amendment, 2026-12-15): one
     boot-level element and one delegated pointer path. Press and
     hover share the arm in assetBandPointerTrack; release,
     cancel, and any scroll clear it. The popup itself is
     pointer-events:none, so it never becomes a track target. */
  const bandLabelPopup = document.createElement('div');
  bandLabelPopup.id = 'bandLabelPopup';
  bandLabelPopup.className = 'band-label-popup hidden';
  bandLabelPopup.setAttribute('role', 'status');
  document.body.appendChild(bandLabelPopup);
  if(typeof document.addEventListener === 'function'){
    document.addEventListener('pointerover', (e) => { assetBandPointerTrack(e.target, e.clientX, e.clientY); });
    document.addEventListener('pointermove', (e) => { if(assetBandHover || assetBandPopupBand) assetBandPointerTrack(e.target, e.clientX, e.clientY); });
    document.addEventListener('pointerdown', (e) => { assetBandPointerTrack(e.target, e.clientX, e.clientY); });
    document.addEventListener('pointerup', () => { assetBandHoverCancel(); });
    document.addEventListener('pointercancel', () => { assetBandHoverCancel(); });
    document.addEventListener('scroll', () => { if(assetBandHover || assetBandPopupBand) assetBandHoverCancel(); }, true);
  }
  /* Standard 6 (2026-12-10): the floating Back pill, created once
     and fixed bottom-left; updateFloatNavVisibility (Standard 6
     block, top of file) owns when it shows and what it runs.
     Scroll and resize listeners keep it current at every depth
     in both scroll regimes (the scene scroller on wide screens,
     the document scroller on narrow ones), and a resize also
     re-syncs each popup's floating Close against its card. */
  floatNavBtn = document.createElement('button');
  floatNavBtn.id = 'floatNavBtn';
  floatNavBtn.type = 'button';
  floatNavBtn.className = 'float-nav-btn hidden';
  floatNavBtn.textContent = '← Back';
  floatNavBtn.setAttribute('aria-label', 'Back to the previous screen');
  floatNavBtn.addEventListener('click', floatNavClick);
  document.body.appendChild(floatNavBtn);
  const floatNavRefresh = () => { updateFloatNavVisibility(); };
  const menuSceneEl = $('scene-menu');
  if(menuSceneEl && typeof menuSceneEl.addEventListener === 'function') menuSceneEl.addEventListener('scroll', floatNavRefresh, { passive: true });
  const focusSceneEl = $('scene-focus');
  if(focusSceneEl && typeof focusSceneEl.addEventListener === 'function') focusSceneEl.addEventListener('scroll', floatNavRefresh, { passive: true });
  if(typeof window !== 'undefined' && typeof window.addEventListener === 'function'){
    window.addEventListener('scroll', floatNavRefresh, { passive: true });
    window.addEventListener('resize', () => {
      updateFloatNavVisibility();
      syncPopupFloatClose($('conciergePopup'));
      syncPopupFloatClose($('appReportPopup'));
      syncPopupFloatClose($('circuitIntroPopup'));
    });
  }
  updateFloatNavVisibility();
  updateAppClusterVisibility(activeSceneId());
  updateConciergeVisibility(activeSceneId());
  /* The account controls (Switch brand, Sign out) are created
     with the left edge panel below, as its footer's actions
     (relocation fix, CLIENTOS-0028, 2026-12-15; see the panel
     block). They no longer live on the menu scene: two rounds
     of rail offsets in that corner still left them colliding
     with the feed pill at an 856x1758 live check. */
  /* Left edge panel (Standard 14, CLIENTOS-0028, 2026-12-15):
     the hub's page doors live here now. This retires the
     bottom-left account stack as a door-holder: its Asset Bank,
     Settings, and Connections buttons are no longer created,
     and its two account actions (Switch brand, Sign out) move
     into the panel's own footer below. The panel is created
     once, collapsed to its slim rail, and
     updatePageNavVisibility governs when it shows: only while
     a brand hub is open. Its buttons run the same render paths
     the retired doors ran. */
  pageNavEl = document.createElement('nav');
  pageNavEl.id = 'pageNav';
  pageNavEl.className = 'page-nav hidden';
  pageNavEl.setAttribute('aria-label', 'Hub pages');
  pageNavToggleEl = document.createElement('button');
  pageNavToggleEl.type = 'button';
  pageNavToggleEl.className = 'page-nav-toggle';
  pageNavToggleEl.setAttribute('aria-label', 'Open the page panel');
  pageNavToggleEl.setAttribute('aria-expanded', 'false');
  pageNavToggleEl.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
  pageNavToggleEl.addEventListener('click', () => { togglePageNav(); });
  pageNavEl.appendChild(pageNavToggleEl);
  pageNavPanelEl = document.createElement('div');
  pageNavPanelEl.className = 'page-nav-panel';
  pageNavBtns = {};
  for(const p of PAGENAV_PAGES){
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'page-nav-btn';
    b.dataset.pagenav = p.key;
    b.textContent = p.label;
    b.addEventListener('click', () => { pageNavNavigate(p.key); });
    pageNavPanelEl.appendChild(b);
    pageNavBtns[p.key] = b;
  }
  pageNavEl.appendChild(pageNavPanelEl);
  /* Panel footer: the account actions (relocation fix,
     CLIENTOS-0028, 2026-12-15). Switch brand and Sign out
     used to sit fixed at the menu scene's bottom-left, in
     the same corner as the feed/Back stack and the rail:
     the rail clipped their leading letters (v1.2.17 live
     check), per-viewport offsets cleared the rail but left
     the HWFeed pill overlapping Switch brand at 856x1758
     (v1.2.18 live check), and the two floated over page
     cards with content showing through. The corner now
     holds only the feed/Back stack; the account actions
     live here, shown only while the panel is expanded
     (styles.css .page-nav-footer), one tap of the rail
     away from anywhere in the hub. Same handlers as the
     retired corner controls: Switch brand returns to the
     picker without signing out (updateSwitchBrandVisibility
     governs it, driven from the auth panel renders), and
     Sign out runs signOutFromHub, whose shared reset makes
     it the demo's exit while the demo runs, so in the demo
     this footer carries the Exit demo action in its place
     (updateSignOutVisibility relabels it; no real sign-out
     exists there). The picker's own Sign out is a separate
     control and is unchanged. */
  pageNavFooterEl = document.createElement('div');
  pageNavFooterEl.className = 'page-nav-footer';
  switchBrandBtn = document.createElement('button');
  switchBrandBtn.id = 'switchBrandBtn';
  switchBrandBtn.type = 'button';
  switchBrandBtn.className = 'page-nav-account-btn hidden';
  switchBrandBtn.textContent = 'Switch brand';
  switchBrandBtn.addEventListener('click', () => { showTenantPicker(); });
  pageNavFooterEl.appendChild(switchBrandBtn);
  const menuSignOutBtn = document.createElement('button');
  menuSignOutBtn.id = 'menuSignOutBtn';
  menuSignOutBtn.type = 'button';
  menuSignOutBtn.className = 'page-nav-account-btn hidden';
  menuSignOutBtn.textContent = 'Sign out';
  menuSignOutBtn.addEventListener('click', () => { signOutFromHub(); });
  pageNavFooterEl.appendChild(menuSignOutBtn);
  hubSignOutBtns.push(menuSignOutBtn);
  pageNavEl.appendChild(pageNavFooterEl);
  document.body.appendChild(pageNavEl);
  /* Backstop for the --pagenav-w variable (CLIENTOS-0028 live
     fix, 2026-12-15): applyBlueLayer sets it from the CSS
     geometry formula so the ride is right from the first frame;
     once the width transition settles, this re-measures the
     rendered panel and corrects the variable to the truth, so
     it stays right even if the stylesheet widths ever move. */
  if(typeof pageNavEl.addEventListener === 'function'){
    pageNavEl.addEventListener('transitionend', (ev) => {
      if(!ev || ev.propertyName !== 'width' || !pageNavExpanded) return;
      const w = Math.round(pageNavEl.getBoundingClientRect().width || 0);
      const root = document.documentElement;
      if(w > 0 && root && root.style && typeof root.style.setProperty === 'function') root.style.setProperty('--pagenav-w', `${w}px`);
    });
  }
  updatePageNavVisibility();
  /* Floor control strip (Standard 14): the home floor's header
     strip, created here as the menu layout's first child so the
     generated template markup is untouched; renderFloorCtrl
     fills it on every journey render. */
  floorCtrlEl = document.createElement('div');
  floorCtrlEl.id = 'floorStrip';
  floorCtrlEl.className = 'floor-strip';
  const menuLayoutEl = typeof document.querySelector === 'function' ? document.querySelector('.menu-layout') : null;
  if(menuLayoutEl){
    if(menuLayoutEl.firstChild) menuLayoutEl.insertBefore(floorCtrlEl, menuLayoutEl.firstChild);
    else menuLayoutEl.appendChild(floorCtrlEl);
  }
  /* Board two-level selection layers (Standard 14): the
     heads-up popup and the right-hand info panel, created once
     here like every floating layer; selectBoardRecord and
     openBoardPanel fill and place them. */
  boardPopupEl = document.createElement('div');
  boardPopupEl.id = 'boardPopup';
  boardPopupEl.className = 'board-popup hidden';
  boardPopupEl.setAttribute('role', 'dialog');
  boardPopupEl.setAttribute('aria-label', 'Record summary');
  document.body.appendChild(boardPopupEl);
  boardPanelEl = document.createElement('aside');
  boardPanelEl.id = 'boardInfoPanel';
  boardPanelEl.className = 'board-info-panel hidden';
  boardPanelEl.setAttribute('aria-label', 'Record details');
  document.body.appendChild(boardPanelEl);
  if(typeof document.addEventListener === 'function'){ document.addEventListener('keydown', handleBoardSelectionKeydown); }
  if(typeof window !== 'undefined' && typeof window.addEventListener === 'function'){
    window.addEventListener('resize', () => {
      applyBlueLayer();
      syncFeedBackStack();
      if(isBoardPopupOpen() && boardSelectedIndex >= 0 && typeof document.querySelector === 'function'){
        positionBoardPopup(document.querySelector(`[data-board-select="${boardSelectedIndex}"]`));
      }
    });
  }
  /* HWFeed root (DEC-0188): the shared component's mount point,
     created once here like every floating control and appended
     to the body; the stylesheet anchors it upper-left below the
     fixed brand mark. It starts hidden: updateHwFeedVisibility
     shows it only while a signed-in session holds a live mount
     and the feed is enabled for the account. The component
     signals its mobile panel state by toggling the 'hwf-open'
     class on its own root node inside this root; the panel
     observer armed here watches for that class, which is what
     lets the shell hide the Standard 6 Back pill while the
     panel is open. */
  hwfeedRootEl = document.createElement('div');
  hwfeedRootEl.id = 'hwfeedRoot';
  hwfeedRootEl.className = 'hwfeed-root hidden';
  document.body.appendChild(hwfeedRootEl);
  hwfeedStartPanelObserver();
  updateHwFeedVisibility('scene-hello');
  const focusSignOutBtn = document.createElement('button');
  focusSignOutBtn.id = 'focusSignOutBtn';
  focusSignOutBtn.type = 'button';
  focusSignOutBtn.className = 'btn ghost small hidden';
  focusSignOutBtn.textContent = 'Sign out';
  focusSignOutBtn.addEventListener('click', () => { signOutFromHub(); });
  const backBtn = $('backToMenu');
  const backParent = backBtn && (backBtn.parentElement || backBtn.parentNode);
  if(backParent && typeof backParent.appendChild === 'function'){
    const headActions = document.createElement('div');
    headActions.className = 'focus-head-actions';
    backParent.appendChild(headActions);
    headActions.appendChild(backBtn);
    headActions.appendChild(focusSignOutBtn);
  } else {
    const focusScene = $('scene-focus');
    if(focusScene){ focusScene.appendChild(focusSignOutBtn); }
  }
  hubSignOutBtns.push(focusSignOutBtn);
  updateSignOutVisibility();
  const accessHost = (document.querySelector && document.querySelector('.access-card')) || $('scene-access');
  if(accessHost){ authPanelEl = createAuthPanel(); accessHost.appendChild(authPanelEl); initAuthFromLocation(); renderAuthPanel(); if(hubAuthMode === 'set-password' && authFormEls){ focusEl(authFormEls.newPwInput); } }
  bindDynamicActions();
}
boot();

