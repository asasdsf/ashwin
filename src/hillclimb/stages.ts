import type {
  HeadlightStyle,
  HillStageConfig,
  HillVehicleConfig,
  HillVehicleId,
  LiveryStyle,
  NeonStyle,
  RideHeight,
  RimStyle,
  RoofStyle,
  SpoilerStyle,
  StageId,
  VehicleCustom,
  WheelSize,
} from './types';

export const STAGE_ORDER: StageId[] = ['coast', 'canyon', 'alpine', 'harbor'];

export const HILL_STAGES: Record<StageId, HillStageConfig> = {
  coast: {
    id: 'coast',
    name: 'Sunset Dunes',
    swatch: '#2aa3b0',
    bgImage: '/src/assets/images/bg_coast_3d_1798287943136.jpg',
    skyTop: '#245d99',
    skyMid: '#7cb5d6',
    skyBottom: '#fad6a5',
    sunColor: '#fff1c1',
    sunGlow: 'rgba(255,214,130,0.42)',
    isNight: false,
    farHillColor: '#7ca7b5',
    midHillColor: '#5c938a',
    nearHillColor: '#4e875c',
    surfaceColor: '#66a85c',
    surfaceEdge: '#447a3f',
    soilTop: '#b8824f',
    soilBottom: '#784c2c',
    soilRockColor: 'rgba(92,56,28,0.34)',
    dustColor: '#e2c99d',
    propType: 'palm',
    roughness: 1.0,
    steepness: 1.0,
    gravity: 660,
  },
  canyon: {
    id: 'canyon',
    name: 'Red Canyon',
    swatch: '#c8603c',
    bgImage: '/src/assets/images/bg_canyon_3d_1798287939732.jpg',
    skyTop: '#2a4f8a',
    skyMid: '#94a8bf',
    skyBottom: '#f2ba82',
    sunColor: '#ffe3a8',
    sunGlow: 'rgba(255,176,102,0.4)',
    isNight: false,
    farHillColor: '#b57b65',
    midHillColor: '#a35d42',
    nearHillColor: '#8c4731',
    surfaceColor: '#d98e54',
    surfaceEdge: '#a85f30',
    soilTop: '#b85c35',
    soilBottom: '#692d1a',
    soilRockColor: 'rgba(72,28,16,0.38)',
    dustColor: '#dca97b',
    propType: 'cactus',
    roughness: 1.24,
    steepness: 1.12,
    gravity: 680,
  },
  alpine: {
    id: 'alpine',
    name: 'Alpine Peaks',
    swatch: '#3a7d5c',
    bgImage: '/src/assets/images/bg_alpine_3d_1798287941960.jpg',
    skyTop: '#1c4a80',
    skyMid: '#7cb1d9',
    skyBottom: '#dcecf5',
    sunColor: '#fffbe8',
    sunGlow: 'rgba(220,242,255,0.42)',
    isNight: false,
    farHillColor: '#8ca9ba',
    midHillColor: '#698a99',
    nearHillColor: '#3f6e50',
    surfaceColor: '#edf3f7',
    surfaceEdge: '#9cb5c4',
    soilTop: '#6b7a85',
    soilBottom: '#39434d',
    soilRockColor: 'rgba(42,50,58,0.35)',
    dustColor: '#e9f2f7',
    propType: 'pine',
    roughness: 1.38,
    steepness: 1.18,
    gravity: 650,
  },
  harbor: {
    id: 'harbor',
    name: 'Midnight Docks',
    swatch: '#1f365c',
    bgImage: '/src/assets/images/bg_harbor_3d_1798287944054.jpg',
    skyTop: '#060c18',
    skyMid: '#12223d',
    skyBottom: '#264166',
    sunColor: '#dce9ff',
    sunGlow: 'rgba(130,175,240,0.32)',
    isNight: true,
    farHillColor: '#162438',
    midHillColor: '#1c2d45',
    nearHillColor: '#23344d',
    surfaceColor: '#3b4757',
    surfaceEdge: '#ebb747',
    soilTop: '#242d3b',
    soilBottom: '#11161f',
    soilRockColor: 'rgba(140,170,210,0.12)',
    dustColor: '#7b8b9e',
    propType: 'crane',
    roughness: 1.15,
    steepness: 1.08,
    gravity: 620,
  },
};

