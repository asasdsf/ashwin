export type MissionKind = 'checkpoints' | 'delivery' | 'drift' | 'cones' | 'parking';

export interface Waypoint {
  x: number;
  z: number;
  radius: number;
  label: string;
  color: string;
}

export interface MissionDef {
  id: string;
  title: string;
  shortTitle: string;
  kind: MissionKind;
  description: string;
  reward: number;
  timeLimitSec: number;
  targetCount: number; // checkpoints count, drift points, cones count, or 1 for parking
  waypoints: Waypoint[];
  recommendedBiome?: 'coast' | 'canyon' | 'alpine' | 'harbor';
  recommendedTime?: 'auto' | 'day' | 'sunset' | 'night';
  minSpeedKmh?: number;
}

export interface ActiveMissionState {
  id: string;
  title: string;
  kind: MissionKind;
  objectiveText: string;
  reward: number;
  timeLeftSec: number;
  timeLimitSec: number;
  progress: number;
  target: number;
  currentWaypoint: Waypoint | null;
  status: 'active' | 'passed' | 'failed';
  failReason?: string;
}

export const MISSIONS: MissionDef[] = [
  {
    id: 'sunset_courier',
    title: 'Sunset Courier',
    shortTitle: 'Courier',
    kind: 'checkpoints',
    description: 'Hit 5 highway checkpoints around the central avenues before the timer runs out.',
    reward: 2500,
    timeLimitSec: 52,
    targetCount: 5,
    recommendedTime: 'sunset',
    waypoints: [
      { x: 0, z: -48, radius: 7.5, label: 'North Ave', color: '#f59e0b' },
      { x: 72, z: -72, radius: 8.5, label: 'NE Junction', color: '#f59e0b' },
      { x: 140, z: 0, radius: 9.0, label: 'East Loop', color: '#f59e0b' },
      { x: 72, z: 72, radius: 8.5, label: 'SE Junction', color: '#f59e0b' },
      { x: 0, z: 72, radius: 8.5, label: 'South Gate', color: '#22c55e' },
    ],
  },
  {
    id: 'vip_dropoff',
    title: 'VIP Pickup',
    shortTitle: 'VIP Run',
    kind: 'delivery',
    description: 'Pick up the passenger at West Avenue, then drop them off at the Drift Plaza.',
    reward: 4000,
    timeLimitSec: 58,
    targetCount: 2,
    waypoints: [
      { x: -72, z: 0, radius: 7.5, label: 'Pickup', color: '#38bdf8' },
      { x: 105, z: -105, radius: 9.5, label: 'Dropoff', color: '#22c55e' },
    ],
  },
  {
    id: 'precision_valet',
    title: 'Precision Valet',
    shortTitle: 'Valet',
    kind: 'parking',
    description: 'Drive into the Practice Course and come to a full stop inside bay P2.',
    reward: 3500,
    timeLimitSec: 46,
    targetCount: 1,
    waypoints: [
      { x: -110, z: 92, radius: 4.5, label: 'Bay P2', color: '#22c55e' },
    ],
  },
  {
    id: 'slalom_smash',
    title: 'Cone Takedown',
    shortTitle: 'Cones',
    kind: 'cones',
    description: 'Knock down 5 traffic cones around the Roundabout, Plaza, or Practice Course.',
    reward: 3000,
    timeLimitSec: 50,
    targetCount: 5,
    waypoints: [
      { x: -102, z: 111, radius: 8.0, label: 'Course Cones', color: '#f97316' },
    ],
  },
  {
    id: 'drift_trial',
    title: 'Drift King Trial',
    shortTitle: 'Drift',
    kind: 'drift',
    description: 'Use Spacebar handbrake slides anywhere (try Drift Plaza!) to score 500 drift points.',
    reward: 5500,
    timeLimitSec: 65,
    targetCount: 500,
    waypoints: [
      { x: 105, z: -105, radius: 14, label: 'Drift Plaza', color: '#a855f7' },
    ],
  },
  {
    id: 'midnight_blitz',
    title: 'Midnight Blitz',
    shortTitle: 'Night Run',
    kind: 'checkpoints',
    description: 'Tear around all 4 sides of the outer loop at night before time expires.',
    reward: 7500,
    timeLimitSec: 56,
    targetCount: 4,
    recommendedTime: 'night',
    waypoints: [
      { x: 0, z: -140, radius: 9.5, label: 'North Blvd', color: '#38bdf8' },
      { x: 140, z: 0, radius: 9.5, label: 'East Harbor', color: '#38bdf8' },
      { x: 0, z: 140, radius: 9.5, label: 'South Strip', color: '#38bdf8' },
      { x: -140, z: 0, radius: 9.5, label: 'West Finish', color: '#22c55e' },
    ],
  },
];
