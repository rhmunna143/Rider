import * as THREE from 'three';
import { TrackSpline, type RoadSample } from './road';
import { createContactShadowTexture } from './textures';

export type VehicleKind =
  | 'bus'
  | 'truck'
  | 'cng'
  | 'sedan'
  | 'microbus'
  | 'easybike'
  | 'motorcycle';

interface VehicleSpec {
  width: number;
  height: number;
  length: number;
  speedMps: number;
  colors: number[];
}

const VEHICLE_SPECS: Record<VehicleKind, VehicleSpec> = {
  bus: {
    width: 2.38,
    height: 3.1,
    length: 9.4,
    speedMps: 18,
    colors: [0x1d4ed8, 0xb91c1c, 0x0f766e, 0xd97706],
  },
  truck: {
    width: 2.32,
    height: 2.85,
    length: 7.5,
    speedMps: 14.5,
    colors: [0xca8a04, 0x0e7490, 0x15803d],
  },
  cng: {
    width: 1.38,
    height: 1.7,
    length: 2.72,
    speedMps: 10.5,
    colors: [0x15803d, 0x16a34a],
  },
  easybike: {
    width: 1.34,
    height: 1.74,
    length: 2.95,
    speedMps: 7.8,
    colors: [0x0284c7, 0xe11d48, 0x0f766e],
  },
  sedan: {
    width: 1.84,
    height: 1.44,
    length: 4.45,
    speedMps: 19.5,
    colors: [0xcbd5e1, 0x334155, 0xf1f5f9, 0x991b1b, 0x1e3a8a],
  },
  microbus: {
    width: 1.92,
    height: 2.08,
    length: 4.95,
    speedMps: 17.5,
    colors: [0xf1f5f9, 0x94a3b8, 0x1e293b],
  },
  motorcycle: {
    width: 0.72,
    height: 1.48,
    length: 1.98,
    speedMps: 14.2,
    colors: [0x1e293b, 0x991b1b, 0x0f766e],
  },
};

const SAME_DIR_LANES = [-4.0, -1.85]; // Left-hand traffic: player side (KEEP LEFT)
const ONCOMING_LANES = [1.85, 4.0]; // Right side oncoming traffic

export interface TrafficVehicle {
  id: number;
  kind: VehicleKind;
  mesh: THREE.Group;
  meter: number;
  laneX: number;
  speedMps: number;
  direction: 1 | -1; // +1 same direction as player, -1 oncoming
  halfWidth: number;
  halfLength: number;
  nearMissAwarded: boolean;
  hitCooldown: number;
}

export interface TrafficStepEvents {
  crashed: boolean;
  nearMissed: boolean;
}

/* ---------- Procedural vehicle livery & detail textures ---------- */

