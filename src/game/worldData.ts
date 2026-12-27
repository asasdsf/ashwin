import type {
  BiomeConfig,
  BiomeId,
  Landmark,
  PaintFinish,
  ParkingBay,
  RoadSegment,
  VehicleId,
  VehicleSpec,
} from './types';

export const WORLD_SIZE = 420;
export const WORLD_HALF = WORLD_SIZE / 2;
export const PLAYABLE_LIMIT = 186;

export const LOOP_HALF = 140;
export const LOOP_CORNER_RADIUS = 24;
export const LOOP_ROAD_WIDTH = 16;

export const ROUNDABOUT_OUTER_R = 28;
export const ROUNDABOUT_INNER_R = 13;

export const PRACTICE_PAD = {
  minX: -124,
  maxX: -84,
  minZ: 84,
  maxZ: 124,
};

export const DRIFT_PLAZA = {
  minX: 84,
  maxX: 126,
  minZ: -126,
  maxZ: -84,
};

export const PAINT_FINISHES: PaintFinish[] = [
  { id: 'cinnabar', label: 'Crimson Red', hex: '#cf342b', metalness: 0.46, roughness: 0.22, clearcoat: 1.0 },
  { id: 'cobalt', label: 'Cobalt Blue', hex: '#1d56cc', metalness: 0.54, roughness: 0.2, clearcoat: 1.0 },
  { id: 'sage', label: 'Racing Teal', hex: '#158273', metalness: 0.42, roughness: 0.24, clearcoat: 1.0 },
  { id: 'amber', label: 'Solar Amber', hex: '#d4861e', metalness: 0.44, roughness: 0.22, clearcoat: 1.0 },
  { id: 'ivory', label: 'Glacier White', hex: '#eeece6', metalness: 0.2, roughness: 0.26, clearcoat: 0.9 },
  { id: 'graphite', label: 'Obsidian Slate', hex: '#28303d', metalness: 0.62, roughness: 0.2, clearcoat: 1.0 },
];

export const VEHICLE_SPECS: Record<VehicleId, VehicleSpec> = {
  sedan: {
    id: 'sedan',
    label: 'Sedan',
    length: 4.55,
    width: 1.94,
    height: 1.44,
    wheelbase: 2.75,
    wheelRadius: 0.36,
    wheelWidth: 0.26,
    maxSpeed: 33, // ~119 km/h
    reverseSpeed: 10,
    accel: 14.5,
    brakeForce: 22,
    maxSteer: 0.52,
    turnGrip: 7.4,
    bodyRollFactor: 0.045,
    bodyPitchFactor: 0.032,
    collisionRadius: 2.05,
    chaseDistance: 10.0,
    chaseHeight: 4.2,
    bumperZ: 1.28,
    bumperY: 1.38,
    defaultPaint: '#cf342b',
  },
  coupe: {
    id: 'coupe',
    label: 'Coupe',
    length: 4.42,
    width: 2.02,
    height: 1.26,
    wheelbase: 2.66,
    wheelRadius: 0.36,
    wheelWidth: 0.31,
    maxSpeed: 44, // ~158 km/h
    reverseSpeed: 12,
    accel: 21.5,
    brakeForce: 28,
    maxSteer: 0.54,
    turnGrip: 8.8,
    bodyRollFactor: 0.03,
    bodyPitchFactor: 0.024,
    collisionRadius: 2.02,
    chaseDistance: 9.6,
    chaseHeight: 3.7,
    bumperZ: 1.18,
    bumperY: 1.22,
    defaultPaint: '#1d56cc',
  },
  van: {
    id: 'van',
    label: 'Van',
    length: 5.25,
    width: 2.12,
    height: 2.4,
    wheelbase: 3.25,
    wheelRadius: 0.4,
    wheelWidth: 0.28,
    maxSpeed: 28, // ~101 km/h
    reverseSpeed: 9,
    accel: 10.8,
    brakeForce: 19,
    maxSteer: 0.49,
    turnGrip: 6.2,
    bodyRollFactor: 0.068,
    bodyPitchFactor: 0.04,
    collisionRadius: 2.35,
    chaseDistance: 12.0,
    chaseHeight: 5.2,
    bumperZ: 1.68,
    bumperY: 2.05,
    defaultPaint: '#eeece6',
  },
  bus: {
    id: 'bus',
    label: 'City Bus',
    length: 9.4,
    width: 2.5,
    height: 3.08,
    wheelbase: 5.8,
    wheelRadius: 0.48,
    wheelWidth: 0.34,
    maxSpeed: 25, // ~90 km/h
    reverseSpeed: 8,
    accel: 8.0,
    brakeForce: 16,
    maxSteer: 0.44,
    turnGrip: 5.4,
    bodyRollFactor: 0.07,
    bodyPitchFactor: 0.032,
    collisionRadius: 2.9,
    chaseDistance: 16.0,
    chaseHeight: 6.8,
    bumperZ: 3.85,
    bumperY: 2.38,
    defaultPaint: '#d4861e',
  },
};

