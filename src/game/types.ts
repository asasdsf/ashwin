export type BiomeId = 'coast' | 'canyon' | 'alpine' | 'harbor';

export type VehicleId = 'sedan' | 'bus' | 'van' | 'coupe';

export type CameraMode = 'chase' | 'overhead' | 'bumper' | 'orbit';

export type SignalState = 'off' | 'left' | 'right' | 'hazard';

export type GearMode = 'auto' | 'manual';

export type TimeOfDay = 'auto' | 'day' | 'sunset' | 'night';

export interface PaintFinish {
  id: string;
  label: string;
  hex: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
}

export interface VehicleSpec {
  id: VehicleId;
  label: string;
  length: number;
  width: number;
  height: number;
  wheelbase: number;
  wheelRadius: number;
  wheelWidth: number;
  maxSpeed: number; // m/s
  reverseSpeed: number; // m/s
  accel: number; // m/s^2
  brakeForce: number; // m/s^2
  maxSteer: number; // radians
  turnGrip: number;
  bodyRollFactor: number;
  bodyPitchFactor: number;
  collisionRadius: number;
  chaseDistance: number;
  chaseHeight: number;
  bumperZ: number;
  bumperY: number;
  defaultPaint: string;
}

export interface BiomeConfig {
  id: BiomeId;
  name: string;
  shortName: string;
  subtitle: string;
  swatch: string;
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  groundBase: string;
  groundSecondary: string;
  groundAccent: string;
  waterColor: string;
  hasWater: boolean;
  roadColor: string;
  roadLineColor: string;
  roadCenterLineColor: string;
  sidewalkColor: string;
  padColor: string;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  sunColor: string;
  sunIntensity: number;
  sunPos: [number, number, number];
  rimColor: string;
  rimIntensity: number;
  exposure: number;
  isNight: boolean;
  minimapBg: string;
  minimapPark: string;
  minimapWater: string;
  minimapRoad: string;
  minimapLine: string;
  buildingPalette: string[];
  roofPalette: string[];
  treeColorA: string;
  treeColorB: string;
  trunkColor: string;
  rockColor: string;
  dustColor: string;
}

export interface Landmark {
  id: string;
  label: string;
  x: number;
  z: number;
  yaw: number;
}

export interface RoadSegment {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  width: number;
}

export interface StaticCollider {
  type: 'box' | 'circle';
  x: number;
  z: number;
  hx?: number;
  hz?: number;
  radius?: number;
  rotY?: number;
}

export interface ParkingBay {
  x: number;
  z: number;
  width: number;
  length: number;
  angle: number;
}

export interface HudSnapshot {
  started: boolean;
  speedKmh: number;
  topSpeedKmh: number;
  gearLabel: string;
  gearMode: GearMode;
  rpmRatio: number;
  signal: SignalState;
  blinkerOn: boolean;
  handbrake: boolean;
  headlights: boolean;
  onRoad: boolean;
  drifting: boolean;
  x: number;
  z: number;
  yaw: number;
  headingDeg: number;
  steerAngle: number;
  cameraMode: CameraMode;
  biome: BiomeId;
  timeOfDay: TimeOfDay;
  isNightActive: boolean;
  vehicle: VehicleId;
  paintHex: string;
  muted: boolean;
  distanceKm: number;
  conesHit: number;
  inParkingBay: boolean;
  trafficCount: number;
  cash: number;
  completedMissionIds: string[];
  activeMission: import('./missions').ActiveMissionState | null;
  webglError: string | null;
}

export interface TouchInputState {
  steer: number; // -1 left .. +1 right
  throttle: number; // 0..1
  brake: number; // 0..1
  handbrake: boolean;
}
