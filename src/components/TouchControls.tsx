import React, { useRef, useState } from 'react';
import type { TouchInputState } from '../game/types';

interface TouchControlsProps {
  onInput: (partial: Partial<TouchInputState>) => void;
}

export const TouchControls: React.FC<TouchControlsProps> = ({ onInput }) => {
  const wheelRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const startAngleRef = useRef(0);
  const currentAngleRef = useRef(0);
  const [wheelDeg, setWheelDeg] = useState(0);
  const [activePedal, setActivePedal] = useState<'gas' | 'brake' | 'park' | null>(null);

  const getPointerAngle = (clientX: number, clientY: number) => {
    const rect = wheelRef.current?.getBoundingClientRect();
    if (!rect) return 0;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    return Math.atan2(clientY - cy, clientX - cx);
  };

  const handleWheelDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = true;
    startAngleRef.current = getPointerAngle(e.clientX, e.clientY) - currentAngleRef.current;
  };

  const handleWheelMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    e.preventDefault();
    let delta = getPointerAngle(e.clientX, e.clientY) - startAngleRef.current;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    const maxRad = (105 * Math.PI) / 180;
    const clamped = Math.max(-maxRad, Math.min(maxRad, delta));
    currentAngleRef.current = clamped;
    setWheelDeg((clamped * 180) / Math.PI);
    onInput({ steer: clamped / maxRad });
  };

  const handleWheelUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    e.preventDefault();
    draggingRef.current = false;
    currentAngleRef.current = 0;
    setWheelDeg(0);
    onInput({ steer: 0 });
  };

  const pedalProps = (kind: 'gas' | 'brake' | 'park') => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      setActivePedal(kind);
      if (kind === 'gas') onInput({ throttle: 1 });
      if (kind === 'brake') onInput({ brake: 1 });
      if (kind === 'park') onInput({ handbrake: true });
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      setActivePedal(null);
      if (kind === 'gas') onInput({ throttle: 0 });
      if (kind === 'brake') onInput({ brake: 0 });
      if (kind === 'park') onInput({ handbrake: false });
    },
    onPointerCancel: () => {
      setActivePedal(null);
      if (kind === 'gas') onInput({ throttle: 0 });
      if (kind === 'brake') onInput({ brake: 0 });
      if (kind === 'park') onInput({ handbrake: false });
    },
  });

  return (
    <div className="pointer-events-none fixed inset-x-4 bottom-24 z-20 flex items-end justify-between sm:bottom-28">
      {/* Draggable Steering Wheel */}
      <div
        ref={wheelRef}
        onPointerDown={handleWheelDown}
        onPointerMove={handleWheelMove}
        onPointerUp={handleWheelUp}
        onPointerCancel={handleWheelUp}
        className="pointer-events-auto relative flex h-28 w-28 touch-none items-center justify-center rounded-full border-4 border-slate-200/80 bg-slate-950/75 shadow-xl sm:h-32 sm:w-32"
        style={{ transform: `rotate(${wheelDeg}deg)` }}
        aria-label="Steering wheel"
      >
        <div className="absolute inset-2 rounded-full border border-white/15" />
        {/* Top center marker */}
        <div className="absolute top-1 h-2.5 w-2.5 rounded-full bg-amber-400" />
        {/* Spokes */}
        <div className="absolute h-3 w-full bg-slate-300/80" />
        <div className="absolute bottom-2 h-12 w-3 bg-slate-300/80" />
        <div className="z-10 flex h-9 w-9 items-center justify-center rounded-full border-2 border-slate-200/70 bg-slate-900 text-[10px] font-semibold text-slate-300">
          STEER
        </div>
      </div>

      {/* Pedals: Handbrake, Brake/Rev, Gas */}
      <div className="pointer-events-auto flex items-end gap-2.5">
        <button
          type="button"
          {...pedalProps('park')}
          className={`flex h-16 w-14 touch-none items-center justify-center rounded-xl border text-xs font-bold transition-colors ${
            activePedal === 'park'
              ? 'border-amber-300 bg-amber-500 text-slate-950'
              : 'border-white/20 bg-slate-950/80 text-amber-300'
          }`}
        >
          P
        </button>
        <button
          type="button"
          {...pedalProps('brake')}
          className={`flex h-20 w-16 touch-none items-center justify-center rounded-xl border text-xs font-bold transition-colors ${
            activePedal === 'brake'
              ? 'border-rose-300 bg-rose-500 text-white'
              : 'border-white/20 bg-slate-950/80 text-rose-300'
          }`}
        >
          BRK
        </button>
        <button
          type="button"
          {...pedalProps('gas')}
          className={`flex h-24 w-16 touch-none items-center justify-center rounded-xl border text-xs font-bold transition-colors ${
            activePedal === 'gas'
              ? 'border-emerald-300 bg-emerald-500 text-slate-950'
              : 'border-white/20 bg-slate-950/80 text-emerald-300'
          }`}
        >
          GAS
        </button>
      </div>
    </div>
  );
};