function makeBusSideTexture(baseHex: string, routeLabel: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 512, 192);

    // Sleek racing swoosh stripes along lower body
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.beginPath();
    ctx.moveTo(0, 128);
    ctx.lineTo(512, 106);
    ctx.lineTo(512, 120);
    ctx.lineTo(0, 140);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(0, 144);
    ctx.lineTo(512, 124);
    ctx.lineTo(512, 132);
    ctx.lineTo(0, 152);
    ctx.closePath();
    ctx.fill();

    // Tinted panoramic passenger window strip with pillars
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(14, 24, 484, 62);
    ctx.fillStyle = 'rgba(148,184,224,0.22)';
    ctx.fillRect(14, 24, 484, 18);

    // Vertical window mullions
    ctx.fillStyle = baseHex;
    for (let x = 86; x < 490; x += 68) {
      ctx.fillRect(x, 24, 7, 62);
    }

    // Luggage bay panel seams along lower flank
    ctx.strokeStyle = 'rgba(0,0,0,0.32)';
    ctx.lineWidth = 2;
    for (let x = 90; x < 430; x += 78) {
      ctx.strokeRect(x, 148, 72, 34);
    }

    // Route branding text
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(routeLabel, 256, 109);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeTruckBedTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    // Rich weathered teal/green wooden plank bed with vibrant Bangladeshi truck-art trim!
    ctx.fillStyle = '#14532d';
    ctx.fillRect(0, 0, 256, 128);
    // Horizontal wooden slats
    for (let y = 0; y < 128; y += 22) {
      ctx.fillStyle = y % 44 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.18)';
      ctx.fillRect(0, y, 256, 18);
    }
    // Colorful folk-art horizontal accent bands
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, 8, 256, 10);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 108, 256, 12);
    ctx.fillStyle = '#fef08a';
    for (let x = 12; x < 248; x += 32) {
      ctx.beginPath();
      ctx.arc(x, 64, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(x, 64, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
    }
    // Vertical steel stake ribs
    ctx.fillStyle = '#334155';
    for (let x = 0; x < 256; x += 48) {
      ctx.fillRect(x, 0, 6, 128);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makePlateTexture(text: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 36;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, 0, 128, 36);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, 124, 32);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 64, 19);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addWheelPair(
  group: THREE.Group,
  halfTrack: number,
  radius: number,
  width: number,
  zPos: number,
  tireMat: THREE.Material,
  hubMat: THREE.Material,
  singleCenter = false,
): void {
  const wheelGeo = new THREE.CylinderGeometry(radius, radius, width, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(radius * 0.52, radius * 0.52, width + 0.03, 10);
  hubGeo.rotateZ(Math.PI / 2);

  const positions = singleCenter ? [0] : [-halfTrack, halfTrack];
  for (const x of positions) {
    const tire = new THREE.Mesh(wheelGeo, tireMat);
    tire.position.set(x, radius, zPos);
    const hub = new THREE.Mesh(hubGeo, hubMat);
    hub.position.set(x, radius, zPos);
    group.add(tire, hub);
  }
}

/**
 * Helper to extrude a smooth side-profile Shape (defined in (z, y) coords)
 * centered along the X axis with clean rounded bevels!
 */
function extrudeSideProfile(
  shape: THREE.Shape,
  width: number,
  bevelSize = 0.08,
): THREE.BufferGeometry {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.1, width - bevelSize * 2),
    bevelEnabled: true,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 2,
    curveSegments: 8,
  });
  // Rotate so shape's X axis aligns with vehicle +Z (forward) and extrusion depth centers on X
  geo.translate(0, 0, -(width - bevelSize * 2) / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function buildRealisticVehicle(
  kind: VehicleKind,
  color: number,
  contactShadowTex: THREE.CanvasTexture,
  sharedMats: {
    tireMat: THREE.Material;
    chromeMat: THREE.Material;
    glassMat: THREE.Material;
    darkTrimMat: THREE.Material;
    hlMat: THREE.Material;
    tlMat: THREE.Material;
    plateTex: THREE.CanvasTexture;
    truckBedTex: THREE.CanvasTexture;
  },
): THREE.Group {
  const spec = VEHICLE_SPECS[kind];
  const group = new THREE.Group();

  // Grounded contact shadow decal
  const shadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    opacity: kind === 'motorcycle' ? 0.72 : 0.86,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(spec.width * 1.48, spec.length * 1.24),
    shadowMat,
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.024;
  group.add(shadow);

  const bodyMat = new THREE.MeshStandardMaterial({
    color,
    roughness: kind === 'sedan' || kind === 'microbus' ? 0.24 : 0.36,
    metalness: kind === 'sedan' || kind === 'microbus' ? 0.62 : 0.28,
    envMapIntensity: 1.35,
  });

  if (kind === 'bus') {
    const busRoutes = ['KUSHTIA–MEHERPUR', 'SUPER DELUXE', 'R745 EXPRESS', 'KHULNA COACH'];
    const routeText = busRoutes[color % busRoutes.length];
    const sideTex = makeBusSideTexture(
      `#${color.toString(16).padStart(6, '0')}`,
      routeText,
    );
    const sideMat = new THREE.MeshStandardMaterial({
      map: sideTex,
      roughness: 0.34,
      metalness: 0.25,
      envMapIntensity: 1.2,
    });

    // Sculpted beveled aerodynamic coach body profile
    const shape = new THREE.Shape();
    shape.moveTo(-4.65, 0.42);
    shape.lineTo(4.35, 0.42);
    shape.quadraticCurveTo(4.7, 0.45, 4.72, 0.9);
    shape.lineTo(4.65, 2.05);
    shape.quadraticCurveTo(4.56, 2.86, 4.05, 3.02);
    shape.lineTo(-4.2, 3.04);
    shape.quadraticCurveTo(-4.66, 3.02, -4.68, 2.5);
    shape.lineTo(-4.68, 0.52);
    shape.closePath();

    const coachGeo = extrudeSideProfile(shape, spec.width, 0.1);
    const coach = new THREE.Mesh(coachGeo, bodyMat);
    group.add(coach);

    // Side livery panels flush on left/right flanks
    const panelGeo = new THREE.PlaneGeometry(8.9, 2.35);
    for (const sx of [-1, 1]) {
      const panel = new THREE.Mesh(panelGeo, sideMat);
      panel.position.set(sx * (spec.width / 2 + 0.015), 1.72, -0.05);
      panel.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      group.add(panel);
    }

    // Swept panoramic front windshield & rear glass
    const fGlass = new THREE.Mesh(new THREE.BoxGeometry(2.14, 1.05, 0.08), sharedMats.glassMat);
    fGlass.position.set(0, 2.15, 4.64);
    fGlass.rotation.x = -0.14;
    const rGlass = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.85, 0.08), sharedMats.glassMat);
    rGlass.position.set(0, 2.15, -4.68);
    group.add(fGlass, rGlass);

    // Roof-mounted AC condenser pod
    const acPod = new THREE.Mesh(
      new THREE.BoxGeometry(1.55, 0.28, 2.6),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4 }),
    );
    acPod.position.set(0, 3.16, 0.4);
    group.add(acPod);

    // Bumpers, grille, headlights, taillights, mirrors, plates
    const fBumper = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.34, 0.22), sharedMats.darkTrimMat);
    fBumper.position.set(0, 0.56, 4.66);
    const rBumper = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.32, 0.2), sharedMats.darkTrimMat);
    rBumper.position.set(0, 0.56, -4.68);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.38, 0.06), sharedMats.darkTrimMat);
    grille.position.set(0, 0.98, 4.71);
    group.add(fBumper, rBumper, grille);

    for (const sx of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.2, 0.08), sharedMats.hlMat);
      hl.position.set(sx * 0.86, 0.96, 4.72);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.08), sharedMats.tlMat);
      tl.position.set(sx * 0.88, 0.95, -4.72);
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.32, 0.1), sharedMats.darkTrimMat);
      mirror.position.set(sx * 1.32, 2.05, 4.28);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.05), sharedMats.darkTrimMat);
      arm.position.set(sx * 1.2, 2.15, 4.28);
      group.add(hl, tl, mirror, arm);
    }

    const plateMat = new THREE.MeshBasicMaterial({ map: sharedMats.plateTex });
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.16), plateMat);
    plate.position.set(0, 0.56, -4.8);
    plate.rotation.y = Math.PI;
    group.add(plate);

    // 3-axle coach wheels (1 front pair + 2 rear pairs!)
    addWheelPair(group, 1.06, 0.46, 0.28, 3.05, sharedMats.tireMat, sharedMats.chromeMat);
    addWheelPair(group, 1.06, 0.46, 0.3, -2.15, sharedMats.tireMat, sharedMats.chromeMat);
    addWheelPair(group, 1.06, 0.46, 0.3, -3.25, sharedMats.tireMat, sharedMats.chromeMat);
    return group;
  }

  if (kind === 'truck') {
    // Sculpted sloped cab + sun visor brow
    const cabShape = new THREE.Shape();
    cabShape.moveTo(1.25, 0.48);
    cabShape.lineTo(3.65, 0.48);
    cabShape.quadraticCurveTo(3.75, 0.55, 3.74, 1.35);
    cabShape.lineTo(3.55, 2.25);
    cabShape.quadraticCurveTo(3.38, 2.68, 2.85, 2.7);
    cabShape.lineTo(1.25, 2.68);
    cabShape.closePath();

    const cabMat = new THREE.MeshStandardMaterial({
      color: 0xea580c,
      roughness: 0.34,
      metalness: 0.32,
      envMapIntensity: 1.25,
    });
    const cab = new THREE.Mesh(extrudeSideProfile(cabShape, 2.24, 0.08), cabMat);
    group.add(cab);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.12, 0.36), cabMat);
    visor.position.set(0, 2.62, 3.55);
    visor.rotation.x = 0.28;
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.82, 0.08), sharedMats.glassMat);
    windshield.position.set(0, 2.02, 3.6);
    windshield.rotation.x = -0.18;
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.34, 0.24), sharedMats.darkTrimMat);
    bumper.position.set(0, 0.58, 3.74);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.44, 0.08), sharedMats.chromeMat);
    grille.position.set(0, 1.15, 3.76);
    group.add(visor, windshield, bumper, grille);

    // Painted wooden slatted cargo bed with folk-art livery!
    const bedMat = new THREE.MeshStandardMaterial({
      map: sharedMats.truckBedTex,
      roughness: 0.82,
    });
    const bed = new THREE.Mesh(new THREE.BoxGeometry(2.34, 1.65, 4.95), bedMat);
    bed.position.set(0, 1.68, -1.28);
    group.add(bed);

    // Arched canvas cargo tarp over top
    const tarpGeo = new THREE.CylinderGeometry(1.14, 1.14, 4.9, 12, 1, false, 0, Math.PI);
    tarpGeo.rotateZ(Math.PI / 2);
    tarpGeo.rotateY(Math.PI / 2);
    const tarp = new THREE.Mesh(
      tarpGeo,
      new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.95 }),
    );
    tarp.scale.set(1, 0.42, 1);
    tarp.position.set(0, 2.48, -1.28);
    group.add(tarp);

    for (const sx of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 12), sharedMats.hlMat);
      hl.rotation.x = Math.PI / 2;
      hl.position.set(sx * 0.86, 1.0, 3.78);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.08), sharedMats.tlMat);
      tl.position.set(sx * 0.86, 0.82, -3.78);
      group.add(hl, tl);
    }

    addWheelPair(group, 1.04, 0.45, 0.28, 2.45, sharedMats.tireMat, sharedMats.chromeMat);
    addWheelPair(group, 1.04, 0.46, 0.34, -1.65, sharedMats.tireMat, sharedMats.chromeMat);
    addWheelPair(group, 1.04, 0.46, 0.34, -2.75, sharedMats.tireMat, sharedMats.chromeMat);
    return group;
  }

  if (kind === 'cng') {
    // Iconic Bangladeshi Green CNG Auto-Rickshaw (3-wheeler!)
    const cngGreen = new THREE.MeshStandardMaterial({
      color: 0x15803d,
      roughness: 0.34,
      metalness: 0.38,
      envMapIntensity: 1.2,
    });
    const canopyMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.85,
    });

    // Rounded front cowl + passenger tub
    const baseShape = new THREE.Shape();
    baseShape.moveTo(-1.32, 0.34);
    baseShape.lineTo(0.85, 0.34);
    baseShape.quadraticCurveTo(1.36, 0.45, 1.34, 0.96);
    baseShape.lineTo(1.08, 1.08);
    baseShape.lineTo(0.55, 0.92);
    baseShape.lineTo(-0.78, 0.92);
    baseShape.lineTo(-0.85, 1.26);
    baseShape.lineTo(-1.32, 1.24);
    baseShape.closePath();

    const tub = new THREE.Mesh(extrudeSideProfile(baseShape, 1.34, 0.06), cngGreen);
    group.add(tub);

    // Arched soft-top canvas roof dome
    const roofGeo = new THREE.CylinderGeometry(0.67, 0.69, 2.02, 12, 1, false, 0, Math.PI);
    roofGeo.rotateZ(Math.PI / 2);
    roofGeo.rotateY(Math.PI / 2);
    const roof = new THREE.Mesh(roofGeo, canopyMat);
    roof.scale.set(1, 0.42, 1);
    roof.position.set(0, 1.54, -0.32);
    group.add(roof);

    // Windshield & tubular canopy pillars
    const ws = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.48, 0.06), sharedMats.glassMat);
    ws.position.set(0, 1.32, 0.84);
    ws.rotation.x = -0.35;
    group.add(ws);

    for (const sx of [-1, 1]) {
      for (const zp of [0.66, -0.18, -1.16]) {
        const post = new THREE.Mesh(
          new THREE.CylinderGeometry(0.024, 0.024, 0.82, 6),
          sharedMats.darkTrimMat,
        );
        post.position.set(sx * 0.6, 1.22, zp);
        group.add(post);
      }
      // Yellow side safety grill stripe
      const grillBar = new THREE.Mesh(
        new THREE.BoxGeometry(0.03, 0.05, 0.95),
        new THREE.MeshBasicMaterial({ color: 0xfacc15 }),
      );
      grillBar.position.set(sx * 0.68, 1.02, -0.32);
      group.add(grillBar);
    }

    // Center single round headlight + twin rear taillights
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12), sharedMats.hlMat);
    hl.rotation.x = Math.PI / 2;
    hl.position.set(0, 0.78, 1.36);
    group.add(hl);
    for (const sx of [-1, 1]) {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.06), sharedMats.tlMat);
      tl.position.set(sx * 0.48, 0.64, -1.36);
      group.add(tl);
    }

    // True 3-wheel layout: 1 front wheel + 2 rear wheels!
    addWheelPair(group, 0, 0.25, 0.14, 1.04, sharedMats.tireMat, sharedMats.chromeMat, true);
    addWheelPair(group, 0.56, 0.25, 0.14, -0.88, sharedMats.tireMat, sharedMats.chromeMat);
    return group;
  }

  if (kind === 'easybike') {
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
    const shape = new THREE.Shape();
    shape.moveTo(-1.42, 0.34);
    shape.lineTo(1.22, 0.34);
    shape.quadraticCurveTo(1.48, 0.42, 1.44, 0.92);
    shape.lineTo(1.12, 1.04);
    shape.lineTo(-1.42, 0.98);
    shape.closePath();

    group.add(new THREE.Mesh(extrudeSideProfile(shape, 1.3, 0.05), bodyMat));

    // Curved flat canopy roof with front lip
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.08, 2.52), canopyMat);
    roof.position.set(0, 1.72, -0.05);
    const ws = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.58, 0.06), sharedMats.glassMat);
    ws.position.set(0, 1.34, 1.06);
    ws.rotation.x = -0.24;
    group.add(roof, ws);

    for (const sx of [-1, 1]) {
      for (const zp of [0.95, -0.1, -1.2]) {
        const post = new THREE.Mesh(
          new THREE.CylinderGeometry(0.024, 0.024, 0.85, 6),
          sharedMats.chromeMat,
        );
        post.position.set(sx * 0.58, 1.28, zp);
        group.add(post);
      }
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.06), sharedMats.hlMat);
      hl.position.set(sx * 0.42, 0.72, 1.45);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.06), sharedMats.tlMat);
      tl.position.set(sx * 0.45, 0.68, -1.44);
      group.add(hl, tl);
    }
    addWheelPair(group, 0.56, 0.24, 0.13, 1.06, sharedMats.tireMat, sharedMats.chromeMat);
    addWheelPair(group, 0.56, 0.24, 0.13, -0.96, sharedMats.tireMat, sharedMats.chromeMat);
    return group;
  }

  if (kind === 'sedan') {
    // Sleek sculpted fastback sedan silhouette (Toyota Axio / Premio inspired!)
    const s = new THREE.Shape();
    s.moveTo(-2.12, 0.34);
    s.lineTo(2.05, 0.34);
    s.quadraticCurveTo(2.26, 0.42, 2.24, 0.74);
    s.quadraticCurveTo(2.1, 0.88, 1.22, 0.94); // hood
    s.lineTo(0.45, 1.4); // sloped windshield
    s.quadraticCurveTo(0.1, 1.46, -0.78, 1.42); // curved roof
    s.lineTo(-1.46, 0.98); // fastback rear glass
    s.lineTo(-2.08, 0.94); // trunk deck
    s.quadraticCurveTo(-2.24, 0.85, -2.22, 0.48);
    s.closePath();

    const body = new THREE.Mesh(extrudeSideProfile(s, spec.width, 0.1), bodyMat);
    group.add(body);

    // Sculpted tinted cabin greenhouse slightly proud on sides
    const glass = new THREE.Shape();
    glass.moveTo(-1.32, 0.97);
    glass.lineTo(1.06, 0.94);
    glass.lineTo(0.4, 1.35);
    glass.lineTo(-0.74, 1.36);
    glass.closePath();
    const cabinGlass = new THREE.Mesh(
      extrudeSideProfile(glass, spec.width - 0.14, 0.04),
      sharedMats.glassMat,
    );
    group.add(cabinGlass);

    // Chrome front grille, side mirrors, LED headlight & full-width taillight accents
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.18, 0.06), sharedMats.chromeMat);
    grille.position.set(0, 0.62, 2.24);
    group.add(grille);

    for (const sx of [-1, 1]) {
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.12), bodyMat);
      mirror.position.set(sx * 0.98, 1.0, 0.68);
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.11, 0.08), sharedMats.hlMat);
      hl.position.set(sx * 0.68, 0.68, 2.22);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.08), sharedMats.tlMat);
      tl.position.set(sx * 0.66, 0.78, -2.2);
      group.add(mirror, hl, tl);
    }

    const plateMat = new THREE.MeshBasicMaterial({ map: sharedMats.plateTex });
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.14), plateMat);
    plate.position.set(0, 0.56, -2.24);
    plate.rotation.y = Math.PI;
    group.add(plate);

    addWheelPair(group, 0.84, 0.31, 0.2, 1.34, sharedMats.tireMat, sharedMats.chromeMat);
    addWheelPair(group, 0.84, 0.31, 0.2, -1.32, sharedMats.tireMat, sharedMats.chromeMat);
    return group;
  }

  if (kind === 'microbus') {
    // Rounded aerodynamic Noah / HiAce MPV silhouette
    const s = new THREE.Shape();
    s.moveTo(-2.38, 0.36);
    s.lineTo(2.26, 0.36);
    s.quadraticCurveTo(2.46, 0.45, 2.44, 0.96);
    s.lineTo(2.14, 1.18);
    s.lineTo(1.38, 1.98);
    s.quadraticCurveTo(1.18, 2.08, -1.98, 2.06);
    s.quadraticCurveTo(-2.4, 2.04, -2.44, 1.48);
    s.lineTo(-2.42, 0.46);
    s.closePath();

    group.add(new THREE.Mesh(extrudeSideProfile(s, spec.width, 0.1), bodyMat));

    const win = new THREE.Shape();
    win.moveTo(-2.22, 1.24);
    win.lineTo(1.94, 1.22);
    win.lineTo(1.32, 1.88);
    win.lineTo(-2.14, 1.88);
    win.closePath();
    group.add(
      new THREE.Mesh(
        extrudeSideProfile(win, spec.width - 0.1, 0.03),
        sharedMats.glassMat,
      ),
    );

    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.26, 0.06), sharedMats.chromeMat);
    grille.position.set(0, 0.78, 2.44);
    group.add(grille);

    for (const sx of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.08), sharedMats.hlMat);
      hl.position.set(sx * 0.72, 0.86, 2.42);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.48, 0.08), sharedMats.tlMat);
      tl.position.set(sx * 0.82, 1.18, -2.42);
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.12), sharedMats.darkTrimMat);
      mirror.position.set(sx * 1.04, 1.24, 1.55);
      group.add(hl, tl, mirror);
    }

    addWheelPair(group, 0.88, 0.33, 0.22, 1.48, sharedMats.tireMat, sharedMats.chromeMat);
    addWheelPair(group, 0.88, 0.33, 0.22, -1.5, sharedMats.tireMat, sharedMats.chromeMat);
    return group;
  }

  // Realistic traffic AI motorcycle + rider with helmet, curved tank, exhaust, wheels
  const riderMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.78 });
  const helmetMat = new THREE.MeshStandardMaterial({
    color: color === 0x1e293b ? 0xf8fafc : 0xfef3c7,
    roughness: 0.2,
    metalness: 0.35,
  });

  const tankShape = new THREE.Shape();
  tankShape.moveTo(-0.55, 0.65);
  tankShape.lineTo(0.45, 0.68);
  tankShape.quadraticCurveTo(0.42, 0.96, 0.1, 0.96);
  tankShape.lineTo(-0.18, 0.82);
  tankShape.lineTo(-0.72, 0.78);
  tankShape.closePath();
  group.add(new THREE.Mesh(extrudeSideProfile(tankShape, 0.32, 0.04), bodyMat));

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.36, 4, 8), riderMat);
  torso.position.set(0, 1.12, -0.08);
  torso.rotation.x = 0.34;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), helmetMat);
  head.position.set(0, 1.5, 0.05);
  const exhaust = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.035, 0.75, 8),
    sharedMats.chromeMat,
  );
  exhaust.rotation.x = Math.PI / 2 - 0.1;
  exhaust.position.set(0.18, 0.38, -0.45);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.64, 6), sharedMats.chromeMat);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 0.98, 0.42);
  const hl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.06), sharedMats.hlMat);
  hl.position.set(0, 0.86, 0.64);
  const tl = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 0.06), sharedMats.tlMat);
  tl.position.set(0, 0.78, -0.82);
  group.add(torso, head, exhaust, bar, hl, tl);

  addWheelPair(group, 0, 0.29, 0.11, 0.68, sharedMats.tireMat, sharedMats.chromeMat, true);
  addWheelPair(group, 0, 0.29, 0.13, -0.68, sharedMats.tireMat, sharedMats.chromeMat, true);
  return group;
}

