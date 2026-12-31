(() => {
  "use strict";

  const isPreview = new URLSearchParams(location.search).get("preview") === "1";

  function smoothstep(edge0, edge1, x) {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  }

  function wrap01(u) {
    return ((u % 1) + 1) % 1;
  }

  // Procedural radial star-glow texture (zero external image dependencies)
  function createStarGlowTexture(withFlare) {
    const size = 128;
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const ctx = c.getContext("2d");
    const half = size / 2;

    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0.0, "rgba(255, 255, 255, 1.0)");
    grad.addColorStop(0.16, "rgba(235, 248, 255, 0.92)");
    grad.addColorStop(0.42, "rgba(147, 197, 253, 0.32)");
    grad.addColorStop(0.75, "rgba(99, 102, 241, 0.06)");
    grad.addColorStop(1.0, "rgba(0, 0, 0, 0.0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    if (withFlare) {
      ctx.save();
      ctx.translate(half, half);
      for (let a = 0; a < 2; a++) {
        ctx.rotate((Math.PI / 2) * a);
        const lg = ctx.createLinearGradient(-half, 0, half, 0);
        lg.addColorStop(0.0, "rgba(255,255,255,0)");
        lg.addColorStop(0.46, "rgba(219,234,254,0.38)");
        lg.addColorStop(0.5, "rgba(255,255,255,0.95)");
        lg.addColorStop(0.54, "rgba(219,234,254,0.38)");
        lg.addColorStop(1.0, "rgba(255,255,255,0)");
        ctx.fillStyle = lg;
        ctx.fillRect(-half, -1.5, size, 3);
      }
      ctx.restore();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  // Lightweight glTF 2.0 binary (.glb) parser for static meshes
  function parseStaticGLB(arrayBuffer) {
    const dv = new DataView(arrayBuffer);
    let offset = 12;
    let gltf = null;
    let binBuffer = null;

    while (offset + 8 <= arrayBuffer.byteLength) {
      const chunkLength = dv.getUint32(offset, true);
      const chunkType = dv.getUint32(offset + 4, true);
      offset += 8;
      if (chunkType === 0x4e4f534a) {
        gltf = JSON.parse(new TextDecoder("utf-8").decode(new Uint8Array(arrayBuffer, offset, chunkLength)));
      } else if (chunkType === 0x004e4942) {
        binBuffer = arrayBuffer.slice(offset, offset + chunkLength);
      }
      offset += chunkLength;
    }

    const TYPE_COUNTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
    const COMP_ARRAYS = {
      5120: Int8Array,
      5121: Uint8Array,
      5122: Int16Array,
      5123: Uint16Array,
      5125: Uint32Array,
      5126: Float32Array
    };

    function readAccessor(accIdx) {
      const acc = gltf.accessors[accIdx];
      const bv = gltf.bufferViews[acc.bufferView];
      const itemSize = TYPE_COUNTS[acc.type];
      const Ctor = COMP_ARRAYS[acc.componentType];
      const byteOffset = (bv.byteOffset || 0) + (acc.byteOffset || 0);
      return {
        array: new Ctor(binBuffer, byteOffset, acc.count * itemSize),
        itemSize: itemSize
      };
    }

    const root = new THREE.Group();
    function buildNode(nodeIdx) {
      const def = gltf.nodes[nodeIdx];
      const obj = new THREE.Group();
      obj.name = def.name || "";
      if (def.translation) obj.position.fromArray(def.translation);
      if (def.rotation) obj.quaternion.fromArray(def.rotation);
      if (def.scale) obj.scale.fromArray(def.scale);
      if (def.mesh !== undefined) {
        for (const prim of gltf.meshes[def.mesh].primitives) {
          const geom = new THREE.BufferGeometry();
          const pos = readAccessor(prim.attributes.POSITION);
          geom.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos.array), pos.itemSize));
          if (prim.attributes.NORMAL !== undefined) {
            const nrm = readAccessor(prim.attributes.NORMAL);
            geom.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(nrm.array), nrm.itemSize));
          }
          if (prim.indices !== undefined) {
            const idx = readAccessor(prim.indices);
            geom.setIndex(new THREE.BufferAttribute(idx.array, 1));
          }
          obj.add(new THREE.Mesh(geom, new THREE.MeshBasicMaterial()));
        }
      }
      if (def.children) {
        for (const c of def.children) obj.add(buildNode(c));
      }
      return obj;
    }

    const sceneDef = gltf.scenes[gltf.scene || 0];
    for (const nIdx of sceneDef.nodes) root.add(buildNode(nIdx));
    return root;
  }

  // Damped OrbitControls compatible with Three.js r128
  function createOrbitControls(camera, domElement) {
    const initialPos = camera.position.clone();
    const target = new THREE.Vector3(0, 0, 0);
    const goalTarget = new THREE.Vector3(0, 0, 0);
    const offset = camera.position.clone().sub(target);
    const spherical = new THREE.Spherical().setFromVector3(offset);
    const initSpherical = {
      theta: spherical.theta,
      phi: spherical.phi,
      radius: spherical.radius
    };
    const goal = {
      theta: spherical.theta,
      phi: spherical.phi,
      radius: spherical.radius
    };
    const minDistance = 12;
    const maxDistance = 165;
    const pointers = new Map();
    let mode = null;
    let lastX = 0;
    let lastY = 0;
    let lastPinchDist = null;

    domElement.addEventListener("contextmenu", (e) => e.preventDefault());
    domElement.addEventListener("pointerdown", (e) => {
      domElement.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) {
        mode = (e.button === 2 || e.shiftKey) ? "pan" : "rotate";
        lastX = e.clientX;
        lastY = e.clientY;
      } else if (pointers.size === 2) {
        const pts = Array.from(pointers.values());
        lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      }
    });

    domElement.addEventListener("pointermove", (e) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        if (mode === "rotate") {
          goal.theta -= dx * 0.007;
          goal.phi = Math.max(0.05, Math.min(Math.PI - 0.05, goal.phi - dy * 0.007));
        } else if (mode === "pan") {
          const panSpeed = goal.radius * 0.0014;
          const right = new THREE.Vector3();
          const up = new THREE.Vector3();
          camera.matrix.extractBasis(right, up, new THREE.Vector3());
          goalTarget.addScaledVector(right, -dx * panSpeed);
          goalTarget.addScaledVector(up, dy * panSpeed);
        }
      } else if (pointers.size === 2) {
        const pts = Array.from(pointers.values());
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (lastPinchDist) {
          goal.radius = Math.max(minDistance, Math.min(maxDistance, goal.radius * (lastPinchDist / Math.max(dist, 1))));
        }
        lastPinchDist = dist;
      }
    });

    function onUp(e) {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) lastPinchDist = null;
      if (pointers.size === 1) {
        const rem = Array.from(pointers.values())[0];
        lastX = rem.x;
        lastY = rem.y;
        mode = "rotate";
      }
    }
    domElement.addEventListener("pointerup", onUp);
    domElement.addEventListener("pointercancel", onUp);
    domElement.addEventListener("wheel", (e) => {
      e.preventDefault();
      goal.radius = Math.max(minDistance, Math.min(maxDistance, goal.radius * Math.exp(e.deltaY * 0.001)));
    }, { passive: false });

    return {
      update() {
        spherical.theta += (goal.theta - spherical.theta) * 0.09;
        spherical.phi += (goal.phi - spherical.phi) * 0.09;
        spherical.radius += (goal.radius - spherical.radius) * 0.09;
        target.lerp(goalTarget, 0.09);
        offset.setFromSpherical(spherical);
        camera.position.copy(target).add(offset);
        camera.lookAt(target);
      },
      reset() {
        goal.theta = initSpherical.theta;
        goal.phi = initSpherical.phi;
        goal.radius = initSpherical.radius;
        goalTarget.set(0, 0, 0);
        if (initialPos.lengthSq() === 0) camera.position.set(0, -15, 65);
      }
    };
  }

  // Scene & Renderer
  const container = document.getElementById("scene-root") || document.body;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    60,
    window.innerWidth / window.innerHeight,
    0.1,
    900
  );
  camera.position.set(0, -15, 65);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setClearColor(0x060314);
  const pixelRatioCap = isPreview ? 1.5 : 2;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelRatioCap));
  renderer.setSize(window.innerWidth, window.innerHeight);
  container.appendChild(renderer.domElement);

  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  const controls = createOrbitControls(camera, renderer.domElement);

  // =========================================================================
  // 1. PROCEDURAL DEEP-SPACE NEBULA SKY DOME
  // =========================================================================
  const nebulaUniforms = {
    uTime: { value: 0 }
  };

  const nebulaMat = new THREE.ShaderMaterial({
    uniforms: nebulaUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vDir;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      float noise(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
              mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
              mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
          f.z
        );
      }

      float fbm(vec3 p) {
        float v = 0.0;
        float a = 0.52;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = p * 2.04 + vec3(1.7, 9.2, 3.4);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        float drift = uTime * 0.012;

        float bandCoord = dot(d, normalize(vec3(0.35, 0.85, -0.38)));
        float galacticBand = exp(-bandCoord * bandCoord * 7.5);

        float n1 = fbm(d * 2.8 + vec3(drift, -drift * 0.6, drift * 0.4));
        float n2 = fbm(d * 5.2 - vec3(drift * 0.7, drift * 0.3, -drift));
        float wisps = smoothstep(0.38, 0.82, n1 * 0.65 + n2 * 0.45);

        vec3 deepSpace = vec3(0.022, 0.012, 0.065);
        vec3 indigoNebula = vec3(0.09, 0.04, 0.22);
        vec3 violetCloud = vec3(0.24, 0.07, 0.38);
        vec3 tealCurrent = vec3(0.03, 0.20, 0.34);
        vec3 roseDust = vec3(0.38, 0.10, 0.36);

        vec3 col = mix(deepSpace, indigoNebula, smoothstep(0.25, 0.75, n1));
        col += violetCloud * galacticBand * (0.45 + 0.75 * wisps);
        col += tealCurrent * smoothstep(0.45, 0.85, n2) * (0.55 + 0.45 * galacticBand);
        col += roseDust * pow(wisps, 2.2) * galacticBand * 0.6;

        float dustLane = smoothstep(0.48, 0.72, fbm(d * 6.5 + vec3(2.1, -1.4, 0.8)));
        col *= (1.0 - dustLane * galacticBand * 0.42);

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });

  const nebulaDome = new THREE.Mesh(new THREE.SphereGeometry(420, 32, 24), nebulaMat);
  scene.add(nebulaDome);

  // =========================================================================
  // 2. MULTI-TEMPERATURE TWINKLING STARFIELD (CUSTOM SHADER)
  // =========================================================================
  const starCount = 3200;
  const starPos = new Float32Array(starCount * 3);
  const starCol = new Float32Array(starCount * 3);
  const starSize = new Float32Array(starCount);
  const starPhase = new Float32Array(starCount);

  const starPalette = [
    new THREE.Color(0xe0f2fe),
    new THREE.Color(0xffffff),
    new THREE.Color(0xddd6fe),
    new THREE.Color(0xfef3c7),
    new THREE.Color(0x93c5fd)
  ];

  for (let i = 0; i < starCount; i++) {
    const u = Math.random();
    const v = Math.random();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);
    const r = 110 + Math.random() * 270;

    starPos[i * 3]     = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = r * Math.cos(phi);
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    const c = starPalette[Math.floor(Math.random() * starPalette.length)];
    const brightness = 0.55 + Math.random() * 0.45;
    starCol[i * 3]     = c.r * brightness;
    starCol[i * 3 + 1] = c.g * brightness;
    starCol[i * 3 + 2] = c.b * brightness;

    starSize[i] = Math.random() < 0.07 ? (4.5 + Math.random() * 4.5) : (1.2 + Math.random() * 2.4);
    starPhase[i] = Math.random() * Math.PI * 2;
  }

  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute("aColor", new THREE.BufferAttribute(starCol, 3));
  starGeo.setAttribute("aSize", new THREE.BufferAttribute(starSize, 1));
  starGeo.setAttribute("aPhase", new THREE.BufferAttribute(starPhase, 1));

  const starUniforms = {
    uTime: { value: 0 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, pixelRatioCap) }
  };

  const starShaderMat = new THREE.ShaderMaterial({
    uniforms: starUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec3 aColor;
      attribute float aSize;
      attribute float aPhase;
      uniform float uTime;
      uniform float uPixelRatio;
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        vColor = aColor;
        vTwinkle = 0.68 + 0.32 * sin(uTime * (1.2 + fract(aPhase) * 2.4) + aPhase * 6.283);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uPixelRatio * (210.0 / max(-mvPos.z, 1.0));
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;
        float core = exp(-d * d * 42.0);
        float halo = exp(-d * d * 9.5) * 0.55;
        float crossFlare = (exp(-abs(uv.x) * 24.0) * exp(-abs(uv.y) * 5.0) +
                            exp(-abs(uv.y) * 24.0) * exp(-abs(uv.x) * 5.0)) * 0.22;
        float alpha = clamp((core + halo + crossFlare) * vTwinkle, 0.0, 1.0);
        gl_FragColor = vec4(vColor * (1.1 + core * 0.6), alpha);
      }
    `
  });

  const starField = new THREE.Points(starGeo, starShaderMat);
  scene.add(starField);

  // =========================================================================
  // 3. CURATED CELESTIAL CONSTELLATIONS (ARCHETYPES + GLOWING NODES)
  // =========================================================================
  const starFlareTex = createStarGlowTexture(true);
  const softGlowTex = createStarGlowTexture(false);

  const CONSTELLATION_ARCHETYPES = [
    {
      pts: [[-3.6, 1.4, 0.2], [-2.1, 1.7, -0.1], [-0.8, 1.1, 0.3], [0.4, 0.5, 0.0], [0.7, -1.1, -0.3], [2.7, -1.0, 0.2], [2.9, 0.8, 0.4]],
      edges: [[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,3]]
    },
    {
      pts: [[-3.4, 0.8, 0.2], [-1.7, -1.1, -0.2], [0.0, 0.5, 0.3], [1.7, -1.2, -0.1], [3.3, 0.9, 0.1]],
      edges: [[0,1],[1,2],[2,3],[3,4]]
    },
    {
      pts: [[-1.9, 2.8, 0.2], [1.8, 2.5, -0.2], [-0.9, 0.1, 0.1], [0.0, 0.0, 0.2], [0.9, -0.1, 0.1], [-1.6, -2.7, -0.2], [2.0, -2.4, 0.3]],
      edges: [[0,1],[0,2],[1,4],[2,3],[3,4],[2,5],[4,6],[5,6]]
    },
    {
      pts: [[-2.6, 2.1, 0.3], [-0.9, 1.2, 0.1], [0.8, 1.5, -0.2], [1.9, -0.4, 0.2], [0.1, -0.8, 0.0]],
      edges: [[0,1],[1,2],[2,3],[3,4],[4,1]]
    },
    {
      pts: [[0.0, 3.0, 0.0], [0.0, 0.5, 0.2], [0.0, -2.8, -0.1], [-3.0, 0.9, 0.3], [3.1, 0.7, -0.2]],
      edges: [[0,1],[1,2],[3,1],[1,4]]
    },
    {
      pts: [[-2.8, -1.5, 0.2], [-1.6, 0.6, 0.0], [0.0, 1.7, -0.2], [1.7, 1.1, 0.1], [2.8, -0.8, 0.3]],
      edges: [[0,1],[1,2],[2,3],[3,4]]
    },
    {
      pts: [[0.0, 2.6, 0.2], [-2.5, 0.2, -0.2], [0.0, 0.4, 0.3], [2.6, 0.1, 0.0], [0.1, -2.5, -0.2]],
      edges: [[0,2],[1,2],[2,3],[2,4],[0,1],[0,3]]
    }
  ];

  const constellationTints = [
    { line: 0x7dd3fc, star: 0xe0f2fe },
    { line: 0xa5b4fc, star: 0xede9fe },
    { line: 0xfde68a, star: 0xfef9c3 },
    { line: 0xc4b5fd, star: 0xf5f3ff }
  ];

  const constellationsGroup = new THREE.Group();
  scene.add(constellationsGroup);

  class Constellation {
    constructor(parent, anchor, speed) {
      this.group = new THREE.Group();
      this.anchor = anchor;
      this.speed = speed;
      this.spinY = (Math.random() - 0.5) * 0.0045;
      this.spinX = (Math.random() - 0.5) * 0.0018;

      const arch = CONSTELLATION_ARCHETYPES[Math.floor(Math.random() * CONSTELLATION_ARCHETYPES.length)];
      const tint = constellationTints[Math.floor(Math.random() * constellationTints.length)];
      const scale = 1.05 + Math.random() * 1.15;

      const nodePositions = new Float32Array(arch.pts.length * 3);
      for (let i = 0; i < arch.pts.length; i++) {
        const jitter = 0.22;
        nodePositions[i * 3]     = (arch.pts[i][0] + (Math.random() - 0.5) * jitter) * scale;
        nodePositions[i * 3 + 1] = (arch.pts[i][1] + (Math.random() - 0.5) * jitter) * scale;
        nodePositions[i * 3 + 2] = (arch.pts[i][2] + (Math.random() - 0.5) * jitter) * scale;
      }

      const starNodeGeo = new THREE.BufferGeometry();
      starNodeGeo.setAttribute("position", new THREE.BufferAttribute(nodePositions, 3));
      this.starMat = new THREE.PointsMaterial({
        color: tint.star,
        size: 3.1 * (0.75 + Math.random() * 0.5),
        map: starFlareTex,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      this.group.add(new THREE.Points(starNodeGeo, this.starMat));

      const linePositions = new Float32Array(arch.edges.length * 6);
      for (let e = 0; e < arch.edges.length; e++) {
        const a = arch.edges[e][0] * 3;
        const b = arch.edges[e][1] * 3;
        linePositions[e * 6]     = nodePositions[a];
        linePositions[e * 6 + 1] = nodePositions[a + 1];
        linePositions[e * 6 + 2] = nodePositions[a + 2];
        linePositions[e * 6 + 3] = nodePositions[b];
        linePositions[e * 6 + 4] = nodePositions[b + 1];
        linePositions[e * 6 + 5] = nodePositions[b + 2];
      }

      const lineGeo = new THREE.BufferGeometry();
      lineGeo.setAttribute("position", new THREE.BufferAttribute(linePositions, 3));
      this.lineMat = new THREE.LineBasicMaterial({
        color: tint.line,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      this.group.add(new THREE.LineSegments(lineGeo, this.lineMat));

      this.group.rotation.set(
        Math.random() * Math.PI * 2,
        Math.random() * Math.PI * 2,
        Math.random() * Math.PI * 2
      );
      parent.add(this.group);
    }

    update(time) {
      const yCycle = ((this.anchor.y * 220 + time * this.speed) % 220);
      const yPos = 110 - yCycle;
      const fade = Math.sin((yCycle / 220) * Math.PI);

      this.group.position.set(this.anchor.x, yPos, this.anchor.z);
      this.group.rotation.y += this.spinY;
      this.group.rotation.x += this.spinX;

      this.starMat.opacity = 0.92 * fade;
      this.lineMat.opacity = 0.42 * fade;
    }
  }

  const numConstellations = 60;
  const constellations = [];
  for (let i = 0; i < numConstellations; i++) {
    const angle = Math.random() * Math.PI * 2;
    const rad = 28 + Math.random() * 115;
    const anchor = new THREE.Vector3(
      Math.cos(angle) * rad,
      Math.random(),
      Math.sin(angle) * rad
    );
    const speed = 0.8 + Math.random() * 1.4;
    constellations.push(new Constellation(constellationsGroup, anchor, speed));
  }

  // =========================================================================
  // 4. WHALE RING PATH & SHIMMERING COSMIC CURRENT DUST
  // =========================================================================
  const baseVector = new THREE.Vector3(40, 0, 0);
  const axis = new THREE.Vector3(0, 1, 0);
  const cPts = [];
  const cSegments = 6;
  const cStep = (Math.PI * 2) / cSegments;
  for (let i = 0; i < cSegments; i++) {
    cPts.push(
      new THREE.Vector3()
        .copy(baseVector)
        .applyAxisAngle(axis, cStep * i)
        .setY(THREE.MathUtils.randFloat(-10, 10))
    );
  }
  const curve = new THREE.CatmullRomCurve3(cPts);
  curve.closed = true;
  const curveLength = curve.getLength();

  const cPoints = curve.getSpacedPoints(256);
  const pGeom = new THREE.BufferGeometry().setFromPoints(cPoints);
  const pMat = new THREE.LineBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.5,
    blending: THREE.AdditiveBlending
  });
  const pathLine = new THREE.Line(pGeom, pMat);
  pathLine.visible = false;
  scene.add(pathLine);

  const currentCount = 420;
  const currentPos = new Float32Array(currentCount * 3);
  const currentMeta = [];
  const tmpP = new THREE.Vector3();
  for (let i = 0; i < currentCount; i++) {
    const u = Math.random();
    const spreadX = (Math.random() - 0.5) * 14;
    const spreadY = (Math.random() - 0.5) * 9;
    const spreadZ = (Math.random() - 0.5) * 14;
    const driftSpeed = 0.008 + Math.random() * 0.015;
    currentMeta.push({ u, spreadX, spreadY, spreadZ, driftSpeed });
    curve.getPointAt(u, tmpP);
    currentPos[i * 3]     = tmpP.x + spreadX;
    currentPos[i * 3 + 1] = tmpP.y + spreadY;
    currentPos[i * 3 + 2] = tmpP.z + spreadZ;
  }
  const currentGeo = new THREE.BufferGeometry();
  currentGeo.setAttribute("position", new THREE.BufferAttribute(currentPos, 3));
  const currentMat = new THREE.PointsMaterial({
    color: 0x7dd3fc,
    size: 1.5,
    map: softGlowTex,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const cosmicCurrent = new THREE.Points(currentGeo, currentMat);
  scene.add(cosmicCurrent);

  const wakeCount = 180;
  const wakePos = new Float32Array(wakeCount * 3);
  const wakeVel = new Float32Array(wakeCount * 3);
  const wakeLife = new Float32Array(wakeCount);
  let wakeCursor = 0;
  for (let i = 0; i < wakeCount; i++) {
    wakePos[i * 3 + 1] = 9999;
    wakeLife[i] = 0;
  }
  const wakeGeo = new THREE.BufferGeometry();
  wakeGeo.setAttribute("position", new THREE.BufferAttribute(wakePos, 3));
  const wakeMat = new THREE.PointsMaterial({
    color: 0x60a5fa,
    size: 2.3,
    map: softGlowTex,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const whaleWake = new THREE.Points(wakeGeo, wakeMat);
  whaleWake.frustumCulled = false;
  scene.add(whaleWake);

  function spawnWakeParticle(x, y, z) {
    const idx = wakeCursor;
    wakeCursor = (wakeCursor + 1) % wakeCount;
    wakePos[idx * 3]     = x + (Math.random() - 0.5) * 1.4;
    wakePos[idx * 3 + 1] = y + (Math.random() - 0.5) * 1.4;
    wakePos[idx * 3 + 2] = z + (Math.random() - 0.5) * 1.4;
    wakeVel[idx * 3]     = (Math.random() - 0.5) * 0.04;
    wakeVel[idx * 3 + 1] = (Math.random() - 0.5) * 0.04;
    wakeVel[idx * 3 + 2] = (Math.random() - 0.5) * 0.04;
    wakeLife[idx] = 1.0;
  }

  // =========================================================================
  // 5. COSMIC WHALE — PROCEDURAL SPINE, FLIPPERS & TAIL FLUKES
  // =========================================================================
  const animConfig = {
    spineBend: true,
    flippers: true,
    tailWave: true,
    showConstellations: true,
    showPath: false,
    speedMultiplier: 1.0
  };

  const WHALE_SCALE = 10;
  const SPINE_SLICES = 64;

  let whaleRoot = null;
  let whaleMesh = null;
  let restPositions = null;
  let flipperMasks = null;
  let flipperSpans = null;
  let flukeMasks = null;
  let flukeSpans = null;
  let tailLeftVert = -1;
  let tailRightVert = -1;
  let zMin = Infinity;
  let zMax = -Infinity;
  let zSpan = 1;

  function setupWhale(arrayBuffer) {
    whaleRoot = parseStaticGLB(arrayBuffer);
    whaleRoot.traverse((child) => {
      if (child.isMesh) {
        child.material = new THREE.MeshBasicMaterial({
          color: 0x0d74ff,
          wireframe: true
        });
        child.frustumCulled = false;
        whaleMesh = child;

        const posAttr = child.geometry.attributes.position;
        restPositions = new Float32Array(posAttr.array);
        const vertCount = restPositions.length / 3;
        flipperMasks = new Float32Array(vertCount);
        flipperSpans = new Float32Array(vertCount);
        flukeMasks = new Float32Array(vertCount);
        flukeSpans = new Float32Array(vertCount);

        let bestLeft = -Infinity;
        let bestRight = -Infinity;

        for (let i = 0; i < vertCount; i++) {
          const x = restPositions[i * 3];
          const z = restPositions[i * 3 + 2];
          const absX = Math.abs(x);
          if (z < zMin) zMin = z;
          if (z > zMax) zMax = z;

          if (z > 2.8) {
            if (x < 0 && (-x + z) > bestLeft) { bestLeft = -x + z; tailLeftVert = i; }
            if (x > 0 && (x + z) > bestRight) { bestRight = x + z; tailRightVert = i; }
          }

          const fz = smoothstep(-0.92, -0.74, z) * (1 - smoothstep(0.16, 0.32, z));
          const fx = smoothstep(0.36, 0.50, absX);
          flipperMasks[i] = fz * fx;
          flipperSpans[i] = Math.max(0, Math.min(1, (absX - 0.36) / (1.30 - 0.36)));

          const tz = smoothstep(2.22, 2.58, z);
          const tx = smoothstep(0.10, 0.26, absX);
          flukeMasks[i] = tz * tx;
          flukeSpans[i] = Math.max(0, Math.min(1, (absX - 0.10) / (0.74 - 0.10)));
        }
      }
    });

    if (whaleMesh) {
      const coreMesh = new THREE.Mesh(
        whaleMesh.geometry,
        new THREE.MeshBasicMaterial({
          color: 0x0a2463,
          transparent: true,
          opacity: 0.24,
          depthWrite: false
        })
      );
      coreMesh.frustumCulled = false;
      whaleMesh.add(coreMesh);
    }

    zSpan = Math.max(zMax - zMin, 1e-4);
    scene.add(whaleRoot);
  }

  const sliceP = Array.from({ length: SPINE_SLICES + 1 }, () => new THREE.Vector3());
  const sliceR = Array.from({ length: SPINE_SLICES + 1 }, () => new THREE.Vector3());
  const sliceU = Array.from({ length: SPINE_SLICES + 1 }, () => new THREE.Vector3());
  const worldUp = new THREE.Vector3(0, 1, 0);
  const tmpTan = new THREE.Vector3();
  const tmpPos = new THREE.Vector3();
  const tmpRight = new THREE.Vector3();
  const tmpUp = new THREE.Vector3();

  function updateProceduralWhale(progress, t) {
    if (!whaleMesh || !restPositions) return;

    const posAttr = whaleMesh.geometry.attributes.position;
    const out = posAttr.array;
    const vertCount = restPositions.length / 3;

    if (animConfig.spineBend) {
      for (let s = 0; s <= SPINE_SLICES; s++) {
        const frac = s / SPINE_SLICES;
        const z = zMin + frac * zSpan;
        const u = wrap01(progress + (z * WHALE_SCALE) / curveLength);

        curve.getPointAt(u, sliceP[s]);
        curve.getTangentAt(u, tmpTan).normalize();

        sliceR[s].crossVectors(worldUp, tmpTan);
        if (sliceR[s].lengthSq() < 1e-6) {
          sliceR[s].set(1, 0, 0);
        } else {
          sliceR[s].normalize();
        }
        sliceU[s].crossVectors(tmpTan, sliceR[s]).normalize();
      }
    } else {
      curve.getPointAt(progress, tmpPos);
      curve.getTangentAt(progress, tmpTan).normalize();
      tmpRight.crossVectors(worldUp, tmpTan).normalize();
      tmpUp.crossVectors(tmpTan, tmpRight).normalize();
    }

    for (let v = 0; v < vertCount; v++) {
      const i = v * 3;
      let lx = restPositions[i];
      let ly = restPositions[i + 1];
      let lz = restPositions[i + 2];

      if (animConfig.flippers) {
        const fMask = flipperMasks[v];
        if (fMask > 0.001) {
          const fSpan = flipperSpans[v];
          const side = lx >= 0 ? 1 : -1;
          const pivotX = side * 0.36;
          const pivotY = -0.14;
          const angle = Math.sin(t * 2.1 - fSpan * 0.9) * 0.42 * fMask;
          const rot = side * angle;
          const dx = lx - pivotX;
          const dy = ly - pivotY;
          const c = Math.cos(rot);
          const s = Math.sin(rot);
          lx = pivotX + dx * c - dy * s;
          ly = pivotY + dx * s + dy * c;
          lz += Math.cos(t * 2.1 - fSpan * 0.9) * 0.14 * fSpan * fMask;
        }
      }

      const frac = (lz - zMin) / zSpan;
      if (animConfig.tailWave) {
        ly += Math.sin(t * 3.0 - frac * 3.6) * Math.pow(Math.max(0, frac), 1.75) * 0.24;

        const flMask = flukeMasks[v];
        if (flMask > 0.001) {
          const flSpan = flukeSpans[v];
          const tipPhase = t * 3.0 - 3.6 - 0.85 - flSpan * 0.75;
          ly += Math.sin(tipPhase) * Math.pow(flSpan, 1.35) * 0.28 * flMask;
          lz += Math.cos(tipPhase) * 0.09 * flSpan * flMask;
        }
      }

      const x = lx * WHALE_SCALE;
      const y = ly * WHALE_SCALE;

      if (animConfig.spineBend) {
        const sFrac = Math.max(0, Math.min(1, (lz - zMin) / zSpan));
        const fIdx = Math.min(SPINE_SLICES - 1e-5, sFrac * SPINE_SLICES);
        const i0 = fIdx | 0;
        const i1 = i0 + 1;
        const alpha = fIdx - i0;

        const p0 = sliceP[i0], p1 = sliceP[i1];
        const r0 = sliceR[i0], r1 = sliceR[i1];
        const u0 = sliceU[i0], u1 = sliceU[i1];

        out[i]     = (p0.x + (p1.x - p0.x) * alpha) + (r0.x + (r1.x - r0.x) * alpha) * x + (u0.x + (u1.x - u0.x) * alpha) * y;
        out[i + 1] = (p0.y + (p1.y - p0.y) * alpha) + (r0.y + (r1.y - r0.y) * alpha) * x + (u0.y + (u1.y - u0.y) * alpha) * y;
        out[i + 2] = (p0.z + (p1.z - p0.z) * alpha) + (r0.z + (r1.z - r0.z) * alpha) * x + (u0.z + (u1.z - u0.z) * alpha) * y;
      } else {
        const zScaled = lz * WHALE_SCALE;
        out[i]     = tmpPos.x + tmpRight.x * x + tmpUp.x * y + tmpTan.x * zScaled;
        out[i + 1] = tmpPos.y + tmpRight.y * x + tmpUp.y * y + tmpTan.y * zScaled;
        out[i + 2] = tmpPos.z + tmpRight.z * x + tmpUp.z * y + tmpTan.z * zScaled;
      }
    }

    posAttr.needsUpdate = true;

    if (tailLeftVert >= 0 && tailRightVert >= 0) {
      const li = tailLeftVert * 3;
      const ri = tailRightVert * 3;
      spawnWakeParticle(out[li], out[li + 1], out[li + 2]);
      spawnWakeParticle(out[ri], out[ri + 1], out[ri + 2]);
    }
  }

  // =========================================================================
  // 6. MINIMIZED CONTROLS UI WIRING
  // =========================================================================
  const toggleBtn = document.getElementById("controls-toggle");
  const panel = document.getElementById("controls-panel");
  if (toggleBtn && panel) {
    toggleBtn.addEventListener("click", () => {
      const open = panel.classList.toggle("is-open");
      toggleBtn.setAttribute("aria-expanded", String(open));
    });
  }

  const speedSlider = document.getElementById("speed-slider");
  const speedValue = document.getElementById("speed-value");
  if (speedSlider && speedValue) {
    speedSlider.addEventListener("input", () => {
      const val = parseFloat(speedSlider.value);
      animConfig.speedMultiplier = val;
      speedValue.textContent = `${val.toFixed(1)}\u00d7`;
    });
  }

  const bindToggle = (id, handler) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener("change", () => handler(el.checked));
  };

  bindToggle("toggle-spine", (v) => { animConfig.spineBend = v; });
  bindToggle("toggle-flippers", (v) => { animConfig.flippers = v; });
  bindToggle("toggle-tail", (v) => { animConfig.tailWave = v; });
  bindToggle("toggle-constellations", (v) => {
    animConfig.showConstellations = v;
    constellationsGroup.visible = v;
  });
  bindToggle("toggle-path", (v) => {
    animConfig.showPath = v;
    pathLine.visible = v;
  });

  const resetBtn = document.getElementById("btn-reset-view");
  if (resetBtn) {
    resetBtn.addEventListener("click", () => controls.reset());
  }

  // =========================================================================
  // 7. ANIMATION LOOP & GALLERY VISIBILITY INTEGRATION
  // =========================================================================
  const clock = new THREE.Clock();
  let simTime = 0;
  let progress = 0.0;
  let isPaused = false;

  function renderFrame() {
    controls.update();
    const dt = Math.min(clock.getDelta(), 0.05);
    simTime += dt;

    nebulaUniforms.uTime.value = simTime;
    starUniforms.uTime.value = simTime;
    starField.rotation.y = simTime * 0.004;

    if (animConfig.showConstellations) {
      for (let i = 0; i < constellations.length; i++) {
        constellations[i].update(simTime);
      }
    }

    const cAttr = currentGeo.attributes.position;
    const cArr = cAttr.array;
    for (let i = 0; i < currentCount; i++) {
      const m = currentMeta[i];
      m.u = wrap01(m.u - m.driftSpeed * dt);
      curve.getPointAt(m.u, tmpP);
      cArr[i * 3]     = tmpP.x + m.spreadX;
      cArr[i * 3 + 1] = tmpP.y + m.spreadY + Math.sin(simTime + i) * 0.35;
      cArr[i * 3 + 2] = tmpP.z + m.spreadZ;
    }
    cAttr.needsUpdate = true;

    const wAttr = wakeGeo.attributes.position;
    const wArr = wAttr.array;
    for (let i = 0; i < wakeCount; i++) {
      if (wakeLife[i] > 0) {
        wakeLife[i] -= dt * 0.55;
        wArr[i * 3]     += wakeVel[i * 3];
        wArr[i * 3 + 1] += wakeVel[i * 3 + 1];
        wArr[i * 3 + 2] += wakeVel[i * 3 + 2];
        if (wakeLife[i] <= 0) {
          wArr[i * 3 + 1] = 9999;
        }
      }
    }
    wAttr.needsUpdate = true;

    const speed = 0.1 * animConfig.speedMultiplier;
    progress = wrap01(progress - dt * speed);
    updateProceduralWhale(progress, simTime);

    renderer.render(scene, camera);
  }

  function startLoop() {
    clock.getDelta();
    renderer.setAnimationLoop(renderFrame);
  }

  function stopLoop() {
    renderer.setAnimationLoop(null);
  }

  window.addEventListener("message", (e) => {
    if (location.origin !== "null" && e.origin !== location.origin) return;
    if (!e.data || e.data.type !== "gallery:visibility" || typeof e.data.visible !== "boolean") return;
    const nextPaused = !e.data.visible;
    if (nextPaused === isPaused) return;
    isPaused = nextPaused;
    if (isPaused) {
      stopLoop();
    } else {
      startLoop();
    }
  });

  fetch("./whale.glb")
    .then((res) => {
      if (!res.ok) throw new Error(`Failed to load whale.glb (${res.status})`);
      return res.arrayBuffer();
    })
    .then((buf) => {
      setupWhale(buf);
      updateProceduralWhale(progress, simTime);
      renderer.render(scene, camera);
      if (!isPaused) startLoop();
    })
    .catch((err) => {
      console.error("[cosmic-whale]", err);
      renderer.render(scene, camera);
      if (!isPaused) startLoop();
    });
})();
