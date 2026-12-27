import * as THREE from 'three';

const MAX_SKIDS = 240;
const MAX_DUST = 96;

interface DustParticle {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  active: boolean;
}

function createSoftPuffTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,0.82)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.42)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export class DrivingEffects {
  readonly group = new THREE.Group();
  private skidGeo: THREE.PlaneGeometry;
  private skidMat: THREE.MeshBasicMaterial;
  private skidMeshes: THREE.Mesh[] = [];
  private skidCursor = 0;

  private puffTex: THREE.CanvasTexture;
  private dustGeo: THREE.PlaneGeometry;
  private dustPool: DustParticle[] = [];
  private dustCursor = 0;
  private dustSpawnAcc = 0;
  private skidSpawnAcc = 0;

  constructor() {
    this.skidGeo = new THREE.PlaneGeometry(0.32, 1.05);
    this.skidGeo.rotateX(-Math.PI / 2);
    this.skidMat = new THREE.MeshBasicMaterial({
      color: 0x0d0f12,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    for (let i = 0; i < MAX_SKIDS; i++) {
      const m = new THREE.Mesh(this.skidGeo, this.skidMat);
      m.visible = false;
      m.position.y = 0.03;
      this.group.add(m);
      this.skidMeshes.push(m);
    }

    this.puffTex = createSoftPuffTexture();
    this.dustGeo = new THREE.PlaneGeometry(1.1, 1.1);
    for (let i = 0; i < MAX_DUST; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: this.puffTex,
        color: 0xd9d3c7,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.dustGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.dustPool.push({
        mesh,
        mat,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        maxAge: 0.65,
        active: false,
      });
    }
  }

  emitTireTracks(
    dt: number,
    carX: number,
    carZ: number,
    carYaw: number,
    rearAxleOffset: number,
    halfTrack: number,
    isSkidding: boolean,
    isOffroadDust: boolean,
    dustColorHex: string,
    speed: number,
  ) {
    const sinY = Math.sin(carYaw);
    const cosY = Math.cos(carYaw);
    const rearX = carX - sinY * rearAxleOffset;
    const rearZ = carZ - cosY * rearAxleOffset;

    if (isSkidding && Math.abs(speed) > 3.5) {
      this.skidSpawnAcc += dt * Math.abs(speed);
      if (this.skidSpawnAcc >= 0.72) {
        this.skidSpawnAcc = 0;
        for (const side of [-1, 1]) {
          const m = this.skidMeshes[this.skidCursor];
          this.skidCursor = (this.skidCursor + 1) % MAX_SKIDS;
          m.position.set(
            rearX + cosY * side * halfTrack,
            0.032,
            rearZ - sinY * side * halfTrack,
          );
          m.rotation.y = carYaw;
          m.visible = true;
        }
      }
    }

    if ((isSkidding || isOffroadDust) && Math.abs(speed) > 3) {
      this.dustSpawnAcc += dt;
      if (this.dustSpawnAcc >= (isSkidding ? 0.045 : 0.085)) {
        this.dustSpawnAcc = 0;
        for (const side of [-1, 1]) {
          const p = this.dustPool[this.dustCursor];
          this.dustCursor = (this.dustCursor + 1) % MAX_DUST;
          p.active = true;
          p.age = 0;
          p.maxAge = isSkidding ? 0.72 : 0.58;
          p.mesh.visible = true;
          p.mesh.position.set(
            rearX + cosY * side * halfTrack + (Math.random() - 0.5) * 0.25,
            0.28,
            rearZ - sinY * side * halfTrack + (Math.random() - 0.5) * 0.25,
          );
          p.mesh.scale.setScalar(isSkidding ? 0.55 : 0.45);
          p.vx = (Math.random() - 0.5) * 1.4 - sinY * 1.1;
          p.vy = 0.85 + Math.random() * 0.9;
          p.vz = (Math.random() - 0.5) * 1.4 - cosY * 1.1;
          p.mat.color.set(isSkidding ? '#e5e7eb' : dustColorHex);
          p.mat.opacity = isSkidding ? 0.42 : 0.36;
        }
      }
    }
  }

  update(dt: number, camera: THREE.Camera) {
    for (let i = 0; i < MAX_DUST; i++) {
      const p = this.dustPool[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      const t = p.age / p.maxAge;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.lookAt(camera.position);
      const scale = 0.55 + t * 1.85;
      p.mesh.scale.setScalar(scale);
      p.mat.opacity = (1 - t) * 0.38;
    }
  }

  clearSkids() {
    for (const m of this.skidMeshes) {
      m.visible = false;
    }
  }

  dispose() {
    this.skidGeo.dispose();
    this.skidMat.dispose();
    this.dustGeo.dispose();
    this.puffTex.dispose();
    this.dustPool.forEach((p) => p.mat.dispose());
  }
}
