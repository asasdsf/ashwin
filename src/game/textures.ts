import * as THREE from 'three';
import type { BiomeConfig } from './types';
import {
  CITY_BLOCKS,
  DRIFT_PLAZA,
  LOOP_CORNER_RADIUS,
  LOOP_HALF,
  LOOP_ROAD_WIDTH,
  PARKING_BAYS,
  PRACTICE_PAD,
  ROAD_SEGMENTS,
  ROUNDABOUT_INNER_R,
  ROUNDABOUT_OUTER_R,
  WORLD_HALF,
  WORLD_SIZE,
} from './worldData';

const MAP_TEX_SIZE = 2048;

function worldToPx(v: number): number {
  return ((v + WORLD_HALF) / WORLD_SIZE) * MAP_TEX_SIZE;
}

function worldLenToPx(v: number): number {
  return (v / WORLD_SIZE) * MAP_TEX_SIZE;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cz: number,
  half: number,
  r: number,
) {
  const x = worldToPx(cx - half);
  const y = worldToPx(cz - half);
  const w = worldLenToPx(half * 2);
  const h = worldLenToPx(half * 2);
  const rad = worldLenToPx(r);
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, rad);
}

// Deterministic pseudo-random helper for surface grain
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createMapGroundTexture(
  biome: BiomeConfig,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = MAP_TEX_SIZE;
  canvas.height = MAP_TEX_SIZE;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(biome.id.charCodeAt(0) * 1337 + biome.id.charCodeAt(1) * 97);

  // Base terrain fill
  ctx.fillStyle = biome.groundBase;
  ctx.fillRect(0, 0, MAP_TEX_SIZE, MAP_TEX_SIZE);

  // Biome-specific artistic map background strata
  if (biome.id === 'coast') {
    // Ocean rim around peninsula edges
    ctx.fillStyle = biome.waterColor;
    ctx.fillRect(0, 0, MAP_TEX_SIZE, MAP_TEX_SIZE);

    // Shallow turquoise shoal
    const grad = ctx.createRadialGradient(
      MAP_TEX_SIZE * 0.5,
      MAP_TEX_SIZE * 0.5,
      worldLenToPx(150),
      MAP_TEX_SIZE * 0.5,
      MAP_TEX_SIZE * 0.5,
      worldLenToPx(225),
    );
    grad.addColorStop(0, '#55b8be');
    grad.addColorStop(0.55, '#2b95ab');
    grad.addColorStop(1, '#1a778f');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, MAP_TEX_SIZE, MAP_TEX_SIZE);

    // Sandy beach island contour
    drawRoundedRectPath(ctx, 0, 0, 178, 46);
    ctx.fillStyle = biome.groundAccent;
    ctx.fill();

    // Inner lush coastal meadow plateau
    drawRoundedRectPath(ctx, 0, 0, 160, 34);
    ctx.fillStyle = biome.groundSecondary;
    ctx.fill();

    // Subtle beach foam rings
    drawRoundedRectPath(ctx, 0, 0, 182, 48);
    ctx.strokeStyle = 'rgba(255,255,255,0.38)';
    ctx.lineWidth = 6;
    ctx.stroke();
  } else if (biome.id === 'canyon') {
    // Desert contour bands
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(180,95,52,0.16)' : 'rgba(240,200,150,0.14)';
      drawRoundedRectPath(ctx, 0, 0, 195 - i * 18, 44 - i * 4);
      ctx.fill();
    }
    // Dry salt-flat / mesa floor accents
    ctx.fillStyle = biome.groundAccent;
    ctx.beginPath();
    ctx.ellipse(worldToPx(105), worldToPx(-105), worldLenToPx(44), worldLenToPx(40), 0.2, 0, Math.PI * 2);
    ctx.fill();
    // Subtle desert dust dunes
    for (let i = 0; i < 40; i++) {
      const cx = rand() * MAP_TEX_SIZE;
      const cy = rand() * MAP_TEX_SIZE;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(120,56,28,0.08)' : 'rgba(250,220,175,0.1)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 40 + rand() * 140, 14 + rand() * 32, (rand() - 0.5) * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (biome.id === 'alpine') {
    // Topographic meadow bands
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(65,112,62,0.22)' : 'rgba(130,172,102,0.15)';
      drawRoundedRectPath(ctx, 0, 0, 195 - i * 22, 52 - i * 6);
      ctx.fill();
    }
    // Subtle alpine pond in SE park zone
    ctx.fillStyle = '#3b88a8';
    ctx.beginPath();
    ctx.ellipse(worldToPx(106), worldToPx(-36), worldLenToPx(16), worldLenToPx(19), 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#9aa88c';
    ctx.lineWidth = 10;
    ctx.stroke();
  } else {
    // Night Harbor — dark waterfront border + industrial tile grid
    ctx.fillStyle = biome.waterColor;
    ctx.fillRect(0, 0, MAP_TEX_SIZE, MAP_TEX_SIZE);

    drawRoundedRectPath(ctx, 0, 0, 174, 30);
    ctx.fillStyle = '#212f42';
    ctx.fill();

    // Subtle dockyard concrete seams
    ctx.strokeStyle = 'rgba(140,175,215,0.07)';
    ctx.lineWidth = 2;
    const step = worldLenToPx(16);
    for (let p = worldToPx(-170); p <= worldToPx(170); p += step) {
      ctx.beginPath();
      ctx.moveTo(p, worldToPx(-170));
      ctx.lineTo(p, worldToPx(170));
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(worldToPx(-170), p);
      ctx.lineTo(worldToPx(170), p);
      ctx.stroke();
    }
  }

  // Organic ground speckle / grain (so map never looks flat plastic)
  for (let i = 0; i < 6500; i++) {
    const px = rand() * MAP_TEX_SIZE;
    const py = rand() * MAP_TEX_SIZE;
    const sz = 1 + rand() * 3.5;
    ctx.fillStyle =
      rand() > 0.5
        ? biome.isNight
          ? 'rgba(255,255,255,0.028)'
          : 'rgba(255,255,255,0.07)'
        : 'rgba(0,0,0,0.065)';
    ctx.fillRect(px, py, sz, sz);
  }

  // City block sidewalks & park lawns
  for (const block of CITY_BLOCKS) {
    const x = worldToPx(block.cx - block.halfW);
    const y = worldToPx(block.cz - block.halfD);
    const w = worldLenToPx(block.halfW * 2);
    const h = worldLenToPx(block.halfD * 2);

    ctx.beginPath();
    ctx.roundRect(x, y, w, h, worldLenToPx(3.2));
    if (block.kind === 'park') {
      ctx.fillStyle = biome.minimapPark;
      ctx.fill();
      ctx.strokeStyle = biome.sidewalkColor;
      ctx.lineWidth = worldLenToPx(1.8);
      ctx.stroke();
      // Park diagonal footpath
      ctx.strokeStyle = 'rgba(235,228,212,0.45)';
      ctx.lineWidth = worldLenToPx(1.6);
      ctx.beginPath();
      ctx.moveTo(x + 20, y + 20);
      ctx.lineTo(x + w - 20, y + h - 20);
      ctx.moveTo(x + w - 20, y + 20);
      ctx.lineTo(x + 20, y + h - 20);
      ctx.stroke();
    } else if (block.kind === 'buildings') {
      ctx.fillStyle = biome.sidewalkColor;
      ctx.fill();
      ctx.strokeStyle = biome.isNight ? 'rgba(130,170,210,0.18)' : 'rgba(0,0,0,0.14)';
      ctx.lineWidth = 4;
      ctx.stroke();
    }
  }

  // Practice pad (SW) & Drift plaza (NE) surfaces
  drawPad(
    ctx,
    PRACTICE_PAD.minX,
    PRACTICE_PAD.minZ,
    PRACTICE_PAD.maxX - PRACTICE_PAD.minX,
    PRACTICE_PAD.maxZ - PRACTICE_PAD.minZ,
    biome.padColor,
    biome.roadLineColor,
    true,
  );
  drawPad(
    ctx,
    DRIFT_PLAZA.minX,
    DRIFT_PLAZA.minZ,
    DRIFT_PLAZA.maxX - DRIFT_PLAZA.minX,
    DRIFT_PLAZA.maxZ - DRIFT_PLAZA.minZ,
    biome.roadColor,
    biome.roadCenterLineColor,
    false,
  );

  // Subtle shoulder borders beneath all roads
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const strokeNetwork = (extraWidth: number, color: string) => {
    ctx.strokeStyle = color;
    // Outer loop
    drawRoundedRectPath(ctx, 0, 0, LOOP_HALF, LOOP_CORNER_RADIUS);
    ctx.lineWidth = worldLenToPx(LOOP_ROAD_WIDTH + extraWidth);
    ctx.stroke();

    // Straight segments
    for (const seg of ROAD_SEGMENTS) {
      ctx.beginPath();
      ctx.moveTo(worldToPx(seg.x1), worldToPx(seg.z1));
      ctx.lineTo(worldToPx(seg.x2), worldToPx(seg.z2));
      ctx.lineWidth = worldLenToPx(seg.width + extraWidth);
      ctx.stroke();
    }

    // Roundabout ring
    const ringMid = (ROUNDABOUT_INNER_R + ROUNDABOUT_OUTER_R) / 2;
    const ringWidth = ROUNDABOUT_OUTER_R - ROUNDABOUT_INNER_R;
    ctx.beginPath();
    ctx.arc(worldToPx(0), worldToPx(0), worldLenToPx(ringMid), 0, Math.PI * 2);
    ctx.lineWidth = worldLenToPx(ringWidth + extraWidth);
    ctx.stroke();
  };

  strokeNetwork(2.6, biome.sidewalkColor);
  strokeNetwork(0, biome.roadColor);

  // Subtle asphalt aggregate texture inside road zone
  ctx.save();
  ctx.globalAlpha = biome.isNight ? 0.08 : 0.06;
  strokeNetwork(-0.8, '#808892');
  ctx.restore();

  // Outer white road edge lines
  ctx.save();
  drawRoundedRectPath(ctx, 0, 0, LOOP_HALF + LOOP_ROAD_WIDTH / 2 - 0.85, LOOP_CORNER_RADIUS + LOOP_ROAD_WIDTH / 2 - 0.85);
  ctx.strokeStyle = biome.roadLineColor;
  ctx.lineWidth = 2.6;
  ctx.stroke();
  drawRoundedRectPath(ctx, 0, 0, LOOP_HALF - LOOP_ROAD_WIDTH / 2 + 0.85, Math.max(4, LOOP_CORNER_RADIUS - LOOP_ROAD_WIDTH / 2 + 0.85));
  ctx.stroke();
  ctx.restore();

  // Center dashed lane dividers
  ctx.save();
  ctx.setLineDash([worldLenToPx(4.8), worldLenToPx(5.2)]);
  ctx.strokeStyle = biome.roadCenterLineColor;
  ctx.lineWidth = worldLenToPx(0.32);

  drawRoundedRectPath(ctx, 0, 0, LOOP_HALF, LOOP_CORNER_RADIUS);
  ctx.stroke();

  for (const seg of ROAD_SEGMENTS) {
    ctx.beginPath();
    ctx.moveTo(worldToPx(seg.x1), worldToPx(seg.z1));
    ctx.lineTo(worldToPx(seg.x2), worldToPx(seg.z2));
    ctx.stroke();
  }

  // Roundabout dashed lane ring
  const ringMid = (ROUNDABOUT_INNER_R + ROUNDABOUT_OUTER_R) / 2;
  ctx.beginPath();
  ctx.arc(worldToPx(0), worldToPx(0), worldLenToPx(ringMid), 0, Math.PI * 2);
  ctx.strokeStyle = biome.roadLineColor;
  ctx.stroke();
  ctx.restore();

  // Zebra crosswalks around major intersections
  const crosswalks: Array<{ x: number; z: number; horiz: boolean; width: number }> = [
    { x: -72, z: -9, horiz: false, width: 11 },
    { x: -72, z: 9, horiz: false, width: 11 },
    { x: 72, z: -9, horiz: false, width: 11 },
    { x: 72, z: 9, horiz: false, width: 11 },
    { x: -9, z: -72, horiz: true, width: 11 },
    { x: 9, z: -72, horiz: true, width: 11 },
    { x: -9, z: 72, horiz: true, width: 11 },
    { x: 9, z: 72, horiz: true, width: 11 },
    { x: 0, z: 31, horiz: false, width: 12 },
    { x: 0, z: -31, horiz: false, width: 12 },
    { x: 31, z: 0, horiz: true, width: 12 },
    { x: -31, z: 0, horiz: true, width: 12 },
  ];

  ctx.fillStyle = biome.roadLineColor;
  for (const cw of crosswalks) {
    const stripeCount = 6;
    const spacing = worldLenToPx(cw.width / stripeCount);
    const sw = worldLenToPx(0.95);
    const sl = worldLenToPx(3.0);
    const cx = worldToPx(cw.x);
    const cz = worldToPx(cw.z);
    for (let i = 0; i < stripeCount; i++) {
      const offset = (i - (stripeCount - 1) / 2) * spacing;
      if (cw.horiz) {
        ctx.fillRect(cx - sl / 2, cz + offset - sw / 2, sl, sw);
      } else {
        ctx.fillRect(cx + offset - sw / 2, cz - sl / 2, sw, sl);
      }
    }
  }

  // Roundabout central landscaped island
  ctx.beginPath();
  ctx.arc(worldToPx(0), worldToPx(0), worldLenToPx(ROUNDABOUT_INNER_R), 0, Math.PI * 2);
  ctx.fillStyle = biome.sidewalkColor;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(worldToPx(0), worldToPx(0), worldLenToPx(ROUNDABOUT_INNER_R - 2.2), 0, Math.PI * 2);
  ctx.fillStyle = biome.minimapPark;
  ctx.fill();

  // Practice course parking bay outlines + bay numbers
  ctx.strokeStyle = biome.roadLineColor;
  ctx.lineWidth = worldLenToPx(0.28);
  ctx.font = `bold ${worldLenToPx(1.8)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  PARKING_BAYS.forEach((bay, idx) => {
    ctx.save();
    ctx.translate(worldToPx(bay.x), worldToPx(bay.z));
    ctx.rotate(bay.angle);
    ctx.strokeRect(
      -worldLenToPx(bay.width / 2),
      -worldLenToPx(bay.length / 2),
      worldLenToPx(bay.width),
      worldLenToPx(bay.length),
    );
    ctx.fillStyle = biome.roadLineColor;
    ctx.globalAlpha = 0.72;
    ctx.fillText(idx === PARKING_BAYS.length - 1 ? 'P' : `P${idx + 1}`, 0, 0);
    ctx.restore();
  });

  // Painted directional road arrows & STOP markings on main avenues
  ctx.save();
  ctx.fillStyle = biome.roadLineColor;
  ctx.globalAlpha = 0.72;
  const drawRoadArrow = (x: number, z: number, angleRad: number) => {
    ctx.save();
    ctx.translate(worldToPx(x), worldToPx(z));
    ctx.rotate(angleRad);
    const s = worldLenToPx(1);
    ctx.beginPath();
    ctx.moveTo(0, -2.5 * s);
    ctx.lineTo(1.25 * s, -0.4 * s);
    ctx.lineTo(0.45 * s, -0.4 * s);
    ctx.lineTo(0.45 * s, 2.3 * s);
    ctx.lineTo(-0.45 * s, 2.3 * s);
    ctx.lineTo(-0.45 * s, -0.4 * s);
    ctx.lineTo(-1.25 * s, -0.4 * s);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  // Approach arrows toward roundabout
  drawRoadArrow(3.2, 42, 0);
  drawRoadArrow(-3.2, -42, Math.PI);
  drawRoadArrow(42, -3.2, -Math.PI / 2);
  drawRoadArrow(-42, 3.2, Math.PI / 2);
  // Outer loop arrows
  drawRoadArrow(0, -143.5, Math.PI / 2);
  drawRoadArrow(0, 143.5, -Math.PI / 2);
  drawRoadArrow(143.5, 0, Math.PI);
  drawRoadArrow(-143.5, 0, 0);

  // Stop lines at inner grid crossings
  ctx.font = `bold ${worldLenToPx(2.2)}px sans-serif`;
  ctx.fillText('50', worldToPx(3.4), worldToPx(58));
  ctx.fillText('50', worldToPx(-3.4), worldToPx(-58));
  ctx.restore();

  // Harbor wet-road specular shimmer hint (visual interest on map)
  if (biome.isNight) {
    ctx.fillStyle = 'rgba(130,190,255,0.035)';
    ctx.fillRect(0, 0, MAP_TEX_SIZE, MAP_TEX_SIZE);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, maxAnisotropy);
  texture.needsUpdate = true;
  return texture;
}

function drawPad(
  ctx: CanvasRenderingContext2D,
  minX: number,
  minZ: number,
  wWorld: number,
  hWorld: number,
  fill: string,
  accent: string,
  isPractice: boolean,
) {
  const x = worldToPx(minX);
  const y = worldToPx(minZ);
  const w = worldLenToPx(wWorld);
  const h = worldLenToPx(hWorld);

  ctx.beginPath();
  ctx.roundRect(x, y, w, h, worldLenToPx(2.8));
  ctx.fillStyle = fill;
  ctx.fill();

  ctx.strokeStyle = accent;
  ctx.lineWidth = worldLenToPx(0.45);
  ctx.stroke();

  if (!isPractice) {
    // Drift plaza concentric donut rings
    const cx = x + w / 2;
    const cy = y + h / 2;
    ctx.save();
    ctx.setLineDash([worldLenToPx(2.4), worldLenToPx(2.4)]);
    ctx.strokeStyle = accent;
    ctx.lineWidth = worldLenToPx(0.32);
    ctx.beginPath();
    ctx.arc(cx, cy, worldLenToPx(9), 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, worldLenToPx(15), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

export function createSkyDomeTexture(biome: BiomeConfig): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, biome.skyTop);
  grad.addColorStop(0.42, biome.skyMid);
  grad.addColorStop(0.54, biome.skyHorizon);
  grad.addColorStop(1.0, biome.fogColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 512);

  // Subtle stars for Night Harbor
  if (biome.isNight) {
    const rand = mulberry32(909);
    for (let i = 0; i < 65; i++) {
      const sx = rand() * 64;
      const sy = rand() * 210;
      const alpha = 0.25 + rand() * 0.65;
      ctx.fillStyle = `rgba(220,235,255,${alpha})`;
      ctx.fillRect(sx, sy, 1, 1.5);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 128, 10, 64, 128, 108);
  grad.addColorStop(0, 'rgba(0,0,0,0.58)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.3)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.scale(0.62, 1.0);
  ctx.translate(39, 0);
  ctx.fillStyle = grad;
  ctx.fillRect(-64, 0, 256, 256);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function createBuildingFacadeTexture(
  baseHex: string,
  isNight: boolean,
  seed: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(seed);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle horizontal floor bands
  const cols = 4;
  const rows = 5;
  const padX = 16;
  const padY = 14;
  const cellW = 256 / cols;
  const cellH = 256 / rows;

  for (let r = 0; r < rows; r++) {
    ctx.fillStyle = isNight ? 'rgba(0,0,0,0.18)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(0, r * cellH, 256, 3);
    for (let c = 0; c < cols; c++) {
      const lit = isNight && rand() > 0.42;
      if (isNight) {
        ctx.fillStyle = lit
          ? rand() > 0.35
            ? '#f5d28c'
            : '#8fc5f0'
          : '#162130';
      } else {
        ctx.fillStyle = rand() > 0.25 ? '#4d6c80' : '#658598';
      }
      ctx.fillRect(
        c * cellW + padX * 0.5,
        r * cellH + padY * 0.65,
        cellW - padX,
        cellH - padY,
      );
      // Window mullion highlight
      if (!isNight) {
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(c * cellW + padX * 0.5, r * cellH + padY * 0.65, cellW - padX, 4);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}
