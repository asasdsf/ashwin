import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type {
  BiomeConfig,
  BiomeId,
  CameraMode,
  GearMode,
  HudSnapshot,
  SignalState,
  TimeOfDay,
  TouchInputState,
  VehicleId,
} from './types';
import {
  BIOMES,
  LANDMARKS,
  PAINT_FINISHES,
  PARKING_BAYS,
  PLAYABLE_LIMIT,
  VEHICLE_SPECS,
  isPointOnRoad,
} from './worldData';
import { createContactShadowTexture, createSkyDomeTexture } from './textures';
import { buildVehicleRig, type VehicleRig } from './vehicles';
import { buildWorldEnvironment, sampleOuterLoop, type WorldBundle } from './environment';
import { DrivingEffects } from './effects';
import { DriveAudio } from './audio';
import { MISSIONS, type ActiveMissionState, type MissionDef, type Waypoint } from './missions';

const _targetCamPos = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3();
const _prevPos = new THREE.Vector3();

const CAMERA_ORDER: CameraMode[] = ['chase', 'overhead', 'bumper', 'orbit'];
const MANUAL_GEAR_SPEED_CAPS = [0, 9, 17, 25, 34, 46];
const TOP_SPEED_STORAGE_KEY = 'roammap_top_speed_kmh';
const CASH_STORAGE_KEY = 'roammap_cash_usd';
const DONE_MISSIONS_STORAGE_KEY = 'roammap_completed_missions';

