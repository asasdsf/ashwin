import * as THREE from 'three';
import type { BiomeConfig, StaticCollider, VehicleId } from './types';
import {
  createBuildingFacadeTexture,
  createMapGroundTexture,
  createSkyDomeTexture,
} from './textures';
import {
  CITY_BLOCKS,
  CONE_POSITIONS,
  LOOP_HALF,
  PAINT_FINISHES,
  ROUNDABOUT_INNER_R,
  WORLD_SIZE,
} from './worldData';
import { buildVehicleRig, type VehicleRig } from './vehicles';

export interface DynamicCone {
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  rz: number;
  vrx: number;
  vrz: number;
  hit: boolean;
  homeX: number;
  homeZ: number;
}

export interface TrafficAgent {
  rig: VehicleRig;
  kind: 'loop' | 'roundabout';
  progress: number; // 0..1 around loop or angle in radians
  speed: number;
  baseSpeed: number;
  x: number;
  z: number;
  yaw: number;
  laneOffset: number;
  radius: number;
  yieldTimer: number;
}

export interface TrafficSignalLight {
  redMat: THREE.MeshStandardMaterial;
  amberMat: THREE.MeshStandardMaterial;
  greenMat: THREE.MeshStandardMaterial;
  axis: 'ns' | 'ew';
}

export interface WorldBundle {
  group: THREE.Group;
  colliders: StaticCollider[];
  cones: DynamicCone[];
  traffic: TrafficAgent[];
  signals: TrafficSignalLight[];
  clouds: THREE.Group;
  lampBulbMats: THREE.MeshStandardMaterial[];
  skyMat: THREE.MeshBasicMaterial;
  setNightVisuals: (isNight: boolean) => void;
  dispose: () => void;
}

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

// Evaluates point + tangent along the rounded outer scenic loop
export function sampleOuterLoop(tRaw: number, laneOffset: number): { x: number; z: number; yaw: number } {
  const t = ((tRaw % 1) + 1) % 1;
  const h = LOOP_HALF - laneOffset;
  const side = t * 4;
  const seg = Math.floor(side);
  const f = side - seg;

  if (seg === 0) {
    // North edge: (-h, -h) -> (+h, -h), facing +X (yaw = PI/2)
    return { x: -h + f * 2 * h, z: -h, yaw: Math.PI / 2 };
  } else if (seg === 1) {
    // East edge: (+h, -h) -> (+h, +h), facing +Z (yaw = 0)
    return { x: h, z: -h + f * 2 * h, yaw: 0 };
  } else if (seg === 2) {
    // South edge: (+h, +h) -> (-h, +h), facing -X (yaw = -PI/2)
    return { x: h - f * 2 * h, z: h, yaw: -Math.PI / 2 };
  }
  // West edge: (-h, +h) -> (-h, -h), facing -Z (yaw = PI)
  return { x: -h, z: h - f * 2 * h, yaw: Math.PI };
}

