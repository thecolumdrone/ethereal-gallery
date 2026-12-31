// Fallback manifest used only if opened directly via file:// where fetch() is blocked by CORS.
const FALLBACK_PROJECTS = [
  {
    "slug": "cosmic-whale",
    "title": "Cosmic Whale",
    "subtitle": "Procedural wireframe whale gliding through a drifting nebula, twinkling starfield & constellations.",
    "tags": [
      "Three.js",
      "GLSL",
      "Procedural"
    ],
    "date": "2026-12",
    "accent": "#38bdf8",
    "accent2": "#a78bfa",
    "artType": "cosmic",
    "live": true
  },
  {
    "slug": "koi-pond",
    "title": "Procedural Koi Pond",
    "subtitle": "12-joint IK spine simulation with river stones, caustics, ripples & feeding.",
    "tags": [
      "Canvas 2D",
      "IK Spine",
      "Procedural"
    ],
    "date": "2026-12",
    "accent": "#68b5a8",
    "accent2": "#ff6b4a",
    "artType": "koi",
    "live": true
  },
  {
    "slug": "sakura-pagoda",
    "title": "Sakura Pagoda",
    "subtitle": "128³ procedural Gojū-no-tō voxel diorama with baked AO, koi pond & falling petals.",
    "tags": [
      "Three.js",
      "Voxel",
      "128³"
    ],
    "date": "2026-12",
    "accent": "#f472b6",
    "accent2": "#fbbf24",
    "artType": "voxel",
    "live": true,
    "previewPage": "./projects/sakura-pagoda/preview.html"
  }
];

// Endless windowed 3D ring geometry
// 8 slots (45° step) gives the best balance of dramatic 3D curvature,
// readable flanking 16:9 screens, and a deep invisible swap zone behind the camera.
const SLOT_COUNT = 8;
const HALF_SLOTS = SLOT_COUNT / 2;
const STEP_ANGLE = 360 / SLOT_COUNT;

const state = {
  projects: [],
  slots: [],
  activeIndex: 0,
  pos: 0,
  targetPos: 0,
  velocity: 0,
  radius: 650,
  isDragging: false,
  dragMoved: false,
  lastX: 0,
  view: "ring",
  gridBuilt: false,
  // Manim-inspired cinematic tween state
  tween: {
    active: false,
    from: 0,
    to: 0,
    startTime: 0,
    duration: 960
  }
};

const mod = (n, m) => ((n % m) + m) % m;
const wrapIndex = (idx, len) => (len > 0 ? mod(idx, len) : 0);
const coverCache = new Map();

function toRoman(num) {
  const table = [
    [1000, "M"], [900, "CM"], [500, "D"], [400, "CD"],
    [100, "C"], [90, "XC"], [50, "L"], [40, "XL"],
    [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]
  ];
  let n = Math.max(1, Math.floor(num));
  let out = "";
  for (const [val, sym] of table) {
    while (n >= val) {
      out += sym;
      n -= val;
    }
  }
  return out;
}

// Manim-inspired quintic smooth rate function (smootherstep):
// zero velocity & zero acceleration at both ends for a weighted, cinematic arc.
function manimSmooth(t) {
  const c = Math.max(0, Math.min(1, t));
  return c * c * c * (c * (c * 6 - 15) + 10);
}

let navLocked = false;

function isAnimating() {
  return state.tween.active || morphRaf !== 0;
}

function syncNavLock() {
  const locked = isAnimating();
  if (locked === navLocked) return;
  navLocked = locked;
  btnPrev.disabled = locked;
  btnNext.disabled = locked;
}

function animateTo(nextTarget) {
  if (isAnimating()) return;
  const target = Math.round(nextTarget);
  const dist = Math.abs(target - state.pos);
  state.targetPos = target;

  // Trigger title morph, accent glow & astrolabe shift immediately on Frame 1
  // so the carved inscription moves in sync with the 3D ring instead of waiting for 50%.
  if (state.projects.length > 0) {
    const targetIdx = wrapIndex(target, state.projects.length);
    if (targetIdx !== state.activeIndex) {
      updateHUD(targetIdx);
    }
  }

  if (dist < 0.001) {
    state.tween.active = false;
    state.pos = target;
    syncNavLock();
    return;
  }
  state.tween.active = true;
  state.tween.from = state.pos;
  state.tween.to = target;
  state.tween.startTime = performance.now();
  // Weighted duration: ~960ms for 1 card, gently longer for multi-step jumps
  state.tween.duration = Math.min(1400, 820 + Math.min(dist, 4) * 140);
  syncNavLock();
}

// DOM
const stageEl = document.getElementById("carousel-stage");
const ringEl = document.getElementById("carousel-ring");
const carouselViewEl = document.getElementById("carousel-view");
const gridViewEl = document.getElementById("grid-view");
const gridContainerEl = document.getElementById("grid-container");

const hudCounter = document.getElementById("hud-counter");
const hudDate = document.getElementById("hud-date");
const hudTitle = document.getElementById("hud-title");
const hudSubtitle = document.getElementById("hud-subtitle");
const hudTags = document.getElementById("hud-tags");
const btnOpen = document.getElementById("btn-open");
const btnPrev = document.getElementById("btn-prev");
const btnNext = document.getElementById("btn-next");
const btnRing = document.getElementById("btn-ring");
const btnGrid = document.getElementById("btn-grid");
const astrolabeSvg = document.getElementById("astrolabe-svg");

// Crisp ivory SVG astrolabe references for carousel-linked counter-rotation
let astroOuterEl = null;
let astroMidEl = null;
let astroInnerEl = null;

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

