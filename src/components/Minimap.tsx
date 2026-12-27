import React from 'react';
import type { BiomeId } from '../game/types';
import {
  BIOMES,
  CITY_BLOCKS,
  DRIFT_PLAZA,
  LANDMARKS,
  LOOP_CORNER_RADIUS,
  LOOP_HALF,
  LOOP_ROAD_WIDTH,
  PRACTICE_PAD,
  ROAD_SEGMENTS,
  ROUNDABOUT_INNER_R,
  ROUNDABOUT_OUTER_R,
  WORLD_HALF,
  WORLD_SIZE,
} from '../game/worldData';

interface MinimapProps {
  biome: BiomeId;
  x: number;
  z: number;
  yaw: number;
  activeWaypoint?: { x: number; z: number; color: string; label: string } | null;
  onJump: (landmarkId: string) => void;
}

const SIZE = 148;

function toMap(v: number): number {
  return ((v + WORLD_HALF) / WORLD_SIZE) * SIZE;
}

function toLen(v: number): number {
  return (v / WORLD_SIZE) * SIZE;
}

export const Minimap: React.FC<MinimapProps> = ({ biome, x, z, yaw, activeWaypoint, onJump }) => {
  const cfg = BIOMES[biome];
  const carX = toMap(x);
  const carY = toMap(z);
  // In world coords, +Z is down on minimap, +X is right. yaw=0 faces +Z (down = 180deg)
  const headingDeg = (-yaw * 180) / Math.PI + 180;

  return (
    <div className="pointer-events-auto flex flex-col gap-1.5 rounded-xl border border-white/15 bg-slate-950/80 p-2 shadow-lg">
      <div className="flex items-center justify-between px-0.5 text-[11px] font-medium text-slate-300">
        <span className="whitespace-nowrap">{cfg.name}</span>
        <span className="text-[10px] text-slate-400">Jump</span>
      </div>

      <svg
        width={SIZE}
        height={SIZE}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className="block rounded-lg border border-white/10"
        aria-label="Interactive map minimap"
      >
        {/* Outer water/horizon background */}
        <rect x={0} y={0} width={SIZE} height={SIZE} fill={cfg.hasWater ? cfg.minimapWater : cfg.minimapBg} />

        {/* Island / plateau */}
        <rect
          x={toMap(-176)}
          y={toMap(-176)}
          width={toLen(352)}
          height={toLen(352)}
          rx={toLen(32)}
          fill={cfg.minimapBg}
        />

        {/* Park blocks */}
        {CITY_BLOCKS.filter((b) => b.kind === 'park').map((b, i) => (
          <rect
            key={i}
            x={toMap(b.cx - b.halfW)}
            y={toMap(b.cz - b.halfD)}
            width={toLen(b.halfW * 2)}
            height={toLen(b.halfD * 2)}
            rx={2}
            fill={cfg.minimapPark}
          />
        ))}

        {/* Practice & Drift pads */}
        <rect
          x={toMap(PRACTICE_PAD.minX)}
          y={toMap(PRACTICE_PAD.minZ)}
          width={toLen(PRACTICE_PAD.maxX - PRACTICE_PAD.minX)}
          height={toLen(PRACTICE_PAD.maxZ - PRACTICE_PAD.minZ)}
          rx={2}
          fill={cfg.minimapRoad}
          opacity={0.9}
        />
        <rect
          x={toMap(DRIFT_PLAZA.minX)}
          y={toMap(DRIFT_PLAZA.minZ)}
          width={toLen(DRIFT_PLAZA.maxX - DRIFT_PLAZA.minX)}
          height={toLen(DRIFT_PLAZA.maxZ - DRIFT_PLAZA.minZ)}
          rx={2}
          fill={cfg.minimapRoad}
          opacity={0.9}
        />

        {/* Outer loop road */}
        <rect
          x={toMap(-LOOP_HALF)}
          y={toMap(-LOOP_HALF)}
          width={toLen(LOOP_HALF * 2)}
          height={toLen(LOOP_HALF * 2)}
          rx={toLen(LOOP_CORNER_RADIUS)}
          fill="none"
          stroke={cfg.minimapRoad}
          strokeWidth={toLen(LOOP_ROAD_WIDTH)}
        />

        {/* Road segments */}
        {ROAD_SEGMENTS.map((s, i) => (
          <line
            key={i}
            x1={toMap(s.x1)}
            y1={toMap(s.z1)}
            x2={toMap(s.x2)}
            y2={toMap(s.z2)}
            stroke={cfg.minimapRoad}
            strokeWidth={toLen(s.width)}
            strokeLinecap="round"
          />
        ))}

        {/* Central Roundabout */}
        <circle
          cx={toMap(0)}
          cy={toMap(0)}
          r={toLen((ROUNDABOUT_INNER_R + ROUNDABOUT_OUTER_R) / 2)}
          fill="none"
          stroke={cfg.minimapRoad}
          strokeWidth={toLen(ROUNDABOUT_OUTER_R - ROUNDABOUT_INNER_R)}
        />
        <circle cx={toMap(0)} cy={toMap(0)} r={toLen(ROUNDABOUT_INNER_R - 1.5)} fill={cfg.minimapPark} />

        {/* Subtle center road lines */}
        <rect
          x={toMap(-LOOP_HALF)}
          y={toMap(-LOOP_HALF)}
          width={toLen(LOOP_HALF * 2)}
          height={toLen(LOOP_HALF * 2)}
          rx={toLen(LOOP_CORNER_RADIUS)}
          fill="none"
          stroke={cfg.minimapLine}
          strokeWidth={0.7}
          strokeDasharray="3 3"
          opacity={0.55}
        />

        {/* Clickable landmark markers */}
        {LANDMARKS.map((lm) => (
          <g
            key={lm.id}
            onClick={() => onJump(lm.id)}
            className="cursor-pointer"
          >
            <title>Jump to {lm.label}</title>
            <circle
              cx={toMap(lm.x)}
              cy={toMap(lm.z)}
              r={5.5}
              fill="rgba(15,23,42,0.72)"
              stroke="#fbbf24"
              strokeWidth={1.3}
            />
            <circle cx={toMap(lm.x)} cy={toMap(lm.z)} r={1.8} fill="#fbbf24" />
          </g>
        ))}

        {/* Active mission GPS route line & target marker */}
        {activeWaypoint && (
          <g>
            <line
              x1={carX}
              y1={carY}
              x2={toMap(activeWaypoint.x)}
              y2={toMap(activeWaypoint.z)}
              stroke={activeWaypoint.color}
              strokeWidth={2}
              strokeDasharray="4 3"
              opacity={0.9}
            />
            <circle
              cx={toMap(activeWaypoint.x)}
              cy={toMap(activeWaypoint.z)}
              r={7.5}
              fill="rgba(0,0,0,0.45)"
              stroke={activeWaypoint.color}
              strokeWidth={2.2}
            />
            <circle
              cx={toMap(activeWaypoint.x)}
              cy={toMap(activeWaypoint.z)}
              r={2.8}
              fill={activeWaypoint.color}
            />
          </g>
        )}

        {/* Live vehicle arrow */}
        <g transform={`translate(${carX}, ${carY}) rotate(${headingDeg})`}>
          <polygon
            points="0,-6.5 4.8,5 0,2.8 -4.8,5"
            fill="#f8fafc"
            stroke="#0f172a"
            strokeWidth={1.2}
          />
        </g>
      </svg>

      {/* Quick teleport chips */}
      <div className="flex flex-wrap gap-1 pt-0.5">
        {LANDMARKS.filter((l) => l.id !== 'start').map((lm) => (
          <button
            key={lm.id}
            type="button"
            onClick={() => onJump(lm.id)}
            className="whitespace-nowrap rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-medium text-slate-200 transition-colors hover:bg-amber-500/80 hover:text-slate-950"
          >
            {lm.id === 'practice' ? 'Course' : lm.id === 'roundabout' ? 'Circle' : lm.id === 'plaza' ? 'Plaza' : 'Loop'}
          </button>
        ))}
      </div>
    </div>
  );
};
