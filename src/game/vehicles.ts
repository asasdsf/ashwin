import * as THREE from 'three';
import type { PaintFinish, VehicleId, VehicleSpec } from './types';
import { VEHICLE_SPECS } from './worldData';

export interface VehicleRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  spec: VehicleSpec;
  paintMaterials: THREE.MeshPhysicalMaterial[];
  frontWheelPivots: THREE.Group[];
  wheelMeshes: THREE.Group[];
  headlightMat: THREE.MeshStandardMaterial;
  headlightBeams: THREE.Group;
  brakeMat: THREE.MeshStandardMaterial;
  reverseMat: THREE.MeshStandardMaterial;
  leftSignalMat: THREE.MeshStandardMaterial;
  rightSignalMat: THREE.MeshStandardMaterial;
  spotLights: THREE.SpotLight[];
  dispose: () => void;
}

function makeExtrudedProfile(
  points: Array<[number, number]>,
  width: number,
  bevel = 0.08,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.75,
    bevelSegments: 2,
  });
  // Center along Z (extrusion depth) and rotate so profile X maps to vehicle +Z (forward)
  geo.translate(0, 0, -width / 2);
  geo.rotateY(-Math.PI / 2);
  return geo;
}

function makeLicensePlateTexture(text: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 40;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f4f4f1';
  ctx.fillRect(0, 0, 128, 40);
  ctx.fillStyle = '#1e4ea8';
  ctx.fillRect(0, 0, 18, 40);
  ctx.strokeStyle = '#1e242c';
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, 125, 37);
  ctx.fillStyle = '#181c24';
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 72, 21);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeDestinationBoardTexture(line: string, dest: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 48;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#121210';
  ctx.fillRect(0, 0, 256, 48);
  ctx.fillStyle = '#ffbc2e';
  ctx.font = 'bold 26px monospace';
  ctx.textBaseline = 'middle';
  ctx.fillText(line, 12, 25);
  ctx.font = 'bold 19px sans-serif';
  ctx.fillText(dest, 62, 25);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createAlloyWheel(
  radius: number,
  width: number,
  tireMat: THREE.Material,
  rimMat: THREE.Material,
  caliperMat: THREE.Material,
  hubMat: THREE.Material,
  isHeavy: boolean,
): THREE.Group {
  const wheel = new THREE.Group();

  // Tire cylinder with slight bevel ring look
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 24);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  tire.receiveShadow = true;
  wheel.add(tire);

  // Inner brake rotor + subtle red caliper
  if (!isHeavy) {
    const caliper = new THREE.Mesh(new THREE.BoxGeometry(width * 0.55, radius * 0.42, radius * 0.28), caliperMat);
    caliper.position.set(0, 0, -radius * 0.38);
    wheel.add(caliper);
  }

  // Outer alloy dish rim
  const rimGeo = new THREE.CylinderGeometry(radius * 0.64, radius * 0.64, width + 0.015, 20);
  rimGeo.rotateZ(Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, rimMat);
  wheel.add(rim);

  // 5-spoke star alloy pattern so rotation reads crisp
  const spokeCount = isHeavy ? 6 : 5;
  const spokeGeo = new THREE.BoxGeometry(width + 0.036, radius * 0.58, radius * 0.13);
  for (let i = 0; i < spokeCount; i++) {
    const angle = (i / spokeCount) * Math.PI * 2;
    const spoke = new THREE.Mesh(spokeGeo, hubMat);
    spoke.position.set(0, Math.cos(angle) * radius * 0.31, Math.sin(angle) * radius * 0.31);
    spoke.rotation.x = -angle;
    wheel.add(spoke);
  }

  // Center lug cap
  const capGeo = new THREE.CylinderGeometry(radius * 0.18, radius * 0.18, width + 0.045, 12);
  capGeo.rotateZ(Math.PI / 2);
  wheel.add(new THREE.Mesh(capGeo, rimMat));

  return wheel;
}

