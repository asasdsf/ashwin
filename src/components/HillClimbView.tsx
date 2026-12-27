import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Compass,
  Flag,
  Flame,
  Fuel,
  Home,
  Lightbulb,
  Lock,
  Megaphone,
  Paintbrush,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Shuffle,
  Square,
  Trophy,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import { HillClimbEngine } from '../hillclimb/engine';
import {
  ACCENT_SWATCHES,
  BADGE_OPTIONS,
  getDefaultCustom,
  getUpgradeCost,
  HEADLIGHT_OPTIONS,
  HILL_STAGES,
  HILL_VEHICLES,
  LIVERY_OPTIONS,
  NEON_OPTIONS,
  PAINT_SWATCHES,
  RIDE_HEIGHT_OPTIONS,
  RIM_OPTIONS,
  RIM_SWATCHES,
  ROOF_OPTIONS,
  SPOILER_OPTIONS,
  STAGE_ORDER,
  VEHICLE_ORDER,
  WHEEL_SIZE_OPTIONS,
} from '../hillclimb/stages';
import type { HillHudSnapshot, UpgradeLevels } from '../hillclimb/types';
import { PWAInstallButton } from './PWAInstall';

interface HillClimbViewProps {
  onSwitchToOpenWorld: () => void;
}

const INITIAL_HUD: HillHudSnapshot = {
  status: 'ready',
  gameOverReason: null,
  stage: 'coast',
  vehicle: 'atv',
  custom: getDefaultCustom('atv'),
  distanceM: 0,
  bestDistanceM: 0,
  coinsRun: 0,
  flipsRun: 0,
  cash: 0,
  fuelRatio: 1,
  nitroRatio: 1,
  rpmRatio: 0.12,
  speedKmh: 0,
  tiltDeg: 0,
  airTime: 0,
  lastPopup: null,
  upgrades: { engine: 1, suspension: 1, tires: 1, fuel: 1 },
  unlockedVehicles: ['atv', 'jeep', 'tractor'],
  muted: false,
  gasPressed: false,
  brakePressed: false,
  handbrakePressed: false,
  nitroPressed: false,
  absEnabled: true,
  absActive: false,
  hillHoldActive: false,
  lowGear: false,
  lightsOn: false,
  raceMode: true,
  rivalDistanceM: 3,
  position: 2,
  gear: 1,
  camZoomMode: 'normal',
};

const UPGRADE_META: Array<{ key: keyof UpgradeLevels; label: string }> = [
  { key: 'engine', label: 'Engine' },
  { key: 'suspension', label: 'Suspension' },
  { key: 'tires', label: 'Tires' },
  { key: 'fuel', label: 'Fuel Tank' },
];

