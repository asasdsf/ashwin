/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import { DrivingGameEngine } from './game/engine';
import type { HudSnapshot } from './game/types';
import { PAINT_FINISHES } from './game/worldData';
import { HudOverlay } from './components/HudOverlay';
import { HillClimbView } from './components/HillClimbView';
import { OfflineIndicator } from './components/PWAInstall';

type AppMode = 'hillclimb' | 'openworld';

const INITIAL_HUD: HudSnapshot = {
  started: false,
  speedKmh: 0,
  topSpeedKmh: 0,
  gearLabel: 'D',
  gearMode: 'auto',
  rpmRatio: 0.12,
  signal: 'off',
  blinkerOn: false,
  handbrake: false,
  headlights: false,
  onRoad: true,
  drifting: false,
  x: 0,
  z: 54,
  yaw: Math.PI,
  headingDeg: 0,
  steerAngle: 0,
  cameraMode: 'chase',
  biome: 'coast',
  timeOfDay: 'auto',
  isNightActive: false,
  vehicle: 'sedan',
  paintHex: PAINT_FINISHES[0].hex,
  muted: false,
  distanceKm: 0,
  conesHit: 0,
  inParkingBay: false,
  trafficCount: 6,
  cash: 0,
  completedMissionIds: [],
  activeMission: null,
  webglError: null,
};

function OpenWorldView({ onSwitchToHillClimb }: { onSwitchToHillClimb: () => void }) {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<DrivingGameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new DrivingGameEngine(container, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-slate-950">
      <div
        ref={mountRef}
        className="absolute inset-0 h-full w-full"
        aria-label="3D Driving Simulator Canvas"
      />

      {/* Quick switch back to Hill Climb mode */}
      <button
        type="button"
        onClick={onSwitchToHillClimb}
        className="fixed top-3 left-1/2 z-30 -translate-x-1/2 rounded-lg border border-white/15 bg-slate-950/90 px-3 py-1.5 text-xs font-semibold text-amber-300 shadow-lg hover:bg-slate-800 sm:top-4 md:left-auto md:right-48 md:translate-x-0"
      >
        Hill Climb Mode
      </button>

      <HudOverlay
        hud={hud}
        onStart={() => engineRef.current?.startDriving()}
        onBiome={(id) => engineRef.current?.setBiome(id)}
        onTimeOfDay={(tod) => engineRef.current?.setTimeOfDay(tod)}
        onVehicle={(id) => engineRef.current?.setVehicle(id)}
        onPaint={(hex) => engineRef.current?.setPaint(hex)}
        onCameraCycle={() => engineRef.current?.cycleCamera()}
        onCameraMode={(mode) => engineRef.current?.setCameraMode(mode)}
        onSignal={(kind) => engineRef.current?.toggleSignal(kind)}
        onHeadlights={() => engineRef.current?.toggleHeadlights()}
        onHorn={() => engineRef.current?.honkHorn()}
        onReset={(landmarkId) => engineRef.current?.resetToLandmark(landmarkId ?? 'start')}
        onMuteToggle={() => engineRef.current?.setMuted(!hud.muted)}
        onGearShift={(delta) => engineRef.current?.shiftGear(delta)}
        onGearModeToggle={() =>
          engineRef.current?.setGearMode(hud.gearMode === 'auto' ? 'manual' : 'auto')
        }
        onTouchInput={(partial) => engineRef.current?.setTouchInput(partial)}
        onStartMission={(id) => engineRef.current?.startMission(id)}
        onNextMission={() => engineRef.current?.startNextMission()}
        onCancelMission={() => engineRef.current?.cancelMission()}
      />
    </main>
  );
}

export default function App() {
  const [mode, setMode] = useState<AppMode>('hillclimb');

  return (
    <>
      {mode === 'openworld' ? (
        <OpenWorldView onSwitchToHillClimb={() => setMode('hillclimb')} />
      ) : (
        <HillClimbView onSwitchToOpenWorld={() => setMode('openworld')} />
      )}
      <OfflineIndicator />
    </>
  );
}