export const BIOME_ORDER: BiomeId[] = ['coast', 'canyon', 'alpine', 'harbor'];

export const BIOMES: Record<BiomeId, BiomeConfig> = {
  coast: {
    id: 'coast',
    name: 'Sunset Coast',
    shortName: 'Coast',
    subtitle: 'Sunlit coastal peninsula & boardwalk',
    swatch: '#2aa3b0',
    skyTop: '#2463a1',
    skyMid: '#7cb7d4',
    skyHorizon: '#f8d5a8',
    fogColor: '#e9d8c0',
    fogNear: 128,
    fogFar: 480,
    groundBase: '#d8c59a',
    groundSecondary: '#6fa063',
    groundAccent: '#e6d3ab',
    waterColor: '#1a849e',
    hasWater: true,
    roadColor: '#363d45',
    roadLineColor: '#f5f1e8',
    roadCenterLineColor: '#ebb747',
    sidewalkColor: '#dcd5c7',
    padColor: '#989fa6',
    hemiSky: '#b2e1f7',
    hemiGround: '#d4b483',
    hemiIntensity: 1.05,
    sunColor: '#ffdfa8',
    sunIntensity: 2.25,
    sunPos: [110, 88, 70],
    rimColor: '#92d2f0',
    rimIntensity: 0.6,
    exposure: 1.08,
    isNight: false,
    minimapBg: '#e2d1aa',
    minimapPark: '#77a86a',
    minimapWater: '#218ba4',
    minimapRoad: '#495059',
    minimapLine: '#f6f2e8',
    buildingPalette: ['#f4ede1', '#e8c4a2', '#d7e3df', '#f0d7c7', '#e6e1d6'],
    roofPalette: ['#c96244', '#b8533a', '#48748a', '#d07d51'],
    treeColorA: '#3e8c4e',
    treeColorB: '#5ba053',
    trunkColor: '#7c5d43',
    rockColor: '#b9aa94',
    dustColor: '#e6d3ab',
  },
  canyon: {
    id: 'canyon',
    name: 'Red Canyon',
    shortName: 'Canyon',
    subtitle: 'Terracotta desert mesa & dry lakebed',
    swatch: '#c8603c',
    skyTop: '#295796',
    skyMid: '#8da9c4',
    skyHorizon: '#f1be8d',
    fogColor: '#e6b88d',
    fogNear: 128,
    fogFar: 480,
    groundBase: '#cc885b',
    groundSecondary: '#b96f45',
    groundAccent: '#ddb082',
    waterColor: '#b57b52',
    hasWater: false,
    roadColor: '#373335',
    roadLineColor: '#f4e6cf',
    roadCenterLineColor: '#f0b13a',
    sidewalkColor: '#c9a682',
    padColor: '#c9b394',
    hemiSky: '#c7dff2',
    hemiGround: '#b56a41',
    hemiIntensity: 0.94,
    sunColor: '#ffd4a0',
    sunIntensity: 2.45,
    sunPos: [-100, 74, 85],
    rimColor: '#e8a87c',
    rimIntensity: 0.62,
    exposure: 1.07,
    isNight: false,
    minimapBg: '#d49468',
    minimapPark: '#bd754a',
    minimapWater: '#d9b186',
    minimapRoad: '#433e40',
    minimapLine: '#f6e7cf',
    buildingPalette: ['#e6c5a3', '#d9a47e', '#f0dec6', '#c98d68', '#d5c1a5'],
    roofPalette: ['#9e4e34', '#7e4835', '#587887', '#c46c44'],
    treeColorA: '#4d7a47',
    treeColorB: '#5e8f52',
    trunkColor: '#547341',
    rockColor: '#a84f34',
    dustColor: '#dca97b',
  },
  alpine: {
    id: 'alpine',
    name: 'Alpine Valley',
    shortName: 'Alpine',
    subtitle: 'Mountain meadow, pines & chalet roads',
    swatch: '#3a7d5c',
    skyTop: '#1f5288',
    skyMid: '#7cb1d9',
    skyHorizon: '#dceaf2',
    fogColor: '#d0e2ec',
    fogNear: 128,
    fogFar: 480,
    groundBase: '#4f7f50',
    groundSecondary: '#65985c',
    groundAccent: '#869a74',
    waterColor: '#367e9c',
    hasWater: true,
    roadColor: '#3a414a',
    roadLineColor: '#f3f6f8',
    roadCenterLineColor: '#f2f4f5',
    sidewalkColor: '#c9cfd4',
    padColor: '#9098a0',
    hemiSky: '#c7e3f7',
    hemiGround: '#54784d',
    hemiIntensity: 1.08,
    sunColor: '#fff5e0',
    sunIntensity: 2.15,
    sunPos: [95, 110, -75],
    rimColor: '#a6d2ee',
    rimIntensity: 0.58,
    exposure: 1.06,
    isNight: false,
    minimapBg: '#5b8c58',
    minimapPark: '#477246',
    minimapWater: '#3a84a2',
    minimapRoad: '#49525c',
    minimapLine: '#f2f5f7',
    buildingPalette: ['#ede6d8', '#d9cab3', '#c8b39b', '#e2d8cb', '#d4c3aa'],
    roofPalette: ['#524844', '#703d34', '#394f63', '#61544a'],
    treeColorA: '#225236',
    treeColorB: '#2f6b47',
    trunkColor: '#5c402c',
    rockColor: '#7f8992',
    dustColor: '#9ab08e',
  },
  harbor: {
    id: 'harbor',
    name: 'Night Harbor',
    shortName: 'Harbor',
    subtitle: 'Twilight city docks & illuminated avenues',
    swatch: '#1f365c',
    skyTop: '#060c18',
    skyMid: '#12223d',
    skyHorizon: '#233b60',
    fogColor: '#162742',
    fogNear: 100,
    fogFar: 400,
    groundBase: '#1b2636',
    groundSecondary: '#223144',
    groundAccent: '#28384c',
    waterColor: '#0c233a',
    hasWater: true,
    roadColor: '#1c222b',
    roadLineColor: '#dce6f2',
    roadCenterLineColor: '#f0b840',
    sidewalkColor: '#374354',
    padColor: '#2d3746',
    hemiSky: '#416ca8',
    hemiGround: '#1a2433',
    hemiIntensity: 0.92,
    sunColor: '#a2c6f0',
    sunIntensity: 1.05,
    sunPos: [-90, 82, -65],
    rimColor: '#4c9ad6',
    rimIntensity: 0.72,
    exposure: 1.18,
    isNight: true,
    minimapBg: '#1c2838',
    minimapPark: '#1e353d',
    minimapWater: '#0f2842',
    minimapRoad: '#384354',
    minimapLine: '#cbd8e8',
    buildingPalette: ['#253447', '#2f4259', '#3b4b5e', '#1f2d3f', '#313d4f'],
    roofPalette: ['#1c2736', '#2a374a', '#3c4c63', '#233042'],
    treeColorA: '#1d4a44',
    treeColorB: '#265c52',
    trunkColor: '#3a3029',
    rockColor: '#3c4856',
    dustColor: '#6f7e91',
  },
};

