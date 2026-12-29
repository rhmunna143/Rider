import * as THREE from 'three';
import type { GraphicsPreset, TrackManifest } from './types';

export const ROAD_HALF_WIDTH = 5.5;
export const SHOULDER_WIDTH = 2.8;
export const VERGE_WIDTH = 34;
export const CHUNK_LENGTH = 250;

export interface RoadSample {
  position: THREE.Vector3;
  forward: THREE.Vector3;
  right: THREE.Vector3;
  up: THREE.Vector3;
  bank: number;
}

const WORLD_UP = new THREE.Vector3(0, 1, 0);

/**
 * Uniform arc-length spline sampler built from a TrackManifest.
 */
export class TrackSpline {
  public readonly curve: THREE.CatmullRomCurve3;
  public readonly totalLength: number;
  private readonly samples: RoadSample[] = [];
  private readonly bankProfile: number[];
  private readonly sampleStep = 2; // metres per cached sample

  constructor(manifest: TrackManifest) {
    const pts = manifest.splinePoints.map(
      (p) => new THREE.Vector3(p.x, p.y, p.z),
    );
    this.curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.45);
    this.totalLength = Math.max(
      manifest.distanceKm * 1000,
      this.curve.getLength(),
    );
    this.bankProfile = manifest.splinePoints.map((p) => p.bank ?? 0);

    const count = Math.ceil(this.totalLength / this.sampleStep) + 2;
    const rawLen = this.curve.getLength();

    for (let i = 0; i <= count; i += 1) {
      const dist = Math.min(rawLen, i * this.sampleStep);
      const u = Math.min(1, Math.max(0, dist / rawLen));
      const pos = this.curve.getPointAt(u);
      const tan = this.curve.getTangentAt(u).normalize();
      const right = new THREE.Vector3().crossVectors(tan, WORLD_UP).normalize();
      const up = new THREE.Vector3().crossVectors(right, tan).normalize();

      // Interpolate bank angle
      const idxFloat = u * Math.max(0, this.bankProfile.length - 1);
      const idx0 = Math.floor(idxFloat);
      const idx1 = Math.min(this.bankProfile.length - 1, idx0 + 1);
      const frac = idxFloat - idx0;
      const bank =
        (this.bankProfile[idx0] ?? 0) * (1 - frac) +
        (this.bankProfile[idx1] ?? 0) * frac;

      this.samples.push({ position: pos, forward: tan, right, up, bank });
    }
  }

  public sampleInto(distanceMeter: number, out: RoadSample): RoadSample {
    const clamped = Math.max(
      0,
      Math.min((this.samples.length - 1) * this.sampleStep, distanceMeter),
    );
    const f = clamped / this.sampleStep;
    const i0 = Math.floor(f);
    const i1 = Math.min(this.samples.length - 1, i0 + 1);
    const t = f - i0;
    const a = this.samples[i0];
    const b = this.samples[i1];

    out.position.lerpVectors(a.position, b.position, t);
    out.forward.lerpVectors(a.forward, b.forward, t).normalize();
    out.right.lerpVectors(a.right, b.right, t).normalize();
    out.up.lerpVectors(a.up, b.up, t).normalize();
    out.bank = a.bank + (b.bank - a.bank) * t;
    return out;
  }

  public toWorld(
    distanceMeter: number,
    lateralOffset: number,
    heightOffset: number,
    target: THREE.Vector3,
    tmpSample?: RoadSample,
  ): THREE.Vector3 {
    const s =
      tmpSample ?? {
        position: new THREE.Vector3(),
        forward: new THREE.Vector3(),
        right: new THREE.Vector3(),
        up: new THREE.Vector3(),
        bank: 0,
      };
    this.sampleInto(distanceMeter, s);
    return target
      .copy(s.position)
      .addScaledVector(s.right, lateralOffset)
      .addScaledVector(WORLD_UP, heightOffset);
  }
}