export function buildWorldEnvironment(
  biome: BiomeConfig,
  maxAnisotropy: number,
  shadowTex: THREE.Texture,
): WorldBundle {
  const group = new THREE.Group();
  const colliders: StaticCollider[] = [];
  const cones: DynamicCone[] = [];
  const traffic: TrafficAgent[] = [];
  const signals: TrafficSignalLight[] = [];
  const lampBulbMats: THREE.MeshStandardMaterial[] = [];
  const texturesToDispose: THREE.Texture[] = [];
  const rand = mulberry32(biome.id.charCodeAt(0) * 9973 + biome.id.charCodeAt(2) * 31);

  // 1. Sky dome gradient
  const skyTex = createSkyDomeTexture(biome);
  texturesToDispose.push(skyTex);
  const skyGeo = new THREE.SphereGeometry(580, 24, 16);
  const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  group.add(skyMesh);

  // 2. Extended outer ocean / terrain horizon plane
  const outerGeo = new THREE.PlaneGeometry(2400, 2400);
  outerGeo.rotateX(-Math.PI / 2);
  const outerColor = biome.hasWater ? biome.waterColor : biome.groundBase;
  const outerMat = new THREE.MeshStandardMaterial({
    color: outerColor,
    roughness: biome.hasWater ? 0.24 : 0.92,
    metalness: biome.hasWater ? 0.26 : 0.02,
  });
  const outerPlane = new THREE.Mesh(outerGeo, outerMat);
  outerPlane.position.y = -0.35;
  outerPlane.receiveShadow = true;
  group.add(outerPlane);

  // 3. Playable 2048x2048 high-res illustrated map plane
  const mapTex = createMapGroundTexture(biome, maxAnisotropy);
  texturesToDispose.push(mapTex);
  const groundGeo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshStandardMaterial({
    map: mapTex,
    roughness: biome.isNight ? 0.56 : 0.86,
    metalness: biome.isNight ? 0.18 : 0.02,
  });
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.position.y = 0;
  groundMesh.receiveShadow = true;
  group.add(groundMesh);

  // 4. Facade textures shared across buildings
  const facadeMats = biome.buildingPalette.map((hex, idx) => {
    const tex = createBuildingFacadeTexture(hex, biome.isNight, idx * 41 + 17);
    texturesToDispose.push(tex);
    return new THREE.MeshStandardMaterial({
      map: tex,
      roughness: biome.isNight ? 0.42 : 0.72,
      metalness: biome.isNight ? 0.28 : 0.05,
    });
  });
  const roofMats = biome.roofPalette.map(
    (hex) =>
      new THREE.MeshStandardMaterial({
        color: hex,
        roughness: 0.75,
        metalness: 0.08,
      }),
  );

  // 5. Buildings inside city blocks
  const treePositions: Array<{ x: number; z: number; scale: number; tint: number }> = [];

  for (const block of CITY_BLOCKS) {
    if (block.kind === 'buildings') {
      const subCols = 2;
      const subRows = 2;
      const cellW = (block.halfW * 2 - 8) / subCols;
      const cellD = (block.halfD * 2 - 8) / subRows;

      for (let r = 0; r < subRows; r++) {
        for (let c = 0; c < subCols; c++) {
          const bx = block.cx - (block.halfW - 4) + cellW * (c + 0.5);
          const bz = block.cz - (block.halfD - 4) + cellD * (r + 0.5);

          if (Math.hypot(bx, bz) < ROUNDABOUT_INNER_R + 28) {
            treePositions.push({ x: bx, z: bz, scale: 0.9 + rand() * 0.3, tint: rand() });
            continue;
          }

          const bw = cellW * (0.64 + rand() * 0.2);
          const bd = cellD * (0.64 + rand() * 0.2);
          const heightBase =
            biome.id === 'harbor'
              ? 16 + rand() * 26
              : biome.id === 'coast'
                ? 6 + rand() * 10
                : biome.id === 'alpine'
                  ? 7 + rand() * 9
                  : 5 + rand() * 7;

          const bGroup = new THREE.Group();
          const wallMat = facadeMats[Math.floor(rand() * facadeMats.length)];
          const roofMat = roofMats[Math.floor(rand() * roofMats.length)];

          const body = new THREE.Mesh(new THREE.BoxGeometry(bw, heightBase, bd), wallMat);
          body.position.y = heightBase / 2;
          body.castShadow = true;
          body.receiveShadow = true;
          bGroup.add(body);

          if (biome.id === 'alpine' || (biome.id === 'coast' && rand() > 0.32)) {
            const roofGeo = new THREE.ConeGeometry(Math.max(bw, bd) * 0.76, 3.8 + rand() * 1.6, 4);
            roofGeo.rotateY(Math.PI / 4);
            const roof = new THREE.Mesh(roofGeo, roofMat);
            roof.position.y = heightBase + 1.9;
            roof.scale.set(bw / Math.max(bw, bd), 1, bd / Math.max(bw, bd));
            roof.castShadow = true;
            bGroup.add(roof);
          } else {
            const cap = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.55, 0.72, bd + 0.55), roofMat);
            cap.position.y = heightBase + 0.36;
            cap.castShadow = true;
            bGroup.add(cap);

            if (heightBase > 10) {
              const hvac = new THREE.Mesh(
                new THREE.BoxGeometry(bw * 0.32, 1.35, bd * 0.32),
                roofMats[(Math.floor(rand() * roofMats.length) + 1) % roofMats.length],
              );
              hvac.position.set(
                (rand() - 0.5) * bw * 0.25,
                heightBase + 1.25,
                (rand() - 0.5) * bd * 0.25,
              );
              bGroup.add(hvac);
            }
          }

          bGroup.position.set(bx, 0, bz);
          group.add(bGroup);

          colliders.push({
            type: 'box',
            x: bx,
            z: bz,
            hx: bw / 2,
            hz: bd / 2,
          });
        }
      }
    } else if (block.kind === 'park') {
      const count = biome.id === 'canyon' ? 5 : 10;
      for (let i = 0; i < count; i++) {
        const tx = block.cx + (rand() - 0.5) * (block.halfW * 1.5);
        const tz = block.cz + (rand() - 0.5) * (block.halfD * 1.5);
        if (Math.hypot(tx, tz) < ROUNDABOUT_INNER_R + 24) continue;
        if (biome.id === 'alpine' && Math.hypot(tx - 106, tz + 36) < 19) continue;
        treePositions.push({ x: tx, z: tz, scale: 0.85 + rand() * 0.45, tint: rand() });
      }
    }
  }

  // Outer perimeter ring trees
  for (let i = 0; i < 68; i++) {
    const angle = (i / 68) * Math.PI * 2;
    const dist = 158 + rand() * 22;
    const tx = Math.cos(angle) * dist * (0.98 + rand() * 0.14);
    const tz = Math.sin(angle) * dist * (0.98 + rand() * 0.14);
    if (Math.abs(tx) < LOOP_HALF + 13 && Math.abs(tz) < LOOP_HALF + 13) continue;
    if (biome.id === 'harbor' && (Math.abs(tx) > 168 || Math.abs(tz) > 168)) continue;
    if (biome.id === 'coast' && (Math.abs(tx) > 168 || Math.abs(tz) > 168)) continue;
    treePositions.push({ x: tx, z: tz, scale: 0.9 + rand() * 0.5, tint: rand() });
  }

  // 6. Instanced trees / cacti / pines matching biome
  buildInstancedFlora(group, biome, treePositions);

  // 7. Central Roundabout Landmark Monument
  buildRoundaboutMonument(group, biome, colliders);

  // 8. Signature Biome Landmarks (lighthouse/sailboats, canyon gas station, alpine lodge, harbor cranes)
  buildPerimeterLandmarks(group, biome, rand);

  // 9. Traffic signal gantries at main grid intersections
  buildTrafficSignals(group, signals);

  // 10. Streetlamps along central avenues & roundabout
  const lampPostMat = new THREE.MeshStandardMaterial({
    color: biome.isNight ? 0x2f3b4a : 0x454e59,
    metalness: 0.65,
    roughness: 0.4,
  });
  const lampBulbMat = new THREE.MeshStandardMaterial({
    color: biome.isNight ? 0xffe6a8 : 0xe9eef2,
    emissive: biome.isNight ? 0xffcb66 : 0xffdf99,
    emissiveIntensity: biome.isNight ? 2.1 : 0.0,
    roughness: 0.2,
  });
  lampBulbMats.push(lampBulbMat);

  const lampCoords: Array<[number, number]> = [
    [-9.5, -48], [9.5, -48], [-9.5, -96], [9.5, -96],
    [-9.5, 48], [9.5, 48], [-9.5, 96], [9.5, 96],
    [-48, -9.5], [-48, 9.5], [-96, -9.5], [-96, 9.5],
    [48, -9.5], [48, 9.5], [96, -9.5], [96, 9.5],
    [22, 22], [-22, 22], [22, -22], [-22, -22],
  ];

  const poleGeo = new THREE.CylinderGeometry(0.11, 0.14, 6.2, 8);
  const armGeo = new THREE.BoxGeometry(1.1, 0.12, 0.12);
  const bulbGeo = new THREE.SphereGeometry(0.28, 10, 8);

  for (const [lx, lz] of lampCoords) {
    const lamp = new THREE.Group();
    const pole = new THREE.Mesh(poleGeo, lampPostMat);
    pole.position.y = 3.1;
    pole.castShadow = !biome.isNight;
    const arm = new THREE.Mesh(armGeo, lampPostMat);
    arm.position.set(0.45, 6.05, 0);
    const bulb = new THREE.Mesh(bulbGeo, lampBulbMat);
    bulb.position.set(0.95, 5.88, 0);
    lamp.add(pole, arm, bulb);
    lamp.position.set(lx, 0, lz);
    lamp.lookAt(0, 0, 0);
    group.add(lamp);
  }

  // 11. Dynamic knockable traffic cones
  const coneBodyMat = new THREE.MeshStandardMaterial({ color: 0xf05b24, roughness: 0.45 });
  const coneStripeMat = new THREE.MeshStandardMaterial({ color: 0xf5f5f5, roughness: 0.35 });
  const coneBaseMat = new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.85 });
  const coneGeo = new THREE.ConeGeometry(0.32, 0.86, 12);
  const stripeGeo = new THREE.CylinderGeometry(0.14, 0.21, 0.22, 12);
  const baseGeo = new THREE.BoxGeometry(0.68, 0.08, 0.68);

  for (const [cx, cz] of CONE_POSITIONS) {
    const cone = new THREE.Group();
    const base = new THREE.Mesh(baseGeo, coneBaseMat);
    base.position.y = 0.04;
    const body = new THREE.Mesh(coneGeo, coneBodyMat);
    body.position.y = 0.48;
    body.castShadow = true;
    const stripe = new THREE.Mesh(stripeGeo, coneStripeMat);
    stripe.position.y = 0.52;
    cone.add(base, body, stripe);
    cone.position.set(cx, 0, cz);
    group.add(cone);

    cones.push({
      mesh: cone,
      x: cx,
      y: 0,
      z: cz,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: 0,
      rz: 0,
      vrx: 0,
      vrz: 0,
      hit: false,
      homeX: cx,
      homeZ: cz,
    });
  }

  // 12. Moving AI Traffic vehicles (living city feel!)
  const trafficSpecs: Array<{
    vid: VehicleId;
    paintIdx: number;
    kind: 'loop' | 'roundabout';
    progress: number;
    speed: number;
    laneOffset: number;
  }> = [
    { vid: 'sedan', paintIdx: 1, kind: 'loop', progress: 0.08, speed: 12.5, laneOffset: 3.6 },
    { vid: 'van', paintIdx: 4, kind: 'loop', progress: 0.34, speed: 10.5, laneOffset: 3.6 },
    { vid: 'coupe', paintIdx: 2, kind: 'loop', progress: 0.58, speed: 14.5, laneOffset: 3.6 },
    { vid: 'bus', paintIdx: 3, kind: 'loop', progress: 0.82, speed: 8.8, laneOffset: 3.6 },
    { vid: 'sedan', paintIdx: 5, kind: 'roundabout', progress: 0.3, speed: 0.38, laneOffset: 20.5 },
    { vid: 'sedan', paintIdx: 0, kind: 'roundabout', progress: 3.4, speed: 0.38, laneOffset: 20.5 },
  ];

  for (const ts of trafficSpecs) {
    const finish = PAINT_FINISHES[ts.paintIdx % PAINT_FINISHES.length];
    const rig = buildVehicleRig(ts.vid, finish, shadowTex, false, true);
    let x = 0;
    let z = 0;
    let yaw = 0;
    if (ts.kind === 'loop') {
      const p = sampleOuterLoop(ts.progress, ts.laneOffset);
      x = p.x;
      z = p.z;
      yaw = p.yaw;
    } else {
      x = Math.cos(ts.progress) * ts.laneOffset;
      z = Math.sin(ts.progress) * ts.laneOffset;
      yaw = -ts.progress + Math.PI;
    }
    rig.root.position.set(x, 0, z);
    rig.root.rotation.y = yaw;
    group.add(rig.root);

    traffic.push({
      rig,
      kind: ts.kind,
      progress: ts.progress,
      speed: ts.speed,
      baseSpeed: ts.speed,
      x,
      z,
      yaw,
      laneOffset: ts.laneOffset,
      radius: rig.spec.collisionRadius,
      yieldTimer: 0,
    });
  }

  // 13. Drifting stylized clouds overhead
  const clouds = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({
    color: biome.isNight ? 0x263854 : 0xffffff,
    roughness: 0.95,
    metalness: 0,
    transparent: true,
    opacity: biome.isNight ? 0.3 : 0.8,
  });
  const puffGeo = new THREE.DodecahedronGeometry(9, 1);

  for (let i = 0; i < 16; i++) {
    const c = new THREE.Group();
    const puffs = 3 + Math.floor(rand() * 3);
    for (let p = 0; p < puffs; p++) {
      const m = new THREE.Mesh(puffGeo, cloudMat);
      m.position.set((p - 1.5) * 8, (rand() - 0.5) * 3, (rand() - 0.5) * 6);
      m.scale.set(1.2 + rand() * 0.5, 0.52 + rand() * 0.25, 0.9 + rand() * 0.4);
      c.add(m);
    }
    c.position.set((rand() - 0.5) * 520, 74 + rand() * 36, (rand() - 0.5) * 520);
    clouds.add(c);
  }
  group.add(clouds);

  const setNightVisuals = (isNight: boolean) => {
    lampBulbMats.forEach((m) => {
      m.emissiveIntensity = isNight ? 2.2 : 0.0;
    });
    traffic.forEach((t) => {
      t.rig.headlightMat.emissiveIntensity = isNight ? 2.6 : 0.3;
      t.rig.headlightBeams.visible = isNight;
      t.rig.brakeMat.emissiveIntensity = isNight ? 0.9 : 0.25;
    });
  };
  setNightVisuals(biome.isNight);

  const dispose = () => {
    traffic.forEach((t) => t.rig.dispose());
    group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh || (obj as THREE.InstancedMesh).isInstancedMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry.dispose();
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => m.dispose());
      }
    });
    texturesToDispose.forEach((t) => t.dispose());
  };

  return { group, colliders, cones, traffic, signals, clouds, lampBulbMats, skyMat, setNightVisuals, dispose };
}