export const LANDMARKS: Landmark[] = [
  { id: 'start', label: 'South Avenue', x: 0, z: 54, yaw: Math.PI },
  { id: 'roundabout', label: 'Roundabout', x: -34, z: 0, yaw: Math.PI / 2 },
  { id: 'practice', label: 'Practice Course', x: -104, z: 118, yaw: Math.PI },
  { id: 'plaza', label: 'Drift Plaza', x: 105, z: -105, yaw: -Math.PI / 4 },
  { id: 'loop', label: 'Scenic Loop', x: 0, z: -140, yaw: Math.PI / 2 },
];

export const ROAD_SEGMENTS: RoadSegment[] = [
  // Central avenues connecting outer loop to roundabout
  { x1: -LOOP_HALF, z1: 0, x2: -ROUNDABOUT_INNER_R - 2, z2: 0, width: 14 },
  { x1: ROUNDABOUT_INNER_R + 2, z1: 0, x2: LOOP_HALF, z2: 0, width: 14 },
  { x1: 0, z1: -LOOP_HALF, x2: 0, z2: -ROUNDABOUT_INNER_R - 2, width: 14 },
  { x1: 0, z1: ROUNDABOUT_INNER_R + 2, x2: 0, z2: LOOP_HALF, width: 14 },

  // Inner grid streets
  { x1: -72, z1: -LOOP_HALF, x2: -72, z2: LOOP_HALF, width: 12 },
  { x1: 72, z1: -LOOP_HALF, x2: 72, z2: LOOP_HALF, width: 12 },
  { x1: -LOOP_HALF, z1: -72, x2: LOOP_HALF, z2: -72, width: 12 },
  { x1: -LOOP_HALF, z1: 72, x2: LOOP_HALF, z2: 72, width: 12 },

  // Practice pad & Drift plaza access stubs
  { x1: -72, z1: 104, x2: -86, z2: 104, width: 12 },
  { x1: 72, z1: -105, x2: 86, z2: -105, width: 12 },
];

