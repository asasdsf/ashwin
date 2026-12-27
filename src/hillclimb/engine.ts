import { HillClimbAudio } from './audio';
import {
  ACCENT_SWATCHES,
  BADGE_OPTIONS,
  getDefaultCustom,
  getTerrainHeight,
  getTerrainSlope,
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
  VEHICLE_ORDER,
  WHEEL_SIZE_OPTIONS,
} from './stages';
import type {
  HillHudSnapshot,
  HillPickup,
  HillVehicleId,
  StageId,
  UpgradeLevels,
  VehicleCustom,
} from './types';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  age: number;
  maxAge: number;
  kind: 'dust' | 'smoke' | 'spark' | 'flame';
}

interface AmbientMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
}

const CASH_KEY = 'roammap_cash_usd';
const BEST_PREFIX = 'roammap_hc_best_';
const UPGRADES_KEY = 'roammap_hc_upgrades';
const UNLOCKED_KEY = 'roammap_hc_unlocked';
const CUSTOM_KEY = 'roammap_hc_custom';
const PX_PER_METER = 10;

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildSoilPattern(
  ctx: CanvasRenderingContext2D,
  stageId: StageId,
): CanvasPattern | null {
  const stg = HILL_STAGES[stageId];
  const tile = document.createElement('canvas');
  tile.width = 256;
  tile.height = 256;
  const tctx = tile.getContext('2d')!;
  const rand = mulberry32(stageId.charCodeAt(0) * 771 + 31);

  // Layered sedimentary base
  const grad = tctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, stg.soilTop);
  grad.addColorStop(0.5, stg.soilBottom);
  grad.addColorStop(1, stg.soilTop);
  tctx.fillStyle = grad;
  tctx.fillRect(0, 0, 256, 256);

  // Subtle wavy geological strata bands
  for (let b = 0; b < 7; b++) {
    tctx.fillStyle = b % 2 === 0 ? 'rgba(0,0,0,0.09)' : 'rgba(255,255,255,0.05)';
    const by = b * 36;
    tctx.beginPath();
    tctx.moveTo(0, by);
    for (let x = 0; x <= 256; x += 32) {
      tctx.lineTo(x, by + Math.sin(x * 0.05 + b) * 7);
    }
    tctx.lineTo(256, by + 18);
    tctx.lineTo(0, by + 18);
    tctx.closePath();
    tctx.fill();
  }

  // Realistic embedded stones, pebbles & mineral specks
  for (let i = 0; i < 42; i++) {
    const px = rand() * 256;
    const py = rand() * 256;
    const rx = 5 + rand() * 14;
    const ry = 3 + rand() * 8;
    const rot = (rand() - 0.5) * 0.9;
    tctx.save();
    tctx.translate(px, py);
    tctx.rotate(rot);
    tctx.fillStyle = rand() > 0.45 ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.08)';
    tctx.beginPath();
    tctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    tctx.fill();
    // Highlight upper rim of stone
    tctx.fillStyle = 'rgba(255,255,255,0.09)';
    tctx.beginPath();
    tctx.ellipse(-rx * 0.2, -ry * 0.25, rx * 0.65, ry * 0.4, 0, 0, Math.PI * 2);
    tctx.fill();
    tctx.restore();
  }

  // Fine sand/rock grit grain
  for (let i = 0; i < 450; i++) {
    tctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.055)' : 'rgba(0,0,0,0.12)';
    tctx.fillRect(rand() * 256, rand() * 256, 2, 2);
  }

  return ctx.createPattern(tile, 'repeat');
}