function buildTrafficSignals(group: THREE.Group, signals: TrafficSignalLight[]) {
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x353c45, metalness: 0.7, roughness: 0.38 });
  const boxMat = new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.55 });

  const spots: Array<{ x: number; z: number; rotY: number; axis: 'ns' | 'ew' }> = [
    { x: -79, z: -7, rotY: Math.PI / 2, axis: 'ew' },
    { x: 79, z: 7, rotY: -Math.PI / 2, axis: 'ew' },
    { x: -7, z: -79, rotY: 0, axis: 'ns' },
    { x: 7, z: 79, rotY: Math.PI, axis: 'ns' },
  ];

  for (const s of spots) {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 5.8, 8), poleMat);
    pole.position.y = 2.9;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 0.14), poleMat);
    arm.position.set(1.5, 5.6, 0);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.35, 0.38), boxMat);
    head.position.set(2.9, 5.3, 0);

    const redMat = new THREE.MeshStandardMaterial({ color: 0x5c1919, emissive: 0xff2a2a, emissiveIntensity: 0 });
    const amberMat = new THREE.MeshStandardMaterial({ color: 0x5c4214, emissive: 0xffb324, emissiveIntensity: 0 });
    const greenMat = new THREE.MeshStandardMaterial({ color: 0x144d2a, emissive: 0x22e06e, emissiveIntensity: 0 });

    const lensGeo = new THREE.SphereGeometry(0.15, 8, 8);
    const rLens = new THREE.Mesh(lensGeo, redMat);
    rLens.position.set(2.9, 5.68, 0.16);
    const aLens = new THREE.Mesh(lensGeo, amberMat);
    aLens.position.set(2.9, 5.3, 0.16);
    const gLens = new THREE.Mesh(lensGeo, greenMat);
    gLens.position.set(2.9, 4.92, 0.16);

    g.add(pole, arm, head, rLens, aLens, gLens);
    g.position.set(s.x, 0, s.z);
    g.rotation.y = s.rotY;
    group.add(g);

    signals.push({ redMat, amberMat, greenMat, axis: s.axis });
  }
}

