import React, { useState } from 'react';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  CircleHelp,
  CornerUpLeft,
  CornerUpRight,
  Disc3,
  Flag,
  Lightbulb,
  Moon,
  Play,
  RotateCcw,
  Sun,
  Sunset,
  TriangleAlert,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  BiomeId,
  CameraMode,
  HudSnapshot,
  TimeOfDay,
  TouchInputState,
  VehicleId,
} from '../game/types';
import {
  BIOME_ORDER,
  BIOMES,
  PAINT_FINISHES,
  VEHICLE_SPECS,
} from '../game/worldData';
import { MISSIONS } from '../game/missions';
import { Minimap } from './Minimap';
import { TouchControls } from './TouchControls';

interface HudOverlayProps {
  hud: HudSnapshot;
  onStart: () => void;
  onBiome: (id: BiomeId) => void;
  onTimeOfDay: (tod: TimeOfDay) => void;
  onVehicle: (id: VehicleId) => void;
  onPaint: (hex: string) => void;
  onCameraCycle: () => void;
  onCameraMode: (mode: CameraMode) => void;
  onSignal: (kind: 'left' | 'right' | 'hazard') => void;
  onHeadlights: () => void;
  onHorn: () => void;
  onReset: (landmarkId?: string) => void;
  onMuteToggle: () => void;
  onGearShift: (delta: number) => void;
  onGearModeToggle: () => void;
  onTouchInput: (partial: Partial<TouchInputState>) => void;
  onStartMission: (missionId: string) => void;
  onNextMission: () => void;
  onCancelMission: () => void;
}

type DockTab = 'tasks' | 'maps' | 'garage' | 'drive';

const CAMERA_LABELS: Record<CameraMode, string> = {
  chase: 'Chase',
  overhead: 'Map',
  bumper: 'Hood',
  orbit: 'Orbit',
};

const VEHICLE_ORDER: VehicleId[] = ['sedan', 'coupe', 'van', 'bus'];

function getCompassLabel(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(deg / 45) % 8];
}

function formatTimer(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

const SpeedGauge: React.FC<{
  speedKmh: number;
  rpmRatio: number;
  gearLabel: string;
  gearMode: 'auto' | 'manual';
  steerAngle: number;
  leftLit: boolean;
  rightLit: boolean;
  headlights: boolean;
  handbrake: boolean;
  distanceKm: number;
  topSpeedKmh: number;
  onGearModeToggle: () => void;
  onGearShift: (delta: number) => void;
}> = ({
  speedKmh,
  rpmRatio,
  gearLabel,
  gearMode,
  steerAngle,
  leftLit,
  rightLit,
  headlights,
  handbrake,
  distanceKm,
  topSpeedKmh,
  onGearModeToggle,
  onGearShift,
}) => {
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const arcLen = circumference * (240 / 360);
  const fillLen = arcLen * Math.min(1, Math.max(0.02, rpmRatio));
  const strokeColor = rpmRatio > 0.86 ? '#f43f5e' : rpmRatio > 0.68 ? '#f59e0b' : '#38bdf8';
  const wheelDeg = Math.round((-steerAngle * 180) / Math.PI * 2.2);

  return (
    <div className="pointer-events-auto flex items-center gap-3 rounded-2xl border border-white/15 bg-slate-950/88 px-3.5 py-2.5 shadow-xl">
      <div className="relative h-24 w-24 shrink-0">
        <svg viewBox="0 0 108 108" className="h-full w-full">
          <circle
            cx={54}
            cy={54}
            r={radius}
            fill="none"
            stroke="rgba(255,255,255,0.12)"
            strokeWidth={7}
            strokeDasharray={`${arcLen} ${circumference}`}
            strokeLinecap="round"
            transform="rotate(150 54 54)"
          />
          <circle
            cx={54}
            cy={54}
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth={7}
            strokeDasharray={`${fillLen} ${circumference}`}
            strokeLinecap="round"
            transform="rotate(150 54 54)"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center pt-1">
          <span className="font-display tabular-nums text-[28px] font-bold leading-none text-white">
            {speedKmh}
          </span>
          <span className="mt-0.5 text-[10px] font-medium text-slate-400">km/h</span>
        </div>
      </div>

      <div className="flex flex-col gap-1.5 pr-1">
        <div className="flex items-center justify-between gap-2">
          <span
            className={`text-xs font-bold ${leftLit ? 'text-amber-400' : 'text-slate-600'}`}
            aria-label="Left blinker"
          >
            ◀
          </span>
          <div className="flex items-center gap-1.5">
            <Lightbulb
              className={`h-3.5 w-3.5 ${headlights ? 'text-amber-300' : 'text-slate-600'}`}
              aria-label="Headlights"
            />
            <span
              className={`rounded px-1 text-[9px] font-bold ${
                handbrake ? 'bg-rose-500/90 text-white' : 'bg-white/5 text-slate-600'
              }`}
            >
              P
            </span>
          </div>
          <span
            className={`text-xs font-bold ${rightLit ? 'text-amber-400' : 'text-slate-600'}`}
            aria-label="Right blinker"
          >
            ▶
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onGearShift(-1)}
            className="flex h-7 w-6 items-center justify-center rounded bg-white/10 text-xs font-bold text-slate-200 hover:bg-white/20"
            title="Shift down (X)"
          >
            -
          </button>
          <button
            type="button"
            onClick={onGearModeToggle}
            className="font-display flex h-7 min-w-[2.6rem] items-center justify-center rounded-md border border-amber-400/35 bg-slate-900 px-1.5 text-sm font-bold text-amber-300 hover:bg-slate-800"
            title={`Toggle Auto / Manual (${gearMode === 'auto' ? 'Auto' : 'Manual'})`}
          >
            {gearLabel}
          </button>
          <button
            type="button"
            onClick={() => onGearShift(1)}
            className="flex h-7 w-6 items-center justify-center rounded bg-white/10 text-xs font-bold text-slate-200 hover:bg-white/20"
            title="Shift up (Z)"
          >
            +
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400 tabular-nums">
          <span>{distanceKm.toFixed(1)} km</span>
          <span aria-hidden="true">·</span>
          <span>Best {topSpeedKmh}</span>
        </div>

        <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
          <Disc3
            className="h-3.5 w-3.5 text-slate-300 transition-transform duration-75"
            style={{ transform: `rotate(${wheelDeg}deg)` }}
          />
          <span>{gearMode === 'auto' ? 'Automatic' : 'Manual'}</span>
        </div>
      </div>
    </div>
  );
};