export const HillClimbView: React.FC<HillClimbViewProps> = ({ onSwitchToOpenWorld }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<HillClimbEngine | null>(null);
  const [hud, setHud] = useState<HillHudSnapshot>(INITIAL_HUD);
  const [garageOpen, setGarageOpen] = useState(false);
  const [garageTab, setGarageTab] = useState<'custom' | 'cars' | 'tune'>('custom');
  const [visiblePopup, setVisiblePopup] = useState<{ text: string; color: string; seq: number } | null>(null);

  useEffect(() => {
    engineRef.current?.setShowcaseMode(garageOpen);
  }, [garageOpen]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new HillClimbEngine(canvas, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Show brief juicy popup banner on flip / milestone / fuel full
  useEffect(() => {
    if (!hud.lastPopup) return;
    setVisiblePopup(hud.lastPopup);
    const id = window.setTimeout(() => {
      setVisiblePopup((curr) => (curr?.seq === hud.lastPopup?.seq ? null : curr));
    }, 1500);
    return () => window.clearTimeout(id);
  }, [hud.lastPopup]);

  const fuelPct = Math.round(hud.fuelRatio * 100);
  const fuelColor = hud.fuelRatio < 0.25 ? 'bg-rose-500' : hud.fuelRatio < 0.5 ? 'bg-amber-400' : 'bg-emerald-400';

  const rpmArcRadius = 30;
  const rpmCirc = 2 * Math.PI * rpmArcRadius;
  const rpmArc = rpmCirc * (210 / 360);
  const rpmFill = rpmArc * Math.min(1, Math.max(0.05, hud.rpmRatio));

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-slate-950 select-none">
      {/* Full-viewport Hill Climb Physics Canvas */}
      <canvas ref={canvasRef} className="block h-full w-full" aria-label="Hill Climb Game Canvas" />

      {/* Top Slanted Motorsport HUD Bar */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-10 flex items-start justify-between gap-2 p-2.5 sm:p-4">
        {/* Top-Left: Position Badge (Race), Fuel, Cash & Live Progress */}
        {hud.status !== 'ready' || garageOpen ? (
          <div className="pointer-events-auto flex flex-col gap-1.5">
            <div className="flex items-center gap-2">
              {hud.raceMode && hud.status !== 'ready' && (
                <div
                  className={`flex -skew-x-12 items-center gap-1 border px-2.5 py-1 shadow-xl sm:px-3.5 sm:py-1.5 ${
                    hud.position === 1
                      ? 'border-amber-300 bg-amber-400 text-slate-950'
                      : 'border-rose-400/70 bg-slate-950/95 text-rose-400'
                  }`}
                >
                  <div className="flex skew-x-12 items-baseline gap-0.5 font-display font-black leading-none">
                    <span className="text-lg sm:text-2xl">{hud.position}</span>
                    <span className="text-[10px] sm:text-xs">{hud.position === 1 ? 'ST' : 'ND'}</span>
                  </div>
                </div>
              )}

              <div className="flex -skew-x-12 items-center gap-2.5 border border-white/15 bg-slate-950/92 px-3 py-1.5 shadow-xl sm:px-4 sm:py-2">
                <div className="flex skew-x-12 items-center gap-2.5">
                  {/* Fuel Gauge */}
                  <div className="flex items-center gap-1.5">
                    <Fuel
                      className={`h-3.5 w-3.5 sm:h-4 sm:w-4 ${
                        hud.fuelRatio < 0.25 ? 'animate-pulse text-rose-400' : 'text-orange-400'
                      }`}
                    />
                    <div className="h-2.5 w-16 overflow-hidden rounded-sm bg-white/15 sm:h-3 sm:w-28">
                      <div
                        className={`h-full transition-all duration-100 ${fuelColor}`}
                        style={{ width: `${fuelPct}%` }}
                      />
                    </div>
                    <span className="w-7 font-mono text-[10px] font-bold tabular-nums text-slate-100 sm:w-8 sm:text-[11px]">
                      {fuelPct}%
                    </span>
                  </div>

                  <div className="h-4 w-px bg-white/15" />

                  {/* Cash Bankroll */}
                  <div className="font-display text-xs font-extrabold tabular-nums text-amber-400 sm:text-sm">
                    ${hud.cash.toLocaleString()}
                  </div>
                </div>
              </div>
            </div>

            {/* Distance, Best, Rival Bar & Live Status LEDs */}
            <div className="flex w-fit flex-col gap-1 border border-white/10 bg-slate-950/88 px-2.5 py-1.5 text-[11px] tabular-nums text-slate-200 shadow-lg sm:text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-display text-sm font-extrabold text-white sm:text-base">{hud.distanceM}m</span>
                <span className="text-slate-500" aria-hidden="true">·</span>
                <span className="text-slate-400">Best {hud.bestDistanceM}m</span>
                {hud.flipsRun > 0 && (
                  <>
                    <span className="text-slate-500" aria-hidden="true">·</span>
                    <span className="font-bold text-amber-300">{hud.flipsRun}F</span>
                  </>
                )}
                {hud.hillHoldActive && (
                  <span className="ml-1 rounded-sm bg-rose-500 px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-white">
                    HOLD
                  </span>
                )}
                {hud.absActive && (
                  <span className="ml-1 rounded-sm bg-emerald-500 px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-slate-950">
                    ABS
                  </span>
                )}
              </div>

              {hud.raceMode && hud.status !== 'ready' && (() => {
                const delta = hud.distanceM - hud.rivalDistanceM;
                const center = Math.max(hud.distanceM, hud.rivalDistanceM, 60);
                const windowMin = Math.max(0, center - 80);
                const span = Math.max(100, center + 20 - windowMin);
                const pPct = Math.min(96, Math.max(4, ((hud.distanceM - windowMin) / span) * 100));
                const rPct = Math.min(96, Math.max(4, ((hud.rivalDistanceM - windowMin) / span) * 100));
                return (
                  <div className="flex items-center gap-2 pt-0.5">
                    <Flag className="h-3 w-3 shrink-0 text-orange-400" />
                    <div className="relative h-2 w-28 rounded-full bg-white/15 sm:w-40">
                      <span
                        className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-slate-950 bg-sky-400 shadow"
                        style={{ left: `${rPct}%` }}
                        title="Rival ATV"
                      />
                      <span
                        className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-slate-950 bg-amber-400 shadow"
                        style={{ left: `${pPct}%` }}
                        title="You"
                      />
                    </div>
                    <span
                      className={`font-mono text-[10px] font-bold ${
                        delta >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {delta >= 0 ? `+${delta}m` : `${delta}m`}
                    </span>
                  </div>
                );
              })()}
            </div>
          </div>
        ) : (
          <div className="pointer-events-auto flex -skew-x-12 items-center gap-2.5 border border-amber-400/40 bg-slate-950/92 px-3.5 py-2 shadow-xl">
            <div className="flex skew-x-12 items-center gap-2">
              <Trophy className="h-4 w-4 text-amber-400" />
              <span className="font-display text-sm font-black tabular-nums text-amber-400">
                ${hud.cash.toLocaleString()}
              </span>
              <span className="text-slate-600">|</span>
              <span className="text-xs font-bold text-slate-200 tabular-nums">
                Best {hud.bestDistanceM}m
              </span>
            </div>
          </div>
        )}

        {/* Center Juicy Bonus Popup */}
        {visiblePopup && (
          <div
            key={visiblePopup.seq}
            className="mt-1 -skew-x-12 border border-white/20 bg-slate-950/92 px-3.5 py-1 shadow-xl sm:mt-2 sm:px-5 sm:py-1.5"
            style={{ color: visiblePopup.color }}
          >
            <div className="skew-x-12 font-display text-sm font-black tracking-wide sm:text-lg">
              {visiblePopup.text}
            </div>
          </div>
        )}

        {/* Top-Right: Compact Motorsport Action Dock */}
        <div className="pointer-events-auto flex items-center gap-1 sm:gap-1.5">
          {hud.status === 'ready' && <PWAInstallButton />}
          {hud.status !== 'ready' && (
            <button
              type="button"
              onClick={() => engineRef.current?.cycleCameraZoom()}
              className="flex h-9 items-center gap-1 rounded-lg border border-white/15 bg-slate-950/92 px-2 text-[10px] font-bold uppercase tracking-wider text-sky-300 hover:bg-slate-800 sm:px-2.5 sm:text-[11px]"
              title="Camera Zoom (C)"
            >
              <Camera className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{hud.camZoomMode}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onSwitchToOpenWorld}
            className="flex h-9 items-center gap-1 rounded-lg border border-sky-400/35 bg-slate-950/92 px-2 text-[11px] font-bold text-sky-300 hover:bg-slate-800 sm:px-2.5 sm:text-xs"
            title="Switch to Open World 3D"
          >
            <Compass className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">3D World</span>
          </button>
          <button
            type="button"
            onClick={() => engineRef.current?.toggleLights()}
            className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
              hud.lightsOn
                ? 'border-amber-300 bg-amber-400/25 text-amber-300'
                : 'border-white/15 bg-slate-950/92 text-slate-400 hover:bg-slate-800'
            }`}
            title="Headlights (L)"
            aria-label="Toggle headlights"
          >
            <Lightbulb className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setGarageTab('custom');
              setGarageOpen((v) => !v);
            }}
            className={`flex h-9 items-center gap-1 rounded-lg border px-2 text-xs font-bold transition-colors sm:px-2.5 ${
              garageOpen
                ? 'border-amber-300 bg-amber-400 text-slate-950'
                : 'border-amber-400/45 bg-slate-950/92 text-amber-300 hover:bg-slate-800'
            }`}
            title="Garage & Customize"
          >
            <Paintbrush className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Garage</span>
          </button>
          {hud.status !== 'ready' && (
            <button
              type="button"
              onClick={() => engineRef.current?.togglePause()}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-slate-950/92 text-slate-100 hover:bg-slate-800"
              title="Pause (P)"
              aria-label="Pause game"
            >
              {hud.status === 'paused' ? (
                <Play className="h-4 w-4 fill-current text-amber-300" />
              ) : (
                <Pause className="h-4 w-4" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => engineRef.current?.setMuted(!hud.muted)}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-slate-950/92 text-slate-200 hover:bg-slate-800"
            title={hud.muted ? 'Unmute' : 'Mute'}
            aria-label={hud.muted ? 'Unmute' : 'Mute'}
          >
            {hud.muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4" />}
          </button>
          {hud.status !== 'ready' && (
            <button
              type="button"
              onClick={() => engineRef.current?.startRun()}
              className="hidden h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-slate-950/92 text-slate-200 hover:bg-slate-800 sm:flex"
              title="Restart run (R)"
              aria-label="Restart run"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Live Non-Blocking Customizer & Garage Studio (keeps car visible live!) */}
      {garageOpen && (
        <aside className="fixed inset-x-0 bottom-0 z-30 flex max-h-[54vh] flex-col rounded-t-2xl border-t border-white/15 bg-slate-950/94 shadow-2xl md:inset-y-16 md:right-4 md:left-auto md:max-h-[calc(100vh-5rem)] md:w-[370px] md:rounded-2xl md:border">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
            <div>
              <h2 className="font-display text-lg font-bold text-white leading-tight">
                {HILL_VEHICLES[hud.vehicle].label}
              </h2>
              <div className="text-[11px] font-display font-bold text-amber-400 tabular-nums">
                Cash: ${hud.cash.toLocaleString()} · Custom Free
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              {garageTab === 'custom' && (
                <>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.randomizeCustom()}
                    className="flex h-8 items-center gap-1 rounded-lg bg-white/10 px-2 text-[11px] font-semibold text-amber-300 hover:bg-white/20"
                    title="Random look"
                  >
                    <Shuffle className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Mix</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.resetCustom()}
                    className="flex h-8 items-center justify-center rounded-lg bg-white/10 px-2 text-[11px] font-medium text-slate-300 hover:bg-white/20"
                    title="Reset look"
                  >
                    Reset
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setGarageOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-slate-300 hover:bg-white/20 hover:text-white"
                aria-label="Close garage"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Tabs */}
          <div className="grid grid-cols-3 gap-1 border-b border-white/10 p-2">
            {(
              [
                { id: 'custom', label: 'Customize' },
                { id: 'cars', label: 'Cars & Map' },
                { id: 'tune', label: 'Upgrades' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setGarageTab(t.id)}
                className={`rounded-lg py-1.5 text-xs font-bold transition-colors ${
                  garageTab === t.id
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-white/5 text-slate-300 hover:bg-white/15'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {garageTab === 'custom' && (
              <>
                {/* Body Paint */}
                <div>
                  <div className="mb-1.5 text-[11px] font-semibold text-slate-400">Body Paint</div>
                  <div className="flex flex-wrap gap-2">
                    {PAINT_SWATCHES.map((s) => (
                      <button
                        key={s.hex}
                        type="button"
                        onClick={() => engineRef.current?.updateCustom({ bodyColor: s.hex })}
                        className={`h-7 w-7 rounded-full border-2 transition-transform ${
                          hud.custom.bodyColor === s.hex
                            ? 'scale-110 border-white ring-2 ring-amber-400'
                            : 'border-white/20 hover:scale-105'
                        }`}
                        style={{ backgroundColor: s.hex }}
                        title={s.label}
                        aria-label={s.label}
                      />
                    ))}
                  </div>
                </div>

                {/* Livery & Accent Color */}
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold text-slate-400">Livery Design</div>
                  <div className="grid grid-cols-5 gap-1">
                    {LIVERY_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => engineRef.current?.updateCustom({ livery: opt.id })}
                        className={`rounded-lg px-1 py-1.5 text-[11px] font-semibold transition-colors ${
                          hud.custom.livery === opt.id
                            ? 'bg-white text-slate-950'
                            : 'bg-white/10 text-slate-300 hover:bg-white/20'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <span className="text-[10px] font-medium text-slate-400">Stripe Color:</span>
                    {ACCENT_SWATCHES.map((s) => (
                      <button
                        key={s.hex}
                        type="button"
                        onClick={() => engineRef.current?.updateCustom({ accentColor: s.hex })}
                        className={`h-5 w-5 rounded-full border ${
                          hud.custom.accentColor === s.hex
                            ? 'scale-110 border-white ring-2 ring-amber-400'
                            : 'border-white/25'
                        }`}
                        style={{ backgroundColor: s.hex }}
                        title={s.label}
                      />
                    ))}
                  </div>
                </div>

                {/* Wheels & Rims */}
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold text-slate-400">Rim Style &amp; Finish</div>
                  <div className="grid grid-cols-4 gap-1">
                    {RIM_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => engineRef.current?.updateCustom({ rimStyle: opt.id })}
                        className={`rounded-lg px-1 py-1.5 text-[11px] font-semibold transition-colors ${
                          hud.custom.rimStyle === opt.id
                            ? 'bg-white text-slate-950'
                            : 'bg-white/10 text-slate-300 hover:bg-white/20'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <span className="text-[10px] font-medium text-slate-400">Rim Color:</span>
                    {RIM_SWATCHES.map((s) => (
                      <button
                        key={s.hex}
                        type="button"
                        onClick={() => engineRef.current?.updateCustom({ rimColor: s.hex })}
                        className={`h-5 w-5 rounded-full border ${
                          hud.custom.rimColor === s.hex
                            ? 'scale-110 border-white ring-2 ring-amber-400'
                            : 'border-white/25'
                        }`}
                        style={{ backgroundColor: s.hex }}
                        title={s.label}
                      />
                    ))}
                  </div>
                </div>

                {/* Spoiler & Roof Gear */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="mb-1 text-[11px] font-semibold text-slate-400">Spoiler</div>
                    <div className="grid grid-cols-2 gap-1">
                      {SPOILER_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => engineRef.current?.updateCustom({ spoiler: opt.id })}
                          className={`rounded-lg py-1.5 text-[11px] font-semibold ${
                            hud.custom.spoiler === opt.id
                              ? 'bg-white text-slate-950'
                              : 'bg-white/10 text-slate-300 hover:bg-white/20'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="mb-1 text-[11px] font-semibold text-slate-400">Roof Gear</div>
                    <div className="grid grid-cols-2 gap-1">
                      {ROOF_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => engineRef.current?.updateCustom({ roofGear: opt.id })}
                          className={`rounded-lg py-1.5 text-[11px] font-semibold ${
                            hud.custom.roofGear === opt.id
                              ? 'bg-white text-slate-950'
                              : 'bg-white/10 text-slate-300 hover:bg-white/20'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Ride Height & Tire Size */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="mb-1 text-[11px] font-semibold text-slate-400">Ride Height</div>
                    <div className="grid grid-cols-3 gap-1">
                      {RIDE_HEIGHT_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => engineRef.current?.updateCustom({ rideHeight: opt.id })}
                          className={`rounded-lg py-1.5 text-[11px] font-semibold ${
                            hud.custom.rideHeight === opt.id
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-white/10 text-slate-300 hover:bg-white/20'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="mb-1 text-[11px] font-semibold text-slate-400">Wheel Size</div>
                    <div className="grid grid-cols-3 gap-1">
                      {WHEEL_SIZE_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => engineRef.current?.updateCustom({ wheelSize: opt.id })}
                          className={`rounded-lg py-1.5 text-[11px] font-semibold ${
                            hud.custom.wheelSize === opt.id
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-white/10 text-slate-300 hover:bg-white/20'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Underglow Neon */}
                <div>
                  <div className="mb-1.5 text-[11px] font-semibold text-slate-400">Underglow Neon</div>
                  <div className="grid grid-cols-5 gap-1">
                    {NEON_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => engineRef.current?.updateCustom({ neon: opt.id })}
                        className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[10px] font-semibold ${
                          hud.custom.neon === opt.id
                            ? 'bg-white text-slate-950'
                            : 'bg-white/10 text-slate-300 hover:bg-white/20'
                        }`}
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: opt.color }}
                        />
                        <span>{opt.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Headlight Tint & Racing Number */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="mb-1 text-[11px] font-semibold text-slate-400">Headlights</div>
                    <div className="grid grid-cols-3 gap-1">
                      {HEADLIGHT_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => engineRef.current?.updateCustom({ headlight: opt.id })}
                          className={`rounded-lg py-1.5 text-[10px] font-semibold ${
                            hud.custom.headlight === opt.id
                              ? 'bg-white text-slate-950'
                              : 'bg-white/10 text-slate-300 hover:bg-white/20'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="mb-1 text-[11px] font-semibold text-slate-400">Door Number</div>
                    <div className="flex flex-wrap gap-1">
                      {BADGE_OPTIONS.map((b) => (
                        <button
                          key={b || 'none'}
                          type="button"
                          onClick={() => engineRef.current?.updateCustom({ badge: b })}
                          className={`h-7 min-w-[28px] rounded-lg px-1.5 font-display text-[11px] font-bold ${
                            hud.custom.badge === b
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-white/10 text-slate-300 hover:bg-white/20'
                          }`}
                        >
                          {b || '—'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )}

            {garageTab === 'cars' && (
              <>
                <div>
                  <div className="mb-1.5 text-[11px] font-semibold text-slate-400">Vehicles</div>
                  <div className="grid grid-cols-2 gap-2">
                    {VEHICLE_ORDER.map((vid) => {
                      const v = HILL_VEHICLES[vid];
                      const unlocked = hud.unlockedVehicles.includes(vid);
                      const active = hud.vehicle === vid;
                      const canBuy = hud.cash >= v.cost;
                      return (
                        <button
                          key={vid}
                          type="button"
                          onClick={() => engineRef.current?.selectVehicle(vid)}
                          className={`flex flex-col items-center gap-0.5 rounded-xl border px-2 py-2.5 text-xs font-semibold transition-colors ${
                            active
                              ? 'border-white bg-white text-slate-950'
                              : unlocked
                                ? 'border-white/10 bg-white/5 text-slate-200 hover:bg-white/15'
                                : canBuy
                                  ? 'border-amber-400/50 bg-amber-950/50 text-amber-200 hover:bg-amber-900/60'
                                  : 'border-white/10 bg-white/5 text-slate-500'
                          }`}
                        >
                          <span>{v.label}</span>
                          {!unlocked && (
                            <span className="flex items-center gap-1 text-[10px] font-bold">
                              <Lock className="h-2.5 w-2.5" />${v.cost.toLocaleString()}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-[11px] font-semibold text-slate-400">3D Stage</div>
                  <div className="grid grid-cols-2 gap-2">
                    {STAGE_ORDER.map((id) => {
                      const stg = HILL_STAGES[id];
                      const active = hud.stage === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => engineRef.current?.setStage(id)}
                          className={`group relative overflow-hidden rounded-xl border-2 text-left transition-all ${
                            active
                              ? 'border-amber-400 ring-2 ring-amber-400/40'
                              : 'border-white/15 hover:border-white/40'
                          }`}
                        >
                          <img
                            src={stg.bgImage}
                            alt={stg.name}
                            referrerPolicy="no-referrer"
                            className="h-14 w-full object-cover transition-transform duration-200 group-hover:scale-105"
                          />
                          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950 via-slate-950/80 to-transparent px-2 py-1">
                            <span className="font-display text-[11px] font-bold text-white">
                              {stg.name}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {garageTab === 'tune' && (
              <div>
                <div className="mb-1.5 text-[11px] font-semibold text-slate-400">
                  Performance Upgrades (Lv 1–5)
                </div>
                <div className="grid grid-cols-1 gap-2">
                  {UPGRADE_META.map(({ key, label }) => {
                    const lvl = hud.upgrades[key];
                    const maxed = lvl >= 5;
                    const cost = getUpgradeCost(key, lvl);
                    const canAfford = hud.cash >= cost && !maxed;
                    return (
                      <button
                        key={key}
                        type="button"
                        disabled={!canAfford}
                        onClick={() => engineRef.current?.buyUpgrade(key)}
                        className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-left text-xs transition-colors ${
                          maxed
                            ? 'border-emerald-400/40 bg-emerald-950/40 text-emerald-200'
                            : canAfford
                              ? 'border-amber-400/50 bg-slate-800 text-white hover:bg-slate-700'
                              : 'border-white/10 bg-white/5 text-slate-500'
                        }`}
                      >
                        <div>
                          <div className="font-semibold">{label}</div>
                          <div className="text-[10px] opacity-80">Level {lvl}/5</div>
                        </div>
                        <span className="font-display font-bold tabular-nums">
                          {maxed ? 'MAX' : `$${cost.toLocaleString()}`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Done / Drive CTA */}
          <div className="border-t border-white/10 p-3">
            <button
              type="button"
              onClick={() => {
                setGarageOpen(false);
                if (hud.status === 'gameover') engineRef.current?.startRun();
              }}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-300"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Save &amp; Drive</span>
            </button>
          </div>
        </aside>
      )}

      {/* ATV Ultimate Offroad Style Main Menu Overlay */}
      {hud.status === 'ready' && !garageOpen && (
        <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-end p-3 sm:p-6">
          <div className="pointer-events-auto mx-auto flex w-full max-w-4xl flex-col gap-3">
            {/* Bold Slanted Motorsport Title */}
            <div className="flex flex-col items-start gap-1 sm:flex-row sm:items-end sm:justify-between">
              <div className="-skew-x-6 border-l-4 border-amber-400 bg-slate-950/92 px-4 py-2 shadow-2xl sm:px-6 sm:py-2.5">
                <div className="skew-x-6">
                  <div className="text-[10px] font-bold uppercase tracking-[0.22em] text-amber-400">
                    {HILL_VEHICLES[hud.vehicle].label} · {HILL_STAGES[hud.stage].name}
                  </div>
                  <h1 className="font-display text-2xl font-black italic tracking-tight text-white sm:text-4xl">
                    OFFROAD <span className="text-amber-400">ULTIMATE</span>
                  </h1>
                </div>
              </div>
              <div className="hidden text-right text-[11px] font-semibold text-slate-100 drop-shadow sm:block">
                <span className="rounded bg-slate-950/80 px-2.5 py-1">
                  WASD Drive · Shift NOS · Space E-Brake · C Cam · R Restart
                </span>
              </div>
            </div>

            {/* 3 Big Arcade Mode Cards */}
            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              <button
                type="button"
                onClick={() => {
                  engineRef.current?.toggleRaceMode(true);
                  engineRef.current?.startRun();
                }}
                className="group relative flex flex-col items-start justify-between overflow-hidden rounded-xl border-2 border-amber-400 bg-gradient-to-br from-amber-500 via-orange-500 to-rose-600 p-3 text-left shadow-2xl transition-transform hover:-translate-y-0.5 active:scale-95 sm:p-4"
              >
                <div className="flex w-full items-center justify-between">
                  <Trophy className="h-5 w-5 text-slate-950 sm:h-6 sm:w-6" />
                  <span className="rounded bg-slate-950/85 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-amber-300">
                    VS AI
                  </span>
                </div>
                <div className="mt-2 sm:mt-3">
                  <div className="font-display text-sm font-black italic leading-none text-slate-950 sm:text-xl">
                    RACE 1v1
                  </div>
                  <div className="mt-0.5 hidden text-[11px] font-bold text-slate-950/80 sm:block">
                    Beat rival ATV across hills
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  engineRef.current?.toggleRaceMode(false);
                  engineRef.current?.startRun();
                }}
                className="group flex flex-col items-start justify-between rounded-xl border-2 border-white/20 bg-slate-950/92 p-3 text-left shadow-2xl transition-all hover:-translate-y-0.5 hover:border-emerald-400 active:scale-95 sm:p-4"
              >
                <div className="flex w-full items-center justify-between">
                  <Flag className="h-5 w-5 text-emerald-400 sm:h-6 sm:w-6" />
                  <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-emerald-300">
                    ENDLESS
                  </span>
                </div>
                <div className="mt-2 sm:mt-3">
                  <div className="font-display text-sm font-black italic leading-none text-white sm:text-xl">
                    SOLO CLIMB
                  </div>
                  <div className="mt-0.5 hidden text-[11px] font-medium text-slate-400 sm:block">
                    Fuel, flips &amp; distance record
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={onSwitchToOpenWorld}
                className="group flex flex-col items-start justify-between rounded-xl border-2 border-white/20 bg-slate-950/92 p-3 text-left shadow-2xl transition-all hover:-translate-y-0.5 hover:border-sky-400 active:scale-95 sm:p-4"
              >
                <div className="flex w-full items-center justify-between">
                  <Compass className="h-5 w-5 text-sky-400 sm:h-6 sm:w-6" />
                  <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-sky-300">
                    3D MAP
                  </span>
                </div>
                <div className="mt-2 sm:mt-3">
                  <div className="font-display text-sm font-black italic leading-none text-white sm:text-xl">
                    FREE DRIVE
                  </div>
                  <div className="mt-0.5 hidden text-[11px] font-medium text-slate-400 sm:block">
                    Open world 3D &amp; missions
                  </div>
                </div>
              </button>
            </div>

            {/* Bottom Strip: 3D Stage Thumbnails + Vehicle Selector + PLAY CTA */}
            <div className="flex flex-col gap-2.5 rounded-xl border border-white/15 bg-slate-950/92 p-2.5 shadow-2xl sm:p-3">
              {/* 3D Stage Thumbnail Selector */}
              <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                {STAGE_ORDER.map((id) => {
                  const stg = HILL_STAGES[id];
                  const active = hud.stage === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => engineRef.current?.setStage(id)}
                      className={`group relative overflow-hidden rounded-lg border-2 text-left transition-all ${
                        active
                          ? 'border-amber-400 ring-2 ring-amber-400/35'
                          : 'border-white/15 opacity-80 hover:border-white/45 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={stg.bgImage}
                        alt={stg.name}
                        referrerPolicy="no-referrer"
                        className="h-11 w-full object-cover transition-transform duration-200 group-hover:scale-105 sm:h-14"
                      />
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950 via-slate-950/75 to-transparent px-1.5 py-0.5">
                        <span className="block truncate font-display text-[10px] font-extrabold text-white sm:text-[11px]">
                          {stg.name.split(' ')[0]}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Vehicle Pills + Garage + PLAY */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['atv', 'jeep', 'tractor'] as const).map((vid) => (
                    <button
                      key={vid}
                      type="button"
                      onClick={() => engineRef.current?.selectVehicle(vid)}
                      className={`-skew-x-12 border px-2.5 py-1.5 text-[11px] font-extrabold transition-colors sm:px-3 sm:text-xs ${
                        hud.vehicle === vid
                          ? 'border-white bg-white text-slate-950'
                          : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/15'
                      }`}
                    >
                      <span className="block skew-x-12">{HILL_VEHICLES[vid].label}</span>
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setGarageTab('custom');
                      setGarageOpen(true);
                    }}
                    className="flex -skew-x-12 items-center gap-1 border border-amber-400/50 bg-amber-400/15 px-2.5 py-1.5 text-[11px] font-extrabold text-amber-300 hover:bg-amber-400/25 sm:px-3 sm:text-xs"
                  >
                    <span className="flex skew-x-12 items-center gap-1">
                      <Paintbrush className="h-3.5 w-3.5" />
                      Garage
                    </span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => engineRef.current?.startRun()}
                  className="flex w-full -skew-x-12 items-center justify-center gap-2 bg-amber-400 px-6 py-2.5 text-sm font-black italic text-slate-950 shadow-lg hover:bg-amber-300 active:scale-95 sm:w-auto sm:px-8"
                >
                  <span className="flex skew-x-12 items-center gap-2">
                    <Play className="h-4 w-4 fill-current" />
                    {hud.raceMode ? 'PLAY RACE' : 'PLAY SOLO'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Pause Overlay */}
      {hud.status === 'paused' && !garageOpen && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-slate-950/65 p-4">
          <div className="w-full max-w-xs space-y-3 rounded-2xl border border-white/20 bg-slate-950/96 p-5 text-center shadow-2xl">
            <h2 className="font-display text-2xl font-black italic text-white">PAUSED</h2>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => engineRef.current?.setMuted(!hud.muted)}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/5 py-2.5 text-slate-200 hover:bg-white/15"
              >
                {hud.muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4" />}
                <span>{hud.muted ? 'Muted' : 'Sound On'}</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.startRun()}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/5 py-2.5 text-slate-200 hover:bg-white/15"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Restart</span>
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  setGarageTab('custom');
                  setGarageOpen(true);
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/10 py-2.5 font-semibold text-white hover:bg-white/20"
              >
                <Paintbrush className="h-4 w-4 text-amber-300" />
                <span>Garage</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.setStage(hud.stage)}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/10 py-2.5 font-semibold text-white hover:bg-white/20"
              >
                <Home className="h-4 w-4 text-sky-300" />
                <span>Menu</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => engineRef.current?.togglePause()}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 py-3 text-sm font-black italic text-slate-950 hover:bg-amber-300"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>RESUME</span>
            </button>
          </div>
        </div>
      )}

      {/* Game Over Summary Card */}
      {hud.status === 'gameover' && !garageOpen && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-white/20 bg-slate-950/96 p-6 text-center shadow-2xl">
            <div className="font-display text-3xl font-black italic text-rose-400">
              {hud.gameOverReason === 'fuel' ? 'OUT OF FUEL' : 'DRIVER DOWN'}
            </div>
            {hud.raceMode && (
              <div
                className={`mt-1.5 inline-flex -skew-x-12 items-center gap-1.5 px-3 py-0.5 text-xs font-black ${
                  hud.position === 1 ? 'bg-amber-400 text-slate-950' : 'bg-white/10 text-slate-200'
                }`}
              >
                <span className="skew-x-12">
                  Finished {hud.position === 1 ? '1ST PLACE' : '2ND PLACE'}
                </span>
              </div>
            )}
            <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-white/10 bg-white/5 p-3">
              <div>
                <div className="text-[10px] text-slate-400">Distance</div>
                <div className="font-display text-lg font-extrabold tabular-nums text-white">{hud.distanceM}m</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">Earned</div>
                <div className="font-display text-lg font-extrabold tabular-nums text-amber-400">${hud.coinsRun}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">Flips</div>
                <div className="font-display text-lg font-extrabold tabular-nums text-sky-400">{hud.flipsRun}</div>
              </div>
            </div>
            <div className="mt-5 grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => engineRef.current?.startRun()}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-amber-400 py-2.5 text-xs font-black text-slate-950 hover:bg-amber-300"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Again</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setGarageTab('tune');
                  setGarageOpen(true);
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-white/10 py-2.5 text-xs font-bold text-white hover:bg-white/20"
              >
                <Wrench className="h-3.5 w-3.5" />
                <span>Tune</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.setStage(hud.stage)}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-white/10 py-2.5 text-xs font-bold text-white hover:bg-white/20"
              >
                <Home className="h-3.5 w-3.5" />
                <span>Menu</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Cockpit Bottom Controls (shown while racing/playing) */}
      {hud.status !== 'ready' && !garageOpen && (
      <div className="pointer-events-none fixed inset-x-2.5 bottom-3 z-10 flex items-end justify-between gap-2 sm:inset-x-4 sm:bottom-4">
        {/* LEFT THUMB CLUSTER: ABS Toggle, E-BRAKE Handbrake & Ribbed BRAKE Foot Pedal */}
        <div className="pointer-events-auto flex flex-col gap-1.5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => engineRef.current?.toggleAbs()}
              className={`flex h-9 items-center gap-1 rounded-xl border px-2.5 text-[10px] font-bold tracking-wide shadow-lg transition-colors sm:text-[11px] ${
                hud.absEnabled
                  ? 'border-emerald-400/70 bg-emerald-950/90 text-emerald-300'
                  : 'border-white/15 bg-slate-950/90 text-slate-400'
              }`}
              title="ABS Anti-Flip Brake Assist (B)"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>ABS {hud.absEnabled ? 'ON' : 'OFF'}</span>
            </button>
          </div>
          <div className="flex items-end gap-1.5 sm:gap-2">
            {/* Foot BRAKE Pedal */}
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                e.currentTarget.setPointerCapture(e.pointerId);
                engineRef.current?.setBrake(true);
              }}
              onPointerUp={() => engineRef.current?.setBrake(false)}
              onPointerCancel={() => engineRef.current?.setBrake(false)}
              onPointerLeave={() => engineRef.current?.setBrake(false)}
              className={`flex h-24 w-[70px] touch-none flex-col items-center justify-between rounded-xl border-2 p-2 shadow-2xl transition-transform sm:h-28 sm:w-22 ${
                hud.brakePressed
                  ? 'translate-y-1 border-rose-300 bg-rose-600 text-white shadow-rose-500/40'
                  : 'border-slate-400/50 bg-slate-950/92 text-rose-300'
              }`}
            >
              <span className="h-1 w-9 rounded-full bg-current opacity-70" />
              <span className="h-1 w-11 rounded-full bg-current opacity-35" />
              <span className="font-display text-xs font-bold tracking-wider sm:text-sm">BRAKE</span>
              <span className="h-1 w-11 rounded-full bg-current opacity-35" />
              <span className="h-1 w-9 rounded-full bg-current opacity-70" />
            </button>

            {/* E-BRAKE / Handbrake Locking Lever */}
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                e.currentTarget.setPointerCapture(e.pointerId);
                engineRef.current?.setHandbrake(true);
              }}
              onPointerUp={() => engineRef.current?.setHandbrake(false)}
              onPointerCancel={() => engineRef.current?.setHandbrake(false)}
              onPointerLeave={() => engineRef.current?.setHandbrake(false)}
              className={`flex h-[74px] w-[58px] touch-none flex-col items-center justify-center gap-1 rounded-xl border-2 shadow-2xl transition-transform sm:h-20 sm:w-[68px] ${
                hud.handbrakePressed
                  ? 'translate-y-1 border-red-200 bg-red-600 text-white shadow-red-500/50'
                  : 'border-rose-500/40 bg-slate-950/92 text-rose-400'
              }`}
              title="Emergency Handbrake / Hill Hold (Space)"
            >
              <Square className={`h-4 w-4 ${hud.handbrakePressed ? 'fill-white' : 'fill-rose-500/30'}`} />
              <span className="font-display text-[9px] font-bold tracking-wider sm:text-[10px]">E-BRK</span>
            </button>
          </div>
        </div>

        {/* CENTER SLANTED ARCADE INSTRUMENT CLUSTER (Speed, Gear, RPM & NOS) */}
        <div className="hidden -skew-x-12 items-center gap-3.5 border border-white/15 bg-slate-950/92 px-5 py-2 shadow-2xl sm:flex">
          <div className="flex skew-x-12 items-center gap-3.5">
            <div className="relative h-14 w-14">
              <svg viewBox="0 0 80 80" className="h-full w-full">
                <circle
                  cx={40}
                  cy={40}
                  r={rpmArcRadius}
                  fill="none"
                  stroke="rgba(255,255,255,0.14)"
                  strokeWidth={6}
                  strokeDasharray={`${rpmArc} ${rpmCirc}`}
                  strokeLinecap="round"
                  transform="rotate(165 40 40)"
                />
                <circle
                  cx={40}
                  cy={40}
                  r={rpmArcRadius}
                  fill="none"
                  stroke={hud.nitroPressed ? '#38bdf8' : hud.rpmRatio > 0.85 ? '#f43f5e' : '#f59e0b'}
                  strokeWidth={6}
                  strokeDasharray={`${rpmFill} ${rpmCirc}`}
                  strokeLinecap="round"
                  transform="rotate(165 40 40)"
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center pt-1">
                <span
                  className={`font-display text-xl font-black italic leading-none ${
                    hud.lowGear ? 'text-amber-400' : 'text-white'
                  }`}
                >
                  {hud.lowGear ? 'L' : hud.gear}
                </span>
              </div>
            </div>

            <div className="flex items-baseline gap-1">
              <span className="font-display text-3xl font-black italic leading-none tabular-nums text-white">
                {hud.speedKmh}
              </span>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">km/h</span>
            </div>

            <div className="h-9 w-px bg-white/15" />

            <div className="flex flex-col gap-1 text-[10px]">
              <div className="flex items-center justify-between gap-2 font-bold">
                <span className="text-white">{HILL_VEHICLES[hud.vehicle].label}</span>
                <span className="tabular-nums text-slate-400">{hud.tiltDeg}°</span>
              </div>
              {/* Nitro Charge Bar */}
              <div className="flex items-center gap-1.5">
                <Flame className={`h-3 w-3 ${hud.nitroPressed ? 'text-sky-300' : 'text-sky-400'}`} />
                <div className="h-2.5 w-24 overflow-hidden rounded-sm bg-white/15">
                  <div
                    className={`h-full transition-all duration-75 ${
                      hud.nitroPressed ? 'bg-sky-300' : 'bg-gradient-to-r from-sky-500 to-cyan-300'
                    }`}
                    style={{ width: `${Math.round(hud.nitroRatio * 100)}%` }}
                  />
                </div>
                <span className="text-[9px] font-black tracking-wider text-sky-300">NOS</span>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT THUMB CLUSTER: 4WD/Horn Mini Bar, NITRO Boost & Taller GAS Pedal */}
        <div className="pointer-events-auto flex flex-col items-end gap-1.5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => engineRef.current?.honk()}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-400/40 bg-slate-950/90 text-amber-300 shadow-lg active:scale-95"
              title="Horn (H)"
              aria-label="Honk horn"
            >
              <Megaphone className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.toggleLowGear()}
              className={`flex h-9 items-center rounded-xl border px-2.5 font-display text-[10px] font-bold tracking-wide shadow-lg transition-colors sm:text-[11px] ${
                hud.lowGear
                  ? 'border-amber-300 bg-amber-400 text-slate-950'
                  : 'border-white/15 bg-slate-950/90 text-slate-300'
              }`}
              title="4WD Low Torque Climbing Mode (G)"
            >
              {hud.lowGear ? '4WD' : '2WD'}
            </button>
          </div>
          <div className="flex items-end gap-1.5 sm:gap-2">
            {/* NITRO Turbo Boost Button */}
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                e.currentTarget.setPointerCapture(e.pointerId);
                engineRef.current?.setNitro(true);
              }}
              onPointerUp={() => engineRef.current?.setNitro(false)}
              onPointerCancel={() => engineRef.current?.setNitro(false)}
              onPointerLeave={() => engineRef.current?.setNitro(false)}
              className={`flex h-[74px] w-[58px] touch-none flex-col items-center justify-center gap-0.5 rounded-xl border-2 shadow-2xl transition-transform sm:h-20 sm:w-[68px] ${
                hud.nitroPressed
                  ? 'translate-y-1 border-sky-200 bg-sky-500 text-slate-950 shadow-sky-400/60'
                  : hud.nitroRatio > 0.1
                    ? 'border-sky-400/50 bg-slate-950/92 text-sky-300'
                    : 'border-white/10 bg-slate-950/75 text-slate-500'
              }`}
              title="Nitro Boost (Shift)"
            >
              <Flame className={`h-4 w-4 ${hud.nitroPressed ? 'fill-current' : ''}`} />
              <span className="font-display text-[9px] font-bold tracking-wider sm:text-[10px]">
                {Math.round(hud.nitroRatio * 100)}%
              </span>
            </button>

            {/* Accelerator GAS Pedal */}
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                e.currentTarget.setPointerCapture(e.pointerId);
                engineRef.current?.setGas(true);
              }}
              onPointerUp={() => engineRef.current?.setGas(false)}
              onPointerCancel={() => engineRef.current?.setGas(false)}
              onPointerLeave={() => engineRef.current?.setGas(false)}
              className={`flex h-28 w-[74px] touch-none flex-col items-center justify-between rounded-xl border-2 p-2.5 shadow-2xl transition-transform sm:h-32 sm:w-24 ${
                hud.gasPressed
                  ? 'translate-y-1 border-emerald-200 bg-emerald-500 text-slate-950 shadow-emerald-400/40'
                  : 'border-slate-400/50 bg-slate-950/92 text-emerald-300'
              }`}
            >
              <span className="h-1 w-9 rounded-full bg-current opacity-70" />
              <span className="h-1 w-11 rounded-full bg-current opacity-35" />
              <span className="font-display text-xs font-bold tracking-wider sm:text-sm">GAS</span>
              <span className="h-1 w-11 rounded-full bg-current opacity-35" />
              <span className="h-1 w-9 rounded-full bg-current opacity-70" />
            </button>
          </div>
        </div>
      </div>
      )}
    </div>
  );
};