function buildInstancedFlora(
  group: THREE.Group,
  biome: BiomeConfig,
  positions: Array<{ x: number; z: number; scale: number; tint: number }>,
) {
  if (positions.length === 0) return;

  const dummy = new THREE.Object3D();
  const cA = new THREE.Color(biome.treeColorA);
  const cB = new THREE.Color(biome.treeColorB);
  const tmpColor = new THREE.Color();

  const trunkGeo =
    biome.id === 'canyon'
      ? new THREE.CylinderGeometry(0.45, 0.52, 4.6, 9)
      : new THREE.CylinderGeometry(0.28, 0.42, 3.2, 8);
  const trunkMat = new THREE.MeshStandardMaterial({
    color: biome.trunkColor,
    roughness: 0.92,
  });

  const canopyGeo =
    biome.id === 'alpine'
      ? new THREE.ConeGeometry(2.4, 6.2, 7)
      : biome.id === 'coast'
        ? new THREE.DodecahedronGeometry(2.3, 1)
        : biome.id === 'canyon'
          ? new THREE.CylinderGeometry(0.32, 0.34, 1.8, 8)
          : new THREE.IcosahedronGeometry(2.0, 1);

  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.85,
  });

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, positions.length);
  const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, positions.length);
  trunkInst.castShadow = true;
  canopyInst.castShadow = true;
  canopyInst.receiveShadow = true;

  positions.forEach((pos, idx) => {
    const s = pos.scale;
    const trunkY = biome.id === 'canyon' ? 2.3 * s : 1.6 * s;
    dummy.position.set(pos.x, trunkY, pos.z);
    dummy.rotation.set(0, pos.tint * Math.PI * 2, 0);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(idx, dummy.matrix);

    if (biome.id === 'canyon') {
      dummy.position.set(pos.x + 0.82 * s, 2.7 * s, pos.z);
      dummy.rotation.set(0, 0, -Math.PI / 10);
      dummy.scale.set(s, s, s);
    } else if (biome.id === 'alpine') {
      dummy.position.set(pos.x, 4.9 * s, pos.z);
      dummy.rotation.set(0, pos.tint * Math.PI * 2, 0);
      dummy.scale.set(s, s * 1.15, s);
    } else if (biome.id === 'coast') {
      dummy.position.set(pos.x, 3.8 * s, pos.z);
      dummy.rotation.set(0, pos.tint * Math.PI * 2, 0);
      dummy.scale.set(s * 1.2, s * 0.62, s * 1.2);
    } else {
      dummy.position.set(pos.x, 3.8 * s, pos.z);
      dummy.rotation.set(0, pos.tint * Math.PI * 2, 0);
      dummy.scale.set(s, s * 1.1, s);
    }
    dummy.updateMatrix();
    canopyInst.setMatrixAt(idx, dummy.matrix);
    tmpColor.copy(cA).lerp(cB, pos.tint);
    canopyInst.setColorAt(idx, tmpColor);
  });

  trunkInst.instanceMatrix.needsUpdate = true;
  canopyInst.instanceMatrix.needsUpdate = true;
  if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  canopyInst.computeBoundingSphere();

  group.add(trunkInst, canopyInst);
}