export const VEHICLE_ORDER: HillVehicleId[] = ['atv', 'jeep', 'tractor', 'coupe', 'truck', 'bus', 'supercar'];

export const HILL_VEHICLES: Record<HillVehicleId, HillVehicleConfig> = {
  atv: {
    id: 'atv',
    label: 'ATV Quad',
    cost: 0,
    bodyColor: '#f59e0b',
    accentColor: '#111827',
    wheelbase: 64,
    wheelRadius: 20,
    bodyLength: 88,
    bodyHeight: 24,
    enginePower: 640,
    grip: 1.26,
    suspStiff: 170,
    suspDamp: 14.0,
    airTorque: 3.9,
    fuelCapacity: 36,
    hasRoof: false,
  },
  jeep: {
    id: 'jeep',
    label: 'Rally Jeep',
    cost: 0,
    bodyColor: '#cf2a2a',
    accentColor: '#f5b041',
    wheelbase: 80,
    wheelRadius: 22,
    bodyLength: 114,
    bodyHeight: 36,
    enginePower: 540,
    grip: 1.04,
    suspStiff: 158,
    suspDamp: 14.5,
    airTorque: 3.15,
    fuelCapacity: 34,
    hasRoof: false,
  },
  tractor: {
    id: 'tractor',
    label: 'Heavy Tractor',
    cost: 0,
    bodyColor: '#168a39',
    accentColor: '#eab308',
    wheelbase: 84,
    wheelRadius: 23,
    bodyLength: 112,
    bodyHeight: 38,
    enginePower: 610,
    grip: 1.44,
    suspStiff: 155,
    suspDamp: 15.0,
    airTorque: 2.75,
    fuelCapacity: 42,
    hasRoof: false,
  },
  coupe: {
    id: 'coupe',
    label: 'GT Coupe',
    cost: 2500,
    bodyColor: '#1b56d6',
    accentColor: '#f4f2ec',
    wheelbase: 88,
    wheelRadius: 19,
    bodyLength: 128,
    bodyHeight: 28,
    enginePower: 690,
    grip: 1.14,
    suspStiff: 185,
    suspDamp: 16.5,
    airTorque: 3.45,
    fuelCapacity: 32,
    hasRoof: true,
  },
  truck: {
    id: 'truck',
    label: '4x4 Monster',
    cost: 6000,
    bodyColor: '#148573',
    accentColor: '#f59e0b',
    wheelbase: 90,
    wheelRadius: 29,
    bodyLength: 130,
    bodyHeight: 40,
    enginePower: 640,
    grip: 1.32,
    suspStiff: 145,
    suspDamp: 13.5,
    airTorque: 3.0,
    fuelCapacity: 40,
    hasRoof: true,
  },
  bus: {
    id: 'bus',
    label: 'Hill Bus',
    cost: 10000,
    bodyColor: '#d98a1c',
    accentColor: '#18202c',
    wheelbase: 122,
    wheelRadius: 24,
    bodyLength: 168,
    bodyHeight: 50,
    enginePower: 580,
    grip: 1.1,
    suspStiff: 170,
    suspDamp: 15.5,
    airTorque: 2.25,
    fuelCapacity: 46,
    hasRoof: true,
  },
  supercar: {
    id: 'supercar',
    label: 'Apex GT-R',
    cost: 14000,
    bodyColor: '#e85d04',
    accentColor: '#111827',
    wheelbase: 94,
    wheelRadius: 19,
    bodyLength: 138,
    bodyHeight: 24,
    enginePower: 780,
    grip: 1.24,
    suspStiff: 205,
    suspDamp: 18.0,
    airTorque: 3.6,
    fuelCapacity: 34,
    hasRoof: true,
  },
};

export const PAINT_SWATCHES: Array<{ label: string; hex: string }> = [
  { label: 'Crimson', hex: '#cf2a2a' },
  { label: 'Cobalt', hex: '#1b56d6' },
  { label: 'Emerald', hex: '#148573' },
  { label: 'Sunset', hex: '#e85d04' },
  { label: 'Gold', hex: '#d99b18' },
  { label: 'Obsidian', hex: '#1f242e' },
  { label: 'Pearl', hex: '#eef2f6' },
  { label: 'Violet', hex: '#6d28d9' },
];

