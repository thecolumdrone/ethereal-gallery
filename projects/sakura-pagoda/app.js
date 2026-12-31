(function () {
  'use strict';

  // =========================================================================
  // 1. 128×128×128 VOXEL GRID & MATERIAL PALETTE
  // =========================================================================
  const SIZE = 128;
  const HALF = SIZE >> 1; // 64
  const grid = new Uint8Array(SIZE * SIZE * SIZE);

  // Material IDs
  const MAT = {
    AIR: 0,
    EARTH_DEEP: 1,
    EARTH_MID: 2,
    GRASS_DARK: 3,
    GRASS_MID: 4,
    GRASS_LIGHT: 5,
    MOSS: 6,
    STONE_DARK: 7,
    STONE_MID: 8,
    STONE_LIGHT: 9,
    GRAVEL: 10,
    SAND: 11,
    WATER: 12,
    LILY_PAD: 13,
    KOI_ORANGE: 14,
    KOI_WHITE: 15,
    VERMILION: 16,
    VERMILION_DARK: 17,
    PLASTER: 18,
    PLASTER_SHADE: 19,
    WOOD_DARK: 20,
    WOOD_MID: 21,
    ROOF_TILE_DARK: 22,
    ROOF_TILE_MID: 23,
    ROOF_TRIM: 24,
    GOLD_SPIRE: 25,
    GOLD_DARK: 26,
    TRUNK_DARK: 27,
    TRUNK_MID: 28,
    SAKURA_DEEP: 29,
    SAKURA_MID: 30,
    SAKURA_LIGHT: 31,
    SAKURA_WHITE: 32,
    PETAL_FALLEN: 33,
    EMISSIVE_SHOJI: 34,
    EMISSIVE_LANTERN: 35,
    SNOW: 36,
    WATER_FOAM: 37
  };

  // Palette RGB (normalized 0..1)
  const PALETTE = {};
  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }

  PALETTE[MAT.EARTH_DEEP]       = hexToRgb('#4a3728');
  PALETTE[MAT.EARTH_MID]        = hexToRgb('#654a36');
  PALETTE[MAT.GRASS_DARK]       = hexToRgb('#4e7c44');
  PALETTE[MAT.GRASS_MID]        = hexToRgb('#629651');
  PALETTE[MAT.GRASS_LIGHT]      = hexToRgb('#78ad5f');
  PALETTE[MAT.MOSS]             = hexToRgb('#598542');
  PALETTE[MAT.STONE_DARK]       = hexToRgb('#636870');
  PALETTE[MAT.STONE_MID]        = hexToRgb('#80868f');
  PALETTE[MAT.STONE_LIGHT]      = hexToRgb('#a4aab3');
  PALETTE[MAT.GRAVEL]           = hexToRgb('#cfc9be');
  PALETTE[MAT.SAND]             = hexToRgb('#c5b699');
  PALETTE[MAT.WATER]            = hexToRgb('#3fa7c4');
  PALETTE[MAT.LILY_PAD]         = hexToRgb('#488c4b');
  PALETTE[MAT.KOI_ORANGE]       = hexToRgb('#f97316');
  PALETTE[MAT.KOI_WHITE]        = hexToRgb('#fff7ed');
  PALETTE[MAT.VERMILION]        = hexToRgb('#c9342b');
  PALETTE[MAT.VERMILION_DARK]   = hexToRgb('#9c231c');
  PALETTE[MAT.PLASTER]          = hexToRgb('#f4efe6');
  PALETTE[MAT.PLASTER_SHADE]    = hexToRgb('#e2dacd');
  PALETTE[MAT.WOOD_DARK]        = hexToRgb('#472e22');
  PALETTE[MAT.WOOD_MID]         = hexToRgb('#6b4632');
  PALETTE[MAT.ROOF_TILE_DARK]   = hexToRgb('#2d333d');
  PALETTE[MAT.ROOF_TILE_MID]    = hexToRgb('#3f4754');
  PALETTE[MAT.ROOF_TRIM]        = hexToRgb('#c7b89c');
  PALETTE[MAT.GOLD_SPIRE]       = hexToRgb('#f5c542');
  PALETTE[MAT.GOLD_DARK]        = hexToRgb('#c99422');
  PALETTE[MAT.TRUNK_DARK]       = hexToRgb('#3d2922');
  PALETTE[MAT.TRUNK_MID]        = hexToRgb('#593d32');
  PALETTE[MAT.SAKURA_DEEP]      = hexToRgb('#e5789e');
  PALETTE[MAT.SAKURA_MID]       = hexToRgb('#f5a3be');
  PALETTE[MAT.SAKURA_LIGHT]     = hexToRgb('#fbc8da');
  PALETTE[MAT.SAKURA_WHITE]     = hexToRgb('#fff0f6');
  PALETTE[MAT.PETAL_FALLEN]     = hexToRgb('#f9b4cb');
  PALETTE[MAT.EMISSIVE_SHOJI]   = hexToRgb('#ffe5a3');
  PALETTE[MAT.EMISSIVE_LANTERN] = hexToRgb('#ffcf70');
  PALETTE[MAT.SNOW]             = hexToRgb('#f2f6fc');
  PALETTE[MAT.WATER_FOAM]       = hexToRgb('#bce8f5');

  // Deterministic PRNG (Mulberry32) for consistent scenic artistry
  let rngState = 20260412;
  function rand() {
    rngState |= 0;
    rngState = (rngState + 0x6d2b79f5) | 0;
    let t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function hash2D(x, z) {
    let h = (x * 374761393 + z * 668265263) ^ 0x5bf03635;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function setVoxel(x, y, z, mat) {
    x = x | 0; y = y | 0; z = z | 0;
    if (x < 0 || x >= SIZE || y < 0 || y >= SIZE || z < 0 || z >= SIZE) return;
    grid[x + (z << 7) + (y << 14)] = mat;
  }

  function getVoxel(x, y, z) {
    x = x | 0; y = y | 0; z = z | 0;
    if (x < 0 || x >= SIZE || y < 0 || y >= SIZE || z < 0 || z >= SIZE) return MAT.AIR;
    return grid[x + (z << 7) + (y << 14)];
  }

  function fillBox(x0, y0, z0, x1, y1, z1, mat) {
    const minX = Math.max(0, Math.min(x0, x1) | 0);
    const maxX = Math.min(SIZE - 1, Math.max(x0, x1) | 0);
    const minY = Math.max(0, Math.min(y0, y1) | 0);
    const maxY = Math.min(SIZE - 1, Math.max(y0, y1) | 0);
    const minZ = Math.max(0, Math.min(z0, z1) | 0);
    const maxZ = Math.min(SIZE - 1, Math.max(z0, z1) | 0);
    for (let y = minY; y <= maxY; y++) {
      for (let z = minZ; z <= maxZ; z++) {
        const rowOffset = (z << 7) + (y << 14);
        for (let x = minX; x <= maxX; x++) {
          grid[x + rowOffset] = mat;
        }
      }
    }
  }

  // =========================================================================
  // 2. PROCEDURAL 128×128×128 SCENE GENERATION
  // =========================================================================
  function buildSceneVoxels() {
    const groundY = 14;
    const waterY = 12;
    const pondDepth = 8;

    // Helper: smoothstep for natural terrain transitions
    function smoothstep(edge0, edge1, val) {
      const t = Math.max(0, Math.min(1, (val - edge0) / (edge1 - edge0)));
      return t * t * (3 - 2 * t);
    }

    // Helper: organic round island radius at polar angle `a`
    function getIslandRadius(a) {
      return 54.0
        + Math.sin(a * 3 + 0.4) * 2.8
        + Math.cos(a * 5 - 0.8) * 1.9
        + Math.sin(a * 7 + 1.7) * 1.1;
    }

    // Mountain peaks wrapping organically around the back crescent of the pagoda
    const mountainPeaks = [
      { x: 64,  z: 18, r: 17, h: 38 }, // Grand center-back snow-dusted peak
      { x: 34,  z: 25, r: 16, h: 29 }, // Back-left rocky peak
      { x: 94,  z: 26, r: 16, h: 26 }, // Back-right rocky peak
      { x: 18,  z: 45, r: 13, h: 15 }, // Left shoulder hill
      { x: 109, z: 47, r: 13, h: 14 }  // Right shoulder hill
    ];

    // 2.1 Organic Round Island Base, Sculpted Underside, Mountains & Koi Pond
    for (let z = 2; z < SIZE - 2; z++) {
      for (let x = 2; x < SIZE - 2; x++) {
        const dx = x - 63.5;
        const dz = z - 63.5;
        const dist = Math.hypot(dx, dz);
        const angle = Math.atan2(dz, dx);
        const organicR = getIslandRadius(angle);
        if (dist > organicR) continue;

        const edgeT = dist / organicR; // 0 at center -> 1 at organic rim
        const h = hash2D(x, z);

        // Sculpted, rounded rocky underside (tapering organically toward the rim)
        const cragNoise = Math.sin(x * 0.22 + z * 0.19) * 1.6 + Math.cos(x * 0.35 - z * 0.28) * 1.1;
        const rimLift = edgeT > 0.58 ? Math.pow((edgeT - 0.58) / 0.42, 1.75) * 11.5 : 0;
        const bottomY = Math.max(1, Math.min(groundY - 2, Math.round(2.5 + rimLift + cragNoise)));

        // Winding koi pond in the front garden (kept cleanly inside the organic shoreline)
        const pondCenterZ = 88 + Math.sin((x - 18) * 0.068) * 9.5;
        const pondHalfW = 9.5 + Math.sin(x * 0.09 + 1.1) * 2.8;
        const inPondBounds = x > 18 && x < 106 && edgeT < 0.88;
        const distPond = Math.abs(z - pondCenterZ);
        const isPond = inPondBounds && distPond < pondHalfW;
        const isShore = inPondBounds && distPond < pondHalfW + 2.4 && !isPond;

        // Compute organic mountain elevation in the back crescent
        let mtnH = 0;
        for (let p = 0; p < mountainPeaks.length; p++) {
          const pk = mountainPeaks[p];
          const pd = Math.hypot(x - pk.x, z - pk.z);
          if (pd < pk.r * 1.45) {
            const n = pd / pk.r;
            // Layered conical + Gaussian profile for realistic Japanese mountain silhouettes
            const peakVal = pk.h * Math.exp(-n * n * 1.55);
            if (peakVal > mtnH) mtnH = peakVal;
            else mtnH += peakVal * 0.22;
          }
        }

        // Organic ridge roughness & gentle rolling garden hills
        const ridgeNoise = Math.sin(x * 0.16 + z * 0.12) * 2.0 + Math.cos(x * 0.28 - z * 0.22) * 1.2;
        const gentleRoll = Math.sin(x * 0.09) * Math.cos(z * 0.09) * 0.8;

        // Smoothly carve a flat valley around the pagoda courtyard & front pond/bridge
        const distPagoda = Math.hypot(x - 64, z - 53);
        const pagodaClear = smoothstep(23, 32, distPagoda);
        const rimTaper = 1.0 - smoothstep(0.84, 0.99, edgeT);

        let topY = groundY;
        if (!isPond && !isShore) {
          const addedElev = mtnH > 1.2
            ? (mtnH + ridgeNoise) * pagodaClear * rimTaper
            : Math.max(0, gentleRoll * pagodaClear * rimTaper);
          topY = Math.min(SIZE - 8, groundY + Math.max(0, Math.round(addedElev)));
        }

        if (isPond) {
          const pBottom = Math.min(bottomY, pondDepth - 1);
          for (let y = pBottom; y < pondDepth; y++) {
            setVoxel(x, y, z, y < 5 ? MAT.STONE_DARK : MAT.EARTH_MID);
          }
          setVoxel(x, pondDepth, z, h > 0.72 ? MAT.STONE_MID : MAT.SAND);
          for (let y = pondDepth + 1; y <= waterY; y++) {
            setVoxel(x, y, z, MAT.WATER);
          }
        } else {
          // Layered rocky underside -> earth -> mountain stone -> grass/snow surface
          for (let y = bottomY; y < topY; y++) {
            if (y <= bottomY + 2 || (edgeT > 0.86 && y < groundY - 1)) {
              setVoxel(x, y, z, h > 0.5 ? MAT.STONE_DARK : MAT.STONE_MID);
            } else if (y < groundY - 2) {
              setVoxel(x, y, z, y < 6 ? MAT.EARTH_DEEP : MAT.EARTH_MID);
            } else if (y > groundY + 4) {
              const sMat = h < 0.35 ? MAT.STONE_DARK : (h < 0.75 ? MAT.STONE_MID : MAT.STONE_LIGHT);
              setVoxel(x, y, z, sMat);
            } else {
              setVoxel(x, y, z, MAT.EARTH_MID);
            }
          }

          // Surface material based on elevation & slope
          if (isShore) {
            setVoxel(x, topY, z, h > 0.55 ? MAT.STONE_MID : (h > 0.25 ? MAT.STONE_DARK : MAT.MOSS));
            if (h > 0.84) setVoxel(x, topY + 1, z, MAT.STONE_LIGHT);
          } else if (topY >= 41 + Math.round(h * 3)) {
            // Snow-dusted mountain summits
            setVoxel(x, topY, z, MAT.SNOW);
          } else if (topY >= groundY + 11) {
            // Craggy alpine stone with mossy crevices
            const rMat = h < 0.25 ? MAT.MOSS : (h < 0.65 ? MAT.STONE_MID : MAT.STONE_LIGHT);
            setVoxel(x, topY, z, rMat);
          } else if (edgeT > 0.94 && h > 0.45) {
            // Natural mossy boulder rim along the island edge
            setVoxel(x, topY, z, h > 0.72 ? MAT.STONE_MID : MAT.MOSS);
          } else {
            const gMat = h < 0.32 ? MAT.GRASS_DARK : (h < 0.76 ? MAT.GRASS_MID : MAT.GRASS_LIGHT);
            setVoxel(x, topY, z, gMat);
          }
        }
      }
    }

    // 2.1b Mountain Spring Cascade on the Back-Left Cliff
    for (let step = 0; step <= 18; step++) {
      const wz = 29 + step;
      const wx = 38 + Math.round(Math.sin(step * 0.28) * 1.5);
      // Find surface height along cascade
      let surfY = groundY;
      for (let sy = 50; sy >= groundY; sy--) {
        if (getVoxel(wx, sy, wz) !== MAT.AIR) {
          surfY = sy;
          break;
        }
      }
      if (surfY > groundY + 1) {
        setVoxel(wx, surfY, wz, step % 3 === 0 ? MAT.WATER_FOAM : MAT.WATER);
        setVoxel(wx + 1, surfY, wz, MAT.WATER);
      } else if (step > 10) {
        // Small misty spring pool at the foot of the cliff
        for (let dz = -2; dz <= 2; dz++) {
          for (let dx = -2; dx <= 2; dx++) {
            if (dx * dx + dz * dz <= 5) {
              setVoxel(wx + dx, groundY, wz + dz, (dx === 0 && dz === 0) ? MAT.WATER_FOAM : MAT.WATER);
            }
          }
        }
        break;
      }
    }

    // 2.2 Garden Gravel Path & Stepping Stones (from front overlook -> bridge -> pagoda stairs)
    for (let z = 68; z <= 113; z++) {
      const pathCx = 64 + Math.round(Math.sin((z - 68) * 0.08) * 3);
      for (let x = pathCx - 4; x <= pathCx + 4; x++) {
        if (getVoxel(x, groundY, z) !== MAT.AIR && getVoxel(x, waterY, z) !== MAT.WATER) {
          const isBorder = Math.abs(x - pathCx) === 4;
          setVoxel(x, groundY, z, isBorder ? MAT.STONE_DARK : MAT.GRAVEL);
        }
      }
    }

    // Lily pads & Koi fish in the pond
    const lilyPositions = [
      [28, 92], [35, 95], [44, 96], [82, 86], [90, 82], [97, 84], [50, 99]
    ];
    for (const [lx, lz] of lilyPositions) {
      for (let dz = -2; dz <= 2; dz++) {
        for (let dx = -2; dx <= 2; dx++) {
          if (dx * dx + dz * dz <= 4 && !(dx === 2 && dz === 0)) {
            if (getVoxel(lx + dx, waterY, lz + dz) === MAT.WATER) {
              setVoxel(lx + dx, waterY, lz + dz, MAT.LILY_PAD);
            }
          }
        }
      }
    }

    const koiPositions = [
      [38, 91, 1], [48, 93, -1], [86, 85, 1], [76, 89, -1]
    ];
    for (const [kx, kz, dir] of koiPositions) {
      if (getVoxel(kx, waterY - 1, kz) === MAT.WATER) {
        setVoxel(kx, waterY - 1, kz, MAT.KOI_ORANGE);
        setVoxel(kx + dir, waterY - 1, kz, MAT.KOI_WHITE);
        setVoxel(kx + dir * 2, waterY - 1, kz, MAT.KOI_ORANGE);
      }
    }

    // 2.3 Arched Vermilion Footbridge across the Koi Pond
    const bridgeCx = 64;
    const bridgeZStart = 80;
    const bridgeZEnd = 104;
    for (let z = bridgeZStart; z <= bridgeZEnd; z++) {
      const t = (z - bridgeZStart) / (bridgeZEnd - bridgeZStart); // 0..1
      const arch = Math.round(Math.sin(t * Math.PI) * 5.2);
      const deckY = groundY + arch;

      for (let x = bridgeCx - 5; x <= bridgeCx + 5; x++) {
        // Deck planks
        setVoxel(x, deckY, z, (z % 2 === 0) ? MAT.WOOD_MID : MAT.WOOD_DARK);
        // Underside arch beam
        if (Math.abs(x - bridgeCx) === 5) {
          setVoxel(x, deckY - 1, z, MAT.VERMILION_DARK);
          // Side railings
          setVoxel(x, deckY + 2, z, MAT.VERMILION);
          setVoxel(x, deckY + 3, z, MAT.VERMILION);
          // Vertical balusters & corner posts with gold caps
          if (z === bridgeZStart || z === bridgeZEnd || z === 92 || z % 4 === 0) {
            setVoxel(x, deckY + 1, z, MAT.VERMILION);
            setVoxel(x, deckY + 4, z, MAT.VERMILION);
            if (z === bridgeZStart || z === bridgeZEnd || z === 92) {
              setVoxel(x, deckY + 5, z, MAT.GOLD_SPIRE);
            }
          }
        }
      }
    }

    // 2.4 Mossy Stone Ishigaki Foundation & Stairs for the Pagoda
    const pagCx = 64;
    const pagCz = 52;
    const baseY = groundY + 1; // 15
    const foundationH = 7;     // 15..21

    for (let dy = 0; dy < foundationH; dy++) {
      const y = baseY + dy;
      const halfW = 22 - Math.floor(dy * 0.45);
      for (let z = pagCz - halfW; z <= pagCz + halfW; z++) {
        for (let x = pagCx - halfW; x <= pagCx + halfW; x++) {
          const isEdge = Math.abs(x - pagCx) >= halfW - 1 || Math.abs(z - pagCz) >= halfW - 1;
          if (isEdge || dy === foundationH - 1) {
            const h = hash2D(x * 3 + dy, z * 5 + dy);
            let m = MAT.STONE_MID;
            if (dy === foundationH - 1) {
              m = (Math.abs(x - pagCx) === halfW || Math.abs(z - pagCz) === halfW)
                ? MAT.STONE_LIGHT : MAT.GRAVEL;
            } else if (h < 0.22) {
              m = MAT.STONE_DARK;
            } else if (h > 0.84 && dy < 3) {
              m = MAT.MOSS;
            } else if (h > 0.72) {
              m = MAT.STONE_LIGHT;
            }
            setVoxel(x, y, z, m);
          } else {
            setVoxel(x, y, z, MAT.STONE_DARK);
          }
        }
      }
    }

    // Front stone staircase ascending to the pagoda deck
    for (let step = 0; step < foundationH; step++) {
      const sy = baseY + step;
      const sz = pagCz + 22 + (foundationH - 1 - step);
      for (let x = pagCx - 5; x <= pagCx + 5; x++) {
        const isRail = Math.abs(x - pagCx) === 5;
        for (let fy = baseY; fy <= sy; fy++) {
          setVoxel(x, fy, sz, isRail ? MAT.STONE_DARK : MAT.STONE_LIGHT);
        }
        if (isRail) {
          setVoxel(x, sy + 1, sz, MAT.STONE_MID);
        }
      }
    }

    // 2.5 Five-Story Japanese Pagoda (Gojū-no-tō)
    const tiers = [
      { y: 22, bodyHalf: 13, wallH: 11, roofOverhang: 8, roofH: 5 },
      { y: 38, bodyHalf: 11, wallH: 10, roofOverhang: 7, roofH: 5 },
      { y: 53, bodyHalf: 9,  wallH: 9,  roofOverhang: 7, roofH: 5 },
      { y: 67, bodyHalf: 8,  wallH: 8,  roofOverhang: 6, roofH: 4 },
      { y: 79, bodyHalf: 6,  wallH: 8,  roofOverhang: 6, roofH: 5 }
    ];

    for (let tIdx = 0; tIdx < tiers.length; tIdx++) {
      const t = tiers[tIdx];
      const bH = t.bodyHalf;
      const y0 = t.y;
      const yTop = y0 + t.wallH - 1;

      // Balcony / Veranda railing around each tier
      const balH = bH + 2;
      for (let z = pagCz - balH; z <= pagCz + balH; z++) {
        for (let x = pagCx - balH; x <= pagCx + balH; x++) {
          const dx = Math.abs(x - pagCx);
          const dz = Math.abs(z - pagCz);
          if (dx >= bH || dz >= bH) {
            setVoxel(x, y0, z, MAT.WOOD_DARK);
            if (dx === balH || dz === balH) {
              setVoxel(x, y0 + 2, z, MAT.VERMILION);
              if ((x + z) % 3 === 0 || (dx === balH && dz === balH)) {
                setVoxel(x, y0 + 1, z, MAT.VERMILION_DARK);
              }
            }
          }
        }
      }

      // Pagoda Story Body (Vermilion Pillars + Cream Plaster + Glowing Shoji Windows)
      for (let y = y0; y <= yTop; y++) {
        for (let z = pagCz - bH; z <= pagCz + bH; z++) {
          for (let x = pagCx - bH; x <= pagCx + bH; x++) {
            const dx = Math.abs(x - pagCx);
            const dz = Math.abs(z - pagCz);
            if (dx < bH && dz < bH) continue;

            const isCorner = dx === bH && dz === bH;
            const isTopBeam = y === yTop || y === y0;
            const isPillar =
              isCorner ||
              (dx === bH && (dz === Math.floor(bH / 2))) ||
              (dz === bH && (dx === Math.floor(bH / 2)));

            const winHalf = Math.max(2, Math.floor(bH * 0.32));
            const inWinY = y >= y0 + 2 && y <= yTop - 2;
            const isWindow =
              inWinY &&
              ((dz === bH && dx <= winHalf) || (dx === bH && dz <= winHalf));

            if (isCorner || isTopBeam || isPillar) {
              setVoxel(x, y, z, y === yTop ? MAT.VERMILION_DARK : MAT.VERMILION);
            } else if (isWindow) {
              const isLattice = (y - y0) % 3 === 0 || (dx === 0 && dz === bH) || (dz === 0 && dx === bH);
              setVoxel(x, y, z, isLattice ? MAT.WOOD_DARK : MAT.EMISSIVE_SHOJI);
            } else {
              setVoxel(x, y, z, (y === yTop - 1) ? MAT.PLASTER_SHADE : MAT.PLASTER);
            }
          }
        }
      }

      // Decorative brackets (tokyō) directly under roof eaves
      const bracketY = yTop + 1;
      for (let z = pagCz - bH - 2; z <= pagCz + bH + 2; z++) {
        for (let x = pagCx - bH - 2; x <= pagCx + bH + 2; x++) {
          const dx = Math.abs(x - pagCx);
          const dz = Math.abs(z - pagCz);
          if ((dx === bH + 1 || dz === bH + 1) && ((x + z) % 2 === 0)) {
            setVoxel(x, bracketY, z, MAT.VERMILION_DARK);
          }
        }
      }

      // Curved Upturned Pagoda Roof (Irimoya-style flared eaves)
      const roofBaseY = yTop + 1;
      const maxSpan = bH + t.roofOverhang;

      for (let ry = 0; ry < t.roofH; ry++) {
        const frac = ry / Math.max(1, t.roofH - 1);
        const span = Math.round(maxSpan - frac * (t.roofOverhang + 2));

        for (let z = pagCz - span; z <= pagCz + span; z++) {
          for (let x = pagCx - span; x <= pagCx + span; x++) {
            const dx = Math.abs(x - pagCx);
            const dz = Math.abs(z - pagCz);
            const maxD = Math.max(dx, dz);
            const minD = Math.min(dx, dz);

            if (ry < t.roofH - 1 && maxD < span - 2) continue;

            const cornerFactor = (maxD > bH + 1) ? (minD / Math.max(1, maxD)) : 0;
            const flareLift = (ry <= 1 && maxD >= span - 2 && cornerFactor > 0.68)
              ? Math.round((cornerFactor - 0.62) * 5.2)
              : 0;

            const finalY = roofBaseY + ry + flareLift;
            const isRidge = Math.abs(dx - dz) <= 1 && maxD >= bH;
            const isEaveEdge = maxD === span && ry === 0;

            let roofMat = ((x + z) % 2 === 0) ? MAT.ROOF_TILE_DARK : MAT.ROOF_TILE_MID;
            if (isEaveEdge) {
              roofMat = MAT.ROOF_TRIM;
            } else if (isRidge) {
              roofMat = MAT.ROOF_TILE_MID;
            }

            setVoxel(x, finalY, z, roofMat);
            if (flareLift > 0) {
              setVoxel(x, finalY - 1, z, MAT.WOOD_DARK);
            }
          }
        }
      }

      // Hanging brass corner bells (fūtaku) on the lower 4 eaves
      const bellY = roofBaseY - 1;
      const bellOff = maxSpan - 1;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          setVoxel(pagCx + sx * bellOff, bellY, pagCz + sz * bellOff, MAT.GOLD_DARK);
          setVoxel(pagCx + sx * bellOff, bellY - 1, pagCz + sz * bellOff, MAT.GOLD_SPIRE);
        }
      }
    }

    // 2.6 Top Pyramid Cap & Golden Sōrin Spire (reaching y ~ 121)
    const topTier = tiers[tiers.length - 1];
    const spireBaseY = topTier.y + topTier.wallH + topTier.roofH;

    for (let dy = 0; dy < 5; dy++) {
      const r = 5 - dy;
      fillBox(pagCx - r, spireBaseY + dy, pagCz - r, pagCx + r, spireBaseY + dy, pagCz + r,
        dy === 4 ? MAT.GOLD_DARK : MAT.ROOF_TILE_DARK);
    }

    fillBox(pagCx - 2, spireBaseY + 5, pagCz - 2, pagCx + 2, spireBaseY + 6, pagCz + 2, MAT.GOLD_DARK);
    fillBox(pagCx - 1, spireBaseY + 7, pagCz - 1, pagCx + 1, spireBaseY + 8, pagCz + 1, MAT.GOLD_SPIRE);

    for (let y = spireBaseY + 9; y <= spireBaseY + 28; y++) {
      setVoxel(pagCx, y, pagCz, MAT.GOLD_SPIRE);
      const relY = y - (spireBaseY + 9);
      if (relY % 2 === 0 && relY <= 16) {
        setVoxel(pagCx - 1, y, pagCz, MAT.GOLD_DARK);
        setVoxel(pagCx + 1, y, pagCz, MAT.GOLD_DARK);
        setVoxel(pagCx, y, pagCz - 1, MAT.GOLD_DARK);
        setVoxel(pagCx, y, pagCz + 1, MAT.GOLD_DARK);
      }
    }
    setVoxel(pagCx - 1, spireBaseY + 25, pagCz, MAT.GOLD_SPIRE);
    setVoxel(pagCx + 1, spireBaseY + 25, pagCz, MAT.GOLD_SPIRE);
    setVoxel(pagCx, spireBaseY + 29, pagCz, MAT.GOLD_SPIRE);
    setVoxel(pagCx, spireBaseY + 30, pagCz, MAT.EMISSIVE_LANTERN);

    // 2.7 Traditional Stone Lanterns (Tōrō) along Path & Pagoda Courtyard
    function buildStoneLantern(lx, lz) {
      let ly = groundY + 1;
      while (ly < 30 && getVoxel(lx, ly, lz) !== MAT.AIR) ly++;
      fillBox(lx - 1, ly, lz - 1, lx + 1, ly, lz + 1, MAT.STONE_DARK);
      setVoxel(lx, ly + 1, lz, MAT.STONE_MID);
      setVoxel(lx, ly + 2, lz, MAT.STONE_MID);
      setVoxel(lx, ly + 3, lz, MAT.STONE_MID);
      fillBox(lx - 1, ly + 4, lz - 1, lx + 1, ly + 4, lz + 1, MAT.STONE_LIGHT);
      setVoxel(lx, ly + 5, lz, MAT.EMISSIVE_LANTERN);
      fillBox(lx - 1, ly + 6, lz - 1, lx + 1, ly + 6, lz + 1, MAT.STONE_DARK);
      setVoxel(lx, ly + 7, lz, MAT.STONE_MID);
    }

    buildStoneLantern(54, 76);
    buildStoneLantern(74, 76);
    buildStoneLantern(55, 110);
    buildStoneLantern(73, 110);
    buildStoneLantern(40, 62);
    buildStoneLantern(88, 62);

    // 2.8 Four Sculptural Cherry Blossom (Sakura) Trees
    function drawVoxelLine(x0, y0, z0, x1, y1, z1, radius, mat) {
      const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), 1) * 2;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const cx = Math.round(x0 + (x1 - x0) * t);
        const cy = Math.round(y0 + (y1 - y0) * t);
        const cz = Math.round(z0 + (z1 - z0) * t);
        const r = Math.max(0, Math.round(radius * (1 - t * 0.45)));
        for (let dy = -r; dy <= r; dy++) {
          for (let dz = -r; dz <= r; dz++) {
            for (let dx = -r; dx <= r; dx++) {
              if (dx * dx + dy * dy + dz * dz <= r * r + 0.5) {
                setVoxel(cx + dx, cy + dy, cz + dz, ((cx + cy + cz) & 1) ? mat : MAT.TRUNK_MID);
              }
            }
          }
        }
      }
    }

    function addSakuraBlossomCloud(cx, cy, cz, rx, ry, rz) {
      for (let dy = -ry; dy <= ry; dy++) {
        for (let dz = -rz; dz <= rz; dz++) {
          for (let dx = -rx; dx <= rx; dx++) {
            const nx = dx / rx;
            const ny = dy / ry;
            const nz = dz / rz;
            const dist = nx * nx + ny * ny + nz * nz;
            if (dist > 1.0) continue;
            const rVal = rand();
            if (dist > 0.72 && rVal < 0.48) continue;
            if (getVoxel(cx + dx, cy + dy, cz + dz) !== MAT.AIR) continue;

            let bMat;
            if (ny > 0.35 && rVal > 0.55) {
              bMat = MAT.SAKURA_WHITE;
            } else if (ny > 0.0) {
              bMat = rVal > 0.4 ? MAT.SAKURA_LIGHT : MAT.SAKURA_MID;
            } else if (ny > -0.45) {
              bMat = rVal > 0.35 ? MAT.SAKURA_MID : MAT.SAKURA_DEEP;
            } else {
              bMat = MAT.SAKURA_DEEP;
            }
            setVoxel(cx + dx, cy + dy, cz + dz, bMat);
          }
        }
      }
    }

    function buildSakuraTree(tx, tz, height, leanX, leanZ, scale) {
      let ty = groundY;
      while (ty < 55 && getVoxel(tx, ty + 1, tz) !== MAT.AIR) ty++;

      const midX = tx + Math.round(leanX * 0.45);
      const midY = ty + Math.round(height * 0.52);
      const midZ = tz + Math.round(leanZ * 0.45);

      const topX = tx + leanX;
      const topY = ty + height;
      const topZ = tz + leanZ;

      drawVoxelLine(tx - 1, ty, tz, tx, ty + 4, tz, 2, MAT.TRUNK_DARK);
      drawVoxelLine(tx + 1, ty, tz + 1, tx, ty + 4, tz, 2, MAT.TRUNK_DARK);
      drawVoxelLine(tx, ty, tz, midX, midY, midZ, Math.max(1.5, 2.2 * scale), MAT.TRUNK_DARK);
      drawVoxelLine(midX, midY, midZ, topX, topY, topZ, Math.max(1.2, 1.7 * scale), MAT.TRUNK_DARK);

      const branchOffsets = [
        [Math.round(11 * scale),  Math.round(5 * scale),  Math.round(7 * scale)],
        [Math.round(-10 * scale), Math.round(6 * scale),  Math.round(6 * scale)],
        [Math.round(7 * scale),   Math.round(7 * scale),  Math.round(-9 * scale)],
        [Math.round(-9 * scale),  Math.round(4 * scale),  Math.round(-8 * scale)],
        [Math.round(2 * scale),   Math.round(9 * scale),  Math.round(2 * scale)]
      ];

      for (const [bx, by, bz] of branchOffsets) {
        const endX = topX + bx;
        const endY = topY + by;
        const endZ = topZ + bz;
        drawVoxelLine(midX, midY + 2, midZ, endX, endY, endZ, 1, MAT.TRUNK_DARK);
        addSakuraBlossomCloud(
          endX, endY + 2, endZ,
          Math.round(9 * scale),
          Math.round(5.5 * scale),
          Math.round(9 * scale)
        );
      }

      addSakuraBlossomCloud(
        topX, topY + Math.round(6 * scale), topZ,
        Math.round(11 * scale),
        Math.round(6 * scale),
        Math.round(11 * scale)
      );
    }

    buildSakuraTree(26, 40, 22,  8,  6, 1.1);
    buildSakuraTree(101, 42, 23, -8,  5, 1.15);
    buildSakuraTree(26, 74, 18,  9,  8, 0.95);
    buildSakuraTree(100, 72, 20, -9,  6, 1.0);

    // 2.9 Scattered Fallen Sakura Petals on Grass, Path, Foothills & Pond
    for (let i = 0; i < 650; i++) {
      const px = 10 + Math.floor(rand() * (SIZE - 20));
      const pz = 10 + Math.floor(rand() * (SIZE - 20));
      for (let py = 44; py >= waterY; py--) {
        const below = getVoxel(px, py, pz);
        if (below !== MAT.AIR) {
          if (
            below === MAT.GRASS_DARK || below === MAT.GRASS_MID ||
            below === MAT.GRASS_LIGHT || below === MAT.GRAVEL ||
            below === MAT.WATER
          ) {
            if (getVoxel(px, py + 1, pz) === MAT.AIR) {
              setVoxel(px, py + 1, pz, MAT.PETAL_FALLEN);
            }
          }
          break;
        }
      }
    }
  }

  // =========================================================================
  // 3. FACE-CULLED MESH BUILDER WITH BAKED VERTEX AMBIENT OCCLUSION (AO)
  // =========================================================================
  function isOpaqueForAO(m) {
    return m !== MAT.AIR && m !== MAT.WATER;
  }

  function computeAO(side1, side2, corner) {
    if (side1 && side2) return 0.48;
    const occ = (side1 ? 1 : 0) + (side2 ? 1 : 0) + (corner ? 1 : 0);
    if (occ === 0) return 1.0;
    if (occ === 1) return 0.82;
    if (occ === 2) return 0.65;
    return 0.48;
  }

  const FACES = [
    {
      dir: [1, 0, 0], shade: 0.88,
      corners: [
        { pos: [1, 0, 1], s1: [1, -1, 0], s2: [1, 0, 1], c: [1, -1, 1] },
        { pos: [1, 0, 0], s1: [1, -1, 0], s2: [1, 0, -1], c: [1, -1, -1] },
        { pos: [1, 1, 0], s1: [1, 1, 0],  s2: [1, 0, -1], c: [1, 1, -1] },
        { pos: [1, 1, 1], s1: [1, 1, 0],  s2: [1, 0, 1],  c: [1, 1, 1] }
      ]
    },
    {
      dir: [-1, 0, 0], shade: 0.82,
      corners: [
        { pos: [0, 0, 0], s1: [-1, -1, 0], s2: [-1, 0, -1], c: [-1, -1, -1] },
        { pos: [0, 0, 1], s1: [-1, -1, 0], s2: [-1, 0, 1],  c: [-1, -1, 1] },
        { pos: [0, 1, 1], s1: [-1, 1, 0],  s2: [-1, 0, 1],  c: [-1, 1, 1] },
        { pos: [0, 1, 0], s1: [-1, 1, 0],  s2: [-1, 0, -1], c: [-1, 1, -1] }
      ]
    },
    {
      dir: [0, 1, 0], shade: 1.0,
      corners: [
        { pos: [0, 1, 1], s1: [-1, 1, 0], s2: [0, 1, 1],  c: [-1, 1, 1] },
        { pos: [1, 1, 1], s1: [1, 1, 0],  s2: [0, 1, 1],  c: [1, 1, 1] },
        { pos: [1, 1, 0], s1: [1, 1, 0],  s2: [0, 1, -1], c: [1, 1, -1] },
        { pos: [0, 1, 0], s1: [-1, 1, 0], s2: [0, 1, -1], c: [-1, 1, -1] }
      ]
    },
    {
      dir: [0, -1, 0], shade: 0.65,
      corners: [
        { pos: [0, 0, 0], s1: [-1, -1, 0], s2: [0, -1, -1], c: [-1, -1, -1] },
        { pos: [1, 0, 0], s1: [1, -1, 0],  s2: [0, -1, -1], c: [1, -1, -1] },
        { pos: [1, 0, 1], s1: [1, -1, 0],  s2: [0, -1, 1],  c: [1, -1, 1] },
        { pos: [0, 0, 1], s1: [-1, -1, 0], s2: [0, -1, 1],  c: [-1, -1, 1] }
      ]
    },
    {
      dir: [0, 0, 1], shade: 0.92,
      corners: [
        { pos: [0, 0, 1], s1: [-1, 0, 1], s2: [0, -1, 1], c: [-1, -1, 1] },
        { pos: [1, 0, 1], s1: [1, 0, 1],  s2: [0, -1, 1], c: [1, -1, 1] },
        { pos: [1, 1, 1], s1: [1, 0, 1],  s2: [0, 1, 1],  c: [1, 1, 1] },
        { pos: [0, 1, 1], s1: [-1, 0, 1], s2: [0, 1, 1],  c: [-1, 1, 1] }
      ]
    },
    {
      dir: [0, 0, -1], shade: 0.78,
      corners: [
        { pos: [1, 0, 0], s1: [1, 0, -1],  s2: [0, -1, -1], c: [1, -1, -1] },
        { pos: [0, 0, 0], s1: [-1, 0, -1], s2: [0, -1, -1], c: [-1, -1, -1] },
        { pos: [0, 1, 0], s1: [-1, 0, -1], s2: [0, 1, -1],  c: [-1, 1, -1] },
        { pos: [1, 1, 0], s1: [1, 0, -1],  s2: [0, 1, -1],  c: [1, 1, -1] }
      ]
    }
  ];

  function createMeshBucket() {
    return { positions: [], normals: [], colors: [], indices: [], vertCount: 0 };
  }

  function buildVoxelMeshes() {
    const solidBucket = createMeshBucket();
    const waterBucket = createMeshBucket();
    const emissiveBucket = createMeshBucket();
    let solidCount = 0;

    for (let y = 0; y < SIZE; y++) {
      for (let z = 0; z < SIZE; z++) {
        const rowOffset = (z << 7) + (y << 14);
        for (let x = 0; x < SIZE; x++) {
          const mat = grid[x + rowOffset];
          if (mat === MAT.AIR) continue;
          solidCount++;

          const isWater = mat === MAT.WATER;
          const isEmissive = mat === MAT.EMISSIVE_SHOJI || mat === MAT.EMISSIVE_LANTERN;
          const bucket = isWater ? waterBucket : (isEmissive ? emissiveBucket : solidBucket);
          const baseColor = PALETTE[mat];

          const jitter = (((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) & 15) / 15;
          const varMul = isEmissive ? 1.0 : (0.95 + jitter * 0.1);

          for (let f = 0; f < 6; f++) {
            const face = FACES[f];
            const nx = x + face.dir[0];
            const ny = y + face.dir[1];
            const nz = z + face.dir[2];
            const neighbor = getVoxel(nx, ny, nz);

            if (isWater) {
              if (neighbor !== MAT.AIR) continue;
            } else {
              if (neighbor !== MAT.AIR && neighbor !== MAT.WATER) continue;
            }

            const baseIdx = bucket.vertCount;
            const aoVals = [1, 1, 1, 1];

            for (let c = 0; c < 4; c++) {
              const corner = face.corners[c];
              const px = x + corner.pos[0] - HALF;
              const py = y + corner.pos[1];
              const pz = z + corner.pos[2] - HALF;

              let ao = 1.0;
              if (!isWater && !isEmissive) {
                const s1 = isOpaqueForAO(getVoxel(x + corner.s1[0], y + corner.s1[1], z + corner.s1[2]));
                const s2 = isOpaqueForAO(getVoxel(x + corner.s2[0], y + corner.s2[1], z + corner.s2[2]));
                const cn = isOpaqueForAO(getVoxel(x + corner.c[0],  y + corner.c[1],  z + corner.c[2]));
                ao = computeAO(s1, s2, cn);
              }
              aoVals[c] = ao;

              const shade = isEmissive ? 1.0 : (face.shade * ao * varMul);
              bucket.positions.push(px, py, pz);
              bucket.normals.push(face.dir[0], face.dir[1], face.dir[2]);
              bucket.colors.push(
                Math.min(1, baseColor[0] * shade),
                Math.min(1, baseColor[1] * shade),
                Math.min(1, baseColor[2] * shade)
              );
            }

            if (aoVals[0] + aoVals[2] > aoVals[1] + aoVals[3]) {
              bucket.indices.push(baseIdx, baseIdx + 1, baseIdx + 2, baseIdx, baseIdx + 2, baseIdx + 3);
            } else {
              bucket.indices.push(baseIdx + 1, baseIdx + 2, baseIdx + 3, baseIdx + 1, baseIdx + 3, baseIdx);
            }
            bucket.vertCount += 4;
          }
        }
      }
    }

    function toGeometry(bucket) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(bucket.positions, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(bucket.normals, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(bucket.colors, 3));
      geo.setIndex(bucket.indices);
      geo.computeBoundingSphere();
      return geo;
    }

    return {
      solidGeo: toGeometry(solidBucket),
      waterGeo: toGeometry(waterBucket),
      emissiveGeo: toGeometry(emissiveBucket),
      solidCount
    };
  }

  // =========================================================================
  // 4. THREE.JS SCENE, LIGHTING, PETALS & INTERACTION
  // =========================================================================
  let scene, camera, renderer, controls;
  let sunLight, hemiLight, fillLight, nightPointLights = [];
  let skyMesh, petalInstancedMesh;
  let petalData = [];
  let autoRotate = true;
  let petalsEnabled = true;
  let currentMode = 'day';
  let useFallback2D = false;
  let fallback2D = null;
  const clock = new THREE.Clock();
  const dummy = new THREE.Object3D();

  const IS_PREVIEW = new URLSearchParams(location.search).get('preview') === '1';
  const DEFAULT_CAM_POS = IS_PREVIEW
    ? new THREE.Vector3(160, 118, 192)
    : new THREE.Vector3(108, 86, 126);
  const DEFAULT_TARGET = IS_PREVIEW
    ? new THREE.Vector3(0, 58, 0)
    : new THREE.Vector3(0, 40, 0);

  function createWebGLRendererSafe() {
    const attempts = [
      () => new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'default',
        failIfMajorPerformanceCaveat: false
      }),
      () => new THREE.WebGLRenderer({
        antialias: false,
        failIfMajorPerformanceCaveat: false
      }),
      () => {
        const canvas = document.createElement('canvas');
        const opts = { antialias: false, alpha: false, depth: true, failIfMajorPerformanceCaveat: false };
        const ctx =
          canvas.getContext('webgl2', opts) ||
          canvas.getContext('webgl', opts) ||
          canvas.getContext('experimental-webgl', opts);
        if (!ctx) throw new Error('No WebGL context available');
        return new THREE.WebGLRenderer({ canvas, context: ctx, antialias: false });
      }
    ];

    for (let i = 0; i < attempts.length; i++) {
      try {
        const r = attempts[i]();
        if (r && r.getContext()) return r;
      } catch (err) {
        // Try next fallback configuration
      }
    }
    return null;
  }

  function createGradientSky(topHex, midHex, botHex) {
    const c = document.createElement('canvas');
    c.width = 2;
    c.height = 256;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0.0, topHex);
    g.addColorStop(0.55, midHex);
    g.addColorStop(1.0, botHex);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 2, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  function initFallingPetals() {
    const count = 260;
    const petalGeo = new THREE.BoxGeometry(0.9, 0.25, 0.65);
    const petalMat = new THREE.MeshStandardMaterial({
      color: 0xffc2d9,
      roughness: 0.7,
      metalness: 0.0
    });
    petalInstancedMesh = new THREE.InstancedMesh(petalGeo, petalMat, count);
    petalInstancedMesh.castShadow = false;
    petalInstancedMesh.receiveShadow = false;

    petalData = [];
    for (let i = 0; i < count; i++) {
      petalData.push({
        x: (Math.random() - 0.5) * 116,
        y: 16 + Math.random() * 92,
        z: (Math.random() - 0.5) * 116,
        speedY: 3.5 + Math.random() * 3.8,
        swayAmp: 3.0 + Math.random() * 4.5,
        swayFreq: 0.7 + Math.random() * 1.1,
        phase: Math.random() * Math.PI * 2,
        rotSpeedX: (Math.random() - 0.5) * 2.5,
        rotSpeedY: (Math.random() - 0.5) * 2.5,
        rotX: Math.random() * Math.PI,
        rotY: Math.random() * Math.PI
      });
    }
    scene.add(petalInstancedMesh);
  }

  function updatePetals(dt, elapsed) {
    if (!petalInstancedMesh) return;
    petalInstancedMesh.visible = petalsEnabled;
    if (!petalsEnabled) return;

    for (let i = 0; i < petalData.length; i++) {
      const p = petalData[i];
      p.y -= p.speedY * dt;
      p.rotX += p.rotSpeedX * dt;
      p.rotY += p.rotSpeedY * dt;

      if (p.y < 14) {
        p.y = 95 + Math.random() * 20;
        p.x = (Math.random() - 0.5) * 116;
        p.z = (Math.random() - 0.5) * 116;
      }

      const wx = p.x + Math.sin(elapsed * p.swayFreq + p.phase) * p.swayAmp;
      const wz = p.z + Math.cos(elapsed * p.swayFreq * 0.8 + p.phase) * p.swayAmp * 0.7;

      dummy.position.set(wx, p.y, wz);
      dummy.rotation.set(p.rotX, p.rotY, p.rotX * 0.5);
      dummy.updateMatrix();
      petalInstancedMesh.setMatrixAt(i, dummy.matrix);
    }
    petalInstancedMesh.instanceMatrix.needsUpdate = true;
  }

  function initThree(meshData) {
    const container = document.getElementById('canvas-container');

    renderer = createWebGLRendererSafe();
    if (!renderer) {
      useFallback2D = true;
      initFallback2D();
      return;
    }

    scene = new THREE.Scene();

    const skyGeo = new THREE.SphereGeometry(520, 24, 16);
    const skyMat = new THREE.MeshBasicMaterial({
      map: createGradientSky('#6aa9e9', '#d9e7f7', '#fce4ec'),
      side: THREE.BackSide,
      depthWrite: false
    });
    skyMesh = new THREE.Mesh(skyGeo, skyMat);
    scene.add(skyMesh);

    camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 1, 1200);
    camera.position.copy(DEFAULT_CAM_POS);

    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.appendChild(renderer.domElement);

    renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    }, false);

    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.target.copy(DEFAULT_TARGET);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 45;
    controls.maxDistance = 320;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.autoRotate = autoRotate;
    controls.autoRotateSpeed = 0.65;

    hemiLight = new THREE.HemisphereLight(0xfff5f8, 0x6b7a8f, 0.72);
    scene.add(hemiLight);

    sunLight = new THREE.DirectionalLight(0xfff4e0, 1.25);
    sunLight.position.set(110, 165, 95);
    sunLight.castShadow = true;
    const maxTex = (renderer.capabilities && renderer.capabilities.maxTextureSize) || 1024;
    const shadowSize = Math.min(2048, maxTex);
    sunLight.shadow.mapSize.width = shadowSize;
    sunLight.shadow.mapSize.height = shadowSize;
    sunLight.shadow.camera.near = 20;
    sunLight.shadow.camera.far = 420;
    const d = 105;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    scene.add(sunLight);

    fillLight = new THREE.DirectionalLight(0xffd6e7, 0.32);
    fillLight.position.set(-90, 60, -80);
    scene.add(fillLight);

    const lightCoords = [
      [0, 32, -12, 0xffc978],
      [0, 58, -12, 0xffc978],
      [0, 84, -12, 0xffc978],
      [-10, 22, 12, 0xffbe5c],
      [10, 22, 12, 0xffbe5c],
      [0, 24, 34, 0xffbe5c]
    ];
    nightPointLights = lightCoords.map(([lx, ly, lz, col]) => {
      const pl = new THREE.PointLight(col, 0.0, 58, 1.6);
      pl.position.set(lx, ly, lz);
      scene.add(pl);
      return pl;
    });

    const solidMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.86,
      metalness: 0.04
    });
    const solidMesh = new THREE.Mesh(meshData.solidGeo, solidMat);
    solidMesh.castShadow = true;
    solidMesh.receiveShadow = true;
    scene.add(solidMesh);

    const waterMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.18,
      metalness: 0.12,
      transparent: true,
      opacity: 0.78
    });
    const waterMesh = new THREE.Mesh(meshData.waterGeo, waterMat);
    waterMesh.receiveShadow = true;
    scene.add(waterMesh);

    const emissiveMat = new THREE.MeshBasicMaterial({
      vertexColors: true
    });
    const emissiveMesh = new THREE.Mesh(meshData.emissiveGeo, emissiveMat);
    scene.add(emissiveMesh);

    initFallingPetals();

    window.addEventListener('resize', () => {
      if (!camera || !renderer) return;
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  // =========================================================================
  // 4B. INTERACTIVE 2D CANVAS 3D SOFTWARE FALLBACK (WHEN WEBGL UNAVAILABLE)
  // =========================================================================
  function initFallback2D() {
    const container = document.getElementById('canvas-container');
    const badge = document.getElementById('fallback-badge');
    if (badge) badge.classList.remove('hidden');

    const canvas = document.createElement('canvas');
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    container.appendChild(canvas);
    const ctx = canvas.getContext('2d');

    const S2 = 64;
    const subGrid = new Uint8Array(S2 * S2 * S2);
    function priorityOf(m) {
      if (m === MAT.AIR) return 0;
      if (m === MAT.EMISSIVE_SHOJI || m === MAT.EMISSIVE_LANTERN) return 10;
      if (m === MAT.GOLD_SPIRE || m === MAT.GOLD_DARK) return 9;
      if (m === MAT.VERMILION || m === MAT.VERMILION_DARK) return 8;
      if (m >= MAT.SAKURA_DEEP && m <= MAT.PETAL_FALLEN) return 7;
      if (m === MAT.ROOF_TRIM || m === MAT.ROOF_TILE_DARK || m === MAT.ROOF_TILE_MID) return 6;
      if (m === MAT.WATER) return 2;
      return 4;
    }

    for (let by = 0; by < S2; by++) {
      for (let bz = 0; bz < S2; bz++) {
        for (let bx = 0; bx < S2; bx++) {
          let bestMat = 0;
          let bestPri = 0;
          for (let dy = 0; dy < 2; dy++) {
            for (let dz = 0; dz < 2; dz++) {
              for (let dx = 0; dx < 2; dx++) {
                const m = getVoxel((bx << 1) + dx, (by << 1) + dy, (bz << 1) + dz);
                const p = priorityOf(m);
                if (p > bestPri) {
                  bestPri = p;
                  bestMat = m;
                }
              }
            }
          }
          subGrid[bx + (bz << 6) + (by << 12)] = bestMat;
        }
      }
    }

    function getSub(x, y, z) {
      if (x < 0 || x >= S2 || y < 0 || y >= S2 || z < 0 || z >= S2) return 0;
      return subGrid[x + (z << 6) + (y << 12)];
    }

    const voxels = [];
    for (let y = 0; y < S2; y++) {
      for (let z = 0; z < S2; z++) {
        for (let x = 0; x < S2; x++) {
          const m = getSub(x, y, z);
          if (m === 0) continue;
          const exposed =
            getSub(x + 1, y, z) === 0 || getSub(x - 1, y, z) === 0 ||
            getSub(x, y + 1, z) === 0 || getSub(x, y - 1, z) === 0 ||
            getSub(x, y, z + 1) === 0 || getSub(x, y, z - 1) === 0 ||
            (m !== MAT.WATER && getSub(x, y + 1, z) === MAT.WATER);
          if (!exposed) continue;

          const c = PALETTE[m];
          const isEmissive = m === MAT.EMISSIVE_SHOJI || m === MAT.EMISSIVE_LANTERN;
          const topExposed = getSub(x, y + 1, z) === 0 ? 1.0 : 0.82;
          voxels.push({
            x: x - 32,
            y: y - 22,
            z: z - 32,
            r: Math.round(c[0] * 255),
            g: Math.round(c[1] * 255),
            b: Math.round(c[2] * 255),
            shade: topExposed,
            isWater: m === MAT.WATER,
            isEmissive,
            depth: 0,
            sx: 0,
            sy: 0
          });
        }
      }
    }

    const petals2D = [];
    for (let i = 0; i < 160; i++) {
      petals2D.push({
        x: (Math.random() - 0.5) * 68,
        y: Math.random() * 60 - 15,
        z: (Math.random() - 0.5) * 68,
        speed: 2.2 + Math.random() * 2.0,
        phase: Math.random() * Math.PI * 2
      });
    }

    const state = {
      canvas,
      ctx,
      voxels,
      petals2D,
      yaw: 0.72,
      pitch: 0.48,
      zoom: 1.0,
      dragging: false,
      lastX: 0,
      lastY: 0
    };

    function resize2D() {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize2D();
    window.addEventListener('resize', resize2D);

    canvas.addEventListener('pointerdown', (e) => {
      state.dragging = true;
      state.lastX = e.clientX;
      state.lastY = e.clientY;
    });
    window.addEventListener('pointerup', () => { state.dragging = false; });
    window.addEventListener('pointermove', (e) => {
      if (!state.dragging) return;
      const dx = e.clientX - state.lastX;
      const dy = e.clientY - state.lastY;
      state.lastX = e.clientX;
      state.lastY = e.clientY;
      state.yaw += dx * 0.008;
      state.pitch = Math.max(0.12, Math.min(1.25, state.pitch + dy * 0.006));
    });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      state.zoom = Math.max(0.55, Math.min(2.2, state.zoom * (e.deltaY > 0 ? 0.92 : 1.08)));
    }, { passive: false });

    fallback2D = state;
  }

  function renderFallback2D(dt, elapsed) {
    if (!fallback2D) return;
    const { ctx, voxels, petals2D } = fallback2D;
    const w = window.innerWidth;
    const h = window.innerHeight;

    if (autoRotate && !fallback2D.dragging) {
      fallback2D.yaw += dt * 0.22;
    }

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    let tintR = 1.0, tintG = 1.0, tintB = 1.0;
    if (currentMode === 'day') {
      grad.addColorStop(0, '#5fa4e6');
      grad.addColorStop(0.55, '#d6e6f7');
      grad.addColorStop(1, '#fce4ec');
    } else if (currentMode === 'sunset') {
      grad.addColorStop(0, '#3a3268');
      grad.addColorStop(0.55, '#d96b6b');
      grad.addColorStop(1, '#ffbe7b');
      tintR = 1.08; tintG = 0.86; tintB = 0.78;
    } else {
      grad.addColorStop(0, '#090d1f');
      grad.addColorStop(0.55, '#162040');
      grad.addColorStop(1, '#273054');
      tintR = 0.45; tintG = 0.54; tintB = 0.76;
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const cosY = Math.cos(fallback2D.yaw);
    const sinY = Math.sin(fallback2D.yaw);
    const cosP = Math.cos(fallback2D.pitch);
    const sinP = Math.sin(fallback2D.pitch);
    const scale = Math.min(w, h) / 86 * fallback2D.zoom;
    const cx = w * 0.5;
    const cy = h * 0.56;
    const blockSize = Math.max(2, Math.ceil(scale * 1.48));

    for (let i = 0; i < voxels.length; i++) {
      const v = voxels[i];
      const rx = v.x * cosY - v.z * sinY;
      const rz = v.x * sinY + v.z * cosY;
      const ry = v.y * cosP - rz * sinP;
      const depth = v.y * sinP + rz * cosP;
      v.sx = cx + rx * scale;
      v.sy = cy - ry * scale;
      v.depth = depth;
    }

    voxels.sort((a, b) => a.depth - b.depth);

    for (let i = 0; i < voxels.length; i++) {
      const v = voxels[i];
      if (v.isEmissive) {
        ctx.fillStyle = `rgb(${v.r},${v.g},${v.b})`;
      } else {
        const s = v.shade;
        const r = Math.min(255, Math.round(v.r * s * tintR));
        const g = Math.min(255, Math.round(v.g * s * tintG));
        const b = Math.min(255, Math.round(v.b * s * tintB));
        ctx.fillStyle = v.isWater ? `rgba(${r},${g},${b},0.78)` : `rgb(${r},${g},${b})`;
      }
      ctx.fillRect(v.sx - blockSize * 0.5, v.sy - blockSize * 0.5, blockSize, blockSize);
    }

    if (petalsEnabled) {
      ctx.fillStyle = currentMode === 'night' ? 'rgba(255, 210, 228, 0.8)' : 'rgba(255, 195, 218, 0.92)';
      for (let i = 0; i < petals2D.length; i++) {
        const p = petals2D[i];
        p.y -= p.speed * dt;
        p.x += Math.sin(elapsed + p.phase) * 1.4 * dt;
        if (p.y < -18) {
          p.y = 42;
          p.x = (Math.random() - 0.5) * 68;
          p.z = (Math.random() - 0.5) * 68;
        }
        const rx = p.x * cosY - p.z * sinY;
        const rz = p.x * sinY + p.z * cosY;
        const ry = p.y * cosP - rz * sinP;
        const px = cx + rx * scale;
        const py = cy - ry * scale;
        ctx.fillRect(px, py, Math.max(2, scale * 0.55), Math.max(2, scale * 0.35));
      }
    }
  }

  // =========================================================================
  // 5. LIGHTING MODES & UI CONTROLS
  // =========================================================================
  function setLightingMode(mode) {
    currentMode = mode;
    if (useFallback2D || !skyMesh) return;

    if (mode === 'day') {
      skyMesh.material.map = createGradientSky('#6aa9e9', '#d9e7f7', '#fce4ec');
      sunLight.color.setHex(0xfff4e0);
      sunLight.intensity = 1.25;
      sunLight.position.set(110, 165, 95);
      hemiLight.color.setHex(0xfff5f8);
      hemiLight.groundColor.setHex(0x6b7a8f);
      hemiLight.intensity = 0.72;
      fillLight.color.setHex(0xffd6e7);
      fillLight.intensity = 0.32;
      renderer.toneMappingExposure = 1.05;
      nightPointLights.forEach((l) => { l.intensity = 0.0; });
    } else if (mode === 'sunset') {
      skyMesh.material.map = createGradientSky('#3a3268', '#d96b6b', '#ffbe7b');
      sunLight.color.setHex(0xff9e5e);
      sunLight.intensity = 1.35;
      sunLight.position.set(160, 72, 65);
      hemiLight.color.setHex(0xffb5a7);
      hemiLight.groundColor.setHex(0x3f2e4d);
      hemiLight.intensity = 0.58;
      fillLight.color.setHex(0xc084fc);
      fillLight.intensity = 0.28;
      renderer.toneMappingExposure = 1.02;
      nightPointLights.forEach((l) => { l.intensity = 0.85; });
    } else if (mode === 'night') {
      skyMesh.material.map = createGradientSky('#090d1f', '#162040', '#273054');
      sunLight.color.setHex(0x9bb8ff);
      sunLight.intensity = 0.52;
      sunLight.position.set(-95, 145, -80);
      hemiLight.color.setHex(0x4b6296);
      hemiLight.groundColor.setHex(0x131726);
      hemiLight.intensity = 0.38;
      fillLight.color.setHex(0x818cf8);
      fillLight.intensity = 0.22;
      renderer.toneMappingExposure = 0.96;
      nightPointLights.forEach((l) => { l.intensity = 1.8; });
    }
    skyMesh.material.needsUpdate = true;
  }

  function setupUI() {
    const toggleBtn = document.getElementById('toggle-panel-btn');
    const panel = document.getElementById('controls-panel');
    const chevron = document.getElementById('chevron-icon');
    let panelOpen = false;

    toggleBtn.addEventListener('click', () => {
      panelOpen = !panelOpen;
      panel.style.display = panelOpen ? 'block' : 'none';
      chevron.style.transform = panelOpen ? 'rotate(0deg)' : 'rotate(-90deg)';
    });

    const modeBtns = document.querySelectorAll('.mode-btn');
    modeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        modeBtns.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        setLightingMode(btn.dataset.mode);
      });
    });

    const rotBtn = document.getElementById('toggle-rotate');
    rotBtn.addEventListener('click', () => {
      autoRotate = !autoRotate;
      if (controls) controls.autoRotate = autoRotate;
      rotBtn.setAttribute('aria-checked', String(autoRotate));
      rotBtn.classList.toggle('bg-pink-500', autoRotate);
      rotBtn.classList.toggle('bg-slate-600', !autoRotate);
      rotBtn.querySelector('.toggle-thumb').classList.toggle('translate-x-4', autoRotate);
    });

    const petBtn = document.getElementById('toggle-petals');
    petBtn.addEventListener('click', () => {
      petalsEnabled = !petalsEnabled;
      petBtn.setAttribute('aria-checked', String(petalsEnabled));
      petBtn.classList.toggle('bg-pink-500', petalsEnabled);
      petBtn.classList.toggle('bg-slate-600', !petalsEnabled);
      petBtn.querySelector('.toggle-thumb').classList.toggle('translate-x-4', petalsEnabled);
    });

    document.getElementById('reset-camera-btn').addEventListener('click', () => {
      if (useFallback2D && fallback2D) {
        fallback2D.yaw = 0.72;
        fallback2D.pitch = 0.48;
        fallback2D.zoom = 1.0;
      } else if (camera && controls) {
        camera.position.copy(DEFAULT_CAM_POS);
        controls.target.copy(DEFAULT_TARGET);
        controls.update();
      }
    });
  }

  // =========================================================================
  // 6. ANIMATION LOOP & BOOTSTRAP
  // =========================================================================
  let isPaused = false;

  window.addEventListener('message', (e) => {
    if (location.origin !== 'null' && e.origin !== location.origin) return;
    if (!e.data || e.data.type !== 'gallery:visibility') return;
    const nextPaused = !e.data.visible;
    if (nextPaused === isPaused) return;
    isPaused = nextPaused;
    if (!isPaused) {
      clock.getDelta(); // flush elapsed pause delta so petals don't jump
      animate();
    }
  });

  function animate() {
    if (isPaused) return;
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.getElapsedTime();

    if (useFallback2D) {
      renderFallback2D(dt, elapsed);
    } else if (renderer && scene && camera) {
      controls.update();
      updatePetals(dt, elapsed);
      renderer.render(scene, camera);
    }
  }

  window.addEventListener('load', () => {
    const loader = document.getElementById('loader');
    const statusEl = document.getElementById('loader-status');
    const barEl = document.getElementById('loader-bar');

    setTimeout(() => {
      statusEl.textContent = 'Sculpting 5-story pagoda & sakura garden...';
      barEl.style.width = '45%';

      setTimeout(() => {
        try {
          buildSceneVoxels();
          statusEl.textContent = 'Building face-culled mesh with baked AO...';
          barEl.style.width = '80%';

          setTimeout(() => {
            try {
              const meshData = buildVoxelMeshes();
              document.getElementById('stat-voxels').textContent = meshData.solidCount.toLocaleString();

              initThree(meshData);
              setupUI();
              barEl.style.width = '100%';

              loader.style.opacity = '0';
              setTimeout(() => loader.remove(), 500);

              animate();
            } catch (err) {
              statusEl.textContent = 'Unable to initialize renderer: ' + (err && err.message ? err.message : 'Unknown error');
            }
          }, 30);
        } catch (err) {
          statusEl.textContent = 'Scene generation error: ' + (err && err.message ? err.message : 'Unknown error');
        }
      }, 30);
    }, 40);
  });
})();