function makeSignTexture(text: string, bg: string, fg: string, sub?: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = fg;
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, 500, 116);
    ctx.fillStyle = fg;
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text.slice(0, 26), 256, sub ? 48 : 64);
    if (sub) {
      ctx.font = '600 24px system-ui, sans-serif';
      ctx.globalAlpha = 0.88;
      ctx.fillText(sub.slice(0, 34), 256, 92);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildRibbonGeometry(
  spline: TrackSpline,
  startM: number,
  endM: number,
  leftOff: number,
  rightOff: number,
  yOff: number,
  step = 10,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const sample: RoadSample = {
    position: new THREE.Vector3(),
    forward: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
    bank: 0,
  };
  const pL = new THREE.Vector3();
  const pR = new THREE.Vector3();

  let row = 0;
  for (let d = startM; d <= endM + 0.001; d += step) {
    const dist = Math.min(endM, d);
    spline.sampleInto(dist, sample);
    pL.copy(sample.position)
      .addScaledVector(sample.right, leftOff)
      .addScaledVector(WORLD_UP, yOff);
    pR.copy(sample.position)
      .addScaledVector(sample.right, rightOff)
      .addScaledVector(WORLD_UP, yOff);

    positions.push(pL.x, pL.y, pL.z, pR.x, pR.y, pR.z);
    const v = dist / 18;
    uvs.push(0, v, 1, v);

    if (row > 0) {
      const a = (row - 1) * 2;
      const b = a + 1;
      const c = a + 2;
      const e = a + 3;
      indices.push(a, b, c, b, e, c);
    }
    row += 1;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

interface ChunkEntry {
  index: number;
  group: THREE.Group;
  disposables: Array<{ dispose: () => void }>;
}

/**
 * Streams highway chunks ahead of the rider and disposes chunks behind so
 * memory remains flat across the entire 10 km corridor.
 */
export class RoadStreamer {
  private readonly scene: THREE.Scene;
  private readonly manifest: TrackManifest;
  public readonly spline: TrackSpline;
  private readonly chunks = new Map<number, ChunkEntry>();
  private readonly totalChunks: number;
  private preset: GraphicsPreset;

  // Shared materials (kept alive for lifetime of streamer)
  private readonly asphaltMat: THREE.MeshStandardMaterial;
  private readonly roughRoadMat: THREE.MeshStandardMaterial;
  private readonly bridgeDeckMat: THREE.MeshStandardMaterial;
  private readonly shoulderMat: THREE.MeshStandardMaterial;
  private readonly grassMat: THREE.MeshStandardMaterial;
  private readonly lineWhiteMat: THREE.MeshBasicMaterial;
  private readonly lineYellowMat: THREE.MeshBasicMaterial;
  private readonly trunkMat: THREE.MeshStandardMaterial;
  private readonly foliageMat: THREE.MeshStandardMaterial;
  private readonly poleMat: THREE.MeshStandardMaterial;
  private readonly concreteMat: THREE.MeshStandardMaterial;

  // Shared geometries for instanced roadside props
  private readonly trunkGeo = new THREE.CylinderGeometry(0.24, 0.34, 4.2, 6);
  private readonly foliageGeo = new THREE.DodecahedronGeometry(2.3, 0);
  private readonly poleGeo = new THREE.CylinderGeometry(0.09, 0.12, 7.2, 5);

  private readonly tmpSample: RoadSample = {
    position: new THREE.Vector3(),
    forward: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
    bank: 0,
  };

  constructor(
    scene: THREE.Scene,
    manifest: TrackManifest,
    preset: GraphicsPreset,
  ) {
    this.scene = scene;
    this.manifest = manifest;
    this.preset = preset;
    this.spline = new TrackSpline(manifest);
    this.totalChunks = Math.ceil((manifest.distanceKm * 1000 + 200) / CHUNK_LENGTH);

    this.asphaltMat = new THREE.MeshStandardMaterial({
      color: 0x2f333a,
      roughness: 0.92,
      metalness: 0.04,
    });
    this.roughRoadMat = new THREE.MeshStandardMaterial({
      color: 0x4b4640,
      roughness: 0.97,
    });
    this.bridgeDeckMat = new THREE.MeshStandardMaterial({
      color: 0x525866,
      roughness: 0.85,
    });
    this.shoulderMat = new THREE.MeshStandardMaterial({
      color: 0x8b6242, // warm Bangladeshi red-clay roadside dirt
      roughness: 1,
    });
    this.grassMat = new THREE.MeshStandardMaterial({
      color: 0x426b36, // lush rural Bengal greenery
      roughness: 1,
    });
    this.lineWhiteMat = new THREE.MeshBasicMaterial({ color: 0xf1f5f9 });
    this.lineYellowMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    this.trunkMat = new THREE.MeshStandardMaterial({
      color: 0x5c4033,
      roughness: 0.95,
    });
    this.foliageMat = new THREE.MeshStandardMaterial({
      color: 0x2d6a2e,
      roughness: 0.9,
    });
    this.poleMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.75,
    });
    this.concreteMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.85,
    });
  }

  public setPreset(preset: GraphicsPreset): void {
    this.preset = preset;
  }

  public update(riderMeter: number): void {
    const currentChunk = Math.floor(Math.max(0, riderMeter) / CHUNK_LENGTH);
    const aheadCount =
      this.preset === 'low' ? 2 : this.preset === 'balanced' ? 3 : 4;
    const minKeep = Math.max(0, currentChunk - 1);
    const maxLoad = Math.min(this.totalChunks - 1, currentChunk + aheadCount);

    // Dispose passed chunks
    for (const [idx, entry] of this.chunks.entries()) {
      if (idx < minKeep || idx > maxLoad) {
        this.scene.remove(entry.group);
        for (const d of entry.disposables) d.dispose();
        this.chunks.delete(idx);
      }
    }

    // Load upcoming chunks
    for (let idx = minKeep; idx <= maxLoad; idx += 1) {
      if (!this.chunks.has(idx)) {
        const chunk = this.buildChunk(idx);
        this.chunks.set(idx, chunk);
        this.scene.add(chunk.group);
      }
    }
  }

  private buildChunk(index: number): ChunkEntry {
    const startM = index * CHUNK_LENGTH;
    const endM = Math.min(
      this.manifest.distanceKm * 1000 + 200,
      startM + CHUNK_LENGTH,
    );
    const group = new THREE.Group();
    const disposables: Array<{ dispose: () => void }> = [];

    const hasBridge = this.manifest.landmarks.some(
      (l) => l.type === 'bridge' && l.atMeter >= startM && l.atMeter <= endM,
    );
    const isRoughStretch = index % 5 === 3;

    // 1. Wide rural green verge
    const grassGeo = buildRibbonGeometry(
      this.spline,
      startM,
      endM,
      -VERGE_WIDTH,
      VERGE_WIDTH,
      -0.14,
      20,
    );
    disposables.push(grassGeo);
    const grassMesh = new THREE.Mesh(grassGeo, this.grassMat);
    grassMesh.receiveShadow = this.preset !== 'low';
    group.add(grassMesh);

    // 2. Red-soil dirt shoulders
    const leftShGeo = buildRibbonGeometry(
      this.spline,
      startM,
      endM,
      -ROAD_HALF_WIDTH - SHOULDER_WIDTH,
      -ROAD_HALF_WIDTH,
      -0.04,
      12,
    );
    const rightShGeo = buildRibbonGeometry(
      this.spline,
      startM,
      endM,
      ROAD_HALF_WIDTH,
      ROAD_HALF_WIDTH + SHOULDER_WIDTH,
      -0.04,
      12,
    );
    disposables.push(leftShGeo, rightShGeo);
    group.add(new THREE.Mesh(leftShGeo, this.shoulderMat));
    group.add(new THREE.Mesh(rightShGeo, this.shoulderMat));

    // 3. Main asphalt / bridge / rough road surface
    const roadGeo = buildRibbonGeometry(
      this.spline,
      startM,
      endM,
      -ROAD_HALF_WIDTH,
      ROAD_HALF_WIDTH,
      0,
      10,
    );
    disposables.push(roadGeo);
    const roadMat = hasBridge
      ? this.bridgeDeckMat
      : isRoughStretch
        ? this.roughRoadMat
        : this.asphaltMat;
    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.receiveShadow = this.preset !== 'low';
    group.add(roadMesh);

    // 4. Solid road edge lines
    for (const edgeSide of [-1, 1]) {
      const edgeX = edgeSide * (ROAD_HALF_WIDTH - 0.18);
      const edgeGeo = buildRibbonGeometry(
        this.spline,
        startM,
        endM,
        edgeX - 0.08,
        edgeX + 0.08,
        0.025,
        10,
      );
      disposables.push(edgeGeo);
      group.add(new THREE.Mesh(edgeGeo, this.lineWhiteMat));
    }

    // 5. Dashed yellow center divider (keeps left-hand traffic unmistakably clear)
    for (let d = startM; d < endM; d += 12) {
      const dashEnd = Math.min(endM, d + 5.5);
      const dashGeo = buildRibbonGeometry(
        this.spline,
        d,
        dashEnd,
        -0.09,
        0.09,
        0.03,
        5.5,
      );
      disposables.push(dashGeo);
      group.add(new THREE.Mesh(dashGeo, this.lineYellowMat));
    }

    // 6. Instanced trees & electric poles
    const treeStep = this.preset === 'low' ? 32 : this.preset === 'balanced' ? 22 : 16;
    const treeMatrices: Array<{ trunk: THREE.Matrix4; canopy: THREE.Matrix4 }> = [];
    const dummy = new THREE.Object3D();

    for (let d = startM + 6; d < endM; d += treeStep) {
      for (const side of [-1, 1]) {
        const seed = Math.sin(d * 0.17 + side * 4.3);
        const lateral = side * (ROAD_HALF_WIDTH + SHOULDER_WIDTH + 6.2 + Math.abs(seed) * 9);
        const pos = this.spline.toWorld(d, lateral, 0, new THREE.Vector3(), this.tmpSample);
        const scale = 0.8 + Math.abs(Math.cos(d * 0.09 + side)) * 0.7;

        dummy.position.set(pos.x, pos.y + 1.9 * scale, pos.z);
        dummy.rotation.set(0, seed * Math.PI, 0);
        dummy.scale.set(scale, scale, scale);
        dummy.updateMatrix();
        const trunkMat = dummy.matrix.clone();

        dummy.position.set(pos.x, pos.y + 4.9 * scale, pos.z);
        dummy.rotation.set(seed * 0.2, seed * Math.PI, 0);
        dummy.scale.set(scale * 1.15, scale * 0.9, scale * 1.15);
        dummy.updateMatrix();
        const canopyMat = dummy.matrix.clone();

        treeMatrices.push({ trunk: trunkMat, canopy: canopyMat });
      }
    }

    if (treeMatrices.length > 0) {
      const trunks = new THREE.InstancedMesh(
        this.trunkGeo,
        this.trunkMat,
        treeMatrices.length,
      );
      const canopies = new THREE.InstancedMesh(
        this.foliageGeo,
        this.foliageMat,
        treeMatrices.length,
      );
      treeMatrices.forEach((m, i) => {
        trunks.setMatrixAt(i, m.trunk);
        canopies.setMatrixAt(i, m.canopy);
      });
      trunks.instanceMatrix.needsUpdate = true;
      canopies.instanceMatrix.needsUpdate = true;
      group.add(trunks, canopies);
    }

    // Electric utility poles on the left side
    const polePositions: THREE.Matrix4[] = [];
    for (let d = startM + 20; d < endM; d += 50) {
      const pos = this.spline.toWorld(
        d,
        -(ROAD_HALF_WIDTH + SHOULDER_WIDTH + 1.4),
        0,
        new THREE.Vector3(),
        this.tmpSample,
      );
      dummy.position.set(pos.x, pos.y + 3.5, pos.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      polePositions.push(dummy.matrix.clone());
    }
    if (polePositions.length > 0) {
      const poles = new THREE.InstancedMesh(
        this.poleGeo,
        this.poleMat,
        polePositions.length,
      );
      polePositions.forEach((m, i) => poles.setMatrixAt(i, m));
      poles.instanceMatrix.needsUpdate = true;
      group.add(poles);
    }

    // 7. Kilometre milestones (white/emerald Bangladeshi highway posts)
    const firstKm = Math.ceil(startM / 1000);
    const lastKm = Math.floor(endM / 1000);
    for (let km = firstKm; km <= lastKm; km += 1) {
      if (km === 0 || km > this.manifest.distanceKm) continue;
      const dist = km * 1000;
      if (dist < startM || dist >= endM) continue;
      const s = this.spline.sampleInto(dist, this.tmpSample);
      const stoneGroup = new THREE.Group();
      const post = new THREE.Mesh(
        new THREE.BoxGeometry(0.65, 1.35, 0.22),
        this.concreteMat,
      );
      post.position.y = 0.68;
      stoneGroup.add(post);

      const capMat = new THREE.MeshBasicMaterial({ color: 0x059669 });
      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(0.68, 0.34, 0.24),
        capMat,
      );
      cap.position.y = 1.2;
      stoneGroup.add(cap);
      disposables.push(post.geometry, cap.geometry, capMat);

      stoneGroup.position
        .copy(s.position)
        .addScaledVector(s.right, -(ROAD_HALF_WIDTH + 1.1));
      stoneGroup.lookAt(stoneGroup.position.clone().add(s.forward));
      group.add(stoneGroup);
    }

    // 8. Landmarks inside this chunk
    for (const lm of this.manifest.landmarks) {
      if (lm.atMeter < startM || lm.atMeter >= endM) continue;
      const built = this.buildLandmark(lm);
      group.add(built.group);
      disposables.push(...built.disposables);
    }

    return { index, group, disposables };
  }

  private buildLandmark(lm: TrackManifest['landmarks'][number]): {
    group: THREE.Group;
    disposables: Array<{ dispose: () => void }>;
  } {
    const group = new THREE.Group();
    const disposables: Array<{ dispose: () => void }> = [];
    const s = this.spline.sampleInto(lm.atMeter, this.tmpSample);
    const sideSign = lm.side === 'left' ? -1 : 1;

    group.position.copy(s.position);
    const yaw = Math.atan2(s.forward.x, s.forward.z);
    group.rotation.y = yaw;

    if (lm.type === 'gate') {
      const isFinish = lm.atMeter >= this.manifest.distanceKm * 1000 - 100;
      const pillarMat = new THREE.MeshStandardMaterial({
        color: isFinish ? 0x047857 : 0x0f766e,
        roughness: 0.55,
      });
      const pillarGeo = new THREE.BoxGeometry(1.1, 7.6, 1.1);
      disposables.push(pillarMat, pillarGeo);

      for (const sx of [-1, 1]) {
        const pillar = new THREE.Mesh(pillarGeo, pillarMat);
        pillar.position.set(sx * (ROAD_HALF_WIDTH + 1.1), 3.8, 0);
        group.add(pillar);
      }

      const bannerTex = makeSignTexture(
        isFinish ? 'MEHERPUR FINISH' : lm.label ?? 'KUSHTIA START',
        isFinish ? '#064e3b' : '#7c2d12',
        isFinish ? '#fde047' : '#fef3c7',
        isFinish ? '10 KM JOURNEY COMPLETE' : 'KEEP LEFT • RIDE SAFE',
      );
      const bannerMat = new THREE.MeshBasicMaterial({ map: bannerTex });
      const bannerGeo = new THREE.BoxGeometry(
        (ROAD_HALF_WIDTH + 1.4) * 2,
        2.1,
        0.5,
      );
      disposables.push(bannerTex, bannerMat, bannerGeo);
      const banner = new THREE.Mesh(bannerGeo, bannerMat);
      banner.position.set(0, 6.7, 0);
      group.add(banner);
    } else if (lm.type === 'tea_stall') {
      const stallX = sideSign * (ROAD_HALF_WIDTH + SHOULDER_WIDTH + 3.2);
      const wallGeo = new THREE.BoxGeometry(4.4, 2.5, 3.2);
      const wallMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.9 });
      const roofGeo = new THREE.BoxGeometry(5.2, 0.25, 4.1);
      const roofMat = new THREE.MeshStandardMaterial({ color: 0x0e7490, metalness: 0.35, roughness: 0.55 });
      const awningGeo = new THREE.BoxGeometry(4.8, 0.14, 1.8);
      const awningMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.8 });
      disposables.push(wallGeo, wallMat, roofGeo, roofMat, awningGeo, awningMat);

      const wall = new THREE.Mesh(wallGeo, wallMat);
      wall.position.set(stallX, 1.25, 0);
      const roof = new THREE.Mesh(roofGeo, roofMat);
      roof.position.set(stallX, 2.65, 0);
      const awning = new THREE.Mesh(awningGeo, awningMat);
      awning.position.set(stallX - sideSign * 1.4, 2.1, 0);
      awning.rotation.z = sideSign * 0.2;
      group.add(wall, roof, awning);
    } else if (lm.type === 'bus_stop') {
      const x = sideSign * (ROAD_HALF_WIDTH + SHOULDER_WIDTH + 2.4);
      const shelterGeo = new THREE.BoxGeometry(2.6, 2.9, 6.2);
      const shelterMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.65 });
      const roofGeo = new THREE.BoxGeometry(3.4, 0.3, 6.8);
      const roofMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
      disposables.push(shelterGeo, shelterMat, roofGeo, roofMat);

      const shelter = new THREE.Mesh(shelterGeo, shelterMat);
      shelter.position.set(x, 1.45, 0);
      const roof = new THREE.Mesh(roofGeo, roofMat);
      roof.position.set(x, 3.05, 0);
      group.add(shelter, roof);
    } else if (lm.type === 'market') {
      const colors = [0xbe123c, 0x0369a1, 0xd97706, 0x047857];
      for (let i = 0; i < 4; i += 1) {
        const z = -12 + i * 8;
        const x = sideSign * (ROAD_HALF_WIDTH + SHOULDER_WIDTH + 4.4);
        const shopGeo = new THREE.BoxGeometry(4.8, 3.4 + (i % 2) * 0.8, 6.2);
        const shopMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.9 });
        const tarpGeo = new THREE.BoxGeometry(2.4, 0.16, 6.0);
        const tarpMat = new THREE.MeshStandardMaterial({ color: colors[i], roughness: 0.75 });
        disposables.push(shopGeo, shopMat, tarpGeo, tarpMat);

        const shop = new THREE.Mesh(shopGeo, shopMat);
        shop.position.set(x, (3.4 + (i % 2) * 0.8) / 2, z);
        const tarp = new THREE.Mesh(tarpGeo, tarpMat);
        tarp.position.set(x - sideSign * 2.8, 2.35, z);
        tarp.rotation.z = sideSign * 0.25;
        group.add(shop, tarp);
      }
      if (lm.label) {
        const tex = makeSignTexture(lm.label.toUpperCase(), '#1e293b', '#f8fafc');
        const mat = new THREE.MeshBasicMaterial({ map: tex });
        const geo = new THREE.BoxGeometry(0.3, 1.4, 7.2);
        disposables.push(tex, mat, geo);
        const sign = new THREE.Mesh(geo, mat);
        sign.position.set(sideSign * (ROAD_HALF_WIDTH + SHOULDER_WIDTH + 1.8), 4.6, 0);
        group.add(sign);
      }
    } else if (lm.type === 'bridge') {
      const railGeo = new THREE.BoxGeometry(0.45, 1.15, 76);
      const railMat = new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.7 });
      const waterGeo = new THREE.PlaneGeometry(140, 44);
      const waterMat = new THREE.MeshStandardMaterial({
        color: 0x0284c7,
        roughness: 0.2,
        metalness: 0.45,
      });
      disposables.push(railGeo, railMat, waterGeo, waterMat);

      for (const sx of [-1, 1]) {
        const rail = new THREE.Mesh(railGeo, railMat);
        rail.position.set(sx * (ROAD_HALF_WIDTH + 0.3), 0.58, 0);
        group.add(rail);
      }
      const water = new THREE.Mesh(waterGeo, waterMat);
      water.rotation.x = -Math.PI / 2;
      water.position.set(0, -1.65, 0);
      group.add(water);
    }

    return { group, disposables };
  }

  public dispose(): void {
    for (const entry of this.chunks.values()) {
      this.scene.remove(entry.group);
      for (const d of entry.disposables) d.dispose();
    }
    this.chunks.clear();
    this.asphaltMat.dispose();
    this.roughRoadMat.dispose();
    this.bridgeDeckMat.dispose();
    this.shoulderMat.dispose();
    this.grassMat.dispose();
    this.lineWhiteMat.dispose();
    this.lineYellowMat.dispose();
    this.trunkMat.dispose();
    this.foliageMat.dispose();
    this.poleMat.dispose();
    this.concreteMat.dispose();
    this.trunkGeo.dispose();
    this.foliageGeo.dispose();
    this.poleGeo.dispose();
  }
}