export const ACCENT_SWATCHES: Array<{ label: string; hex: string }> = [
  { label: 'White', hex: '#f8fafc' },
  { label: 'Gold', hex: '#fbbf24' },
  { label: 'Cyan', hex: '#22d3ee' },
  { label: 'Lime', hex: '#a3e635' },
  { label: 'Carbon', hex: '#111827' },
  { label: 'Rose', hex: '#fb7185' },
];

export const RIM_SWATCHES: Array<{ label: string; hex: string }> = [
  { label: 'Silver', hex: '#d1d5db' },
  { label: 'Gold', hex: '#eab308' },
  { label: 'Bronze', hex: '#a16207' },
  { label: 'Gunmetal', hex: '#64748b' },
  { label: 'Black', hex: '#1f2937' },
];

export const LIVERY_OPTIONS: Array<{ id: LiveryStyle; label: string }> = [
  { id: 'none', label: 'Clean' },
  { id: 'stripe', label: 'Stripe' },
  { id: 'rally', label: 'Rally' },
  { id: 'twotone', label: '2-Tone' },
  { id: 'flames', label: 'Flames' },
];

export const RIM_OPTIONS: Array<{ id: RimStyle; label: string }> = [
  { id: 'alloy', label: '5-Spoke' },
  { id: 'mesh', label: 'Mesh' },
  { id: 'offroad', label: 'Beadlock' },
  { id: 'turbo', label: 'Turbo' },
];

export const SPOILER_OPTIONS: Array<{ id: SpoilerStyle; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'lip', label: 'Lip' },
  { id: 'gt', label: 'GT Wing' },
  { id: 'rally', label: 'Rally' },
];

export const ROOF_OPTIONS: Array<{ id: RoofStyle; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'lightbar', label: 'LED Bar' },
  { id: 'rack', label: 'Rack' },
  { id: 'scoop', label: 'Scoop' },
];

export const NEON_OPTIONS: Array<{ id: NeonStyle; label: string; color: string }> = [
  { id: 'none', label: 'Off', color: '#475569' },
  { id: 'cyan', label: 'Cyan', color: '#22d3ee' },
  { id: 'amber', label: 'Amber', color: '#fbbf24' },
  { id: 'rose', label: 'Rose', color: '#fb7185' },
  { id: 'emerald', label: 'Green', color: '#34d399' },
];

export const HEADLIGHT_OPTIONS: Array<{ id: HeadlightStyle; label: string; tint: string }> = [
  { id: 'warm', label: 'Warm', tint: '#fef08a' },
  { id: 'xenon', label: 'Xenon', tint: '#bae6fd' },
  { id: 'amber', label: 'Amber', tint: '#fbbf24' },
];

export const RIDE_HEIGHT_OPTIONS: Array<{ id: RideHeight; label: string; offset: number }> = [
  { id: 'low', label: 'Low', offset: -6 },
  { id: 'stock', label: 'Stock', offset: 0 },
  { id: 'lifted', label: 'Lifted', offset: 11 },
];

export const WHEEL_SIZE_OPTIONS: Array<{ id: WheelSize; label: string; mult: number }> = [
  { id: 'compact', label: 'Small', mult: 0.88 },
  { id: 'standard', label: 'Stock', mult: 1.0 },
  { id: 'monster', label: 'Big', mult: 1.2 },
];

export const BADGE_OPTIONS: string[] = ['', '01', '07', '46', '66', '99', 'GT'];

