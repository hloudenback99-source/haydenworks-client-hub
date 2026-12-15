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

   Selection, particles, the plasma beam, and the completeness
   orb (library 1.4.0): the host marks the user's selection with
   setSelected(id): the dot stays where it is and emanates gold
   particles for as long as it is selected (gold always means
   the user's hand). A system-engaged dot (docked by an
   engagement event) emanates particles in its own state color
   and its glow pulses faster than its band's base rate. While
   a dot is engaged, a plasma beam connects the core to it: a
   free-flowing, undulating energy strand whose intensity fades
   the longer the connection lasts and whose flow is
   duration-normalized (the flow phase advances in proportion
   to the fading intensity, so the total movement is bounded:
   a quick connection shows the same fast early flow, a long
   one only sustains longer while fading, never more total
   movement). Before 1.4.0 the only core-to-dot connector was
   the flare's thin straight line (alpha 0.30, 2.5 s, drawn for
   any field event); the beam is new, tied to engagement, and
   the flare line remains the flare's own visual. Particles are
   sprite-blitted from a capped pool; reduced motion stills
   them all: no particles, no plasma (an engaged dot keeps at
   most a static straight connector line), no faster pulse.
   The same factory also exposes createCompleteness(canvas,
   options): the Lead Profile's data-completeness constellation.
   The caller passes field groups (bands) whose fields are each
   'have' (gold, emanating gold particles), 'missing' (grey),
   or 'unavailable' (faded red); the renderer is kind-agnostic,
   the caller owns the catalog. It paints no backdrop: the
   host card owns the ground.

   Zoom and bounded pan (library 1.5.0; the zoom-out floor
   is 1.5.1): field views carry a viewport transform. The
   wheel and a touch pinch zoom from 0.3x to 3x, centered on
   the pointer or the pinch midpoint; zooming out to the
   0.3x floor pulls the whole field into view at once. A
   press-and-drag on empty space pans inside a movement box
   that scales with the zoom (tight at 1x, growing as the
   field grows, always leaving part of the field on screen);
   a double-click or double-tap on empty space glides the
   view home. A press on a dot is never a pan: it keeps the
   grab/drag/tap behavior exactly as before. Every geometry
   consumer (placement, docking, hit-testing, hover, the
   beam, the nested model) reads the same transform, so a
   dot you see is the dot you pick at any zoom or pan. The
   transform is view state only: record anchors stay keyed
   to field coordinates and setData never resets the user's
   zoom or pan. While the zoom changes, an indicator fades
   in at the center of the screen showing the level (e.g.
   1.6x); it holds briefly after the zoom settles, then
   fades out, and it is paint only (it can never intercept a
   pointer). Under reduced motion zoom and pan apply
   instantly, the reset is instant, and the indicator snaps
   in and out without fading. The completeness orb is a
   static profile visual and does not pan or zoom.

   The hover pass (library 1.6.0): three linked refinements.
   (1) The field orb's selection is now read back continuously:
   selectedPosition() returns the selected dot's current screen
   position and radius (canvas CSS px, the same transform the
   renderer draws with), or null when nothing live is selected,
   so a host can anchor a small hover card to the dot and follow
   it frame by frame instead of opening a modal. A tap on empty
   space (a press that neither drags nor pans) now also reports
   through options.onEmptyTap, so the host can dismiss the card
   the way a backdrop click dismissed the old HUD. (2) The
   completeness orb's field dots answer the pointer: hovering a
   dot (or tapping it) briefly displays the field's label in the
   canvas above the dot; the label holds about a second after
   the pointer leaves, then fades. Clicking a dot pins it for
   COMP_PIN_S seconds: the label holds, the dot wears a gold
   ring with the selection pulse, and clicking the same dot
   again releases the pin early; clicking another dot moves
   it. (3) options.onHoverField(key, state) on
   createCompleteness reports the field whose label is on
   display (the pinned field while a pin is active, otherwise
   the hovered/held field), with its completeness state, and
   (null, null) when no label is displayed, so the host can
   highlight the matching profile row for exactly the label's
   duration. Under reduced motion labels snap on and off, the
   pin still holds its full duration, and nothing pulses.

   Park on select and the gold selection beam (library
   1.6.1): selection now holds the dot still. While a dot is
   selected it parks: the position it held at selection is
   captured, and every motion system that would move it
   (orbital drift, band migration, the engagement pull) is
   suspended for that dot alone, so the host's hover card
   rides a dot that stays where the user put their eye. The
   park is field state, not screen state: pan and zoom still
   carry the parked dot with the view transform, and
   selectedPosition() keeps reporting its true position.
   Clearing the selection resumes the dot from its parked
   point: its home is re-derived from the parked position
   (an engagement pull in flight resumes from exactly the
   composed point it froze at) and migration continues from
   there, never a teleport. A user drag can still move a
   parked dot, and a dwell re-anchor moves the park itself.
   While a dot is selected, a plasma beam in the selection
   gold connects the core to it for as long as the selection
   lasts: the 1.4.0 beam's rendering at a steady intensity
   (BEAM_SELECT_INTENSITY, the engagement beam's mid-life
   register) with its flow running at that intensity's rate,
   so it never decays and never runs down. The gold beam
   takes precedence over the dot's own engagement beam
   while it is selected; other dots' beams are unaffected.
   (1.6.1 also landed the beam in short electrical arcs on
   the core's rim; 1.7.1 removed them on Hayden's ruling,
   too busy: see the Beam Calm note below.)
   Reduced motion keeps the standing rule: no plasma, at
   most one static straight gold connector while selected.

   Effects intensity (library 1.7.0, Hayden, 2026-12-13): the
   Settings slider over every particle and intensity effect in
   this file. Both factories accept options.effects (0..1,
   default 1, full) and expose setEffects(v) to change it live
   without a rebuild. The value scales, multiplicatively, the
   decoration only: particle emission counts and alphas, glow
   and halo alphas, pulse and breath depths, and the beam
   intensity (through the one choke point each beam's
   intensity passes before paintBeam reads it: beamIntensity
   for the engagement beam, the scaled BEAM_SELECT_INTENSITY
   for the gold selection beam; the strands and the flow
   packets read that scaled value, so both beams scale
   together). The flare ring and
   orbit trail and the ambient comets scale with it as well;
   the dock ring and the selection ring are state marks, not
   intensity effects, and stay. At effects 0 there are
   no particles, no beam, and no pulse or glow swell:
   a clean static orb whose dots, bands, core, labels, and
   interactions are fully functional and legible. Reduced
   motion's hard offs stay off at any slider value; the slider
   scales whatever reduced motion leaves.

   Beam Calm (library 1.7.1, Hayden, 2026-12-13): the beam
   quiets down. The core-terminus arcs that 1.6.1 added are
   removed entirely: the beam is once again the one clean
   3-strand core-to-dot run, ending at the dot with nothing
   skittering at its feet. The flow slows: BEAM_FLOW_CYCLES
   drops from 2.0 to 1.2 cycles/s at full intensity, so the
   selection beam's flow advances at 0.72 cycles/s (was 1.2)
   and an engagement beam's total movement bound falls to
   BEAM_FLOW_CYCLES x BEAM_DECAY_S = 1.68 cycles. The
   intensity envelopes do not change: the engagement decay
   toward BEAM_FLOOR and the selection beam's steady
   BEAM_SELECT_INTENSITY are exactly as before. And the
   strand undulation is no longer a single sine: beamWave
   layers three sines at incommensurate rates over the
   phase and along the beam, and a slow per-dot phase
   drift, seeded from the record id like the rest of the
   dot's placement, keeps shifting the mix, so the wobble
   never settles into a visible short loop.

   Ground and the light treatment (library 1.8.0, Standard 12 /
   GUI P3): both factories accept options.ground, 'dark' (the
   default, and the fallback for any unknown value) or 'light'.
   Ground is the host's resolved theme, passed the way the
   Client Hub design settled it (ground: resolvedTheme, beside
   theme). 'dark' resolves exactly the constants every earlier
   version shipped. 'light' resolves the theme's light constant
   set (THEMES.businessLight / THEMES.vividLight): a near-white
   base, the wash hues raised to register on white, guide rings
   re-inked in slate at higher alpha, labels as dark slates at
   4.5:1 or better against the base, state colors darkened per
   hue (adapted, never inverted; state is still also carried
   by band and radius), and glow re-expressed from additive
   lightening to a saturated halo at low alpha (GLOW_OP), so
   nothing washes out on a light ground. The light set is
   authored to read at HALF effects intensity: the fleet's
   default slider value is now 0.5 (Hayden, 2026-12-13), so
   the light glow, beam, and halo alphas are tuned against
   that render, not against full intensity. Hosts re-create
   (or re-mount) the orb when their resolved theme flips;
   ground is a construction-time constant set, not a live
   toggle, exactly like theme.

   Banding dimensions and the spotlight (library 1.9.0,
   Standard 13): the bands are a lens, not a fixture.
   options.dimensions names additional bandings beside the
   built-in 'status' dimension (the construction-time bands and
   state mapping, exactly as every earlier version behaved):
   each dimension carries its own band set, resolved through
   the same anchor curves by its own band count, and a record
   names its band in a dimension through rec.bands = { <dim>:
   <bandKey> } (an unknown or missing key lands on the
   dimension's fallback band: its def's fallback, else the
   outermost). setBandDimension(key) re-bands the field in
   place: every dot travels to its new ring on the standing
   migration ease (instant under reduced motion), the guide
   rings and tints re-lay to the new set, and any spotlight
   clears, because band keys change meaning with the dimension.
   setSpotlight([bandKeys]) lights bands of the active
   dimension: lit bands render full size, unlit bands ghost
   (smaller and dimmed by SPOT_GHOST_SCALE / SPOT_GHOST_ALPHA,
   tint and ring label included) and never leave the field;
   multiple bands can be lit, and an empty or null spotlight
   is the standard field. options.bandLabels turns on ring
   self-labels: each ring of the active dimension paints its
   band's name and live dot count on the ring itself (never
   color alone). bandCounts() reports the active dimension's
   bands with their live counts and lit state. A dimension's
   band defs may carry a tint (hex) for the band's feathered
   tint; the status dimension keeps deriving its tints from
   its states unless a def names one. With no dimensions
   configured, every behavior above is inert and the field is
   byte-for-byte the 1.8.0 field.

   Top view inset (library 1.10.0, MOBILEFIX): options.
   viewInsetTop reserves px at the top of the viewport (the
   shell's orb-home header stack overlays the field there on
   phones). The field centre moves up by half the inset and
   the upward pan bound widens by the full inset, so on a
   portrait phone the core centres in the visible band and
   can still be navigated up through the reserved band.
   setViewInsetTop(px) changes it live and re-clamps the pan;
   stats() reports it. At zero (the default) the geometry is
   exactly the 1.9.0 geometry.

   The empty-space band probe (library 1.11.0, BANDLABEL,
   Standard 13): bandAt(x, y) answers which band's ring holds
   a screen point when no dot does. The dot hit test runs
   first and wins outright, so a point on a dot is the dot's
   and the probe stands down (the host's hover behaviour over
   dots is untouched). Otherwise the point's distance from
   the centre, in field-radius units through the standing
   viewport transform, is matched against the ACTIVE
   dimension's band edges, so the answer follows the lens: on
   a banded surface it names the band of the dimension in
   force, and on a surface with no dimensions configured it
   names the status band. The answer is { key, label, index }
   read from the same band set bandCounts() reads, so a
   host's label can never disagree with the ring self-labels
   or a chip rail built on the counts. Inside the innermost
   band's inner edge (the core's ground), past the outer
   edge, in the expanded mode, and on a field that has never
   sized, the answer is null. The probe is a pure query: it
   holds no state, arms no timer, and paints nothing; a host
   that never calls it gets the 1.10.0 field byte for byte.

   The guide dot (library 1.12.0, MISSIONTRACK): setGuideDot(id)
   names one dot for guided highlighting; the field paints a
   gold ring around it, above the dot, riding the dot's own
   render position every frame, so the ring follows pan, zoom,
   drift, travel and re-banding with no host bookkeeping. The
   ring pulses on the shared guidance cadence (GUIDE_PULSE_ON_MS
   on, GUIDE_PULSE_OFF_MS off, repeating): inside the on window
   its strength rises and falls on a sine; in the off window it
   paints nothing. Under reduced motion the ring is a steady
   ring at a fixed strength, never pulsing. setGuideDot(null)
   clears it; an id that is gone or leaving simply paints
   nothing (the guide stands down, it never points at the
   wrong dot). guideDot() reads the current id and
   guidePosition() answers where the ring is, in canvas CSS px
   ({ id, x, y, radius }, the ring's own radius), or null when
   no ring is up. A host that never calls it gets the 1.11.0
   field byte for byte.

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

  /* The guide ring's pulse cadence (1.12.0, MISSIONTRACK): one
     second of pulse, one second of rest, repeating. The shell's
     tracked-guidance pulse runs on the same two numbers (its
     .mission-pulse-tracked keyframes are a 2s cycle, glow in
     the first half, rest in the second), so a dot target and
     the tracker window's task text breathe together. Pinned
     by test in both suites; change them only together. */
  var GUIDE_PULSE_ON_MS = 1000;
  var GUIDE_PULSE_OFF_MS = 1000;
  /* The guide ring's gold, as an rgb triplet for rgba(). */
  var GUIDE_RGB = '217,180,92';
  /* Under reduced motion the ring holds this steady strength. */
  var GUIDE_STEADY = 0.6;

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
    RING_INK: '158,191,230',   /* guide ring stroke rgb (the alpha rides RING_ALPHA_*) */
    RING_ALPHA_EDGE: 0.10,     /* guide rings: outer/inner boundaries */
    RING_ALPHA_INNER: 0.055,   /* guide rings: between bands */
    EXPANDED_RING_ALPHA: 0.18, /* the nested model's guide rings */
    GLOW_OP: 'lighter',        /* glow blits composite additively on dark grounds */
    VIGNETTE_RGB: '0,0,0', VIGNETTE_INNER_ALPHA: 0.012, VIGNETTE_ALPHA: 0.38, /* backdrop vignette */
    COMET_STRAND_RGB: '217,237,255', /* the ambient comet's strand rgb */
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
    /* Selection, particles, and the plasma beam (1.4.0). The
       gold is the one gold everywhere in the library: a
       user-selected dot's particles and a completeness 'have'
       dot share it, so gold always reads as the user's hand or
       data on file, never as a state color. */
    SELECT_COLOR: '#ffd75e',   /* the gold: user selection, completeness 'have' */
    MISSING_COLOR: '#8b98a8',  /* completeness 'missing': carried, not yet held */
    UNAVAILABLE_COLOR: '#b0564a', /* completeness 'unavailable': not carried, faded red */
    BEAM_DECAY_S: 1.4,         /* beam intensity + flow decay time constant, s */
    BEAM_FLOOR: 0.18,          /* the beam's intensity floor while connected */
    BEAM_SELECT_INTENSITY: 0.6, /* the selection beam's steady intensity (1.6.1): the engagement beam's mid-life register, held for as long as the dot stays selected; identical in both themes */
    BEAM_FLOW_CYCLES: 1.2,     /* beam flow rate at full intensity, cycles/s (1.7.1 Beam Calm: slowed from 2.0) */
    BEAM_ALPHA: 0.55,          /* beam strength at full intensity */
    ENGAGE_PULSE_FACTOR: 0.45, /* an engaged dot's glow period, x its band's */
    ENGAGE_PULSE_DEPTH_ADD: 0.25, /* added glow pulse depth while engaged */
    PARTICLE_CAP: 240,         /* the field particle pool cap */
    PARTICLE_LIFE_S: 1.15,     /* particle life, s */
    PARTICLE_ALPHA: 0.5,       /* particle strength at birth */
    SELECT_SPAWN_PER_S: 16,    /* gold particles from the selected dot, /s */
    ENGAGE_SPAWN_PER_S: 12,    /* own-color particles from an engaged dot, /s */
    COMP_PARTICLE_CAP: 90,     /* the completeness orb's particle pool cap */
    COMP_GOLD_SPAWN_PER_S: 0.9, /* gold particles per 'have' dot in the completeness orb, /s */
    /* Zoom and bounded pan (1.5.0): the viewport transform's
       limits and the zoom indicator's timing. Identical in
       both themes: gestures do not change with the register. */
    ZOOM_MIN: 0.3,             /* the zoom-out floor (1.5.1): the whole field in view at once */
    ZOOM_MAX: 3,               /* the zoom ceiling */
    ZOOM_WHEEL_RATE: 0.0016,   /* wheel zoom speed, per deltaY px */
    ZOOM_RESET_S: 0.3,         /* the double-click reset glide, s */
    PAN_BASE_FRAC: 0.05,       /* pan box slack at 1x, x min(canvas w, h) */
    ZOOM_HOLD_S: 0.9,          /* indicator hold after the zoom settles, s */
    ZOOM_FADE_S: 0.35,         /* indicator fade in / out, s */
    DOUBLE_TAP_S: 0.35,        /* the double-tap window on empty space, s */
    /* The hover pass (1.6.0): completeness label timing, the
       pin duration, and the completeness hit radius. Identical
       in both themes, like the zoom constants. */
    COMP_LABEL_HOLD_S: 1.0,    /* a hovered field's label holds this long after the pointer leaves, s */
    COMP_LABEL_FADE_S: 0.35,   /* then fades over this long, s */
    COMP_PIN_S: 6,             /* a clicked field dot stays pinned this long, s */
    COMP_HIT_PX: 14,           /* completeness dot hit radius, screen px */
    /* Banding dimensions and the spotlight (1.9.0, Standard
       13): an unlit band under a spotlight ghosts by these
       factors and never leaves the field. Identical in both
       themes, like the zoom constants: the lens does not
       change with the register. */
    SPOT_GHOST_SCALE: 0.62,    /* an unlit dot's radius, x its lit size */
    SPOT_GHOST_ALPHA: 0.35,    /* an unlit dot's (and its band tint's and ring label's) alpha, x lit */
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
    /* 1.4.0, corporate register: the same gold, a quieter beam,
       and slower particle rates than the vivid set. */
    SELECT_COLOR: '#d9b45c',
    BEAM_ALPHA: 0.42,
    PARTICLE_CAP: 180,
    SELECT_SPAWN_PER_S: 11,
    ENGAGE_SPAWN_PER_S: 9,
    STATES: Object.freeze({
      staged: Object.freeze({ color: '#6fa8bf' }),
      approved: Object.freeze({ color: '#5da87c' }),
      contacted: Object.freeze({ color: '#bfa26e' }),
      replied: Object.freeze({ color: '#9a86c4' }),
      booked: Object.freeze({ color: '#dfe6f2' }),
      archived: Object.freeze({ color: '#8b98a8', alpha: 0.45 }),
    }),
  }));

  /* The light ground set (1.8.0, Standard 12): the ground layer
     a theme resolves when the host passes ground:'light'. It
     overrides only ground-carrying constants (base, washes,
     ring ink, labels, state colors, glow expression); every
     motion, geometry, and timing constant still comes from the
     underlying theme, so a light field moves exactly like its
     dark twin. The values are the CLIENTOS-0019 requirements
     made concrete: near-white base, washes raised to register
     on white (the dark .04/.03 read as nothing there), rings
     re-inked from white-blue to slate at .10-.14 alpha, labels
     dark slates past 4.5:1 on the base, the core glow carried
     as a saturated halo at low alpha (GLOW_OP source-over)
     instead of additive lightening, and the business state
     hues darkened one register (booked, the near-white on
     dark, becomes the deep ink: it rests at the core, and ink
     is what "arrived" reads as on a light ground). Authored
     to read at half effects intensity, the fleet default:
     GLOW_ALPHA and BEAM_ALPHA sit a step above their dark
     values so the halved render still registers. */
  var LIGHT_GROUND = Object.freeze({
    BG_BASE: '#f2f5f9',
    WASH_LEFT: '#2f8fb8', WASH_LEFT_ALPHA: 0.10,
    WASH_RIGHT: '#7a68b0', WASH_RIGHT_ALPHA: 0.08,
    CORE_COLOR: '#227da8',
    CORE_GLOW_SCALE: 0.55,
    RING_INK: '43,64,86',
    RING_ALPHA_EDGE: 0.14,
    RING_ALPHA_INNER: 0.10,
    EXPANDED_RING_ALPHA: 0.22,
    GLOW_OP: 'source-over',
    GLOW_ALPHA: 0.38,
    BAND_TINT_ALPHA: 0.10,
    BEAM_ALPHA: 0.50,
    VIGNETTE_RGB: '30,45,66', VIGNETTE_INNER_ALPHA: 0, VIGNETTE_ALPHA: 0.10,
    COMET_STRAND_RGB: '70,110,140',
    LABEL_COLOR: '#22374d', SUBLABEL_COLOR: '#4d637c',
    FALLBACK_COLOR: '#5d7186',
    SELECT_COLOR: '#a97e14',   /* the gold, deepened: #d9b45c cannot hold on white */
    MISSING_COLOR: '#7c8a99',
    UNAVAILABLE_COLOR: '#a34a3e',
    STATES: Object.freeze({
      staged: Object.freeze({ color: '#2f7ea6' }),
      approved: Object.freeze({ color: '#2e7d4f' }),
      contacted: Object.freeze({ color: '#8f6b1d' }),
      replied: Object.freeze({ color: '#6d5ba8' }),
      booked: Object.freeze({ color: '#16283f' }),
      archived: Object.freeze({ color: '#71808f', alpha: 0.55 }),
    }),
  });
  var BUSINESS_LIGHT = Object.freeze(Object.assign({}, BUSINESS, LIGHT_GROUND));
  var VIVID_LIGHT = Object.freeze(Object.assign({}, VIVID, LIGHT_GROUND));

  var THEMES = Object.freeze({ business: BUSINESS, vivid: VIVID, businessLight: BUSINESS_LIGHT, vividLight: VIVID_LIGHT });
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
  /* The effects slider's value (1.7.0): a finite number
     clamps into [0, 1]; anything else is the default, full. */
  function clampFx(v) { return typeof v === 'number' && isFinite(v) ? clamp(v, 0, 1) : 1; }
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
      /* The beam drift (1.7.1): a per-dot seed phase and a
         slow advance rate for beamWave's drift, sliced from
         the same hash so a dot's beam wanders its own way
         and a refresh never reshuffles it. */
      bphase: (Math.floor(h / 37) % 100) / 100,          /* cycles */
      bdrift: 0.04 + (Math.floor(h / 43) % 40) / 1000,   /* cycles/s */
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
       explicit options still override theme values. Ground
       (1.8.0): options.ground names the host's resolved theme,
       'light' or 'dark' (dark is the default and the fallback);
       light resolves the theme's light constant set instead. */
    var groundMode = opts.ground === 'light' ? 'light' : 'dark';
    var D = opts.theme === 'vivid'
      ? (groundMode === 'light' ? THEMES.vividLight : THEMES.vivid)
      : (groundMode === 'light' ? THEMES.businessLight : THEMES.business);

    /* Background: 'transparent' skips the backdrop entirely (see
       the header note); anything else resolves to 'painted'. */
    var backgroundMode = opts.background === 'transparent' ? 'transparent' : 'painted';

    /* Fit (1.3.0): 'contain' sizes the field from the smaller
       canvas dimension, as the library always has; 'cover'
       sizes it from the larger, so the constellation covers
       the whole canvas and bleeds off the short edges. Any
       other value resolves to 'contain'. */
    var fitMode = opts.fit === 'cover' ? 'cover' : 'contain';

    /* View inset (MOBILEFIX, Hayden, 2026-12-15): a px inset the
       host reserves at the top of the viewport (on phones the
       orb-home header stack overlays the field there). While it
       is set, the field centre moves UP by half the inset, out
       from under the header, and the vertical pan bound widens
       by the same amount so the field can still be navigated up
       through the reserved band. Zero (the default) is the
       pre-package geometry exactly, so desktop mounts and the
       Floor are untouched. Settable live through
       setViewInsetTop (the host re-measures on resize). */
    var viewInsetTop = Math.max(0, Number(opts.viewInsetTop) || 0);

    /* ---- Configuration ---- */
    /* One band set, resolved from its definitions. Band i runs
       outermost (i = 0) to innermost. The anchor curves are
       indexed by position p = i/(n-1) along that same run:
       anchors[0] is the outermost (coldest) band's value and
       anchors[last] the innermost (hottest), so six bands
       reproduce the tuned table exactly and any other count
       interpolates it. A band definition may override any of
       lo/hi/sizeScale/brightness/halo/speed explicitly, and
       may carry a tint (hex) for its feathered band tint. */
    function resolveBandSet(defsIn) {
      var defs = Array.isArray(defsIn) && defsIn.length ? defsIn : [{ key: 'field', label: 'Field' }];
      var count = defs.length;
      var width = (D.BAND_OUTER - D.BAND_INNER) / count;
      var set = defs.map(function (b, i) {
        var p = count === 1 ? 1 : i / (count - 1);
        var hi = (typeof b.hi === 'number') ? b.hi : D.BAND_OUTER - i * width;
        var lo = (typeof b.lo === 'number') ? b.lo : hi - width;
        return {
          key: String(b.key), label: b.label || String(b.key), lo: lo, hi: hi,
          sizeScale: typeof b.sizeScale === 'number' ? b.sizeScale : anchorAt(D.BAND_SIZE_ANCHORS, p),
          brightness: typeof b.brightness === 'number' ? b.brightness : anchorAt(D.BAND_BRIGHT_ANCHORS, p),
          halo: typeof b.halo === 'number' ? b.halo : anchorAt(D.BAND_HALO_ANCHORS, p),
          speed: typeof b.speed === 'number' ? b.speed : anchorAt(D.BAND_SPEED_ANCHORS, p),
          glowPeriod: typeof b.glowPeriod === 'number' ? b.glowPeriod : anchorAt(D.BAND_GLOW_PERIOD_ANCHORS, p),
          glowDepth: typeof b.glowDepth === 'number' ? b.glowDepth : anchorAt(D.BAND_GLOW_DEPTH_ANCHORS, p),
          tint: parseColor(b.tint),
        };
      });
      var byKey = {};
      set.forEach(function (b, i) { byKey[b.key] = i; });
      return { bands: set, bandIndexByKey: byKey, bandWidth: width };
    }
    /* The built-in dimension is 'status': the construction-time
       bands and the state mapping below, exactly as every
       version before 1.9.0 resolved them. bands / bandIndexByKey
       / bandWidth always name the ACTIVE dimension's set; the
       status set is kept whole so the state mapping can read it
       whatever dimension is live. */
    var statusSet = resolveBandSet(opts.bands);
    var bands = statusSet.bands;
    var bandIndexByKey = statusSet.bandIndexByKey;
    var bandWidth = statusSet.bandWidth;
    /* Banding dimensions (1.9.0): options.dimensions names
       further bandings, each { bands: [...], fallback: key }.
       'status' is reserved and cannot be redefined. The active
       dimension starts at options.bandDimension when it names
       a configured dimension, else 'status'. */
    var dimSets = { status: statusSet };
    var dimFallback = { status: 0 };
    Object.keys(opts.dimensions || {}).forEach(function (k) {
      if (k === 'status') return;
      var def = opts.dimensions[k] || {};
      var set = resolveBandSet(def.bands);
      dimSets[k] = set;
      var fb = set.bandIndexByKey[def.fallback];
      dimFallback[k] = typeof fb === 'number' ? fb : 0;
    });
    var activeDim = (typeof opts.bandDimension === 'string' && dimSets[opts.bandDimension]) ? opts.bandDimension : 'status';
    if (activeDim !== 'status') {
      bands = dimSets[activeDim].bands;
      bandIndexByKey = dimSets[activeDim].bandIndexByKey;
      bandWidth = dimSets[activeDim].bandWidth;
    }
    /* Ring self-labels (1.9.0): opt-in per surface; with them
       off the rings paint exactly as before. */
    var bandLabelsOn = opts.bandLabels === true;
    /* The spotlight (1.9.0): the set of lit band keys of the
       active dimension, or null for the standard field. Set at
       construction from options.spotlight and live through
       setSpotlight below. */
    var spotLit = null;

    var stateDefs = {};
    var stateOrder = Object.keys(opts.states || {});
    stateOrder.forEach(function (key) {
      var s = opts.states[key] || {};
      var themeState = (D.STATES && D.STATES[key]) || {};
      stateDefs[key] = {
        /* A state's band is a STATUS-dimension fact: it reads
           the status set's index map whatever dimension is
           active (1.9.0). */
        band: typeof statusSet.bandIndexByKey[s.band] === 'number' ? statusSet.bandIndexByKey[s.band] : 0,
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

    /* Effects intensity (1.7.0): the Settings slider's value,
       set at construction from options.effects and changeable
       live through setEffects. It scales the decoration only
       (see the factory header); the interaction state below
       never reads it. */
    var fx = clampFx(opts.effects);
    function setEffects(v) {
      if (typeof v === 'number' && isFinite(v)) fx = clamp(v, 0, 1);
    }

    var onSelect = typeof opts.onSelect === 'function' ? opts.onSelect : null;
    var onHover = typeof opts.onHover === 'function' ? opts.onHover : null;
    var onExpand = typeof opts.onExpand === 'function' ? opts.onExpand : null;
    var onCollapse = typeof opts.onCollapse === 'function' ? opts.onCollapse : null;
    var onEmptyTap = typeof opts.onEmptyTap === 'function' ? opts.onEmptyTap : null;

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
    var press = null;            /* {id, kind, sx0, sy0, lastSX, lastSY (screen px), offsetX, offsetY (field px), prevTargetX, prevTargetY, dragging, noGrab} */
    var candSpot = null;         /* {x, y} canvas CSS px */
    var candTime = 0;
    var dwellArmed = false;
    var hoverId = null;
    var hoverLastEmit = -1;

    var comet = null;            /* {x, y, vx, vy, age, life} */
    var cometClock = 0;
    var cometNext = 9.0;

    /* Selection and particles (1.4.0): the host marks the
       user's selected dot by id; the particle pool is shared
       by the selection emitter (gold) and the engagement
       emitters (each engaged dot's own state color), capped at
       PARTICLE_CAP, sprite-blitted, and fully off under
       reduced motion. */
    var selectedId = null;
    var particles = [];          /* {x, y, vx, vy, age, life, rgb, size} */
    var goldRGB = parseColor(D.SELECT_COLOR) || fallbackRGB;

    /* The guide dot (1.12.0): one dot id the host names for
       guided highlighting (MissionHQ's tracked dot steps). The
       ring is paint only: it reads the dot's render position
       each frame and holds no geometry of its own, so pan,
       zoom, drift and re-banding carry it for free. */
    var guideId = null;

    /* The viewport transform (1.5.0): zoom scale and pan
       offsets (screen px) over the field. View state only:
       nothing here touches record data, anchors stay in field
       coordinates, and setData never resets it. Alongside it:
       the reset glide, the empty-space pan press, the active
       touch points and pinch state, the last empty tap (for
       double-tap reset), and the zoom indicator's state. */
    var view = { scale: 1, x: 0, y: 0 };
    var viewAnim = null;         /* {s, x, y, t} the reset glide */
    var panPress = null;         /* {kind, sx0, sy0, lastSX, lastSY, vx0, vy0, moved} */
    var touches = {};            /* pointerId -> {x, y} screen px, touch pointers only */
    var pinch = null;            /* {prevDist, prevMid} */
    var lastEmptyTap = null;     /* {t, x, y} library time + screen px */
    var indScale = 1;            /* the scale the indicator last reacted to */
    var indAlpha = 0;            /* the indicator's current opacity */
    var indTarget = 0;           /* 1 while the zoom is changing or holding */
    var indHold = 0;             /* seconds since the scale last changed */

    /* ---- Geometry ---- */
    /* The centre every converter, placement, and hit-test reads.
       With a top view inset (MOBILEFIX) the centre sits half the
       inset above the geometric middle, in the middle of the
       visible band below the header overlay. */
    function center() { return { x: cssW / 2, y: (cssH - viewInsetTop) / 2 }; }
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

    /* The viewport transform (1.5.0): a field point renders at
       center + (point - center) x scale + pan. Every geometry
       consumer reads these two converters (rendering composes
       the same map into the canvas transform), so placement,
       docking, hit-testing, hover, the beam, and the nested
       model can never disagree about where a dot is. */
    function fieldToScreen(p) {
      var c = center();
      return { x: c.x + (p.x - c.x) * view.scale + view.x, y: c.y + (p.y - c.y) * view.scale + view.y };
    }
    function screenToField(p) {
      var c = center();
      return { x: c.x + (p.x - view.x - c.x) / view.scale, y: c.y + (p.y - view.y - c.y) / view.scale };
    }
    /* The movement box: pan offsets clamp per axis to a bound
       that scales with the zoom. On each axis the bound is the
       field's rendered radius (fieldRadius x scale) less the
       smaller of the field's rest radius and the viewport's
       half-size on that axis, plus the slack (PAN_BASE_FRAC
       of the smaller canvas dimension). Where the field fits
       an axis at rest (contain, or the long axis under
       'cover'), that reduces to the original growth law,
       fieldRadius x (scale - 1): the rim starts inside the
       view, and the box grows only with the field's own
       growth. Where the field overflows an axis at rest
       ('cover' on the short axis of a wide canvas, where the
       rim bands sit cut off past the edge), the bound is the
       overflow itself, so panning to the bound brings the
       cut-off rim back inside the viewport by the slack
       instead of stranding it out of reach. Either way the
       field always overlaps the view: at the bound its near
       rim still sits inside the far edge by the slack, so no
       pan state puts every dot off screen, and the core is
       always one reset or reverse drag away. Below 1x the
       growth term would run negative, so it is clamped at
       zero before the slack is added: the box is the slack
       alone, the shrunken field sits essentially centered
       with only slack play, and it still always overlaps
       the view. */
    function panLimit(dim) {
      var R = fieldRadius();
      return Math.max(0, R * view.scale - Math.min(R, dim / 2)) + D.PAN_BASE_FRAC * Math.min(cssW, cssH);
    }
    function clampPan() {
      var limX = Math.max(0, panLimit(cssW));
      var limY = Math.max(0, panLimit(cssH));
      view.x = clamp(view.x, -limX, limX);
      /* MOBILEFIX: the vertical bound also carries the top view
         inset, so a panned-up field can rise through the whole
         reserved header band instead of stopping at the old clamp
         (Hayden: "It won't navigate above where it's at now"). */
      var limYUp = limY + viewInsetTop;
      view.y = clamp(view.y, -limYUp, limY);
    }
    /* Zoom by factor around a screen point: the field point
       under the pointer stays under the pointer. A zoom that
       the clamp fully absorbs changes nothing, pan included. */
    function applyZoomAt(pt, factor) {
      if (!(factor > 0) || factor === 1 || !cssW || !cssH) return;
      var c = center();
      var f = screenToField(pt);
      var ns = clamp(view.scale * factor, D.ZOOM_MIN, D.ZOOM_MAX);
      if (ns === view.scale) return;
      view.scale = ns;
      view.x = pt.x - c.x - (f.x - c.x) * ns;
      view.y = pt.y - c.y - (f.y - c.y) * ns;
      clampPan();
    }
    /* Double-click / double-tap home: an eased glide back to
       the fitted view (instant under reduced motion). */
    function resetView() {
      if (view.scale === 1 && view.x === 0 && view.y === 0) { viewAnim = null; return; }
      if (reduced) { view.scale = 1; view.x = 0; view.y = 0; viewAnim = null; return; }
      viewAnim = { s: view.scale, x: view.x, y: view.y, t: 0 };
    }
    function zoomText(s) {
      var v = Math.round(s * 100) / 100;
      return (v % 1 === 0 ? v.toFixed(1) : String(v)) + 'x';
    }

    /* ---- Dot model ---- */
    /* A record's band keys (1.9.0): the rec.bands map, kept to
       string values only; anything else reads as no keys, and
       a dimension the record does not name resolves to that
       dimension's fallback band. */
    function sanitizeBandKeys(v) {
      var out = {};
      if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
      Object.keys(v).forEach(function (k) { if (typeof v[k] === 'string') out[k] = v[k]; });
      return out;
    }
    /* The band a dot sits in under the ACTIVE dimension: its
       state's band in the status dimension (the standing
       rule), its named band key in any other, the dimension's
       fallback when the key is absent or unknown. */
    function dimBandFor(stateKey, bandKeys) {
      if (activeDim === 'status') return stateDefs[stateKey].band;
      var set = dimSets[activeDim];
      var idx = set.bandIndexByKey[bandKeys ? bandKeys[activeDim] : undefined];
      return typeof idx === 'number' ? idx : dimFallback[activeDim];
    }
    function makeDot(id, stateKey, bandKeys) {
      var p = placement(id);
      var sd = stateDefs[stateKey];
      var band = dimBandFor(stateKey, bandKeys);
      var r = targetRadius(band, p.jitter);
      return {
        id: id, state: stateKey, band: band, bandKeys: bandKeys || {},
        angle: p.angle, jitter: p.jitter, sfactor: p.sfactor, ssign: p.ssign,
        size: p.size, twPhase: p.twPhase, twSpeed: p.twSpeed,
        radius: r, radiusFrom: r, radiusTo: r, travel: 1,
        colFrom: { r: sd.color.r, g: sd.color.g, b: sd.color.b },
        alpha: 0, alphaTarget: 1, leaving: false, flare: 0,
        engageT: 0, engagedUntil: -1, dockSlot: 0,
        beamAge: 0, beamPhase: 0, selAccum: 0, engAccum: 0,
        beamDrift: p.bphase, beamDrift0: p.bphase, driftRate: p.bdrift,
        park: null, selBeamPhase: 0, selBeamAge: 0,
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
      /* A parked dot (1.6.1, see parkDot) has no home but its
         park: the captured polar position, exactly, with no
         breathing on top. */
      if (d.park) {
        return { x: c.x + Math.cos(d.park.angle) * R * d.park.radiusFrac, y: c.y + Math.sin(d.park.angle) * R * d.park.radiusFrac };
      }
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
      /* A parked dot is never pulled: the engagement lerp is
         part of what parking suspends, and the dock point
         rotates with time, so composing it would drift the
         park. The pull resumes from its frozen engageT when
         the park clears. */
      if (d.engageT > 0 && !d.park) {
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
      var period = band.glowPeriod, depth = band.glowDepth;
      /* A system-engaged dot pulsates faster and deeper than
         its band's base rate (1.4.0): the quickened pulse is
         one of the two signs the core is working the dot, the
         beam and its own-color particles are the others.
         Reduced motion parks every dot at the midpoint above,
         engaged or not: no extra pulsation. */
      if (d.engagedUntil > 0) {
        period = band.glowPeriod * D.ENGAGE_PULSE_FACTOR;
        depth = Math.min(1, band.glowDepth + D.ENGAGE_PULSE_DEPTH_ADD);
      }
      depth *= fx; /* the slider shallows every pulse (1.7.0); at 0 the glow sits steady */
      var wave = 0.5 + 0.5 * Math.sin(TAU * time / period + d.twPhase);
      return (1 - depth) + depth * wave;
    }
    /* The plasma beam's intensity for an engaged dot: full at
       the moment of connection, decaying exponentially toward
       BEAM_FLOOR the longer the connection lasts. The flow
       phase advances at BEAM_FLOW_CYCLES times the same decay
       factor (without the floor), so the phase integral is
       bounded by BEAM_FLOW_CYCLES x BEAM_DECAY_S cycles however
       long the beam stays connected: movement is
       duration-normalized. */
    function beamIntensity(d) {
      /* The slider scales the beam here, at its one choke
         point (1.7.0): the strands and the flow packets all
         read this value, so one multiplication quiets them
         together; at 0 the beam is off and drawBeam's
         intensity check never draws. */
      return (D.BEAM_FLOOR + (1 - D.BEAM_FLOOR) * Math.exp(-d.beamAge / D.BEAM_DECAY_S)) * fx;
    }
    function beamActive(d) { return d.engagedUntil > 0 && !d.leaving; }
    /* The gold selection beam (1.6.1): live for the selected
       dot in field mode for as long as the selection lasts.
       In the nested model the selection feed is null and the
       beam is off with it; a leaving dot's beam ends as the
       dot departs. */
    function selectionBeamActive(d) {
      return mode === 'field' && selectedId !== null && d.id === selectedId && !d.leaving;
    }
    function dotRender(d) {
      var base = baseColor(d);
      var band = bands[d.band];
      var tw = reduced ? 1 : 0.5 + 0.5 * Math.sin(time * d.twSpeed + d.twPhase);
      var a = clamp(stateAlpha(d) * d.alpha * ((1 - D.TWINKLE_ALPHA_AMP) + D.TWINKLE_ALPHA_AMP * tw) * (1 + 0.4 * d.flare), 0, 1);
      /* Under a spotlight (1.9.0) an unlit band's dots ghost:
         smaller and dimmed by the SPOT_GHOST factors, never
         removed. With no spotlight both factors are 1 and the
         render is the standing one. */
      var ghost = dotGhosted(d);
      return {
        pos: d.renderPos,
        rgb: brighten(base, band.brightness),
        alpha: ghost ? a * D.SPOT_GHOST_ALPHA : a,
        radius: d.size * band.sizeScale * ((1 - D.TWINKLE_RADIUS_AMP) + D.TWINKLE_RADIUS_AMP * tw) * (1 + 1.6 * d.flare) * (ghost ? D.SPOT_GHOST_SCALE : 1),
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
      /* The destination band is the ACTIVE dimension's band
         for the new state (1.9.0): in the status dimension
         that is the state's band, exactly as before. */
      d.band = dimBandFor(newState, d.bandKeys);
      d.radiusTo = targetRadius(d.band, d.jitter);
      d.travel = reduced ? 1 : 0;
      if (reduced) d.radius = d.radiusTo;
      d.anchor = null; /* a real stage change discards the view-only re-anchor */
    }
    /* A pure re-band (1.9.0): the dot's band changes under the
       active dimension without a state change (a dimension
       switch, or a data refresh carrying new band keys). The
       radius travels on the same ease; the color does not
       cross-fade (colFrom is re-based to the current color,
       so the travel's color lerp is a no-op), and the
       view-only re-anchor is discarded, as a stage change
       discards it. */
    function retargetBand(d, nb) {
      d.colFrom = baseColor(d);
      d.radiusFrom = d.radius;
      d.band = nb;
      d.radiusTo = targetRadius(nb, d.jitter);
      d.travel = reduced ? 1 : 0;
      if (reduced) d.radius = d.radiusTo;
      d.anchor = null;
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
        /* Thinning keeps the hottest records of the ACTIVE
           dimension (1.9.0): its innermost band first, as the
           status dimension's always did. */
        return { rec: rec, i: i, state: st, band: st ? dimBandFor(st, sanitizeBandKeys(rec && rec.bands)) : 0, h: hashId(rec && rec.id) };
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
          bandKeys: sanitizeBandKeys(rec.bands),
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
          /* The record's band keys refresh with its data
             (1.9.0): a state change travels through
             beginTravel; a keys-only change re-bands in place. */
          d.bandKeys = sanitizeBandKeys(rec.bands);
          if (d.state !== st) beginTravel(d, st);
          else {
            var nb = dimBandFor(st, d.bandKeys);
            if (nb !== d.band) retargetBand(d, nb);
          }
        } else {
          d = makeDot(id, st, sanitizeBandKeys(rec.bands));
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
            /* A fresh connection: the beam starts at full
               intensity with its flow phase at zero. A refresh
               of a live hold does NOT restart either: the
               connection, and its fading, continue. */
            d.beamAge = 0;
            d.beamPhase = 0;
            d.beamDrift = d.beamDrift0;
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

    /* Parking (1.6.1): selecting a dot freezes it where it
       sits. parkDot captures the dot's currently rendered
       position as a polar park (angle, radius as a fraction
       of the field radius, so a resize rescales the park with
       the field). While the park holds, update() suspends
       the dot's drift, its band migration, and its engagement
       progression, homePosition returns the park point
       exactly, and renderPosition never composes the
       engagement pull on top of it. The viewport is not part
       of the park: pan and zoom transform the parked point
       like any other field point. */
    function parkDot(d) {
      if (!d || d.park) return;
      var pos = renderPosition(d);
      var c = center(), R = fieldRadius();
      var dx = pos.x - c.x, dy = pos.y - c.y;
      d.park = {
        angle: Math.atan2(dy, dx),
        radiusFrac: R > 0 ? Math.sqrt(dx * dx + dy * dy) / R : 0,
      };
      /* The captured point becomes home: any snap in flight
         is discharged, so nothing keeps gliding underneath
         the park. The selection beam starts its flow here. */
      d.snapT = 1; d.snapFrom = null;
      d.selBeamPhase = 0; d.selBeamAge = 0;
      d.beamDrift = d.beamDrift0;
    }
    /* Releasing the park: the dot's home is re-derived from
       the parked point, so normal motion resumes from exactly
       where the dot sits. An engagement pull in flight
       (engageT strictly between 0 and ~1) resumes from the
       composed point it froze at: the home is solved so that
       home lerped toward the current dock point by the frozen
       engageT lands back on the park point. A dot parked
       essentially at the dock (engageT past 0.9) simply stays
       docked; its home is left alone. A migration in flight
       restarts from the parked radius toward its target, and
       the freed dot's small residual (the orbit's breathing)
       resolves through the snap ease, like any release. */
    function unparkDot(d) {
      if (!d || !d.park) return;
      var park = d.park;
      d.park = null;
      var c = center(), R = fieldRadius();
      var px = { x: c.x + Math.cos(park.angle) * R * park.radiusFrac, y: c.y + Math.sin(park.angle) * R * park.radiusFrac };
      var e = d.engageT > 0 ? smoothstep(d.engageT) : 0;
      if (e > 0.9) return;
      var home = px;
      if (e > 0) {
        var dock = dockPosition(d);
        home = { x: (px.x - e * dock.x) / (1 - e), y: (px.y - e * dock.y) / (1 - e) };
      }
      var hx = home.x - c.x, hy = home.y - c.y;
      var hang = Math.atan2(hy, hx);
      /* homePosition breathes the radius by the angle; divide
         it back out so the re-derived home renders at the
         solved point, not a breath away from it. */
      var breathe = reduced ? 1 : 1 + 0.015 * Math.sin(time * 0.6 + hang * 3);
      var hfrac = R > 0 ? Math.sqrt(hx * hx + hy * hy) / (R * breathe) : 0;
      if (d.anchor) {
        d.anchorAngle = hang;
        d.anchor.radius = clamp(hfrac, 0.05, 1.05);
      } else {
        d.angle = hang;
        d.radius = hfrac;
        if (d.travel < 1) { d.radiusFrom = hfrac; d.travel = 0; }
      }
      if (e === 0) { d.snapFrom = px; d.snapT = reduced ? 1 : 0; }
    }

    /* The user's selection (1.4.0; parking and the gold
       selection beam, 1.6.1): the host marks the dot the user
       selected (its hover card is open, 1.6.0; the modal HUD
       before that) and clears the mark when the card closes.
       While marked, the dot parks where it sits (parkDot
       above), emanates gold particles, and carries the gold
       selection beam. An id naming no live dot clears the
       mark instead. */
    function setSelected(id) {
      if (destroyed) return false;
      if (id == null) {
        if (selectedId !== null) unparkDot(dotsById[selectedId]);
        selectedId = null;
        return true;
      }
      var key = String(id);
      if (!dotsById[key] || dotsById[key].leaving) {
        if (selectedId !== null) unparkDot(dotsById[selectedId]);
        selectedId = null;
        return false;
      }
      if (selectedId !== key) {
        if (selectedId !== null) unparkDot(dotsById[selectedId]);
        selectedId = key;
        parkDot(dotsById[key]);
      }
      return true;
    }

    /* The selected dot's screen position (1.6.0): where the
       dot is drawn right now, in canvas CSS px, with its drawn
       radius scaled to screen px. The host polls this each
       frame to anchor the selection hover card to the dot.
       Since 1.6.1 the selected dot parks in the field, so the
       feed is steady under the card; it still rides pan and
       zoom with the view transform, which is what the host
       follows. Null when nothing is selected, the dot is gone
       or leaving, or the nested model is up (the card belongs
       to the field). */
    function selectedPosition() {
      if (destroyed || mode !== 'field' || selectedId === null) return null;
      var d = dotsById[selectedId];
      if (!d || d.leaving) return null;
      var sp = fieldToScreen(d.renderPos);
      return { id: d.id, x: sp.x, y: sp.y, radius: dotRender(d).radius * view.scale };
    }

    /* ---- The guide dot (1.12.0, MISSIONTRACK) ----
       setGuideDot(id) names the dot the ring highlights; null
       (or undefined) clears it. The ring's pulse strength is a
       pure function of the clock: the shared cadence's on
       window carries a sine (up and back down inside the
       second), the off window is zero, and reduced motion
       holds GUIDE_STEADY. guidePosition() mirrors
       selectedPosition()'s contract, with the RING's radius:
       where a host (or a test) can see the ring is. */
    function setGuideDot(id) {
      guideId = (id === null || id === undefined) ? null : String(id);
      kick();
    }
    function guideDot() { return guideId; }
    function guideStrength() {
      if (reduced) return GUIDE_STEADY;
      var cycle = GUIDE_PULSE_ON_MS + GUIDE_PULSE_OFF_MS;
      var phase = nowFn() % cycle;
      if (phase >= GUIDE_PULSE_ON_MS) return 0;
      return Math.sin(Math.PI * (phase / GUIDE_PULSE_ON_MS));
    }
    function guideRingRadius(d) {
      return dotRender(d).radius + 5 + 4 * guideStrength();
    }
    function guidePosition() {
      if (destroyed || mode !== 'field' || guideId === null) return null;
      var d = dotsById[guideId];
      if (!d || d.leaving || !d.renderPos) return null;
      if (!reduced && guideStrength() <= 0) return null;
      var sp = fieldToScreen(d.renderPos);
      return { id: d.id, x: sp.x, y: sp.y, radius: guideRingRadius(d) * view.scale };
    }
    /* Paint: in field space under the view transform (like the
       dots themselves), above the dot — the ring is drawn in
       render() after the dot pass. Two strokes: the ring proper
       and a soft outer halo, both scaled by the pulse strength;
       at zero strength nothing paints. */
    function drawGuideRing() {
      if (guideId === null || mode !== 'field') return;
      var d = dotsById[guideId];
      if (!d || d.leaving || !d.renderPos) return;
      var s = guideStrength();
      if (s <= 0) return;
      var r = guideRingRadius(d);
      ctx.beginPath();
      ctx.arc(d.renderPos.x, d.renderPos.y, r + 4, 0, TAU);
      ctx.strokeStyle = 'rgba(' + GUIDE_RGB + ',' + (0.16 * s).toFixed(4) + ')';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(d.renderPos.x, d.renderPos.y, r, 0, TAU);
      ctx.strokeStyle = 'rgba(' + GUIDE_RGB + ',' + (0.25 + 0.70 * s).toFixed(4) + ')';
      ctx.lineWidth = 2 + 1.5 * s;
      ctx.stroke();
    }

    /* ---- Keyboard navigation (additive, GUI P4) ----
       The host's keyboard path steps the SAME selection a
       pointer tap sets (setSelected above, with everything it
       carries: the gold emanation today, the park and the gold
       beam where the selection build provides them), so a
       keyboard selection and a tapped selection are the same
       state, never parallel ones. The cycle order is stable and
       documented: band first (outermost band to innermost),
       then the dot's placement angle (its anchor angle when
       re-anchored), then id as the final tiebreak. The order is
       computed from the field's geometry at the moment the live
       dot SET last changed and is cached against that set, so
       ambient drift and band travel between keypresses can
       never reorder the walk mid-sequence; a data refresh that
       adds or removes dots rebuilds it. Leaving dots are not
       in the order. In the nested model there is no field to
       walk: both entry points stand down. */
    var navOrder = null;
    var navOrderKey = '';
    function computeNavOrder() {
      var live = dots.filter(function (d) { return !d.leaving; });
      var key = live.map(function (d) { return d.id; }).sort().join('|');
      if (navOrder && key === navOrderKey) return navOrder;
      var sorted = live.slice().sort(function (a, b) {
        if (a.band !== b.band) return a.band - b.band;
        var aa = wrapAngle(a.anchor ? a.anchorAngle : a.angle);
        var bb = wrapAngle(b.anchor ? b.anchorAngle : b.angle);
        if (aa !== bb) return aa - bb;
        return a.id < b.id ? -1 : (a.id > b.id ? 1 : 0);
      });
      navOrder = sorted.map(function (d) { return d.id; });
      navOrderKey = key;
      return navOrder;
    }
    function cycleOrder() {
      if (destroyed || mode !== 'field') return [];
      return computeNavOrder().slice();
    }
    /* Step the selection one dot along the cycle order,
       wrapping at both ends. With no selection (or a selection
       the field no longer holds), forward starts at the first
       dot and backward at the last. Returns the newly selected
       id, or null when the field holds no dot to select. */
    function cycleSelection(dir) {
      if (destroyed || mode !== 'field') return null;
      var order = computeNavOrder();
      if (!order.length) return null;
      var step = dir < 0 ? -1 : 1;
      var idx = selectedId === null ? -1 : order.indexOf(selectedId);
      var next = idx < 0
        ? (step > 0 ? order[0] : order[order.length - 1])
        : order[(idx + step + order.length) % order.length];
      if (!setSelected(next)) return null;
      return next;
    }

    /* Restore a viewport captured from stats().view (additive,
       GUI P4): the host snapshots the view before a screen that
       replaces the field unmounts it and hands the snapshot
       back when the field remounts, so the user's pan and zoom
       survive the round trip. The scale clamps to the zoom
       range and the pan re-clamps against the current canvas,
       exactly as a live gesture would leave it; a reset glide
       in flight is cancelled. */
    function restoreView(v) {
      if (destroyed || !v) return false;
      view.scale = (typeof v.scale === 'number' && isFinite(v.scale)) ? clamp(v.scale, D.ZOOM_MIN, D.ZOOM_MAX) : 1;
      view.x = (typeof v.x === 'number' && isFinite(v.x)) ? v.x : 0;
      view.y = (typeof v.y === 'number' && isFinite(v.y)) ? v.y : 0;
      viewAnim = null;
      clampPan();
      return true;
    }

    /* ---- Banding dimensions and the spotlight (1.9.0,
       Standard 13) ----
       setBandDimension switches what the rings mean: the
       active set swaps in, every live dot travels to the band
       the new dimension assigns it (the standing migration
       ease; instant under reduced motion), the guide rings
       and tints re-lay to the new set's count, and the
       spotlight clears, because band keys change meaning with
       the dimension. The keyboard walk's cached order is
       dropped with the bands it was sorted by. An unknown
       dimension changes nothing and answers false; switching
       to the live dimension is a no-op that answers true. The
       selection and the viewport are untouched: focus and
       filter compose, neither clears the other. */
    function setBandDimension(key) {
      if (destroyed) return false;
      if (key === activeDim) return true;
      if (!dimSets[key]) return false;
      activeDim = key;
      bands = dimSets[key].bands;
      bandIndexByKey = dimSets[key].bandIndexByKey;
      bandWidth = dimSets[key].bandWidth;
      spotLit = null;
      navOrder = null;
      navOrderKey = '';
      dots.forEach(function (d) {
        if (d.leaving) return;
        var nb = dimBandFor(d.state, d.bandKeys);
        /* Retarget on a band change OR on a target change:
           two dimensions can assign a dot the same band INDEX
           at different radii (the third of six status bands is
           not the third of four priority bands), and the index
           alone would leave the dot at the old ring. */
        if (nb !== d.band || targetRadius(nb, d.jitter) !== d.radiusTo) retargetBand(d, nb);
      });
      buildBandGradients();
      return true;
    }
    function bandDimension() { return activeDim; }
    /* The spotlight: the named bands of the ACTIVE dimension
       render full size; the rest ghost (dotRender, drawBands,
       and the ring labels all read the same set). Keys naming
       no band of the dimension drop out; an empty result (or
       a null argument) is the standard field, no spotlight.
       A non-array argument changes nothing and answers false. */
    function setSpotlight(keys) {
      if (destroyed) return false;
      if (keys == null) { spotLit = null; return true; }
      if (!Array.isArray(keys)) return false;
      var set = {};
      var n = 0;
      keys.forEach(function (k) {
        if (typeof bandIndexByKey[k] === 'number' && !set[k]) { set[k] = true; n++; }
      });
      spotLit = n ? set : null;
      return true;
    }
    function spotlight() {
      return spotLit ? Object.keys(spotLit) : [];
    }
    /* The active dimension's bands with their live counts
       (leaving dots are on their way out and do not count)
       and their lit state: the chip rail's and the ring
       labels' one source, so the words on the surface and
       the words on the rings can never disagree. */
    function bandCounts() {
      var counts = bands.map(function () { return 0; });
      dots.forEach(function (d) { if (!d.leaving) counts[d.band]++; });
      return bands.map(function (b, i) {
        return { key: b.key, label: b.label, count: counts[i], lit: !spotLit || !!spotLit[b.key] };
      });
    }
    function dotGhosted(d) {
      return !!(spotLit && !spotLit[bands[d.band].key]);
    }

    /* ---- Pointer machine ---- */
    function eventPoint(e) {
      var rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : { left: 0, top: 0 };
      return { x: (e.clientX || 0) - rect.left, y: (e.clientY || 0) - rect.top };
    }
    function dotAt(pos) {
      /* Pointer positions arrive in screen px; dots live in
         field coordinates. Convert once, here, so every caller
         (tap, hover, double-click) picks through the same
         viewport transform the renderer draws with. */
      var fp = screenToField(pos);
      var best = null, bestDist = hitRadiusPx;
      for (var i = 0; i < dots.length; i++) {
        var d = dots[i];
        if (d.leaving) continue;
        var dx = fp.x - d.renderPos.x, dy = fp.y - d.renderPos.y;
        var dist = Math.sqrt(dx * dx + dy * dy);
        if (dist <= bestDist) { bestDist = dist; best = d; }
      }
      return best;
    }
    /* The empty-space band probe (1.11.0, BANDLABEL): see the
       factory header. Screen px in (the same frame eventPoint
       produces), the active dimension's band identity out, or
       null when a dot holds the point, when the point is off
       the rings, or when there is no field to ask. */
    function bandAt(pos) {
      if (destroyed || mode !== 'field') return null;
      if (!cssW || !cssH || !pos) return null;
      if (dotAt(pos)) return null;
      var fp = screenToField(pos);
      var c = center();
      var dx = fp.x - c.x, dy = fp.y - c.y;
      var r = Math.sqrt(dx * dx + dy * dy) / fieldRadius();
      for (var i = 0; i < bands.length; i++) {
        if (r >= bands[i].lo && r <= bands[i].hi) {
          return { key: bands[i].key, label: bands[i].label, index: i };
        }
      }
      return null;
    }
    function snapHome(d) {
      if (d.grabPos) { d.snapFrom = { x: d.grabPos.x, y: d.grabPos.y }; d.snapT = reduced ? 1 : 0; }
    }
    function emitHover(id, point) {
      hoverId = id;
      hoverLastEmit = time;
      if (onHover) onHover(id, point || null);
    }

    /* The second touch point turns the gesture into a pinch:
       any dot press or pan in progress is cancelled first
       (a grabbed dot snaps home), so a pinch never inherits
       a half-finished drag. */
    function touchPoints() {
      return Object.keys(touches).map(function (k) { return touches[k]; });
    }
    function beginPinch() {
      if (press) {
        var d = dotsById[press.id];
        if (d) { if (press.dragging) snapHome(d); d.grabPos = null; }
        press = null;
      }
      panPress = null;
      candSpot = null; candTime = 0; dwellArmed = false;
      var pts = touchPoints();
      if (pts.length !== 2) { pinch = null; return; }
      pinch = {
        prevDist: Math.sqrt((pts[0].x - pts[1].x) * (pts[0].x - pts[1].x) + (pts[0].y - pts[1].y) * (pts[0].y - pts[1].y)),
        prevMid: { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 },
      };
    }

    function onPointerDown(e) {
      if (destroyed || mode !== 'field') return;
      var kind = e.pointerType === 'touch' ? 'touch' : 'mouse';
      var pos = eventPoint(e);
      viewAnim = null; /* any press takes the view back from a reset glide */
      if (kind === 'touch' && e.pointerId != null) {
        touches[e.pointerId] = { x: pos.x, y: pos.y };
        if (Object.keys(touches).length === 2) { beginPinch(); return; }
        if (pinch) return;
      }
      press = null; panPress = null; candSpot = null; candTime = 0; dwellArmed = false;
      var d = dotAt(pos);
      if (!d) {
        /* Empty space: the press is a pan candidate. It moves
           the view only once it travels past the grab
           threshold, and it can never become a dot press. */
        panPress = {
          kind: kind, sx0: pos.x, sy0: pos.y, lastSX: pos.x, lastSY: pos.y,
          vx0: view.x, vy0: view.y, moved: false,
        };
        if (canvas.setPointerCapture && e.pointerId != null) {
          try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* capture is a nicety */ }
        }
        return;
      }
      var fp = screenToField(pos);
      press = {
        id: d.id, kind: kind, sx0: pos.x, sy0: pos.y, lastSX: pos.x, lastSY: pos.y,
        offsetX: fp.x - d.renderPos.x, offsetY: fp.y - d.renderPos.y,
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
      if (kind === 'touch' && e.pointerId != null && touches[e.pointerId]) {
        touches[e.pointerId] = { x: pos.x, y: pos.y };
        if (pinch) {
          /* Pinch: zoom around the moving midpoint by the
             spread ratio, then let the midpoint's own travel
             drag the view. Incremental, so the field point
             under the fingers tracks them. */
          var pts = touchPoints();
          if (pts.length === 2) {
            var nd = Math.sqrt((pts[0].x - pts[1].x) * (pts[0].x - pts[1].x) + (pts[0].y - pts[1].y) * (pts[0].y - pts[1].y));
            var nm = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
            if (pinch.prevDist > 0 && nd > 0) applyZoomAt(nm, nd / pinch.prevDist);
            view.x += nm.x - pinch.prevMid.x;
            view.y += nm.y - pinch.prevMid.y;
            clampPan();
            pinch.prevDist = nd; pinch.prevMid = nm;
          }
          return;
        }
      }
      if (pinch) return;
      if (press && press.kind === kind) {
        press.lastSX = pos.x; press.lastSY = pos.y;
        if (!press.dragging && !press.noGrab) {
          var dx = pos.x - press.sx0, dy = pos.y - press.sy0;
          if (Math.sqrt(dx * dx + dy * dy) > grabPx) press.dragging = true;
        }
        return;
      }
      if (press) return;
      if (panPress && panPress.kind === kind) {
        panPress.lastSX = pos.x; panPress.lastSY = pos.y;
        var pdx = pos.x - panPress.sx0, pdy = pos.y - panPress.sy0;
        if (Math.sqrt(pdx * pdx + pdy * pdy) > grabPx) panPress.moved = true;
        if (panPress.moved) {
          view.x = panPress.vx0 + pdx;
          view.y = panPress.vy0 + pdy;
          clampPan();
        }
        return;
      }
      if (panPress) return;
      if (mode !== 'field') return;
      /* Hover: mouse only; touch has no hover. */
      if (kind !== 'mouse' || !onHover) return;
      var d = dotAt(pos);
      var id = d ? d.id : null;
      if (id !== hoverId) emitHover(id, pos);
      else if (id !== null && time - hoverLastEmit > D.HOVER_THROTTLE_S) emitHover(id, pos);
    }
    function onPointerUp(e, canceled) {
      if (destroyed) return;
      var kind = e.pointerType === 'touch' ? 'touch' : 'mouse';
      var pos = eventPoint(e);
      if (kind === 'touch' && e.pointerId != null) {
        delete touches[e.pointerId];
        if (pinch && Object.keys(touches).length < 2) pinch = null;
      }
      if (panPress && kind === panPress.kind) {
        var pp = panPress;
        panPress = null;
        /* An unmoved press released inside the tap slop is a
           tap on empty space (1.6.0): the host hears it through
           onEmptyTap (either kind) so it can dismiss the
           selection hover card. A canceled pan and a pan that
           actually moved never count as taps. */
        if (!canceled && !pp.moved) {
          var edx = pos.x - pp.sx0, edy = pos.y - pp.sy0;
          if (Math.sqrt(edx * edx + edy * edy) <= tapSlopPx && onEmptyTap) {
            onEmptyTap({ kind: kind, x: pos.x, y: pos.y });
          }
        }
        /* A touch tap on empty space: the second one inside
           the double-tap window glides the view home. A
           canceled pan (the browser took the gesture) and a
           pan that actually moved never count as taps. */
        if (!canceled && !pp.moved && kind === 'touch') {
          var tdx = pos.x - pp.sx0, tdy = pos.y - pp.sy0;
          if (Math.sqrt(tdx * tdx + tdy * tdy) <= tapSlopPx) {
            if (lastEmptyTap && time - lastEmptyTap.t <= D.DOUBLE_TAP_S
              && Math.sqrt((pos.x - lastEmptyTap.x) * (pos.x - lastEmptyTap.x) + (pos.y - lastEmptyTap.y) * (pos.y - lastEmptyTap.y)) <= 48) {
              lastEmptyTap = null;
              resetView();
            } else {
              lastEmptyTap = { t: time, x: pos.x, y: pos.y };
            }
          }
        }
        return;
      }
      if (!press) return;
      if (kind !== press.kind) return;
      var d = dotsById[press.id];
      var wasDragging = press.dragging;
      var pressId = press.id, pressKind = press.kind;
      var x0 = press.sx0, y0 = press.sy0;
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
        /* A parked dot (1.6.1) re-anchors its park, not an
           anchor the park would override anyway: the user's
           deliberate move becomes the dot's new still point. */
        if (d.park) { d.park.angle = ang; d.park.radiusFrac = rad; }
        else { d.anchor = { angle: ang, radius: rad }; d.anchorAngle = ang; }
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

    /* Wheel zoom (1.5.0): exponential in the wheel delta, so
       a trackpad's stream of small deltas and a mouse wheel's
       notches both land smoothly; centered on the pointer. */
    function onWheel(e) {
      if (destroyed || mode !== 'field') return;
      var dy = typeof e.deltaY === 'number' ? e.deltaY : 0;
      if (!dy) return;
      if (e.deltaMode === 1) dy *= 16; /* lines, not px */
      if (typeof e.preventDefault === 'function') { try { e.preventDefault(); } catch (err) { /* a nicety */ } }
      viewAnim = null;
      applyZoomAt(eventPoint(e), Math.exp(-dy * D.ZOOM_WHEEL_RATE));
    }
    /* Double-click on empty space glides home. A double-click
       on a dot is the dot's business, never a reset. */
    function onDblClick(e) {
      if (destroyed || mode !== 'field') return;
      if (dotAt(eventPoint(e))) return;
      resetView();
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
      /* The grab target lives in field coordinates: convert
         the pointer's screen point, then subtract the press
         offset (also field space, taken at press time). */
      var fp = screenToField({ x: press.lastSX, y: press.lastSY });
      var tx = fp.x - press.offsetX, ty = fp.y - press.offsetY;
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

    /* ---- Beams and particles (1.4.0) ----
       While a dot is engaged, its beam ages: intensity decays
       toward its floor and the flow phase advances in
       proportion to the undecayed intensity, which is what
       bounds the total movement (see beamIntensity). The
       emitters run off the same per-dot accumulators: the
       selected dot sheds gold, an engaged dot sheds its own
       state color. Spawning stops at the pool cap; the oldest
       particles are never recycled early, new spawns simply
       skip, so a busy field degrades to fewer particles, never
       to unbounded work. Reduced motion spawns nothing and
       ages no beam (its connector is a static line). */
    function spawnParticle(x, y, rgb, spread) {
      if (fx <= 0) return; /* the slider at zero: no particles at all (1.7.0) */
      if (particles.length >= D.PARTICLE_CAP) return;
      var ang = Math.random() * TAU;
      var sp = 6 + Math.random() * spread;
      particles.push({
        x: x, y: y,
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 5,
        age: 0, life: D.PARTICLE_LIFE_S * (0.7 + Math.random() * 0.6),
        rgb: rgb, size: 3.5 + Math.random() * 4,
      });
    }
    function updateBeamsAndParticles(dt) {
      for (var i = 0; i < dots.length; i++) {
        var d = dots[i];
        /* A parked dot's engagement beam does not age either
           (1.6.1): the pull, and its fading, are suspended
           with the rest of the dot's engagement state. */
        if (beamActive(d) && !d.park) {
          d.beamAge += dt;
          d.beamPhase += D.BEAM_FLOW_CYCLES * Math.exp(-d.beamAge / D.BEAM_DECAY_S) * dt;
          d.beamDrift += d.driftRate * dt;
        }
        /* The selection beam's flow (1.6.1): a steady advance
           at the flow rate of its held intensity, so the
           strands keep moving for as long as the dot stays
           selected and the phase never runs down. The drift
           advances with it (1.7.1), at the dot's own seeded
           rate, so the layered wobble keeps wandering. */
        if (selectionBeamActive(d)) {
          d.selBeamAge += dt;
          d.selBeamPhase += D.BEAM_FLOW_CYCLES * D.BEAM_SELECT_INTENSITY * dt;
          d.beamDrift += d.driftRate * dt;
        }
        if (reduced) continue;
        if (selectedId !== null && d.id === selectedId && !d.leaving) {
          d.selAccum += D.SELECT_SPAWN_PER_S * fx * dt;
          while (d.selAccum >= 1) { d.selAccum -= 1; spawnParticle(d.renderPos.x, d.renderPos.y, goldRGB, 22); }
        }
        if (beamActive(d)) {
          d.engAccum += D.ENGAGE_SPAWN_PER_S * fx * dt;
          var col = baseColor(d);
          while (d.engAccum >= 1) { d.engAccum -= 1; spawnParticle(d.renderPos.x, d.renderPos.y, col, 18); }
        }
      }
      for (var j = particles.length - 1; j >= 0; j--) {
        var p = particles[j];
        p.age += dt;
        if (p.age >= p.life) { particles.splice(j, 1); continue; }
        var damp = Math.exp(-1.6 * dt);
        p.vx *= damp; p.vy = p.vy * damp - 3 * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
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
      /* The reset glide (1.5.0): ease the view home over
         ZOOM_RESET_S. Any press or wheel cancels it where it
         starts (the handlers clear viewAnim). */
      if (viewAnim) {
        viewAnim.t += dt / D.ZOOM_RESET_S;
        var ve = easeOutCubic(Math.min(viewAnim.t, 1));
        view.scale = lerp(viewAnim.s, 1, ve);
        view.x = lerp(viewAnim.x, 0, ve);
        view.y = lerp(viewAnim.y, 0, ve);
        if (viewAnim.t >= 1) { view.scale = 1; view.x = 0; view.y = 0; viewAnim = null; }
      }
      /* The zoom indicator's state machine: while the scale
         is changing it is up; once the scale settles it holds
         for ZOOM_HOLD_S, then fades. Under reduced motion it
         snaps between states with no fade. */
      if (view.scale !== indScale) { indScale = view.scale; indHold = 0; indTarget = 1; }
      else if (indTarget > 0) {
        indHold += dt;
        if (indHold >= D.ZOOM_HOLD_S) indTarget = 0;
      }
      indAlpha = reduced ? indTarget : moveToward(indAlpha, indTarget, dt / D.ZOOM_FADE_S);
      var dead = [];
      for (var i = 0; i < dots.length; i++) {
        var d = dots[i];
        var band = bands[d.band];
        /* A parked dot's motion systems are suspended (1.6.1):
           no orbital drift, no migration progression, no
           engagement progression. Its fade, flare decay, and
           snap still run: none of them move its home. */
        if (!reduced && !d.park) {
          var sp = band.speed * d.sfactor * d.ssign;
          d.angle = wrapAngle(d.angle + sp * dt);
          if (d.anchor) d.anchorAngle = wrapAngle(d.anchorAngle + sp * dt);
        }
        if (d.travel < 1 && !d.park) {
          d.travel = Math.min(1, d.travel + dt / D.TRAVEL_S);
          d.radius = lerp(d.radiusFrom, d.radiusTo, smoothstep(d.travel));
        }
        d.alpha = reduced ? d.alphaTarget : moveToward(d.alpha, d.alphaTarget, dt / D.FADE_S);
        if (d.leaving && d.alpha <= 0.001) dead.push(d);
        if (d.flare > 0) d.flare = Math.max(0, d.flare - dt / D.FLARE_S);
        if (d.engagedUntil > 0 && !d.park) {
          if (time <= d.engagedUntil) {
            d.engageT = reduced ? 1 : Math.min(1, d.engageT + dt / D.ENGAGE_TRAVEL_S);
          } else {
            d.engageT = reduced ? 0 : Math.max(0, d.engageT - dt / D.ENGAGE_TRAVEL_S);
            if (d.engageT <= 0) { d.engagedUntil = -1; d.beamAge = 0; d.beamPhase = 0; }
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
        if (dead[j].id === selectedId) selectedId = null;
      }
      updateBeamsAndParticles(dt);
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
      g.globalCompositeOperation = D.GLOW_OP;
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
      vg.addColorStop(0, 'rgba(' + D.VIGNETTE_RGB + ',' + String(D.VIGNETTE_INNER_ALPHA) + ')');
      vg.addColorStop(1, 'rgba(' + D.VIGNETTE_RGB + ',' + String(D.VIGNETTE_ALPHA) + ')');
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
      /* A band def's own tint wins (1.9.0): a dimension's
         bands are not states, so their tints cannot be
         derived from the state map. The status dimension
         names no tints and keeps the derived read below. */
      if (bands[i].tint) return bands[i].tint;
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
      var depth = D.BAND_PULSE_DEPTH * fx; /* the slider shallows the bands' breath too (1.7.0) */
      var wave = 0.5 + 0.5 * Math.sin(TAU * time / D.BAND_PULSE_PERIOD_S);
      return (1 - depth) + depth * wave;
    }

    function drawBands() {
      var c = center(), R = fieldRadius();
      ctx.save();
      /* Under a spotlight (1.9.0) an unlit band's tint dims by
         the same ghost factor as its dots; with no spotlight
         every band takes the standing pulse alpha. */
      var baseA = ctx.globalAlpha;
      var pulse = bandPulse();
      for (var i = 0; i < bands.length; i++) {
        var b = bands[i];
        var grad = bandGradients[i];
        if (!grad) continue;
        ctx.globalAlpha = clamp(pulse * baseA * ((spotLit && !spotLit[b.key]) ? D.SPOT_GHOST_ALPHA : 1), 0, 1);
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
        ctx.strokeStyle = 'rgba(' + D.RING_INK + ',' + ((j === 0 || j === bands.length) ? String(D.RING_ALPHA_EDGE) : String(D.RING_ALPHA_INNER)) + ')';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    /* Ring self-labels (1.9.0, Standard 13): with bandLabels
       on, each ring of the active dimension paints its band's
       name and live count at the top of its own ring, so a
       band is never read by color alone. Counts come from
       bandCounts(), the chip rail's source. Under a spotlight
       an unlit band's label dims with its dots. Off by
       default: surfaces that did not ask for labels paint
       exactly as before. */
    function drawBandLabels() {
      if (!bandLabelsOn) return;
      var c = center(), R = fieldRadius();
      var counts = bandCounts();
      ctx.save();
      try { ctx.letterSpacing = D.LABEL_SPACING_PX ? D.LABEL_SPACING_PX + 'px' : '0px'; } catch (e) { /* letterSpacing is a nicety */ }
      ctx.fillStyle = D.SUBLABEL_COLOR;
      ctx.font = D.SUBLABEL_SIZE + 'px system-ui, -apple-system, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      bands.forEach(function (b, i) {
        var midR = (b.lo + b.hi) / 2 * R;
        ctx.globalAlpha = counts[i].lit ? 0.9 : D.SPOT_GHOST_ALPHA;
        ctx.fillText(b.label + ' · ' + counts[i].count, c.x, c.y - midR + D.SUBLABEL_SIZE * 0.35);
      });
      ctx.restore();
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
      var depth = lerp(D.BREATH_DEPTH, D.BREATH_DEPTH_ACTIVE, activity) * fx; /* slider: at 0 the core holds still (1.7.0) */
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
      ctx.strokeStyle = rgba(r.rgb, 0.30 * r.flare * d.alpha * fx);
      ctx.lineWidth = 1;
      ctx.stroke();
      var n = d.trail.length;
      for (var i = 0; i < n; i++) {
        var frac = 1 - i / Math.max(n, 1);
        var p = d.trail[i];
        ctx.beginPath();
        ctx.arc(p.x, p.y, 0.6 + r.radius * 0.42 * frac, 0, TAU);
        ctx.fillStyle = rgba(r.rgb, r.flare * 0.5 * frac * d.alpha * fx);
        ctx.fill();
      }
    }

    /* The plasma beam (1.4.0; the gold selection beam,
       1.6.1): an undulating multi-strand beam connects the
       core to a dot, with bright packets riding the flow. The
       strand wobble and the packet positions both read the
       beam's accumulated phase (never raw time). The
       engagement beam reads the dot's own beamPhase, which is
       what makes its movement duration-normalized; the
       selection beam reads the dot's selBeamPhase, advancing
       at a steady rate, and renders in the selection gold at
       BEAM_SELECT_INTENSITY for as long as the dot stays
       selected. The gold beam takes precedence: a selected
       dot that is also engaged shows the gold beam, never
       both. The beam is always the one clean 3-strand
       core-to-dot run: it never forks, and nothing else
       rides it (1.6.1's core-terminus arcs were removed in
       1.7.1, Beam Calm). Strokes and sprite
       blits only: no shadowBlur, no per-frame gradient. Under
       reduced motion the beam collapses to a single static
       straight connector line at a fixed alpha, in the
       beam's own color. */
    var BEAM_SEGMENTS = 22;
    /* The strand undulation (1.7.1): three layered sines at
       incommensurate rates, normalized to the old single
       sine's amplitude. Layer one is the original wave (one
       cycle per phase cycle, 1.6 waves along the beam);
       layer two runs at 0.618 over the phase and 2.618
       along the beam; layer three at 0.382 and 0.618. The
       rates share no short common period, and the dot's
       slow seeded drift (cycles, advanced while its beam
       is live) keeps shifting layers two and three against
       layer one, so the combined wobble never repeats on
       any visible timescale. */
    function beamWave(phase, f, off, drift) {
      return (Math.sin(TAU * (phase - f * 1.6) + off)
        + 0.55 * Math.sin(TAU * (phase * 0.618 - f * 2.618) + off * 1.7 + TAU * drift)
        + 0.30 * Math.sin(TAU * (phase * 0.382 + f * 0.618) - off * 0.6 - TAU * drift * 1.3)) / 1.85;
    }
    function drawBeam(d, r) {
      if (d.alpha <= 0.01) return;
      if (fx <= 0) return; /* slider at zero: no beam in any form, the reduced-motion static connector included (1.7.0) */
      if (selectionBeamActive(d)) {
        /* The selection beam's steady intensity passes
           through the same slider scaling at this choke
           point (1.7.0): paintBeam's strands and flow
           packets read the scaled value, exactly as the
           engagement beam's do through beamIntensity. */
        paintBeam(d, r, goldRGB, D.BEAM_SELECT_INTENSITY * fx, d.selBeamPhase, d.beamDrift);
        return;
      }
      if (!beamActive(d)) return;
      paintBeam(d, r, r.rgb, beamIntensity(d), d.beamPhase, d.beamDrift);
    }
    function paintBeam(d, r, rgb, intensity, phase, drift) {
      var c = center();
      var dx = r.pos.x - c.x, dy = r.pos.y - c.y;
      var dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < 6) return;
      if (reduced) {
        ctx.beginPath();
        ctx.moveTo(c.x, c.y);
        ctx.lineTo(r.pos.x, r.pos.y);
        ctx.strokeStyle = rgba(rgb, 0.30 * d.alpha);
        ctx.lineWidth = 1;
        ctx.stroke();
        return;
      }
      var inten = intensity * D.BEAM_ALPHA * d.alpha;
      if (inten <= 0.01) return;
      var px = -dy / dist, py = dx / dist;
      var amp = Math.min(11, dist * 0.07);
      var strands = [
        { off: 0, w: 5.5, a: 0.10, col: rgb },
        { off: 2.1, w: 2.4, a: 0.26, col: rgb },
        { off: 4.2, w: 1.2, a: 0.50, col: lerpColor(rgb, { r: 1, g: 1, b: 1 }, 0.4) },
      ];
      for (var s = 0; s < strands.length; s++) {
        var st = strands[s];
        ctx.beginPath();
        for (var i = 0; i <= BEAM_SEGMENTS; i++) {
          var f = i / BEAM_SEGMENTS;
          var env = Math.sin(Math.PI * f);
          var wob = beamWave(phase, f, st.off, drift) * amp * env;
          var x = c.x + dx * f + px * wob, y = c.y + dy * f + py * wob;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = rgba(st.col, inten * st.a);
        ctx.lineWidth = st.w;
        ctx.stroke();
      }
      /* Flow packets: three glow sprites riding the phase,
         spaced a third of a cycle apart. */
      for (var k = 0; k < 3; k++) {
        var pf = (phase * 0.9 + k / 3) % 1;
        var env2 = Math.sin(Math.PI * pf);
        var wob2 = beamWave(phase, pf, 0, drift) * amp * env2;
        blit(glowSprite(rgb), c.x + dx * pf + px * wob2, c.y + dy * pf + py * wob2,
          r.radius * 3.4, inten * 0.8);
      }
      /* The beam ends at the dot. (1.6.1 landed it in
         core-terminus arcs on the core's rim; 1.7.1 removed
         them on Hayden's ruling: too busy.) */
    }

    /* The particle pool, drawn as additive glow sprites over
       the dots: each particle shrinks and fades across its
       life. Sprite blits only, like every other glow here. */
    function drawParticles() {
      if (!particles.length) return;
      ctx.save();
      ctx.globalCompositeOperation = D.GLOW_OP;
      for (var i = 0; i < particles.length; i++) {
        var p = particles[i];
        var lf = 1 - p.age / p.life;
        blit(glowSprite(p.rgb), p.x, p.y, p.size * (0.5 + 0.5 * lf), D.PARTICLE_ALPHA * lf * fx);
      }
      ctx.restore();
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
        ctx.strokeStyle = rgba(r.rgb, r.flare * 0.45 * d.alpha * fx);
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(r.pos.x, r.pos.y, r.radius * 2.1, 0, TAU);
        ctx.fillStyle = rgba(r.rgb, 0.20 * r.flare * fx);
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
      var env = Math.sin(Math.PI * clamp(comet.age / comet.life, 0, 1)) * D.COMET_ALPHA * fx;
      var len = Math.sqrt(comet.vx * comet.vx + comet.vy * comet.vy) || 1;
      var ux = comet.vx / len, uy = comet.vy / len;
      ctx.lineWidth = 1.2;
      for (var i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(comet.x - ux * 13 * i, comet.y - uy * 13 * i);
        ctx.lineTo(comet.x - ux * 13 * (i + 1), comet.y - uy * 13 * (i + 1));
        ctx.strokeStyle = 'rgba(' + D.COMET_STRAND_RGB + ',' + (env * (1 - i / 4)).toFixed(4) + ')';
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
      ctx.globalCompositeOperation = D.GLOW_OP;
      blit(sprite, c.x, c.y, R * 0.62, 0.16);
      blit(sprite, c.x, c.y, R * 0.36, 0.22);
      ctx.restore();
      var ringFracs = [0.38, 0.62, 0.86];
      ctx.strokeStyle = 'rgba(' + D.RING_INK + ',' + String(D.EXPANDED_RING_ALPHA) + ')';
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

    /* Compose the viewport transform over the DPR transform:
       device = dpr x (center + (field - center) x scale + pan),
       the same map screenToField inverts. The painted backdrop
       is screen dressing and is drawn before this, untransformed;
       everything field-shaped (bands, core, dots, beams, the
       nested model) draws under it. */
    function applyViewTransform() {
      var c = center();
      ctx.setTransform(dpr * view.scale, 0, 0, dpr * view.scale,
        dpr * (c.x * (1 - view.scale) + view.x), dpr * (c.y * (1 - view.scale) + view.y));
    }

    /* The zoom indicator (1.5.0): a small pill at the center
       of the screen naming the current zoom level while the
       zoom changes. Paint only, drawn last in screen space:
       it can never intercept a pointer. */
    function drawZoomIndicator() {
      if (indAlpha <= 0.003) return;
      var text = zoomText(view.scale);
      ctx.save();
      ctx.globalAlpha = clamp(indAlpha, 0, 1);
      ctx.font = '600 15px system-ui, -apple-system, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      var tw = 26;
      try { if (typeof ctx.measureText === 'function') tw = Math.max(tw, ctx.measureText(text).width); } catch (e) { /* the estimate stands */ }
      var pw = tw + 30, ph = 32;
      var x = cssW / 2 - pw / 2, y = cssH / 2 - ph / 2, r = ph / 2;
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + pw - r, y);
      ctx.arc(x + pw - r, y + r, r, -Math.PI / 2, Math.PI / 2);
      ctx.lineTo(x + r, y + ph);
      ctx.arc(x + r, y + r, r, Math.PI / 2, Math.PI * 1.5);
      ctx.fillStyle = 'rgba(6,10,18,0.62)';
      ctx.fill();
      ctx.fillStyle = D.LABEL_COLOR;
      ctx.fillText(text, cssW / 2, cssH / 2 + 5);
      ctx.restore();
    }

    function render() {
      if (!cssW || !cssH) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);
      if (bgCanvas) ctx.drawImage(bgCanvas, 0, 0, cssW, cssH);
      else if (backgroundMode !== 'transparent') { ctx.fillStyle = D.BG_BASE; ctx.fillRect(0, 0, cssW, cssH); }
      applyViewTransform();
      if (mode === 'expanded') ctx.save();
      if (mode === 'expanded') ctx.globalAlpha = 0.22;
      drawBands();
      drawComet();
      /* Additive halo pass under the discs: core halo and one
         halo per dot, swelling on flare and strengthening toward
         the hot bands. */
      ctx.save();
      ctx.globalCompositeOperation = D.GLOW_OP;
      var renders = dots.map(function (d) { return dotRender(d); });
      var ci = coreIntensity();
      var c0 = center(), R0 = fieldRadius();
      var coreSprite = glowSprite(coreColor);
      /* The core's halo breathes with it: the breath factor
         swells both the halo's reach and its strength. */
      var swell = (1 - D.BREATH_SWELL / 2) + D.BREATH_SWELL * ci.pulse;
      /* The whole additive halo pass is glow enhancement: the
         slider scales it as one (1.7.0), and at 0 none of it
         paints, leaving the soft rims and bodies to carry the
         field. The dots' discs and the core body draw outside
         this pass and are never scaled. */
      blit(coreSprite, c0.x, c0.y, R0 * D.CORE_FRAC * 5.4 * D.CORE_GLOW_SCALE * swell, 0.11 * ci.intensity * ci.breath * fx);
      blit(coreSprite, c0.x, c0.y, R0 * D.CORE_FRAC * 3.1 * D.CORE_GLOW_SCALE * swell, 0.17 * ci.intensity * ci.breath * fx);
      blit(coreSprite, c0.x, c0.y, R0 * D.CORE_FRAC * 1.8 * D.CORE_GLOW_SCALE * swell, 0.20 * ci.intensity * ci.breath * fx);
      dots.forEach(function (d, i) {
        var r = renders[i];
        var halo = r.radius * 7;
        blit(glowSprite(r.rgb), r.pos.x, r.pos.y, halo, r.alpha * (0.16 + 0.55 * r.flare) * bands[r.band].halo * fx);
        /* The dot's own glow: a tighter sprite in its state
           color, pulsing at its band's rate (faster and deeper
           toward the core), under the disc the soft rim and
           body draw later. */
        blit(glowSprite(r.rgb), r.pos.x, r.pos.y, r.radius * D.GLOW_DIAMETER, r.alpha * D.GLOW_ALPHA * r.glow * bands[r.band].halo * fx);
      });
      ctx.restore();
      drawCore();
      drawBandLabels();
      dots.forEach(function (d, i) { drawBeam(d, renders[i]); });
      dots.forEach(function (d, i) { drawFeatured(d, renders[i]); });
      dots.forEach(function (d, i) { drawDot(d, renders[i]); });
      drawParticles();
      drawGuideRing();
      drawDwellCue();
      if (mode === 'expanded') {
        ctx.restore();
        /* The scrim is a screen-space overlay: reset to the
           plain DPR transform to paint it, then re-apply the
           viewport transform for the nested model, which reads
           the same transform as the field. */
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = 'rgba(3,5,11,0.45)';
        ctx.fillRect(0, 0, cssW, cssH);
        applyViewTransform();
        drawExpanded();
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawZoomIndicator();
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
      clampPan(); /* the movement box is sized by the canvas; a shrink can strand a pan */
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
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('dblclick', onDblClick);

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

    /* The construction-time spotlight (1.9.0): options.spotlight
       lights bands of the starting dimension before the first
       frame, so a surface can open already lensed. */
    if (Array.isArray(opts.spotlight)) setSpotlight(opts.spotlight);
    resize();
    kick();

    return {
      setData: setData,
      expandRecord: expandRecord,
      collapseRecord: collapseRecord,
      setSelected: setSelected,
      selectedPosition: selectedPosition,
      cycleOrder: cycleOrder,
      cycleSelection: cycleSelection,
      restoreView: restoreView,
      setBandDimension: setBandDimension,
      bandDimension: bandDimension,
      /* MOBILEFIX: the top view inset (see the geometry note at
         the fit resolution). Re-clamps the pan against the new
         bound so a shrinking inset never strands the field. */
      setViewInsetTop: function (px) {
        viewInsetTop = Math.max(0, Number(px) || 0);
        clampPan();
      },
      viewInsetTop: function () { return viewInsetTop; },
      setSpotlight: setSpotlight,
      spotlight: spotlight,
      bandCounts: bandCounts,
      /* BANDLABEL (1.11.0): the empty-space band probe; see
         the factory header and bandAt itself. */
      bandAt: bandAt,
      /* MISSIONTRACK (1.12.0): the guide dot; see the factory
         header and the guide block at selectedPosition. */
      setGuideDot: setGuideDot,
      guideDot: guideDot,
      guidePosition: guidePosition,
      resize: resize,
      setPaused: setPaused,
      setEffects: setEffects,
      stats: function () {
        return {
          records: totalRecords,
          rendered: dots.filter(function (d) { return !d.leaving; }).length,
          thinned: thinnedCount,
          mode: mode,
          background: backgroundMode,
          ground: groundMode,
          fit: fitMode,
          paused: effectivelyPaused(),
          reducedMotion: reduced,
          effects: fx,
          selected: selectedId,
          /* The guide dot (1.12.0): the named id and the ring's
             live position (null outside the pulse's on window). */
          guide: guideId,
          guidePosition: guidePosition(),
          /* The lens (1.9.0): the active banding dimension,
             the lit band keys (empty = no spotlight), and the
             active dimension's bands with live counts. */
          dimension: activeDim,
          spotlight: spotlight(),
          bandCounts: bandCounts(),
          view: { scale: view.scale, x: view.x, y: view.y },
          viewInsetTop: viewInsetTop,
          indicator: { alpha: indAlpha, text: zoomText(view.scale) },
          particles: particles.length,
          beams: dots.filter(function (d) { return selectionBeamActive(d) || beamActive(d); }).map(function (d) {
            /* One entry per beamed dot, tagged by kind
               (1.6.1): the gold selection beam reports its
               held intensity and its steady phase; an engaged
               dot the user has selected reports as the
               selection beam, per the render precedence. */
            if (selectionBeamActive(d)) {
              return { id: d.id, kind: 'selection', color: D.SELECT_COLOR, age: d.selBeamAge, phase: d.selBeamPhase, intensity: D.BEAM_SELECT_INTENSITY * fx };
            }
            return { id: d.id, kind: 'engagement', age: d.beamAge, phase: d.beamPhase, intensity: beamIntensity(d) };
          }),
        };
      },
      destroy: function () {
        destroyed = true;
        if (rafId != null && cafFn) cafFn(rafId);
        rafId = null; running = false;
        canvas.removeEventListener('pointerdown', onPointerDown);
        canvas.removeEventListener('pointermove', onPointerMove);
        canvas.removeEventListener('pointerleave', onPointerLeave);
        canvas.removeEventListener('wheel', onWheel);
        canvas.removeEventListener('dblclick', onDblClick);
        if (io) { try { io.disconnect(); } catch (e) {} io = null; }
        if (ro) { try { ro.disconnect(); } catch (e) {} ro = null; }
        if (docRef && onVis && typeof docRef.removeEventListener === 'function') {
          docRef.removeEventListener('visibilitychange', onVis);
        }
      },
    };
  }

  /* ---- The completeness orb (1.4.0) ----
     The Lead Profile's data-completeness constellation, from
     the same factory as the field orb so every HW surface
     renders it identically. The caller owns the catalog: it
     passes field groups (one band per group, outermost first)
     whose fields each carry a completeness state:
       'have'        gold, emanating gold particles (data on file)
       'missing'     grey (the schema carries it; the record lacks it)
       'unavailable' faded red (the record's schema does not carry it)
     The renderer is kind-agnostic: leads, partner items, and
     territories differ only in the catalog the caller builds.
     Placement is deterministic from the group and field keys.
     It paints no backdrop (the host card owns the ground) and
     holds no data beyond the groups it was given. Since 1.6.0
     its dots also answer the pointer: hover shows the field's
     label briefly, a click pins label, gold ring, and the
     onHoverField report for COMP_PIN_S seconds (see the
     factory header). */
  function createCompleteness(canvas, options) {
    if (!canvas || typeof canvas.getContext !== 'function') {
      throw new Error('HWOrb.createCompleteness: a canvas element is required');
    }
    var opts = options || {};
    var ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('HWOrb.createCompleteness: canvas 2d context unavailable');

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

    /* Ground (1.8.0): as in the field factory, options.ground
       'light' resolves the theme's light constant set; the
       completeness orb paints no backdrop, so the set's labels,
       gold, and state colors are what adapt it to the host
       card's ground. */
    var groundMode = opts.ground === 'light' ? 'light' : 'dark';
    var D = opts.theme === 'vivid'
      ? (groundMode === 'light' ? THEMES.vividLight : THEMES.vivid)
      : (groundMode === 'light' ? THEMES.businessLight : THEMES.business);
    var fallbackRGB = parseColor(D.FALLBACK_COLOR);
    var coreRGB = parseColor(opts.coreColor) || parseColor(D.CORE_COLOR) || fallbackRGB;
    var goldRGB = parseColor(D.SELECT_COLOR) || fallbackRGB;
    var missingRGB = parseColor(D.MISSING_COLOR) || fallbackRGB;
    var unavailableRGB = parseColor(D.UNAVAILABLE_COLOR) || fallbackRGB;

    /* The hover pass (1.6.0): the host hears which field's
       label is on display so it can highlight the matching
       profile row for the label's duration. */
    var onHoverField = typeof opts.onHoverField === 'function' ? opts.onHoverField : null;

    /* Effects intensity (1.7.0): the same slider value as the
       field orb's, from options.effects, changeable live
       through setEffects. It scales this orb's decoration:
       the 'have' dots' gold particle emission and alpha, their
       glow, and the pin ring's glow and pulse. The dots, the
       labels, and the pin's duration never scale. */
    var fx = clampFx(opts.effects);
    function setEffects(v) {
      if (typeof v === 'number' && isFinite(v)) fx = clamp(v, 0, 1);
    }

    var destroyed = false;
    var groups = [];
    var counts = { fields: 0, have: 0, missing: 0, unavailable: 0 };
    var particles = [];
    var time = 0;
    /* Hover, label, and pin state (1.6.0). hoverF is the field
       under the pointer (mouse only; touch has no hover).
       labelF is the field whose label the hover path is
       displaying: it follows hoverF, then holds for
       COMP_LABEL_HOLD_S after the pointer leaves and fades
       over COMP_LABEL_FADE_S. pinF is the clicked field: its
       label, gold ring, and callback hold for COMP_PIN_S
       seconds or until it is clicked again. cbKey/cbState are
       the last values reported through onHoverField: the
       reported field is the pinned field while a pin is
       active, otherwise labelF, so a hover never steals a
       pin's highlight. */
    var hoverF = null;
    var labelF = null, labelAlpha = 0, labelHold = 0;
    var pinF = null, pinT = 0;
    var cbKey = null, cbState = null;
    var pressC = null;         /* {x, y, field} the live press, for tap detection */
    var cssW = 0, cssH = 0, dpr = 1;
    var sprites = {};
    var softSprites = {};
    var rafId = null, lastNow = null, manualPaused = false, autoPaused = false, running = false;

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
    function softSprite(rgb) {
      var key = Math.round(rgb.r * 255) + ',' + Math.round(rgb.g * 255) + ',' + Math.round(rgb.b * 255);
      if (softSprites[key]) return softSprites[key];
      var c = createCanvasFn(256, 256);
      if (!c) return null;
      var g = c.getContext('2d');
      if (!g) return null;
      var grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
      for (var i = 0; i < SOFT_STOPS.length; i++) grad.addColorStop(SOFT_STOPS[i][0], rgba(rgb, SOFT_STOPS[i][1]));
      g.fillStyle = grad;
      g.fillRect(0, 0, 256, 256);
      softSprites[key] = c;
      return c;
    }
    function blit(sprite, x, y, diameter, alpha) {
      if (!sprite || !(diameter > 0)) return;
      ctx.save();
      ctx.globalAlpha = clamp(alpha * ctx.globalAlpha, 0, 1);
      ctx.drawImage(sprite, x - diameter / 2, y - diameter / 2, diameter, diameter);
      ctx.restore();
    }

    function buildGroups(gs) {
      groups = [];
      counts = { fields: 0, have: 0, missing: 0, unavailable: 0 };
      var n = Math.max(gs.length, 1);
      var bw = (D.BAND_OUTER - D.BAND_INNER) / n;
      gs.forEach(function (g, gi) {
        var hi = D.BAND_OUTER - gi * bw, lo = hi - bw;
        var p = gs.length === 1 ? 1 : gi / (gs.length - 1);
        var fields = (Array.isArray(g && g.fields) ? g.fields : []).map(function (f) {
          var st = f && (f.state === 'have' || f.state === 'missing' || f.state === 'unavailable') ? f.state : 'missing';
          counts.fields++; counts[st]++;
          var pl = placement(String(g && g.key) + ':' + String(f && f.key));
          return {
            key: String(f && f.key), label: (f && f.label) || '', state: st,
            angle: pl.angle, jitter: pl.jitter, sfactor: pl.sfactor, ssign: pl.ssign,
            size: pl.size, twPhase: pl.twPhase,
            radiusFrac: lo + (0.14 + 0.72 * pl.jitter) * (hi - lo),
            accum: (pl.twPhase % 1 + 1) % 1, px: 0, py: 0,
          };
        });
        groups.push({
          key: String(g && g.key), label: (g && g.label) || String(g && g.key),
          lo: lo, hi: hi, speed: anchorAt(D.BAND_SPEED_ANCHORS, p), fields: fields,
        });
      });
    }
    function setData(data) {
      if (destroyed || !data) return;
      buildGroups(Array.isArray(data.groups) ? data.groups : []);
      /* A new catalog replaces the field objects wholesale:
         any hover, label, or pin pointed at the old ones. */
      hoverF = null; labelF = null; labelAlpha = 0; labelHold = 0;
      pinF = null; pinT = 0; pressC = null;
      emitHoverField();
      render();
    }

    function fieldPos(f) {
      var R = D.FIELD_FRAC * Math.min(cssW, cssH);
      return { x: cssW / 2 + Math.cos(f.angle) * R * f.radiusFrac, y: cssH / 2 + Math.sin(f.angle) * R * f.radiusFrac };
    }
    function spawnParticle(x, y) {
      if (fx <= 0) return; /* the slider at zero: no particles at all (1.7.0) */
      if (particles.length >= D.COMP_PARTICLE_CAP) return;
      var ang = Math.random() * TAU;
      var sp = 5 + Math.random() * 16;
      particles.push({
        x: x, y: y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 4,
        age: 0, life: D.PARTICLE_LIFE_S * (0.7 + Math.random() * 0.6),
        size: 3 + Math.random() * 3.5,
      });
    }

    /* ---- Hover labels and the pin (1.6.0) ----
       The completeness dots answer the pointer. Hover (mouse
       only) displays the field's label; a click or tap toggles
       the pin. The reported field (onHoverField) is the field
       whose highlight the host should show: the pinned field
       while a pin is active, otherwise the label field, so
       hovers during a pin show their labels without stealing
       the pinned highlight. */
    function compEventPoint(e) {
      var rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : { left: 0, top: 0 };
      return { x: (e.clientX || 0) - rect.left, y: (e.clientY || 0) - rect.top };
    }
    function fieldAt(pos) {
      var best = null, bestDist = D.COMP_HIT_PX;
      for (var i = 0; i < groups.length; i++) {
        var fs = groups[i].fields;
        for (var j = 0; j < fs.length; j++) {
          var f = fs[j];
          var dx = pos.x - f.px, dy = pos.y - f.py;
          var dist = Math.sqrt(dx * dx + dy * dy);
          if (dist <= bestDist) { bestDist = dist; best = f; }
        }
      }
      return best;
    }
    function emitHoverField() {
      var eff = pinF || labelF;
      var key = eff ? eff.key : null;
      var st = eff ? eff.state : null;
      if (key === cbKey && st === cbState) return;
      cbKey = key; cbState = st;
      if (onHoverField) onHoverField(key, st);
    }
    function onCompPointerMove(e) {
      if (destroyed) return;
      if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      hoverF = fieldAt(compEventPoint(e));
    }
    function onCompPointerDown(e) {
      if (destroyed) return;
      var pos = compEventPoint(e);
      pressC = { x: pos.x, y: pos.y, field: fieldAt(pos) };
    }
    function onCompPointerUp(e) {
      if (destroyed) return;
      var pc = pressC; pressC = null;
      if (!pc || !pc.field) return;
      var pos = compEventPoint(e);
      var dx = pos.x - pc.x, dy = pos.y - pc.y;
      if (Math.sqrt(dx * dx + dy * dy) > D.TAP_SLOP_PX) return;
      if (fieldAt(pos) !== pc.field) return;
      /* The tap toggles the pin: the same dot releases it
         early, a different dot takes it over with a fresh
         COMP_PIN_S on the clock. */
      if (pinF === pc.field) { pinF = null; pinT = 0; }
      else { pinF = pc.field; pinT = D.COMP_PIN_S; }
      emitHoverField();
      render();
    }
    function onCompPointerLeave() {
      hoverF = null;
      pressC = null;
    }
    function updateLabels(dt) {
      /* The pin runs on library time. When it expires, the
         label, the dot's gold treatment, and the reported
         field all release together (emitHoverField below
         re-reads pinF). */
      if (pinF) {
        pinT -= dt;
        if (pinT <= 0) { pinF = null; pinT = 0; }
      }
      if (hoverF) {
        labelF = hoverF;
        labelHold = D.COMP_LABEL_HOLD_S;
        labelAlpha = reduced ? 1 : Math.min(1, labelAlpha + dt / D.COMP_LABEL_FADE_S);
      } else if (labelF) {
        if (reduced) { labelF = null; labelAlpha = 0; }
        else if (labelHold > 0) {
          labelHold -= dt;
          labelAlpha = Math.min(1, labelAlpha + dt / D.COMP_LABEL_FADE_S);
        } else {
          labelAlpha -= dt / D.COMP_LABEL_FADE_S;
          if (labelAlpha <= 0) { labelAlpha = 0; labelF = null; }
        }
      }
      emitHoverField();
    }
    function drawFieldLabel(f, alpha) {
      if (!f.label) return;
      ctx.save();
      ctx.globalAlpha = clamp(alpha * ctx.globalAlpha, 0, 1);
      ctx.font = '600 11px system-ui, -apple-system, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      var tw = 24;
      try { if (typeof ctx.measureText === 'function') tw = Math.max(tw, ctx.measureText(f.label).width); } catch (e) { /* the estimate stands */ }
      var rad = clamp(f.size * 1.05, 2.6, 4.6);
      var x = clamp(f.px, tw / 2 + 4, Math.max(tw / 2 + 4, cssW - tw / 2 - 4));
      var y = f.py - rad - 7;
      if (y < 12) y = f.py + rad + 14; /* a dot near the top edge labels below instead */
      ctx.fillStyle = D.LABEL_COLOR;
      ctx.fillText(f.label, x, y);
      ctx.restore();
    }
    function update(dt) {
      time += dt;
      updateLabels(dt);
      for (var i = 0; i < groups.length; i++) {
        var g = groups[i];
        for (var j = 0; j < g.fields.length; j++) {
          var f = g.fields[j];
          if (!reduced) f.angle = wrapAngle(f.angle + g.speed * f.sfactor * f.ssign * dt);
          var pos = fieldPos(f);
          f.px = pos.x; f.py = pos.y;
          if (!reduced && f.state === 'have') {
            f.accum += D.COMP_GOLD_SPAWN_PER_S * fx * dt;
            while (f.accum >= 1) { f.accum -= 1; spawnParticle(f.px, f.py); }
          }
        }
      }
      for (var k = particles.length - 1; k >= 0; k--) {
        var p = particles[k];
        p.age += dt;
        if (p.age >= p.life) { particles.splice(k, 1); continue; }
        var damp = Math.exp(-1.6 * dt);
        p.vx *= damp; p.vy = p.vy * damp - 3 * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
      }
    }
    function render() {
      if (!cssW || !cssH) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);
      var cx = cssW / 2, cy = cssH / 2;
      var R = D.FIELD_FRAC * Math.min(cssW, cssH);
      for (var i = 0; i < groups.length; i++) {
        ctx.beginPath();
        ctx.arc(cx, cy, groups[i].hi * R, 0, TAU);
        ctx.strokeStyle = 'rgba(' + D.RING_INK + ',' + String(i === 0 ? D.RING_ALPHA_EDGE : D.RING_ALPHA_INNER) + ')';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      if (groups.length) {
        ctx.beginPath();
        ctx.arc(cx, cy, groups[groups.length - 1].lo * R, 0, TAU);
        ctx.strokeStyle = 'rgba(' + D.RING_INK + ',' + String(D.RING_ALPHA_EDGE) + ')';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      /* The record at the center, in its own state color (the
         caller passes it as coreColor), wearing the soft rim. */
      var coreR = Math.max(R * D.CORE_FRAC * 0.6, 5);
      blit(softSprite(coreRGB), cx, cy, coreR * 2 * D.SOFT_DISC_SCALE, 0.95);
      ctx.beginPath();
      ctx.arc(cx, cy, coreR, 0, TAU);
      ctx.fillStyle = rgba(coreRGB, 0.95);
      ctx.fill();
      for (var gi = 0; gi < groups.length; gi++) {
        var gf = groups[gi].fields;
        for (var fi = 0; fi < gf.length; fi++) {
          var f = gf[fi];
          var pos = fieldPos(f);
          f.px = pos.x; f.py = pos.y;
          var rad = clamp(f.size * 1.05, 2.6, 4.6);
          var tw = reduced ? 1 : 0.5 + 0.5 * Math.sin(time * 1.3 + f.twPhase);
          if (f.state === 'have') {
            blit(softSprite(goldRGB), pos.x, pos.y, rad * 2 * D.SOFT_DISC_SCALE, 0.95);
            blit(glowSprite(goldRGB), pos.x, pos.y, rad * D.GLOW_DIAMETER * 0.8, 0.30 * (0.75 + 0.25 * tw) * fx);
            ctx.beginPath();
            ctx.arc(pos.x, pos.y, rad, 0, TAU);
            ctx.fillStyle = rgba(goldRGB, 0.95);
            ctx.fill();
          } else if (f.state === 'missing') {
            ctx.beginPath();
            ctx.arc(pos.x, pos.y, rad, 0, TAU);
            ctx.fillStyle = rgba(missingRGB, 0.55);
            ctx.fill();
          } else {
            ctx.beginPath();
            ctx.arc(pos.x, pos.y, rad, 0, TAU);
            ctx.fillStyle = rgba(unavailableRGB, 0.38);
            ctx.fill();
          }
        }
      }
      if (particles.length) {
        ctx.save();
        ctx.globalCompositeOperation = D.GLOW_OP;
        for (var pi = 0; pi < particles.length; pi++) {
          var pp = particles[pi];
          var lf = 1 - pp.age / pp.life;
          blit(glowSprite(goldRGB), pp.x, pp.y, pp.size * (0.5 + 0.5 * lf), D.PARTICLE_ALPHA * lf * fx);
        }
        ctx.restore();
      }
      /* The pinned dot's gold treatment (1.6.0): a gold ring
         with the selection pulse idiom, held for exactly the
         pin's duration. Reduced motion holds a steady ring:
         no pulse. */
      if (pinF) {
        var prad = clamp(pinF.size * 1.05, 2.6, 4.6);
        /* The ring's pulse shallows with the slider (1.7.0):
           its swing scales by fx around its base, and its glow
           scales outright; the ring's stroke keeps a presence
           at any value above zero because it is the pin's mark,
           and at zero the label alone carries the pin. */
        var pulse = reduced ? 0.9 : 0.62 + 0.28 * fx * Math.sin(time * 3.2);
        blit(glowSprite(goldRGB), pinF.px, pinF.py, prad * D.GLOW_DIAMETER * 0.8, 0.30 * pulse * fx);
        ctx.beginPath();
        ctx.arc(pinF.px, pinF.py, prad + 3, 0, TAU);
        ctx.strokeStyle = rgba(goldRGB, clamp(pulse, 0, 1) * fx);
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      /* Field labels (1.6.0): the pinned field's label at full
         strength, the hover path's label at its fade alpha.
         Paint only: no permanent text rides the orb. */
      if (pinF) drawFieldLabel(pinF, 1);
      if (labelF && labelF !== pinF && labelAlpha > 0.003) drawFieldLabel(labelF, labelAlpha);
    }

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
      render();
    }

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

    canvas.addEventListener('pointermove', onCompPointerMove);
    canvas.addEventListener('pointerdown', onCompPointerDown);
    canvas.addEventListener('pointerup', onCompPointerUp);
    canvas.addEventListener('pointerleave', onCompPointerLeave);

    buildGroups(Array.isArray(opts.groups) ? opts.groups : []);
    resize();
    kick();

    return {
      setData: setData,
      resize: resize,
      setPaused: setPaused,
      setEffects: setEffects,
      stats: function () {
        return {
          ground: groundMode,
          groups: groups.length,
          fields: counts.fields, have: counts.have, missing: counts.missing, unavailable: counts.unavailable,
          particles: particles.length,
          paused: effectivelyPaused(),
          reducedMotion: reduced,
          effects: fx,
          hover: hoverF ? hoverF.key : null,
          label: labelF ? labelF.key : null,
          labelAlpha: labelAlpha,
          pinned: pinF ? pinF.key : null,
          pinRemaining: pinF ? Math.max(0, pinT) : 0,
        };
      },
      destroy: function () {
        destroyed = true;
        if (rafId != null && cafFn) cafFn(rafId);
        rafId = null; running = false;
        canvas.removeEventListener('pointermove', onCompPointerMove);
        canvas.removeEventListener('pointerdown', onCompPointerDown);
        canvas.removeEventListener('pointerup', onCompPointerUp);
        canvas.removeEventListener('pointerleave', onCompPointerLeave);
        if (io) { try { io.disconnect(); } catch (e) {} io = null; }
        if (docRef && onVis && typeof docRef.removeEventListener === 'function') {
          docRef.removeEventListener('visibilitychange', onVis);
        }
      },
    };
  }

  return { create: create, createCompleteness: createCompleteness, DEFAULTS: DEFAULTS, THEMES: THEMES, VERSION: '1.12.0',
    GUIDE_PULSE_ON_MS: GUIDE_PULSE_ON_MS, GUIDE_PULSE_OFF_MS: GUIDE_PULSE_OFF_MS };
});