function arcPath(cx, cy, r, startDeg, endDeg) {
  const toRad = (d) => ((d - 90) * Math.PI) / 180;
  const x1 = cx + r * Math.cos(toRad(startDeg));
  const y1 = cy + r * Math.sin(toRad(startDeg));
  const x2 = cx + r * Math.cos(toRad(endDeg));
  const y2 = cy + r * Math.sin(toRad(endDeg));
  const large = endDeg - startDeg > 180 ? 1 : 0;
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

// Hand-crafted geometric rune glyphs (centered in a -6..6 x -8..8 local box)
// Drawn as crisp SVG strokes so they render identically on every OS without font fallbacks.
const RUNE_PATHS = [
  "M -3 8 L -3 -8 M -3 -6 L 4 -3 M -3 -1 L 3 1",             // Fehu-like
  "M -3 8 L -3 -6 L 3 -2 L 3 8",                             // Uruz-like
  "M -2 8 L -2 -8 M -2 -4 L 4 0 L -2 4",                     // Thurisaz-like
  "M -3 8 L -3 -8 M -3 -6 L 4 -2 M -3 -1 L 4 3",             // Ansuz-like
  "M -3 8 L -3 -8 L 3 -4 L -3 0 L 4 8",                      // Raido-like
  "M 3 -7 L -3 0 L 3 7",                                     // Kenaz-like
  "M -4 -7 L 4 7 M 4 -7 L -4 7",                             // Gebo-like
  "M -2 8 L -2 -8 L 4 -3 L -2 2",                            // Wunjo-like
  "M -3 -8 L -3 8 M 3 -8 L 3 8 M -3 -3 L 3 3",               // Hagalaz-like
  "M 0 -8 L 0 8 M -4 -3 L 4 3",                              // Nauthiz-like
  "M 0 -8 L 0 8 M -2 -8 L 2 -8 M -2 8 L 2 8",                // Isa-like
  "M -3 -6 L 2 -1 L -3 4 M 3 -4 L -2 1 L 3 6",               // Jera-like
  "M 0 -8 L 0 8 M 0 -8 L 4 -4 M 0 8 L -4 4",                 // Eihwaz-like
  "M 3 -7 L -3 -7 L -3 7 L 3 7 M -3 -7 L 1 -3 M -3 7 L 1 3", // Perthro-like
  "M 0 -8 L 0 8 M 0 -2 L -4 -7 M 0 -2 L 4 -7",               // Algiz-like
  "M -3 -7 L 3 -2 L -3 2 L 3 7",                             // Sowilo-like
  "M 0 -8 L 0 8 M -4 -3 L 0 -8 L 4 -3",                      // Tiwaz-like
  "M -3 8 L -3 -8 L 3 -4 L -3 0 L 3 4 L -3 8",               // Berkano-like
  "M -3 8 L -3 -8 L 0 -4 L 3 -8 L 3 8",                      // Ehwaz-like
  "M -3 8 L -3 -8 L 3 -2 L -3 -2 M 3 8 L 3 -8 L -3 -2",      // Mannaz-like
  "M -2 8 L -2 -8 L 4 -3",                                   // Laguz-like
  "M 0 -7 L 4 -3 L -4 5 L 0 7 L 4 3 L -4 -5 Z",              // Ingwaz-like
  "M -4 -7 L -4 7 L 4 -7 L 4 7 Z",                           // Dagaz-like
  "M 0 -8 L 4 -3 L 0 2 L -4 -3 Z M -2 0 L 4 8 M 2 0 L -4 8"  // Othala-like
];

function addRune(parent, d, cx, cy, r, deg, isMinor = false, scale = 1) {
  const rad = ((deg - 90) * Math.PI) / 180;
  const x = cx + r * Math.cos(rad);
  const y = cy + r * Math.sin(rad);
  const g = svgEl("g", {
    transform: `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${deg}) scale(${scale})`
  });
  g.appendChild(svgEl("path", { d, class: isMinor ? "astro-rune-minor" : "astro-rune" }));
  parent.appendChild(g);
}

function buildAstrolabe() {
  if (!astrolabeSvg) return;
  const cx = 500;
  const cy = 500;
  astrolabeSvg.innerHTML = "";

  // Soft ivory gradient for the traveling glint arc
  const defs = svgEl("defs");
  const grad = svgEl("linearGradient", {
    id: "astro-glint-grad",
    x1: "0%",
    y1: "0%",
    x2: "100%",
    y2: "0%"
  });
  grad.appendChild(svgEl("stop", { offset: "0%", "stop-color": "#fffdf8", "stop-opacity": "0" }));
  grad.appendChild(svgEl("stop", { offset: "70%", "stop-color": "#f8f4ec", "stop-opacity": "0.35" }));
  grad.appendChild(svgEl("stop", { offset: "100%", "stop-color": "#ffffff", "stop-opacity": "0.95" }));
  defs.appendChild(grad);
  astrolabeSvg.appendChild(defs);

  // 1. OUTER SEAL: fractured ivory double-rim, carved Elder Futhark rune ring & sigil diamonds
  const outer = svgEl("g", { class: "astro-layer" });
  outer.appendChild(svgEl("circle", { cx, cy, r: 432, class: "astro-ivory-soft", "stroke-width": 1 }));
  // Fractured double outer band (asymmetric gaps like weathered relic stone)
  const outerArcs = [
    [5, 82], [94, 168], [182, 266], [278, 354]
  ];
  for (const [start, end] of outerArcs) {
    outer.appendChild(svgEl("path", { d: arcPath(cx, cy, 418, start, end), class: "astro-ivory", "stroke-width": 1.05 }));
    outer.appendChild(svgEl("path", { d: arcPath(cx, cy, 372, start + 6, end - 6), class: "astro-ivory-soft", "stroke-width": 0.9 }));
  }

  // 24 geometric spell runes around the outer seal band (r = 395)
  for (let i = 0; i < 24; i++) {
    const deg = i * 15;
    const isMajor = i % 3 === 0;
    addRune(outer, RUNE_PATHS[i % RUNE_PATHS.length], cx, cy, 395, deg, !isMajor, isMajor ? 1.08 : 0.78);
    // Tiny dot separator between runes
    const sepRad = ((deg + 7.5 - 90) * Math.PI) / 180;
    outer.appendChild(svgEl("circle", {
      cx: (cx + 395 * Math.cos(sepRad)).toFixed(2),
      cy: (cy + 395 * Math.sin(sepRad)).toFixed(2),
      r: isMajor ? 1.6 : 1,
      class: isMajor ? "astro-accent-node" : "astro-ivory-fill"
    }));
  }

  // 4 arcane diamond points + paired ritual spurs at cardinal directions
  for (let i = 0; i < 4; i++) {
    const deg = i * 90;
    const rad = ((deg - 90) * Math.PI) / 180;
    const dx = cx + 444 * Math.cos(rad);
    const dy = cy + 444 * Math.sin(rad);
    outer.appendChild(svgEl("polygon", {
      points: `${dx},${dy - 6} ${dx + 4.5},${dy} ${dx},${dy + 6} ${dx - 4.5},${dy}`,
      class: "astro-ivory-fill",
      transform: `rotate(${deg} ${dx.toFixed(2)} ${dy.toFixed(2)})`
    }));
    // Flanking paired ritual ticks instead of uniform clock ticks
    for (const offset of [-3, 3]) {
      const tr = ((deg + offset - 90) * Math.PI) / 180;
      outer.appendChild(svgEl("line", {
        x1: (cx + 422 * Math.cos(tr)).toFixed(2),
        y1: (cy + 422 * Math.sin(tr)).toFixed(2),
        x2: (cx + 436 * Math.cos(tr)).toFixed(2),
        y2: (cy + 436 * Math.sin(tr)).toFixed(2),
        class: "astro-ivory-crisp",
        "stroke-width": 1
      }));
    }
  }

  // Subtle slow traveling glint on outer rim
  const outerGlint = svgEl("g", { class: "astro-glint-outer-layer" });
  outerGlint.appendChild(svgEl("circle", { cx, cy: cy - 432, r: 2.1, class: "astro-glint-spark" }));
  outer.appendChild(outerGlint);

  // 2. MID SIGIL: accent-kissed broken arcs, overlapping sacred diamond chords, traveling glint trail
  const mid = svgEl("g", { class: "astro-layer" });
  mid.appendChild(svgEl("circle", { cx, cy, r: 306, class: "astro-ivory-soft", "stroke-width": 0.9 }));

  // Two rotated inscribed squares forming an 8-point arcane star seal (very subtle)
  for (const rot of [0, 45]) {
    const pts = [];
    for (let k = 0; k < 4; k++) {
      const r = ((k * 90 + rot - 90) * Math.PI) / 180;
      pts.push(`${(cx + 306 * Math.cos(r)).toFixed(2)},${(cy + 306 * Math.sin(r)).toFixed(2)}`);
    }
    mid.appendChild(svgEl("polygon", {
      points: pts.join(" "),
      class: "astro-sigil-line"
    }));
  }

  for (let i = 0; i < 4; i++) {
    const start = i * 90 + 10;
    const end = (i + 1) * 90 - 10;
    mid.appendChild(svgEl("path", {
      d: arcPath(cx, cy, 320, start, end),
      class: "astro-accent-arc",
      "stroke-width": 1.25
    }));
    // Tiny ivory endpoint beads
    for (const d of [start, end]) {
      const r = ((d - 90) * Math.PI) / 180;
      mid.appendChild(svgEl("circle", {
        cx: (cx + 320 * Math.cos(r)).toFixed(2),
        cy: (cy + 320 * Math.sin(r)).toFixed(2),
        r: 2.2,
        class: "astro-accent-node"
      }));
    }
    // Small inner spell rune perched at each 45° gap
    addRune(mid, RUNE_PATHS[(i * 5 + 3) % RUNE_PATHS.length], cx, cy, 290, i * 90 + 45, true, 0.72);
  }

  // Primary traveling glint along the mid ring
  const midGlint = svgEl("g", { class: "astro-glint-layer" });
  midGlint.appendChild(svgEl("path", {
    d: arcPath(cx, cy, 320, 328, 360),
    class: "astro-glint-trail",
    "stroke-width": 1.8
  }));
  midGlint.appendChild(svgEl("circle", { cx, cy: cy - 320, r: 2.6, class: "astro-glint-spark" }));
  mid.appendChild(midGlint);

  // 3. INNER BINDING RING: fine beaded circle, subtle script runes & inward sigil spurs
  const inner = svgEl("g", { class: "astro-layer" });
  inner.appendChild(svgEl("circle", {
    cx,
    cy,
    r: 224,
    class: "astro-ivory",
    "stroke-width": 1,
    "stroke-dasharray": "2 10"
  }));
  inner.appendChild(svgEl("circle", {
    cx,
    cy,
    r: 210,
    class: "astro-ivory-soft",
    "stroke-width": 0.75
  }));
  for (let i = 0; i < 8; i++) {
    const deg = i * 45;
    const rad = ((deg - 90) * Math.PI) / 180;
    inner.appendChild(svgEl("line", {
      x1: (cx + 196 * Math.cos(rad)).toFixed(2),
      y1: (cy + 196 * Math.sin(rad)).toFixed(2),
      x2: (cx + 214 * Math.cos(rad)).toFixed(2),
      y2: (cy + 214 * Math.sin(rad)).toFixed(2),
      class: i % 2 === 0 ? "astro-ivory-crisp" : "astro-ivory-soft",
      "stroke-width": i % 2 === 0 ? 1 : 0.75
    }));
  }

  astrolabeSvg.appendChild(outer);
  astrolabeSvg.appendChild(mid);
  astrolabeSvg.appendChild(inner);

  astroOuterEl = outer;
  astroMidEl = mid;
  astroInnerEl = inner;
}

// Helpers
const projectUrl = (slug) => `./projects/${slug}/`;

function hexToRgb(hex) {
  const clean = (hex || "#60a5fa").replace("#", "");
  const num = parseInt(clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

// Procedural fallback cover art (16:9 to match real project aspect ratio)
function paintProceduralCover(canvas, proj) {
  const w = (canvas.width = 960);
  const h = (canvas.height = 540);
  const ctx = canvas.getContext("2d");

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, "#0b1021");
  grad.addColorStop(0.55, "#111831");
  grad.addColorStop(1, "#070912");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Accent aura
  const glow = ctx.createRadialGradient(w * 0.5, h * 0.5, 16, w * 0.5, h * 0.5, w * 0.44);
  glow.addColorStop(0, proj.accent + "50");
  glow.addColorStop(0.55, proj.accent2 + "20");
  glow.addColorStop(1, "transparent");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  const type = proj.artType || "default";

  if (type === "koi") {
    for (let r = 1; r <= 5; r++) {
      ctx.strokeStyle = `rgba(45, 212, 191, ${0.24 - r * 0.035})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(w * 0.52, h * 0.5, r * 48, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = proj.accent;
    ctx.lineCap = "round";
    for (let i = 0; i < 16; i++) {
      const t = i / 15;
      const x = w * 0.24 + t * (w * 0.52);
      const y = h * 0.5 + Math.sin(t * 4.4) * 78;
      ctx.fillStyle = i % 4 === 0 ? "#ffffff" : proj.accent;
      ctx.beginPath();
      ctx.arc(x, y, Math.sin(t * Math.PI) * 26 + 5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (type === "voxel") {
    const cx = w * 0.5;
    const cy = h * 0.54;
    const s = 38;
    const drawCube = (gx, gy, gz, c1, c2, c3) => {
      const x = cx + (gx - gy) * s * 0.86;
      const y = cy + (gx + gy) * s * 0.5 - gz * s;
      ctx.beginPath();
      ctx.moveTo(x, y - s);
      ctx.lineTo(x + s * 0.86, y - s * 0.5);
      ctx.lineTo(x, y);
      ctx.lineTo(x - s * 0.86, y - s * 0.5);
      ctx.closePath();
      ctx.fillStyle = c1;
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(x - s * 0.86, y - s * 0.5);
      ctx.lineTo(x, y);
      ctx.lineTo(x, y + s);
      ctx.lineTo(x - s * 0.86, y + s * 0.5);
      ctx.closePath();
      ctx.fillStyle = c2;
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(x + s * 0.86, y - s * 0.5);
      ctx.lineTo(x, y);
      ctx.lineTo(x, y + s);
      ctx.lineTo(x + s * 0.86, y + s * 0.5);
      ctx.closePath();
      ctx.fillStyle = c3;
      ctx.fill();
    };
    for (let x = -2; x <= 2; x++) {
      for (let y = -2; y <= 2; y++) {
        const hgt = Math.max(0, 2 - Math.hypot(x, y));
        for (let z = 0; z <= hgt; z++) {
          drawCube(x, y, z, proj.accent, "#9d174d", "#4c1d95");
        }
      }
    }
  } else if (type === "ascii") {
    const chars = " .:-=+*#%@";
    ctx.font = "16px monospace";
    ctx.fillStyle = proj.accent;
    for (let y = 72; y < h - 64; y += 20) {
      for (let x = 140; x < w - 140; x += 14) {
        const d = Math.hypot((x - w * 0.5) / 220, (y - h * 0.5) / 170);
        if (d < 1.15) {
          const idx = Math.min(chars.length - 1, Math.floor((1.15 - d) * chars.length));
          ctx.globalAlpha = 0.25 + (1.15 - d) * 0.7;
          ctx.fillText(chars[idx], x, y);
        }
      }
    }
  } else if (type === "fish3d") {
    ctx.strokeStyle = proj.accent;
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 28; i++) {
      const t = i / 27;
      const rx = 18 + Math.sin(t * Math.PI) * 52;
      const ry = 18 + Math.sin(t * Math.PI) * 105;
      ctx.globalAlpha = 0.25 + Math.sin(t * Math.PI) * 0.65;
      ctx.beginPath();
      ctx.ellipse(w * 0.18 + t * (w * 0.64), h * 0.5 + Math.sin(t * 5) * 30, rx * 0.55, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (type === "boids") {
    for (let i = 0; i < 95; i++) {
      const a = i * 0.42;
      const rad = 55 + (i * 3.8) % 280;
      const x = w * 0.5 + Math.cos(a) * rad * 1.15;
      const y = h * 0.5 + Math.sin(a * 1.4) * rad * 0.58;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a + Math.PI * 0.5);
      ctx.fillStyle = i % 3 === 0 ? proj.accent2 : proj.accent;
      ctx.globalAlpha = 0.45 + (i % 5) * 0.1;
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.lineTo(-8, -5);
      ctx.lineTo(-5, 0);
      ctx.lineTo(-8, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  } else {
    ctx.lineCap = "round";
    for (let i = 0; i < 48; i++) {
      const t = i / 47;
      const x = w * 0.16 + t * (w * 0.68);
      const y = h * 0.5 + Math.sin(t * Math.PI * 3.2) * 115;
      const r = 6 + Math.sin(t * Math.PI) * 24;
      ctx.fillStyle = i % 2 === 0 ? proj.accent : proj.accent2;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function getProceduralCover(proj) {
  const key = proj.slug || proj.title;
  if (coverCache.has(key)) return coverCache.get(key);
  const off = document.createElement("canvas");
  paintProceduralCover(off, proj);
  coverCache.set(key, off);
  return off;
}

// Minimal ivory rune spinner placeholder (matches the gallery astrolabe, 0ms JS loop)
function attachRuneLoader(wrap) {
  const loader = document.createElement("div");
  loader.className = "rune-loader";
  loader.setAttribute("aria-hidden", "true");
  loader.innerHTML = `
    <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
      <g class="rune-loader-ring">
        <circle cx="32" cy="32" r="24" stroke="rgba(244, 239, 230, 0.22)" stroke-width="1" stroke-dasharray="14 8" />
        <circle cx="32" cy="8" r="1.4" fill="rgba(248, 244, 236, 0.72)" />
        <circle cx="32" cy="56" r="1.1" fill="rgba(248, 244, 236, 0.35)" />
      </g>
      <g class="rune-loader-diamond">
        <polygon points="32,16 44,32 32,48 20,32" stroke="rgba(244, 239, 230, 0.34)" stroke-width="1" />
        <polygon points="32,26 36,32 32,38 28,32" fill="rgba(248, 244, 236, 0.52)" />
      </g>
    </svg>
  `;
  wrap.appendChild(loader);

  return () => {
    if (!loader.isConnected || loader.classList.contains("is-hidden")) return;
    loader.classList.add("is-hidden");
    setTimeout(() => loader.remove(), 480);
  };
}

function createMediaNode(proj, allowLive = true) {
  const wrap = document.createElement("div");
  wrap.className = "card-media";

  let stopPlaceholder = null;
  if (proj.live) {
    stopPlaceholder = attachRuneLoader(wrap);
  } else {
    const srcCanvas = getProceduralCover(proj);
    const canvas = document.createElement("canvas");
    canvas.width = srcCanvas.width;
    canvas.height = srcCanvas.height;
    canvas.getContext("2d").drawImage(srcCanvas, 0, 0);
    wrap.appendChild(canvas);
  }

  if (allowLive && proj.live) {
    const liveWrap = document.createElement("div");
    liveWrap.className = "card-live-preview";

    const iframe = document.createElement("iframe");
    iframe.title = `${proj.title} live preview`;
    iframe.setAttribute("tabindex", "-1");
    iframe.setAttribute("aria-hidden", "true");
    iframe.src = proj.previewPage || `${projectUrl(proj.slug)}?preview=1`;
    iframe.addEventListener("load", () => {
      const delay = proj.slug === "sakura-pagoda" ? 380 : 100;
      setTimeout(() => {
        if (liveWrap.isConnected) {
          liveWrap.classList.add("is-visible");
          if (stopPlaceholder) stopPlaceholder();
        }
      }, delay);
    });

  liveWrap.appendChild(iframe);
  wrap.appendChild(liveWrap);
  }
  wrap._stopLoader = stopPlaceholder;
  return wrap;
}

function scaleLivePreviews() {
  document.querySelectorAll(".card-live-preview").forEach((wrap) => {
    const iframe = wrap.querySelector("iframe");
    if (!iframe) return;
    const cardW = wrap.clientWidth || wrap.parentElement?.clientWidth || 480;
    if (cardW > 0) iframe.style.transform = `scale(${(cardW / 1280).toFixed(4)})`;
  });
}

function setGridFramesVisible(visible) {
  gridContainerEl.querySelectorAll(".card-live-preview iframe").forEach((iframe) => {
    notifyFrameVisibility(iframe, visible);
  });
}

function mountSlotIframe(slot) {
  const proj = state.projects[slot.projIdx];
  if (!proj || !proj.live || slot.iframe) return;
  const media = slot.el.querySelector(".card-media");
  if (!media) return;

  let stopLoader = slot.stopLoader || null;
  if (!stopLoader) {
    stopLoader = attachRuneLoader(media);
    slot.stopLoader = stopLoader;
  }

  const liveWrap = document.createElement("div");
  liveWrap.className = "card-live-preview";

  const getPreviewUrl = (p) => p.previewPage || `${projectUrl(p.slug)}?preview=1`;

  const iframe = document.createElement("iframe");
  iframe.title = `${proj.title} live preview`;
  iframe.setAttribute("tabindex", "-1");
  iframe.setAttribute("aria-hidden", "true");
  iframe.src = getPreviewUrl(proj);

  const cardW = slot.el.clientWidth || 480;
  iframe.style.transform = `scale(${(cardW / 1280).toFixed(4)})`;

  iframe.addEventListener("load", () => {
    if (slot.iframe !== iframe) return;
    const delay = proj.previewPage ? 160 : 100;
    setTimeout(() => {
      if (slot.iframe === iframe && liveWrap.isConnected) {
        liveWrap.classList.add("is-visible");
        if (slot.stopLoader) {
          slot.stopLoader();
          slot.stopLoader = null;
        }
        // Keep paused if viewer/grid is open or slot has left front 3
        const shouldPlay = !viewerOpen && state.view === "ring" && slot.isFront;
        slot.playing = shouldPlay;
        notifyFrameVisibility(iframe, shouldPlay);
      }
    }, delay);
  });

  liveWrap.appendChild(iframe);
  media.appendChild(liveWrap);
  slot.liveWrap = liveWrap;
  slot.iframe = iframe;
  slot.playing = true;
}

function unmountSlotIframe(slot) {
  if (slot.liveWrap) {
    slot.liveWrap.remove();
    slot.liveWrap = null;
  }
  slot.iframe = null;
  slot.playing = false;
  // Restore subtle rune loader if slot rotates back into view later
  const proj = state.projects[slot.projIdx];
  const media = slot.el.querySelector(".card-media");
  if (proj && proj.live && media && !slot.stopLoader) {
    slot.stopLoader = attachRuneLoader(media);
  }
}

function setPreviewFramesVisible(visible) {
  for (const slot of state.slots) {
    if (!slot.iframe) continue;
    const shouldPlay = visible && slot.isFront;
    if (slot.playing !== shouldPlay) {
      slot.playing = shouldPlay;
      notifyFrameVisibility(slot.iframe, shouldPlay);
    }
  }
}

const renderTagsInline = (tags) =>
  (tags || [])
    .map((t) => `<span class="tag-item">${t}</span>`)
    .join(`<span class="tag-sep" aria-hidden="true">·</span>`);

// Build Endless Windowed 3D Ring (always SLOT_COUNT DOM nodes regardless of total entries)
function computeRingGeometry() {
  let cardW = 480;
  let gap = 58;
  if (window.innerWidth <= 720) {
    cardW = 300;
    gap = 36;
  } else if (window.innerWidth <= 960) {
    cardW = 384;
    gap = 46;
  }
  state.radius = Math.max(360, Math.round((cardW + gap) / (2 * Math.tan(Math.PI / SLOT_COUNT))));
  ringEl.style.transform = `translateZ(${-state.radius}px)`;
  updateSlots();
  scaleLivePreviews();
}

function hydrateSlot(slot, projIdx) {
  const proj = state.projects[projIdx];
  if (!proj || slot.projIdx === projIdx) return;
  slot.projIdx = projIdx;
  slot.iframe = null;
  slot.liveWrap = null;
  slot.playing = false;
  slot.el.style.setProperty("--card-accent", proj.accent);

  const oldMedia = slot.el.querySelector(".card-media");
  if (oldMedia) oldMedia.remove();
  // Create lightweight shell only; reuse its single rune loader (no duplicate spinners!)
  const media = createMediaNode(proj, false);
  slot.stopLoader = media._stopLoader || null;
  slot.el.appendChild(media);
}

function buildRingSlots() {
  ringEl.innerHTML = "";
  state.slots = [];

  for (let s = 0; s < SLOT_COUNT; s++) {
    const card = document.createElement("article");
    card.className = "card-3d";

    const slot = {
      index: s,
      el: card,
      projIdx: -1,
      offset: 0,
      isFront: false,
      iframe: null,
      liveWrap: null,
      stopLoader: null,
      playing: false
    };

    card.addEventListener("click", () => {
      if (state.dragMoved) return;
      const steps = Math.round(slot.offset);
      if (steps === 0) {
        const proj = state.projects[slot.projIdx];
        if (proj) openProject(proj.slug);
      } else {
        animateTo(state.targetPos + steps);
      }
    });

    ringEl.appendChild(card);
    state.slots.push(slot);
  }
}

// Build Grid lazily when opened (keeps initial load fast even with 30+ entries)
function ensureGridBuilt() {
  if (state.gridBuilt) return;
  state.gridBuilt = true;
  gridContainerEl.innerHTML = "";

  state.projects.forEach((proj, i) => {
    const gCard = document.createElement("a");
    gCard.className = "grid-card";
    gCard.href = projectUrl(proj.slug);
    gCard.addEventListener("click", (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      e.preventDefault();
      openProject(proj.slug);
    });
    gCard.appendChild(createMediaNode(proj, true));

    const body = document.createElement("div");
    body.className = "grid-card-body";
    body.innerHTML = `
      <div class="grid-card-top">
        <div class="grid-card-title-wrap">
          <span class="grid-card-index">${toRoman(i + 1)}.</span>
          <h3>${proj.title}</h3>
        </div>
        <span class="date">${proj.date || ""}</span>
      </div>
      <p>${proj.subtitle || ""}</p>
      <div class="hud-tags">${renderTagsInline(proj.tags)}</div>
    `;
    gCard.appendChild(body);

    gridContainerEl.appendChild(gCard);
  });
}

function updateSlots() {
  const n = state.projects.length;
  if (n === 0 || state.slots.length === 0) return;

  // Endless windowed 3D ring — infinite loop illusion works seamlessly even for 1 or 2 items.
  // Optimization: only the 3 visible front slots (.is-front) render/play live iframes.
  for (let s = 0; s < SLOT_COUNT; s++) {
    const slot = state.slots[s];
    slot.el.style.display = "";
    // Continuous offset in [-HALF_SLOTS, +HALF_SLOTS)
    const offset = mod(s - state.pos + HALF_SLOTS, SLOT_COUNT) - HALF_SLOTS;
    const vIdx = Math.round(state.pos + offset);
    const projIdx = wrapIndex(vIdx, n);
    slot.offset = offset;

    if (slot.projIdx !== projIdx) {
      hydrateSlot(slot, projIdx);
    }

    const angle = offset * STEP_ANGLE;
    const absOff = Math.abs(offset);
    slot.el.style.transform = `rotateY(${angle}deg) translateZ(${state.radius}px)`;
    slot.el.style.opacity = absOff <= 1.85 ? "1" : String(Math.max(0, 1 - (absOff - 1.85) / 0.65));
    slot.el.style.pointerEvents = absOff < 1.8 ? "auto" : "none";
    slot.el.classList.toggle("is-active", absOff < 0.35);

    const isFront = absOff < 1.35;
    const isPreload = absOff < 2.35; // 1 buffer card ahead & 1 behind the 3 on screen
    if (isFront !== slot.isFront) {
      slot.isFront = isFront;
      slot.el.classList.toggle("is-front", isFront);
    }

    if (isFront) {
      // Mount lazily when settled so rotation never stalls; keep already-mounted live
      if (!slot.iframe && !state.tween.active && !state.isDragging) {
        mountSlotIframe(slot);
      }
      const shouldPlay = !viewerOpen && state.view === "ring";
      if (slot.iframe && slot.playing !== shouldPlay) {
        slot.playing = shouldPlay;
        notifyFrameVisibility(slot.iframe, shouldPlay);
      }
    } else if (isPreload) {
      // Pre-load the 1 next & 1 behind cards while settled, kept paused until rotated in
      if (!slot.iframe && !state.tween.active && !state.isDragging) {
        mountSlotIframe(slot);
      }
      if (slot.iframe && slot.playing) {
        slot.playing = false;
        notifyFrameVisibility(slot.iframe, false);
      }
    } else if (slot.iframe) {
      // Pause immediately; unmount once hidden well behind the camera
      if (slot.playing) {
        slot.playing = false;
        notifyFrameVisibility(slot.iframe, false);
      }
      if (absOff > 2.8) {
        unmountSlotIframe(slot);
      }
    }
  }
}

function buildGallery() {
  state.gridBuilt = false;
  gridContainerEl.innerHTML = "";
  buildRingSlots();
  computeRingGeometry();
  updateHUD(0);
  syncNavLock();
}

// Manim-inspired TransformMatchingGlyphs title rearrangement
let morphToken = 0;
let morphRaf = 0;
let lastRenderedTitle = "";

function measureLiveGlyphs(el, text) {
  const hostRect = el.getBoundingClientRect();
  const textNode = el.firstChild;
  const glyphs = [];
  if (!textNode || textNode.nodeType !== Node.TEXT_NODE) return glyphs;

  const range = document.createRange();
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === " ") continue;
    range.setStart(textNode, i);
    range.setEnd(textNode, i + 1);
    const r = range.getBoundingClientRect();
    glyphs.push({
      ch,
      x: r.left - hostRect.left,
      y: 0
    });
  }
  return glyphs;
}

function measureGlyphPositions(el, text) {
  const hostRect = el.getBoundingClientRect();
  const temp = document.createElement("span");
  temp.className = el.className.replace(/\bis-morphing\b/g, "").trim();
  temp.textContent = text;
  temp.style.position = "fixed";
  temp.style.left = "-9999px";
  temp.style.top = "0";
  temp.style.visibility = "hidden";
  temp.style.display = "inline-block";
  temp.style.margin = "0";
  temp.style.padding = "0";
  temp.style.transition = "none";
  const cs = getComputedStyle(el);
  temp.style.fontFamily = cs.fontFamily;
  temp.style.fontSize = cs.fontSize;
  temp.style.fontWeight = cs.fontWeight;
  temp.style.fontStyle = cs.fontStyle;
  temp.style.letterSpacing = cs.letterSpacing;
  temp.style.lineHeight = cs.lineHeight;
  document.body.appendChild(temp);

  const tempRect = temp.getBoundingClientRect();
  const centerShiftX = hostRect.left + hostRect.width / 2 - (tempRect.left + tempRect.width / 2);
  const textNode = temp.firstChild;
  const glyphs = [];

  if (textNode && textNode.nodeType === Node.TEXT_NODE) {
    const range = document.createRange();
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === " ") continue;
      range.setStart(textNode, i);
      range.setEnd(textNode, i + 1);
      const r = range.getBoundingClientRect();
      glyphs.push({
        ch,
        x: r.left + centerShiftX - hostRect.left,
        y: 0
      });
    }
  }

  temp.remove();
  return glyphs;
}

function morphTitle(fromText, toText) {
  if (!fromText || fromText === toText) {
    hudTitle.textContent = toText;
    hudTitle.classList.remove("is-morphing");
    return;
  }

  const token = ++morphToken;
  if (morphRaf) cancelAnimationFrame(morphRaf);

  // Swap text first so both old & new glyphs measure in the exact same live centered box
  hudTitle.textContent = toText;
  const oldGlyphs = measureGlyphPositions(hudTitle, fromText);
  const newGlyphs = measureLiveGlyphs(hudTitle, toText);

  // Clear any prior morph layer
  const prevLayer = hudTitle.querySelector(".morph-layer");
  if (prevLayer) prevLayer.remove();

  const layer = document.createElement("span");
  layer.className = "morph-layer";
  layer.setAttribute("aria-hidden", "true");
  hudTitle.classList.add("is-morphing");
  hudTitle.appendChild(layer);

  // Pair matching letters: exact case first, then case-insensitive, choosing nearest origin
  const usedOld = new Set();
  const matchedPairs = new Map(); // newIdx -> oldIdx

  const tryMatch = (caseSensitive) => {
    for (let ni = 0; ni < newGlyphs.length; ni++) {
      if (matchedPairs.has(ni)) continue;
      const ng = newGlyphs[ni];
      const nKey = caseSensitive ? ng.ch : ng.ch.toLowerCase();
      let bestOi = -1;
      let bestDist = Infinity;

      for (let oi = 0; oi < oldGlyphs.length; oi++) {
        if (usedOld.has(oi)) continue;
        const og = oldGlyphs[oi];
        const oKey = caseSensitive ? og.ch : og.ch.toLowerCase();
        if (oKey !== nKey) continue;
        const d = Math.abs(og.x - ng.x);
        if (d < bestDist) {
          bestDist = d;
          bestOi = oi;
        }
      }
      if (bestOi !== -1) {
        usedOld.add(bestOi);
        matchedPairs.set(ni, bestOi);
      }
    }
  };

  tryMatch(true);
  tryMatch(false);

  const actors = [];

  // 1. Matched letters — fly along curved rune arcs from old (x,y) to new (x,y)
  newGlyphs.forEach((ng, ni) => {
    if (matchedPairs.has(ni)) {
      const og = oldGlyphs[matchedPairs.get(ni)];
      const el = document.createElement("span");
      el.className = "morph-glyph";
      el.textContent = ng.ch;
      layer.appendChild(el);
      const dist = ng.x - og.x;
      const arcDir = ni % 2 === 0 ? -1 : 1;
      const arcLift = Math.min(28, Math.max(8, Math.abs(dist) * 0.14)) * arcDir;
      const delay = Math.min(0.08, (ni / Math.max(1, newGlyphs.length)) * 0.08);
      actors.push({ type: "move", el, x0: og.x, y0: og.y, x1: ng.x, y1: ng.y, arcLift, delay });
    } else {
      // 2. New letters — materialize gently in place
      const el = document.createElement("span");
      el.className = "morph-glyph";
      el.textContent = ng.ch;
      layer.appendChild(el);
      const delay = 0.06 + Math.min(0.16, (ni / Math.max(1, newGlyphs.length)) * 0.16);
      actors.push({ type: "enter", el, x: ng.x, y: ng.y, delay });
    }
  });

  // 3. Unmatched old letters — drift upward/downward and dissolve
  oldGlyphs.forEach((og, oi) => {
    if (usedOld.has(oi)) return;
    const el = document.createElement("span");
    el.className = "morph-glyph";
    el.textContent = og.ch;
    layer.appendChild(el);
    const dir = oi % 2 === 0 ? -1 : 1;
    const delay = Math.min(0.08, (oi / Math.max(1, oldGlyphs.length)) * 0.08);
    actors.push({ type: "exit", el, x: og.x, y: og.y, dir, delay });
  });

  const duration = 920;
  const startTime = performance.now();

  const step = (now) => {
    if (token !== morphToken) return;
    const globalT = Math.min(1, (now - startTime) / duration);

    for (const a of actors) {
      if (a.type === "move") {
        const localT = Math.max(0, Math.min(1, (globalT - a.delay) / (1 - a.delay)));
        const e = manimSmooth(localT);
        const x = lerp(a.x0, a.x1, e);
        const y = lerp(a.y0, a.y1, e) + Math.sin(e * Math.PI) * a.arcLift;
        a.el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
        a.el.style.opacity = "1";
      } else if (a.type === "enter") {
        const localT = Math.max(0, Math.min(1, (globalT - a.delay) / Math.max(0.25, 1 - a.delay)));
        const e = manimSmooth(localT);
        const y = a.y + (1 - e) * 14;
        a.el.style.transform = `translate3d(${a.x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${(0.92 + 0.08 * e).toFixed(3)})`;
        a.el.style.opacity = e.toFixed(3);
      } else {
        const localT = Math.max(0, Math.min(1, (globalT - a.delay) / 0.52));
        const e = manimSmooth(localT);
        const y = a.y + a.dir * e * 14;
        a.el.style.transform = `translate3d(${a.x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${(1 - 0.1 * e).toFixed(3)})`;
        a.el.style.opacity = (1 - e).toFixed(3);
      }
    }

    if (globalT < 1) {
      morphRaf = requestAnimationFrame(step);
    } else {
      layer.remove();
      hudTitle.classList.remove("is-morphing");
      morphRaf = 0;
      syncNavLock();
    }
  };

  morphRaf = requestAnimationFrame(step);
}

function updateHUD(idx) {
  const proj = state.projects[idx];
  if (!proj) return;
  const changed = lastRenderedTitle !== "" && state.activeIndex !== idx;
  const prevTitle = lastRenderedTitle;
  state.activeIndex = idx;
  lastRenderedTitle = proj.title;

  document.documentElement.style.setProperty("--accent", proj.accent);
  document.documentElement.style.setProperty("--accent2", proj.accent2);

  hudCounter.textContent = `${String(idx + 1).padStart(2, "0")} / ${String(state.projects.length).padStart(2, "0")}`;
  hudDate.textContent = proj.date || "";
  hudSubtitle.textContent = proj.subtitle || "";
  hudTags.innerHTML = renderTagsInline(proj.tags);
  btnOpen.href = projectUrl(proj.slug);

  if (changed) {
    morphTitle(prevTitle, proj.title);
    hudSubtitle.classList.remove("is-revealing");
    void hudSubtitle.offsetWidth;
    hudSubtitle.classList.add("is-revealing");
  } else {
    hudTitle.textContent = proj.title;
  }
}

// Interactions
stageEl.addEventListener("pointerdown", (e) => {
  state.isDragging = true;
  state.dragMoved = false;
  state.tween.active = false;
  syncNavLock();
  state.lastX = e.clientX;
  stageEl.setPointerCapture(e.pointerId);
});

stageEl.addEventListener("pointermove", (e) => {
  if (!state.isDragging) return;
  const dx = e.clientX - state.lastX;
  if (Math.abs(dx) > 3) state.dragMoved = true;
  state.lastX = e.clientX;
  state.targetPos -= dx * 0.0042;
});

function endDrag() {
  if (!state.isDragging) return;
  state.isDragging = false;
  animateTo(state.targetPos);
}

stageEl.addEventListener("pointerup", endDrag);
stageEl.addEventListener("pointercancel", endDrag);

let wheelTimeout;
stageEl.addEventListener("wheel", (e) => {
  if (state.view !== "ring") return;
  e.preventDefault();
  state.tween.active = false;
  syncNavLock();
  const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
  state.targetPos += delta * 0.0018;
  clearTimeout(wheelTimeout);
  wheelTimeout = setTimeout(() => {
    animateTo(state.targetPos);
  }, 110);
}, { passive: false });

// Zero-reload SPA overlay viewer with keep-alive LRU iframe cache
// Keeps the last 3 opened project iframes alive in memory (never mutating iframe.src)
// so re-opening or hitting Browser Forward is instant (0ms, no loader/rebuild) while
// keeping Back/Forward history spotless and capping WebGL GPU contexts.
const MAX_CACHED_FRAMES = 3;
const viewerEl = document.getElementById("project-viewer");
const frameCache = new Map(); // slug -> HTMLIFrameElement (insertion order = LRU)
let viewerOpen = false;
let activeSlug = null;

function notifyFrameVisibility(frame, visible) {
  if (!frame || !frame.contentWindow) return;
  const targetOrigin = location.origin === "null" ? "*" : location.origin;
  try {
    frame.contentWindow.postMessage({ type: "gallery:visibility", visible }, targetOrigin);
  } catch (_) {}
}

function openProject(slug, pushHash = true) {
  if (!slug || !viewerEl) return;

  // Hide any previously active cached iframe and pause its render loop
  for (const [k, el] of frameCache) {
    const isTarget = k === slug;
    el.classList.toggle("is-active", isTarget);
    if (!isTarget) notifyFrameVisibility(el, false);
  }

  let frame = frameCache.get(slug);
  if (frame) {
    // Bump to most-recently-used position
    frameCache.delete(slug);
    frameCache.set(slug, frame);
    notifyFrameVisibility(frame, true);
  } else {
    // Evict oldest iframe if cache is full (frees its WebGL context)
    if (frameCache.size >= MAX_CACHED_FRAMES) {
      const oldestSlug = frameCache.keys().next().value;
      const oldestEl = frameCache.get(oldestSlug);
      if (oldestEl) oldestEl.remove();
      frameCache.delete(oldestSlug);
    }
    frame = document.createElement("iframe");
    frame.className = "project-frame is-active";
    frame.title = "Interactive Project Viewer";
    frame.setAttribute("allow", "fullscreen; xr-spatial-tracking");
    frame.dataset.slug = slug;
    frame.src = projectUrl(slug);
    viewerEl.appendChild(frame);
    frameCache.set(slug, frame);
  }

  activeSlug = slug;
  viewerOpen = true;
  setPreviewFramesVisible(false);
  setGridFramesVisible(false);
  viewerEl.classList.add("is-open");
  viewerEl.setAttribute("aria-hidden", "false");
  document.body.classList.add("viewer-open");
  if (pushHash && location.hash !== `#/${slug}`) {
    history.pushState({ slug }, "", `#/${slug}`);
  }
}

function closeProject(updateHash = true) {
  if (!viewerOpen || !viewerEl) return;
  if (activeSlug && frameCache.has(activeSlug)) {
    notifyFrameVisibility(frameCache.get(activeSlug), false);
  }
  activeSlug = null;
  viewerOpen = false;
  setPreviewFramesVisible(state.view === "ring");
  viewerEl.classList.remove("is-open");
  viewerEl.setAttribute("aria-hidden", "true");
  document.body.classList.remove("viewer-open");
  if (updateHash && location.hash.startsWith("#/")) {
    history.pushState(null, "", location.pathname + location.search);
  }
}

function syncRouteFromHash() {
  const match = location.hash.match(/^#\/([^/]+)\/?$/);
  if (match && match[1]) {
    const slug = match[1];
    if (state.projects.some((p) => p.slug === slug)) {
      openProject(slug, false);
    }
  } else if (viewerOpen) {
    closeProject(false);
  }
}

btnOpen.addEventListener("click", (e) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
  const proj = state.projects[state.activeIndex];
  if (!proj) return;
  e.preventDefault();
  openProject(proj.slug);
});

window.addEventListener("message", (e) => {
  if (location.origin !== "null" && e.origin !== location.origin) return;
  if (e.data && e.data.type === "gallery:close") {
    closeProject(true);
  }
});

window.addEventListener("hashchange", syncRouteFromHash);

btnPrev.addEventListener("click", () => animateTo(state.targetPos - 1));
btnNext.addEventListener("click", () => animateTo(state.targetPos + 1));

window.addEventListener("keydown", (e) => {
  if (viewerOpen) {
    if (e.key === "Escape") closeProject(true);
    return;
  }
  if (state.view !== "ring") return;
  if (e.key === "ArrowLeft") animateTo(state.targetPos - 1);
  if (e.key === "ArrowRight") animateTo(state.targetPos + 1);
  if (e.key === "Enter" && state.projects[state.activeIndex]) {
    openProject(state.projects[state.activeIndex].slug);
  }
});

function setView(mode) {
  state.view = mode;
  const isGrid = mode === "grid";
  if (isGrid) {
    setPreviewFramesVisible(false);
  setGridFramesVisible(false);
    ensureGridBuilt();
    setGridFramesVisible(true);
    requestAnimationFrame(scaleLivePreviews);
  } else if (!viewerOpen) {
    setGridFramesVisible(false);
    setPreviewFramesVisible(true);
    requestAnimationFrame(scaleLivePreviews);
  }
  carouselViewEl.classList.toggle("hidden", isGrid);
  gridViewEl.classList.toggle("hidden", !isGrid);
  document.body.classList.toggle("grid-active", isGrid);
  btnRing.classList.toggle("active", !isGrid);
  btnGrid.classList.toggle("active", isGrid);
  btnRing.setAttribute("aria-selected", String(!isGrid));
  btnGrid.setAttribute("aria-selected", String(isGrid));
}

btnRing.addEventListener("click", () => setView("ring"));
btnGrid.addEventListener("click", () => setView("grid"));
window.addEventListener("resize", computeRingGeometry);

// Ambient Nebula & Stardust Canvas
const bgCanvas = document.getElementById("bg-canvas");
const bgCtx = bgCanvas.getContext("2d");
let bw = 0;
let bh = 0;
const stars = Array.from({ length: 95 }, () => ({
  x: Math.random(),
  y: Math.random(),
  r: Math.random() * 1.6 + 0.4,
  s: Math.random() * 0.4 + 0.15,
  p: Math.random() * Math.PI * 2
}));

let curRgb1 = [255, 107, 74];
let curRgb2 = [45, 212, 191];

function resizeBg() {
  bw = bgCanvas.width = window.innerWidth;
  bh = bgCanvas.height = window.innerHeight;
}
resizeBg();
window.addEventListener("resize", resizeBg);

let lastTickTime = 0;
let smoothDolly = 0;

function tick(time) {
  if (viewerOpen) {
    lastTickTime = time;
    // Pause background canvas & DOM updates while an interactive project fills the screen
    requestAnimationFrame(tick);
    return;
  }
  const dt = lastTickTime ? Math.min(0.05, Math.max(0.008, (time - lastTickTime) * 0.001)) : 1 / 60;
  lastTickTime = time;
  const prevPos = state.pos;

  if (state.tween.active) {
    const rawT = (performance.now() - state.tween.startTime) / state.tween.duration;
    if (rawT >= 1) {
      state.pos = state.tween.to;
      state.tween.active = false;
      syncNavLock();
    } else {
      state.pos = lerp(state.tween.from, state.tween.to, manimSmooth(rawT));
    }
  } else {
    // Gentle damped follow during active drag or wheel momentum
    state.pos += (state.targetPos - state.pos) * 0.09;
    if (navLocked && morphRaf === 0) syncNavLock();
  }

  state.velocity = (prevPos - state.pos) * STEP_ANGLE;

  // Time-normalized & smoothed cinematic camera dolly (never spikes on dropped frames)
  const velPerSec = state.velocity / dt;
  const targetDolly = Math.min(26, Math.abs(velPerSec) * 0.28);
  smoothDolly += (targetDolly - smoothDolly) * Math.min(1, dt * 8.5);
  ringEl.style.transform = `translateZ(${-(state.radius + smoothDolly).toFixed(2)}px)`;

  // Carousel-linked counter-rotation on the ivory astrolabe dials
  if (astroOuterEl && astroMidEl && astroInnerEl) {
    const tSec = time * 0.001;
    astroOuterEl.style.transform = `rotate(${(state.pos * 12 + tSec * 1.1).toFixed(2)}deg)`;
    astroMidEl.style.transform = `rotate(${(-state.pos * 24 - tSec * 1.8).toFixed(2)}deg)`;
    astroInnerEl.style.transform = `rotate(${(state.pos * 38 + tSec * 2.6).toFixed(2)}deg)`;
  }

  if (state.projects.length > 0) {
    updateSlots();
    // During free drag/wheel, update as each card passes center;
    // during tweened moves, animateTo() already kicked off updateHUD() on Frame 1.
    if (!state.tween.active) {
      const idx = wrapIndex(Math.round(state.pos), state.projects.length);
      if (idx !== state.activeIndex) updateHUD(idx);
    }

    const active = state.projects[state.activeIndex];
    const t1 = hexToRgb(active.accent);
    const t2 = hexToRgb(active.accent2);
    for (let c = 0; c < 3; c++) {
      curRgb1[c] = lerp(curRgb1[c], t1[c], 0.025);
      curRgb2[c] = lerp(curRgb2[c], t2[c], 0.025);
    }
  }

  // Paint nebula
  bgCtx.fillStyle = "#07080f";
  bgCtx.fillRect(0, 0, bw, bh);

  const breathe = Math.sin(time * 0.0007) * 0.06;
  const g1 = bgCtx.createRadialGradient(
    bw * (0.32 + breathe), bh * 0.36, 0,
    bw * (0.32 + breathe), bh * 0.36, bw * 0.52
  );
  g1.addColorStop(0, `rgba(${curRgb1[0] | 0}, ${curRgb1[1] | 0}, ${curRgb1[2] | 0}, 0.22)`);
  g1.addColorStop(1, "transparent");
  bgCtx.fillStyle = g1;
  bgCtx.fillRect(0, 0, bw, bh);

  const g2 = bgCtx.createRadialGradient(
    bw * (0.72 - breathe), bh * 0.65, 0,
    bw * (0.72 - breathe), bh * 0.65, bw * 0.5
  );
  g2.addColorStop(0, `rgba(${curRgb2[0] | 0}, ${curRgb2[1] | 0}, ${curRgb2[2] | 0}, 0.16)`);
  g2.addColorStop(1, "transparent");
  bgCtx.fillStyle = g2;
  bgCtx.fillRect(0, 0, bw, bh);

  // Paint stardust reacting to ring spin
  for (const st of stars) {
    st.x = (st.x + state.velocity * 0.0006 * st.s + 1) % 1;
    st.y = (st.y - 0.00008 * st.s + 1) % 1;
    const alpha = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(time * 0.0018 + st.p));
    bgCtx.fillStyle = `rgba(235, 242, 255, ${alpha})`;
    bgCtx.beginPath();
    bgCtx.arc(st.x * bw, st.y * bh, st.r * (bw / 1400 + 0.5), 0, Math.PI * 2);
    bgCtx.fill();
  }

  requestAnimationFrame(tick);
}

// Boot
async function init() {
  try {
    const res = await fetch("./projects.json", { cache: "no-store" });
    if (!res.ok) throw new Error("Failed to load projects.json");
    state.projects = await res.json();
  } catch (err) {
    console.info("Using built-in fallback manifest (tip: run a local HTTP server to load projects.json dynamically).", err);
    state.projects = FALLBACK_PROJECTS;
  }
  buildAstrolabe();
  buildGallery();
  syncRouteFromHash();
  requestAnimationFrame(tick);
}

init();
