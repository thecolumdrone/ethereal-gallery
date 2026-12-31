(() => {
  "use strict";

  /* -----------------------------------------------------------------------
     1. MATH & COLOR UTILITIES
     ----------------------------------------------------------------------- */
  const TAU = Math.PI * 2;
  const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (min, max) => min + Math.random() * (max - min);
  const randInt = (min, max) => Math.floor(rand(min, max + 1));

  function normalizeAngle(a) {
    while (a > Math.PI) a -= TAU;
    while (a < -Math.PI) a += TAU;
    return a;
  }

  function lerpRGB(c1, c2, t) {
    return [
      lerp(c1[0], c2[0], t),
      lerp(c1[1], c2[1], t),
      lerp(c1[2], c2[2], t)
    ];
  }

  function rgbStr(c, a = 1) {
    return `rgba(${Math.round(c[0])}, ${Math.round(c[1])}, ${Math.round(c[2])}, ${a})`;
  }

  /* -----------------------------------------------------------------------
     2. ATMOSPHERE THEMES (Distinct, museum-grade lighting & reflections)
     ----------------------------------------------------------------------- */
  const THEMES = {
    jade: {
      waterTop: [22, 82, 84],
      waterMid: [12, 48, 54],
      waterDeep: [5, 22, 27],
      caustic: [185, 245, 232],
      causticAlpha: 0.14,
      vignette: [3, 14, 18],
      vignetteAlpha: 0.36,
      reflectionPos: [0.34, 0.28],
      reflectionColor: [210, 250, 240],
      reflectionAlpha: 0.13,
      reflectionRadius: 0.52,
      glazeColor: [30, 110, 102],
      glazeAlpha: 0.08,
      shadowAlpha: 0.34,
      rippleLight: [225, 250, 246],
      waterOverlayAlpha: 0.58
    },
    dusk: {
      waterTop: [74, 42, 34],
      waterMid: [34, 24, 38],
      waterDeep: [12, 10, 20],
      caustic: [255, 182, 96],
      causticAlpha: 0.15,
      vignette: [10, 6, 14],
      vignetteAlpha: 0.48,
      reflectionPos: [0.78, 0.24],
      reflectionColor: [255, 168, 72],
      reflectionAlpha: 0.28,
      reflectionRadius: 0.50,
      glazeColor: [218, 114, 44],
      glazeAlpha: 0.12,
      shadowAlpha: 0.38,
      rippleLight: [255, 214, 162],
      waterOverlayAlpha: 0.68
    },
    moon: {
      waterTop: [14, 30, 52],
      waterMid: [7, 16, 30],
      waterDeep: [2, 6, 13],
      caustic: [165, 208, 255],
      causticAlpha: 0.12,
      vignette: [1, 4, 10],
      vignetteAlpha: 0.58,
      reflectionPos: [0.72, 0.26],
      reflectionColor: [195, 224, 255],
      reflectionAlpha: 0.24,
      reflectionRadius: 0.42,
      glazeColor: [24, 48, 92],
      glazeAlpha: 0.14,
      shadowAlpha: 0.44,
      rippleLight: [204, 230, 255],
      waterOverlayAlpha: 0.78
    }
  };

  function cloneTheme(t) {
    return {
      waterTop: [...t.waterTop],
      waterMid: [...t.waterMid],
      waterDeep: [...t.waterDeep],
      caustic: [...t.caustic],
      causticAlpha: t.causticAlpha,
      vignette: [...t.vignette],
      vignetteAlpha: t.vignetteAlpha,
      reflectionPos: [...t.reflectionPos],
      reflectionColor: [...t.reflectionColor],
      reflectionAlpha: t.reflectionAlpha,
      reflectionRadius: t.reflectionRadius,
      glazeColor: [...t.glazeColor],
      glazeAlpha: t.glazeAlpha,
      shadowAlpha: t.shadowAlpha,
      rippleLight: [...t.rippleLight],
      waterOverlayAlpha: t.waterOverlayAlpha
    };
  }

  /* -----------------------------------------------------------------------
     3. CANVAS & STATE SETUP
     ----------------------------------------------------------------------- */
  const canvas = document.getElementById("pond-canvas");
  const ctx = canvas.getContext("2d", { alpha: false });

  const floorCanvas = document.createElement("canvas");
  const floorCtx = floorCanvas.getContext("2d");

  let width = window.innerWidth;
  let height = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  const state = {
    paused: false,
    time: 0,
    targetThemeKey: "jade",
    currentTheme: cloneTheme(THEMES.jade),
    koiCount: 9,
    showLilies: true,
    showPetals: true,
    showRippleTrails: true
  };

  const pointer = {
    x: -999,
    y: -999,
    vx: 0,
    vy: 0,
    speed: 0,
    active: false,
    stillTime: 0,
    lastRippleX: -999,
    lastRippleY: -999,
    lastRippleTime: 0
  };

  let koiList = [];
  let ripples = [];
  let pellets = [];
  let lilyPads = [];
  let petals = [];
  let causticBlobs = [];

  /* -----------------------------------------------------------------------
     4. OFFSCREEN PROCEDURAL RIVER-STONE POND FLOOR
     ----------------------------------------------------------------------- */
  function buildPondFloor() {
    floorCanvas.width = Math.max(1, Math.floor(width * dpr));
    floorCanvas.height = Math.max(1, Math.floor(height * dpr));
    floorCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const baseGrad = floorCtx.createRadialGradient(
      width * 0.45, height * 0.45, 20,
      width * 0.5, height * 0.5, Math.hypot(width, height) * 0.65
    );
    baseGrad.addColorStop(0, "#122a2e");
    baseGrad.addColorStop(0.55, "#0b1c20");
    baseGrad.addColorStop(1, "#050f13");
    floorCtx.fillStyle = baseGrad;
    floorCtx.fillRect(0, 0, width, height);

    const area = width * height;
    const densityScale = clamp(area / (1280 * 800), 0.45, 1.8);

    function drawPebble(cx, cy, rx, ry, rot, tone, alpha) {
      floorCtx.save();
      floorCtx.translate(cx, cy);
      floorCtx.rotate(rot);

      const pts = [];
      const count = 8;
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * TAU;
        const jitter = 0.86 + Math.random() * 0.28;
        pts.push({
          x: Math.cos(ang) * rx * jitter,
          y: Math.sin(ang) * ry * jitter
        });
      }

      const traceOrganicShape = () => {
        floorCtx.beginPath();
        const last = pts[count - 1];
        const first = pts[0];
        floorCtx.moveTo((last.x + first.x) * 0.5, (last.y + first.y) * 0.5);
        for (let i = 0; i < count; i++) {
          const curr = pts[i];
          const next = pts[(i + 1) % count];
          floorCtx.quadraticCurveTo(
            curr.x, curr.y,
            (curr.x + next.x) * 0.5, (curr.y + next.y) * 0.5
          );
        }
        floorCtx.closePath();
      };

      floorCtx.save();
      floorCtx.translate(rx * 0.14, ry * 0.18);
      traceOrganicShape();
      floorCtx.fillStyle = `rgba(2, 8, 10, ${alpha * 0.55})`;
      floorCtx.fill();
      floorCtx.restore();

      traceOrganicShape();
      const g = floorCtx.createLinearGradient(-rx * 0.7, -ry * 0.7, rx * 0.8, ry * 0.8);
      const r = tone[0], gr = tone[1], b = tone[2];
      g.addColorStop(0, `rgba(${Math.min(255, r + 20)}, ${Math.min(255, gr + 22)}, ${Math.min(255, b + 20)}, ${alpha})`);
      g.addColorStop(0.55, `rgba(${r}, ${gr}, ${b}, ${alpha})`);
      g.addColorStop(1, `rgba(${Math.max(0, r - 18)}, ${Math.max(0, gr - 18)}, ${Math.max(0, b - 16)}, ${alpha})`);
      floorCtx.fillStyle = g;
      floorCtx.fill();

      floorCtx.strokeStyle = `rgba(170, 210, 205, ${alpha * 0.08})`;
      floorCtx.lineWidth = 0.8;
      floorCtx.stroke();

      floorCtx.restore();
    }

    const stoneTones = [
      [26, 42, 44],
      [32, 48, 48],
      [38, 46, 44],
      [24, 36, 40],
      [44, 52, 47],
      [30, 44, 39],
      [50, 50, 44]
    ];

    const largeCount = Math.floor(42 * densityScale);
    for (let i = 0; i < largeCount; i++) {
      const rx = rand(34, 78);
      const ry = rx * rand(0.62, 0.92);
      const tone = stoneTones[randInt(0, stoneTones.length - 1)];
      drawPebble(rand(-40, width + 40), rand(-40, height + 40), rx, ry, rand(0, TAU), tone, rand(0.5, 0.78));
    }

    const medCount = Math.floor(150 * densityScale);
    for (let i = 0; i < medCount; i++) {
      const rx = rand(14, 34);
      const ry = rx * rand(0.58, 0.95);
      const tone = stoneTones[randInt(0, stoneTones.length - 1)];
      drawPebble(rand(-20, width + 20), rand(-20, height + 20), rx, ry, rand(0, TAU), tone, rand(0.45, 0.75));
    }

    const smallCount = Math.floor(280 * densityScale);
    for (let i = 0; i < smallCount; i++) {
      const rx = rand(4, 12);
      const ry = rx * rand(0.6, 1.0);
      const tone = stoneTones[randInt(0, stoneTones.length - 1)];
      drawPebble(rand(0, width), rand(0, height), rx, ry, rand(0, TAU), tone, rand(0.32, 0.58));
    }

    const mossCount = Math.floor(12 * densityScale);
    for (let i = 0; i < mossCount; i++) {
      const mx = rand(0, width);
      const my = rand(0, height);
      const mr = rand(40, 110);
      const mg = floorCtx.createRadialGradient(mx, my, 4, mx, my, mr);
      mg.addColorStop(0, "rgba(24, 52, 42, 0.24)");
      mg.addColorStop(1, "rgba(24, 52, 42, 0)");
      floorCtx.fillStyle = mg;
      floorCtx.beginPath();
      floorCtx.arc(mx, my, mr, 0, TAU);
      floorCtx.fill();
    }
  }

  /* -----------------------------------------------------------------------
     5. CAUSTICS (Soft animated dappled light beneath water surface)
     ----------------------------------------------------------------------- */
  function initCaustics() {
    causticBlobs = [];
    const count = 14;
    for (let i = 0; i < count; i++) {
      causticBlobs.push({
        x: rand(0, width),
        y: rand(0, height),
        rx: rand(110, 260),
        ry: rand(70, 170),
        angle: rand(0, TAU),
        vx: rand(-10, 10),
        vy: rand(-7, 7),
        phase: rand(0, TAU),
        speed: rand(0.25, 0.55)
      });
    }
  }

  function updateAndDrawCaustics(dt) {
    const theme = state.currentTheme;
    ctx.save();
    ctx.globalCompositeOperation = "screen";

    for (let i = 0; i < causticBlobs.length; i++) {
      const c = causticBlobs[i];
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.phase += c.speed * dt;
      c.angle += 0.04 * dt;

      const pad = c.rx + 40;
      if (c.x < -pad) c.x = width + pad;
      if (c.x > width + pad) c.x = -pad;
      if (c.y < -pad) c.y = height + pad;
      if (c.y > height + pad) c.y = -pad;

      const pulse = 0.65 + 0.35 * Math.sin(c.phase);
      const alpha = theme.causticAlpha * pulse;

      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.angle);
      ctx.scale(1, c.ry / c.rx);

      const grad = ctx.createRadialGradient(0, 0, c.rx * 0.05, 0, 0, c.rx);
      grad.addColorStop(0, rgbStr(theme.caustic, alpha));
      grad.addColorStop(0.55, rgbStr(theme.caustic, alpha * 0.42));
      grad.addColorStop(1, rgbStr(theme.caustic, 0));

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, c.rx, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    const lx = width * theme.reflectionPos[0];
    const ly = height * theme.reflectionPos[1];
    const lr = Math.min(width, height) * theme.reflectionRadius;
    const pulse = 0.90 + 0.10 * Math.sin(state.time * 1.15);
    const lGrad = ctx.createRadialGradient(lx, ly, 6, lx, ly, lr);
    lGrad.addColorStop(0, rgbStr(theme.reflectionColor, theme.reflectionAlpha * pulse));
    lGrad.addColorStop(0.45, rgbStr(theme.reflectionColor, theme.reflectionAlpha * 0.42 * pulse));
    lGrad.addColorStop(1, rgbStr(theme.reflectionColor, 0));
    ctx.fillStyle = lGrad;
    ctx.beginPath();
    ctx.arc(lx, ly, lr, 0, TAU);
    ctx.fill();

    if (theme.reflectionAlpha > 0.16) {
      const bandAlpha = (theme.reflectionAlpha - 0.12) * 0.45;
      for (let b = 0; b < 5; b++) {
        const by = ly - 24 + b * 18 + Math.sin(state.time * 1.4 + b * 1.7) * 4;
        const bw = (38 - b * 4) + Math.sin(state.time * 1.9 + b) * 10;
        const bx = lx + Math.cos(state.time * 0.9 + b * 2.1) * 12;
        ctx.fillStyle = rgbStr(theme.reflectionColor, bandAlpha * (1 - b * 0.14));
        ctx.beginPath();
        ctx.ellipse(bx, by, Math.max(10, bw), 3.2, 0, 0, TAU);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  function drawLotusBlossom(size, tone, rot) {
    ctx.save();
    ctx.rotate(rot);

    const outerColor = tone === "pink" ? "#e9b6c4" : "#efe8db";
    const innerColor = tone === "pink" ? "#f9e3e8" : "#fbf8f1";

    ctx.beginPath();
    ctx.arc(2, 2.5, size * 0.92, 0, TAU);
    ctx.fillStyle = "rgba(8, 22, 16, 0.34)";
    ctx.fill();

    for (let i = 0; i < 8; i++) {
      ctx.save();
      ctx.rotate((i / 8) * TAU);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(size * 0.48, -size * 0.34, size, 0);
      ctx.quadraticCurveTo(size * 0.48, size * 0.34, 0, 0);
      ctx.fillStyle = outerColor;
      ctx.fill();
      ctx.strokeStyle = "rgba(180, 120, 135, 0.22)";
      ctx.lineWidth = 0.6;
      ctx.stroke();
      ctx.restore();
    }

    for (let i = 0; i < 8; i++) {
      ctx.save();
      ctx.rotate(((i + 0.5) / 8) * TAU);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(size * 0.36, -size * 0.25, size * 0.72, 0);
      ctx.quadraticCurveTo(size * 0.36, size * 0.25, 0, 0);
      ctx.fillStyle = innerColor;
      ctx.fill();
      ctx.restore();
    }

    const cg = ctx.createRadialGradient(0, 0, 0.5, 0, 0, size * 0.26);
    cg.addColorStop(0, "#f5d76e");
    cg.addColorStop(1, "#c88d2c");
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.24, 0, TAU);
    ctx.fillStyle = cg;
    ctx.fill();

    ctx.restore();
  }

  /* -----------------------------------------------------------------------
     6. EXPANDING WATER RIPPLES & FLOATING FOOD PELLETS
     ----------------------------------------------------------------------- */
  function spawnRipple(x, y, maxRadius = 60, alpha = 0.4, rings = 2) {
    for (let r = 0; r < rings; r++) {
      ripples.push({
        x,
        y,
        radius: 3 + r * 5,
        maxRadius: maxRadius + r * 14,
        speed: rand(26, 38) + (maxRadius / 80) * 14,
        alpha: alpha * (1 - r * 0.28),
        lineWidth: r === 0 ? 1.35 : 0.9,
        delay: r * 0.12
      });
    }
    if (ripples.length > 90) {
      ripples.splice(0, ripples.length - 90);
    }
  }

  function updateAndDrawRipples(dt) {
    const light = state.currentTheme.rippleLight;
    ctx.save();
    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i];
      if (r.delay > 0) {
        r.delay -= dt;
        continue;
      }
      r.radius += r.speed * dt;
      r.speed *= Math.pow(0.52, dt);
      const progress = r.radius / r.maxRadius;
      if (progress >= 1) {
        ripples.splice(i, 1);
        continue;
      }

      const fade = Math.pow(1 - progress, 1.55) * r.alpha;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, TAU);
      ctx.strokeStyle = rgbStr(light, fade);
      ctx.lineWidth = Math.max(0.45, r.lineWidth * (1 - progress * 0.55));
      ctx.stroke();
    }
    ctx.restore();
  }

  function spawnPellet(x, y) {
    pellets.push({
      x,
      y,
      vx: rand(-5, 5),
      vy: rand(-5, 5),
      radius: rand(2.6, 3.6),
      age: 0,
      bobPhase: rand(0, TAU)
    });
    spawnRipple(x, y, 52, 0.48, 2);
    if (pellets.length > 36) {
      pellets.shift();
    }
  }

  function dropPelletHandful(cx, cy) {
    const count = randInt(5, 7);
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * TAU + rand(-0.35, 0.35);
      const dist = rand(18, 68);
      const px = clamp(cx + Math.cos(ang) * dist, 24, width - 24);
      const py = clamp(cy + Math.sin(ang) * dist, 24, height - 24);
      spawnPellet(px, py);
    }
  }

  function updateAndDrawPellets(dt) {
    for (let i = pellets.length - 1; i >= 0; i--) {
      const p = pellets[i];
      p.age += dt;
      p.bobPhase += dt * 3.2;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.pow(0.18, dt);
      p.vy *= Math.pow(0.18, dt);

      if (p.age > 35) {
        pellets.splice(i, 1);
        continue;
      }

      const bob = 1 + Math.sin(p.bobPhase) * 0.1;
      const r = p.radius * bob;

      ctx.beginPath();
      ctx.arc(p.x + 2, p.y + 3, r * 1.05, 0, TAU);
      ctx.fillStyle = "rgba(2, 10, 12, 0.38)";
      ctx.fill();

      const g = ctx.createRadialGradient(p.x - r * 0.3, p.y - r * 0.3, 0.4, p.x, p.y, r);
      g.addColorStop(0, "#e6c387");
      g.addColorStop(0.65, "#b78344");
      g.addColorStop(1, "#704920");
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, TAU);
      ctx.fillStyle = g;
      ctx.fill();
    }
  }

  /* -----------------------------------------------------------------------
     7. PROCEDURAL KOI FISH (12-Segment Clean IK Spine + S-Wave Undulation)
     ----------------------------------------------------------------------- */
  const KOI_VARIETIES = [
    "kohaku",
    "sanke",
    "showa",
    "yamabuki"
  ];

  function koiWidthProfile(t) {
    if (t < 0.26) {
      const u = t / 0.26;
      return 0.42 + 0.58 * Math.sin(u * Math.PI * 0.5);
    }
    const u = (t - 0.26) / 0.74;
    return 0.20 + 0.80 * Math.pow(1 - u, 1.42);
  }

  class Koi {
    constructor(x, y) {
      this.segCount = 12;
      this.scale = rand(0.78, 1.16);
      this.segLen = 9.0 * this.scale;
      this.maxHalfWidth = 14.5 * this.scale;
      this.depth = rand(0.68, 1.0);

      this.angle = rand(0, TAU);
      this.baseSpeed = rand(66, 94) * (0.92 + (1.15 - this.scale) * 0.22);
      this.speed = this.baseSpeed;
      this.swimPhase = rand(0, TAU);
      this.waveAmp = 1.0;

      this.wanderPhaseA = rand(0, TAU);
      this.wanderPhaseB = rand(0, TAU);
      this.wanderRateA = rand(0.45, 0.95);
      this.wanderRateB = rand(0.22, 0.55);

      this.glideTimer = rand(1.2, 3.4);
      this.isGliding = Math.random() < 0.3;
      this.startleTimer = 0;
      this.tailRippleCooldown = rand(0.6, 1.8);

      this.waypoint = this.pickWaypoint(x, y);
      this.waypointTimer = rand(3.5, 8.0);

      this.spine = [];
      this.renderSpine = [];
      for (let i = 0; i < this.segCount; i++) {
        const sx = x - Math.cos(this.angle) * i * this.segLen;
        const sy = y - Math.sin(this.angle) * i * this.segLen;
        this.spine.push({ x: sx, y: sy, angle: this.angle });
        this.renderSpine.push({ x: sx, y: sy, angle: this.angle });
      }

      this.variety = KOI_VARIETIES[randInt(0, KOI_VARIETIES.length - 1)];
      this.initPattern();
    }

    pickWaypoint(fromX, fromY) {
      const pad = clamp(Math.min(width, height) * 0.08, 45, 100);
      const minW = Math.max(pad + 10, width - pad);
      const minH = Math.max(pad + 10, height - pad);
      const minDist = Math.min(width, height) * 0.28;

      let bestX = rand(pad, minW);
      let bestY = rand(pad, minH);
      let bestScore = -Infinity;

      for (let tries = 0; tries < 10; tries++) {
        const cx = rand(pad, minW);
        const cy = rand(pad, minH);
        const distFromSelf = Math.hypot(cx - fromX, cy - fromY);
        if (distFromSelf < minDist && tries < 6) continue;

        let nearestOther = Infinity;
        for (let i = 0; i < koiList.length; i++) {
          const other = koiList[i];
          if (other === this) continue;
          const oh = other.spine[0];
          const d = Math.hypot(cx - oh.x, cy - oh.y);
          if (d < nearestOther) nearestOther = d;
          if (other.waypoint) {
            const dw = Math.hypot(cx - other.waypoint.x, cy - other.waypoint.y);
            if (dw < nearestOther) nearestOther = dw;
          }
        }

        const openBonus = nearestOther === Infinity ? 180 : Math.min(nearestOther, 260);
        const score = openBonus + rand(0, 140);
        if (score > bestScore) {
          bestScore = score;
          bestX = cx;
          bestY = cy;
        }
      }
      return { x: bestX, y: bestY };
    }

    initPattern() {
      this.patches = [];
      const addOrganicBlob = (t, side, rx, ry, color) => {
        this.patches.push({ t, side, rx, ry, rot: rand(-0.35, 0.35), color });
        if (Math.random() > 0.35) {
          this.patches.push({
            t: clamp(t + rand(-0.07, 0.07), 0.06, 0.84),
            side: clamp(side + rand(-0.22, 0.22), -0.5, 0.5),
            rx: rx * rand(0.55, 0.82),
            ry: ry * rand(0.55, 0.82),
            rot: rand(-0.5, 0.5),
            color
          });
        }
      };

      if (this.variety === "kohaku") {
        this.baseColor = "#f5f2eb";
        this.finColor = "rgba(246, 243, 236, 0.56)";
        this.finTint = "rgba(222, 72, 38, 0.16)";
        const count = randInt(2, 4);
        for (let i = 0; i < count; i++) {
          const t = lerp(0.12, 0.72, i / Math.max(1, count - 1)) + rand(-0.06, 0.06);
          addOrganicBlob(
            clamp(t, 0.08, 0.78),
            rand(-0.28, 0.28),
            rand(13, 21) * this.scale,
            rand(9, 14) * this.scale,
            Math.random() > 0.35 ? "#d93d20" : "#c73118"
          );
        }
      } else if (this.variety === "sanke") {
        this.baseColor = "#f4f1ea";
        this.finColor = "rgba(244, 241, 234, 0.54)";
        this.finTint = "rgba(212, 60, 32, 0.14)";
        const redCount = randInt(2, 3);
        for (let i = 0; i < redCount; i++) {
          const t = lerp(0.14, 0.70, i / Math.max(1, redCount - 1)) + rand(-0.07, 0.07);
          addOrganicBlob(
            clamp(t, 0.09, 0.76),
            rand(-0.26, 0.26),
            rand(12, 19) * this.scale,
            rand(8.5, 13.5) * this.scale,
            "#d63c20"
          );
        }
        const blackCount = randInt(3, 5);
        for (let i = 0; i < blackCount; i++) {
          this.patches.push({
            t: rand(0.16, 0.78),
            side: rand(-0.45, 0.45),
            rx: rand(4.5, 8.2) * this.scale,
            ry: rand(3.5, 6.2) * this.scale,
            rot: rand(-0.6, 0.6),
            color: "#1c1f24"
          });
        }
      } else if (this.variety === "showa") {
        this.baseColor = "#21252b";
        this.finColor = "rgba(236, 234, 228, 0.46)";
        this.finTint = "rgba(26, 30, 36, 0.32)";
        const whiteCount = randInt(2, 3);
        for (let i = 0; i < whiteCount; i++) {
          addOrganicBlob(
            rand(0.08, 0.74),
            rand(-0.28, 0.28),
            rand(12, 19) * this.scale,
            rand(9, 14) * this.scale,
            "#f1eee6"
          );
        }
        const redCount = randInt(2, 3);
        for (let i = 0; i < redCount; i++) {
          addOrganicBlob(
            rand(0.14, 0.72),
            rand(-0.30, 0.30),
            rand(10, 17) * this.scale,
            rand(8.5, 13) * this.scale,
            "#d43b1e"
          );
        }
      } else {
        this.baseColor = "#f0c24b";
        this.finColor = "rgba(248, 218, 128, 0.56)";
        this.finTint = "rgba(222, 160, 42, 0.20)";
        const goldCount = randInt(2, 3);
        for (let i = 0; i < goldCount; i++) {
          this.patches.push({
            t: rand(0.14, 0.72),
            side: rand(-0.18, 0.18),
            rx: rand(14, 24) * this.scale,
            ry: rand(8, 12) * this.scale,
            rot: rand(-0.25, 0.25),
            color: Math.random() > 0.5 ? "rgba(255, 236, 158, 0.42)" : "rgba(206, 138, 24, 0.26)"
          });
        }
      }
    }

    update(dt) {
      const head = this.spine[0];
      this.startleTimer = Math.max(0, this.startleTimer - dt);
      this.tailRippleCooldown -= dt;

      this.glideTimer -= dt;
      if (this.glideTimer <= 0) {
        this.isGliding = !this.isGliding;
        this.glideTimer = this.isGliding ? rand(1.1, 2.4) : rand(1.8, 3.8);
      }

      this.wanderPhaseA += this.wanderRateA * dt;
      this.wanderPhaseB += this.wanderRateB * dt;

      this.waypointTimer -= dt;
      const wpDx = this.waypoint.x - head.x;
      const wpDy = this.waypoint.y - head.y;
      const wpDist = Math.hypot(wpDx, wpDy);
      if (wpDist < 95 || this.waypointTimer <= 0) {
        this.waypoint = this.pickWaypoint(head.x, head.y);
        this.waypointTimer = rand(3.5, 8.5);
      }

      const baseDirX = wpDist > 1 ? wpDx / wpDist : Math.cos(this.angle);
      const baseDirY = wpDist > 1 ? wpDy / wpDist : Math.sin(this.angle);
      const wanderWave =
        Math.sin(this.wanderPhaseA) * 0.55 +
        Math.cos(this.wanderPhaseB * 1.37) * 0.35;

      let steerX = baseDirX - baseDirY * wanderWave;
      let steerY = baseDirY + baseDirX * wanderWave;
      let desiredSpeed = this.isGliding ? this.baseSpeed * 0.78 : this.baseSpeed * 1.22;
      let targetWaveAmp = this.isGliding ? 0.48 : 1.05;

      for (let i = 0; i < koiList.length; i++) {
        const other = koiList[i];
        if (other === this) continue;
        const oh = other.spine[0];
        const dx = head.x - oh.x;
        const dy = head.y - oh.y;
        const distSq = dx * dx + dy * dy;
        const minSep = 128 * ((this.scale + other.scale) * 0.5);
        if (distSq > 0.01 && distSq < minSep * minSep) {
          const dist = Math.sqrt(distSq);
          const tSep = (minSep - dist) / minSep;
          const push = (tSep * tSep * 3.2) + (tSep * 0.85);
          steerX += (dx / dist) * push;
          steerY += (dy / dist) * push;

          if (dist < minSep * 0.48 && this.waypointTimer > 1.2) {
            this.waypoint = this.pickWaypoint(oh.x, oh.y);
            this.waypointTimer = rand(3.0, 6.5);
          }
        }
      }

      let nearestPellet = null;
      let nearestPelletDist = 310;
      let nearestPelletIdx = -1;
      for (let i = 0; i < pellets.length; i++) {
        const p = pellets[i];
        const d = Math.hypot(p.x - head.x, p.y - head.y);
        if (d < nearestPelletDist) {
          nearestPelletDist = d;
          nearestPellet = p;
          nearestPelletIdx = i;
        }
      }

      if (nearestPellet && this.startleTimer <= 0) {
        const dx = nearestPellet.x - head.x;
        const dy = nearestPellet.y - head.y;
        const d = Math.max(1, nearestPelletDist);
        steerX = (dx / d) * 2.6 + steerX * 0.25;
        steerY = (dy / d) * 2.6 + steerY * 0.25;
        desiredSpeed = this.baseSpeed * (d > 65 ? 2.05 : 1.45);
        targetWaveAmp = 1.35;

        if (d < 17 * this.scale) {
          pellets.splice(nearestPelletIdx, 1);
          spawnRipple(nearestPellet.x, nearestPellet.y, 48, 0.65, 2);
          this.waypoint = this.pickWaypoint(head.x, head.y);
          this.isGliding = false;
          this.glideTimer = rand(1.8, 3.2);
        }
      }

      if (pointer.active) {
        const dx = head.x - pointer.x;
        const dy = head.y - pointer.y;
        const dist = Math.hypot(dx, dy);

        if (pointer.speed > 430 && dist < 145) {
          const away = (1 - dist / 145) * 4.0;
          steerX += (dx / Math.max(1, dist)) * away;
          steerY += (dy / Math.max(1, dist)) * away;
          desiredSpeed = this.baseSpeed * 2.6;
          targetWaveAmp = 1.55;
          if (this.startleTimer <= 0) {
            const tail = this.renderSpine[this.segCount - 1];
            spawnRipple(tail.x, tail.y, 58, 0.6, 2);
            this.waypoint = this.pickWaypoint(pointer.x, pointer.y);
          }
          this.startleTimer = 0.9;
        } else if (pointer.stillTime > 0.8 && dist < 240 && dist > 48 && !nearestPellet && this.startleTimer <= 0) {
          const pull = (1 - dist / 240) * 0.65;
          steerX -= (dx / dist) * pull;
          steerY -= (dy / dist) * pull;
          desiredSpeed = this.baseSpeed * 0.92;
        }
      }

      const margin = Math.min(110, Math.min(width, height) * 0.16);
      if (head.x < margin) steerX += Math.pow((margin - head.x) / margin, 1.5) * 2.8;
      if (head.x > width - margin) steerX -= Math.pow((head.x - (width - margin)) / margin, 1.5) * 2.8;
      if (head.y < margin) steerY += Math.pow((margin - head.y) / margin, 1.5) * 2.8;
      if (head.y > height - margin) steerY -= Math.pow((head.y - (height - margin)) / margin, 1.5) * 2.8;

      const targetAngle = Math.atan2(steerY, steerX);
      const angleDiff = normalizeAngle(targetAngle - this.angle);
      const maxTurnRate = (this.startleTimer > 0) ? 3.8 : (nearestPellet ? 3.0 : 1.75);
      this.angle = normalizeAngle(this.angle + clamp(angleDiff, -maxTurnRate * dt, maxTurnRate * dt));

      this.speed = lerp(this.speed, desiredSpeed, Math.min(1, dt * 3.0));
      this.waveAmp = lerp(this.waveAmp, targetWaveAmp, Math.min(1, dt * 3.4));

      const speedRatio = this.speed / this.baseSpeed;
      const waveFreq = 3.8 + speedRatio * 4.2;
      this.swimPhase += waveFreq * dt;

      const headYaw = Math.sin(this.swimPhase) * 0.035 * this.waveAmp;
      const moveAngle = this.angle + headYaw;
      head.x += Math.cos(moveAngle) * this.speed * dt;
      head.y += Math.sin(moveAngle) * this.speed * dt;
      head.angle = moveAngle;

      head.x = clamp(head.x, -40, width + 40);
      head.y = clamp(head.y, -40, height + 40);

      for (let i = 1; i < this.segCount; i++) {
        const prev = this.spine[i - 1];
        const curr = this.spine[i];

        let segAngle = Math.atan2(prev.y - curr.y, prev.x - curr.x);
        const relDiff = normalizeAngle(segAngle - prev.angle);
        const maxBend = 0.21;
        if (Math.abs(relDiff) > maxBend) {
          segAngle = prev.angle + Math.sign(relDiff) * maxBend;
        }

        curr.x = prev.x - Math.cos(segAngle) * this.segLen;
        curr.y = prev.y - Math.sin(segAngle) * this.segLen;
        curr.angle = segAngle;
      }

      const maxLateralSwing = 8.2 * this.scale * this.waveAmp;
      for (let i = 0; i < this.segCount; i++) {
        const s = this.spine[i];
        const t = i / (this.segCount - 1);
        const envelope = Math.pow(t, 1.75);
        const lateral = Math.sin(this.swimPhase - t * Math.PI * 1.7) * maxLateralSwing * envelope;
        const nx = -Math.sin(s.angle);
        const ny = Math.cos(s.angle);
        this.renderSpine[i].x = s.x + nx * lateral;
        this.renderSpine[i].y = s.y + ny * lateral;
      }

      for (let i = 0; i < this.segCount; i++) {
        if (i === 0) {
          this.renderSpine[0].angle = Math.atan2(
            this.renderSpine[0].y - this.renderSpine[1].y,
            this.renderSpine[0].x - this.renderSpine[1].x
          );
        } else if (i === this.segCount - 1) {
          this.renderSpine[i].angle = Math.atan2(
            this.renderSpine[i - 1].y - this.renderSpine[i].y,
            this.renderSpine[i - 1].x - this.renderSpine[i].x
          );
        } else {
          this.renderSpine[i].angle = Math.atan2(
            this.renderSpine[i - 1].y - this.renderSpine[i + 1].y,
            this.renderSpine[i - 1].x - this.renderSpine[i + 1].x
          );
        }
      }

      if (this.tailRippleCooldown <= 0 && (speedRatio > 1.35 || Math.random() < 0.12)) {
        const tail = this.renderSpine[this.segCount - 1];
        spawnRipple(
          tail.x,
          tail.y,
          speedRatio > 1.35 ? rand(36, 54) : rand(22, 34),
          speedRatio > 1.35 ? 0.34 : 0.14,
          1
        );
        this.tailRippleCooldown = speedRatio > 1.35 ? rand(0.32, 0.55) : rand(1.8, 3.6);
      }
    }

    computeBodyContour() {
      const left = new Array(this.segCount);
      const right = new Array(this.segCount);
      for (let i = 0; i < this.segCount; i++) {
        const seg = this.renderSpine[i];
        const t = i / (this.segCount - 1);
        const w = koiWidthProfile(t) * this.maxHalfWidth;
        const nx = -Math.sin(seg.angle);
        const ny = Math.cos(seg.angle);
        left[i] = { x: seg.x + nx * w, y: seg.y + ny * w };
        right[i] = { x: seg.x - nx * w, y: seg.y - ny * w };
      }
      return { left, right };
    }

    traceBodyPath(ctx, left, right) {
      const head = this.renderSpine[0];
      const cosH = Math.cos(head.angle);
      const sinH = Math.sin(head.angle);
      const nxH = -sinH;
      const nyH = cosH;

      const snoutLen = this.segLen * 0.92;
      const snoutX = head.x + cosH * snoutLen;
      const snoutY = head.y + sinH * snoutLen;
      const cheekW = koiWidthProfile(0) * this.maxHalfWidth;

      const tail = this.renderSpine[this.segCount - 1];
      const tailTipX = tail.x - Math.cos(tail.angle) * (this.segLen * 0.45);
      const tailTipY = tail.y - Math.sin(tail.angle) * (this.segLen * 0.45);

      ctx.beginPath();
      ctx.moveTo(snoutX, snoutY);

      ctx.bezierCurveTo(
        snoutX - nxH * cheekW * 0.62,
        snoutY - nyH * cheekW * 0.62,
        right[0].x + cosH * snoutLen * 0.55,
        right[0].y + sinH * snoutLen * 0.55,
        right[0].x,
        right[0].y
      );

      for (let i = 0; i < this.segCount - 1; i++) {
        const curr = right[i];
        const next = right[i + 1];
        ctx.quadraticCurveTo(curr.x, curr.y, (curr.x + next.x) * 0.5, (curr.y + next.y) * 0.5);
      }

      const lastR = right[this.segCount - 1];
      const lastL = left[this.segCount - 1];
      ctx.quadraticCurveTo(lastR.x, lastR.y, tailTipX, tailTipY);
      ctx.quadraticCurveTo(
        lastL.x, lastL.y,
        (lastL.x + left[this.segCount - 2].x) * 0.5,
        (lastL.y + left[this.segCount - 2].y) * 0.5
      );

      for (let i = this.segCount - 2; i >= 1; i--) {
        const curr = left[i];
        const next = left[i - 1];
        ctx.quadraticCurveTo(curr.x, curr.y, (curr.x + next.x) * 0.5, (curr.y + next.y) * 0.5);
      }

      ctx.bezierCurveTo(
        left[0].x + cosH * snoutLen * 0.55,
        left[0].y + sinH * snoutLen * 0.55,
        snoutX + nxH * cheekW * 0.62,
        snoutY + nyH * cheekW * 0.62,
        snoutX,
        snoutY
      );
      ctx.closePath();
    }

    drawSideFins(ctx, isShadow = false) {
      const speedRatio = clamp(this.speed / this.baseSpeed, 0.65, 2.2);
      const sweep = Math.sin(this.swimPhase - 0.8) * 0.16 * this.waveAmp;

      const finConfigs = [
        { idx: 2, len: 25 * this.scale, wid: 16.5 * this.scale, baseAngle: 0.64 + (speedRatio - 1) * 0.18 },
        { idx: 6, len: 14.5 * this.scale, wid: 9.2 * this.scale, baseAngle: 0.78 }
      ];

      for (let f = 0; f < finConfigs.length; f++) {
        const cfg = finConfigs[f];
        const seg = this.renderSpine[cfg.idx];
        const bodyW = koiWidthProfile(cfg.idx / (this.segCount - 1)) * this.maxHalfWidth * 0.72;

        for (const side of [-1, 1]) {
          const nx = -Math.sin(seg.angle) * side;
          const ny = Math.cos(seg.angle) * side;
          const ox = seg.x + nx * bodyW;
          const oy = seg.y + ny * bodyW;

          ctx.save();
          ctx.translate(ox, oy);
          ctx.rotate(seg.angle + side * (Math.PI * 0.5 + cfg.baseAngle) + sweep * side);

          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.bezierCurveTo(
            cfg.len * 0.22, -cfg.wid * 0.58 * side,
            cfg.len * 0.82, -cfg.wid * 0.48 * side,
            cfg.len, 0
          );
          ctx.bezierCurveTo(
            cfg.len * 0.85, cfg.wid * 0.56 * side,
            cfg.len * 0.30, cfg.wid * 0.48 * side,
            -cfg.len * 0.08, cfg.wid * 0.16 * side
          );
          ctx.closePath();

          if (isShadow) {
            ctx.fill();
          } else {
            const grad = ctx.createLinearGradient(0, 0, cfg.len, 0);
            grad.addColorStop(0, this.finColor);
            grad.addColorStop(0.65, this.finTint);
            grad.addColorStop(1, "rgba(255, 255, 255, 0.06)");
            ctx.fillStyle = grad;
            ctx.fill();

            ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
            ctx.lineWidth = 0.6;
            ctx.beginPath();
            ctx.moveTo(1, 0);
            ctx.quadraticCurveTo(cfg.len * 0.45, -cfg.wid * 0.14 * side, cfg.len * 0.84, -cfg.wid * 0.12 * side);
            ctx.moveTo(1, 0);
            ctx.quadraticCurveTo(cfg.len * 0.45, cfg.wid * 0.12 * side, cfg.len * 0.80, cfg.wid * 0.18 * side);
            ctx.stroke();
          }
          ctx.restore();
        }
      }
    }

    drawCaudalFin(ctx, isShadow = false) {
      const tail = this.renderSpine[this.segCount - 1];
      const prev = this.renderSpine[this.segCount - 2];

      const speedRatio = clamp(this.speed / this.baseSpeed, 0.65, 2.2);
      const tailBend = normalizeAngle(tail.angle - prev.angle);
      const tailLen = (27 + speedRatio * 4.5) * this.scale;
      const fanSpread = (13.5 + speedRatio * 2.2) * this.scale;
      const flex = tailBend * 1.15 + Math.sin(this.swimPhase - Math.PI * 1.95) * 0.34 * this.waveAmp;

      ctx.save();
      ctx.translate(tail.x, tail.y);
      ctx.rotate(tail.angle + Math.PI);

      const tipX = tailLen;
      const tipY = flex * tailLen * 0.46;

      ctx.beginPath();
      ctx.moveTo(0, -2.6 * this.scale);
      ctx.bezierCurveTo(
        tailLen * 0.32, -fanSpread * 0.48 + tipY * 0.2,
        tailLen * 0.76, -fanSpread * 1.04 + tipY * 0.7,
        tipX, -fanSpread * 0.68 + tipY
      );
      ctx.quadraticCurveTo(
        tailLen * 0.72, tipY * 0.65,
        tipX, fanSpread * 0.68 + tipY
      );
      ctx.bezierCurveTo(
        tailLen * 0.76, fanSpread * 1.04 + tipY * 0.7,
        tailLen * 0.32, fanSpread * 0.48 + tipY * 0.2,
        0, 2.6 * this.scale
      );
      ctx.closePath();

      if (isShadow) {
        ctx.fill();
      } else {
        const grad = ctx.createLinearGradient(0, 0, tailLen, tipY);
        grad.addColorStop(0, this.finColor);
        grad.addColorStop(0.6, this.finTint);
        grad.addColorStop(1, "rgba(255, 255, 255, 0.05)");
        ctx.fillStyle = grad;
        ctx.fill();

        ctx.strokeStyle = "rgba(255, 255, 255, 0.13)";
        ctx.lineWidth = 0.65;
        for (let r = -2; r <= 2; r++) {
          ctx.beginPath();
          ctx.moveTo(1, r * 0.7 * this.scale);
          ctx.quadraticCurveTo(
            tailLen * 0.45, r * fanSpread * 0.17 + tipY * 0.35,
            tailLen * 0.86, r * fanSpread * 0.28 + tipY * 0.88
          );
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    drawDorsalFin(ctx) {
      ctx.save();
      ctx.beginPath();
      const startIdx = 3;
      const endIdx = 8;
      ctx.moveTo(this.renderSpine[startIdx].x, this.renderSpine[startIdx].y);

      for (let i = startIdx; i <= endIdx; i++) {
        const seg = this.renderSpine[i];
        const t = (i - startIdx) / (endIdx - startIdx);
        const ridgeH = Math.sin(t * Math.PI) * 4.6 * this.scale;
        const nx = -Math.sin(seg.angle);
        const ny = Math.cos(seg.angle);
        const sway = Math.sin(this.swimPhase - (i / (this.segCount - 1)) * Math.PI * 1.7 - 0.5) * ridgeH * this.waveAmp;
        ctx.lineTo(seg.x + nx * sway, seg.y + ny * sway);
      }

      for (let i = endIdx; i >= startIdx; i--) {
        ctx.lineTo(this.renderSpine[i].x, this.renderSpine[i].y);
      }
      ctx.closePath();

      ctx.fillStyle = "rgba(255, 255, 255, 0.24)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
      ctx.lineWidth = 0.75;
      ctx.stroke();
      ctx.restore();
    }

    drawShadow(ctx) {
      const contour = this.computeBodyContour();
      const offsetScale = 15 + (1 - this.depth) * 18;
      const ox = offsetScale * 0.82;
      const oy = offsetScale * 1.15;
      const baseAlpha = state.currentTheme.shadowAlpha * (0.75 + this.depth * 0.25);

      ctx.save();
      ctx.translate(ox, oy);
      ctx.fillStyle = `rgba(1, 7, 10, ${baseAlpha * 0.36})`;
      this.drawSideFins(ctx, true);
      this.drawCaudalFin(ctx, true);
      this.traceBodyPath(ctx, contour.left, contour.right);
      ctx.fill();
      ctx.lineWidth = 7 * this.scale;
      ctx.strokeStyle = `rgba(1, 7, 10, ${baseAlpha * 0.24})`;
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.translate(ox * 0.82, oy * 0.82);
      ctx.fillStyle = `rgba(1, 6, 9, ${baseAlpha * 0.50})`;
      this.traceBodyPath(ctx, contour.left, contour.right);
      ctx.fill();
      ctx.restore();
    }

    draw(ctx) {
      const contour = this.computeBodyContour();

      this.drawSideFins(ctx, false);
      this.drawCaudalFin(ctx, false);

      ctx.save();
      this.traceBodyPath(ctx, contour.left, contour.right);
      ctx.fillStyle = this.baseColor;
      ctx.fill();

      ctx.clip();

      for (let i = 0; i < this.patches.length; i++) {
        const p = this.patches[i];
        const fIdx = clamp(p.t * (this.segCount - 1), 0, this.segCount - 1);
        const idx = Math.floor(fIdx);
        const seg = this.renderSpine[idx];
        const bodyW = koiWidthProfile(p.t) * this.maxHalfWidth;
        const nx = -Math.sin(seg.angle);
        const ny = Math.cos(seg.angle);
        const px = seg.x + nx * p.side * bodyW;
        const py = seg.y + ny * p.side * bodyW;

        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(seg.angle + p.rot);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.rx, p.ry, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }

      const head = this.renderSpine[0];
      const mid = this.renderSpine[4];
      const tail = this.renderSpine[this.segCount - 1];
      const bodyGrad = ctx.createLinearGradient(head.x, head.y, tail.x, tail.y);
      bodyGrad.addColorStop(0, "rgba(255, 255, 255, 0.16)");
      bodyGrad.addColorStop(0.35, "rgba(255, 255, 255, 0.04)");
      bodyGrad.addColorStop(1, "rgba(0, 10, 16, 0.22)");
      ctx.fillStyle = bodyGrad;
      ctx.fillRect(mid.x - 160 * this.scale, mid.y - 160 * this.scale, 320 * this.scale, 320 * this.scale);

      this.traceBodyPath(ctx, contour.left, contour.right);
      ctx.strokeStyle = "rgba(4, 14, 18, 0.24)";
      ctx.lineWidth = 2.6 * this.scale;
      ctx.stroke();

      ctx.restore();

      this.drawDorsalFin(ctx);

      const eyeSeg = this.renderSpine[0];
      const eyeW = koiWidthProfile(0.05) * this.maxHalfWidth * 0.72;
      const enx = -Math.sin(eyeSeg.angle);
      const eny = Math.cos(eyeSeg.angle);
      const eyeR = 1.65 * this.scale;

      for (const side of [-1, 1]) {
        const ex = eyeSeg.x + enx * eyeW * side + Math.cos(eyeSeg.angle) * 2.6 * this.scale;
        const ey = eyeSeg.y + eny * eyeW * side + Math.sin(eyeSeg.angle) * 2.6 * this.scale;

        ctx.beginPath();
        ctx.arc(ex, ey, eyeR * 1.25, 0, TAU);
        ctx.fillStyle = "rgba(255, 245, 230, 0.28)";
        ctx.fill();

        ctx.beginPath();
        ctx.arc(ex, ey, eyeR, 0, TAU);
        ctx.fillStyle = "#111519";
        ctx.fill();

        ctx.beginPath();
        ctx.arc(ex - 0.45 * this.scale, ey - 0.45 * this.scale, eyeR * 0.34, 0, TAU);
        ctx.fillStyle = "rgba(255, 255, 255, 0.75)";
        ctx.fill();
      }
    }
  }

  /* -----------------------------------------------------------------------
     8. FLOATING LILY PADS & LOTUS BLOSSOMS
     ----------------------------------------------------------------------- */
  function initLilyPads() {
    lilyPads = [];
    const anchors = [
      { rx: 0.08, ry: 0.14, r: 54, lotus: "pink" },
      { rx: 0.14, ry: 0.06, r: 34, lotus: null },
      { rx: 0.04, ry: 0.28, r: 28, lotus: null },
      { rx: 0.90, ry: 0.14, r: 46, lotus: null },
      { rx: 0.94, ry: 0.76, r: 32, lotus: null },
      { rx: 0.87, ry: 0.86, r: 52, lotus: "cream" },
      { rx: 0.11, ry: 0.88, r: 42, lotus: null }
    ];

    const sizeScale = clamp(Math.min(width, height) / 760, 0.68, 1.15);
    for (let i = 0; i < anchors.length; i++) {
      const a = anchors[i];
      const hx = a.rx * width + rand(-16, 16);
      const hy = a.ry * height + rand(-16, 16);
      lilyPads.push({
        homeX: hx,
        homeY: hy,
        x: hx,
        y: hy,
        vx: 0,
        vy: 0,
        radius: a.r * sizeScale * rand(0.92, 1.08),
        angle: rand(0, TAU),
        notchAngle: rand(0.28, 0.42),
        bobPhase: rand(0, TAU),
        lotus: a.lotus,
        lotusRot: rand(0, TAU),
        toneShift: rand(-10, 12)
      });
    }
  }

  function updateAndDrawLilyPads(dt) {
    if (!state.showLilies) return;

    for (let i = 0; i < lilyPads.length; i++) {
      const pad = lilyPads[i];
      pad.bobPhase += dt * 0.75;

      const swayX = Math.sin(pad.bobPhase) * 4;
      const swayY = Math.cos(pad.bobPhase * 0.85) * 4;
      pad.vx += ((pad.homeX + swayX) - pad.x) * 0.45 * dt;
      pad.vy += ((pad.homeY + swayY) - pad.y) * 0.45 * dt;

      for (let k = 0; k < koiList.length; k++) {
        const kh = koiList[k].spine[0];
        const dx = pad.x - kh.x;
        const dy = pad.y - kh.y;
        const d = Math.hypot(dx, dy);
        const influence = pad.radius + 36;
        if (d > 1 && d < influence) {
          const push = ((influence - d) / influence) * 18 * dt;
          pad.vx += (dx / d) * push;
          pad.vy += (dy / d) * push;
        }
      }

      for (let r = 0; r < ripples.length; r++) {
        const rip = ripples[r];
        const dx = pad.x - rip.x;
        const dy = pad.y - rip.y;
        const d = Math.hypot(dx, dy);
        if (Math.abs(d - rip.radius) < 18 && d > 1) {
          pad.vx += (dx / d) * 6 * dt;
          pad.vy += (dy / d) * 6 * dt;
        }
      }

      pad.vx *= Math.pow(0.18, dt);
      pad.vy *= Math.pow(0.18, dt);
      pad.x += pad.vx * dt;
      pad.y += pad.vy * dt;
      pad.angle += Math.sin(pad.bobPhase * 0.6) * 0.015 * dt;

      const r = pad.radius;

      ctx.save();
      ctx.translate(pad.x + 6, pad.y + 8);
      ctx.rotate(pad.angle);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r * 1.02, pad.notchAngle * 0.5, TAU - pad.notchAngle * 0.5);
      ctx.closePath();
      ctx.fillStyle = "rgba(1, 8, 10, 0.36)";
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(pad.x, pad.y);
      ctx.rotate(pad.angle);

      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r, pad.notchAngle * 0.5, TAU - pad.notchAngle * 0.5);
      ctx.closePath();

      const g = ctx.createRadialGradient(-r * 0.18, -r * 0.18, r * 0.08, 0, 0, r);
      const s = pad.toneShift;
      g.addColorStop(0, `rgb(${Math.round(52 + s)}, ${Math.round(108 + s)}, ${Math.round(70 + s)})`);
      g.addColorStop(0.68, `rgb(${Math.round(33 + s)}, ${Math.round(78 + s)}, ${Math.round(50 + s)})`);
      g.addColorStop(1, `rgb(${Math.round(20 + s)}, ${Math.round(54 + s)}, ${Math.round(36 + s)})`);
      ctx.fillStyle = g;
      ctx.fill();

      ctx.strokeStyle = "rgba(130, 185, 138, 0.18)";
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.strokeStyle = "rgba(155, 205, 155, 0.14)";
      ctx.lineWidth = 0.8;
      const veinCount = 11;
      for (let v = 0; v < veinCount; v++) {
        const ang = lerp(pad.notchAngle * 0.72, TAU - pad.notchAngle * 0.72, v / (veinCount - 1));
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(ang) * r * 0.88, Math.sin(ang) * r * 0.88);
        ctx.stroke();
      }

      if (pad.lotus) {
        drawLotusBlossom(r * 0.44, pad.lotus, pad.lotusRot);
      }

      ctx.restore();
    }
  }

  /* -----------------------------------------------------------------------
     9. DRIFTING CHERRY BLOSSOM PETALS
     ----------------------------------------------------------------------- */
  function initPetals() {
    petals = [];
    const count = 14;
    for (let i = 0; i < count; i++) {
      petals.push({
        x: rand(0, width),
        y: rand(0, height),
        vx: rand(4, 11),
        vy: rand(2, 6),
        size: rand(4.5, 7.5),
        angle: rand(0, TAU),
        spin: rand(-0.35, 0.35),
        swayPhase: rand(0, TAU),
        tone: Math.random() > 0.45 ? "#f8dbe3" : "#fce9ee"
      });
    }
  }

  function updateAndDrawPetals(dt) {
    if (!state.showPetals) return;

    for (let i = 0; i < petals.length; i++) {
      const p = petals[i];
      p.swayPhase += dt * 0.8;
      p.x += (p.vx + Math.sin(p.swayPhase) * 3.5) * dt;
      p.y += (p.vy + Math.cos(p.swayPhase * 0.8) * 2.5) * dt;
      p.angle += p.spin * dt;

      if (p.x > width + 20) p.x = -20;
      if (p.y > height + 20) p.y = -20;
      if (p.x < -20) p.x = width + 20;
      if (p.y < -20) p.y = height + 20;

      ctx.save();
      ctx.translate(p.x + 2.5, p.y + 3.5);
      ctx.rotate(p.angle);
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size, p.size * 0.56, 0, 0, TAU);
      ctx.fillStyle = "rgba(2, 10, 12, 0.24)";
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.beginPath();
      ctx.moveTo(-p.size, 0);
      ctx.bezierCurveTo(-p.size * 0.4, -p.size * 0.75, p.size * 0.65, -p.size * 0.62, p.size, -p.size * 0.14);
      ctx.lineTo(p.size * 0.74, 0);
      ctx.lineTo(p.size, p.size * 0.14);
      ctx.bezierCurveTo(p.size * 0.65, p.size * 0.62, -p.size * 0.4, p.size * 0.75, -p.size, 0);
      ctx.closePath();
      ctx.fillStyle = p.tone;
      ctx.globalAlpha = 0.82;
      ctx.fill();
      ctx.restore();
    }
  }

  /* -----------------------------------------------------------------------
     10. KOI POPULATION MANAGEMENT & RESET
     ----------------------------------------------------------------------- */
  function syncKoiCount(target) {
    state.koiCount = clamp(target, 3, 15);
    while (koiList.length < state.koiCount) {
      koiList.push(new Koi(rand(width * 0.18, width * 0.82), rand(height * 0.18, height * 0.82)));
    }
    while (koiList.length > state.koiCount) {
      koiList.pop();
    }
  }

  function resetPond() {
    koiList = [];
    ripples = [];
    pellets = [];
    syncKoiCount(state.koiCount);
    initLilyPads();
    initPetals();
    initCaustics();
    buildPondFloor();
  }

  /* -----------------------------------------------------------------------
     11. THEME INTERPOLATION & MAIN RENDER LOOP
     ----------------------------------------------------------------------- */
  function updateTheme(dt) {
    const target = THEMES[state.targetThemeKey];
    const curr = state.currentTheme;
    const t = Math.min(1, dt * 2.6);

    curr.waterTop = lerpRGB(curr.waterTop, target.waterTop, t);
    curr.waterMid = lerpRGB(curr.waterMid, target.waterMid, t);
    curr.waterDeep = lerpRGB(curr.waterDeep, target.waterDeep, t);
    curr.caustic = lerpRGB(curr.caustic, target.caustic, t);
    curr.vignette = lerpRGB(curr.vignette, target.vignette, t);
    curr.reflectionColor = lerpRGB(curr.reflectionColor, target.reflectionColor, t);
    curr.glazeColor = lerpRGB(curr.glazeColor, target.glazeColor, t);
    curr.rippleLight = lerpRGB(curr.rippleLight, target.rippleLight, t);

    curr.reflectionPos[0] = lerp(curr.reflectionPos[0], target.reflectionPos[0], t);
    curr.reflectionPos[1] = lerp(curr.reflectionPos[1], target.reflectionPos[1], t);
    curr.reflectionRadius = lerp(curr.reflectionRadius, target.reflectionRadius, t);

    curr.causticAlpha = lerp(curr.causticAlpha, target.causticAlpha, t);
    curr.vignetteAlpha = lerp(curr.vignetteAlpha, target.vignetteAlpha, t);
    curr.reflectionAlpha = lerp(curr.reflectionAlpha, target.reflectionAlpha, t);
    curr.glazeAlpha = lerp(curr.glazeAlpha, target.glazeAlpha, t);
    curr.shadowAlpha = lerp(curr.shadowAlpha, target.shadowAlpha, t);
    curr.waterOverlayAlpha = lerp(curr.waterOverlayAlpha, target.waterOverlayAlpha, t);
  }

  function drawWaterTint() {
    const theme = state.currentTheme;
    const grad = ctx.createRadialGradient(
      width * theme.reflectionPos[0], height * theme.reflectionPos[1], 24,
      width * 0.5, height * 0.5, Math.hypot(width, height) * 0.72
    );
    grad.addColorStop(0, rgbStr(theme.waterTop, theme.waterOverlayAlpha * 0.72));
    grad.addColorStop(0.52, rgbStr(theme.waterMid, theme.waterOverlayAlpha * 0.88));
    grad.addColorStop(1, rgbStr(theme.waterDeep, theme.waterOverlayAlpha));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  function drawSubtleVignette() {
    const theme = state.currentTheme;

    ctx.fillStyle = rgbStr(theme.glazeColor, theme.glazeAlpha);
    ctx.fillRect(0, 0, width, height);

    const grad = ctx.createRadialGradient(
      width * 0.5, height * 0.5, Math.min(width, height) * 0.30,
      width * 0.5, height * 0.5, Math.hypot(width, height) * 0.64
    );
    grad.addColorStop(0, rgbStr(theme.vignette, 0));
    grad.addColorStop(1, rgbStr(theme.vignette, theme.vignetteAlpha));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  let rafId = null;
  let lastTime = 0;

  function frame(now) {
    if (state.paused) return;
    rafId = requestAnimationFrame(frame);

    if (!lastTime) lastTime = now;
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    state.time += dt;

    if (pointer.active) {
      pointer.speed *= Math.pow(0.02, dt);
      if (pointer.speed < 25) {
        pointer.stillTime += dt;
      } else {
        pointer.stillTime = 0;
      }
    }

    updateTheme(dt);

    ctx.drawImage(floorCanvas, 0, 0, width, height);
    drawWaterTint();
    updateAndDrawCaustics(dt);

    for (let i = 0; i < koiList.length; i++) {
      koiList[i].update(dt);
    }

    for (let i = 0; i < koiList.length; i++) {
      koiList[i].drawShadow(ctx);
    }

    koiList.sort((a, b) => a.depth - b.depth);
    for (let i = 0; i < koiList.length; i++) {
      koiList[i].draw(ctx);
    }

    updateAndDrawPellets(dt);
    updateAndDrawRipples(dt);
    updateAndDrawLilyPads(dt);
    updateAndDrawPetals(dt);
    drawSubtleVignette();
  }

  function pauseLoop() {
    if (state.paused) return;
    state.paused = true;
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function resumeLoop() {
    if (!state.paused) return;
    state.paused = false;
    lastTime = performance.now();
    rafId = requestAnimationFrame(frame);
  }

  /* -----------------------------------------------------------------------
     12. RESPONSIVE RESIZE HANDLER
     ----------------------------------------------------------------------- */
  function handleResize() {
    width = window.innerWidth;
    height = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.max(1, Math.floor(width * dpr));
    canvas.height = Math.max(1, Math.floor(height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    buildPondFloor();

    for (let i = 0; i < lilyPads.length; i++) {
      const pad = lilyPads[i];
      pad.homeX = clamp(pad.homeX, pad.radius * 0.5, Math.max(pad.radius, width - pad.radius * 0.5));
      pad.homeY = clamp(pad.homeY, pad.radius * 0.5, Math.max(pad.radius, height - pad.radius * 0.5));
    }
  }

  /* -----------------------------------------------------------------------
     13. POINTER & KEYBOARD INTERACTIVITY
     ----------------------------------------------------------------------- */
  let lastTapTime = 0;

  function updatePointerMove(clientX, clientY) {
    const now = performance.now();
    if (pointer.active) {
      const dx = clientX - pointer.x;
      const dy = clientY - pointer.y;
      const dist = Math.hypot(dx, dy);
      pointer.vx = dx * 60;
      pointer.vy = dy * 60;
      pointer.speed = lerp(pointer.speed, dist * 60, 0.45);
      if (dist > 2) {
        pointer.stillTime = 0;
      }

      if (state.showRippleTrails) {
        const movedSinceRipple = Math.hypot(clientX - pointer.lastRippleX, clientY - pointer.lastRippleY);
        if (movedSinceRipple > 24 && now - pointer.lastRippleTime > 55) {
          const isFast = pointer.speed > 420;
          spawnRipple(clientX, clientY, isFast ? 56 : 34, isFast ? 0.42 : 0.24, isFast ? 2 : 1);
          pointer.lastRippleX = clientX;
          pointer.lastRippleY = clientY;
          pointer.lastRippleTime = now;
        }
      }
    }
    pointer.x = clientX;
    pointer.y = clientY;
    pointer.active = true;
  }

  canvas.addEventListener("pointermove", (e) => {
    updatePointerMove(e.clientX, e.clientY);
  });

  canvas.addEventListener("pointerleave", () => {
    pointer.active = false;
    pointer.stillTime = 0;
    pointer.speed = 0;
  });

  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    const x = e.clientX;
    const y = e.clientY;
    pointer.x = x;
    pointer.y = y;
    pointer.active = true;

    const now = performance.now();
    if (now - lastTapTime < 310) {
      dropPelletHandful(x, y);
      lastTapTime = 0;
    } else {
      spawnPellet(x, y);
      lastTapTime = now;
    }
  });

  window.addEventListener("keydown", (e) => {
    if (e.code === "Space" && document.activeElement?.tagName !== "BUTTON" && document.activeElement?.tagName !== "INPUT") {
      e.preventDefault();
      const cx = pointer.active ? pointer.x : width * rand(0.32, 0.68);
      const cy = pointer.active ? pointer.y : height * rand(0.32, 0.68);
      dropPelletHandful(cx, cy);
    }
  });

  /* -----------------------------------------------------------------------
     14. UI CONTROLS WIRING
     ----------------------------------------------------------------------- */
  const controlsToggle = document.getElementById("controls-toggle");
  const controlsPanel = document.getElementById("controls-panel");
  const themeButtons = document.querySelectorAll(".theme-btn");
  const koiSlider = document.getElementById("koi-count-slider");
  const koiValueLabel = document.getElementById("koi-count-value");
  const toggleLilies = document.getElementById("toggle-lilies");
  const togglePetals = document.getElementById("toggle-petals");
  const toggleRipples = document.getElementById("toggle-ripples");
  const btnFeedAll = document.getElementById("btn-feed-all");
  const btnResetPond = document.getElementById("btn-reset-pond");

  controlsToggle.addEventListener("click", () => {
    const isOpen = controlsPanel.classList.toggle("is-open");
    controlsToggle.setAttribute("aria-expanded", String(isOpen));
  });

  themeButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.theme;
      if (!THEMES[key]) return;
      state.targetThemeKey = key;
      themeButtons.forEach((b) => {
        const active = b === btn;
        b.classList.toggle("active", active);
        b.setAttribute("aria-pressed", String(active));
      });
    });
  });

  koiSlider.addEventListener("input", () => {
    const val = parseInt(koiSlider.value, 10);
    koiValueLabel.textContent = String(val);
    syncKoiCount(val);
  });

  toggleLilies.addEventListener("change", () => {
    state.showLilies = toggleLilies.checked;
  });

  togglePetals.addEventListener("change", () => {
    state.showPetals = togglePetals.checked;
  });

  toggleRipples.addEventListener("change", () => {
    state.showRippleTrails = toggleRipples.checked;
  });

  btnFeedAll.addEventListener("click", () => {
    dropPelletHandful(width * rand(0.32, 0.68), height * rand(0.32, 0.68));
  });

  btnResetPond.addEventListener("click", () => {
    resetPond();
  });

  /* -----------------------------------------------------------------------
     15. GALLERY VISIBILITY MESSAGE & LIFECYCLE INTEGRATION
     ----------------------------------------------------------------------- */
  window.addEventListener("message", (e) => {
    if (location.origin !== "null" && e.origin !== location.origin) return;
    const data = e.data;
    if (data && data.type === "gallery:visibility" && typeof data.visible === "boolean") {
      if (data.visible) {
        resumeLoop();
      } else {
        pauseLoop();
      }
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      pauseLoop();
    } else {
      resumeLoop();
    }
  });

  window.addEventListener("resize", handleResize);

  /* -----------------------------------------------------------------------
     16. BOOTSTRAP ON WINDOW LOAD
     ----------------------------------------------------------------------- */
  window.addEventListener("load", () => {
    handleResize();
    initCaustics();
    initLilyPads();
    initPetals();
    syncKoiCount(state.koiCount);
    lastTime = performance.now();
    rafId = requestAnimationFrame(frame);
  });
})();