export class DrivingGameEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private orbitControls: OrbitControls;
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private isSoftwareGl: boolean;
  private maxAnisotropy: number;
  private shadowTex: THREE.CanvasTexture;
  private envRT: THREE.WebGLRenderTarget;
  private effects = new DrivingEffects();
  private audio = new DriveAudio();

  private worldBundle: WorldBundle | null = null;
  private vehicleRig: VehicleRig | null = null;
  private overrideSkyTex: THREE.CanvasTexture | null = null;

  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private hudTimer = 0;
  private simTime = 0;
  private webglError: string | null = null;

  // Game settings state
  private started = false;
  private biome: BiomeId = 'coast';
  private timeOfDay: TimeOfDay = 'auto';
  private isNightActive = false;
  private vehicleId: VehicleId = 'sedan';
  private paintHex: string = PAINT_FINISHES[0].hex;
  private cameraMode: CameraMode = 'chase';
  private gearMode: GearMode = 'auto';
  private manualGear = 1;
  private signal: SignalState = 'off';
  private signalSawTurn = false;
  private headlights = false;
  private handbrake = false;
  private muted = false;

  // Blinker timer
  private blinkerElapsed = 0;
  private blinkerOn = false;

  // Dynamic vehicle kinematics
  private carX = 0;
  private carZ = 54;
  private carYaw = Math.PI;
  private speed = 0;
  private topSpeedKmh = 0;
  private steerAngle = 0;
  private wheelSpin = 0;
  private lateralVel = 0;
  private bodyRoll = 0;
  private bodyPitch = 0;
  private distanceMeters = 0;
  private conesHit = 0;
  private drifting = false;
  private cameraSnapped = false;
  private introAngle = 0.55;

  // GTA-style Mission state & 3D markers
  private cash = 0;
  private completedMissionIds: string[] = [];
  private activeMissionDef: MissionDef | null = null;
  private activeMissionState: ActiveMissionState | null = null;
  private missionStepIdx = 0;
  private missionStartCones = 0;
  private missionDriftScore = 0;
  private beaconGroup: THREE.Group;
  private beaconRing: THREE.Mesh;
  private beaconBeam: THREE.Mesh;
  private beaconDiamond: THREE.Mesh;
  private beaconBeamMat: THREE.MeshBasicMaterial;
  private beaconSolidMat: THREE.MeshStandardMaterial;
  private gpsArrowGroup: THREE.Group;

  // Input states
  private keys = new Set<string>();
  private touch: TouchInputState = { steer: 0, throttle: 0, brake: 0, handbrake: false };

  constructor(container: HTMLElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;

    try {
      const saved = Number(localStorage.getItem(TOP_SPEED_STORAGE_KEY) || 0);
      if (Number.isFinite(saved) && saved > 0) this.topSpeedKmh = Math.round(saved);
      const savedCash = Number(localStorage.getItem(CASH_STORAGE_KEY) || 0);
      if (Number.isFinite(savedCash) && savedCash > 0) this.cash = Math.round(savedCash);
      const savedDone = JSON.parse(localStorage.getItem(DONE_MISSIONS_STORAGE_KEY) || '[]');
      if (Array.isArray(savedDone)) this.completedMissionIds = savedDone.filter((x) => typeof x === 'string');
    } catch {
      // ignore storage failure
    }

    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();

    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';

    this.scene = new THREE.Scene();
    this.scene.add(this.effects.group);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(52, width / height, 0.5, 920);
    this.camera.position.set(8, 4.2, 62);

    this.orbitControls = new OrbitControls(this.camera, this.renderer.domElement);
    this.orbitControls.enableDamping = !this.isSoftwareGl;
    this.orbitControls.dampingFactor = 0.08;
    this.orbitControls.maxPolarAngle = Math.PI * 0.48;
    this.orbitControls.minDistance = 5;
    this.orbitControls.maxDistance = 68;
    this.orbitControls.enabled = false;

    this.hemiLight = new THREE.HemisphereLight(0xb2e1f7, 0xd4b483, 1.05);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffdfa8, 2.25);
    this.sunLight.position.set(110, 88, 70);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    const d = 58;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 260;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x92d2f0, 0.6);
    this.rimLight.position.set(-80, 48, -90);
    this.scene.add(this.rimLight);

    this.shadowTex = createContactShadowTexture();

    // 3D GTA-style Objective Beacon (light pillar + ground ring + floating diamond)
    this.beaconGroup = new THREE.Group();
    this.beaconBeamMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.beaconSolidMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    const beamGeo = new THREE.CylinderGeometry(3.2, 3.2, 36, 20, 1, true);
    this.beaconBeam = new THREE.Mesh(beamGeo, this.beaconBeamMat);
    this.beaconBeam.position.y = 18;
    const ringGeo = new THREE.RingGeometry(2.8, 3.8, 28);
    ringGeo.rotateX(-Math.PI / 2);
    this.beaconRing = new THREE.Mesh(ringGeo, this.beaconSolidMat);
    this.beaconRing.position.y = 0.14;
    const diamondGeo = new THREE.OctahedronGeometry(1.1, 0);
    this.beaconDiamond = new THREE.Mesh(diamondGeo, this.beaconSolidMat);
    this.beaconDiamond.position.y = 6.2;
    this.beaconGroup.add(this.beaconBeam, this.beaconRing, this.beaconDiamond);
    this.beaconGroup.visible = false;
    this.scene.add(this.beaconGroup);

    // 3D Roof GPS Arrow pointing straight to the current objective
    this.gpsArrowGroup = new THREE.Group();
    const arrowMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.25,
      roughness: 0.25,
    });
    const arrowCone = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.05, 4), arrowMat);
    arrowCone.rotation.x = Math.PI / 2;
    arrowCone.position.z = 0.52;
    const arrowTail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.65), arrowMat);
    arrowTail.position.z = -0.15;
    this.gpsArrowGroup.add(arrowCone, arrowTail);
    this.gpsArrowGroup.visible = false;
    this.scene.add(this.gpsArrowGroup);

    this.loadBiome(this.biome);
    this.loadVehicle(this.vehicleId);
    this.applyLighting();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.emitHud();

    this.lastTime = performance.now();
    this.tick();
  }

  private bindEvents() {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);
    this.renderer.domElement.addEventListener('pointerdown', this.handleFirstGesture);
  }

  private unbindEvents() {
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
    this.renderer.domElement.removeEventListener('pointerdown', this.handleFirstGesture);
  }

  private handleFirstGesture = () => {
    this.audio.unlock();
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.webglError = 'WebGL graphics context was interrupted. Attempting recovery...';
    this.emitHud();
  };

  private handleContextRestored = () => {
    this.webglError = null;
    this.emitHud();
  };

  private handleResize = () => {
    if (this.disposed) return;
    const w = Math.max(this.container.clientWidth, 1);
    const h = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleBlur = () => {
    this.keys.clear();
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    this.audio.unlock();
    const code = e.code;

    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }

    // Pressing any driving key automatically dismisses the intro showcase orbit
    if (
      !this.started &&
      ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Enter'].includes(code)
    ) {
      this.startDriving();
    }

    const isRepeat = e.repeat;
    this.keys.add(code);
    if (isRepeat) return;

    if (code === 'Space') {
      this.handbrake = true;
      this.emitHud();
    } else if (code === 'KeyC') {
      this.cycleCamera();
    } else if (code === 'KeyQ') {
      this.toggleSignal('left');
    } else if (code === 'KeyE') {
      this.toggleSignal('right');
    } else if (code === 'KeyH') {
      this.toggleSignal('hazard');
    } else if (code === 'KeyL') {
      this.toggleHeadlights();
    } else if (code === 'KeyF') {
      this.honkHorn();
    } else if (code === 'KeyR') {
      this.resetToLandmark('start');
    } else if (code === 'BracketRight' || code === 'KeyZ') {
      this.shiftGear(1);
    } else if (code === 'BracketLeft' || code === 'KeyX') {
      this.shiftGear(-1);
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
    if (e.code === 'Space') {
      this.handbrake = false;
      this.emitHud();
    }
  };

  private getEffectiveBiomeConfig(): BiomeConfig {
    const base = BIOMES[this.biome];
    if (this.timeOfDay === 'auto') return base;
    if (this.timeOfDay === 'day') {
      return {
        ...base,
        isNight: false,
        skyTop: '#2463a1',
        skyMid: '#7cb7d4',
        skyHorizon: '#e8eef5',
        fogColor: '#d7e4ef',
        hemiSky: '#c7e3f7',
        hemiIntensity: 1.08,
        sunColor: '#fff4dc',
        sunIntensity: 2.25,
        rimColor: '#9ad0f0',
        rimIntensity: 0.58,
        exposure: 1.06,
      };
    }
    if (this.timeOfDay === 'sunset') {
      return {
        ...base,
        isNight: false,
        skyTop: '#2c3e73',
        skyMid: '#c46f68',
        skyHorizon: '#f8be82',
        fogColor: '#e8b38a',
        hemiSky: '#e8b89a',
        hemiIntensity: 0.9,
        sunColor: '#ffa860',
        sunIntensity: 2.4,
        sunPos: [-120, 32, 65],
        rimColor: '#9e8ad4',
        rimIntensity: 0.65,
        exposure: 1.1,
      };
    }
    return {
      ...base,
      isNight: true,
      skyTop: '#060c18',
      skyMid: '#112038',
      skyHorizon: '#203659',
      fogColor: '#132238',
      hemiSky: '#3b649e',
      hemiIntensity: 0.85,
      sunColor: '#9abde8',
      sunIntensity: 0.95,
      rimColor: '#4c9ad6',
      rimIntensity: 0.72,
      exposure: 1.18,
    };
  }

  private applyLighting() {
    const cfg = this.getEffectiveBiomeConfig();
    this.isNightActive = cfg.isNight;

    this.scene.background = new THREE.Color(cfg.fogColor);
    this.scene.fog = new THREE.Fog(cfg.fogColor, cfg.fogNear, cfg.fogFar);

    this.hemiLight.color.set(cfg.hemiSky);
    this.hemiLight.groundColor.set(cfg.hemiGround);
    this.hemiLight.intensity = cfg.hemiIntensity;

    this.sunLight.color.set(cfg.sunColor);
    this.sunLight.intensity = cfg.sunIntensity;
    this.sunLight.position.set(
      this.carX + cfg.sunPos[0] * 0.55,
      cfg.sunPos[1],
      this.carZ + cfg.sunPos[2] * 0.55,
    );

    this.rimLight.color.set(cfg.rimColor);
    this.rimLight.intensity = cfg.rimIntensity;
    this.renderer.toneMappingExposure = cfg.exposure;

    if (cfg.isNight) {
      this.headlights = true;
    }

    if (this.worldBundle) {
      if (this.overrideSkyTex) {
        this.overrideSkyTex.dispose();
        this.overrideSkyTex = null;
      }
      const nextSky = createSkyDomeTexture(cfg);
      this.overrideSkyTex = nextSky;
      this.worldBundle.skyMat.map = nextSky;
      this.worldBundle.skyMat.needsUpdate = true;
      this.worldBundle.setNightVisuals(cfg.isNight);
    }
  }

  private loadBiome(biomeId: BiomeId) {
    this.biome = biomeId;
    const cfg = BIOMES[biomeId];

    if (this.worldBundle) {
      this.scene.remove(this.worldBundle.group);
      this.worldBundle.dispose();
      this.worldBundle = null;
    }
    this.effects.clearSkids();

    this.worldBundle = buildWorldEnvironment(cfg, this.maxAnisotropy, this.shadowTex);
    this.scene.add(this.worldBundle.group);
    this.conesHit = 0;
    this.applyLighting();
  }

  private loadVehicle(vehicleId: VehicleId) {
    this.vehicleId = vehicleId;
    if (this.vehicleRig) {
      this.scene.remove(this.vehicleRig.root);
      this.vehicleRig.dispose();
      this.vehicleRig = null;
    }
    const finish =
      PAINT_FINISHES.find((p) => p.hex === this.paintHex) || PAINT_FINISHES[0];

    this.vehicleRig = buildVehicleRig(
      vehicleId,
      finish,
      this.shadowTex,
      !this.isSoftwareGl,
    );
    this.vehicleRig.root.position.set(this.carX, 0, this.carZ);
    this.vehicleRig.root.rotation.y = this.carYaw;
    this.scene.add(this.vehicleRig.root);
    this.cameraSnapped = false;
  }

  // --- Public API ---
  startDriving() {
    this.audio.unlock();
    this.started = true;
    this.cameraSnapped = false;
    this.emitHud();
  }

  setBiome(biomeId: BiomeId) {
    if (biomeId === this.biome) return;
    this.loadBiome(biomeId);
    this.emitHud();
  }

  setTimeOfDay(tod: TimeOfDay) {
    this.timeOfDay = tod;
    this.applyLighting();
    this.emitHud();
  }

  setVehicle(vehicleId: VehicleId) {
    if (vehicleId === this.vehicleId) return;
    this.loadVehicle(vehicleId);
    this.speed *= 0.25;
    this.emitHud();
  }

  setPaint(hex: string) {
    this.paintHex = hex;
    const finish = PAINT_FINISHES.find((p) => p.hex === hex);
    if (this.vehicleRig && finish) {
      this.vehicleRig.paintMaterials.forEach((m) => {
        m.color.set(finish.hex);
        m.metalness = finish.metalness;
        m.roughness = finish.roughness;
        m.clearcoat = finish.clearcoat;
      });
    }
    this.emitHud();
  }

  setCameraMode(mode: CameraMode) {
    this.cameraMode = mode;
    this.orbitControls.enabled = mode === 'orbit';
    if (mode === 'orbit') {
      this.orbitControls.target.set(this.carX, 1.4, this.carZ);
    } else {
      this.cameraSnapped = false;
    }
    this.emitHud();
  }

  cycleCamera() {
    const idx = CAMERA_ORDER.indexOf(this.cameraMode);
    this.setCameraMode(CAMERA_ORDER[(idx + 1) % CAMERA_ORDER.length]);
  }

  toggleSignal(kind: Exclude<SignalState, 'off'>) {
    this.signal = this.signal === kind ? 'off' : kind;
    this.signalSawTurn = false;
    this.blinkerElapsed = 0;
    this.blinkerOn = this.signal !== 'off';
    if (this.blinkerOn) this.audio.playBlinkerClick(true);
    this.emitHud();
  }

  toggleHeadlights() {
    this.headlights = !this.headlights;
    this.emitHud();
  }

  setGearMode(mode: GearMode) {
    this.gearMode = mode;
    if (mode === 'manual') {
      this.manualGear = this.speed < -0.5 ? -1 : 1;
    }
    this.emitHud();
  }

  shiftGear(delta: number) {
    if (this.gearMode === 'auto') {
      this.gearMode = 'manual';
      this.manualGear = this.speed < -0.5 ? -1 : 1;
    }
    this.manualGear = Math.max(-1, Math.min(5, this.manualGear + delta));
    this.emitHud();
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    this.audio.setMuted(muted);
    this.emitHud();
  }

  honkHorn() {
    this.audio.playHorn();
    // Nearby AI traffic gently slows down when honked at!
    if (this.worldBundle) {
      for (const t of this.worldBundle.traffic) {
        if (Math.hypot(t.x - this.carX, t.z - this.carZ) < 28) {
          t.yieldTimer = 1.6;
        }
      }
    }
  }

  setTouchInput(partial: Partial<TouchInputState>) {
    this.audio.unlock();
    if (!this.started) this.startDriving();
    this.touch = { ...this.touch, ...partial };
  }

  resetToLandmark(landmarkId: string) {
    if (!this.started) this.started = true;
    const lm = LANDMARKS.find((l) => l.id === landmarkId) || LANDMARKS[0];
    this.carX = lm.x;
    this.carZ = lm.z;
    this.carYaw = lm.yaw;
    this.speed = 0;
    this.lateralVel = 0;
    this.steerAngle = 0;
    this.bodyRoll = 0;
    this.bodyPitch = 0;
    this.cameraSnapped = false;
    this.effects.clearSkids();

    if (this.worldBundle && (landmarkId === 'practice' || landmarkId === 'start')) {
      for (const c of this.worldBundle.cones) {
        c.x = c.homeX;
        c.y = 0;
        c.z = c.homeZ;
        c.vx = 0;
        c.vy = 0;
        c.vz = 0;
        c.rx = 0;
        c.rz = 0;
        c.vrx = 0;
        c.vrz = 0;
        c.hit = false;
        c.mesh.position.set(c.x, c.y, c.z);
        c.mesh.rotation.set(0, 0, 0);
      }
    }
    this.emitHud();
  }

  startMission(missionId: string) {
    const def = MISSIONS.find((m) => m.id === missionId);
    if (!def) return;
    this.audio.unlock();
    if (!this.started) this.started = true;

    this.activeMissionDef = def;
    this.missionStepIdx = 0;
    this.missionDriftScore = 0;

    // Fresh cones when launching Cone Takedown
    if (def.kind === 'cones' && this.worldBundle) {
      for (const c of this.worldBundle.cones) {
        c.x = c.homeX;
        c.y = 0;
        c.z = c.homeZ;
        c.vx = 0; c.vy = 0; c.vz = 0;
        c.rx = 0; c.rz = 0; c.vrx = 0; c.vrz = 0;
        c.hit = false;
        c.mesh.position.set(c.x, c.y, c.z);
        c.mesh.rotation.set(0, 0, 0);
      }
    }
    this.missionStartCones = this.conesHit;

    // Optional atmospheric time shift (e.g. Night Run automatically sets Night!)
    if (def.recommendedTime) {
      this.timeOfDay = def.recommendedTime;
      this.applyLighting();
    }

    const firstWp = def.waypoints[0] || null;
    this.activeMissionState = {
      id: def.id,
      title: def.title,
      kind: def.kind,
      objectiveText: this.getMissionObjectiveText(def, 0, 0),
      reward: def.reward,
      timeLeftSec: def.timeLimitSec,
      timeLimitSec: def.timeLimitSec,
      progress: 0,
      target: def.targetCount,
      currentWaypoint: firstWp,
      status: 'active',
    };

    this.updateBeaconVisual(firstWp);
    this.audio.playCheckpointPing();
    this.emitHud();
  }

  startNextMission() {
    const next =
      MISSIONS.find((m) => !this.completedMissionIds.includes(m.id)) ||
      MISSIONS[(MISSIONS.findIndex((m) => m.id === this.activeMissionDef?.id) + 1) % MISSIONS.length];
    this.startMission(next.id);
  }

  cancelMission() {
    this.activeMissionDef = null;
    this.activeMissionState = null;
    this.beaconGroup.visible = false;
    this.gpsArrowGroup.visible = false;
    this.emitHud();
  }

  private getMissionObjectiveText(def: MissionDef, stepIdx: number, progress: number): string {
    if (def.kind === 'checkpoints') {
      const wp = def.waypoints[stepIdx];
      return `Reach ${wp?.label ?? 'Checkpoint'} (${stepIdx + 1}/${def.targetCount})`;
    }
    if (def.kind === 'delivery') {
      return stepIdx === 0 ? 'Pick up VIP at West Avenue' : 'Deliver VIP to Drift Plaza';
    }
    if (def.kind === 'parking') {
      return 'Park cleanly inside Bay P2 (full stop)';
    }
    if (def.kind === 'cones') {
      return `Knock down traffic cones (${progress}/${def.targetCount})`;
    }
    return `Drift with Spacebar (${Math.round(progress)}/${def.targetCount} pts)`;
  }

  private updateBeaconVisual(wp: Waypoint | null) {
    if (!wp) {
      this.beaconGroup.visible = false;
      this.gpsArrowGroup.visible = false;
      return;
    }
    this.beaconGroup.position.set(wp.x, 0, wp.z);
    const scale = Math.max(0.75, wp.radius / 3.4);
    this.beaconBeam.scale.set(scale * 0.45, 1, scale * 0.45);
    this.beaconRing.scale.set(scale * 0.48, scale * 0.48, 1);
    this.beaconBeamMat.color.set(wp.color);
    this.beaconSolidMat.color.set(wp.color);
    this.beaconSolidMat.emissive.set(wp.color);
    this.beaconGroup.visible = true;
    this.gpsArrowGroup.visible = true;
  }

  private completeMission() {
    const def = this.activeMissionDef;
    const st = this.activeMissionState;
    if (!def || !st || st.status !== 'active') return;
    st.status = 'passed';
    st.progress = st.target;
    st.currentWaypoint = null;
    st.objectiveText = `Earned +$${def.reward.toLocaleString()}`;
    this.cash += def.reward;
    if (!this.completedMissionIds.includes(def.id)) {
      this.completedMissionIds = [...this.completedMissionIds, def.id];
    }
    try {
      localStorage.setItem(CASH_STORAGE_KEY, String(this.cash));
      localStorage.setItem(DONE_MISSIONS_STORAGE_KEY, JSON.stringify(this.completedMissionIds));
    } catch {
      // ignore
    }
    this.beaconGroup.visible = false;
    this.gpsArrowGroup.visible = false;
    this.audio.playMissionComplete();
    this.emitHud();
  }

  private failMission(reason: string) {
    const st = this.activeMissionState;
    if (!st || st.status !== 'active') return;
    st.status = 'failed';
    st.failReason = reason;
    st.objectiveText = reason;
    st.currentWaypoint = null;
    this.beaconGroup.visible = false;
    this.gpsArrowGroup.visible = false;
    this.audio.playMissionFail();
    this.emitHud();
  }

  private stepMission(dt: number, isSkidding: boolean) {
    const def = this.activeMissionDef;
    const st = this.activeMissionState;
    if (!def || !st || st.status !== 'active') return;

    st.timeLeftSec = Math.max(0, st.timeLeftSec - dt);
    if (st.timeLeftSec <= 0) {
      this.failMission('Time ran out');
      return;
    }

    const wp = st.currentWaypoint;
    if (wp) {
      // Animate floating beacon & diamond
      this.beaconDiamond.position.y = 5.8 + Math.sin(this.simTime * 3.8) * 0.65;
      this.beaconDiamond.rotation.y += dt * 2.2;
      this.beaconRing.rotation.z += dt * 1.1;

      // Update overhead GPS arrow pointing straight to active waypoint
      const hoverY = (this.vehicleRig?.spec.height ?? 1.5) + 2.15;
      this.gpsArrowGroup.position.set(this.carX, hoverY, this.carZ);
      const dx = wp.x - this.carX;
      const dz = wp.z - this.carZ;
      this.gpsArrowGroup.rotation.y = Math.atan2(dx, dz);
    }

    if (def.kind === 'checkpoints' || def.kind === 'delivery') {
      if (wp && Math.hypot(this.carX - wp.x, this.carZ - wp.z) <= wp.radius) {
        this.missionStepIdx += 1;
        st.progress = this.missionStepIdx;
        if (this.missionStepIdx >= def.waypoints.length) {
          this.completeMission();
        } else {
          const nextWp = def.waypoints[this.missionStepIdx];
          st.currentWaypoint = nextWp;
          st.objectiveText = this.getMissionObjectiveText(def, this.missionStepIdx, st.progress);
          this.updateBeaconVisual(nextWp);
          this.audio.playCheckpointPing();
        }
      }
    } else if (def.kind === 'parking') {
      if (wp && Math.hypot(this.carX - wp.x, this.carZ - wp.z) <= wp.radius && Math.abs(this.speed) < 0.7) {
        this.completeMission();
      }
    } else if (def.kind === 'cones') {
      const knocked = Math.max(0, this.conesHit - this.missionStartCones);
      if (knocked !== st.progress) {
        st.progress = Math.min(def.targetCount, knocked);
        st.objectiveText = this.getMissionObjectiveText(def, 0, st.progress);
        this.audio.playCheckpointPing();
      }
      if (knocked >= def.targetCount) {
        this.completeMission();
      }
    } else if (def.kind === 'drift') {
      if (isSkidding && Math.abs(this.speed) > 4.5) {
        this.missionDriftScore += dt * (95 + Math.abs(this.speed) * 4.5);
        st.progress = Math.min(def.targetCount, Math.round(this.missionDriftScore));
        st.objectiveText = this.getMissionObjectiveText(def, 0, st.progress);
      }
      if (this.missionDriftScore >= def.targetCount) {
        this.completeMission();
      }
    }
  }

  private tick = () => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.stepSimulation(dt);
    this.renderer.render(this.scene, this.camera);

    this.hudTimer += dt;
    if (this.hudTimer >= 0.055) {
      this.hudTimer = 0;
      this.emitHud();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private stepSimulation(dt: number) {
    const rig = this.vehicleRig;
    const world = this.worldBundle;
    if (!rig || !world) return;
    const spec = rig.spec;
    this.simTime += dt;

    // 1. Update traffic signals (10s cycle: 4s NS green, 1s amber, 4s EW green, 1s amber)
    const cycle = this.simTime % 10;
    for (const sig of world.signals) {
      if (sig.axis === 'ns') {
        sig.greenMat.emissiveIntensity = cycle < 4 ? 2.4 : 0;
        sig.amberMat.emissiveIntensity = cycle >= 4 && cycle < 5 ? 2.4 : 0;
        sig.redMat.emissiveIntensity = cycle >= 5 ? 2.4 : 0;
      } else {
        sig.redMat.emissiveIntensity = cycle < 5 ? 2.4 : 0;
        sig.greenMat.emissiveIntensity = cycle >= 5 && cycle < 9 ? 2.4 : 0;
        sig.amberMat.emissiveIntensity = cycle >= 9 ? 2.4 : 0;
      }
    }

    // 2. Update moving AI Traffic vehicles
    const loopPerimeter = 8 * (140 - 3.6);
    for (const t of world.traffic) {
      if (t.yieldTimer > 0) {
        t.yieldTimer = Math.max(0, t.yieldTimer - dt);
        t.speed = THREE.MathUtils.damp(t.speed, t.baseSpeed * 0.25, 4, dt);
      } else {
        t.speed = THREE.MathUtils.damp(t.speed, t.baseSpeed, 3, dt);
      }

      if (t.kind === 'loop') {
        t.progress = (t.progress + (t.speed / loopPerimeter) * dt) % 1;
        const p = sampleOuterLoop(t.progress, t.laneOffset);
        t.x = p.x;
        t.z = p.z;
        // Smooth yaw interpolation around corners
        let diff = p.yaw - t.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        t.yaw += diff * Math.min(1, dt * 6);
      } else {
        t.progress = (t.progress + t.speed * dt) % (Math.PI * 2);
        t.x = Math.cos(t.progress) * t.laneOffset;
        t.z = Math.sin(t.progress) * t.laneOffset;
        t.yaw = -t.progress;
      }

      t.rig.root.position.set(t.x, 0, t.z);
      t.rig.root.rotation.y = t.yaw;
      const wSpin = (t.speed * (t.kind === 'roundabout' ? t.laneOffset : 1)) / t.rig.spec.wheelRadius;
      for (const w of t.rig.wheelMeshes) {
        w.rotation.x += wSpin * dt;
      }
    }

    // 3. Player vehicle physics (idle gently while on title showcase)
    const kbThrottle = this.started && (this.keys.has('ArrowUp') || this.keys.has('KeyW')) ? 1 : 0;
    const kbBrake = this.started && (this.keys.has('ArrowDown') || this.keys.has('KeyS')) ? 1 : 0;
    const kbLeft = this.started && (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) ? 1 : 0;
    const kbRight = this.started && (this.keys.has('ArrowRight') || this.keys.has('KeyD')) ? 1 : 0;

    const throttle = Math.max(kbThrottle, this.touch.throttle);
    const brake = Math.max(kbBrake, this.touch.brake);
    const hb = this.handbrake || this.touch.handbrake;
    const steerInput = THREE.MathUtils.clamp(kbRight - kbLeft + this.touch.steer, -1, 1);

    const speedFactor = THREE.MathUtils.clamp(1 - Math.abs(this.speed) / (spec.maxSpeed * 2.15), 0.48, 1);
    const targetSteer = -steerInput * spec.maxSteer * speedFactor;
    this.steerAngle = THREE.MathUtils.damp(this.steerAngle, targetSteer, 10, dt);

    // Auto-cancel left/right blinker after completing a turn
    if (this.signal === 'left' && Math.abs(this.speed) > 2) {
      if (steerInput < -0.5) this.signalSawTurn = true;
      else if (this.signalSawTurn && Math.abs(steerInput) < 0.12) {
        this.signal = 'off';
        this.signalSawTurn = false;
      }
    } else if (this.signal === 'right' && Math.abs(this.speed) > 2) {
      if (steerInput > 0.5) this.signalSawTurn = true;
      else if (this.signalSawTurn && Math.abs(steerInput) < 0.12) {
        this.signal = 'off';
        this.signalSawTurn = false;
      }
    }

    const onRoad = isPointOnRoad(this.carX, this.carZ, 0.8);
    const surfaceGrip = onRoad ? 1.0 : 0.6;
    const surfaceDrag = onRoad ? 0.4 : 1.9;

    const prevSpeed = this.speed;
    let accelCmd = 0;

    if (this.gearMode === 'manual') {
      const cap =
        this.manualGear === -1
          ? spec.reverseSpeed
          : this.manualGear === 0
            ? 0
            : Math.min(spec.maxSpeed, MANUAL_GEAR_SPEED_CAPS[this.manualGear]);
      if (this.manualGear === -1) {
        accelCmd = -throttle * spec.accel * 0.72 + brake * spec.brakeForce;
        if (this.speed < -cap) this.speed = THREE.MathUtils.damp(this.speed, -cap, 5, dt);
      } else if (this.manualGear === 0) {
        accelCmd = 0;
      } else {
        accelCmd = throttle * spec.accel * (0.95 + this.manualGear * 0.04) - brake * spec.brakeForce;
        if (this.speed > cap) this.speed = THREE.MathUtils.damp(this.speed, cap, 5, dt);
      }
    } else {
      if (throttle > 0) {
        accelCmd = throttle * spec.accel * (this.speed < -0.5 ? 2.1 : 1.0);
      } else if (brake > 0) {
        if (this.speed > 0.6) accelCmd = -brake * spec.brakeForce;
        else accelCmd = -brake * spec.accel * 0.68;
      }
    }

    if (hb) {
      const hbDecel = 23;
      if (Math.abs(this.speed) <= hbDecel * dt) this.speed = 0;
      else this.speed -= Math.sign(this.speed) * hbDecel * dt;
    } else {
      this.speed += accelCmd * dt;
    }

    if (throttle === 0 && brake === 0 && !hb) {
      const drag = surfaceDrag * (1 + Math.abs(this.speed) * 0.14);
      if (Math.abs(this.speed) <= drag * dt) this.speed = 0;
      else this.speed -= Math.sign(this.speed) * drag * dt;
    } else if (!onRoad && Math.abs(this.speed) > spec.maxSpeed * 0.58) {
      this.speed = THREE.MathUtils.damp(this.speed, Math.sign(this.speed) * spec.maxSpeed * 0.58, 3.0, dt);
    }

    this.speed = THREE.MathUtils.clamp(this.speed, -spec.reverseSpeed, spec.maxSpeed);

    const speedKmh = Math.round(Math.abs(this.speed) * 3.6);
    if (speedKmh > this.topSpeedKmh) {
      this.topSpeedKmh = speedKmh;
      try {
        localStorage.setItem(TOP_SPEED_STORAGE_KEY, String(this.topSpeedKmh));
      } catch {
        // ignore
      }
    }

    const angularVel = (this.speed / spec.wheelbase) * Math.tan(this.steerAngle);
    const driftBoost = hb && Math.abs(this.speed) > 4 ? 1.52 : 1.0;
    this.carYaw += angularVel * driftBoost * dt;

    const sinY = Math.sin(this.carYaw);
    const cosY = Math.cos(this.carYaw);
    const centrifugal = this.speed * angularVel * driftBoost;
    const grip = hb ? 2.15 : spec.turnGrip * surfaceGrip;
    this.lateralVel = THREE.MathUtils.damp(this.lateralVel, -centrifugal * (hb ? 0.58 : 0.17), grip, dt);

    _prevPos.set(this.carX, 0, this.carZ);
    const vx = sinY * this.speed + cosY * this.lateralVel;
    const vz = cosY * this.speed - sinY * this.lateralVel;
    this.carX += vx * dt;
    this.carZ += vz * dt;

    // Outer world bounds
    if (this.carX > PLAYABLE_LIMIT) { this.carX = PLAYABLE_LIMIT; this.speed *= -0.25; }
    else if (this.carX < -PLAYABLE_LIMIT) { this.carX = -PLAYABLE_LIMIT; this.speed *= -0.25; }
    if (this.carZ > PLAYABLE_LIMIT) { this.carZ = PLAYABLE_LIMIT; this.speed *= -0.25; }
    else if (this.carZ < -PLAYABLE_LIMIT) { this.carZ = -PLAYABLE_LIMIT; this.speed *= -0.25; }

    // Static building & monument collisions
    const r = spec.collisionRadius;
    for (const col of world.colliders) {
      if (col.type === 'circle') {
        const dx = this.carX - col.x;
        const dz = this.carZ - col.z;
        const minDist = (col.radius ?? 2) + r;
        const dist = Math.hypot(dx, dz);
        if (dist < minDist && dist > 1e-4) {
          this.carX = col.x + (dx / dist) * minDist;
          this.carZ = col.z + (dz / dist) * minDist;
          this.speed *= 0.35;
        }
      } else {
        const hx = col.hx ?? 1;
        const hz = col.hz ?? 1;
        const closestX = THREE.MathUtils.clamp(this.carX, col.x - hx, col.x + hx);
        const closestZ = THREE.MathUtils.clamp(this.carZ, col.z - hz, col.z + hz);
        const dx = this.carX - closestX;
        const dz = this.carZ - closestZ;
        const distSq = dx * dx + dz * dz;
        if (distSq < r * r) {
          const dist = Math.sqrt(distSq);
          if (dist > 1e-4) {
            this.carX += (dx / dist) * (r - dist);
            this.carZ += (dz / dist) * (r - dist);
          } else {
            this.carX += r;
          }
          this.speed *= 0.25;
        }
      }
    }

    // Player vs AI traffic gentle bump collisions
    for (const t of world.traffic) {
      const dx = this.carX - t.x;
      const dz = this.carZ - t.z;
      const minD = r + t.radius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minD * minD && distSq > 1e-4) {
        const dist = Math.sqrt(distSq);
        const push = minD - dist;
        this.carX += (dx / dist) * push;
        this.carZ += (dz / dist) * push;
        this.speed *= 0.32;
        t.yieldTimer = 1.4;
      }
    }

    // Dynamic traffic cones
    for (const cone of world.cones) {
      const dx = cone.x - this.carX;
      const dz = cone.z - this.carZ;
      const minD = r + 0.38;
      if (dx * dx + dz * dz < minD * minD && Math.abs(this.speed) > 0.6) {
        const dist = Math.max(0.1, Math.hypot(dx, dz));
        const impulse = Math.max(4, Math.abs(this.speed) * 0.9);
        cone.vx += (dx / dist) * impulse + sinY * Math.abs(this.speed) * 0.35;
        cone.vz += (dz / dist) * impulse + cosY * Math.abs(this.speed) * 0.35;
        cone.vy = Math.max(cone.vy, 3.2 + Math.min(4, Math.abs(this.speed) * 0.14));
        cone.vrx = (Math.random() - 0.5) * 10;
        cone.vrz = (Math.random() - 0.5) * 10;
        if (!cone.hit) {
          cone.hit = true;
          this.conesHit += 1;
          this.audio.playConeBonk();
        }
      }
      if (cone.y > 0 || Math.hypot(cone.vx, cone.vz) > 0.05 || cone.vy !== 0) {
        cone.x += cone.vx * dt;
        cone.z += cone.vz * dt;
        cone.y += cone.vy * dt;
        cone.vy -= 14 * dt;
        if (cone.y < 0) {
          cone.y = 0;
          cone.vy *= -0.35;
          if (Math.abs(cone.vy) < 0.35) cone.vy = 0;
          cone.vx *= 0.72;
          cone.vz *= 0.72;
          cone.vrx *= 0.7;
          cone.vrz *= 0.7;
        }
        cone.rx += cone.vrx * dt;
        cone.rz += cone.vrz * dt;
        cone.mesh.position.set(cone.x, cone.y, cone.z);
        cone.mesh.rotation.set(cone.rx, 0, cone.rz);
      }
    }

    this.distanceMeters += Math.hypot(this.carX - _prevPos.x, this.carZ - _prevPos.z);

    // Suspension pitch & roll
    const longAccel = (this.speed - prevSpeed) / dt;
    const targetPitch = THREE.MathUtils.clamp(-longAccel * spec.bodyPitchFactor * 0.08, -0.06, 0.06);
    const targetRoll = THREE.MathUtils.clamp(centrifugal * spec.bodyRollFactor * 0.085, -0.09, 0.09);
    this.bodyPitch = THREE.MathUtils.damp(this.bodyPitch, targetPitch, 8, dt);
    this.bodyRoll = THREE.MathUtils.damp(this.bodyRoll, targetRoll, 8, dt);

    rig.root.position.set(this.carX, 0, this.carZ);
    rig.root.rotation.y = this.carYaw;
    rig.bodyPivot.rotation.x = this.bodyPitch;
    rig.bodyPivot.rotation.z = this.bodyRoll;

    for (const pivot of rig.frontWheelPivots) pivot.rotation.y = this.steerAngle;
    this.wheelSpin += (this.speed / spec.wheelRadius) * dt;
    for (const wheel of rig.wheelMeshes) wheel.rotation.x = this.wheelSpin;

    // Skid marks & smoke / dust VFX
    const isSkidding =
      (hb && Math.abs(this.speed) > 4.2) ||
      (Math.abs(this.lateralVel) > 2.6 && Math.abs(this.speed) > 7.5);
    this.drifting = isSkidding;
    const isOffroadDust = !onRoad && Math.abs(this.speed) > 3.5;

    this.effects.emitTireTracks(
      dt,
      this.carX,
      this.carZ,
      this.carYaw,
      spec.wheelbase * 0.5,
      spec.width * 0.42,
      isSkidding,
      isOffroadDust,
      BIOMES[this.biome].dustColor,
      this.speed,
    );
    this.effects.update(dt, this.camera);

    // Step active GTA-style mission
    this.stepMission(dt, isSkidding);

    // Blinker relay animation
    if (this.signal !== 'off') {
      this.blinkerElapsed += dt;
      if (this.blinkerElapsed >= 0.44) {
        this.blinkerElapsed -= 0.44;
        this.blinkerOn = !this.blinkerOn;
        this.audio.playBlinkerClick(this.blinkerOn);
      }
    } else {
      this.blinkerOn = false;
    }

    const leftActive = (this.signal === 'left' || this.signal === 'hazard') && this.blinkerOn;
    const rightActive = (this.signal === 'right' || this.signal === 'hazard') && this.blinkerOn;
    rig.leftSignalMat.emissiveIntensity = leftActive ? 2.5 : 0.0;
    rig.rightSignalMat.emissiveIntensity = rightActive ? 2.5 : 0.0;

    const isBraking = (brake > 0 && this.speed > 0.25) || hb;
    const isReversing = this.speed < -0.25 || (this.gearMode === 'manual' && this.manualGear === -1);
    rig.brakeMat.emissiveIntensity = isBraking ? 2.8 : this.headlights ? 0.72 : 0.18;
    rig.reverseMat.emissiveIntensity = isReversing ? 2.0 : 0.0;
    rig.headlightMat.emissiveIntensity = this.headlights ? 2.6 : 0.3;
    rig.headlightBeams.visible = this.headlights;
    for (const sl of rig.spotLights) {
      sl.intensity = this.headlights ? 46 : 0;
    }

    // Gentle cloud drift
    world.clouds.children.forEach((c, idx) => {
      c.position.x += (1.1 + (idx % 3) * 0.55) * dt;
      if (c.position.x > 290) c.position.x = -290;
    });

    // Dynamic shadow frustum tracks the player vehicle
    const cfg = this.getEffectiveBiomeConfig();
    this.sunLight.position.set(
      this.carX + cfg.sunPos[0] * 0.55,
      cfg.sunPos[1],
      this.carZ + cfg.sunPos[2] * 0.55,
    );
    this.sunLight.target.position.set(this.carX, 0, this.carZ);

    // Camera choreography (cinema showcase orbit before Start!)
    this.updateCamera(dt, spec, sinY, cosY);

    // Audio
    const speedRatio = Math.abs(this.speed) / spec.maxSpeed;
    const rpmRatio = this.getRpmRatio();
    const slipRatio = Math.min(1, Math.abs(this.lateralVel) / 6 + (isSkidding ? 0.58 : 0));
    this.audio.update(this.started ? speedRatio : 0.08, this.started ? rpmRatio : 0.14, this.started ? slipRatio : 0, this.vehicleId === 'bus');
  }

  private getRpmRatio(): number {
    const absSpd = Math.abs(this.speed);
    if (this.gearMode === 'manual') {
      if (this.manualGear === 0) return 0.12;
      const cap =
        this.manualGear === -1
          ? VEHICLE_SPECS[this.vehicleId].reverseSpeed
          : MANUAL_GEAR_SPEED_CAPS[this.manualGear];
      return THREE.MathUtils.clamp(0.15 + (absSpd / Math.max(1, cap)) * 0.85, 0.15, 1);
    }
    const cycle = (absSpd % 7.8) / 7.8;
    return absSpd < 0.4 ? 0.12 : THREE.MathUtils.clamp(0.28 + cycle * 0.65, 0.12, 1);
  }

  private getGearLabel(): string {
    if (this.handbrake && Math.abs(this.speed) < 0.5) return 'P';
    if (this.gearMode === 'manual') {
      if (this.manualGear === -1) return 'R';
      if (this.manualGear === 0) return 'N';
      return `${this.manualGear}`;
    }
    if (this.speed < -0.3) return 'R';
    if (Math.abs(this.speed) < 0.25) return 'D';
    const dGear = Math.min(5, Math.max(1, Math.ceil(Math.abs(this.speed) / 7.8)));
    return `D${dGear}`;
  }

  private isParkedInBay(): boolean {
    if (Math.abs(this.speed) > 1.2) return false;
    for (const bay of PARKING_BAYS) {
      if (
        Math.abs(this.carX - bay.x) < bay.width * 0.65 &&
        Math.abs(this.carZ - bay.z) < bay.length * 0.55
      ) {
        return true;
      }
    }
    return false;
  }

  private updateCamera(
    dt: number,
    spec: VehicleRig['spec'],
    sinY: number,
    cosY: number,
  ) {
    // Elegant cinematic showroom orbit before the user starts driving
    if (!this.started) {
      this.introAngle += dt * 0.22;
      const dist = Math.max(9.5, spec.chaseDistance * 0.96);
      this.camera.position.set(
        this.carX + Math.sin(this.introAngle) * dist,
        spec.chaseHeight * 0.72 + 1.2,
        this.carZ + Math.cos(this.introAngle) * dist,
      );
      this.camera.lookAt(this.carX, 1.15, this.carZ);
      return;
    }

    if (this.cameraMode === 'orbit') {
      this.orbitControls.target.set(
        THREE.MathUtils.damp(this.orbitControls.target.x, this.carX, 8, dt),
        1.4,
        THREE.MathUtils.damp(this.orbitControls.target.z, this.carZ, 8, dt),
      );
      this.orbitControls.update();
      return;
    }

    const speedRatio = Math.min(1, Math.abs(this.speed) / spec.maxSpeed);

    if (this.cameraMode === 'chase') {
      const dist = spec.chaseDistance + speedRatio * 2.4;
      _targetCamPos.set(
        this.carX - sinY * dist,
        spec.chaseHeight + speedRatio * 0.75,
        this.carZ - cosY * dist,
      );
      _targetLookAt.set(this.carX + sinY * 5.2, 1.35, this.carZ + cosY * 5.2);
      const dampAmt = this.cameraSnapped ? 6.4 : 4.2;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _targetCamPos.x, dampAmt, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _targetCamPos.y, dampAmt, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _targetCamPos.z, dampAmt, dt);
      this.camera.lookAt(_targetLookAt);
      if (this.camera.position.distanceTo(_targetCamPos) < 1.5) this.cameraSnapped = true;
      const targetFov = 54 + speedRatio * 11;
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5, dt);
        this.camera.updateProjectionMatrix();
      }
    } else if (this.cameraMode === 'overhead') {
      const height = 46 + speedRatio * 14;
      _targetCamPos.set(this.carX, height, this.carZ + 20 + speedRatio * 6);
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _targetCamPos.x, 7.5, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _targetCamPos.y, 6.0, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _targetCamPos.z, 7.5, dt);
      this.camera.lookAt(this.carX, 0, this.carZ);
      if (Math.abs(this.camera.fov - 50) > 0.1) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 50, 5, dt);
        this.camera.updateProjectionMatrix();
      }
    } else if (this.cameraMode === 'bumper') {
      this.camera.position.set(
        this.carX + sinY * spec.bumperZ,
        spec.bumperY,
        this.carZ + cosY * spec.bumperZ,
      );
      this.camera.lookAt(this.carX + sinY * 26, 0.95, this.carZ + cosY * 26);
      const targetFov = 62 + speedRatio * 12;
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
        this.camera.updateProjectionMatrix();
      }
    }
  }

  private emitHud() {
    // Convert yaw (PI = North/-Z) into 0..359 compass degrees
    const compass = (((-this.carYaw * 180) / Math.PI + 180) % 360 + 360) % 360;
    this.onHudUpdate({
      started: this.started,
      speedKmh: Math.round(Math.abs(this.speed) * 3.6),
      topSpeedKmh: this.topSpeedKmh,
      gearLabel: this.getGearLabel(),
      gearMode: this.gearMode,
      rpmRatio: this.getRpmRatio(),
      signal: this.signal,
      blinkerOn: this.blinkerOn,
      handbrake: this.handbrake || this.touch.handbrake,
      headlights: this.headlights,
      onRoad: isPointOnRoad(this.carX, this.carZ, 0.8),
      drifting: this.drifting,
      x: this.carX,
      z: this.carZ,
      yaw: this.carYaw,
      headingDeg: Math.round(compass),
      steerAngle: this.steerAngle,
      cameraMode: this.cameraMode,
      biome: this.biome,
      timeOfDay: this.timeOfDay,
      isNightActive: this.isNightActive,
      vehicle: this.vehicleId,
      paintHex: this.paintHex,
      muted: this.muted,
      distanceKm: this.distanceMeters / 1000,
      conesHit: this.conesHit,
      inParkingBay: this.isParkedInBay(),
      trafficCount: this.worldBundle?.traffic.length ?? 0,
      cash: this.cash,
      completedMissionIds: this.completedMissionIds,
      activeMission: this.activeMissionState ? { ...this.activeMissionState } : null,
      webglError: this.webglError,
    });
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.unbindEvents();
    this.orbitControls.dispose();
    if (this.worldBundle) {
      this.worldBundle.dispose();
      this.worldBundle = null;
    }
    if (this.vehicleRig) {
      this.vehicleRig.dispose();
      this.vehicleRig = null;
    }
    if (this.overrideSkyTex) {
      this.overrideSkyTex.dispose();
      this.overrideSkyTex = null;
    }
    this.effects.dispose();
    this.beaconBeam.geometry.dispose();
    this.beaconRing.geometry.dispose();
    this.beaconDiamond.geometry.dispose();
    this.beaconBeamMat.dispose();
    this.beaconSolidMat.dispose();
    this.shadowTex.dispose();
    this.envRT.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