export class HillClimbEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private onHud: (s: HillHudSnapshot) => void;
  private audio = new HillClimbAudio();

  private rafId = 0;
  private lastTime = 0;
  private hudTimer = 0;
  private disposed = false;
  private soilPattern: CanvasPattern | null = null;
  private bgImages: Partial<Record<StageId, HTMLImageElement>> = {};
  private bgLoaded: Partial<Record<StageId, boolean>> = {};

  // Persistent progression
  private cash = 0;
  private upgrades: UpgradeLevels = { engine: 1, suspension: 1, tires: 1, fuel: 1 };
  private unlockedVehicles: HillVehicleId[] = ['atv', 'jeep', 'tractor'];
  private bestByStage: Record<StageId, number> = { coast: 0, canyon: 0, alpine: 0, harbor: 0 };
  private customByVehicle: Record<HillVehicleId, VehicleCustom> = {
    atv: getDefaultCustom('atv'),
    jeep: getDefaultCustom('jeep'),
    tractor: getDefaultCustom('tractor'),
    coupe: getDefaultCustom('coupe'),
    truck: getDefaultCustom('truck'),
    bus: getDefaultCustom('bus'),
    supercar: getDefaultCustom('supercar'),
  };

  // Mode state
  private status: 'ready' | 'playing' | 'paused' | 'gameover' = 'ready';
  private gameOverReason: 'fuel' | 'flip' | null = null;
  private stage: StageId = 'coast';
  private vehicleId: HillVehicleId = 'atv';
  private muted = false;
  private showcaseMode = false;
  private absEnabled = true;
  private absActive = false;
  private hillHoldActive = false;
  private lowGear = false;
  private lightsOn = false;
  private raceMode = true;
  private camZoomMode: 'normal' | 'wide' | 'close' = 'normal';
  private nitro = 100;
  private screechCooldown = 0;
  private nitroCooldown = 0;

  // AI Rival racer state (for Race 1v1 mode!)
  private rivalX = 110;
  private rivalVx = 0;
  private rivalSpin = 0;

  // Chassis physics state
  private carX = 60;
  private carY = -60;
  private carVx = 0;
  private carVy = 0;
  private carAngle = 0;
  private carAngVel = 0;
  private wheelSpin = 0;
  private rearSuspComp = 0;
  private frontSuspComp = 0;
  private prevRearGrounded = true;
  private prevFrontGrounded = true;
  private headTilt = 0;
  private headVel = 0;

  // Run telemetry
  private fuel = 32;
  private fuelMax = 32;
  private distanceM = 0;
  private coinsRun = 0;
  private flipsRun = 0;
  private airTime = 0;
  private airAngleAccum = 0;
  private upsideDownTimer = 0;
  private lastPopup: { text: string; color: string; seq: number } | null = null;
  private popupSeq = 0;
  private rpmRatio = 0.12;
  private simTime = 0;

  // Camera & juice
  private camX = 0;
  private camY = -40;
  private camZoom = 1.0;
  private shakeIntensity = 0;

  // World entities
  private pickups: HillPickup[] = [];
  private generatedUpToX = 0;
  private nextPickupId = 1;
  private particles: Particle[] = [];
  private motes: AmbientMote[] = [];

  // Input flags
  private kbGas = false;
  private kbBrake = false;
  private kbHandbrake = false;
  private kbNitro = false;
  private touchGas = false;
  private touchBrake = false;
  private touchHandbrake = false;
  private touchNitro = false;

  constructor(canvas: HTMLCanvasElement, onHud: (s: HillHudSnapshot) => void) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.onHud = onHud;

    this.loadProgress();
    this.soilPattern = buildSoilPattern(this.ctx, this.stage);
    this.preloadBackgrounds();
    this.initAmbientMotes();
    this.resetRun('ready');
    this.bindEvents();
    this.resize();
    this.emitHud();

    this.lastTime = performance.now();
    this.loop();
  }

  private preloadBackgrounds() {
    (['coast', 'canyon', 'alpine', 'harbor'] as StageId[]).forEach((id) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        this.bgLoaded[id] = true;
      };
      img.onerror = () => {
        this.bgLoaded[id] = false;
      };
      img.src = HILL_STAGES[id].bgImage;
      this.bgImages[id] = img;
    });
  }

  private initAmbientMotes() {
    this.motes = [];
    for (let i = 0; i < 34; i++) {
      this.motes.push({
        x: Math.random() * 1600,
        y: Math.random() * 900,
        vx: -18 - Math.random() * 28,
        vy: this.stage === 'alpine' ? 28 + Math.random() * 34 : -4 + Math.random() * 8,
        size: this.stage === 'alpine' ? 2 + Math.random() * 2.8 : 1.5 + Math.random() * 2,
        alpha: 0.25 + Math.random() * 0.45,
      });
    }
  }

  private loadProgress() {
    try {
      const c = Number(localStorage.getItem(CASH_KEY) || 0);
      if (Number.isFinite(c) && c > 0) this.cash = Math.round(c);

      const u = JSON.parse(localStorage.getItem(UPGRADES_KEY) || 'null');
      if (u && typeof u.engine === 'number') {
        this.upgrades = {
          engine: Math.min(5, Math.max(1, u.engine)),
          suspension: Math.min(5, Math.max(1, u.suspension)),
          tires: Math.min(5, Math.max(1, u.tires)),
          fuel: Math.min(5, Math.max(1, u.fuel)),
        };
      }

      const ul = JSON.parse(localStorage.getItem(UNLOCKED_KEY) || 'null');
      if (Array.isArray(ul) && ul.length > 0) {
        const merged = new Set<HillVehicleId>(['atv', 'jeep', 'tractor', ...ul]);
        this.unlockedVehicles = Array.from(merged);
      }

      (['coast', 'canyon', 'alpine', 'harbor'] as StageId[]).forEach((id) => {
        const b = Number(localStorage.getItem(BEST_PREFIX + id) || 0);
        if (Number.isFinite(b) && b > 0) this.bestByStage[id] = Math.round(b);
      });

      const savedCustom = JSON.parse(localStorage.getItem(CUSTOM_KEY) || 'null');
      if (savedCustom && typeof savedCustom === 'object') {
        VEHICLE_ORDER.forEach((vid) => {
          if (savedCustom[vid] && typeof savedCustom[vid] === 'object') {
            this.customByVehicle[vid] = {
              ...getDefaultCustom(vid),
              ...savedCustom[vid],
            };
          }
        });
      }
    } catch {
      // ignore storage failure
    }
  }

  private saveProgress() {
    try {
      localStorage.setItem(CASH_KEY, String(Math.round(this.cash)));
      localStorage.setItem(UPGRADES_KEY, JSON.stringify(this.upgrades));
      localStorage.setItem(UNLOCKED_KEY, JSON.stringify(this.unlockedVehicles));
      localStorage.setItem(CUSTOM_KEY, JSON.stringify(this.customByVehicle));
      localStorage.setItem(BEST_PREFIX + this.stage, String(this.bestByStage[this.stage]));
    } catch {
      // ignore storage failure
    }
  }

  private getActiveCustom(): VehicleCustom {
    return this.customByVehicle[this.vehicleId];
  }

  private getRideOffset(): number {
    const ride = this.getActiveCustom().rideHeight;
    return RIDE_HEIGHT_OPTIONS.find((r) => r.id === ride)?.offset ?? 0;
  }

  private getWheelRadius(): number {
    const base = HILL_VEHICLES[this.vehicleId].wheelRadius;
    const sz = this.getActiveCustom().wheelSize;
    const mult = WHEEL_SIZE_OPTIONS.find((w) => w.id === sz)?.mult ?? 1;
    return Math.round(base * mult);
  }

  private getWheelRadii(): { rearR: number; frontR: number } {
    const baseR = this.getWheelRadius();
    if (this.vehicleId === 'tractor') {
      return {
        rearR: Math.round(baseR * 1.48),
        frontR: Math.round(baseR * 0.76),
      };
    }
    return { rearR: baseR, frontR: baseR };
  }

  private bindEvents() {
    window.addEventListener('resize', this.resize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
  }

  private unbindEvents() {
    window.removeEventListener('resize', this.resize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
  }

  private resize = () => {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(parent.clientWidth, 1);
    const h = Math.max(parent.clientHeight, 1);
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  private handleBlur = () => {
    this.kbGas = false;
    this.kbBrake = false;
    this.kbHandbrake = false;
    this.kbNitro = false;
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    this.audio.unlock();
    if (e.code === 'ArrowRight' || e.code === 'KeyD' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      this.kbGas = true;
      if (this.status === 'ready') this.status = 'playing';
    }
    if (e.code === 'ArrowLeft' || e.code === 'KeyA' || e.code === 'ArrowDown' || e.code === 'KeyS') {
      this.kbBrake = true;
      if (this.status === 'ready') this.status = 'playing';
    }
    if (e.code === 'Space') {
      this.kbHandbrake = true;
    }
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyN') {
      this.kbNitro = true;
      if (this.status === 'ready') this.status = 'playing';
    }
    if (e.code === 'KeyH' && !e.repeat) {
      this.honk();
    }
    if (e.code === 'KeyL' && !e.repeat) {
      this.toggleLights();
    }
    if (e.code === 'KeyB' && !e.repeat) {
      this.toggleAbs();
    }
    if (e.code === 'KeyG' && !e.repeat) {
      this.toggleLowGear();
    }
    if (e.code === 'KeyC' && !e.repeat) {
      this.cycleCameraZoom();
    }
    if ((e.code === 'KeyP' || e.code === 'Escape') && !e.repeat) {
      if (this.status === 'playing' || this.status === 'paused') {
        this.togglePause();
      }
    }
    if (e.code === 'KeyR' && this.status === 'gameover') {
      this.startRun();
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    if (e.code === 'ArrowRight' || e.code === 'KeyD' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      this.kbGas = false;
    }
    if (e.code === 'ArrowLeft' || e.code === 'KeyA' || e.code === 'ArrowDown' || e.code === 'KeyS') {
      this.kbBrake = false;
    }
    if (e.code === 'Space') {
      this.kbHandbrake = false;
    }
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyN') {
      this.kbNitro = false;
    }
  };

  // --- Public API ---
  startRun() {
    this.audio.unlock();
    this.resetRun('playing');
    this.emitHud();
  }

  setStage(stage: StageId) {
    this.stage = stage;
    this.soilPattern = buildSoilPattern(this.ctx, stage);
    this.initAmbientMotes();
    this.resetRun('ready');
    this.emitHud();
  }

  selectVehicle(vid: HillVehicleId) {
    const spec = HILL_VEHICLES[vid];
    if (!this.unlockedVehicles.includes(vid)) {
      if (this.cash < spec.cost) return;
      this.cash -= spec.cost;
      this.unlockedVehicles = [...this.unlockedVehicles, vid];
      this.saveProgress();
      this.audio.playFlip();
    }
    this.vehicleId = vid;
    this.resetRun('ready');
    this.emitHud();
  }

  buyUpgrade(key: keyof UpgradeLevels) {
    const level = this.upgrades[key];
    if (level >= 5) return;
    const cost = getUpgradeCost(key, level);
    if (this.cash < cost) return;
    this.cash -= cost;
    this.upgrades = { ...this.upgrades, [key]: level + 1 };
    this.saveProgress();
    this.audio.playCoin(100);
    if (key === 'fuel') {
      const v = HILL_VEHICLES[this.vehicleId];
      this.fuelMax = v.fuelCapacity + (this.upgrades.fuel - 1) * 7;
      this.fuel = this.fuelMax;
    }
    this.emitHud();
  }

  setGas(pressed: boolean) {
    this.audio.unlock();
    this.touchGas = pressed;
    if (pressed && this.status === 'ready') this.status = 'playing';
  }

  setBrake(pressed: boolean) {
    this.audio.unlock();
    this.touchBrake = pressed;
    if (pressed && this.status === 'ready') this.status = 'playing';
  }

  setHandbrake(pressed: boolean) {
    this.audio.unlock();
    this.touchHandbrake = pressed;
    if (pressed && this.status === 'ready') this.status = 'playing';
  }

  setNitro(pressed: boolean) {
    this.audio.unlock();
    this.touchNitro = pressed;
    if (pressed && this.status === 'ready') this.status = 'playing';
  }

  honk() {
    this.audio.unlock();
    const isHeavy = this.vehicleId === 'tractor' || this.vehicleId === 'bus' || this.vehicleId === 'truck';
    this.audio.playHorn(isHeavy);
    this.showPopup(isHeavy ? 'HONK!' : 'BEEP!', '#fde047');
    this.emitHud();
  }

  toggleAbs() {
    this.audio.unlock();
    this.absEnabled = !this.absEnabled;
    this.audio.playClick();
    this.showPopup(this.absEnabled ? 'ABS BRAKE ON' : 'ABS OFF', this.absEnabled ? '#34d399' : '#94a3b8');
    this.emitHud();
  }

  toggleLowGear() {
    this.audio.unlock();
    this.lowGear = !this.lowGear;
    this.audio.playClick();
    this.showPopup(this.lowGear ? '4WD LOW ON' : '2WD HIGH', this.lowGear ? '#fbbf24' : '#cbd5e1');
    this.emitHud();
  }

  toggleLights() {
    this.audio.unlock();
    this.lightsOn = !this.lightsOn;
    this.audio.playClick();
    this.emitHud();
  }

  toggleRaceMode(enabled?: boolean) {
    this.audio.unlock();
    this.raceMode = typeof enabled === 'boolean' ? enabled : !this.raceMode;
    this.audio.playClick();
    this.resetRun(this.status === 'playing' ? 'playing' : 'ready');
    this.emitHud();
  }

  cycleCameraZoom() {
    this.audio.unlock();
    this.camZoomMode =
      this.camZoomMode === 'normal' ? 'wide' : this.camZoomMode === 'wide' ? 'close' : 'normal';
    this.audio.playClick();
    this.emitHud();
  }

  togglePause() {
    this.audio.unlock();
    if (this.status === 'playing') {
      this.status = 'paused';
      this.audio.updateEngine(0, false);
    } else if (this.status === 'paused') {
      this.status = 'playing';
    }
    this.audio.playClick();
    this.emitHud();
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    this.audio.setMuted(muted);
    this.emitHud();
  }

  setShowcaseMode(enabled: boolean) {
    this.showcaseMode = enabled;
  }

  updateCustom(patch: Partial<VehicleCustom>) {
    this.customByVehicle[this.vehicleId] = {
      ...this.customByVehicle[this.vehicleId],
      ...patch,
    };
    this.saveProgress();
    this.emitHud();
  }

  resetCustom() {
    this.customByVehicle[this.vehicleId] = getDefaultCustom(this.vehicleId);
    this.saveProgress();
    this.emitHud();
  }

  randomizeCustom() {
    const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
    this.customByVehicle[this.vehicleId] = {
      bodyColor: pick(PAINT_SWATCHES).hex,
      accentColor: pick(ACCENT_SWATCHES).hex,
      rimColor: pick(RIM_SWATCHES).hex,
      livery: pick(LIVERY_OPTIONS).id,
      rimStyle: pick(RIM_OPTIONS).id,
      spoiler: pick(SPOILER_OPTIONS).id,
      roofGear: pick(ROOF_OPTIONS).id,
      neon: pick(NEON_OPTIONS).id,
      headlight: pick(HEADLIGHT_OPTIONS).id,
      rideHeight: pick(RIDE_HEIGHT_OPTIONS).id,
      wheelSize: pick(WHEEL_SIZE_OPTIONS).id,
      badge: pick(BADGE_OPTIONS),
    };
    this.audio.playCoin(25);
    this.saveProgress();
    this.emitHud();
  }

  private resetRun(nextStatus: 'ready' | 'playing') {
    const v = HILL_VEHICLES[this.vehicleId];
    const effR = this.getWheelRadii().rearR;
    const rideOff = this.getRideOffset();
    this.status = nextStatus;
    this.gameOverReason = null;
    this.carX = 60;
    this.carY = -effR - 26 - rideOff;
    this.carVx = 0;
    this.carVy = 0;
    this.carAngle = 0;
    this.carAngVel = 0;
    this.wheelSpin = 0;
    this.nitro = 100;
    this.rivalX = 95;
    this.rivalVx = 0;
    this.rivalSpin = 0;
    this.rearSuspComp = 0;
    this.frontSuspComp = 0;
    this.prevRearGrounded = true;
    this.prevFrontGrounded = true;
    this.headTilt = 0;
    this.headVel = 0;
    this.fuelMax = v.fuelCapacity + (this.upgrades.fuel - 1) * 7;
    this.fuel = this.fuelMax;
    this.distanceM = 0;
    this.coinsRun = 0;
    this.flipsRun = 0;
    this.airTime = 0;
    this.airAngleAccum = 0;
    this.upsideDownTimer = 0;
    this.lastPopup = null;
    this.particles = [];
    this.pickups = [];
    this.generatedUpToX = 240;
    this.nextPickupId = 1;
    this.camX = this.carX + 180;
    this.camY = -80;
    this.camZoom = 1.0;
    this.shakeIntensity = 0;

    this.generatePickupsUpTo(2600);
  }

  private generatePickupsUpTo(targetX: number) {
    while (this.generatedUpToX < targetX) {
      const fuelX = this.generatedUpToX + 680;
      this.pickups.push({
        id: this.nextPickupId++,
        kind: 'fuel',
        value: 1,
        x: fuelX,
        y: getTerrainHeight(fuelX, this.stage) - 32,
        collected: false,
      });

      const clusterStart = this.generatedUpToX + 160;
      for (let i = 0; i < 5; i++) {
        const cx = clusterStart + i * 68;
        const gy = getTerrainHeight(cx, this.stage);
        const tier = cx > 4000 ? 100 : cx > 1800 ? 25 : i === 2 ? 25 : 5;
        this.pickups.push({
          id: this.nextPickupId++,
          kind: 'coin',
          value: tier,
          x: cx,
          y: gy - 34 - (i === 2 ? 20 : 0),
          collected: false,
        });
      }

      const crestX = this.generatedUpToX + 860;
      this.pickups.push({
        id: this.nextPickupId++,
        kind: 'coin',
        value: crestX > 3200 ? 500 : 100,
        x: crestX,
        y: getTerrainHeight(crestX, this.stage) - 54,
        collected: false,
      });

      this.generatedUpToX += 920;
    }
  }

  private showPopup(text: string, color: string) {
    this.popupSeq += 1;
    this.lastPopup = { text, color, seq: this.popupSeq };
  }

  private spawnParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    color: string,
    maxAge: number,
    kind: Particle['kind'],
  ) {
    this.particles.push({ x, y, vx, vy, size, color, alpha: 0.92, age: 0, maxAge, kind });
    if (this.particles.length > 180) {
      this.particles.splice(0, this.particles.length - 180);
    }
  }

  private loop = () => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(Math.max((now - this.lastTime) / 1000, 0.001), 0.033);
    this.lastTime = now;

    this.step(dt);
    this.render();

    this.hudTimer += dt;
    if (this.hudTimer >= 0.05) {
      this.hudTimer = 0;
      this.emitHud();
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  private step(dt: number) {
    if (this.status === 'paused') {
      this.audio.updateEngine(0, false);
      return;
    }
    this.simTime += dt;
    this.screechCooldown = Math.max(0, this.screechCooldown - dt);
    this.nitroCooldown = Math.max(0, this.nitroCooldown - dt);
    const stg = HILL_STAGES[this.stage];
    const veh = HILL_VEHICLES[this.vehicleId];
    const gas = (this.kbGas || this.touchGas) && this.status === 'playing';
    const brake = (this.kbBrake || this.touchBrake) && this.status === 'playing';
    const handbrake = (this.kbHandbrake || this.touchHandbrake) && this.status === 'playing';
    const nitroWant = (this.kbNitro || this.touchNitro) && this.status === 'playing';
    const nitroActive = nitroWant && this.nitro > 4 && this.fuel > 0;

    if (nitroActive) {
      this.nitro = Math.max(0, this.nitro - 38 * dt);
      if (this.nitroCooldown <= 0) {
        this.audio.playNitro();
        this.nitroCooldown = 0.22;
      }
      this.shakeIntensity = Math.max(this.shakeIntensity, 2.2);
    } else if (this.status === 'playing') {
      this.nitro = Math.min(100, this.nitro + 12 * dt);
    }

    const engineMult = (1 + (this.upgrades.engine - 1) * 0.16) * (this.lowGear ? 1.28 : 1.0);
    const gripMult = (1 + (this.upgrades.tires - 1) * 0.14) * (this.lowGear ? 1.26 : 1.0);
    const suspMult = 1 + (this.upgrades.suspension - 1) * 0.12;
    this.absActive = false;
    this.hillHoldActive = false;

    this.carVy += stg.gravity * dt;

    const cosA = Math.cos(this.carAngle);
    const sinA = Math.sin(this.carAngle);
    const halfWB = veh.wheelbase / 2;
    const { rearR, frontR } = this.getWheelRadii();
    const effWheelR = (rearR + frontR) * 0.5;
    const restOffsetY = veh.bodyHeight * 0.45 + 18 + this.getRideOffset();

    const rearMountX = this.carX - cosA * halfWB - sinA * restOffsetY;
    const rearMountY = this.carY - sinA * halfWB + cosA * restOffsetY;
    const frontMountX = this.carX + cosA * halfWB - sinA * restOffsetY;
    const frontMountY = this.carY + sinA * halfWB + cosA * restOffsetY;

    const rearGroundY = getTerrainHeight(rearMountX, this.stage);
    const frontGroundY = getTerrainHeight(frontMountX, this.stage);

    const rearPen = rearMountY + rearR - rearGroundY;
    const frontPen = frontMountY + frontR - frontGroundY;

    const rearGrounded = rearPen > 0;
    const frontGrounded = frontPen > 0;

    // Trigger subtle camera thump + dust burst on hard landings!
    if (
      ((rearGrounded && !this.prevRearGrounded) || (frontGrounded && !this.prevFrontGrounded)) &&
      this.carVy > 190
    ) {
      this.shakeIntensity = Math.min(9, (this.carVy - 160) * 0.025);
      for (let i = 0; i < 6; i++) {
        this.spawnParticle(
          rearGrounded ? rearMountX : frontMountX,
          rearGrounded ? rearGroundY - 2 : frontGroundY - 2,
          (Math.random() - 0.5) * 180,
          -40 - Math.random() * 90,
          5 + Math.random() * 5,
          stg.dustColor,
          0.55,
          'dust',
        );
      }
    }
    this.prevRearGrounded = rearGrounded;
    this.prevFrontGrounded = frontGrounded;

    this.rearSuspComp = Math.max(0, Math.min(24, rearPen));
    this.frontSuspComp = Math.max(0, Math.min(24, frontPen));

    const applyWheel = (pen: number, wx: number, leverX: number) => {
      if (pen <= 0) return;
      const slope = getTerrainSlope(wx, this.stage);
      const nLen = Math.hypot(slope, -1);
      const nx = slope / nLen;
      const ny = -1 / nLen;
      const tx = 1 / nLen;
      const ty = slope / nLen;

      const pointVx = this.carVx - this.carAngVel * restOffsetY * cosA;
      const pointVy = this.carVy + this.carAngVel * leverX * cosA;
      const vDotN = pointVx * nx + pointVy * ny;

      const k = veh.suspStiff * suspMult;
      const damp = veh.suspDamp * suspMult;
      const springForce = Math.max(0, pen * k - vDotN * damp);

      this.carVx += nx * springForce * dt;
      this.carVy += ny * springForce * dt;

      const torque = (leverX * ny - restOffsetY * nx) * springForce * 0.0005;
      this.carAngVel += torque * dt;

      if (pen > 28) {
        this.carY -= (pen - 28) * 0.58;
        if (this.carVy > 0) this.carVy *= 0.35;
      }

      if (this.status === 'playing' && this.fuel > 0) {
        const vDotT = this.carVx * tx + this.carVy * ty;
        let drive = 0;

        if (handbrake) {
          // Strong locking E-Brake / Hill Hold: stops swiftly and locks car on steep slopes!
          drive = -vDotT * (Math.abs(vDotT) > 40 ? 9.5 : 16.0);
          if (Math.abs(vDotT) < 28) {
            this.carVx *= Math.pow(0.02, dt);
            this.carVy *= Math.pow(0.22, dt);
            this.hillHoldActive = true;
          } else {
            // ABS anti-skid modulation prevents harsh nose-over!
            if (this.absEnabled && Math.abs(this.carAngle) > 0.35) {
              drive *= 0.68;
              this.absActive = true;
            }
            if (leverX < 0 && this.screechCooldown <= 0) {
              this.audio.playBrakeScreech();
              this.screechCooldown = 0.22;
            }
            if (Math.random() < 0.78) {
              this.spawnParticle(
                wx,
                leverX < 0 ? rearGroundY - 2 : frontGroundY - 2,
                -this.carVx * 0.2 + (Math.random() - 0.5) * 65,
                -25 - Math.random() * 65,
                4 + Math.random() * 4,
                Math.random() < 0.75 ? 'rgba(226,232,240,0.72)' : '#fb923c',
                0.42,
                Math.random() < 0.8 ? 'smoke' : 'spark',
              );
            }
          }
        } else if (gas || nitroActive) {
          const boost = nitroActive ? 1.65 : 1.0;
          drive = veh.enginePower * engineMult * gripMult * 0.52 * boost;
        } else if (brake) {
          if (this.absEnabled && vDotT > 110) {
            // ABS anti-lock pulse while braking hard forward downhill
            const pulse = Math.sin(this.simTime * 34) > -0.25 ? 1.0 : 0.35;
            drive = -veh.enginePower * 0.92 * gripMult * 0.52 * pulse;
            this.absActive = true;
          } else {
            drive = -veh.enginePower * 0.78 * gripMult * 0.52;
          }
          if (vDotT > 95 && Math.random() < 0.45) {
            this.spawnParticle(
              wx,
              leverX < 0 ? rearGroundY - 2 : frontGroundY - 2,
              (Math.random() - 0.5) * 45,
              -20 - Math.random() * 40,
              3.5 + Math.random() * 3.5,
              'rgba(226,232,240,0.58)',
              0.38,
              'smoke',
            );
          }
        } else {
          drive = -vDotT * 0.86;
        }
        this.carVx += tx * drive * dt;
        this.carVy += ty * drive * dt;

        // Nitro twin-blue flame jet from exhaust
        if (nitroActive && leverX < 0 && Math.random() < 0.85) {
          const exX = this.carX - cosA * (veh.bodyLength * 0.54);
          const exY = this.carY - sinA * (veh.bodyLength * 0.54) + 6;
          this.spawnParticle(
            exX,
            exY,
            -cosA * 180 + (Math.random() - 0.5) * 35,
            -sinA * 180 + (Math.random() - 0.5) * 35,
            6.5 + Math.random() * 4,
            Math.random() < 0.6 ? '#38bdf8' : '#f59e0b',
            0.22,
            'flame',
          );
        }

        // Realistic dirt/sand/snow plume thrown off rear tire
        if ((gas || nitroActive) && leverX < 0 && Math.random() < 0.7) {
          this.spawnParticle(
            wx - Math.cos(this.carAngle) * effWheelR * 0.45,
            rearGroundY - 2,
            -this.carVx * 0.25 - 40 - Math.random() * 85,
            -35 - Math.random() * 85,
            4 + Math.random() * 5,
            stg.dustColor,
            0.48 + Math.random() * 0.25,
            'dust',
          );
        }
      }
    };

    applyWheel(rearPen, rearMountX, -halfWB);
    applyWheel(frontPen, frontMountX, halfWB);

    // Exhaust smoke & backfire pop on throttle (Tractor puffs dark diesel upward from hood stack!)
    if (this.status === 'playing' && this.fuel > 0 && gas) {
      if (this.vehicleId === 'tractor') {
        const stLocalX = 20;
        const stLocalY = -veh.bodyHeight * 0.5 - 32;
        const exX = this.carX + cosA * stLocalX - sinA * stLocalY;
        const exY = this.carY + sinA * stLocalX + cosA * stLocalY;
        if (Math.random() < 0.65) {
          this.spawnParticle(
            exX,
            exY,
            this.carVx * 0.25 + (Math.random() - 0.5) * 28,
            -75 - Math.random() * 55,
            5.5 + Math.random() * 5,
            Math.random() < 0.55 ? 'rgba(30,36,44,0.68)' : 'rgba(75,85,99,0.58)',
            0.72,
            'smoke',
          );
        }
      } else {
        const exX = this.carX - cosA * (veh.bodyLength * 0.52) - sinA * 8;
        const exY = this.carY - sinA * (veh.bodyLength * 0.52) + cosA * 8;
        if (Math.random() < 0.42) {
          this.spawnParticle(
            exX,
            exY,
            -cosA * 60 + (Math.random() - 0.5) * 24,
            -sinA * 60 - 20 - Math.random() * 25,
            4.5 + Math.random() * 4.5,
            stg.isNight ? 'rgba(180,200,230,0.45)' : 'rgba(235,235,230,0.65)',
            0.52,
            'smoke',
          );
        }
        if (this.rpmRatio > 0.78 && Math.random() < 0.25) {
          this.spawnParticle(exX, exY, -cosA * 90, -sinA * 90, 6, '#fb923c', 0.14, 'flame');
        }
      }
    }

    // Wheelie, ABS pitch guard & airborne flip control
    if (this.status === 'playing' && this.fuel > 0) {
      if (rearGrounded || frontGrounded) {
        if (gas || nitroActive) this.carAngVel -= 2.25 * dt;
        if (brake) this.carAngVel += (this.absEnabled ? 1.15 : 2.25) * dt;
        if (handbrake && this.absEnabled) {
          // Gently keep chassis level during emergency braking
          this.carAngVel -= Math.sin(this.carAngle) * 3.8 * dt;
        }
      } else {
        if (gas) this.carAngVel -= veh.airTorque * 2.2 * dt;
        if (brake) this.carAngVel += veh.airTorque * 2.2 * dt;
      }
    }

    // Flips & air time rewards
    if (!rearGrounded && !frontGrounded && this.status === 'playing') {
      this.airTime += dt;
      this.airAngleAccum += this.carAngVel * dt;
      if (Math.abs(this.airAngleAccum) >= Math.PI * 1.85) {
        const isBackflip = this.airAngleAccum < 0;
        this.airAngleAccum = 0;
        this.flipsRun += 1;
        this.cash += 500;
        this.coinsRun += 500;
        this.saveProgress();
        this.audio.playFlip();
        this.showPopup(isBackflip ? 'BACKFLIP +$500' : 'FRONTFLIP +$500', '#fbbf24');
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          this.spawnParticle(
            this.carX,
            this.carY,
            Math.cos(a) * 180,
            Math.sin(a) * 180,
            4.5,
            '#fbbf24',
            0.65,
            'spark',
          );
        }
      }
    } else {
      if (this.airTime >= 1.25 && this.status === 'playing') {
        const bonus = Math.round(this.airTime * 120);
        this.cash += bonus;
        this.coinsRun += bonus;
        this.saveProgress();
        this.showPopup(`AIR TIME +$${bonus}`, '#38bdf8');
      }
      this.airTime = 0;
      this.airAngleAccum = 0;
    }

    this.carAngVel = Math.max(-6.5, Math.min(6.5, this.carAngVel));
    this.carAngVel *= rearGrounded || frontGrounded ? Math.pow(0.08, dt) : Math.pow(0.45, dt);
    this.carVx = Math.max(-240, Math.min(660, this.carVx));
    this.carVx *= Math.pow(0.86, dt);

    if (this.carX < 25) {
      this.carX = 25;
      this.carVx = Math.max(0, this.carVx);
    }

    this.carX += this.carVx * dt;
    this.carY += this.carVy * dt;
    this.carAngle += this.carAngVel * dt;

    this.wheelSpin += (this.carVx / effWheelR) * dt;
    if (gas && !rearGrounded) this.wheelSpin += 10 * dt;

    // Driver helmet spring
    const targetHead = Math.max(-0.55, Math.min(0.55, -this.carAngVel * 0.14 - (gas ? 0.12 : brake ? -0.14 : 0)));
    this.headVel += (targetHead - this.headTilt) * 90 * dt;
    this.headVel *= Math.pow(0.08, dt);
    this.headTilt += this.headVel * dt;

    // Fuel
    if (this.status === 'playing') {
      const burn = gas || brake ? 1.35 : 0.7;
      this.fuel = Math.max(0, this.fuel - burn * dt);
      if (this.fuel <= 0 && Math.abs(this.carVx) < 18) {
        this.triggerGameOver('fuel');
      }
    }

    // Flip crash detection
    const normalizedAngle = Math.atan2(Math.sin(this.carAngle), Math.cos(this.carAngle));
    if (this.status === 'playing' && Math.abs(normalizedAngle) > Math.PI * 0.62) {
      const headWorldX = this.carX + Math.sin(this.carAngle) * (veh.bodyHeight * 0.95);
      const headWorldY = this.carY - Math.cos(this.carAngle) * (veh.bodyHeight * 0.95);
      if (headWorldY + 12 >= getTerrainHeight(headWorldX, this.stage)) {
        this.upsideDownTimer += dt;
        if (this.upsideDownTimer > 0.25) this.triggerGameOver('flip');
      }
    } else {
      this.upsideDownTimer = 0;
    }

    // Distance milestones
    const currM = Math.max(0, Math.floor((this.carX - 60) / PX_PER_METER));
    if (currM > this.distanceM) {
      const prevMs = Math.floor(this.distanceM / 100);
      this.distanceM = currM;
      const newMs = Math.floor(this.distanceM / 100);
      if (newMs > prevMs && this.status === 'playing') {
        const reward = newMs * 150;
        this.cash += reward;
        this.coinsRun += reward;
        this.saveProgress();
        this.showPopup(`${newMs * 100}m +$${reward}`, '#34d399');
      }
      if (this.distanceM > this.bestByStage[this.stage]) {
        this.bestByStage[this.stage] = this.distanceM;
        this.saveProgress();
      }
    }

    if (this.carX + 1800 > this.generatedUpToX) {
      this.generatePickupsUpTo(this.carX + 2600);
    }

    for (const p of this.pickups) {
      if (p.collected) continue;
      if (p.x < this.carX - 600) continue;
      if (p.x > this.carX + 600) break;
      if (Math.hypot(p.x - this.carX, p.y - this.carY) <= veh.bodyLength * 0.56 + 20) {
        p.collected = true;
        if (p.kind === 'coin') {
          this.cash += p.value;
          this.coinsRun += p.value;
          this.audio.playCoin(p.value);
          for (let i = 0; i < 7; i++) {
            const a = Math.random() * Math.PI * 2;
            this.spawnParticle(p.x, p.y, Math.cos(a) * 110, Math.sin(a) * 110, 3.5, '#fde047', 0.42, 'spark');
          }
          if (p.value >= 100) this.showPopup(`+$${p.value}`, '#fbbf24');
          this.saveProgress();
        } else {
          this.fuel = this.fuelMax;
          this.audio.playFuel();
          this.showPopup('FUEL FULL', '#ef4444');
          for (let i = 0; i < 10; i++) {
            const a = Math.random() * Math.PI * 2;
            this.spawnParticle(p.x, p.y, Math.cos(a) * 130, Math.sin(a) * 130, 4, '#ef4444', 0.5, 'spark');
          }
        }
      }
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.age += dt;
      if (pt.age >= pt.maxAge) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (pt.kind === 'dust' || pt.kind === 'spark') pt.vy += 280 * dt;
      if (pt.kind === 'smoke') {
        pt.size += 16 * dt;
        pt.vy -= 18 * dt;
      }
      pt.alpha = 1 - pt.age / pt.maxAge;
    }

    // Update ambient weather motes (snow / dust)
    for (const m of this.motes) {
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (m.x < -20) m.x = 1620;
      if (m.y > 920) m.y = -20;
      if (m.y < -20) m.y = 920;
    }

    // Update AI Rival Offroad ATV racer in Race Mode!
    if (this.raceMode && this.status === 'playing') {
      const gap = this.carX - this.rivalX;
      // Competitive gentle rubber-banding so races stay exciting!
      const basePace = 215 + Math.min(95, (this.carX / 4500) * 65);
      const slopeAtRival = getTerrainSlope(this.rivalX, this.stage);
      const targetRivalVx = Math.max(
        115,
        Math.min(390, basePace + gap * 0.22 - slopeAtRival * 70 + Math.sin(this.simTime * 1.4) * 28),
      );
      this.rivalVx += (targetRivalVx - this.rivalVx) * Math.min(1, dt * 2.5);
      this.rivalX += this.rivalVx * dt;
      this.rivalSpin += (this.rivalVx / 20) * dt;
    }

    // Smooth camera tracking + dynamic speed/air zoom out + camera zoom mode + Showcase framing!
    const zoomBias = this.camZoomMode === 'wide' ? -0.18 : this.camZoomMode === 'close' ? 0.16 : 0;
    const targetCamX = this.showcaseMode
      ? this.carX
      : this.carX + (this.camZoomMode === 'wide' ? 210 : 155) + Math.max(0, this.carVx * 0.22);
    const targetCamY = this.showcaseMode ? this.carY + 4 : this.carY - 44;
    const heightAboveGround = Math.max(0, getTerrainHeight(this.carX, this.stage) - this.carY - 60);
    const targetZoom = this.showcaseMode
      ? this.vehicleId === 'bus'
        ? 1.32
        : 1.58
      : Math.max(
          0.6,
          Math.min(1.22, 1.0 + zoomBias - Math.abs(this.carVx) * 0.00038 - heightAboveGround * 0.00075),
        );
    this.camX += (targetCamX - this.camX) * Math.min(1, dt * 6.5);
    this.camY += (targetCamY - this.camY) * Math.min(1, dt * 5.2);
    this.camZoom += (targetZoom - this.camZoom) * Math.min(1, dt * 4.2);
    this.shakeIntensity = Math.max(0, this.shakeIntensity - 26 * dt);

    const targetRpm = gas
      ? Math.min(1, 0.35 + Math.abs(this.carVx) / 480)
      : brake
        ? 0.45
        : Math.max(0.1, Math.min(0.42, Math.abs(this.carVx) / 600));
    this.rpmRatio += (targetRpm - this.rpmRatio) * Math.min(1, dt * 8);
    this.audio.updateEngine(this.rpmRatio, this.status === 'playing' && this.fuel > 0);
  }

  private triggerGameOver(reason: 'fuel' | 'flip') {
    if (this.status === 'gameover') return;
    this.status = 'gameover';
    this.gameOverReason = reason;
    this.shakeIntensity = 12;
    this.audio.playCrash();
    this.audio.updateEngine(0, false);
    this.saveProgress();
    this.emitHud();
  }

  private render() {
    const ctx = this.ctx;
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (w <= 0 || h <= 0) return;

    const stg = HILL_STAGES[this.stage];

    // 1–4. Photorealistic 3D Parallax Landscape Backdrop (seamless mirrored horizontal scroll!)
    const bgImg = this.bgImages[this.stage];
    if (bgImg && this.bgLoaded[this.stage] && bgImg.naturalWidth > 0) {
      const imgAspect = bgImg.naturalWidth / bgImg.naturalHeight;
      const drawH = Math.max(h * 1.06, 560);
      const drawW = Math.max(w * 0.92, drawH * imgAspect);
      const parallaxX = this.camX * 0.16;
      const parallaxY = Math.max(-45, Math.min(35, -this.camY * 0.04));
      const period = drawW * 2;
      const offset = ((parallaxX % period) + period) % period;

      // Paint base edge sky behind image
      ctx.fillStyle = stg.skyTop;
      ctx.fillRect(0, 0, w, h);

      // Draw alternating normal + mirrored tiles for 100% seamless infinite scrolling!
      const startTile = Math.floor(-offset / drawW) - 1;
      for (let t = startTile; t * drawW - offset < w + drawW; t++) {
        const tx = Math.floor(t * drawW - offset);
        const mirrored = ((t % 2) + 2) % 2 === 1;
        ctx.save();
        if (mirrored) {
          ctx.translate(tx + drawW, parallaxY - 12);
          ctx.scale(-1, 1);
          ctx.drawImage(bgImg, 0, 0, drawW + 1, drawH);
        } else {
          ctx.drawImage(bgImg, tx, parallaxY - 12, drawW + 1, drawH);
        }
        ctx.restore();
      }

      // Soft bottom atmospheric haze so the 3D scene melts into the drivable foreground hill!
      const hazeGrad = ctx.createLinearGradient(0, h * 0.48, 0, h);
      hazeGrad.addColorStop(0, 'rgba(0,0,0,0)');
      hazeGrad.addColorStop(
        1,
        stg.isNight ? 'rgba(10,18,32,0.58)' : 'rgba(240,235,222,0.28)',
      );
      ctx.fillStyle = hazeGrad;
      ctx.fillRect(0, h * 0.48, w, h * 0.52);

      // Keep subtle twinkling stars on Midnight Docks 3D sky
      if (stg.isNight) {
        for (let i = 0; i < 38; i++) {
          const twinkle = 0.35 + 0.5 * Math.sin(this.simTime * 2.2 + i * 1.9);
          ctx.fillStyle = `rgba(230,242,255,${twinkle})`;
          const sx = ((i * 223 + Math.round(-this.camX * 0.03)) % w + w) % w;
          const sy = (i * 73) % (h * 0.36);
          ctx.fillRect(sx, sy, 1.8, 1.8);
        }
      }
    } else {
      // Procedural sky + parallax fallback while 3D image finishes decoding
      const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
      skyGrad.addColorStop(0, stg.skyTop);
      skyGrad.addColorStop(0.55, stg.skyMid);
      skyGrad.addColorStop(1, stg.skyBottom);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, h);

      if (stg.isNight) {
        for (let i = 0; i < 65; i++) {
          const twinkle = 0.45 + 0.45 * Math.sin(this.simTime * 2 + i * 1.7);
          ctx.fillStyle = `rgba(230,242,255,${twinkle})`;
          const sx = ((i * 197 + Math.round(-this.camX * 0.04)) % w + w) % w;
          const sy = (i * 89) % (h * 0.5);
          ctx.fillRect(sx, sy, i % 4 === 0 ? 2.2 : 1.4, i % 4 === 0 ? 2.2 : 1.4);
        }
      }

      const sunX = w * 0.74;
      const sunY = h * 0.22;
      const glow = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, 145);
      glow.addColorStop(0, stg.sunGlow);
      glow.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 145, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = stg.sunColor;
      ctx.beginPath();
      ctx.arc(sunX, sunY, stg.isNight ? 28 : 36, 0, Math.PI * 2);
      ctx.fill();

      this.drawParallaxRidge(ctx, w, h, stg.farHillColor, 0.12, h * 0.56, 86, 0.0026, 0, stg.skyBottom, 0.45);
      this.drawParallaxRidge(ctx, w, h, stg.midHillColor, 0.25, h * 0.66, 62, 0.004, 1.8, stg.skyBottom, 0.26);
      this.drawParallaxRidge(ctx, w, h, stg.nearHillColor, 0.42, h * 0.77, 42, 0.0058, 3.3, stg.skyBottom, 0.12);
    }

    // Transform into zoomed + shaken world camera space
    const shakeX = this.shakeIntensity > 0 ? (Math.random() - 0.5) * this.shakeIntensity : 0;
    const shakeY = this.shakeIntensity > 0 ? (Math.random() - 0.5) * this.shakeIntensity : 0;

    ctx.save();
    const anchorX = this.showcaseMode ? (w >= 768 ? w * 0.31 : w * 0.5) : w * 0.34;
    const anchorY = this.showcaseMode ? (w >= 768 ? h * 0.54 : h * 0.34) : h * 0.62;
    ctx.translate(anchorX + shakeX, anchorY + shakeY);
    ctx.scale(this.camZoom, this.camZoom);
    ctx.translate(-this.camX, -this.camY);

    const viewLeft = this.camX - (w * 0.45) / this.camZoom;
    const viewRight = this.camX + (w * 0.85) / this.camZoom;
    const viewBottom = this.camY + (h * 0.72) / this.camZoom + 260;

    // 5. Detailed Swaying Biome Foliage & Props
    this.drawProps(ctx, viewLeft, viewRight, stg);

    // 6. Textured Soil Strata + Surface Crust + Grass Blades/Highlights
    this.drawTerrain(ctx, viewLeft, viewRight, viewBottom, stg);

    // 7. Distance Wooden Signposts (100m, 200m...)
    const firstSign = Math.max(100, Math.floor((viewLeft - 60) / (100 * PX_PER_METER)) * 100);
    for (let m = firstSign; m * PX_PER_METER + 60 < viewRight; m += 100) {
      const sx = 60 + m * PX_PER_METER;
      const sy = getTerrainHeight(sx, this.stage);
      ctx.fillStyle = '#4a321e';
      ctx.fillRect(sx - 3.5, sy - 54, 7, 56);
      ctx.fillStyle = '#f5eedc';
      ctx.strokeStyle = '#382515';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(sx - 28, sy - 72, 56, 25, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1e242c';
      ctx.font = 'bold 13px "Chakra Petch", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${m}m`, sx, sy - 59.5);
    }

    // 8. Realistic 3D-Spin Coins & Embossed Metal Fuel Cans
    this.drawPickups(ctx, viewLeft, viewRight);

    // 9. Realistic Grounded Contact Shadow directly on slope under vehicle
    this.drawVehicleGroundShadow(ctx);

    // 10. Dust / Smoke / Spark Particles behind & around vehicle
    for (const pt of this.particles) {
      ctx.globalAlpha = Math.max(0, pt.alpha);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 10.5. Live AI Rival Offroad ATV (in Race 1v1 mode!)
    if (this.raceMode && !this.showcaseMode) {
      this.drawRivalAtv(ctx, viewLeft, viewRight);
    }

    // 11. Hero Vehicle with Helical Coil Springs & Specular Metal Finish
    this.drawVehicle(ctx, stg.isNight);

    ctx.restore();

    // 12. Subtle Atmospheric Foreground Weather Motes (snowflakes / dust)
    ctx.fillStyle = stg.id === 'alpine' ? '#f8fafc' : stg.isNight ? '#a8c5e8' : '#ffe8c2';
    for (const m of this.motes) {
      ctx.globalAlpha = m.alpha;
      ctx.beginPath();
      ctx.arc((m.x / 1600) * w, (m.y / 900) * h, m.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private drawParallaxRidge(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    color: string,
    speed: number,
    baseY: number,
    amp: number,
    freq: number,
    phase: number,
    hazeColor: string,
    hazeAlpha: number,
  ) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let sx = 0; sx <= w + 20; sx += 18) {
      const wx = sx + this.camX * speed;
      const y = baseY + Math.sin(wx * freq + phase) * amp + Math.sin(wx * freq * 2.2) * (amp * 0.34);
      ctx.lineTo(sx, y);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    // Aerial perspective mist overlay
    ctx.save();
    ctx.globalAlpha = hazeAlpha;
    ctx.fillStyle = hazeColor;
    ctx.fill();
    ctx.restore();
  }

  private drawProps(
    ctx: CanvasRenderingContext2D,
    viewLeft: number,
    viewRight: number,
    stg: (typeof HILL_STAGES)[StageId],
  ) {
    const spacing = 220;
    const first = Math.floor(viewLeft / spacing) * spacing;
    for (let px = first; px <= viewRight; px += spacing) {
      if (px < 160) continue;
      const py = getTerrainHeight(px, this.stage);
      const sway = Math.sin(this.simTime * 1.8 + px * 0.01) * 0.06;
      ctx.save();
      ctx.translate(px, py);
      if (stg.propType === 'palm') {
        ctx.strokeStyle = '#6e4e32';
        ctx.lineWidth = 8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, 2);
        ctx.quadraticCurveTo(12, -32, 6 + sway * 40, -64);
        ctx.stroke();
        ctx.strokeStyle = '#966d46';
        ctx.lineWidth = 3;
        ctx.stroke();

        const tx = 6 + sway * 40;
        const ty = -64;
        [-1.0, -0.5, 0.15, 0.72, 1.3].forEach((a, idx) => {
          ctx.save();
          ctx.translate(tx, ty);
          ctx.rotate(a + sway);
          ctx.fillStyle = idx % 2 === 0 ? '#2f7a42' : '#4a9954';
          ctx.beginPath();
          ctx.ellipse(20, 0, 22, 6, 0.12, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        });
      } else if (stg.propType === 'cactus') {
        ctx.fillStyle = '#3f733b';
        ctx.beginPath();
        ctx.roundRect(-7, -58, 14, 60, 7);
        ctx.roundRect(-22, -40, 17, 10, 5);
        ctx.roundRect(-22, -52, 9, 17, 4.5);
        ctx.roundRect(5, -32, 17, 10, 5);
        ctx.roundRect(13, -48, 9, 21, 4.5);
        ctx.fill();
        // Sunlit cactus ridge highlight
        ctx.fillStyle = '#5c9452';
        ctx.fillRect(-3, -55, 3, 52);
      } else if (stg.propType === 'pine') {
        ctx.fillStyle = '#523822';
        ctx.fillRect(-4.5, -22, 9, 24);
        for (let t = 0; t < 3; t++) {
          const bw = 28 - t * 6;
          const by = -18 - t * 18;
          ctx.fillStyle = t === 0 ? '#1d4d31' : t === 1 ? '#25613e' : '#2e754c';
          ctx.beginPath();
          ctx.moveTo(sway * 18, by - 28);
          ctx.lineTo(-bw, by);
          ctx.lineTo(bw, by);
          ctx.closePath();
          ctx.fill();
        }
        // Snow tip
        ctx.fillStyle = '#f2f7fa';
        ctx.beginPath();
        ctx.moveTo(sway * 18, -82);
        ctx.lineTo(-10, -60);
        ctx.lineTo(10, -60);
        ctx.closePath();
        ctx.fill();
      } else {
        // Illuminated Harbor Lamp Post with warm cone halo
        ctx.fillStyle = '#2d3948';
        ctx.fillRect(-3.5, -72, 7, 74);
        ctx.fillRect(-3.5, -72, 26, 5);
        const halo = ctx.createRadialGradient(20, -62, 2, 20, -62, 58);
        halo.addColorStop(0, 'rgba(255,214,102,0.55)');
        halo.addColorStop(1, 'rgba(255,214,102,0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(20, -62, 58, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffdf8c';
        ctx.beginPath();
        ctx.arc(20, -66, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawTerrain(
    ctx: CanvasRenderingContext2D,
    viewLeft: number,
    viewRight: number,
    bottomY: number,
    stg: (typeof HILL_STAGES)[StageId],
  ) {
    const step = 12;
    const startX = Math.floor(viewLeft / step) * step - step;
    const endX = Math.ceil(viewRight / step) * step + step;

    // 1. Procedural rocky soil pattern body
    ctx.beginPath();
    ctx.moveTo(startX, bottomY);
    for (let x = startX; x <= endX; x += step) {
      ctx.lineTo(x, getTerrainHeight(x, this.stage));
    }
    ctx.lineTo(endX, bottomY);
    ctx.closePath();
    ctx.fillStyle = this.soilPattern ?? stg.soilTop;
    ctx.fill();

    // Subtle deep shadow gradient fading downward
    const depthGrad = ctx.createLinearGradient(0, -100, 0, bottomY);
    depthGrad.addColorStop(0, 'rgba(0,0,0,0)');
    depthGrad.addColorStop(0.5, 'rgba(0,0,0,0.18)');
    depthGrad.addColorStop(1, 'rgba(0,0,0,0.68)');
    ctx.fillStyle = depthGrad;
    ctx.fill();

    // 2. Dark underside lip shadow beneath turf/crust
    ctx.strokeStyle = 'rgba(0,0,0,0.34)';
    ctx.lineWidth = 22;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let x = startX; x <= endX; x += step) {
      const y = getTerrainHeight(x, this.stage) + 12;
      if (x === startX) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // 3. Edge border crust
    ctx.strokeStyle = stg.surfaceEdge;
    ctx.lineWidth = 17;
    ctx.beginPath();
    for (let x = startX; x <= endX; x += step) {
      const y = getTerrainHeight(x, this.stage) + 6;
      if (x === startX) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // 4. Sunlit top surface highlight strip
    ctx.strokeStyle = stg.surfaceColor;
    ctx.lineWidth = 10;
    ctx.beginPath();
    for (let x = startX; x <= endX; x += step) {
      const y = getTerrainHeight(x, this.stage) + 2;
      if (x === startX) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // 5. Micro grass blades / asphalt yellow dashes for crisp realism
    if (stg.id === 'coast') {
      ctx.strokeStyle = '#7fc26f';
      ctx.lineWidth = 2;
      for (let gx = startX; gx <= endX; gx += 26) {
        const gy = getTerrainHeight(gx, this.stage);
        ctx.beginPath();
        ctx.moveTo(gx, gy);
        ctx.lineTo(gx - 3, gy - 7);
        ctx.moveTo(gx + 4, gy);
        ctx.lineTo(gx + 7, gy - 6);
        ctx.stroke();
      }
    } else if (stg.id === 'harbor') {
      ctx.save();
      ctx.strokeStyle = '#ebb747';
      ctx.lineWidth = 3;
      ctx.setLineDash([18, 22]);
      ctx.beginPath();
      for (let x = startX; x <= endX; x += step) {
        const y = getTerrainHeight(x, this.stage) + 2;
        if (x === startX) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawPickups(ctx: CanvasRenderingContext2D, viewLeft: number, viewRight: number) {
    for (const p of this.pickups) {
      if (p.collected || p.x < viewLeft - 48 || p.x > viewRight + 48) continue;
      const bob = Math.sin(this.simTime * 4.2 + p.id) * 4.5;
      if (p.kind === 'coin') {
        const radius = p.value >= 100 ? 18 : p.value >= 25 ? 16 : 14;
        const spinW = 0.55 + Math.abs(Math.cos(this.simTime * 2.8 + p.id * 0.7)) * 0.45;
        ctx.save();
        ctx.translate(p.x, p.y + bob);
        // Subtle glow halo
        const cg = ctx.createRadialGradient(0, 0, 2, 0, 0, radius * 1.65);
        cg.addColorStop(0, p.value >= 500 ? 'rgba(244,63,94,0.38)' : 'rgba(251,191,36,0.35)');
        cg.addColorStop(1, 'rgba(251,191,36,0)');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(0, 0, radius * 1.65, 0, Math.PI * 2);
        ctx.fill();

        ctx.scale(spinW, 1);
        const coinGrad = ctx.createLinearGradient(-radius, -radius, radius, radius);
        if (p.value >= 500) {
          coinGrad.addColorStop(0, '#fda4af');
          coinGrad.addColorStop(0.5, '#f43f5e');
          coinGrad.addColorStop(1, '#9f1239');
        } else {
          coinGrad.addColorStop(0, '#fef08a');
          coinGrad.addColorStop(0.5, '#f59e0b');
          coinGrad.addColorStop(1, '#b45309');
        }
        ctx.fillStyle = coinGrad;
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 2.2;
        ctx.stroke();

        ctx.fillStyle = '#451a03';
        ctx.font = `bold ${radius >= 17 ? 11 : 10}px "Chakra Petch", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(p.value), 0, 0.5);
        ctx.restore();
      } else {
        // Metallic embossed Jerry Fuel Can
        ctx.save();
        ctx.translate(p.x, p.y + bob);
        const fg = ctx.createRadialGradient(0, 0, 4, 0, 0, 34);
        fg.addColorStop(0, 'rgba(239,68,68,0.42)');
        fg.addColorStop(1, 'rgba(239,68,68,0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(0, 0, 34, 0, Math.PI * 2);
        ctx.fill();

        const canGrad = ctx.createLinearGradient(-15, -20, 15, 18);
        canGrad.addColorStop(0, '#f87171');
        canGrad.addColorStop(0.45, '#dc2626');
        canGrad.addColorStop(1, '#7f1d1d');
        ctx.fillStyle = canGrad;
        ctx.strokeStyle = '#3b0707';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(-15, -18, 30, 36, 5);
        ctx.fill();
        ctx.stroke();

        // Brass spout & handle
        ctx.fillStyle = '#991b1b';
        ctx.fillRect(-9, -25, 18, 7);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(6, -26, 6, 6);
        // X-emboss highlight
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-9, -11);
        ctx.lineTo(9, 11);
        ctx.moveTo(9, -11);
        ctx.lineTo(-9, 11);
        ctx.stroke();
        // Label
        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 9.5px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('FUEL', 0, 1);
        ctx.restore();
      }
    }
  }

  private drawVehicleGroundShadow(ctx: CanvasRenderingContext2D) {
    const veh = HILL_VEHICLES[this.vehicleId];
    const custom = this.getActiveCustom();
    const effR = this.getWheelRadius();
    const groundY = getTerrainHeight(this.carX, this.stage);
    const height = Math.max(0, groundY - this.carY - effR - 20);
    const alpha = Math.max(0.08, 0.48 - height * 0.0022);
    const scaleX = 1 + height * 0.003;
    const slopeAngle = Math.atan(getTerrainSlope(this.carX, this.stage));

    ctx.save();
    ctx.translate(this.carX, groundY + 4);
    ctx.rotate(slopeAngle);
    ctx.fillStyle = `rgba(0,0,0,${alpha})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, veh.bodyLength * 0.58 * scaleX, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    // Underglow Neon reflection cast onto the road surface!
    if (custom.neon !== 'none') {
      const neonHex = NEON_OPTIONS.find((n) => n.id === custom.neon)?.color ?? '#22d3ee';
      const ng = ctx.createRadialGradient(0, 0, 6, 0, 0, veh.bodyLength * 0.72);
      ng.addColorStop(0, `${neonHex}bb`);
      ng.addColorStop(0.55, `${neonHex}44`);
      ng.addColorStop(1, `${neonHex}00`);
      ctx.fillStyle = ng;
      ctx.beginPath();
      ctx.ellipse(0, -1, veh.bodyLength * 0.72 * scaleX, 16, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawCoilSpring(
    ctx: CanvasRenderingContext2D,
    x: number,
    yTop: number,
    yBot: number,
  ) {
    const coils = 5;
    const len = Math.max(8, yBot - yTop);
    const step = len / coils;
    // Inner damper rod
    ctx.strokeStyle = '#9ca3af';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, yTop);
    ctx.lineTo(x, yBot);
    ctx.stroke();

    // Helical red coil spring
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2.8;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, yTop);
    for (let i = 0; i < coils; i++) {
      ctx.lineTo(x + (i % 2 === 0 ? -6 : 6), yTop + step * (i + 0.5));
    }
    ctx.lineTo(x, yBot);
    ctx.stroke();
  }

  private drawVehicle(ctx: CanvasRenderingContext2D, isNight: boolean) {
    const veh = HILL_VEHICLES[this.vehicleId];
    const custom = this.getActiveCustom();
    const effR = this.getWheelRadius();
    const halfWB = veh.wheelbase / 2;
    const suspDrop = veh.bodyHeight * 0.45 + 18 + this.getRideOffset();
    const rearWY = suspDrop - this.rearSuspComp;
    const frontWY = suspDrop - this.frontSuspComp;
    const hl = veh.bodyLength / 2;
    const hh = veh.bodyHeight / 2;
    const headTint = HEADLIGHT_OPTIONS.find((h) => h.id === custom.headlight)?.tint ?? '#fef08a';
    const neonHex = custom.neon !== 'none' ? NEON_OPTIONS.find((n) => n.id === custom.neon)?.color : null;
    const isBraking = this.kbBrake || this.touchBrake || this.kbHandbrake || this.touchHandbrake;

    ctx.save();
    ctx.translate(this.carX, this.carY);
    ctx.rotate(this.carAngle);

    // Headlight beam cone (night, manual LIGHTS ON, or showcase!)
    if (isNight || this.lightsOn || this.showcaseMode) {
      const beamAlpha = isNight ? 0.56 : this.lightsOn ? 0.34 : 0.16;
      const bGrad = ctx.createLinearGradient(hl, -2, hl + 310, 22);
      bGrad.addColorStop(0, `${headTint}${Math.round(beamAlpha * 255).toString(16).padStart(2, '0')}`);
      bGrad.addColorStop(1, `${headTint}00`);
      ctx.fillStyle = bGrad;
      ctx.beginPath();
      ctx.moveTo(hl, -8);
      ctx.lineTo(hl + 310, -54);
      ctx.lineTo(hl + 310, 88);
      ctx.lineTo(hl, 7);
      ctx.closePath();
      ctx.fill();

      // Secondary roof LED bar beam
      if (custom.roofGear === 'lightbar' && isNight) {
        const roofTop = veh.id === 'bus' ? -hh - 14 : veh.id === 'supercar' || veh.id === 'coupe' ? -hh - 18 : -hh - 21;
        const rGrad = ctx.createLinearGradient(16, roofTop, hl + 280, roofTop + 30);
        rGrad.addColorStop(0, 'rgba(224,242,254,0.45)');
        rGrad.addColorStop(1, 'rgba(224,242,254,0)');
        ctx.fillStyle = rGrad;
        ctx.beginPath();
        ctx.moveTo(16, roofTop - 4);
        ctx.lineTo(hl + 280, roofTop - 48);
        ctx.lineTo(hl + 280, roofTop + 72);
        ctx.lineTo(16, roofTop + 4);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Underglow Neon strip tucked under chassis
    if (neonHex) {
      ctx.save();
      ctx.shadowColor = neonHex;
      ctx.shadowBlur = 18;
      ctx.fillStyle = neonHex;
      ctx.fillRect(-hl + 14, hh + 3, veh.bodyLength - 28, 3.5);
      ctx.restore();
    }

    // Rear & Front helical coil springs
    this.drawCoilSpring(ctx, -halfWB, 0, rearWY);
    this.drawCoilSpring(ctx, halfWB, 0, frontWY);

    // Driver helmeted head (open-top ATV Quad, Rally Jeep & Heavy Farm Tractor!)
    if (!veh.hasRoof) {
      ctx.save();
      const dx = this.vehicleId === 'tractor' ? -28 : this.vehicleId === 'atv' ? -6 : -10;
      const dy = this.vehicleId === 'tractor' ? -hh + 6 : this.vehicleId === 'atv' ? -hh - 2 : -hh;
      ctx.translate(dx, dy);
      ctx.rotate(this.headTilt + (this.vehicleId === 'atv' ? 0.16 : 0));
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.roundRect(-8, -14, 16, 16, 4);
      ctx.fill();
      const hGrad = ctx.createRadialGradient(-4, -26, 2, 0, -22, 13);
      hGrad.addColorStop(0, '#ffffff');
      hGrad.addColorStop(0.6, '#e2e8f0');
      hGrad.addColorStop(1, '#64748b');
      ctx.fillStyle = hGrad;
      ctx.beginPath();
      ctx.arc(0, -22, 11.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Visor tinted to accent color
      ctx.fillStyle = custom.accentColor;
      ctx.beginPath();
      ctx.roundRect(1, -27, 10, 7, 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.fillRect(3, -26, 5, 2);
      ctx.restore();
    }

    // Dark chassis frame / side skirt / diffuser
    ctx.fillStyle = '#14181f';
    ctx.beginPath();
    ctx.roundRect(-hl - 2, hh - 5, veh.bodyLength + 4, 9, 3);
    ctx.fill();

    // Dual/Sport Exhaust Tailpipe
    ctx.fillStyle = '#cbd5e1';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.4;
    ctx.fillRect(-hl - 11, hh - 3, 13, 5);
    ctx.strokeRect(-hl - 11, hh - 3, 13, 5);
    if (this.vehicleId === 'supercar' || this.vehicleId === 'coupe') {
      ctx.fillStyle = '#334155';
      ctx.fillRect(-hl - 3, hh - 8, 8, 12);
    }

    // Build sculpted body path helper (reused for fill, metallic gradient, livery clip & stroke)
    const traceBodyPath = () => {
      ctx.beginPath();
      if (this.vehicleId === 'atv') {
        // Aggressive sport ATV Quad silhouette
        ctx.moveTo(-hl + 4, hh - 2);
        ctx.lineTo(hl - 10, hh - 2);
        ctx.lineTo(hl + 2, -2);
        ctx.lineTo(hl - 14, -hh + 2);
        ctx.lineTo(14, -hh - 6);
        ctx.lineTo(-10, -hh - 2);
        ctx.lineTo(-hl + 12, -hh - 6);
        ctx.lineTo(-hl, -2);
      } else if (this.vehicleId === 'tractor') {
        // Classic heavy agricultural tractor nose hood + rear operator deck
        ctx.moveTo(-hl + 6, hh);
        ctx.lineTo(hl - 6, hh);
        ctx.lineTo(hl - 4, -hh + 8);
        ctx.quadraticCurveTo(hl - 4, -hh + 2, hl - 12, -hh + 2);
        ctx.lineTo(-10, -hh + 2);
        ctx.lineTo(-14, hh - 16);
        ctx.lineTo(-hl + 6, hh - 16);
      } else if (this.vehicleId === 'supercar') {
        ctx.moveTo(-hl, hh);
        ctx.lineTo(hl - 6, hh);
        ctx.quadraticCurveTo(hl + 4, hh - 2, hl + 2, -2);
        ctx.lineTo(hl - 18, -hh + 1);
        ctx.lineTo(14, -hh - 17);
        ctx.lineTo(-26, -hh - 17);
        ctx.lineTo(-hl + 22, -hh - 2);
        ctx.lineTo(-hl, -hh + 2);
      } else if (this.vehicleId === 'coupe') {
        ctx.moveTo(-hl, hh);
        ctx.lineTo(hl, hh);
        ctx.quadraticCurveTo(hl + 2, 2, hl - 4, -6);
        ctx.lineTo(hl - 28, -hh + 1);
        ctx.lineTo(6, -hh - 17);
        ctx.lineTo(-32, -hh - 17);
        ctx.lineTo(-hl + 14, -hh + 1);
        ctx.lineTo(-hl, -2);
      } else if (this.vehicleId === 'bus') {
        ctx.roundRect(-hl, -hh - 9, veh.bodyLength, veh.bodyHeight + 9, [9, 14, 5, 5]);
      } else if (this.vehicleId === 'truck') {
        ctx.moveTo(-hl, hh);
        ctx.lineTo(hl, hh);
        ctx.lineTo(hl, -4);
        ctx.lineTo(hl - 20, -hh + 2);
        ctx.lineTo(34, -hh + 2);
        ctx.lineTo(28, -hh - 18);
        ctx.lineTo(-hl + 58, -hh - 18);
        ctx.lineTo(-hl + 52, -hh + 2);
        ctx.lineTo(-hl, -hh + 2);
      } else {
        // Sculpted Rally Jeep
        ctx.moveTo(-hl, hh);
        ctx.lineTo(hl, hh);
        ctx.lineTo(hl, -6);
        ctx.lineTo(hl - 6, -hh + 2);
        ctx.lineTo(18, -hh + 2);
        ctx.lineTo(-hl + 12, -hh + 2);
        ctx.lineTo(-hl, -hh + 6);
      }
      ctx.closePath();
    };

    // Fill base paint color
    traceBodyPath();
    ctx.fillStyle = custom.bodyColor;
    ctx.fill();

    // Clip livery, metallic clearcoat sheen & door seams INSIDE body silhouette!
    ctx.save();
    traceBodyPath();
    ctx.clip();

    // Custom Livery Graphics
    if (custom.livery === 'stripe') {
      ctx.fillStyle = custom.accentColor;
      ctx.fillRect(-hl - 4, 2, veh.bodyLength + 8, 6.5);
      ctx.fillRect(-hl - 4, 10.5, veh.bodyLength + 8, 2);
    } else if (custom.livery === 'rally') {
      ctx.fillStyle = custom.accentColor;
      for (let i = 0; i < 3; i++) {
        const bx = -hl + 18 + i * 22;
        ctx.beginPath();
        ctx.moveTo(bx, hh + 4);
        ctx.lineTo(bx + 12, hh + 4);
        ctx.lineTo(bx + 34, -hh - 22);
        ctx.lineTo(bx + 22, -hh - 22);
        ctx.closePath();
        ctx.fill();
      }
    } else if (custom.livery === 'twotone') {
      ctx.fillStyle = custom.accentColor;
      ctx.fillRect(-hl - 4, hh - 16, veh.bodyLength + 8, 20);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(-hl - 4, hh - 17, veh.bodyLength + 8, 2.5);
    } else if (custom.livery === 'flames') {
      ctx.fillStyle = custom.accentColor;
      ctx.beginPath();
      ctx.moveTo(hl + 4, -hh);
      ctx.lineTo(hl - 56, -hh + 10);
      ctx.quadraticCurveTo(hl - 28, -2, hl - 64, 4);
      ctx.quadraticCurveTo(hl - 32, 10, hl - 72, hh);
      ctx.lineTo(hl + 4, hh);
      ctx.closePath();
      ctx.fill();
    }

    // Metallic Automotive Clearcoat Gradient
    const bodyGrad = ctx.createLinearGradient(0, -hh - 18, 0, hh);
    bodyGrad.addColorStop(0, 'rgba(255,255,255,0.42)');
    bodyGrad.addColorStop(0.28, 'rgba(255,255,255,0.08)');
    bodyGrad.addColorStop(0.58, 'rgba(0,0,0,0)');
    bodyGrad.addColorStop(1, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = bodyGrad;
    ctx.fillRect(-hl - 6, -hh - 24, veh.bodyLength + 12, veh.bodyHeight + 34);

    // Specular horizon highlight crease along shoulder line
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-hl + 6, -hh + 9);
    ctx.lineTo(hl - 10, -hh + 9);
    ctx.stroke();

    // Door seam + chrome handle
    ctx.strokeStyle = 'rgba(0,0,0,0.32)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-4, -hh - 2);
    ctx.lineTo(-4, hh - 4);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillRect(-16, -2, 8, 2.5);

    ctx.restore();

    // Crisp outer chassis outline
    traceBodyPath();
    ctx.strokeStyle = '#0b111b';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Sculpted Wheel-Arch Fender Flares (tractor uses its dedicated heavy curved rear fender)
    if (this.vehicleId !== 'tractor') {
      ctx.fillStyle = '#181e27';
      [-halfWB, halfWB].forEach((ax) => {
        ctx.beginPath();
        ctx.arc(ax, hh - 2, effR * 0.94, Math.PI, 0, false);
        ctx.lineWidth = 4.5;
        ctx.strokeStyle = '#181e27';
        ctx.stroke();
      });
    }

    // Side Mirror (cars/trucks/bus)
    if (this.vehicleId !== 'tractor' && this.vehicleId !== 'atv') {
      ctx.fillStyle = custom.bodyColor;
      ctx.strokeStyle = '#0b111b';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(14, -hh - 3, 9, 5, 2);
      ctx.fill();
      ctx.stroke();
    }

    // Custom Door Number / Badge Roundel
    if (custom.badge) {
      const bx =
        this.vehicleId === 'bus'
          ? -hl + 36
          : this.vehicleId === 'tractor'
            ? 24
            : this.vehicleId === 'atv'
              ? 12
              : -22;
      const by = this.vehicleId === 'tractor' ? -6 : this.vehicleId === 'atv' ? 1 : 4;
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(bx, by, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 9.5px "Chakra Petch", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(custom.badge, bx, by + 0.5);
    }

    // Glass Windows with Diagonal Sky Specular Reflection
    const drawGlassRect = (gx: number, gy: number, gw: number, gh: number) => {
      const gg = ctx.createLinearGradient(gx, gy, gx + gw, gy + gh);
      gg.addColorStop(0, '#64748b');
      gg.addColorStop(0.45, '#0f172a');
      gg.addColorStop(1, '#1e293b');
      ctx.fillStyle = gg;
      ctx.beginPath();
      ctx.roundRect(gx, gy, gw, gh, 2.5);
      ctx.fill();
      ctx.strokeStyle = '#0b111b';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.beginPath();
      ctx.moveTo(gx + gw * 0.22, gy + 1);
      ctx.lineTo(gx + gw * 0.44, gy + 1);
      ctx.lineTo(gx + gw * 0.16, gy + gh - 1);
      ctx.lineTo(gx + gw * 0.03, gy + gh - 1);
      ctx.closePath();
      ctx.fill();
    };

    if (this.vehicleId === 'bus') {
      for (let i = 0; i < 4; i++) {
        drawGlassRect(-hl + 14 + i * 36, -hh + 1, 28, 21);
      }
      // Front LED destination strip
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(hl - 32, -hh - 6, 28, 6);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(hl - 29, -hh - 4, 22, 2);
    } else if (this.vehicleId === 'truck') {
      drawGlassRect(-hl + 64, -hh - 14, 34, 15);
      // Heavy rear rollbar behind cab
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-hl + 56, -hh - 17);
      ctx.lineTo(-hl + 22, -hh + 2);
      ctx.stroke();
    } else if (this.vehicleId === 'supercar') {
      drawGlassRect(-24, -hh - 13, 46, 13);
      // Side carbon air intake scoop
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(-36, -2);
      ctx.lineTo(-14, -4);
      ctx.lineTo(-14, 10);
      ctx.lineTo(-30, 10);
      ctx.closePath();
      ctx.fill();
    } else if (this.vehicleId === 'coupe') {
      drawGlassRect(-28, -hh - 13, 46, 14);
    } else if (this.vehicleId === 'atv') {
      // Sculpted ATV handlebars + handguards
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(16, -hh - 4);
      ctx.lineTo(10, -hh - 20);
      ctx.stroke();
      ctx.fillStyle = custom.accentColor;
      ctx.beginPath();
      ctx.roundRect(3, -hh - 24, 13, 6, 2.5);
      ctx.fill();
      // Rear steel grab bar
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(-hl + 6, -4);
      ctx.lineTo(-hl - 8, -8);
      ctx.stroke();
      // Twin under-seat exhaust tip
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(-hl - 4, -2, 10, 4.5);
      // Black textured saddle cushion
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.roundRect(-24, -hh - 3, 28, 7, 3);
      ctx.fill();
    } else if (this.vehicleId === 'tractor') {
      // Exposed dark cast-iron engine block on side of hood
      ctx.fillStyle = '#1e242b';
      ctx.fillRect(0, 2, 34, hh - 2);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.4;
      for (let v = 0; v < 4; v++) {
        ctx.beginPath();
        ctx.moveTo(4 + v * 7, 4);
        ctx.lineTo(4 + v * 7, hh - 2);
        ctx.stroke();
      }
      // Front vertical radiator grille slats
      ctx.fillStyle = '#111827';
      ctx.fillRect(hl - 9, -hh + 8, 5, 19);
      ctx.fillStyle = '#9ca3af';
      for (let g = 0; g < 5; g++) {
        ctx.fillRect(hl - 8, -hh + 10 + g * 3.5, 3, 1.5);
      }
      // Tall chrome vertical diesel exhaust stack with bouncing rain flapper cap!
      ctx.fillStyle = '#cbd5e1';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.5;
      ctx.fillRect(16, -hh - 28, 7, 30);
      ctx.strokeRect(16, -hh - 28, 7, 30);
      const flapAngle = -0.15 - (this.kbGas || this.touchGas ? 0.55 + Math.sin(this.simTime * 28) * 0.2 : 0);
      ctx.save();
      ctx.translate(16, -hh - 28);
      ctx.rotate(flapAngle);
      ctx.fillStyle = '#475569';
      ctx.fillRect(0, -3, 10, 3);
      ctx.restore();
      // Steering column & steering wheel
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-10, -hh + 4);
      ctx.lineTo(-22, -hh - 10);
      ctx.stroke();
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(-28, -hh - 8);
      ctx.lineTo(-16, -hh - 12);
      ctx.stroke();
      // Curved heavy rear agricultural fender hugging huge rear tire
      const rearFenderR = this.getWheelRadii().rearR + 7;
      ctx.strokeStyle = custom.bodyColor;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(-halfWB, rearWY, rearFenderR, Math.PI * 1.08, Math.PI * 1.82);
      ctx.stroke();
      ctx.strokeStyle = '#0b111b';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      // ROPS Safety Rollbar behind driver
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-40, -2);
      ctx.lineTo(-42, -hh - 28);
      ctx.lineTo(-12, -hh - 28);
      ctx.stroke();
      // Rear 3-point hydraulic hitch
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-hl + 6, hh - 8);
      ctx.lineTo(-hl - 10, hh + 2);
      ctx.stroke();
    } else {
      // Jeep roll cage & rear spare wheel
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(18, -hh + 2);
      ctx.lineTo(26, -hh - 19);
      ctx.moveTo(-38, -hh + 2);
      ctx.lineTo(-32, -hh - 19);
      ctx.lineTo(24, -hh - 19);
      ctx.stroke();
      ctx.fillStyle = '#14171a';
      ctx.fillRect(-hl - 9, -hh + 2, 10, 26);
    }

    // Custom Rear Spoiler
    if (custom.spoiler !== 'none') {
      ctx.fillStyle = '#111827';
      ctx.strokeStyle = '#0b111b';
      ctx.lineWidth = 1.6;
      const sy = this.vehicleId === 'bus' ? -hh - 10 : -hh;
      if (custom.spoiler === 'lip') {
        ctx.fillRect(-hl - 2, sy - 5, 14, 5);
      } else if (custom.spoiler === 'gt') {
        ctx.fillRect(-hl + 4, sy - 14, 4, 15);
        ctx.fillRect(-hl - 4, sy - 17, 22, 5);
        ctx.fillStyle = custom.accentColor;
        ctx.fillRect(-hl - 6, sy - 19, 4, 9);
      } else if (custom.spoiler === 'rally') {
        ctx.beginPath();
        ctx.moveTo(-hl + 1, sy + 2);
        ctx.lineTo(-hl - 8, sy - 18);
        ctx.lineTo(-hl + 14, sy - 18);
        ctx.lineTo(-hl + 12, sy - 11);
        ctx.lineTo(-hl - 2, sy - 11);
        ctx.lineTo(-hl + 6, sy + 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    // Custom Roof Accessories
    if (custom.roofGear !== 'none') {
      const ry =
        this.vehicleId === 'bus'
          ? -hh - 9
          : this.vehicleId === 'coupe' || this.vehicleId === 'supercar'
            ? -hh - 17
            : this.vehicleId === 'truck'
              ? -hh - 18
              : -hh - 20;
      if (custom.roofGear === 'lightbar') {
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(6, ry - 7, 16, 7);
        ctx.fillStyle = headTint;
        ctx.fillRect(20, ry - 6, 4, 5);
      } else if (custom.roofGear === 'rack') {
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 3;
        ctx.strokeRect(-26, ry - 8, 42, 8);
        // Spare gear box on rack
        ctx.fillStyle = '#991b1b';
        ctx.fillRect(-20, ry - 13, 18, 7);
        ctx.fillStyle = '#1f2937';
        ctx.fillRect(2, ry - 11, 10, 5);
      } else if (custom.roofGear === 'scoop') {
        ctx.fillStyle = custom.accentColor;
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-14, ry);
        ctx.lineTo(14, ry);
        ctx.lineTo(18, ry - 8);
        ctx.lineTo(-2, ry - 8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    // Front Bumper + Headlight (with user tint!)
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(hl - 2, hh - 7, 7, 8);
    ctx.fillStyle = headTint;
    ctx.shadowColor = headTint;
    ctx.shadowBlur = isNight ? 14 : 6;
    ctx.fillRect(hl - 5, -5, 7, 9);
    ctx.shadowBlur = 0;

    // Rear Taillight + bright Brake Flare!
    ctx.fillStyle = isBraking ? '#ff2a2a' : '#dc2626';
    if (isBraking || isNight) {
      ctx.shadowColor = '#ef4444';
      ctx.shadowBlur = isBraking ? 18 : 8;
    }
    ctx.fillRect(-hl - 2, -5, 6, 9);
    ctx.shadowBlur = 0;

    // Custom Wheels (4 Rim Styles + Custom Rim Finish + Knobby Lugs + Disc Brake + Caliper)
    const { rearR: rearWheelR, frontR: frontWheelR } = this.getWheelRadii();
    const drawWheel = (wx: number, wy: number, r: number) => {
      ctx.save();
      ctx.translate(wx, wy);
      ctx.rotate(this.wheelSpin);

      // Knobby off-road / deep agricultural chevron tire lugs
      ctx.fillStyle = '#14171a';
      const lugs = this.vehicleId === 'tractor' && r > 28 ? 14 : 12;
      const lugW = this.vehicleId === 'tractor' && r > 28 ? 7.5 : 5.5;
      const lugH = this.vehicleId === 'tractor' && r > 28 ? 8.5 : 7;
      for (let i = 0; i < lugs; i++) {
        const a = (i / lugs) * Math.PI * 2;
        ctx.save();
        ctx.rotate(a);
        ctx.fillRect(r - 4.2, -lugH / 2, lugW, lugH);
        ctx.restore();
      }

      // Tire sidewall
      ctx.fillStyle = '#181c20';
      ctx.beginPath();
      ctx.arc(0, 0, r - 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#323842';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Brake rotor disc + red caliper
      ctx.fillStyle = '#9ca3af';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(-r * 0.36, -r * 0.22, 6, r * 0.44);

      // User-selected Rim Finish & Rim Style
      const rimCol = custom.rimColor;
      ctx.strokeStyle = rimCol;
      ctx.fillStyle = rimCol;

      if (custom.rimStyle === 'alloy') {
        ctx.lineWidth = 4;
        for (let s = 0; s < 5; s++) {
          const a = (s / 5) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55);
          ctx.stroke();
        }
      } else if (custom.rimStyle === 'mesh') {
        ctx.lineWidth = 2;
        for (let s = 0; s < 10; s++) {
          const a = (s / 10) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a + 0.22) * r * 0.55, Math.sin(a + 0.22) * r * 0.55);
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a - 0.22) * r * 0.55, Math.sin(a - 0.22) * r * 0.55);
          ctx.stroke();
        }
      } else if (custom.rimStyle === 'offroad') {
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.52, 0, Math.PI * 2);
        ctx.stroke();
        for (let b = 0; b < 8; b++) {
          const a = (b / 8) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * r * 0.52, Math.sin(a) * r * 0.52, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
        for (let s = 0; s < 4; s++) {
          const a = (s / 4) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * r * 0.48, Math.sin(a) * r * 0.48);
          ctx.stroke();
        }
      } else {
        // Turbo aero fan disc
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.54, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2.2;
        for (let f = 0; f < 6; f++) {
          const a = (f / 6) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.34, a, a + 0.35);
          ctx.stroke();
        }
      }

      // Rim lip ring & center hubcap
      ctx.strokeStyle = rimCol;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#1f2937';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.08, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    };

    drawWheel(-halfWB, rearWY, rearWheelR);
    drawWheel(halfWB, frontWY, frontWheelR);
    ctx.restore();
  }

  private drawRivalAtv(ctx: CanvasRenderingContext2D, viewLeft: number, viewRight: number) {
    if (this.rivalX < viewLeft - 90 || this.rivalX > viewRight + 90) return;
    const gy = getTerrainHeight(this.rivalX, this.stage);
    const slope = Math.atan(getTerrainSlope(this.rivalX, this.stage));

    ctx.save();
    ctx.globalAlpha = 0.94;
    ctx.translate(this.rivalX, gy - 26);
    ctx.rotate(slope);

    // Contact shadow
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.beginPath();
    ctx.ellipse(0, 27, 42, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rival helmeted rider
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(-12, -26, 14, 15, 4);
    ctx.fill();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(-4, -34, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-1, -38, 8, 5);

    // Rival red/white sport ATV chassis
    ctx.fillStyle = '#dc2626';
    ctx.strokeStyle = '#0b111b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-40, 8);
    ctx.lineTo(34, 8);
    ctx.lineTo(42, -2);
    ctx.lineTo(24, -14);
    ctx.lineTo(-10, -10);
    ctx.lineTo(-32, -14);
    ctx.lineTo(-40, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // White racing accent
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-20, -4, 42, 5);

    // Two knobby rival wheels
    [-28, 28].forEach((wx) => {
      ctx.save();
      ctx.translate(wx, 12);
      ctx.rotate(this.rivalSpin);
      ctx.fillStyle = '#14171a';
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    });

    // Floating RIVAL badge
    ctx.rotate(-slope);
    ctx.fillStyle = 'rgba(220,38,38,0.92)';
    ctx.beginPath();
    ctx.roundRect(-24, -66, 48, 17, 4);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 9.5px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('RIVAL', 0, -57.5);
    ctx.restore();
  }

  private emitHud() {
    const tiltDeg = Math.round((Math.atan2(Math.sin(this.carAngle), Math.cos(this.carAngle)) * 180) / Math.PI);
    const speedKmh = Math.round(Math.abs(this.carVx) * 0.24);
    const rivalDistanceM = Math.max(0, Math.floor((this.rivalX - 60) / PX_PER_METER));
    const position: 1 | 2 = this.distanceM >= rivalDistanceM ? 1 : 2;
    const gear = this.lowGear ? 1 : Math.min(5, Math.max(1, Math.floor(speedKmh / 24) + 1));
    this.onHud({
      status: this.status,
      gameOverReason: this.gameOverReason,
      stage: this.stage,
      vehicle: this.vehicleId,
      custom: { ...this.getActiveCustom() },
      distanceM: this.distanceM,
      bestDistanceM: this.bestByStage[this.stage],
      coinsRun: this.coinsRun,
      flipsRun: this.flipsRun,
      cash: Math.round(this.cash),
      fuelRatio: Math.max(0, Math.min(1, this.fuel / Math.max(1, this.fuelMax))),
      nitroRatio: Math.max(0, Math.min(1, this.nitro / 100)),
      rpmRatio: this.rpmRatio,
      speedKmh,
      tiltDeg,
      airTime: this.airTime,
      lastPopup: this.lastPopup,
      upgrades: { ...this.upgrades },
      unlockedVehicles: [...this.unlockedVehicles],
      muted: this.muted,
      gasPressed: this.kbGas || this.touchGas,
      brakePressed: this.kbBrake || this.touchBrake,
      handbrakePressed: this.kbHandbrake || this.touchHandbrake,
      nitroPressed: (this.kbNitro || this.touchNitro) && this.nitro > 4,
      absEnabled: this.absEnabled,
      absActive: this.absActive,
      hillHoldActive: this.hillHoldActive,
      lowGear: this.lowGear,
      lightsOn: this.lightsOn || HILL_STAGES[this.stage].isNight,
      raceMode: this.raceMode,
      rivalDistanceM,
      position,
      gear,
      camZoomMode: this.camZoomMode,
    });
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.unbindEvents();
    this.audio.dispose();
  }
}
