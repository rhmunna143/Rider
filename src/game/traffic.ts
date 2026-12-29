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
    width: 2.35,
    height: 3.0,
    length: 9.2,
    speedMps: 18,
    colors: [0x1d4ed8, 0xb91c1c, 0x0f766e, 0xd97706],
  },
  truck: {
    width: 2.3,
    height: 2.75,
    length: 7.4,
    speedMps: 14.5,
    colors: [0xca8a04, 0x0e7490, 0x15803d],
  },
  cng: {
    width: 1.38,
    height: 1.65,
    length: 2.7,
    speedMps: 10.5,
    colors: [0x15803d, 0x16a34a], // iconic green CNG auto-rickshaw
  },
  easybike: {
    width: 1.3,
    height: 1.68,
    length: 2.9,
    speedMps: 7.8,
    colors: [0x0284c7, 0xe11d48, 0x7c3aed],
  },
  sedan: {
    width: 1.82,
    height: 1.4,
    length: 4.3,
    speedMps: 19.5,
    colors: [0xcbd5e1, 0x334155, 0xf8fafc, 0x991b1b],
  },
  microbus: {
    width: 1.92,
    height: 2.05,
    length: 4.9,
    speedMps: 17.5,
    colors: [0xf1f5f9, 0x94a3b8],
  },
  motorcycle: {
    width: 0.72,
    height: 1.48,
    length: 1.95,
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

function createVehicleMesh(
  kind: VehicleKind,
  color: number,
  contactShadowTex: THREE.CanvasTexture,
): THREE.Group {
  const spec = VEHICLE_SPECS[kind];
  const group = new THREE.Group();

  // Soft Gaussian contact shadow decal directly beneath every vehicle (grounds traffic instantly!)
  const shadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    opacity: kind === 'motorcycle' ? 0.72 : 0.85,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(spec.width * 1.48, spec.length * 1.24),
    shadowMat,
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  group.add(shadow);

  if (kind === 'motorcycle') {
    const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.35 });
    const riderMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0x78553b, roughness: 0.8 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9 });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.42, 1.35), bodyMat);
    frame.position.y = 0.56;
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.52, 0.28), riderMat);
    torso.position.set(0, 1.05, -0.08);
    torso.rotation.x = 0.22;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), skinMat);
    head.position.set(0, 1.46, 0.02);
    const wGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.12, 10);
    wGeo.rotateZ(Math.PI / 2);
    const fWheel = new THREE.Mesh(wGeo, tireMat);
    fWheel.position.set(0, 0.28, 0.62);
    const rWheel = new THREE.Mesh(wGeo, tireMat);
    rWheel.position.set(0, 0.28, -0.62);
    const hl = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.1, 0.06),
      new THREE.MeshBasicMaterial({ color: 0xfef08a }),
    );
    hl.position.set(0, 0.78, 0.72);
    group.add(frame, torso, head, fWheel, rWheel, hl);
    return group;
  }

  const bodyMat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.45,
    metalness: 0.2,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x334155, // realistic sky-tinted bus/car glass (not solid black)
    roughness: 0.18,
    metalness: 0.55,
  });
  const wheelMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.9,
  });
  const lightFrontMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const lightRearMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

  // Lower chassis
  const lowerH = spec.height * (kind === 'sedan' ? 0.52 : 0.65);
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(spec.width, lowerH, spec.length),
    bodyMat,
  );
  body.position.y = lowerH / 2 + 0.34;
  body.castShadow = false;
  group.add(body);

  // Upper cabin for sedan / truck / cng
  if (kind === 'sedan') {
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(spec.width * 0.86, spec.height * 0.42, spec.length * 0.52),
      bodyMat,
    );
    cabin.position.set(0, lowerH + 0.34 + spec.height * 0.21, -0.1);
    group.add(cabin);
  } else if (kind === 'truck') {
    const cab = new THREE.Mesh(
      new THREE.BoxGeometry(spec.width * 0.94, spec.height * 0.52, spec.length * 0.28),
      new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.5 }),
    );
    cab.position.set(0, spec.height * 0.44 + 0.34, spec.length * 0.35);
    group.add(cab);
  } else {
    const topBand = new THREE.Mesh(
      new THREE.BoxGeometry(spec.width * 0.96, spec.height * 0.26, spec.length * 0.96),
      glassMat,
    );
    topBand.position.set(0, lowerH + 0.34 + spec.height * 0.12, 0);
    group.add(topBand);

    // Matching colored roof cap above window band
    const roofCap = new THREE.Mesh(
      new THREE.BoxGeometry(spec.width * 0.99, spec.height * 0.1, spec.length * 0.99),
      bodyMat,
    );
    roofCap.position.set(0, lowerH + 0.34 + spec.height * 0.29, 0);
    group.add(roofCap);
  }

  // Headlights (+Z in vehicle local space faces forward)
  for (const sx of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.08), lightFrontMat);
    hl.position.set(sx * (spec.width * 0.34), 0.72, spec.length / 2 + 0.02);
    group.add(hl);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.08), lightRearMat);
    tl.position.set(sx * (spec.width * 0.34), 0.74, -spec.length / 2 - 0.02);
    group.add(tl);
  }

  // Wheels
  const wheelR = kind === 'bus' || kind === 'truck' ? 0.42 : 0.28;
  const wheelGeo = new THREE.CylinderGeometry(wheelR, wheelR, 0.22, 10);
  wheelGeo.rotateZ(Math.PI / 2);
  const zOffsets =
    kind === 'cng'
      ? [spec.length * 0.36, -spec.length * 0.34]
      : [spec.length * 0.32, -spec.length * 0.32];
  for (const zOff of zOffsets) {
    for (const sx of [-1, 1]) {
      const wheel = new THREE.Mesh(wheelGeo, wheelMat);
      wheel.position.set(sx * (spec.width / 2 - 0.04), wheelR, zOff);
      group.add(wheel);
    }
  }

  return group;
}