/**
 * Manages sculpted left-hand Bangladeshi highway traffic, recycling vehicles
 * ahead of the rider and detecting collisions & near misses accurately.
 */
export class TrafficManager {
  private readonly scene: THREE.Scene;
  private readonly spline: TrackSpline;
  private readonly density: number;
  private readonly vehicles: TrafficVehicle[] = [];
  private readonly contactShadowTex: THREE.CanvasTexture;
  private readonly sharedMats: {
    tireMat: THREE.MeshStandardMaterial;
    chromeMat: THREE.MeshStandardMaterial;
    glassMat: THREE.MeshStandardMaterial;
    darkTrimMat: THREE.MeshStandardMaterial;
    hlMat: THREE.MeshBasicMaterial;
    tlMat: THREE.MeshBasicMaterial;
    plateTex: THREE.CanvasTexture;
    truckBedTex: THREE.CanvasTexture;
  };
  private readonly tmpSample: RoadSample = {
    position: new THREE.Vector3(),
    forward: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
    bank: 0,
  };
  private nextId = 1;
  private readonly trackLength: number;

  constructor(
    scene: THREE.Scene,
    spline: TrackSpline,
    trackLengthMeter: number,
    density = 1.0,
  ) {
    this.scene = scene;
    this.spline = spline;
    this.trackLength = trackLengthMeter;
    this.density = density;
    this.contactShadowTex = createContactShadowTexture();
    this.sharedMats = {
      tireMat: new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.92 }),
      chromeMat: new THREE.MeshStandardMaterial({
        color: 0xdbe4ee,
        roughness: 0.18,
        metalness: 0.88,
        envMapIntensity: 1.5,
      }),
      glassMat: new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.1,
        metalness: 0.72,
        envMapIntensity: 1.75,
      }),
      darkTrimMat: new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.72 }),
      hlMat: new THREE.MeshBasicMaterial({ color: 0xfef08a }),
      tlMat: new THREE.MeshBasicMaterial({ color: 0xef4444 }),
      plateTex: makePlateTexture('KUSHTIA-11'),
      truckBedTex: makeTruckBedTexture(),
    };
    this.seedInitial();
  }

  private pickKind(direction: 1 | -1): VehicleKind {
    const r = Math.random();
    if (direction === 1) {
      if (r < 0.22) return 'motorcycle';
      if (r < 0.42) return 'cng';
      if (r < 0.58) return 'easybike';
      if (r < 0.74) return 'sedan';
      if (r < 0.86) return 'microbus';
      if (r < 0.94) return 'bus';
      return 'truck';
    }
    if (r < 0.2) return 'motorcycle';
    if (r < 0.42) return 'bus';
    if (r < 0.6) return 'truck';
    if (r < 0.78) return 'sedan';
    if (r < 0.9) return 'microbus';
    return 'cng';
  }

  private spawnVehicle(meter: number): TrafficVehicle {
    const direction: 1 | -1 = Math.random() < 0.54 ? 1 : -1;
    const lanePool = direction === 1 ? SAME_DIR_LANES : ONCOMING_LANES;
    const laneX = lanePool[Math.floor(Math.random() * lanePool.length)];
    const kind = this.pickKind(direction);
    const spec = VEHICLE_SPECS[kind];
    const color = spec.colors[Math.floor(Math.random() * spec.colors.length)];
    const mesh = buildRealisticVehicle(
      kind,
      color,
      this.contactShadowTex,
      this.sharedMats,
    );

    const speedJitter = 0.85 + Math.random() * 0.3;
    const vehicle: TrafficVehicle = {
      id: this.nextId++,
      kind,
      mesh,
      meter,
      laneX,
      speedMps: spec.speedMps * speedJitter,
      direction,
      halfWidth: spec.width * 0.48,
      halfLength: spec.length * 0.48,
      nearMissAwarded: false,
      hitCooldown: 0,
    };
    this.scene.add(mesh);
    this.vehicles.push(vehicle);
    return vehicle;
  }

  private seedInitial(): void {
    const count = Math.round(16 * this.density);
    for (let i = 0; i < count; i += 1) {
      const m = 95 + i * 32 + Math.random() * 14;
      this.spawnVehicle(m);
    }
  }

  private disposeMesh(mesh: THREE.Group): void {
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const sharedSet = new Set<THREE.Material>([
      this.sharedMats.tireMat,
      this.sharedMats.chromeMat,
      this.sharedMats.glassMat,
      this.sharedMats.darkTrimMat,
      this.sharedMats.hlMat,
      this.sharedMats.tlMat,
    ]);
    const disposedMats = new Set<THREE.Material>();
    mesh.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        if (child.geometry && !disposedGeos.has(child.geometry)) {
          child.geometry.dispose();
          disposedGeos.add(child.geometry);
        }
        const mats = Array.isArray(child.material)
          ? child.material
          : [child.material];
        for (const m of mats) {
          if (m && !sharedSet.has(m) && !disposedMats.has(m)) {
            m.dispose();
            disposedMats.add(m);
          }
        }
      }
    });
  }

  public reset(): void {
    for (const v of this.vehicles) {
      this.scene.remove(v.mesh);
      this.disposeMesh(v.mesh);
    }
    this.vehicles.length = 0;
    this.seedInitial();
  }

  public update(
    dt: number,
    playerMeter: number,
    playerLaneX: number,
    playerSpeedMps: number,
    invulnerable: boolean,
  ): TrafficStepEvents {
    let crashed = false;
    let nearMissed = false;

    const bikeHalfWidth = 0.42;
    const bikeHalfLength = 0.92;

    const progressRatio = Math.min(1, playerMeter / this.trackLength);
    const minSpacing = 44 - progressRatio * 10;

    for (const v of this.vehicles) {
      v.hitCooldown = Math.max(0, v.hitCooldown - dt);
      v.meter += v.direction * v.speedMps * dt;

      if (v.meter < playerMeter - 55 || v.meter > playerMeter + 560) {
        const targetAhead = playerMeter + 260 + Math.random() * 240;
        if (targetAhead < this.trackLength - 20) {
          v.meter = this.findSafeSpawnMeter(targetAhead, v.laneX, minSpacing);
          v.nearMissAwarded = false;
          v.hitCooldown = 0;
        }
      }

      const s = this.spline.sampleInto(v.meter, this.tmpSample);
      v.mesh.position.copy(s.position).addScaledVector(s.right, v.laneX);
      const yaw =
        v.direction === 1
          ? Math.atan2(s.forward.x, s.forward.z)
          : Math.atan2(-s.forward.x, -s.forward.z);
      v.mesh.rotation.y = yaw;

      const dz = Math.abs(v.meter - playerMeter);
      const dx = Math.abs(v.laneX - playerLaneX);

      const collideZ = dz < v.halfLength + bikeHalfLength;
      const collideX = dx < v.halfWidth + bikeHalfWidth;

      if (collideZ && collideX) {
        if (!invulnerable && v.hitCooldown <= 0) {
          crashed = true;
          v.hitCooldown = 2.0;
          v.nearMissAwarded = true;
        }
      } else if (
        !v.nearMissAwarded &&
        !invulnerable &&
        playerSpeedMps > 9 &&
        dz < v.halfLength + bikeHalfLength + 1.1 &&
        dx < v.halfWidth + bikeHalfWidth + 1.05 &&
        dx >= v.halfWidth + bikeHalfWidth - 0.05
      ) {
        v.nearMissAwarded = true;
        nearMissed = true;
      }
    }

    return { crashed, nearMissed };
  }

  private findSafeSpawnMeter(
    base: number,
    laneX: number,
    minSpacing: number,
  ): number {
    let candidate = base;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const crowded = this.vehicles.some(
        (other) =>
          Math.abs(other.laneX - laneX) < 1.0 &&
          Math.abs(other.meter - candidate) < minSpacing,
      );
      if (!crowded) return candidate;
      candidate += minSpacing * 0.85;
    }
    return candidate;
  }

  public dispose(): void {
    for (const v of this.vehicles) {
      this.scene.remove(v.mesh);
      this.disposeMesh(v.mesh);
    }
    this.vehicles.length = 0;
    this.contactShadowTex.dispose();
    this.sharedMats.tireMat.dispose();
    this.sharedMats.chromeMat.dispose();
    this.sharedMats.glassMat.dispose();
    this.sharedMats.darkTrimMat.dispose();
    this.sharedMats.hlMat.dispose();
    this.sharedMats.tlMat.dispose();
    this.sharedMats.plateTex.dispose();
    this.sharedMats.truckBedTex.dispose();
  }
}