export function buildVehicleRig(
  vehicleId: VehicleId,
  paintFinish: PaintFinish,
  shadowTex: THREE.Texture,
  enableSpotLights: boolean,
  isTraffic = false,
): VehicleRig {
  const spec = VEHICLE_SPECS[vehicleId];
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const extraTextures: THREE.Texture[] = [];

  // Grounded radial contact shadow
  const shadowGeo = new THREE.PlaneGeometry(spec.width * 1.62, spec.length * 1.36);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.position.y = 0.04;
  root.add(shadowMesh);

  // Showroom clearcoat automotive paint
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: paintFinish.hex,
    metalness: paintFinish.metalness,
    roughness: paintFinish.roughness,
    clearcoat: paintFinish.clearcoat,
    clearcoatRoughness: 0.08,
  });
  const paintMaterials = [bodyMat];

  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x1e2228,
    metalness: 0.18,
    roughness: 0.72,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe1e6ec,
    metalness: 0.92,
    roughness: 0.14,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x101c29,
    metalness: 0.78,
    roughness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x16191d,
    metalness: 0.04,
    roughness: 0.92,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xd0d7e0,
    metalness: 0.86,
    roughness: 0.2,
  });
  const caliperMat = new THREE.MeshStandardMaterial({
    color: 0xc92a2a,
    metalness: 0.45,
    roughness: 0.35,
  });
  const hubMat = new THREE.MeshStandardMaterial({
    color: 0x3b424d,
    metalness: 0.68,
    roughness: 0.32,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xf7f3e4,
    emissive: 0xffefc2,
    emissiveIntensity: 0.35,
    roughness: 0.15,
    metalness: 0.1,
  });
  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xff2424,
    emissiveIntensity: 0.2,
    roughness: 0.24,
  });
  const reverseMat = new THREE.MeshStandardMaterial({
    color: 0xe0e4e8,
    emissive: 0xffffff,
    emissiveIntensity: 0.0,
    roughness: 0.2,
  });
  const leftSignalMat = new THREE.MeshStandardMaterial({
    color: 0xb86a14,
    emissive: 0xff9f1a,
    emissiveIntensity: 0.0,
    roughness: 0.26,
  });
  const rightSignalMat = new THREE.MeshStandardMaterial({
    color: 0xb86a14,
    emissive: 0xff9f1a,
    emissiveIntensity: 0.0,
    roughness: 0.26,
  });

  const halfL = spec.length / 2;
  const halfW = spec.width / 2;
  const axleZ = spec.wheelbase / 2;
  const wheelY = spec.wheelRadius;
  const trackX = halfW - spec.wheelWidth * 0.42;

  // Build 4 rotating alloy wheels (front 2 steerable)
  const frontWheelPivots: THREE.Group[] = [];
  const wheelMeshes: THREE.Group[] = [];
  const wheelCoords: Array<[number, number, boolean]> = [
    [-trackX, axleZ, true],
    [trackX, axleZ, true],
    [-trackX, -axleZ, false],
    [trackX, -axleZ, false],
  ];

  for (const [wx, wz, isFront] of wheelCoords) {
    const pivot = new THREE.Group();
    pivot.position.set(wx, wheelY, wz);
    const wheel = createAlloyWheel(
      spec.wheelRadius,
      spec.wheelWidth,
      tireMat,
      rimMat,
      caliperMat,
      hubMat,
      vehicleId === 'bus',
    );
    pivot.add(wheel);
    root.add(pivot);
    wheelMeshes.push(wheel);
    if (isFront) frontWheelPivots.push(pivot);
  }

  const cY = wheelY + 0.04;
  let headlightY = cY + 0.36;
  let lightZFront = halfL + 0.02;
  let lightZRear = -halfL - 0.02;
  let signalX = halfW - 0.24;

  // Underbody floor pan
  const underbody = new THREE.Mesh(
    new THREE.BoxGeometry(spec.width * 0.88, 0.14, spec.length * 0.88),
    trimMat,
  );
  underbody.position.set(0, wheelY - 0.04, 0);
  bodyPivot.add(underbody);

  if (vehicleId === 'sedan') {
    // Sleek sculpted sedan side profile (+X in 2D shape becomes +Z forward!)
    const bodyGeo = makeExtrudedProfile(
      [
        [-2.18, 0.02],
        [2.16, 0.02],
        [2.22, 0.36],
        [2.05, 0.56],
        [1.06, 0.64],
        [0.44, 1.08],
        [-0.95, 1.08],
        [-1.62, 0.68],
        [-2.18, 0.62],
        [-2.24, 0.26],
      ],
      spec.width - 0.12,
      0.08,
    );
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = cY;
    body.castShadow = true;
    body.receiveShadow = true;
    bodyPivot.add(body);

    // Tapered glass greenhouse
    const glassGeo = makeExtrudedProfile(
      [
        [-1.52, 0.68],
        [0.98, 0.65],
        [0.4, 1.04],
        [-0.9, 1.04],
      ],
      spec.width * 0.84,
      0.04,
    );
    const glass = new THREE.Mesh(glassGeo, glassMat);
    glass.position.y = cY;
    bodyPivot.add(glass);

    // Front & rear lower valances + chrome grille
    const fValance = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.94, 0.16, 0.18), trimMat);
    fValance.position.set(0, cY + 0.08, halfL - 0.04);
    const rValance = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.94, 0.18, 0.18), trimMat);
    rValance.position.set(0, cY + 0.1, -halfL + 0.04);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.2, 0.08), chromeMat);
    grille.position.set(0, cY + 0.34, halfL - 0.02);
    const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 12), chromeMat);
    badge.rotation.x = Math.PI / 2;
    badge.position.set(0, cY + 0.36, halfL + 0.04);
    bodyPivot.add(fValance, rValance, grille, badge);

    // Side wing mirrors & door handles
    const mirrorGeo = new THREE.BoxGeometry(0.2, 0.11, 0.24);
    const mL = new THREE.Mesh(mirrorGeo, bodyMat);
    mL.position.set(halfW + 0.03, cY + 0.68, 0.66);
    const mR = new THREE.Mesh(mirrorGeo, bodyMat);
    mR.position.set(-halfW - 0.03, cY + 0.68, 0.66);
    bodyPivot.add(mL, mR);

    const handleGeo = new THREE.BoxGeometry(0.05, 0.04, 0.18);
    [-1, 1].forEach((side) => {
      const h1 = new THREE.Mesh(handleGeo, chromeMat);
      h1.position.set(side * (halfW - 0.01), cY + 0.56, 0.15);
      const h2 = new THREE.Mesh(handleGeo, chromeMat);
      h2.position.set(side * (halfW - 0.01), cY + 0.56, -0.78);
      bodyPivot.add(h1, h2);
    });

    // Shark-fin roof antenna
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.18, 4), trimMat);
    fin.position.set(0, cY + 1.18, -0.72);
    bodyPivot.add(fin);

    // Dual exhaust tips
    const exGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.16, 10);
    exGeo.rotateX(Math.PI / 2);
    const exL = new THREE.Mesh(exGeo, chromeMat);
    exL.position.set(0.56, cY + 0.08, -halfL - 0.02);
    const exR = new THREE.Mesh(exGeo, chromeMat);
    exR.position.set(-0.56, cY + 0.08, -halfL - 0.02);
    bodyPivot.add(exL, exR);

    headlightY = cY + 0.38;
  } else if (vehicleId === 'coupe') {
    // Low-slung GT fastback profile
    const bodyGeo = makeExtrudedProfile(
      [
        [-2.14, 0.02],
        [2.16, 0.02],
        [2.24, 0.28],
        [1.98, 0.46],
        [0.88, 0.54],
        [0.24, 0.92],
        [-0.86, 0.92],
        [-1.78, 0.6],
        [-2.18, 0.54],
        [-2.22, 0.22],
      ],
      spec.width - 0.12,
      0.08,
    );
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = cY;
    body.castShadow = true;
    body.receiveShadow = true;
    bodyPivot.add(body);

    const glassGeo = makeExtrudedProfile(
      [
        [-1.56, 0.6],
        [0.78, 0.55],
        [0.2, 0.89],
        [-0.82, 0.89],
      ],
      spec.width * 0.83,
      0.04,
    );
    const glass = new THREE.Mesh(glassGeo, glassMat);
    glass.position.y = cY;
    bodyPivot.add(glass);

    // Center GT racing stripe
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf4f2ec, roughness: 0.3, metalness: 0.15 });
    const hoodStripe = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.03, 1.32), stripeMat);
    hoodStripe.position.set(0, cY + 0.54, 1.44);
    hoodStripe.rotation.x = 0.07;
    const roofStripe = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.03, 1.1), stripeMat);
    roofStripe.position.set(0, cY + 0.98, -0.32);
    bodyPivot.add(hoodStripe, roofStripe);

    // Aerodynamic rear GT wing
    const wing = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.92, 0.06, 0.36), trimMat);
    wing.position.set(0, cY + 0.82, -halfL + 0.26);
    wing.castShadow = true;
    const pylonGeo = new THREE.BoxGeometry(0.08, 0.28, 0.22);
    const pL = new THREE.Mesh(pylonGeo, trimMat);
    pL.position.set(0.58, cY + 0.68, -halfL + 0.26);
    const pR = new THREE.Mesh(pylonGeo, trimMat);
    pR.position.set(-0.58, cY + 0.68, -halfL + 0.26);
    bodyPivot.add(wing, pL, pR);

    // Front splitter & rear diffuser
    const splitter = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.98, 0.08, 0.26), trimMat);
    splitter.position.set(0, cY + 0.03, halfL + 0.02);
    const diffuser = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.92, 0.18, 0.2), trimMat);
    diffuser.position.set(0, cY + 0.08, -halfL + 0.02);
    bodyPivot.add(splitter, diffuser);

    // Quad exhaust tips
    const exGeo = new THREE.CylinderGeometry(0.052, 0.052, 0.18, 10);
    exGeo.rotateX(Math.PI / 2);
    [-0.54, -0.36, 0.36, 0.54].forEach((ex) => {
      const tip = new THREE.Mesh(exGeo, chromeMat);
      tip.position.set(ex, cY + 0.08, -halfL - 0.03);
      bodyPivot.add(tip);
    });

    headlightY = cY + 0.3;
  } else if (vehicleId === 'van') {
    const bodyGeo = makeExtrudedProfile(
      [
        [-2.54, 0.04],
        [2.52, 0.04],
        [2.56, 0.58],
        [2.28, 0.88],
        [1.56, 1.72],
        [1.12, 1.88],
        [-2.48, 1.88],
        [-2.56, 0.6],
      ],
      spec.width - 0.12,
      0.08,
    );
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = cY;
    body.castShadow = true;
    body.receiveShadow = true;
    bodyPivot.add(body);

    // Sloped front windshield + cab side windows
    const ws = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.86, 0.86, 0.08), glassMat);
    ws.position.set(0, cY + 1.28, 1.9);
    ws.rotation.x = -0.68;
    bodyPivot.add(ws);

    const sideWin = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.96, 0.56, 1.05), glassMat);
    sideWin.position.set(0, cY + 1.28, 1.22);
    bodyPivot.add(sideWin);

    // Side body cladding & roof rack bars
    const cladding = new THREE.Mesh(new THREE.BoxGeometry(spec.width + 0.04, 0.24, spec.length - 0.12), trimMat);
    cladding.position.set(0, cY + 0.14, 0);
    bodyPivot.add(cladding);

    const rackGeo = new THREE.BoxGeometry(spec.width * 0.86, 0.07, 0.16);
    [-1.6, -0.4, 0.7].forEach((rz) => {
      const r = new THREE.Mesh(rackGeo, chromeMat);
      r.position.set(0, cY + 1.98, rz);
      bodyPivot.add(r);
    });

    // Rear cargo door seam
    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.48, 0.06), trimMat);
    seam.position.set(0, cY + 0.98, -halfL + 0.02);
    bodyPivot.add(seam);

    headlightY = cY + 0.44;
  } else {
    // Metropolitan City Bus
    const bodyGeo = makeExtrudedProfile(
      [
        [-4.62, 0.04],
        [4.62, 0.04],
        [4.68, 0.8],
        [4.58, 2.46],
        [4.36, 2.58],
        [-4.36, 2.58],
        [-4.6, 2.42],
      ],
      spec.width - 0.14,
      0.08,
    );
    const hull = new THREE.Mesh(bodyGeo, bodyMat);
    hull.position.y = cY;
    hull.castShadow = true;
    hull.receiveShadow = true;
    bodyPivot.add(hull);

    // Dark lower transit skirt
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(spec.width + 0.04, 0.36, spec.length - 0.08), trimMat);
    skirt.position.set(0, cY + 0.22, 0);
    bodyPivot.add(skirt);

    // Continuous panoramic side glass ribbon
    const sideGlass = new THREE.Mesh(
      new THREE.BoxGeometry(spec.width + 0.04, 0.98, spec.length * 0.88),
      glassMat,
    );
    sideGlass.position.set(0, cY + 1.56, -0.05);
    bodyPivot.add(sideGlass);

    // Front tall windshield
    const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.9, 1.18, 0.14), glassMat);
    frontGlass.position.set(0, cY + 1.5, halfL - 0.02);
    bodyPivot.add(frontGlass);

    // Real LED route destination board texture ("04  COAST LOOP")
    const destTex = makeDestinationBoardTexture('04', 'COAST LOOP');
    extraTextures.push(destTex);
    const destBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(spec.width * 0.62, 0.28),
      new THREE.MeshBasicMaterial({ map: destTex }),
    );
    destBoard.position.set(0, cY + 2.26, halfL + 0.06);
    bodyPivot.add(destBoard);

    // Dual roof AC pods
    const acGeo = new THREE.BoxGeometry(1.42, 0.28, 1.75);
    const acMat = new THREE.MeshStandardMaterial({ color: 0xe6e7e9, roughness: 0.52 });
    const ac1 = new THREE.Mesh(acGeo, acMat);
    ac1.position.set(0, cY + 2.74, 1.4);
    ac1.castShadow = true;
    const ac2 = new THREE.Mesh(acGeo, acMat);
    ac2.position.set(0, cY + 2.74, -1.9);
    ac2.castShadow = true;
    bodyPivot.add(ac1, ac2);

    // Side coach mirrors
    const mGeo = new THREE.BoxGeometry(0.18, 0.42, 0.24);
    const mL = new THREE.Mesh(mGeo, trimMat);
    mL.position.set(halfW + 0.2, cY + 1.6, halfL - 0.22);
    const mR = new THREE.Mesh(mGeo, trimMat);
    mR.position.set(-halfW - 0.2, cY + 1.6, halfL - 0.22);
    bodyPivot.add(mL, mR);

    headlightY = cY + 0.48;
    signalX = halfW - 0.26;
  }

  // Front & rear license plates (on player & traffic vehicles)
  const plateTex = makeLicensePlateTexture(isTraffic ? 'RM 204' : 'RM 001');
  extraTextures.push(plateTex);
  const plateMat = new THREE.MeshBasicMaterial({ map: plateTex });
  const plateGeo = new THREE.PlaneGeometry(0.56, 0.16);
  const frontPlate = new THREE.Mesh(plateGeo, plateMat);
  frontPlate.position.set(0, cY + 0.2, lightZFront + 0.04);
  const rearPlate = new THREE.Mesh(plateGeo, plateMat);
  rearPlate.rotation.y = Math.PI;
  rearPlate.position.set(0, cY + 0.24, lightZRear - 0.04);
  bodyPivot.add(frontPlate, rearPlate);

  // Headlights
  const hlGeo = new THREE.BoxGeometry(vehicleId === 'bus' ? 0.38 : 0.34, 0.14, 0.08);
  const hlL = new THREE.Mesh(hlGeo, headlightMat);
  hlL.position.set(halfW - 0.36, headlightY, lightZFront);
  const hlR = new THREE.Mesh(hlGeo, headlightMat);
  hlR.position.set(-halfW + 0.36, headlightY, lightZFront);
  bodyPivot.add(hlL, hlR);

  // Rear Brake / Tail light bars
  const tailGeo = new THREE.BoxGeometry(vehicleId === 'bus' ? 0.38 : 0.38, 0.13, 0.08);
  const tlL = new THREE.Mesh(tailGeo, brakeMat);
  tlL.position.set(halfW - 0.38, headlightY + 0.06, lightZRear);
  const tlR = new THREE.Mesh(tailGeo, brakeMat);
  tlR.position.set(-halfW + 0.38, headlightY + 0.06, lightZRear);
  bodyPivot.add(tlL, tlR);

  // Reverse lights
  const revGeo = new THREE.BoxGeometry(0.18, 0.11, 0.08);
  const rvL = new THREE.Mesh(revGeo, reverseMat);
  rvL.position.set(halfW - 0.72, headlightY + 0.06, lightZRear);
  const rvR = new THREE.Mesh(revGeo, reverseMat);
  rvR.position.set(-halfW + 0.72, headlightY + 0.06, lightZRear);
  bodyPivot.add(rvL, rvR);

  // Amber turn signals (driver's LEFT = +X, driver's RIGHT = -X when facing +Z)
  const sigGeo = new THREE.BoxGeometry(0.16, 0.13, 0.09);
  const fSigL = new THREE.Mesh(sigGeo, leftSignalMat);
  fSigL.position.set(signalX, headlightY + 0.02, lightZFront + 0.01);
  const rSigL = new THREE.Mesh(sigGeo, leftSignalMat);
  rSigL.position.set(signalX, headlightY + 0.06, lightZRear - 0.01);
  const fSigR = new THREE.Mesh(sigGeo, rightSignalMat);
  fSigR.position.set(-signalX, headlightY + 0.02, lightZFront + 0.01);
  const rSigR = new THREE.Mesh(sigGeo, rightSignalMat);
  rSigR.position.set(-signalX, headlightY + 0.06, lightZRear - 0.01);
  bodyPivot.add(fSigL, rSigL, fSigR, rSigR);

  // Projected additive headlight cones on the asphalt
  const headlightBeams = new THREE.Group();
  const beamGeo = new THREE.PlaneGeometry(4.4, 17);
  beamGeo.rotateX(-Math.PI / 2);
  const beamCanvas = document.createElement('canvas');
  beamCanvas.width = 64;
  beamCanvas.height = 128;
  const bCtx = beamCanvas.getContext('2d')!;
  const grad = bCtx.createLinearGradient(0, 128, 0, 0);
  grad.addColorStop(0, 'rgba(255,244,200,0.48)');
  grad.addColorStop(0.55, 'rgba(255,240,185,0.16)');
  grad.addColorStop(1, 'rgba(255,240,185,0)');
  bCtx.fillStyle = grad;
  bCtx.beginPath();
  bCtx.moveTo(22, 128);
  bCtx.lineTo(42, 128);
  bCtx.lineTo(64, 0);
  bCtx.lineTo(0, 0);
  bCtx.closePath();
  bCtx.fill();

  const beamTex = new THREE.CanvasTexture(beamCanvas);
  extraTextures.push(beamTex);
  const beamMat = new THREE.MeshBasicMaterial({
    map: beamTex,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    opacity: 0.72,
  });
  const beamL = new THREE.Mesh(beamGeo, beamMat);
  beamL.position.set(halfW - 0.4, 0.08, halfL + 8.3);
  const beamR = new THREE.Mesh(beamGeo, beamMat);
  beamR.position.set(-halfW + 0.4, 0.08, halfL + 8.3);
  headlightBeams.add(beamL, beamR);
  headlightBeams.visible = false;
  bodyPivot.add(headlightBeams);

  // Real dynamic headlights (skipped on software WebGL for speed)
  const spotLights: THREE.SpotLight[] = [];
  if (enableSpotLights && !isTraffic) {
    const sl = new THREE.SpotLight(0xfff1c9, 0, 44, Math.PI / 5.2, 0.65, 1.35);
    sl.position.set(0, headlightY + 0.45, halfL);
    const target = new THREE.Object3D();
    target.position.set(0, 0, halfL + 18);
    bodyPivot.add(target);
    sl.target = target;
    bodyPivot.add(sl);
    spotLights.push(sl);
  }

  const dispose = () => {
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry.dispose();
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => m.dispose());
      }
    });
    extraTextures.forEach((t) => t.dispose());
  };

  return {
    root,
    bodyPivot,
    spec,
    paintMaterials,
    frontWheelPivots,
    wheelMeshes,
    headlightMat,
    headlightBeams,
    brakeMat,
    reverseMat,
    leftSignalMat,
    rightSignalMat,
    spotLights,
    dispose,
  };
}