/**
 * Manages left-hand Bangladeshi highway traffic, recycling vehicles ahead of the
 * rider and detecting collisions & near misses accurately.
 */
export class TrafficManager {
  private readonly scene: THREE.Scene;
  private readonly spline: TrackSpline;
  private readonly density: number;
  private readonly vehicles: TrafficVehicle[] = [];
  private readonly contactShadowTex: THREE.CanvasTexture;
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
    // Oncoming mix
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
    const mesh = createVehicleMesh(kind, color, this.contactShadowTex);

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
          if (m && !disposedMats.has(m)) {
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

    // Progressive density boost as player progresses toward Meherpur
    const progressRatio = Math.min(1, playerMeter / this.trackLength);
    const minSpacing = 44 - progressRatio * 10;

    for (const v of this.vehicles) {
      v.hitCooldown = Math.max(0, v.hitCooldown - dt);
      v.meter += v.direction * v.speedMps * dt;

      // Recycle vehicles far behind or far ahead of rider
      if (v.meter < playerMeter - 55 || v.meter > playerMeter + 560) {
        const targetAhead =
          playerMeter + 260 + Math.random() * 240;
        if (targetAhead < this.trackLength - 20) {
          v.meter = this.findSafeSpawnMeter(targetAhead, v.laneX, minSpacing);
          v.nearMissAwarded = false;
          v.hitCooldown = 0;
        }
      }

      // Update world transform along spline
      const s = this.spline.sampleInto(v.meter, this.tmpSample);
      v.mesh.position
        .copy(s.position)
        .addScaledVector(s.right, v.laneX);
      const yaw =
        v.direction === 1
          ? Math.atan2(s.forward.x, s.forward.z)
          : Math.atan2(-s.forward.x, -s.forward.z);
      v.mesh.rotation.y = yaw;

      // Collision & near-miss checks against player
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

  private findSafeSpawnMeter(base: number, laneX: number, minSpacing: number): number {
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
  }
}
