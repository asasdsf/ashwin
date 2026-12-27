export type StageId = 'coast' | 'canyon' | 'alpine' | 'harbor';

export type HillVehicleId = 'atv' | 'jeep' | 'tractor' | 'coupe' | 'truck' | 'bus' | 'supercar';

export type LiveryStyle = 'none' | 'stripe' | 'rally' | 'twotone' | 'flames';
export type RimStyle = 'alloy' | 'mesh' | 'offroad' | 'turbo';
export type SpoilerStyle = 'none' | 'lip' | 'gt' | 'rally';
export type RoofStyle = 'none' | 'lightbar' | 'rack' | 'scoop';
export type NeonStyle = 'none' | 'cyan' | 'amber' | 'rose' | 'emerald';
export type HeadlightStyle = 'warm' | 'xenon' | 'amber';
export type RideHeight = 'low' | 'stock' | 'lifted';
export type WheelSize = 'compact' | 'standard' | 'monster';

export interface VehicleCustom {
  bodyColor: string;
  accentColor: string;
  rimColor: string;
  livery: LiveryStyle;
  rimStyle: RimStyle;
  spoiler: SpoilerStyle;
  roofGear: RoofStyle;
  neon: NeonStyle;
  headlight: HeadlightStyle;
  rideHeight: RideHeight;
  wheelSize: WheelSize;
  badge: string;
}

export interface UpgradeLevels {
  engine: number; // 1..5
  suspension: number; // 1..5
  tires: number; // 1..5
  fuel: number; // 1..5
}

export interface HillStageConfig {
  id: StageId;
  name: string;
  swatch: string;
  bgImage: string;
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  sunColor: string;
  sunGlow: string;
  isNight: boolean;
  farHillColor: string;
  midHillColor: string;
  nearHillColor: string;
  surfaceColor: string;
  surfaceEdge: string;
  soilTop: string;
  soilBottom: string;
  soilRockColor: string;
  dustColor: string;
  propType: 'palm' | 'cactus' | 'pine' | 'crane';
  roughness: number; // amplitude multiplier
  steepness: number; // frequency multiplier
  gravity: number;
}

export interface HillVehicleConfig {
  id: HillVehicleId;
  label: string;
  cost: number;
  bodyColor: string;
  accentColor: string;
  wheelbase: number;
  wheelRadius: number;
  bodyLength: number;
  bodyHeight: number;
  enginePower: number;
  grip: number;
  suspStiff: number;
  suspDamp: number;
  airTorque: number;
  fuelCapacity: number; // seconds at idle/normal burn
  hasRoof: boolean;
}

export interface HillPickup {
  id: number;
  kind: 'coin' | 'fuel';
  value: number; // 5, 25, 100, 500 for coins
  x: number;
  y: number;
  collected: boolean;
}

export interface HillHudSnapshot {
  status: 'ready' | 'playing' | 'paused' | 'gameover';
  gameOverReason: 'fuel' | 'flip' | null;
  stage: StageId;
  vehicle: HillVehicleId;
  custom: VehicleCustom;
  distanceM: number;
  bestDistanceM: number;
  coinsRun: number;
  flipsRun: number;
  cash: number;
  fuelRatio: number; // 0..1
  nitroRatio: number; // 0..1
  rpmRatio: number; // 0..1
  speedKmh: number;
  tiltDeg: number;
  airTime: number;
  lastPopup: { text: string; color: string; seq: number } | null;
  upgrades: UpgradeLevels;
  unlockedVehicles: HillVehicleId[];
  muted: boolean;
  gasPressed: boolean;
  brakePressed: boolean;
  handbrakePressed: boolean;
  nitroPressed: boolean;
  absEnabled: boolean;
  absActive: boolean;
  hillHoldActive: boolean;
  lowGear: boolean;
  lightsOn: boolean;
  raceMode: boolean;
  rivalDistanceM: number;
  position: 1 | 2;
  gear: number;
  camZoomMode: 'normal' | 'wide' | 'close';
}