export function getDefaultCustom(vid: HillVehicleId): VehicleCustom {
  const base = HILL_VEHICLES[vid];
  if (vid === 'atv') {
    return {
      bodyColor: base.bodyColor,
      accentColor: base.accentColor,
      rimColor: '#1f2937',
      livery: 'rally',
      rimStyle: 'offroad',
      spoiler: 'none',
      roofGear: 'none',
      neon: 'amber',
      headlight: 'xenon',
      rideHeight: 'stock',
      wheelSize: 'standard',
      badge: '01',
    };
  }
  if (vid === 'tractor') {
    return {
      bodyColor: base.bodyColor,
      accentColor: base.accentColor,
      rimColor: '#eab308',
      livery: 'stripe',
      rimStyle: 'offroad',
      spoiler: 'none',
      roofGear: 'lightbar',
      neon: 'none',
      headlight: 'warm',
      rideHeight: 'stock',
      wheelSize: 'standard',
      badge: '99',
    };
  }
  if (vid === 'coupe') {
    return {
      bodyColor: base.bodyColor,
      accentColor: base.accentColor,
      rimColor: '#d1d5db',
      livery: 'stripe',
      rimStyle: 'mesh',
      spoiler: 'gt',
      roofGear: 'none',
      neon: 'none',
      headlight: 'xenon',
      rideHeight: 'low',
      wheelSize: 'standard',
      badge: '07',
    };
  }
  if (vid === 'truck') {
    return {
      bodyColor: base.bodyColor,
      accentColor: base.accentColor,
      rimColor: '#1f2937',
      livery: 'twotone',
      rimStyle: 'offroad',
      spoiler: 'none',
      roofGear: 'lightbar',
      neon: 'none',
      headlight: 'amber',
      rideHeight: 'lifted',
      wheelSize: 'monster',
      badge: '46',
    };
  }
  if (vid === 'bus') {
    return {
      bodyColor: base.bodyColor,
      accentColor: base.accentColor,
      rimColor: '#d1d5db',
      livery: 'stripe',
      rimStyle: 'turbo',
      spoiler: 'none',
      roofGear: 'rack',
      neon: 'none',
      headlight: 'warm',
      rideHeight: 'stock',
      wheelSize: 'standard',
      badge: '04',
    };
  }
  if (vid === 'supercar') {
    return {
      bodyColor: base.bodyColor,
      accentColor: base.accentColor,
      rimColor: '#eab308',
      livery: 'rally',
      rimStyle: 'mesh',
      spoiler: 'gt',
      roofGear: 'scoop',
      neon: 'amber',
      headlight: 'xenon',
      rideHeight: 'low',
      wheelSize: 'standard',
      badge: 'GT',
    };
  }
  return {
    bodyColor: base.bodyColor,
    accentColor: base.accentColor,
    rimColor: '#d1d5db',
    livery: 'stripe',
    rimStyle: 'offroad',
    spoiler: 'none',
    roofGear: 'lightbar',
    neon: 'none',
    headlight: 'warm',
    rideHeight: 'stock',
    wheelSize: 'standard',
    badge: '01',
  };
}

export const UPGRADE_BASE_COST: Record<'engine' | 'suspension' | 'tires' | 'fuel', number> = {
  engine: 600,
  suspension: 500,
  tires: 550,
  fuel: 450,
};

export function getUpgradeCost(key: 'engine' | 'suspension' | 'tires' | 'fuel', level: number): number {
  return Math.round(UPGRADE_BASE_COST[key] * Math.pow(1.75, level - 1));
}

// Smooth deterministic rolling hill terrain (px units; +Y is DOWN on canvas)
// Difficulty smoothly ramps up as x increases!
export function getTerrainHeight(x: number, stageId: StageId): number {
  if (x <= 180) return 0; // flat starting pad
  const cfg = HILL_STAGES[stageId];
  const d = x - 180;
  // Smooth start ramp over first 260px
  const ease = Math.min(1, d / 260);
  const progress = Math.min(1.65, 1 + d / 7500);
  const freq = cfg.steepness;
  const amp = cfg.roughness * ease * progress;

  const h1 = Math.sin(d * 0.0042 * freq) * 68;
  const h2 = Math.sin(d * 0.0098 * freq + 1.1) * 34;
  const h3 = Math.sin(d * 0.0195 * freq + 2.4) * 16;
  // Gentle upward mountain trend with exciting dips
  const climb = -Math.pow(d / 3200, 1.18) * 120 * cfg.roughness;

  return (h1 + h2 + h3) * amp + climb;
}

export function getTerrainSlope(x: number, stageId: StageId): number {
  const eps = 4;
  return (getTerrainHeight(x + eps, stageId) - getTerrainHeight(x - eps, stageId)) / (eps * 2);
}