function buildRoundaboutMonument(
  group: THREE.Group,
  biome: BiomeConfig,
  colliders: StaticCollider[],
) {
  const island = new THREE.Group();

  const curbGeo = new THREE.CylinderGeometry(ROUNDABOUT_INNER_R - 0.3, ROUNDABOUT_INNER_R, 0.34, 32);
  const curbMat = new THREE.MeshStandardMaterial({ color: biome.sidewalkColor, roughness: 0.85 });
  const curb = new THREE.Mesh(curbGeo, curbMat);
  curb.position.y = 0.17;
  curb.receiveShadow = true;
  island.add(curb);

  if (biome.id === 'coast') {
    const basin = new THREE.Mesh(
      new THREE.CylinderGeometry(5.8, 5.4, 1.1, 24),
      new THREE.MeshStandardMaterial({ color: 0xeee8da, roughness: 0.6 }),
    );
    basin.position.y = 0.7;
    const water = new THREE.Mesh(
      new THREE.CylinderGeometry(5.0, 5.0, 0.2, 24),
      new THREE.MeshStandardMaterial({ color: 0x35b3c4, roughness: 0.14, metalness: 0.25 }),
    );
    water.position.y = 1.22;
    const spire = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.92, 5.4, 12),
      new THREE.MeshStandardMaterial({ color: 0xf4eee0, roughness: 0.45 }),
    );
    spire.position.y = 3.2;
    spire.castShadow = true;
    island.add(basin, water, spire);
  } else if (biome.id === 'canyon') {
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0xb65232, roughness: 0.92 });
    const left = new THREE.Mesh(new THREE.BoxGeometry(2.2, 7.2, 2.2), pillarMat);
    left.position.set(-2.8, 3.6, 0);
    left.castShadow = true;
    const right = new THREE.Mesh(new THREE.BoxGeometry(2.2, 7.2, 2.2), pillarMat);
    right.position.set(2.8, 3.6, 0);
    right.castShadow = true;
    const top = new THREE.Mesh(new THREE.BoxGeometry(8.2, 1.8, 2.4), pillarMat);
    top.position.set(0, 7.4, 0);
    top.castShadow = true;
    island.add(left, right, top);
  } else if (biome.id === 'alpine') {
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 8.2, 4.4),
      new THREE.MeshStandardMaterial({ color: 0xe6dfd0, roughness: 0.78 }),
    );
    base.position.y = 4.2;
    base.castShadow = true;
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(4.2, 4.5, 4),
      new THREE.MeshStandardMaterial({ color: 0x3f4e5c, roughness: 0.65 }),
    );
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 10.4;
    roof.castShadow = true;
    island.add(base, roof);
  } else {
    const tower = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 2.2, 12, 16),
      new THREE.MeshStandardMaterial({ color: 0xd5dce6, roughness: 0.55 }),
    );
    tower.position.y = 6.2;
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(1.5, 1.85, 2.6, 16),
      new THREE.MeshStandardMaterial({ color: 0xc93b32, roughness: 0.45 }),
    );
    band.position.y = 7.4;
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(1.25, 16, 12),
      new THREE.MeshStandardMaterial({
        color: 0xffdf8c,
        emissive: 0xffc84d,
        emissiveIntensity: 2.2,
      }),
    );
    beacon.position.y = 13.0;
    island.add(tower, band, beacon);
  }

  group.add(island);
  colliders.push({ type: 'circle', x: 0, z: 0, radius: ROUNDABOUT_INNER_R - 0.6 });
}