export const HudOverlay: React.FC<HudOverlayProps> = ({
  hud,
  onStart,
  onBiome,
  onTimeOfDay,
  onVehicle,
  onPaint,
  onCameraCycle,
  onCameraMode,
  onSignal,
  onHeadlights,
  onHorn,
  onReset,
  onMuteToggle,
  onGearShift,
  onGearModeToggle,
  onTouchInput,
  onStartMission,
  onNextMission,
  onCancelMission,
}) => {
  const [dockOpen, setDockOpen] = useState(true);
  const [dockTab, setDockTab] = useState<DockTab>('tasks');
  const [showHelp, setShowHelp] = useState(false);
  const [showWheel, setShowWheel] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches,
  );

  const leftLit = (hud.signal === 'left' || hud.signal === 'hazard') && hud.blinkerOn;
  const rightLit = (hud.signal === 'right' || hud.signal === 'hazard') && hud.blinkerOn;
  const mission = hud.activeMission;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 sm:p-4">
      {/* Top Row */}
      <div className="flex items-start justify-between gap-3">
        {/* Top-Left Wordmark + Bankroll Cash + Next Task button */}
        <div className="pointer-events-auto flex flex-col gap-1.5">
          <div className="flex items-center gap-2.5 rounded-xl border border-white/15 bg-slate-950/85 px-3.5 py-2 shadow-lg">
            <span className="font-display whitespace-nowrap text-lg font-bold tracking-tight text-white">
              RoamMap 3D
            </span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span className="font-display tabular-nums text-sm font-bold text-emerald-400">
              ${hud.cash.toLocaleString()}
            </span>
            <button
              type="button"
              onClick={() => setShowHelp((v) => !v)}
              className="ml-0.5 flex h-6 w-6 items-center justify-center rounded-md text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
              title="Keyboard controls"
              aria-label="Toggle keyboard controls help"
            >
              <CircleHelp className="h-4 w-4" />
            </button>
          </div>

          {hud.started && (
            <div className="flex items-center gap-1.5">
              <span className="rounded-lg border border-white/10 bg-slate-950/80 px-2.5 py-1 text-[11px] font-medium text-slate-300 tabular-nums">
                Tasks {hud.completedMissionIds.length}/{MISSIONS.length}
              </span>
              {!mission && (
                <button
                  type="button"
                  onClick={onNextMission}
                  className="flex items-center gap-1 rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-bold text-slate-950 shadow transition-colors hover:bg-amber-300"
                >
                  <Flag className="h-3 w-3" />
                  <span>Start Task</span>
                </button>
              )}
            </div>
          )}

          {showHelp && (
            <div className="w-64 rounded-xl border border-white/15 bg-slate-950/92 p-3 text-xs text-slate-200 shadow-xl">
              <div className="mb-2 font-semibold text-white">Controls</div>
              <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[11px]">
                <span className="font-mono text-amber-300">Arrows / WASD</span>
                <span>Drive &amp; Steer</span>
                <span className="font-mono text-amber-300">Space</span>
                <span>Handbrake &amp; Drift</span>
                <span className="font-mono text-amber-300">Q / E / H</span>
                <span>Signals &amp; Hazards</span>
                <span className="font-mono text-amber-300">C</span>
                <span>Cycle Camera View</span>
                <span className="font-mono text-amber-300">L / F</span>
                <span>Headlights / Horn</span>
                <span className="font-mono text-amber-300">Z / X</span>
                <span>Shift Up / Down</span>
                <span className="font-mono text-amber-300">R</span>
                <span>Reset to Road</span>
              </div>
            </div>
          )}

          {hud.started && hud.inParkingBay && (
            <div className="w-fit rounded-lg border border-emerald-400/40 bg-emerald-950/90 px-2.5 py-1 text-xs font-medium text-emerald-200">
              Parked in Bay
            </div>
          )}
          {hud.started && hud.drifting && (
            <div className="w-fit rounded-lg border border-amber-400/40 bg-amber-950/90 px-2.5 py-1 text-xs font-semibold text-amber-200">
              Drift
            </div>
          )}
        </div>

        {/* Top-Center: Active Mission Objective Card OR Compass Strip */}
        {hud.started && mission && mission.status === 'active' ? (
          <div className="pointer-events-auto flex min-w-[230px] max-w-sm flex-col gap-1.5 rounded-2xl border border-amber-400/45 bg-slate-950/90 px-4 py-2.5 shadow-2xl">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                <Flag className="h-3.5 w-3.5 text-amber-400" />
                <span className="font-display text-sm font-bold text-white">{mission.title}</span>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`font-display tabular-nums text-base font-bold ${
                    mission.timeLeftSec <= 10 ? 'text-rose-400' : 'text-amber-300'
                  }`}
                >
                  {formatTimer(mission.timeLeftSec)}
                </span>
                <button
                  type="button"
                  onClick={onCancelMission}
                  className="rounded p-0.5 text-slate-400 hover:bg-white/10 hover:text-white"
                  title="Cancel task"
                  aria-label="Cancel task"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            <div className="text-xs font-medium text-slate-200">{mission.objectiveText}</div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full bg-amber-400 transition-all duration-150"
                style={{ width: `${Math.min(100, Math.round((mission.progress / Math.max(1, mission.target)) * 100))}%` }}
              />
            </div>
          </div>
        ) : hud.started ? (
          <div className="pointer-events-none hidden items-center gap-2 rounded-xl border border-white/15 bg-slate-950/80 px-3.5 py-1.5 text-xs shadow-lg md:flex">
            <span className="font-display font-bold text-amber-400">
              {getCompassLabel(hud.headingDeg)}
            </span>
            <span className="font-mono tabular-nums text-slate-300">
              {String(hud.headingDeg).padStart(3, '0')}°
            </span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span className="text-[11px] text-slate-400">
              {hud.onRoad ? 'Paved' : 'Off-road'}
            </span>
          </div>
        ) : null}

        {/* Top-Right Utilities & Minimap */}
        <div className="flex flex-col items-end gap-2">
          <div className="pointer-events-auto flex items-center gap-1.5">
            {hud.started && (
              <button
                type="button"
                onClick={onCameraCycle}
                className="flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/15 bg-slate-950/85 px-2.5 text-xs font-medium text-slate-100 transition-colors hover:bg-slate-800"
                title="Cycle camera view (C)"
              >
                <Camera className="h-3.5 w-3.5 text-amber-400" />
                <span>{CAMERA_LABELS[hud.cameraMode]}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onMuteToggle}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-slate-950/85 text-slate-200 transition-colors hover:bg-slate-800"
              title={hud.muted ? 'Unmute audio' : 'Mute audio'}
              aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
            >
              {hud.muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4" />}
            </button>
          </div>
          {hud.started && (
            <div className="hidden sm:block">
              <Minimap
                biome={hud.biome}
                x={hud.x}
                z={hud.z}
                yaw={hud.yaw}
                activeWaypoint={mission?.status === 'active' ? mission.currentWaypoint : null}
                onJump={(id) => onReset(id)}
              />
            </div>
          )}
        </div>
      </div>

      {/* GTA-Style Mission Passed / Failed Banner */}
      {mission && (mission.status === 'passed' || mission.status === 'failed') && (
        <div className="pointer-events-auto mx-auto flex flex-col items-center gap-2 rounded-2xl border border-white/20 bg-slate-950/92 px-7 py-5 text-center shadow-2xl">
          <div
            className={`font-display text-3xl font-bold tracking-wide ${
              mission.status === 'passed' ? 'text-amber-400' : 'text-rose-400'
            }`}
          >
            {mission.status === 'passed' ? 'MISSION PASSED' : 'TASK FAILED'}
          </div>
          <div className="text-sm font-medium text-white">{mission.title}</div>
          <div
            className={`font-display text-lg font-bold tabular-nums ${
              mission.status === 'passed' ? 'text-emerald-400' : 'text-slate-300'
            }`}
          >
            {mission.objectiveText}
          </div>
          <div className="mt-2 flex items-center gap-2">
            {mission.status === 'passed' ? (
              <button
                type="button"
                onClick={onNextMission}
                className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300"
              >
                Next Task
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onStartMission(mission.id)}
                className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300"
              >
                Retry Task
              </button>
            )}
            <button
              type="button"
              onClick={onCancelMission}
              className="rounded-xl bg-white/10 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-white/20"
            >
              Free Roam
            </button>
          </div>
        </div>
      )}

      {/* Touch Controls */}
      {hud.started && showWheel && <TouchControls onInput={onTouchInput} />}

      {/* Pre-Start Showcase Card */}
      {!hud.started ? (
        <div className="flex flex-col items-start justify-end gap-4 pb-2 sm:flex-row sm:items-end sm:justify-between">
          <div className="pointer-events-auto max-w-md rounded-2xl border border-white/15 bg-slate-950/88 p-5 shadow-2xl">
            <div className="text-xs font-medium text-amber-400">Open-World Map Driving &amp; Missions</div>
            <h1 className="font-display mt-1 text-3xl font-bold tracking-tight text-white sm:text-4xl">
              RoamMap 3D
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              Drive across four custom illustrated map worlds, complete 6 timed driving contracts for cash rewards, or cruise free-roam with live traffic.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onStart}
                className="flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-bold text-slate-950 shadow-lg transition-colors hover:bg-amber-300"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Start Driving</span>
              </button>
              <button
                type="button"
                onClick={() => onStartMission(MISSIONS[0].id)}
                className="flex items-center gap-1.5 rounded-xl border border-amber-400/50 bg-slate-900 px-4 py-2.5 text-sm font-semibold text-amber-300 transition-colors hover:bg-slate-800"
              >
                <Flag className="h-4 w-4" />
                <span>First Task</span>
              </button>
            </div>
          </div>

          <div className="pointer-events-auto flex flex-col gap-2 rounded-2xl border border-white/15 bg-slate-950/85 p-3 shadow-xl">
            <div className="flex items-center gap-1">
              {BIOME_ORDER.map((id) => {
                const b = BIOMES[id];
                const active = hud.biome === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onBiome(id)}
                    className={`flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      active ? 'bg-amber-400 text-slate-950' : 'bg-white/10 text-slate-200 hover:bg-white/20'
                    }`}
                  >
                    <span
                      className="h-2 w-2 rounded-full border border-black/25"
                      style={{ backgroundColor: b.swatch }}
                    />
                    <span>{b.shortName}</span>
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-1">
              {VEHICLE_ORDER.map((vid) => (
                <button
                  key={vid}
                  type="button"
                  onClick={() => onVehicle(vid)}
                  className={`whitespace-nowrap rounded-lg px-2 py-1 text-xs font-medium transition-colors ${
                    hud.vehicle === vid ? 'bg-white text-slate-950' : 'bg-white/10 text-slate-200 hover:bg-white/20'
                  }`}
                >
                  {VEHICLE_SPECS[vid].label}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* Driving Bottom HUD */
        <div className="flex flex-wrap items-end justify-between gap-3">
          <SpeedGauge
            speedKmh={hud.speedKmh}
            rpmRatio={hud.rpmRatio}
            gearLabel={hud.gearLabel}
            gearMode={hud.gearMode}
            steerAngle={hud.steerAngle}
            leftLit={leftLit}
            rightLit={rightLit}
            headlights={hud.headlights}
            handbrake={hud.handbrake}
            distanceKm={hud.distanceKm}
            topSpeedKmh={hud.topSpeedKmh}
            onGearModeToggle={onGearModeToggle}
            onGearShift={onGearShift}
          />

          {/* Collapsible Tabbed Bottom Dock */}
          <div className="pointer-events-auto flex flex-col items-center">
            <button
              type="button"
              onClick={() => setDockOpen((v) => !v)}
              className="mb-1 flex items-center gap-1 whitespace-nowrap rounded-t-lg border border-b-0 border-white/15 bg-slate-950/88 px-3 py-1 text-[11px] font-medium text-slate-300 hover:text-white"
            >
              {dockOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
              <span>{dockOpen ? 'Hide Controls' : 'Show Controls'}</span>
            </button>

            {dockOpen && (
              <div className="flex max-w-[94vw] flex-col gap-2 rounded-2xl border border-white/15 bg-slate-950/88 p-2 shadow-xl">
                {/* Dock Tabs */}
                <div className="flex items-center justify-center gap-1">
                  {([
                    { id: 'tasks', label: 'Tasks' },
                    { id: 'maps', label: 'Worlds' },
                    { id: 'garage', label: 'Garage' },
                    { id: 'drive', label: 'Controls' },
                  ] as const).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setDockTab(tab.id)}
                      className={`whitespace-nowrap rounded-lg px-3 py-1 text-[11px] font-semibold transition-colors ${
                        dockTab === tab.id
                          ? tab.id === 'tasks'
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-white/18 text-white'
                          : 'text-slate-400 hover:bg-white/8 hover:text-slate-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Tab Content */}
                <div className="flex flex-wrap items-center justify-center gap-1.5 px-1 pb-0.5">
                  {dockTab === 'tasks' &&
                    MISSIONS.map((m) => {
                      const done = hud.completedMissionIds.includes(m.id);
                      const isActive = mission?.id === m.id && mission.status === 'active';
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => onStartMission(m.id)}
                          title={m.description}
                          className={`flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                            isActive
                              ? 'border-amber-300 bg-amber-400 text-slate-950'
                              : done
                                ? 'border-emerald-400/40 bg-emerald-950/75 text-emerald-200 hover:bg-emerald-900/80'
                                : 'border-white/10 bg-white/10 text-slate-100 hover:bg-white/20'
                          }`}
                        >
                          {done && <Check className="h-3 w-3" />}
                          <span>{m.shortTitle}</span>
                          <span className={`tabular-nums text-[10px] ${isActive ? 'text-slate-900' : 'text-emerald-300'}`}>
                            ${(m.reward / 1000).toFixed(1)}k
                          </span>
                        </button>
                      );
                    })}

                  {dockTab === 'maps' && (
                    <>
                      {BIOME_ORDER.map((id) => {
                        const b = BIOMES[id];
                        const active = hud.biome === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => onBiome(id)}
                            className={`flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                              active
                                ? 'bg-amber-400 text-slate-950'
                                : 'bg-white/10 text-slate-200 hover:bg-white/20'
                            }`}
                          >
                            <span
                              className="h-2 w-2 rounded-full border border-black/25"
                              style={{ backgroundColor: b.swatch }}
                            />
                            <span>{b.shortName}</span>
                          </button>
                        );
                      })}
                      <div className="mx-1 h-5 w-px bg-white/15" />
                      {([
                        { id: 'auto', label: 'Auto' },
                        { id: 'day', label: 'Day', icon: Sun },
                        { id: 'sunset', label: 'Dusk', icon: Sunset },
                        { id: 'night', label: 'Night', icon: Moon },
                      ] as const).map((item) => {
                        const Icon = 'icon' in item ? item.icon : null;
                        const active = hud.timeOfDay === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => onTimeOfDay(item.id)}
                            className={`flex items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1.5 text-xs font-medium transition-colors ${
                              active
                                ? 'bg-sky-400 text-slate-950'
                                : 'bg-white/10 text-slate-200 hover:bg-white/20'
                            }`}
                          >
                            {Icon && <Icon className="h-3.5 w-3.5" />}
                            <span>{item.label}</span>
                          </button>
                        );
                      })}
                    </>
                  )}

                  {dockTab === 'garage' && (
                    <>
                      {VEHICLE_ORDER.map((vid) => (
                        <button
                          key={vid}
                          type="button"
                          onClick={() => onVehicle(vid)}
                          className={`whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                            hud.vehicle === vid
                              ? 'bg-white text-slate-950'
                              : 'bg-white/10 text-slate-200 hover:bg-white/20'
                          }`}
                        >
                          {VEHICLE_SPECS[vid].label}
                        </button>
                      ))}
                      <div className="mx-1 h-5 w-px bg-white/15" />
                      <div className="flex items-center gap-1.5">
                        {PAINT_FINISHES.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => onPaint(p.hex)}
                            title={p.label}
                            aria-label={p.label}
                            className={`h-5 w-5 rounded-full border transition-transform ${
                              hud.paintHex === p.hex
                                ? 'scale-110 border-white ring-2 ring-amber-400'
                                : 'border-white/30 hover:scale-105'
                            }`}
                            style={{ backgroundColor: p.hex }}
                          />
                        ))}
                      </div>
                    </>
                  )}

                  {dockTab === 'drive' && (
                    <>
                      <button
                        type="button"
                        onClick={() => onSignal('left')}
                        title="Left blinker (Q)"
                        aria-label="Toggle left blinker"
                        className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                          hud.signal === 'left' ? 'bg-amber-400 text-slate-950' : 'bg-white/10 text-slate-200 hover:bg-white/20'
                        }`}
                      >
                        <CornerUpLeft className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onSignal('right')}
                        title="Right blinker (E)"
                        aria-label="Toggle right blinker"
                        className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                          hud.signal === 'right' ? 'bg-amber-400 text-slate-950' : 'bg-white/10 text-slate-200 hover:bg-white/20'
                        }`}
                      >
                        <CornerUpRight className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onSignal('hazard')}
                        title="Hazard flashers (H)"
                        aria-label="Toggle hazard flashers"
                        className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                          hud.signal === 'hazard' ? 'bg-rose-500 text-white' : 'bg-white/10 text-slate-200 hover:bg-white/20'
                        }`}
                      >
                        <TriangleAlert className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={onHeadlights}
                        title="Headlights (L)"
                        aria-label="Toggle headlights"
                        className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                          hud.headlights ? 'bg-amber-200 text-slate-950' : 'bg-white/10 text-slate-200 hover:bg-white/20'
                        }`}
                      >
                        <Lightbulb className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={onHorn}
                        title="Horn (F)"
                        className="whitespace-nowrap rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/20"
                      >
                        Horn
                      </button>
                      <div className="mx-0.5 h-5 w-px bg-white/15" />
                      {(['chase', 'overhead', 'bumper', 'orbit'] as CameraMode[]).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => onCameraMode(mode)}
                          className={`whitespace-nowrap rounded-lg px-2 py-1.5 text-xs font-medium transition-colors ${
                            hud.cameraMode === mode
                              ? 'bg-sky-400 text-slate-950'
                              : 'bg-white/10 text-slate-200 hover:bg-white/20'
                          }`}
                        >
                          {CAMERA_LABELS[mode]}
                        </button>
                      ))}
                      <div className="mx-0.5 h-5 w-px bg-white/15" />
                      <button
                        type="button"
                        onClick={() => setShowWheel((v) => !v)}
                        title="Toggle on-screen steering wheel"
                        aria-label="Toggle on-screen steering wheel"
                        className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                          showWheel ? 'bg-emerald-400 text-slate-950' : 'bg-white/10 text-slate-200 hover:bg-white/20'
                        }`}
                      >
                        <Disc3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onReset('start')}
                        title="Reset vehicle (R)"
                        aria-label="Reset vehicle"
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-slate-200 hover:bg-white/20"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Right telemetry chip */}
          <div className="hidden items-center gap-2.5 rounded-xl border border-white/15 bg-slate-950/80 px-3 py-2 text-xs text-slate-300 xl:flex">
            <span>Cones <strong className="tabular-nums text-white">{hud.conesHit}</strong></span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span>Traffic <strong className="tabular-nums text-white">{hud.trafficCount}</strong></span>
          </div>
        </div>
      )}

      {hud.webglError && (
        <div className="pointer-events-auto fixed inset-0 flex items-center justify-center bg-slate-950/90 p-6 text-center">
          <div className="max-w-sm rounded-xl border border-white/15 bg-slate-900 p-6">
            <h2 className="font-display text-lg font-bold text-white">Graphics Context Interrupted</h2>
            <p className="mt-2 text-sm text-slate-300">{hud.webglError}</p>
          </div>
        </div>
      )}
    </div>
  );
};