// Practice parking bays (South-West pad)
export const PARKING_BAYS: ParkingBay[] = [
  { x: -116, z: 92, width: 3.6, length: 6.8, angle: 0 },
  { x: -110, z: 92, width: 3.6, length: 6.8, angle: 0 },
  { x: -104, z: 92, width: 3.6, length: 6.8, angle: 0 },
  { x: -98, z: 92, width: 3.6, length: 6.8, angle: 0 },
  // Parallel bay along west side
  { x: -119, z: 112, width: 3.5, length: 9.2, angle: 0 },
];

// Slalom & practice cones
export const CONE_POSITIONS: Array<[number, number]> = [
  // Slalom row inside practice course
  [-108, 108],
  [-102, 114],
  [-96, 108],
  [-90, 114],
  // Corners of practice bays
  [-119, 89],
  [-95, 89],
  // Roundabout inner edge markers (fun to clip!)
  [0, -14.5],
  [14.5, 0],
  [0, 14.5],
  [-14.5, 0],
  // Drift plaza center ring
  [105, -105],
  [112, -105],
  [98, -105],
  [105, -98],
  [105, -112],
];

// Helper: distance from point to outer rounded-rect loop centerline
function distToRoundedRectEdge(x: number, z: number, half: number, r: number): number {
  const ax = Math.abs(x);
  const az = Math.abs(z);
  const qx = Math.max(ax - (half - r), 0);
  const qz = Math.max(az - (half - r), 0);
  const outsideDist = Math.hypot(qx, qz);
  const insideDist = Math.min(Math.max(ax - (half - r), az - (half - r)), 0);
  return Math.abs(outsideDist + insideDist - r);
}