function buildPerimeterLandmarks(
  group: THREE.Group,
  biome: BiomeConfig,
  rand: () => number,
) {
  if (biome.id === 'alpine') {
    const rockMat = new THREE.MeshStandardMaterial({ color: biome.rockColor, roughness: 0.94 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf0f4f7, roughness: 0.8 });
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + rand() * 0.2;
      const dist = 245 + rand() * 55;
      const h = 50 + rand() * 46;
      const r = 34 + rand() * 18;
      const peak = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), rockMat);
      peak.position.set(Math.cos(a) * dist, h * 0.44, Math.sin(a) * dist);
      peak.rotation.y = rand() * Math.PI;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.38, h * 0.38, 7), snowMat);
      cap.position.set(peak.position.x, peak.position.y + h * 0.32, peak.position.z);
      cap.rotation.y = peak.rotation.y;
      group.add(peak, cap);
    }
  } else if (biome.id === 'canyon') {
    const mesaMat = new THREE.MeshStandardMaterial({ color: biome.rockColor, roughness: 0.95 });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + rand() * 0.15;
      const dist = 235 + rand() * 45;
      const h = 24 + rand() * 28;
      const rTop = 18 + rand() * 14;
      const rBot = rTop + 14 + rand() * 8;
      const mesa = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, 8), mesaMat);
      mesa.position.set(Math.cos(a) * dist, h * 0.45, Math.sin(a) * dist);
      mesa.rotation.y = rand() * Math.PI;
      group.add(mesa);
    }
    // Retro highway gas canopy on the west edge
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0xf4e8d4, roughness: 0.6 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xc94230, roughness: 0.5 });
    const roof = new THREE.Mesh(new THREE.BoxGeometry(14, 0.9, 22), canopyMat);
    roof.position.set(-164, 5.8, -10);
    const band = new THREE.Mesh(new THREE.BoxGeometry(14.3, 0.4, 22.3), trimMat);
    band.position.set(-164, 6.1, -10);
    const pGeo = new THREE.CylinderGeometry(0.32, 0.32, 5.8, 8);
    [[-169, -18], [-159, -18], [-169, -2], [-159, -2]].forEach(([px, pz]) => {
      const p = new THREE.Mesh(pGeo, canopyMat);
      p.position.set(px, 2.9, pz);
      group.add(p);
    });
    group.add(roof, band);
  } else if (biome.id === 'coast') {
    const rockMat = new THREE.MeshStandardMaterial({ color: biome.rockColor, roughness: 0.9 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const dist = 235 + rand() * 48;
      const isle = new THREE.Mesh(
        new THREE.CylinderGeometry(10 + rand() * 8, 22 + rand() * 10, 9 + rand() * 10, 7),
        rockMat,
      );
      isle.position.set(Math.cos(a) * dist, 3, Math.sin(a) * dist);
      group.add(isle);
    }

    // Coastal striped lighthouse landmark on NE rocky point
    const lh = new THREE.Group();
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f2ed, roughness: 0.55 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xc93b2e, roughness: 0.5 });
    for (let s = 0; s < 5; s++) {
      const rB = 3.2 - s * 0.36;
      const rT = 2.84 - s * 0.36;
      const seg = new THREE.Mesh(
        new THREE.CylinderGeometry(rT, rB, 3.8, 16),
        s % 2 === 0 ? whiteMat : redMat,
      );
      seg.position.y = 1.9 + s * 3.8;
      seg.castShadow = true;
      lh.add(seg);
    }
    const lantern = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 1.4, 2.2, 12),
      new THREE.MeshStandardMaterial({ color: 0xfff0b8, emissive: 0xffd166, emissiveIntensity: 1.5 }),
    );
    lantern.position.y = 20.1;
    const dome = new THREE.Mesh(new THREE.ConeGeometry(1.85, 2.2, 12), redMat);
    dome.position.y = 22.3;
    lh.add(lantern, dome);
    lh.position.set(174, 0, -174);
    group.add(lh);

    // Stylized sailboats drifting gently offshore
    const hullMat = new THREE.MeshStandardMaterial({ color: 0xf4f2ec, roughness: 0.45 });
    const sailMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, side: THREE.DoubleSide });
    for (let b = 0; b < 5; b++) {
      const angle = (b / 5) * Math.PI * 2 + 0.35;
      const dist = 208 + rand() * 30;
      const boat = new THREE.Group();
      const hull = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.2, 6.4), hullMat);
      hull.position.y = 0.2;
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 8.2, 6), hullMat);
      mast.position.y = 4.5;
      const sail = new THREE.Mesh(new THREE.ConeGeometry(2.2, 6.2, 3), sailMat);
      sail.position.set(0, 4.6, 1.0);
      sail.scale.set(0.15, 1, 1);
      boat.add(hull, mast, sail);
      boat.position.set(Math.cos(angle) * dist, -0.1, Math.sin(angle) * dist);
      boat.rotation.y = rand() * Math.PI * 2;
      group.add(boat);
    }
  } else {
    // Night Harbor shipping containers & illuminated gantry cranes
    const craneMat = new THREE.MeshStandardMaterial({ color: 0xe6842e, roughness: 0.52, metalness: 0.38 });
    const containerColors = [0x2e5b88, 0xb83a30, 0x2c7d65, 0xd49428];
    for (let i = 0; i < 4; i++) {
      const cx = -112 + i * 74;
      const cz = -172;
      const leg1 = new THREE.Mesh(new THREE.BoxGeometry(1.4, 24, 1.4), craneMat);
      leg1.position.set(cx - 4, 12, cz);
      const leg2 = new THREE.Mesh(new THREE.BoxGeometry(1.4, 24, 1.4), craneMat);
      leg2.position.set(cx + 4, 12, cz);
      const boom = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.8, 30), craneMat);
      boom.position.set(cx, 22, cz - 8);
      const warn = new THREE.Mesh(
        new THREE.SphereGeometry(0.45, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xff453a }),
      );
      warn.position.set(cx, 23.6, cz);
      group.add(leg1, leg2, boom, warn);

      // Stacked cargo containers beside dock
      const cMat = new THREE.MeshStandardMaterial({ color: containerColors[i], roughness: 0.72 });
      const stack1 = new THREE.Mesh(new THREE.BoxGeometry(12, 3.2, 4.2), cMat);
      stack1.position.set(cx + 16, 1.6, cz + 4);
      const stack2 = new THREE.Mesh(new THREE.BoxGeometry(12, 3.2, 4.2), cMat);
      stack2.position.set(cx + 16, 4.8, cz + 4);
      group.add(stack1, stack2);
    }
  }
}
