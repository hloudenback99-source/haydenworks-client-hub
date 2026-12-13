/* HW Orb — the shared HaydenWorks canvas orb library.
   One dependency-free JavaScript file (Canvas 2D, no build step).
   Every HW orb surface (HQ Floor Feed orb, engine orb system,
   Affiliate constellation, Client Hub hero, Admin Client Orbit,
   Asset Foundry orbital elements) renders through this file so
   the look stays identical everywhere: surfaces vendor THIS file
   verbatim and never fork their own orb code (Hayden's ruling,
   2026-12-10; design language in HW-FLOOR-FEED-ORB-VIEW-ADDENDUM).

   The contract is the one the Godot proof established: the shell
   owns session, data, and writes; the layer receives records and
   emits selection and hover events; it holds no keys and writes
   nothing.

   Design language (bands are stage as temperature, color is
   state):
   - Orbital bands around a glowing core express stage: the outer
     band is the coldest, the inner band the hottest. A record
     whose state changes migrates visibly across bands (~1.5 s,
     eased, color cross-fading); same-band changes cross-fade only.
   - A floor event on a record flares its dot (pulse, expanding
     ring, dotted trail along its recent orbit arc, thin
     connector to the core, ~2.5 s).
   - An event whose type is in engagementTypes pulls the dot
     into the core and holds it there (default 8 s from first
     sight, refreshed by further engagement events); on release
     it tosses back out to the band its current state assigns.
   - Any dot can be grabbed and dragged (spring weight); held
     settled in one spot past the dwell it re-anchors there
     (view-only, discarded by a band change); any other release
     snaps home on the active theme's snap ease. A press without
     movement is a tap.
   - expandRecord(id) renders the nested Orb model: the record
     as the central orb, its own event history orbiting it,
     the field dimmed behind; collapseRecord() returns.

   Themes (Hayden's stylization ruling, 2026-12-10): the library
   carries two tuned constant sets. 'business' (the default) is
   the corporate register for the five business webapps:
   desaturated palette, calm drift, near-imperceptible twinkle,
   tightened glow, a precise easeOutCubic snap with no overshoot,
   comets off. 'vivid' preserves the original proof tuning
   exactly (saturated palette, easeOutBack snap, comets on) for
   any consumer that is not a business surface. options.theme
   selects the preset; HWOrb.DEFAULTS is the business theme's
   resolved constants, and explicit options still override theme
   values. See ORB-LIBRARY.md for the full tables.

   Background (library 1.2.0): options.background selects the
   backdrop. 'painted' (the default, and the fallback for any
   unknown value) paints the library's own backdrop (near-black
   base, color washes, grain, vignette) into an offscreen canvas
   behind the field. 'transparent' paints no backdrop at all:
   the host page's own background shows through, and only the
   bands, halos, dots, and core render. Hosts choosing
   'transparent' own the contrast: the state colors are tuned
   bright against dark grounds, so a dark host background is
   the supported case. The expanded mode's dimming scrim is an
   overlay, not backdrop, and still paints in both modes.

   Fit and the living pass (library 1.3.0): options.fit selects
   the field layout: 'contain' (the default, and the fallback
   for any unknown value) sizes the field from the smaller
   canvas dimension, as the library always has; 'cover' sizes
   it from the larger dimension, so the constellation covers
   the whole canvas and bleeds off the short edges. Every
   geometry consumer (placement, hit-testing, the nested
   model) reads the same fieldRadius(), so a dot you see is
   the dot you can click in both modes. The rendering is
   softened throughout: dots and the core carry gaussian-soft
   rims from pre-rendered radial sprites (never a per-frame
   filter blur, never shadowBlur in the frame path), every dot
   wears a slight glow in its own state color whose pulse runs
   faster and deeper toward the hot bands, the band tints are
   feathered radial gradients breathing as one slow system,
   and the core itself breathes: a slow inhale/exhale whose
   glow swells on the inhale, deepening and quickening while
   floor activity (recent events, volume) is fresh, settling
   back as the floor quiets. Reduced motion stills every
   pulse; the static frame keeps the soft edges and a fixed
   gentle glow.

   Loading: a plain script tag sets window.HWOrb; in Node the
   same guard fills module.exports under CommonJS, and the repo's
   suites (ESM packages) evaluate the file in a vm context and
   read the global. No module system beyond that guard. */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module && module.exports) module.exports = api;
  if (root) root.HWOrb = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';

  var TAU = Math.PI * 2;
  var GOLDEN = 2.399963;

  /* ---- Tuned constants: the vivid base and the business theme ----
     VIVID is the original proof tuning, preserved exactly.
     BUSINESS is the corporate theme (Hayden's stylization ruling,
     2026-12-10): the vivid set with the feel overrides below.
     DEFAULTS resolves to BUSINESS: it is the library default for
     every consumer that does not name a theme. */
  var VIVID = Object.freeze({
    FIELD_FRAC: 0.46,          /* field radius = 0.46 x min(w, h) */
    BAND_INNER: 0.24,          /* innermost band's inner edge, x field radius */
    BAND_OUTER: 1.0,           /* outermost band's outer edge */
    /* Anchor curves by heat (0 = outermost band, 1 = innermost),
       sampled from the tuned six-band table and interpolated for
       other band counts; six bands reproduce the table exactly. */
    BAND_SIZE_ANCHORS: Object.freeze([0.75, 0.90, 1.00, 1.10, 1.25, 1.45]),
    BAND_BRIGHT_ANCHORS: Object.freeze([0.68, 0.86, 0.95, 1.02, 1.08, 1.15]),
    BAND_HALO_ANCHORS: Object.freeze([0.50, 0.70, 0.85, 1.00, 1.15, 1.30]),
    BAND_SPEED_ANCHORS: Object.freeze([0.016, 0.030, 0.038, 0.046, 0.054, 0.064]), /* rad/s at factor 1 */
    TRAVEL_S: 1.5,             /* band migration, smoothstep */
    FADE_S: 0.8,               /* fade in / out */
    FLARE_S: 2.5,              /* featured flare life */
    TRAIL_SAMPLE_S: 0.055,     /* featured trail sampling */
    TRAIL_MAX: 16,
    ENGAGE_TRAVEL_S: 0.9,      /* pull in / toss back ease */
    DOCK_FRAC: 0.205,          /* dock radius on the core ring, x field radius */
    CORE_FRAC: 0.16,           /* core body radius, x field radius */
    HOLD_MS: 8000,             /* engagement hold from first sight */
    DWELL_MS: 1000,            /* dwell to arm a re-anchor */
    DWELL_RADIUS_PX: 10,
    SETTLE_SPEED_PX: 40,       /* px/s under which a drag counts as settled */
    GRAB_PX: 6,                /* movement past this turns a press into a grab */
    TAP_SLOP_PX: 8,            /* a tap stays within this of its press point */
    SNAP_S: 0.45,              /* snap-back duration */
    SNAP_EASE: 'back',         /* snap easing: easeOutBack (overshoots) */
    DRAG_SPRING_K: 11,         /* drag follow spring, 1 - exp(-K dt) */
    TWINKLE_ALPHA_AMP: 0.16,   /* twinkle: alpha factor (1-A) + A*tw */
    TWINKLE_RADIUS_AMP: 0.06,  /* twinkle: radius factor (1-A) + A*tw */
    HIT_RADIUS_PX: 16,
    HOVER_THROTTLE_S: 0.08,    /* same-dot hover position updates */
    MAX_DOTS: 400,
    EXPAND_CAP: 60,            /* event dots in the nested model */
    SEEN_EVENTS_CAP: 600,      /* event dedupe memory (recordId|type|at) */
    BG_BASE: '#04060c',
    WASH_LEFT: '#1fe2ff', WASH_LEFT_ALPHA: 0.05,
    WASH_RIGHT: '#b388ff', WASH_RIGHT_ALPHA: 0.04,
    CORE_COLOR: '#1fe2ff',
    CORE_GLOW_SCALE: 1,        /* core halo blit diameters, x this */
    RING_ALPHA_EDGE: 0.10,     /* guide rings: outer/inner boundaries */
    RING_ALPHA_INNER: 0.055,   /* guide rings: between bands */
    LABEL_COLOR: '#e6eefb', SUBLABEL_COLOR: '#9db0c6',
    LABEL_SIZE: 13, SUBLABEL_SIZE: 11, LABEL_SPACING_PX: 0,
    FALLBACK_COLOR: '#9db0c6',
    COMETS_DEFAULT: true,      /* ambient comets unless options say no */
    COMET_FIRST_S: 8,          /* no comets before this age */
    COMET_GAP_MIN_S: 7, COMET_GAP_MAX_S: 15,
    COMET_LIFE_S: 1.6, COMET_ALPHA: 0.15,
    /* The living pass (1.3.0): soft edges, per-dot glow, the
       band pulse, and the breathing core. Anchor curves run
       outermost (coldest) to innermost (hottest), sampled like
       the other band curves. */
    SOFT_DISC_SCALE: 1.7,      /* soft-rim sprite diameter, x body diameter */
    GLOW_DIAMETER: 6.0,        /* per-dot glow sprite diameter, x dot radius */
    GLOW_ALPHA: 0.48,          /* per-dot glow strength (before band halo and pulse) */
    BAND_GLOW_PERIOD_ANCHORS: Object.freeze([8.0, 6.8, 5.7, 4.8, 4.0, 3.2]), /* glow pulse period, s */
    BAND_GLOW_DEPTH_ANCHORS: Object.freeze([0.30, 0.35, 0.40, 0.46, 0.52, 0.58]), /* glow pulse depth */
    BAND_TINT_ALPHA: 0.05,     /* band annulus tint peak alpha (feathered gradient) */
    BAND_FEATHER_FRAC: 0.30,   /* band edge feather, x band width */
    BAND_PULSE_PERIOD_S: 6.0,  /* the bands breathe as one system */
    BAND_PULSE_DEPTH: 0.26,    /* band tint intensity oscillation depth */
    BREATH_PERIOD_S: 4.4,      /* the core's breath at rest, s */
    BREATH_PERIOD_ACTIVE_S: 3.0, /* the core's breath while the floor is active, s */
    BREATH_DEPTH: 0.45,        /* core glow swell depth at rest */
    BREATH_DEPTH_ACTIVE: 0.70, /* core glow swell depth while active */
    BREATH_SWELL: 0.24,        /* core halo diameter swell across the breath */
    ACTIVITY_WINDOW_S: 20,     /* a first-sight event keeps the floor active this long, s */
    /* The canonical HW state palette for this theme. A caller's
       state definitions override per state; a state that omits
       its color (or alpha) inherits the theme's entry here. */
    STATES: Object.freeze({
      staged: Object.freeze({ color: '#1fe2ff' }),
      approved: Object.freeze({ color: '#3ddc84' }),
      contacted: Object.freeze({ color: '#d7b36a' }),
      replied: Object.freeze({ color: '#b388ff' }),
      booked: Object.freeze({ color: '#f4f7fd' }),
      archived: Object.freeze({ color: '#9db0c6', alpha: 0.5 }),
    }),
  });

  /* The business theme: desaturated corporate palette (hues keep
     their identity), drift at half speed, twinkle near-off,
     glow tightened to roughly half, flattened dot sizing, finer
     quieter guide rings, a precise cubic snap, a softer drag
     spring, comets off, and smaller letter-spaced core labels. */
  var BUSINESS = Object.freeze(Object.assign({}, VIVID, {
    BAND_SIZE_ANCHORS: Object.freeze([0.92, 0.96, 1.00, 1.04, 1.08, 1.12]),
    BAND_BRIGHT_ANCHORS: Object.freeze([0.85, 0.90, 0.95, 1.00, 1.03, 1.06]),
    BAND_HALO_ANCHORS: Object.freeze([0.25, 0.35, 0.43, 0.50, 0.58, 0.65]),
    BAND_SPEED_ANCHORS: Object.freeze([0.008, 0.015, 0.019, 0.023, 0.027, 0.032]),
    SNAP_S: 0.5,
    SNAP_EASE: 'cubic',        /* easeOutCubic: precise, never overshoots */
    DRAG_SPRING_K: 7,
    TWINKLE_ALPHA_AMP: 0.04,
    TWINKLE_RADIUS_AMP: 0.01,
    WASH_LEFT: '#7fb3c8', WASH_LEFT_ALPHA: 0.04,
    WASH_RIGHT: '#9a86c4', WASH_RIGHT_ALPHA: 0.03,
    CORE_COLOR: '#7fb3c8',     /* restrained slate-cyan */
    CORE_GLOW_SCALE: 0.5,
    RING_ALPHA_EDGE: 0.067,
    RING_ALPHA_INNER: 0.037,
    LABEL_COLOR: '#aeb9c8', SUBLABEL_COLOR: '#8494a7',
    LABEL_SIZE: 11, SUBLABEL_SIZE: 10, LABEL_SPACING_PX: 2,
    FALLBACK_COLOR: '#8b98a8',
    COMETS_DEFAULT: false,
    /* The living pass, corporate register: the glow stays
       slight, the band pulse slower and shallower, the breath
       slower and calmer than the vivid set. */
    SOFT_DISC_SCALE: 1.5,
    GLOW_DIAMETER: 5.0,
    GLOW_ALPHA: 0.30,
    BAND_GLOW_PERIOD_ANCHORS: Object.freeze([9.0, 7.6, 6.4, 5.4, 4.5, 3.6]),
    BAND_GLOW_DEPTH_ANCHORS: Object.freeze([0.22, 0.27, 0.32, 0.38, 0.44, 0.50]),
    BAND_TINT_ALPHA: 0.06,
    BAND_PULSE_PERIOD_S: 7.0,
    BAND_PULSE_DEPTH: 0.16,
    BREATH_PERIOD_S: 4.8,
    BREATH_PERIOD_ACTIVE_S: 3.4,
    BREATH_DEPTH: 0.35,
    BREATH_DEPTH_ACTIVE: 0.60,
    BREATH_SWELL: 0.16,
    STATES: Object.freeze({
      staged: Object.freeze({ color: '#6fa8bf' }),
      approved: Object.freeze({ color: '#5da87c' }),
      contacted: Object.freeze({ color: '#bfa26e' }),
      replied: Object.freeze({ color: '#9a86c4' }),
      booked: Object.freeze({ color: '#dfe6f2' }),
      archived: Object.freeze({ color: '#8b98a8', alpha: 0.45 }),
    }),
  }));

  var THEMES = Object.freeze({ business: BUSINESS, vivid: VIVID });
  var DEFAULTS = BUSINESS;

  /* The soft-rim sprite profile (1.3.0): a radial gradient that
     holds full strength through the body's heart, then falls
     away gaussian-style to nothing at the sprite's edge. Dots
     and cores blit it under their body disc at SOFT_DISC_SCALE
     times the body diameter, so the visible rim feathers out
     past the disc instead of ending on a hard circle. Stops are
     [offset, alpha] pairs; shared by both themes. */
  var SOFT_STOPS = Object.freeze([[0, 1], [0.55, 1], [0.78, 0.40], [1, 0]]);

  /* ---- Small utilities ---- */

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smoothstep(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function easeOutCubic(t) {
    var u = 1 - clamp(t, 0, 1);
    return 1 - u * u * u;
  }
  function easeOutBack(t) {
    var u = clamp(t, 0, 1) - 1;
    return 1 + 2.70158 * u * u * u + 1.70158 * u * u;
  }
  function moveToward(v, target, step) {
    if (v < target) return Math.min(target, v + step);
    if (v > target) return Math.max(target, v - step);
    return v;
  }
  function wrapAngle(a) {
    a = a % TAU;
    return a < 0 ? a + TAU : a;
  }

  /* Deterministic placement from the record id: an FNV-1a hash
     through an integer avalanche, so similar ids do not clump and
     a refresh never reshuffles the field. The placement slices
     mirror the reference build's draws exactly. */
  function hashId(id) {
    var s = String(id);
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
    h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
    h = h ^ (h >>> 16);
    return h >>> 0;
  }
  function placement(id) {
    var h = hashId(id);
    return {
      angle: (h % 3600) / 10 * Math.PI / 180,
      jitter: (Math.floor(h / 7) % 1000) / 1000,
      sfactor: 0.75 + (Math.floor(h / 13) % 50) / 100,
      ssign: (Math.floor(h / 29) % 2 === 0) ? -1 : 1,
      size: 2.4 + (Math.floor(h / 17) % 20) / 10,
      twPhase: (Math.floor(h / 23) % 628) / 100,
      twSpeed: 0.8 + (Math.floor(h / 31) % 10) / 10,
    };
  }

  function parseColor(hex) {
    if (typeof hex !== 'string') return null;
    var m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
    if (!m) return null;
    var n = parseInt(m[1], 16);
    return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255 };
  }
  function rgba(c, a) {
    return 'rgba(' + Math.round(clamp(c.r, 0, 1) * 255) + ',' + Math.round(clamp(c.g, 0, 1) * 255) + ',' + Math.round(clamp(c.b, 0, 1) * 255) + ',' + clamp(a, 0, 1).toFixed(4) + ')';
  }
  function lerpColor(a, b, t) {
    return { r: lerp(a.r, b.r, t), g: lerp(a.g, b.g, t), b: lerp(a.b, b.b, t) };
  }
  function brighten(c, f) {
    return { r: Math.min(c.r * f, 1), g: Math.min(c.g * f, 1), b: Math.min(c.b * f, 1) };
  }
  /* Sample an anchor curve at heat in [0, 1] (piecewise linear). */
  function anchorAt(anchors, heat) {
    var x = clamp(heat, 0, 1) * (anchors.length - 1);
    var i = Math.floor(x);
    if (i >= anchors.length - 1) return anchors[anchors.length - 1];
    return lerp(anchors[i], anchors[i + 1], x - i);
  }

  /* ---- The orb instance ---- */

  function create(canvas, options) {
    if (!canvas || typeof canvas.getContext !== 'function') {
      throw new Error('HWOrb.create: a canvas element is required');
    }
    var opts = options || {};
    var ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('HWOrb.create: canvas 2d context unavailable');

    /* Environment seam: browsers use the real globals; tests
       inject a fake clock, frame pump, and canvas factory. Every
       entry is optional and guarded. */
    var env = opts.env || {};
    var nowFn = typeof env.now === 'function' ? env.now : function () {
      return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    };
    var rafFn = typeof env.raf === 'function' ? env.raf : (typeof requestAnimationFrame !== 'undefined' ? requestAnimationFrame : null);
    var cafFn = typeof env.caf === 'function' ? env.caf : (typeof cancelAnimationFrame !== 'undefined' ? cancelAnimationFrame : null);
    var dprFn = typeof env.dpr === 'function' ? env.dpr : function () {
      return (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    };
    var createCanvasFn = typeof env.createCanvas === 'function' ? env.createCanvas : function (w, h) {
      if (typeof document === 'undefined' || !document.createElement) return null;
      var c = document.createElement('canvas');
      c.width = w; c.height = h;
      return c;
    };
    var docRef = env.document || (typeof document !== 'undefined' ? document : null);

    /* Reduced motion: honored from the OS unless the caller
       forces it either way (options.reducedMotion true/false). */
    var reduced;
    if (typeof opts.reducedMotion === 'boolean') reduced = opts.reducedMotion;
    else {
      reduced = false;
      try {
        var mm = typeof env.matchMedia === 'function' ? env.matchMedia
          : (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia.bind(window) : null);
        if (mm) reduced = !!mm('(prefers-reduced-motion: reduce)').matches;
      } catch (e) { reduced = false; }
    }

    /* Theme: options.theme names a preset ('business' is the
       default and the fallback for any unknown name); every
       constant below resolves through the chosen theme, and
       explicit options still override theme values. */
    var D = opts.theme === 'vivid' ? THEMES.vivid : THEMES.business;

    /* Background: 'transparent' skips the backdrop entirely (see
       the header note); anything else resolves to 'painted'. */
    var backgroundMode = opts.background === 'transparent' ? 'transparent' : 'painted';

    /* Fit (1.3.0): 'contain' sizes the field from the smaller
       canvas dimension, as the library always has; 'cover'
       sizes it from the larger, so the constellation covers
       the whole canvas and bleeds off the short edges. Any
       other value resolves to 'contain'. */
    var fitMode = opts.fit === 'cover' ? 'cover' : 'contain';

    /* ---- Configuration ---- */
    var bandDefsIn = Array.isArray(opts.bands) && opts.bands.length ? opts.bands : [{ key: 'field', label: 'Field' }];
    var bandCount = bandDefsIn.length;
    var bandWidth = (D.BAND_OUTER - D.BAND_INNER) / bandCount;
    /* Band i runs outermost (i = 0) to innermost. The anchor
       curves are indexed by position p = i/(n-1) along that same
       run: anchors[0] is the outermost (coldest) band's value and
       anchors[last] the innermost (hottest), so six bands
       reproduce the tuned table exactly and any other count
       interpolates it. A band definition may override any of
       lo/hi/sizeScale/brightness/halo/speed explicitly. */
    var bands = bandDefsIn.map(function (b, i) {
      var p = bandCount === 1 ? 1 : i / (bandCount - 1);
      var hi = (typeof b.hi === 'number') ? b.hi : D.BAND_OUTER - i * bandWidth;
      var lo = (typeof b.lo === 'number') ? b.lo : hi - bandWidth;
      return {
        key: String(b.key), label: b.label || String(b.key), lo: lo, hi: hi,
        sizeScale: typeof b.sizeScale === 'number' ? b.sizeScale : anchorAt(D.BAND_SIZE_ANCHORS, p),
        brightness: typeof b.brightness === 'number' ? b.brightness : anchorAt(D.BAND_BRIGHT_ANCHORS, p),
        halo: typeof b.halo === 'number' ? b.halo : anchorAt(D.BAND_HALO_ANCHORS, p),
        speed: typeof b.speed === 'number' ? b.speed : anchorAt(D.BAND_SPEED_ANCHORS, p),
        glowPeriod: typeof b.glowPeriod === 'number' ? b.glowPeriod : anchorAt(D.BAND_GLOW_PERIOD_ANCHORS, p),
        glowDepth: typeof b.glowDepth === 'number' ? b.glowDepth : anchorAt(D.BAND_GLOW_DEPTH_ANCHORS, p),
      };
    });
    var bandIndexByKey = {};
    bands.forEach(function (b, i) { bandIndexByKey[b.key] = i; });

    var stateDefs = {};
    var stateOrder = Object.keys(opts.states || {});
    stateOrder.forEach(function (key) {
      var s = opts.states[key] || {};
      var themeState = (D.STATES && D.STATES[key]) || {};
      stateDefs[key] = {
        band: typeof bandIndexByKey[s.band] === 'number' ? bandIndexByKey[s.band] : 0,
        color: parseColor(s.color) || parseColor(themeState.color) || parseColor(D.FALLBACK_COLOR),
        alpha: typeof s.alpha === 'number' ? s.alpha : (typeof themeState.alpha === 'number' ? themeState.alpha : 1),
      };
    });
    var defaultState = opts.defaultState && stateDefs[opts.defaultState] ? opts.defaultState
      : (stateOrder.length ? stateOrder[0] : null);

    var familyColors = {};
    Object.keys(opts.families || {}).forEach(function (k) {
      familyColors[k] = parseColor(opts.families[k]) || parseColor(D.FALLBACK_COLOR);
    });
    var eventFamilies = opts.eventFamilies || {};
    var fallbackRGB = parseColor(D.FALLBACK_COLOR);

    var coreOpt = opts.core || {};
    var coreColor = parseColor(coreOpt.color) || parseColor(D.CORE_COLOR);
    var coreInkRGB = parseColor('#f4f7fd'); /* the core's bright heart, both themes */
    var coreLabel = typeof coreOpt.label === 'string' ? coreOpt.label : '';
    var coreSublabel = typeof coreOpt.sublabel === 'string' ? coreOpt.sublabel : '';

    var engagement = {};
    (Array.isArray(opts.engagementTypes) ? opts.engagementTypes : []).forEach(function (t) { engagement[String(t)] = true; });
    var holdS = (typeof opts.holdMs === 'number' ? opts.holdMs : D.HOLD_MS) / 1000;
    var dwellS = (typeof opts.dwellMs === 'number' ? opts.dwellMs : D.DWELL_MS) / 1000;
    var grabPx = typeof opts.dragThresholdPx === 'number' ? opts.dragThresholdPx : D.GRAB_PX;
    var tapSlopPx = typeof opts.tapSlopPx === 'number' ? opts.tapSlopPx : D.TAP_SLOP_PX;
    var hitRadiusPx = typeof opts.hitRadiusPx === 'number' ? opts.hitRadiusPx : D.HIT_RADIUS_PX;
    var maxDots = typeof opts.maxDots === 'number' ? opts.maxDots : D.MAX_DOTS;
    var expandCap = typeof opts.expandCap === 'number' ? opts.expandCap : D.EXPAND_CAP;
    var cometsOn = (typeof opts.comets === 'boolean' ? opts.comets : D.COMETS_DEFAULT) && !reduced;

    var onSelect = typeof opts.onSelect === 'function' ? opts.onSelect : null;
    var onHover = typeof opts.onHover === 'function' ? opts.onHover : null;
    var onExpand = typeof opts.onExpand === 'function' ? opts.onExpand : null;
    var onCollapse = typeof opts.onCollapse === 'function' ? opts.onCollapse : null;

    /* ---- Instance state ---- */
    var destroyed = false;
    var dots = [];               /* live + leaving dot objects */
    var dotsById = {};
    var recordsMeta = {};        /* id -> latest record (label, statusLine, events, state) */
    var totalRecords = 0;
    var thinnedCount = 0;
    var volume = 0;
    var lastEventAt = null;      /* library time of the most recent first-sight field event */
    var time = 0;                /* seconds, accumulated frame time */
    var seenEvents = {};         /* dedupe key -> true */
    var seenOrder = [];          /* FIFO for the dedupe cap */
    var dockCounter = 0;
    var mode = 'field';          /* 'field' | 'expanded' */
    var expandedId = null;

    var cssW = 0, cssH = 0, dpr = 1;
    var bgCanvas = null;
    var bandGradients = [];      /* band index -> feathered tint gradient, rebuilt on resize */
    var sprites = {};            /* color key -> glow sprite canvas */
    var softSprites = {};        /* color key -> soft-rim sprite canvas */

    var rafId = null;
    var lastNow = null;
    var manualPaused = false;
    var autoPaused = false;
    var running = false;

    /* Pointer machine (single pointer, mirroring the reference):
       a press records its dot by id; movement past grabPx
       promotes it to a grab; the dwell fields track the settled
       candidate spot while a grab is held. */
    var press = null;            /* {id, kind, x0, y0, lastX, lastY, offsetX, offsetY, prevTargetX, prevTargetY, dragging, noGrab} */
    var candSpot = null;         /* {x, y} canvas CSS px */
    var candTime = 0;
    var dwellArmed = false;
    var hoverId = null;
    var hoverLastEmit = -1;

    var comet = null;            /* {x, y, vx, vy, age, life} */
    var cometClock = 0;
    var cometNext = 9.0;

    /* ---- Geometry ---- */
    function center() { return { x: cssW / 2, y: cssH / 2 }; }
    /* The one layout input every consumer shares: placement,
       hit-testing, docking, and the nested model all read this,
       so 'cover' and 'contain' can never disagree about where
       a dot is. */
    function fieldRadius() {
      var dim = fitMode === 'cover' ? Math.max(cssW, cssH) : Math.min(cssW, cssH);
      return D.FIELD_FRAC * dim;
    }
    function targetRadius(bandIdx, jitter) {
      var b = bands[bandIdx];
      return b.lo + (0.14 + 0.72 * jitter) * (b.hi - b.lo);
    }

    /* ---- Dot model ---- */
    function makeDot(id, stateKey) {
      var p = placement(id);
      var sd = stateDefs[stateKey];
      var band = sd.band;
      var r = targetRadius(band, p.jitter);
      return {
        id: id, state: stateKey, band: band,
        angle: p.angle, jitter: p.jitter, sfactor: p.sfactor, ssign: p.ssign,
        size: p.size, twPhase: p.twPhase, twSpeed: p.twSpeed,
        radius: r, radiusFrom: r, radiusTo: r, travel: 1,
        colFrom: { r: sd.color.r, g: sd.color.g, b: sd.color.b },
        alpha: 0, alphaTarget: 1, leaving: false, flare: 0,
        engageT: 0, engagedUntil: -1, dockSlot: 0,
        anchor: null, anchorAngle: 0,
        grabPos: null, snapT: 1, snapFrom: null,
        trail: [], trailAccum: 0,
        renderPos: { x: 0, y: 0 },
      };
    }
    function baseColor(d) {
      var sd = stateDefs[d.state];
      return lerpColor(d.colFrom, sd.color, smoothstep(d.travel));
    }
    function stateAlpha(d) { return stateDefs[d.state].alpha; }

    function homePosition(d) {
      var c = center(), R = fieldRadius();
      /* A gentle radial breathing rides the orbit; reduced
         motion stills it with the rest of the drift. */
      var breathe = reduced ? 1 : 1 + 0.015 * Math.sin(time * 0.6 + d.angle * 3);
      if (d.anchor) {
        var ar = R * d.anchor.radius * (reduced ? 1 : 1 + 0.015 * Math.sin(time * 0.6 + d.anchorAngle * 3));
        return { x: c.x + Math.cos(d.anchorAngle) * ar, y: c.y + Math.sin(d.anchorAngle) * ar };
      }
      var r = R * d.radius * breathe;
      return { x: c.x + Math.cos(d.angle) * r, y: c.y + Math.sin(d.angle) * r };
    }
    function dockPosition(d) {
      var c = center(), R = fieldRadius();
      var ang = d.dockSlot * GOLDEN + time * 0.05;
      return { x: c.x + Math.cos(ang) * R * D.DOCK_FRAC, y: c.y + Math.sin(ang) * R * D.DOCK_FRAC };
    }
    /* The position everything renders and picks at. Precedence:
       an active snap (the theme's snap ease chasing home), then a live
       grab's spring position, then the anchor or orbital home;
       engagement lerps the result toward the dock. */
    function renderPosition(d) {
      var home = homePosition(d);
      var base = home;
      if (d.snapT < 1 && d.snapFrom) {
        var e = D.SNAP_EASE === 'cubic' ? easeOutCubic(d.snapT) : easeOutBack(d.snapT);
        base = { x: lerp(d.snapFrom.x, home.x, e), y: lerp(d.snapFrom.y, home.y, e) };
      } else if (press && press.dragging && press.id === d.id && d.grabPos) {
        base = d.grabPos;
      }
      if (d.engageT > 0) {
        var dp = dockPosition(d);
        var ee = smoothstep(d.engageT);
        base = { x: lerp(base.x, dp.x, ee), y: lerp(base.y, dp.y, ee) };
      }
      return base;
    }
    /* The dot glow's pulse factor for this dot's band: a sine
       between (1 - depth) and 1 at the band's own period, phased
       per dot so the field never pulses in lockstep. The period
       shortens and the depth grows toward the hot bands (the
       BAND_GLOW anchors run outer to inner), so a booked dot's
       glow visibly breathes faster than an archived one's.
       Reduced motion parks the factor at its midpoint: a fixed
       gentle glow, no oscillation. */
    function glowPulseFor(d) {
      var band = bands[d.band];
      if (reduced) return 1 - band.glowDepth / 2;
      var wave = 0.5 + 0.5 * Math.sin(TAU * time / band.glowPeriod + d.twPhase);
      return (1 - band.glowDepth) + band.glowDepth * wave;
    }
    function dotRender(d) {
      var base = baseColor(d);
      var band = bands[d.band];
      var tw = reduced ? 1 : 0.5 + 0.5 * Math.sin(time * d.twSpeed + d.twPhase);
      var a = clamp(stateAlpha(d) * d.alpha * ((1 - D.TWINKLE_ALPHA_AMP) + D.TWINKLE_ALPHA_AMP * tw) * (1 + 0.4 * d.flare), 0, 1);
      return {
        pos: d.renderPos,
        rgb: brighten(base, band.brightness),
        alpha: a,
        radius: d.size * band.sizeScale * ((1 - D.TWINKLE_RADIUS_AMP) + D.TWINKLE_RADIUS_AMP * tw) * (1 + 1.6 * d.flare),
        flare: d.flare, band: d.band,
        glow: glowPulseFor(d),
      };
    }

    /* ---- Data ---- */
    function resolveState(key) {
      if (key && stateDefs[key]) return key;
      return defaultState;
    }

    function beginTravel(d, newState) {
      d.colFrom = baseColor(d);
      d.radiusFrom = d.radius;
      d.state = newState;
      d.band = stateDefs[newState].band;
      d.radiusTo = targetRadius(d.band, d.jitter);
      d.travel = reduced ? 1 : 0;
      if (reduced) d.radius = d.radiusTo;
      d.anchor = null; /* a real stage change discards the view-only re-anchor */
    }

    function setData(data) {
      if (destroyed || !data) return;
      var records = Array.isArray(data.records) ? data.records : [];
      if (typeof data.volume === 'number') volume = data.volume;
      totalRecords = records.length;

      /* Honest thinning: over the cap, the hottest records
         render (innermost band first; deterministic hash order
         inside a band) and the rest are counted, never silently
         dropped: stats().thinned carries the count. */
      var decorated = records.map(function (rec, i) {
        var st = resolveState(rec && rec.state);
        return { rec: rec, i: i, state: st, band: st ? stateDefs[st].band : 0, h: hashId(rec && rec.id) };
      });
      decorated.sort(function (a, b) { return (b.band - a.band) || (a.h - b.h) || (a.i - b.i); });
      var kept = decorated.slice(0, maxDots);
      thinnedCount = records.length - kept.length;
      var keptIds = {};
      kept.forEach(function (k) { if (k.rec && k.rec.id != null) keptIds[String(k.rec.id)] = true; });

      recordsMeta = {};
      records.forEach(function (rec) {
        if (!rec || rec.id == null) return;
        recordsMeta[String(rec.id)] = {
          id: String(rec.id), state: resolveState(rec.state),
          label: typeof rec.label === 'string' ? rec.label : '',
          statusLine: typeof rec.statusLine === 'string' ? rec.statusLine : '',
          events: Array.isArray(rec.events) ? rec.events.slice() : [],
        };
      });

      var seen = {};
      kept.forEach(function (k) {
        var rec = k.rec;
        if (!rec || rec.id == null) return;
        var id = String(rec.id);
        if (seen[id]) return;
        seen[id] = true;
        var st = k.state;
        if (!st) return;
        var d = dotsById[id];
        if (d) {
          if (d.leaving) { d.leaving = false; d.alphaTarget = 1; }
          if (d.state !== st) beginTravel(d, st);
        } else {
          d = makeDot(id, st);
          if (reduced) d.alpha = 1;
          dots.push(d);
          dotsById[id] = d;
        }
      });
      /* Records missing from the payload fade out at their band
         and are then dropped. */
      dots.forEach(function (d) {
        if (!seen[d.id] && !d.leaving) {
          d.leaving = true;
          d.alphaTarget = 0;
          d.engagedUntil = -1;
          d.engageT = reduced ? 0 : d.engageT;
          if (press && press.id === d.id) press = null;
        }
      });
      if (mode === 'expanded' && expandedId && !recordsMeta[expandedId]) {
        mode = 'field'; expandedId = null;
        if (onCollapse) onCollapse();
      }

      /* Field events: first sight only (dedupe by
         recordId|type|at, which is what makes "first sight"
         exact across a caller's periodic re-sends of the same
         events page). A new event flares its record's dot; an
         engagement-type event also starts or refreshes the
         core hold. */
      var events = Array.isArray(data.events) ? data.events : [];
      events.forEach(function (ev) {
        if (!ev || ev.recordId == null) return;
        var rid = String(ev.recordId);
        var key = rid + '|' + String(ev.type || '') + '|' + String(ev.at || '');
        if (seenEvents[key]) return;
        seenEvents[key] = true;
        /* A first-sight event is floor activity: it wakes the
           core's breath (see coreIntensity) for the activity
           window. Re-sends of the same event do not count,
           which is what the dedupe above guarantees. */
        lastEventAt = time;
        seenOrder.push(key);
        if (seenOrder.length > D.SEEN_EVENTS_CAP) {
          var old = seenOrder.shift();
          delete seenEvents[old];
        }
        var d = dotsById[rid];
        if (!d || d.leaving) return;
        d.flare = 1;
        if (engagement[String(ev.type || '')]) {
          if (d.engagedUntil < 0) {
            d.dockSlot = dockCounter++;
            if (press && press.id === rid) {
              /* The pull takes the dot: no tap, no grab. */
              if (d.grabPos) snapHome(d);
              press = null;
              candSpot = null; candTime = 0; dwellArmed = false;
            }
          }
          d.engagedUntil = time + holdS;
          if (reduced) d.engageT = 1;
        }
      });
    }

    /* ---- Nested model (expand / collapse) ---- */
    function expandRecord(id) {
      if (destroyed || id == null) return false;
      var key = String(id);
      if (!recordsMeta[key]) return false;
      mode = 'expanded';
      expandedId = key;
      if (onExpand) onExpand(key);
      return true;
    }
    function collapseRecord() {
      if (destroyed || mode !== 'expanded') return false;
      mode = 'field';
      expandedId = null;
      if (onCollapse) onCollapse();
      return true;
    }

    /* ---- Pointer machine ---- */
    function eventPoint(e) {
      var rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : { left: 0, top: 0 };
      return { x: (e.clientX || 0) - rect.left, y: (e.clientY || 0) - rect.top };
    }
    function dotAt(pos) {
      var best = null, bestDist = hitRadiusPx;
      for (var i = 0; i < dots.length; i++) {
        var d = dots[i];
        if (d.leaving) continue;
        var dx = pos.x - d.renderPos.x, dy = pos.y - d.renderPos.y;
        var dist = Math.sqrt(dx * dx + dy * dy);
        if (dist <= bestDist) { bestDist = dist; best = d; }
      }
      return best;
    }
    function snapHome(d) {
      if (d.grabPos) { d.snapFrom = { x: d.grabPos.x, y: d.grabPos.y }; d.snapT = reduced ? 1 : 0; }
    }
    function emitHover(id, point) {
      hoverId = id;
      hoverLastEmit = time;
      if (onHover) onHover(id, point || null);
    }

    function onPointerDown(e) {
      if (destroyed || mode !== 'field') return;
      var kind = e.pointerType === 'touch' ? 'touch' : 'mouse';
      var pos = eventPoint(e);
      press = null; candSpot = null; candTime = 0; dwellArmed = false;
      var d = dotAt(pos);
      if (!d) return;
      press = {
        id: d.id, kind: kind, x0: pos.x, y0: pos.y, lastX: pos.x, lastY: pos.y,
        offsetX: pos.x - d.renderPos.x, offsetY: pos.y - d.renderPos.y,
        /* The grab target starts at the dot's own position
           (pointer minus the press offset), so its speed reads
           zero until the pointer actually moves it. */
        prevTargetX: d.renderPos.x, prevTargetY: d.renderPos.y,
        dragging: false,
        noGrab: d.engagedUntil > time || d.engageT > 0,
      };
      d.grabPos = { x: d.renderPos.x, y: d.renderPos.y };
      d.snapT = 1; d.snapFrom = null;
      if (canvas.setPointerCapture && e.pointerId != null) {
        try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* capture is a nicety */ }
      }
    }
    function onPointerMove(e) {
      if (destroyed) return;
      var kind = e.pointerType === 'touch' ? 'touch' : 'mouse';
      var pos = eventPoint(e);
      if (press && press.kind === kind) {
        press.lastX = pos.x; press.lastY = pos.y;
        if (!press.dragging && !press.noGrab) {
          var dx = pos.x - press.x0, dy = pos.y - press.y0;
          if (Math.sqrt(dx * dx + dy * dy) > grabPx) press.dragging = true;
        }
        return;
      }
      if (press) return;
      if (mode !== 'field') return;
      /* Hover: mouse only; touch has no hover. */
      if (kind !== 'mouse' || !onHover) return;
      var d = dotAt(pos);
      var id = d ? d.id : null;
      if (id !== hoverId) emitHover(id, pos);
      else if (id !== null && time - hoverLastEmit > D.HOVER_THROTTLE_S) emitHover(id, pos);
    }
    function onPointerUp(e, canceled) {
      if (destroyed || !press) return;
      var kind = e.pointerType === 'touch' ? 'touch' : 'mouse';
      if (kind !== press.kind) return;
      var pos = eventPoint(e);
      var d = dotsById[press.id];
      var wasDragging = press.dragging;
      var pressId = press.id, pressKind = press.kind;
      var x0 = press.x0, y0 = press.y0;
      press = null;
      if (!d) { candSpot = null; candTime = 0; dwellArmed = false; return; }
      if (canceled) {
        /* The browser reclaimed the gesture (a vertical scroll
           under pan-y): no tap, no re-anchor, snap home. */
        if (wasDragging) snapHome(d);
        d.grabPos = null;
        candSpot = null; candTime = 0; dwellArmed = false;
        return;
      }
      if (!wasDragging) {
        var dx = pos.x - x0, dy = pos.y - y0;
        if (Math.sqrt(dx * dx + dy * dy) <= tapSlopPx) {
          var hit = dotAt(pos);
          if (hit && hit.id === pressId && onSelect) {
            onSelect(pressId, { kind: pressKind, x: pos.x, y: pos.y });
          }
        }
        d.grabPos = null;
        return;
      }
      /* A grab releases: on an armed dwell spot it re-anchors
         there (view-only; the record's stage and band never
         move); anywhere else it snaps elastically home. */
      if (dwellArmed && candSpot) {
        var c = center(), R = fieldRadius();
        var relX = candSpot.x - c.x, relY = candSpot.y - c.y;
        var ang = Math.atan2(relY, relX);
        var rad = clamp(Math.sqrt(relX * relX + relY * relY) / (R || 1), 0.05, 1.05);
        d.anchor = { angle: ang, radius: rad };
        d.anchorAngle = ang;
        d.grabPos = null;
      } else {
        snapHome(d);
        d.grabPos = null;
      }
      candSpot = null; candTime = 0; dwellArmed = false;
    }
    function onPointerLeave() {
      if (hoverId !== null) emitHover(null, null);
    }

    /* The held side of a grab: spring the dot's grab position
       toward the pointer (with lag, so the dot has weight), and
       run the dwell candidate. The candidate is the grab target;
       it resets whenever the target moves fast or strays more
       than DWELL_RADIUS_PX from it, which is what makes dragging
       away cancel a pending re-anchor. */
    function updateGrab(dt) {
      if (!press || !press.dragging) return;
      var d = dotsById[press.id];
      if (!d) { press = null; return; }
      var tx = press.lastX - press.offsetX, ty = press.lastY - press.offsetY;
      if (!d.grabPos) d.grabPos = { x: tx, y: ty };
      else {
        var k = 1 - Math.exp(-D.DRAG_SPRING_K * dt);
        d.grabPos = { x: lerp(d.grabPos.x, tx, k), y: lerp(d.grabPos.y, ty, k) };
      }
      var speed = 0;
      if (dt > 0) {
        var mdx = tx - press.prevTargetX, mdy = ty - press.prevTargetY;
        speed = Math.sqrt(mdx * mdx + mdy * mdy) / dt;
      }
      press.prevTargetX = tx; press.prevTargetY = ty;
      if (speed < D.SETTLE_SPEED_PX) {
        if (!candSpot || Math.sqrt((tx - candSpot.x) * (tx - candSpot.x) + (ty - candSpot.y) * (ty - candSpot.y)) > D.DWELL_RADIUS_PX) {
          candSpot = { x: tx, y: ty };
          candTime = 0;
          dwellArmed = false;
        } else {
          candTime += dt;
          if (candTime >= dwellS) dwellArmed = true;
        }
      } else {
        candSpot = { x: tx, y: ty };
        candTime = 0;
        dwellArmed = false;
      }
    }

    /* ---- Comets: rare, faint, thin streaks. Pure decoration,
       kept visually distinct from the data: elongated and fast,
       a tapered line with no glow head. Sparse by rule (one
       alive at most, 7 to 15 s between), never in the first
       seconds, never while a flare is featured, and never over
       an empty field. ---- */
    function updateComet(dt) {
      if (!cometsOn) return;
      if (comet) {
        comet.age += dt;
        if (comet.age >= comet.life) {
          comet = null;
          cometClock = 0;
          cometNext = D.COMET_GAP_MIN_S + Math.random() * (D.COMET_GAP_MAX_S - D.COMET_GAP_MIN_S);
          return;
        }
        comet.x += comet.vx * dt;
        comet.y += comet.vy * dt;
        return;
      }
      if (time < D.COMET_FIRST_S) return;
      var anyLive = false, anyFlare = false;
      for (var i = 0; i < dots.length; i++) {
        if (!dots[i].leaving) anyLive = true;
        if (dots[i].flare > 0.05) anyFlare = true;
      }
      if (!anyLive || anyFlare) { cometClock = 0; return; }
      cometClock += dt;
      if (cometClock < cometNext) return;
      var side = Math.floor(Math.random() * 4);
      var sx = 0, sy = 0, tx2 = 0, ty2 = 0;
      if (side === 0) { sx = -30; sy = Math.random() * cssH; tx2 = cssW + 30; ty2 = Math.random() * cssH; }
      else if (side === 1) { sx = cssW + 30; sy = Math.random() * cssH; tx2 = -30; ty2 = Math.random() * cssH; }
      else if (side === 2) { sx = Math.random() * cssW; sy = -30; tx2 = Math.random() * cssW; ty2 = cssH + 30; }
      else { sx = Math.random() * cssW; sy = cssH + 30; tx2 = Math.random() * cssW; ty2 = -30; }
      comet = {
        x: sx, y: sy,
        vx: (tx2 - sx) / D.COMET_LIFE_S, vy: (ty2 - sy) / D.COMET_LIFE_S,
        age: 0, life: D.COMET_LIFE_S,
      };
    }

    /* ---- Frame update ---- */
    function update(dt) {
      time += dt;
      var dead = [];
      for (var i = 0; i < dots.length; i++) {
        var d = dots[i];
        var band = bands[d.band];
        if (!reduced) {
          var sp = band.speed * d.sfactor * d.ssign;
          d.angle = wrapAngle(d.angle + sp * dt);
          if (d.anchor) d.anchorAngle = wrapAngle(d.anchorAngle + sp * dt);
        }
        if (d.travel < 1) {
          d.travel = Math.min(1, d.travel + dt / D.TRAVEL_S);
          d.radius = lerp(d.radiusFrom, d.radiusTo, smoothstep(d.travel));
        }
        d.alpha = reduced ? d.alphaTarget : moveToward(d.alpha, d.alphaTarget, dt / D.FADE_S);
        if (d.leaving && d.alpha <= 0.001) dead.push(d);
        if (d.flare > 0) d.flare = Math.max(0, d.flare - dt / D.FLARE_S);
        if (d.engagedUntil > 0) {
          if (time <= d.engagedUntil) {
            d.engageT = reduced ? 1 : Math.min(1, d.engageT + dt / D.ENGAGE_TRAVEL_S);
          } else {
            d.engageT = reduced ? 0 : Math.max(0, d.engageT - dt / D.ENGAGE_TRAVEL_S);
            if (d.engageT <= 0) d.engagedUntil = -1;
          }
        }
        if (d.snapT < 1) d.snapT = Math.min(1, d.snapT + dt / D.SNAP_S);
        d.renderPos = renderPosition(d);
        /* Orbit trail history, kept warm so a flare can draw the
           dot's recent path the moment an event lands on it. */
        d.trailAccum += dt;
        if (d.trailAccum >= D.TRAIL_SAMPLE_S) {
          d.trailAccum = 0;
          d.trail.unshift({ x: d.renderPos.x, y: d.renderPos.y });
          while (d.trail.length > D.TRAIL_MAX) d.trail.pop();
        }
      }
      for (var j = 0; j < dead.length; j++) {
        var idx = dots.indexOf(dead[j]);
        if (idx >= 0) dots.splice(idx, 1);
        delete dotsById[dead[j].id];
      }
      updateGrab(dt);
      updateComet(dt);
      /* Grabbed dot render position follows the spring, which
         updateGrab just moved: refresh it after the grab update. */
      if (press && press.dragging) {
        var gd = dotsById[press.id];
        if (gd) gd.renderPos = renderPosition(gd);
      }
    }

    /* ---- Sprites and background ---- */
    function glowSprite(rgb) {
      var key = Math.round(rgb.r * 255) + ',' + Math.round(rgb.g * 255) + ',' + Math.round(rgb.b * 255);
      if (sprites[key]) return sprites[key];
      var c = createCanvasFn(256, 256);
      if (!c) return null;
      var g = c.getContext('2d');
      if (!g) return null;
      var grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
      grad.addColorStop(0, rgba(rgb, 1));
      grad.addColorStop(0.25, rgba(rgb, 0.71));
      grad.addColorStop(0.5, rgba(rgb, 0.25));
      grad.addColorStop(0.75, rgba(rgb, 0.024));
      grad.addColorStop(1, rgba(rgb, 0));
      g.fillStyle = grad;
      g.fillRect(0, 0, 256, 256);
      sprites[key] = c;
      return c;
    }
    /* The soft-rim sprite: a radial disc that holds full
       strength through its heart and falls away gaussian-style
       to its edge (SOFT_STOPS). Blitted under a dot or core body
       at SOFT_DISC_SCALE times the body diameter, it feathers
       the body's rim into the field. Pre-rendered once per
       color, like the glow sprite: no blur ever runs in the
       frame path. */
    function softSprite(rgb) {
      var key = Math.round(rgb.r * 255) + ',' + Math.round(rgb.g * 255) + ',' + Math.round(rgb.b * 255);
      if (softSprites[key]) return softSprites[key];
      var c = createCanvasFn(256, 256);
      if (!c) return null;
      var g = c.getContext('2d');
      if (!g) return null;
      var grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
      for (var i = 0; i < SOFT_STOPS.length; i++) {
        grad.addColorStop(SOFT_STOPS[i][0], rgba(rgb, SOFT_STOPS[i][1]));
      }
      g.fillStyle = grad;
      g.fillRect(0, 0, 256, 256);
      softSprites[key] = c;
      return c;
    }
    function blit(sprite, x, y, diameter, alpha) {
      if (!sprite || !(diameter > 0)) return;
      ctx.save();
      /* Compose with any ambient alpha (the expanded mode's
         field dimming rides on it). */
      ctx.globalAlpha = clamp(alpha * ctx.globalAlpha, 0, 1);
      ctx.drawImage(sprite, x - diameter / 2, y - diameter / 2, diameter, diameter);
      ctx.restore();
    }

    function buildBackground() {
      bgCanvas = null;
      if (backgroundMode === 'transparent') return;
      if (!cssW || !cssH) return;
      var w = Math.round(cssW * dpr), h = Math.round(cssH * dpr);
      var bg = createCanvasFn(w, h);
      if (!bg) return;
      var g = bg.getContext('2d');
      if (!g) return;
      var cx = w / 2, cy = h / 2;
      var R = D.FIELD_FRAC * (fitMode === 'cover' ? Math.max(w, h) : Math.min(w, h));
      g.fillStyle = D.BG_BASE;
      g.fillRect(0, 0, w, h);
      /* Soft color washes: cyan left, purple right, additive. */
      var left = glowSprite(parseColor(D.WASH_LEFT));
      var right = glowSprite(parseColor(D.WASH_RIGHT));
      g.globalCompositeOperation = 'lighter';
      if (left) {
        g.globalAlpha = D.WASH_LEFT_ALPHA;
        var ld = R * 2.7;
        g.drawImage(left, cx - R * 1.25 - ld / 2, cy - R * 0.10 - ld / 2, ld, ld);
      }
      if (right) {
        g.globalAlpha = D.WASH_RIGHT_ALPHA;
        var rd = R * 2.7;
        g.drawImage(right, cx + R * 1.25 - rd / 2, cy + R * 0.16 - rd / 2, rd, rd);
      }
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
      /* Grain: a small deterministic speckle tile, repeated. */
      var tile = createCanvasFn(128, 128);
      if (tile) {
        var tg = tile.getContext('2d');
        if (tg) {
          var seed = 1234567;
          var rnd = function () { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
          for (var i = 0; i < 2600; i++) {
            var v = rnd();
            tg.fillStyle = v > 0.5 ? 'rgba(255,255,255,' + (0.028 * rnd()).toFixed(3) + ')' : 'rgba(0,0,0,' + (0.05 * rnd()).toFixed(3) + ')';
            tg.fillRect(Math.floor(rnd() * 128), Math.floor(rnd() * 128), 1, 1);
          }
          if (typeof g.createPattern === 'function') {
            var pat = g.createPattern(tile, 'repeat');
            if (pat) { g.fillStyle = pat; g.fillRect(0, 0, w, h); }
          }
        }
      }
      /* Vignette: clear across the middle, darkening to the
         corners, over a whisper of base shade. */
      var maxd = Math.sqrt(cx * cx + cy * cy);
      var vg = g.createRadialGradient(cx, cy, maxd * 0.42, cx, cy, maxd);
      vg.addColorStop(0, 'rgba(0,0,0,0.012)');
      vg.addColorStop(1, 'rgba(0,0,0,0.38)');
      g.fillStyle = vg;
      g.fillRect(0, 0, w, h);
      bgCanvas = bg;
    }

    /* ---- Rendering ---- */
    /* The band tints as feathered radial gradients, built once
       per resize: each band's tint rises from nothing at its
       inner edge, holds across the annulus, and falls away past
       its outer edge (the feather runs BAND_FEATHER_FRAC of the
       band's width on each side), so no band edge is a hard
       circle. The gradients depend only on the layout, never on
       the frame, which keeps the per-frame cost at one fill per
       band. */
    function bandTintColor(i) {
      for (var s = 0; s < stateOrder.length; s++) {
        if (stateDefs[stateOrder[s]].band === i) return stateDefs[stateOrder[s]].color;
      }
      return fallbackRGB;
    }
    function buildBandGradients() {
      bandGradients = [];
      if (!cssW || !cssH) return;
      var c = center(), R = fieldRadius();
      for (var i = 0; i < bands.length; i++) {
        var b = bands[i];
        var tint = bandTintColor(i);
        var feather = (b.hi - b.lo) * R * D.BAND_FEATHER_FRAC;
        var outer = b.hi * R + feather;
        if (!(outer > 0) || typeof ctx.createRadialGradient !== 'function') { bandGradients.push(null); continue; }
        var grad = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, outer);
        if (!grad) { bandGradients.push(null); continue; }
        var a = D.BAND_TINT_ALPHA;
        grad.addColorStop(0, rgba(tint, 0));
        grad.addColorStop(clamp((b.lo * R - feather) / outer, 0, 1), rgba(tint, 0));
        grad.addColorStop(clamp((b.lo * R + feather * 0.4) / outer, 0, 1), rgba(tint, a));
        grad.addColorStop(clamp((b.hi * R - feather * 0.4) / outer, 0, 1), rgba(tint, a));
        grad.addColorStop(1, rgba(tint, 0));
        bandGradients.push(grad);
      }
    }
    /* The bands breathe as one system: a slow sine swells the
       tint intensity up and lets it settle, period
       BAND_PULSE_PERIOD_S, depth BAND_PULSE_DEPTH. Reduced
       motion parks the pulse at its midpoint. */
    function bandPulse() {
      if (reduced) return 1 - D.BAND_PULSE_DEPTH / 2;
      var wave = 0.5 + 0.5 * Math.sin(TAU * time / D.BAND_PULSE_PERIOD_S);
      return (1 - D.BAND_PULSE_DEPTH) + D.BAND_PULSE_DEPTH * wave;
    }

    function drawBands() {
      var c = center(), R = fieldRadius();
      ctx.save();
      ctx.globalAlpha = clamp(bandPulse() * ctx.globalAlpha, 0, 1);
      for (var i = 0; i < bands.length; i++) {
        var b = bands[i];
        var grad = bandGradients[i];
        if (!grad) continue;
        ctx.beginPath();
        ctx.arc(c.x, c.y, b.hi * R + (b.hi - b.lo) * R * D.BAND_FEATHER_FRAC, 0, TAU);
        ctx.fillStyle = grad;
        ctx.fill();
      }
      ctx.restore();
      for (var j = 0; j <= bands.length; j++) {
        var rr = (D.BAND_INNER + j * bandWidth) * R;
        if (j === bands.length) rr = D.BAND_OUTER * R;
        ctx.beginPath();
        ctx.arc(c.x, c.y, rr, 0, TAU);
        ctx.strokeStyle = 'rgba(158,191,230,' + ((j === 0 || j === bands.length) ? String(D.RING_ALPHA_EDGE) : String(D.RING_ALPHA_INNER)) + ')';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    /* The core's breath: a smooth inhale/exhale wave (smoothstep
       up, smoothstep down) over the breath period. */
    function breathWave(periodS) {
      var ph = (time % periodS) / periodS;
      return ph < 0.5 ? smoothstep(ph * 2) : 1 - smoothstep((ph - 0.5) * 2);
    }
    /* Floor activity, from the data setData already receives:
       the recency of the last first-sight field event (full
       weight inside ACTIVITY_WINDOW_S, fading linearly past it)
       blended with the caller's volume. While activity is high
       the breath deepens and quickens slightly; as the floor
       quiets it settles back to the slow calm breath. */
    function activityLevel(volumeNorm) {
      var recency = lastEventAt == null ? 0 : clamp(1 - (time - lastEventAt) / D.ACTIVITY_WINDOW_S, 0, 1);
      return clamp(0.7 * recency + 0.5 * volumeNorm, 0, 1);
    }
    function coreIntensity() {
      var volumeNorm = clamp(volume / 40, 0, 1);
      var activity = activityLevel(volumeNorm);
      var period = lerp(D.BREATH_PERIOD_S, D.BREATH_PERIOD_ACTIVE_S, activity);
      var depth = lerp(D.BREATH_DEPTH, D.BREATH_DEPTH_ACTIVE, activity);
      var wave = reduced ? 0.5 : breathWave(period);
      /* The breath factor swells the core's glow: (1 - depth) at
         the bottom of the exhale, 1 at the top of the inhale.
         Reduced motion parks the wave at its midpoint, so the
         glow sits fixed and gentle. */
      var breath = (1 - depth) + depth * wave;
      return {
        volumeNorm: volumeNorm, pulse: wave, breath: breath, activity: activity,
        intensity: 0.35 + 0.55 * volumeNorm + 0.10 * wave,
      };
    }
    function drawCore() {
      var c = center(), R = fieldRadius();
      var ci = coreIntensity();
      var coreR = R * D.CORE_FRAC;
      var bodyAlpha = 0.55 + 0.30 * ci.intensity;
      /* The core's halo blits live in render()'s additive pass;
         here are the core body and its pulsing ring. The body
         wears the soft rim like every dot, and its bright heart
         is a soft glow blit rather than a hard disc, so the
         whole core face is gaussian-soft. */
      blit(softSprite(coreColor), c.x, c.y, coreR * 0.62 * 2 * D.SOFT_DISC_SCALE, bodyAlpha);
      ctx.beginPath();
      ctx.arc(c.x, c.y, coreR * 0.62, 0, TAU);
      ctx.fillStyle = rgba(coreColor, bodyAlpha);
      ctx.fill();
      blit(glowSprite(coreInkRGB), c.x, c.y, coreR * 0.34 * 2 * 1.6, 0.85);
      ctx.beginPath();
      ctx.arc(c.x, c.y, coreR * (1.15 + 0.10 * ci.pulse), 0, TAU);
      ctx.strokeStyle = rgba(coreColor, 0.25 + 0.30 * ci.volumeNorm);
      ctx.lineWidth = 1.5;
      ctx.stroke();
      if (coreLabel) {
        try { ctx.letterSpacing = D.LABEL_SPACING_PX ? D.LABEL_SPACING_PX + 'px' : '0px'; } catch (e) { /* letterSpacing is a nicety */ }
        ctx.fillStyle = D.LABEL_COLOR;
        ctx.font = '600 ' + D.LABEL_SIZE + 'px system-ui, -apple-system, "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(coreLabel, c.x, c.y + coreR * 1.15 + 22);
        if (coreSublabel) {
          ctx.fillStyle = D.SUBLABEL_COLOR;
          ctx.font = D.SUBLABEL_SIZE + 'px system-ui, -apple-system, "Segoe UI", sans-serif';
          ctx.fillText(coreSublabel, c.x, c.y + coreR * 1.15 + 38);
        }
      }
    }

    function drawFeatured(d, r) {
      if (r.flare <= 0.02 || d.leaving) return;
      var c = center();
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(r.pos.x, r.pos.y);
      ctx.strokeStyle = rgba(r.rgb, 0.30 * r.flare * d.alpha);
      ctx.lineWidth = 1;
      ctx.stroke();
      var n = d.trail.length;
      for (var i = 0; i < n; i++) {
        var frac = 1 - i / Math.max(n, 1);
        var p = d.trail[i];
        ctx.beginPath();
        ctx.arc(p.x, p.y, 0.6 + r.radius * 0.42 * frac, 0, TAU);
        ctx.fillStyle = rgba(r.rgb, r.flare * 0.5 * frac * d.alpha);
        ctx.fill();
      }
    }

    function drawDot(d, r) {
      /* The soft rim first: the pre-rendered soft sprite under
         the body disc feathers the dot's edge into the field;
         the disc itself keeps the dot's color and read. */
      blit(softSprite(r.rgb), r.pos.x, r.pos.y, r.radius * 2 * D.SOFT_DISC_SCALE, r.alpha);
      if (r.flare > 0.02) {
        var ringR = reduced ? r.radius + 13 : r.radius + (1 - r.flare) * 26;
        ctx.beginPath();
        ctx.arc(r.pos.x, r.pos.y, ringR, 0, TAU);
        ctx.strokeStyle = rgba(r.rgb, r.flare * 0.45 * d.alpha);
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(r.pos.x, r.pos.y, r.radius * 2.1, 0, TAU);
        ctx.fillStyle = rgba(r.rgb, 0.20 * r.flare);
        ctx.fill();
      }
      if (d.engageT > 0.02) {
        ctx.beginPath();
        ctx.arc(r.pos.x, r.pos.y, r.radius + 5, 0, TAU);
        ctx.strokeStyle = rgba(r.rgb, 0.32 * d.engageT * d.alpha);
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(r.pos.x, r.pos.y, Math.max(r.radius, 0.4), 0, TAU);
      ctx.fillStyle = rgba(r.rgb, r.alpha);
      ctx.fill();
    }

    function drawComet() {
      if (!comet) return;
      var env = Math.sin(Math.PI * clamp(comet.age / comet.life, 0, 1)) * D.COMET_ALPHA;
      var len = Math.sqrt(comet.vx * comet.vx + comet.vy * comet.vy) || 1;
      var ux = comet.vx / len, uy = comet.vy / len;
      ctx.lineWidth = 1.2;
      for (var i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(comet.x - ux * 13 * i, comet.y - uy * 13 * i);
        ctx.lineTo(comet.x - ux * 13 * (i + 1), comet.y - uy * 13 * (i + 1));
        ctx.strokeStyle = 'rgba(217,237,255,' + (env * (1 - i / 4)).toFixed(4) + ')';
        ctx.stroke();
      }
    }

    function drawDwellCue() {
      if (!press || !press.dragging || !candSpot) return;
      var d = dotsById[press.id];
      if (!d) return;
      var prog = clamp(candTime / dwellS, 0, 1);
      var sd = stateDefs[d.state];
      ctx.beginPath();
      ctx.arc(candSpot.x, candSpot.y, 15 - 3 * prog, 0, TAU);
      ctx.strokeStyle = rgba(sd.color, 0.10 + 0.25 * prog);
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    function drawExpanded() {
      var meta = recordsMeta[expandedId];
      if (!meta) return;
      var c = center(), R = fieldRadius();
      var sd = stateDefs[meta.state] || { color: fallbackRGB, alpha: 1 };
      var sprite = glowSprite(sd.color);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      blit(sprite, c.x, c.y, R * 0.62, 0.16);
      blit(sprite, c.x, c.y, R * 0.36, 0.22);
      ctx.restore();
      var ringFracs = [0.38, 0.62, 0.86];
      ctx.strokeStyle = 'rgba(157,176,198,0.18)';
      ctx.lineWidth = 1;
      ringFracs.forEach(function (f) {
        ctx.beginPath();
        ctx.arc(c.x, c.y, f * R, 0, TAU);
        ctx.stroke();
      });
      blit(softSprite(sd.color), c.x, c.y, Math.max(R * 0.07, 7) * 2 * D.SOFT_DISC_SCALE, 0.95);
      ctx.beginPath();
      ctx.arc(c.x, c.y, Math.max(R * 0.07, 7), 0, TAU);
      ctx.fillStyle = rgba(sd.color, 0.95);
      ctx.fill();
      var evs = meta.events.slice(0, expandCap);
      var dotR = clamp(R * 0.032, 2, 4.5);
      evs.forEach(function (ev, i) {
        var ring = i % 3, slot = Math.floor(i / 3);
        var rr = ringFracs[ring] * R;
        var ang = slot * GOLDEN + (reduced ? 0 : time * (0.25 - ring * 0.05)) + i;
        var fam = eventFamilies[ev && ev.type] || null;
        var col = (fam && familyColors[fam]) || fallbackRGB;
        ctx.beginPath();
        ctx.arc(c.x + Math.cos(ang) * rr, c.y + Math.sin(ang) * rr, dotR, 0, TAU);
        ctx.fillStyle = rgba(col, 0.92);
        ctx.fill();
      });
      if (meta.label) {
        try { ctx.letterSpacing = D.LABEL_SPACING_PX ? D.LABEL_SPACING_PX + 'px' : '0px'; } catch (e) { /* letterSpacing is a nicety */ }
        ctx.fillStyle = D.LABEL_COLOR;
        ctx.font = '600 ' + D.LABEL_SIZE + 'px system-ui, -apple-system, "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(meta.label, c.x, c.y + R * 0.07 + 24);
        if (meta.statusLine) {
          ctx.fillStyle = D.SUBLABEL_COLOR;
          ctx.font = D.SUBLABEL_SIZE + 'px system-ui, -apple-system, "Segoe UI", sans-serif';
          ctx.fillText(meta.statusLine, c.x, c.y + R * 0.07 + 40);
        }
      }
    }

    function render() {
      if (!cssW || !cssH) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);
      if (bgCanvas) ctx.drawImage(bgCanvas, 0, 0, cssW, cssH);
      else if (backgroundMode !== 'transparent') { ctx.fillStyle = D.BG_BASE; ctx.fillRect(0, 0, cssW, cssH); }
      if (mode === 'expanded') ctx.save();
      if (mode === 'expanded') ctx.globalAlpha = 0.22;
      drawBands();
      drawComet();
      /* Additive halo pass under the discs: core halo and one
         halo per dot, swelling on flare and strengthening toward
         the hot bands. */
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var renders = dots.map(function (d) { return dotRender(d); });
      var ci = coreIntensity();
      var c0 = center(), R0 = fieldRadius();
      var coreSprite = glowSprite(coreColor);
      /* The core's halo breathes with it: the breath factor
         swells both the halo's reach and its strength. */
      var swell = (1 - D.BREATH_SWELL / 2) + D.BREATH_SWELL * ci.pulse;
      blit(coreSprite, c0.x, c0.y, R0 * D.CORE_FRAC * 5.4 * D.CORE_GLOW_SCALE * swell, 0.11 * ci.intensity * ci.breath);
      blit(coreSprite, c0.x, c0.y, R0 * D.CORE_FRAC * 3.1 * D.CORE_GLOW_SCALE * swell, 0.17 * ci.intensity * ci.breath);
      blit(coreSprite, c0.x, c0.y, R0 * D.CORE_FRAC * 1.8 * D.CORE_GLOW_SCALE * swell, 0.20 * ci.intensity * ci.breath);
      dots.forEach(function (d, i) {
        var r = renders[i];
        var halo = r.radius * 7;
        blit(glowSprite(r.rgb), r.pos.x, r.pos.y, halo, r.alpha * (0.16 + 0.55 * r.flare) * bands[r.band].halo);
        /* The dot's own glow: a tighter sprite in its state
           color, pulsing at its band's rate (faster and deeper
           toward the core), under the disc the soft rim and
           body draw later. */
        blit(glowSprite(r.rgb), r.pos.x, r.pos.y, r.radius * D.GLOW_DIAMETER, r.alpha * D.GLOW_ALPHA * r.glow * bands[r.band].halo);
      });
      ctx.restore();
      drawCore();
      dots.forEach(function (d, i) { drawFeatured(d, renders[i]); });
      dots.forEach(function (d, i) { drawDot(d, renders[i]); });
      drawDwellCue();
      if (mode === 'expanded') {
        ctx.restore();
        ctx.fillStyle = 'rgba(3,5,11,0.45)';
        ctx.fillRect(0, 0, cssW, cssH);
        drawExpanded();
      }
    }

    /* ---- Loop, pause, resize ---- */
    function effectivelyPaused() { return manualPaused || autoPaused; }
    function frame(nowMs) {
      rafId = null;
      if (destroyed) return;
      if (effectivelyPaused()) { running = false; lastNow = null; return; }
      running = true;
      var now = typeof nowMs === 'number' ? nowMs : nowFn();
      if (lastNow == null) lastNow = now;
      var dt = clamp((now - lastNow) / 1000, 0, 0.05);
      lastNow = now;
      update(dt);
      render();
      if (!destroyed && !effectivelyPaused()) rafId = rafFn ? rafFn(frame) : null;
      else running = false;
    }
    function kick() {
      if (destroyed || !rafFn) return;
      if (!running && rafId == null && !effectivelyPaused()) {
        lastNow = null;
        rafId = rafFn(frame);
      }
    }
    function setPaused(p) {
      manualPaused = !!p;
      if (!manualPaused) kick();
    }
    function resize() {
      if (destroyed) return;
      var rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : null;
      var w = rect ? rect.width : (canvas.clientWidth || canvas.width || 0);
      var h = rect ? rect.height : (canvas.clientHeight || canvas.height || 0);
      if (!w || !h) return;
      cssW = w; cssH = h;
      dpr = clamp(dprFn() || 1, 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      buildBackground();
      buildBandGradients();
      dots.forEach(function (d) { d.renderPos = renderPosition(d); });
      render();
    }

    /* ---- Wiring ---- */
    canvas.style.touchAction = 'pan-y';
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', function (e) { onPointerUp(e, false); });
    canvas.addEventListener('pointercancel', function (e) { onPointerUp(e, true); });
    canvas.addEventListener('pointerleave', onPointerLeave);

    var io = null;
    var IOClass = typeof env.IntersectionObserver === 'function' ? env.IntersectionObserver
      : (typeof IntersectionObserver !== 'undefined' ? IntersectionObserver : null);
    if (IOClass) {
      try {
        io = new IOClass(function (entries) {
          for (var i = 0; i < entries.length; i++) {
            if (entries[i].target === canvas) {
              autoPaused = !entries[i].isIntersecting;
              if (!autoPaused) kick();
            }
          }
        });
        io.observe(canvas);
      } catch (e) { io = null; }
    }
    var onVis = null;
    if (docRef && typeof docRef.addEventListener === 'function') {
      onVis = function () {
        autoPaused = !!docRef.hidden;
        if (!autoPaused) kick();
      };
      docRef.addEventListener('visibilitychange', onVis);
    }
    var ro = null;
    var ROClass = typeof env.ResizeObserver === 'function' ? env.ResizeObserver
      : (typeof ResizeObserver !== 'undefined' ? ResizeObserver : null);
    if (ROClass) {
      try {
        ro = new ROClass(function () { resize(); });
        ro.observe(canvas);
      } catch (e) { ro = null; }
    }

    resize();
    kick();

    return {
      setData: setData,
      expandRecord: expandRecord,
      collapseRecord: collapseRecord,
      resize: resize,
      setPaused: setPaused,
      stats: function () {
        return {
          records: totalRecords,
          rendered: dots.filter(function (d) { return !d.leaving; }).length,
          thinned: thinnedCount,
          mode: mode,
          background: backgroundMode,
          fit: fitMode,
          paused: effectivelyPaused(),
          reducedMotion: reduced,
        };
      },
      destroy: function () {
        destroyed = true;
        if (rafId != null && cafFn) cafFn(rafId);
        rafId = null; running = false;
        canvas.removeEventListener('pointerdown', onPointerDown);
        canvas.removeEventListener('pointermove', onPointerMove);
        canvas.removeEventListener('pointerleave', onPointerLeave);
        if (io) { try { io.disconnect(); } catch (e) {} io = null; }
        if (ro) { try { ro.disconnect(); } catch (e) {} ro = null; }
        if (docRef && onVis && typeof docRef.removeEventListener === 'function') {
          docRef.removeEventListener('visibilitychange', onVis);
        }
      },
    };
  }

  return { create: create, DEFAULTS: DEFAULTS, THEMES: THEMES, VERSION: '1.3.0' };
});