// Helper: distance from point to line segment
function distToSegment(
  px: number,
  pz: number,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
): number {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) return Math.hypot(px - x1, pz - z1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (pz - z1) * dz) / lenSq));
  return Math.hypot(px - (x1 + t * dx), pz - (z1 + t * dz));
}

export function isPointOnRoad(x: number, z: number, margin = 0): boolean {
  // Roundabout ring
  const distOrigin = Math.hypot(x, z);
  if (
    distOrigin >= ROUNDABOUT_INNER_R - margin &&
    distOrigin <= ROUNDABOUT_OUTER_R + margin
  ) {
    return true;
  }

  // Outer scenic loop
  if (
    distToRoundedRectEdge(x, z, LOOP_HALF, LOOP_CORNER_RADIUS) <=
    LOOP_ROAD_WIDTH / 2 + margin
  ) {
    return true;
  }

  // Straight road segments
  for (const seg of ROAD_SEGMENTS) {
    if (distToSegment(x, z, seg.x1, seg.z1, seg.x2, seg.z2) <= seg.width / 2 + margin) {
      return true;
    }
  }

  // Practice pad
  if (
    x >= PRACTICE_PAD.minX - margin &&
    x <= PRACTICE_PAD.maxX + margin &&
    z >= PRACTICE_PAD.minZ - margin &&
    z <= PRACTICE_PAD.maxZ + margin
  ) {
    return true;
  }

  // Drift plaza
  if (
    x >= DRIFT_PLAZA.minX - margin &&
    x <= DRIFT_PLAZA.maxX + margin &&
    z >= DRIFT_PLAZA.minZ - margin &&
    z <= DRIFT_PLAZA.maxZ + margin
  ) {
    return true;
  }

  return false;
}

export function isInsideRoundaboutIsland(x: number, z: number, extra = 0): boolean {
  return Math.hypot(x, z) < ROUNDABOUT_INNER_R + extra;
}

// Block definitions for buildings (strictly inside grid blocks, clear of roads)
export interface CityBlock {
  cx: number;
  cz: number;
  halfW: number;
  halfD: number;
  kind: 'buildings' | 'park' | 'practice' | 'plaza';
}

export const CITY_BLOCKS: CityBlock[] = [
  // Inner 4 quadrants around the roundabout (kept open on roundabout corner)
  { cx: -39, cz: -39, halfW: 24, halfD: 24, kind: 'buildings' },
  { cx: 39, cz: -39, halfW: 24, halfD: 24, kind: 'park' },
  { cx: -39, cz: 39, halfW: 24, halfD: 24, kind: 'park' },
  { cx: 39, cz: 39, halfW: 24, halfD: 24, kind: 'buildings' },

  // Outer-ring 12 blocks
  { cx: -106, cz: -106, halfW: 22, halfD: 22, kind: 'park' },
  { cx: -36, cz: -106, halfW: 25, halfD: 22, kind: 'buildings' },
  { cx: 36, cz: -106, halfW: 25, halfD: 22, kind: 'buildings' },
  { cx: 105, cz: -105, halfW: 21, halfD: 21, kind: 'plaza' },

  { cx: -106, cz: -36, halfW: 22, halfD: 25, kind: 'buildings' },
  { cx: 106, cz: -36, halfW: 22, halfD: 25, kind: 'park' },

  { cx: -106, cz: 36, halfW: 22, halfD: 25, kind: 'park' },
  { cx: 106, cz: 36, halfW: 22, halfD: 25, kind: 'buildings' },

  { cx: -104, cz: 104, halfW: 20, halfD: 20, kind: 'practice' },
  { cx: -36, cz: 106, halfW: 25, halfD: 22, kind: 'buildings' },
  { cx: 36, cz: 106, halfW: 25, halfD: 22, kind: 'park' },
  { cx: 106, cz: 106, halfW: 22, halfD: 22, kind: 'buildings' },
];
