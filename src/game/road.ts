import * as THREE from 'three';
import type { GraphicsPreset, TrackManifest } from './types';
import { createNormalMapFromCanvas } from './textures';

export const ROAD_HALF_WIDTH = 5.5;
export const SHOULDER_WIDTH = 3.1;
export const VERGE_WIDTH = 42;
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

/* ---------- Procedural photographic textures ---------- */

function createAsphaltTexture(): { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture } {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (ctx) {
    // Pale weathered grey-taupe highway asphalt (matches real Kushtia-Meherpur Hwy)
    ctx.fillStyle = '#736f68';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle darkened wheel tracks on both lanes
    const drawTrack = (cx: number, w: number, alpha: number) => {
      const grad = ctx.createLinearGradient(cx - w, 0, cx + w, 0);
      grad.addColorStop(0, 'rgba(42,40,37,0)');
      grad.addColorStop(0.5, `rgba(42,40,37,${alpha})`);
      grad.addColorStop(1, 'rgba(42,40,37,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(cx - w, 0, w * 2, 512);
    };
    drawTrack(110, 42, 0.22);
    drawTrack(175, 42, 0.16);
    drawTrack(335, 42, 0.16);
    drawTrack(402, 42, 0.22);

    // Fine aggregate mineral grain noise
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 16000; i += 1) {
      const x = Math.floor(rand() * 512);
      const y = Math.floor(rand() * 512);
      const v = Math.floor(82 + rand() * 58);
      ctx.fillStyle = `rgb(${v},${v - 2},${v - 6})`;
      ctx.fillRect(x, y, rand() > 0.7 ? 2 : 1, rand() > 0.7 ? 2 : 1);
    }

    // Subtle faded edge lines baked directly into asphalt edges for seamless look
    ctx.fillStyle = 'rgba(232,228,218,0.82)';
    ctx.fillRect(10, 0, 10, 512);
    ctx.fillRect(492, 0, 10, 512);

    // Subtle center weathered white line (dashed)
    ctx.fillStyle = 'rgba(236,232,222,0.84)';
    ctx.fillRect(252, 24, 8, 200);
    ctx.fillRect(252, 280, 8, 200);

    // Subtle asphalt repair patches
    ctx.fillStyle = 'rgba(72,69,65,0.28)';
    ctx.fillRect(92, 120, 68, 42);
    ctx.fillRect(360, 340, 58, 54);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const normalMap = createNormalMapFromCanvas(c, 1.35, false);
  normalMap.anisotropy = 4;
  return { map: tex, normalMap };
}

function createShoulderTexture(): { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture } {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#97886f'; // compacted dusty sandy soil
    ctx.fillRect(0, 0, 256, 256);
    let seed = 4242;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 6500; i += 1) {
      const x = Math.floor(rand() * 256);
      const y = Math.floor(rand() * 256);
      const tint = rand();
      if (tint < 0.14) {
        // stray olive grass tufts along soil edge
        ctx.fillStyle = 'rgba(78,94,48,0.45)';
        ctx.fillRect(x, y, 3, 2);
      } else {
        const b = Math.floor(110 + rand() * 52);
        ctx.fillStyle = `rgb(${b},${b - 13},${b - 32})`;
        ctx.fillRect(x, y, 2, 2);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  const normalMap = createNormalMapFromCanvas(c, 1.8, true);
  return { map: tex, normalMap };
}

function createGrassTexture(): { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture } {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#485831'; // authentic rural Bengal olive-moss ground
    ctx.fillRect(0, 0, 256, 256);
    let seed = 8888;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 7000; i += 1) {
      const x = Math.floor(rand() * 256);
      const y = Math.floor(rand() * 256);
      const g = Math.floor(66 + rand() * 44);
      ctx.fillStyle = `rgb(${Math.floor(g * 0.78)},${g},${Math.floor(g * 0.48)})`;
      ctx.fillRect(x, y, 3, 3);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  const normalMap = createNormalMapFromCanvas(c, 1.15, true);
  return { map: tex, normalMap };
}

function createTinRoofTexture(baseHex: string): { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture } {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 128, 128);
    for (let x = 0; x < 128; x += 8) {
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(x, 0, 3, 128);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(x + 3, 0, 2, 128);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const normalMap = createNormalMapFromCanvas(c, 2.8, true);
  return { map: tex, normalMap };
}

function createPlasterNormalMap(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 128, 128);
    let seed = 777;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 3200; i += 1) {
      const v = Math.floor(105 + rand() * 52);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(Math.floor(rand() * 128), Math.floor(rand() * 128), 3, 2);
    }
  }
  return createNormalMapFromCanvas(c, 1.4, true);
}

function makeSignTexture(
  text: string,
  bg: string,
  fg: string,
  sub?: string,
  isHighwayGate = false,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = isHighwayGate ? 192 : 160;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle weathered gradient
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0, 'rgba(255,255,255,0.08)');
    grad.addColorStop(1, 'rgba(0,0,0,0.14)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Reflective crisp white border
    ctx.strokeStyle = fg;
    ctx.lineWidth = isHighwayGate ? 10 : 8;
    ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);

    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (isHighwayGate) {
      ctx.font = 'bold 74px system-ui, sans-serif';
      ctx.fillText(text.slice(0, 22), canvas.width / 2, sub ? 74 : 96);
      if (sub) {
        ctx.font = '600 30px system-ui, sans-serif';
        ctx.globalAlpha = 0.92;
        ctx.fillText(sub.slice(0, 44), canvas.width / 2, 138);
      }
    } else {
      ctx.font = 'bold 54px system-ui, sans-serif';
      ctx.fillText(text.slice(0, 26), canvas.width / 2, sub ? 62 : 82);
      if (sub) {
        ctx.font = '600 26px system-ui, sans-serif';
        ctx.globalAlpha = 0.9;
        ctx.fillText(sub.slice(0, 34), canvas.width / 2, 118);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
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
  uvScale = 18,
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
  const distances: number[] = [];
  for (let d = startM; d < endM - 0.001; d += step) {
    distances.push(d);
  }
  distances.push(endM); // ALWAYS emit the exact end seam vertex so chunks never leave gaps!

  for (const dist of distances) {
    spline.sampleInto(dist, sample);
    pL.copy(sample.position)
      .addScaledVector(sample.right, leftOff)
      .addScaledVector(WORLD_UP, yOff);
    pR.copy(sample.position)
      .addScaledVector(sample.right, rightOff)
      .addScaledVector(WORLD_UP, yOff);

    positions.push(pL.x, pL.y, pL.z, pR.x, pR.y, pR.z);
    const v = dist / uvScale;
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

function buildCatenaryLine(
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  sag: number,
  mat: THREE.LineBasicMaterial,
): THREE.Line {
  const pts: THREE.Vector3[] = [];
  const segs = 8;
  for (let i = 0; i <= segs; i += 1) {
    const t = i / segs;
    const p = new THREE.Vector3().lerpVectors(p1, p2, t);
    p.y -= 4 * sag * t * (1 - t); // realistic catenary parabolic droop
    pts.push(p);
  }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  return new THREE.Line(geo, mat);
}

function createPalmCrownGeometry(): THREE.BufferGeometry {
  // Build a genuine 8-frond drooping palm crown silhouette instead of a flat cone
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const fronds = 8;

  for (let i = 0; i < fronds; i += 1) {
    const angle = (i / fronds) * Math.PI * 2 + (i % 2) * 0.14;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const px = -sinA; // perpendicular unit vector for frond width
    const pz = cosA;
    const droop = i % 2 === 0 ? 1.15 : 0.65;
    const len = 3.2 + (i % 3) * 0.35;
    const halfW = 0.42;

    const baseIdx = positions.length / 3;
    // 0: crown center, 1: mid-left, 2: mid-right, 3: drooping tip
    const midDist = len * 0.55;
    const midY = 0.45 - droop * 0.15;
    const tipY = -droop;

    positions.push(
      0, 0.25, 0,
      cosA * midDist + px * halfW, midY, sinA * midDist + pz * halfW,
      cosA * midDist - px * halfW, midY, sinA * midDist - pz * halfW,
      cosA * len, tipY, sinA * len,
    );
    for (let k = 0; k < 4; k += 1) normals.push(0, 1, 0);
    // Double-sided triangles so fronds stay visible from every angle
    indices.push(
      baseIdx, baseIdx + 1, baseIdx + 2,
      baseIdx + 1, baseIdx + 3, baseIdx + 2,
      baseIdx, baseIdx + 2, baseIdx + 1,
      baseIdx + 1, baseIdx + 2, baseIdx + 3,
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Streams photorealistic Bangladeshi highway chunks ahead of the rider:
 * textured weathered asphalt, dusty soil shoulders, double-sided utility poles
 * with sagging overhead power lines, tall palms + layered mango trees + shrubs,
 * overhead place gates, and real OSM named roadside shops/schools/tea stalls.
 */
export class RoadStreamer {
  private readonly scene: THREE.Scene;
  private readonly manifest: TrackManifest;
  public readonly spline: TrackSpline;
  private readonly chunks = new Map<number, ChunkEntry>();
  private readonly totalChunks: number;
  private preset: GraphicsPreset;

  // Shared textures & normal maps
  private readonly asphaltTex: THREE.CanvasTexture;
  private readonly asphaltNormalTex: THREE.CanvasTexture;
  private readonly shoulderTex: THREE.CanvasTexture;
  private readonly shoulderNormalTex: THREE.CanvasTexture;
  private readonly grassTex: THREE.CanvasTexture;
  private readonly grassNormalTex: THREE.CanvasTexture;
  private readonly tinGreyTex: THREE.CanvasTexture;
  private readonly tinGreyNormalTex: THREE.CanvasTexture;
  private readonly tinTealTex: THREE.CanvasTexture;
  private readonly tinTealNormalTex: THREE.CanvasTexture;
  private readonly plasterNormalTex: THREE.CanvasTexture;

  private readonly asphaltMat: THREE.MeshStandardMaterial;
  private readonly roughRoadMat: THREE.MeshStandardMaterial;
  private readonly bridgeDeckMat: THREE.MeshStandardMaterial;
  private readonly shoulderMat: THREE.MeshStandardMaterial;
  private readonly grassMat: THREE.MeshStandardMaterial;
  private readonly trunkMat: THREE.MeshStandardMaterial;
  private readonly palmTrunkMat: THREE.MeshStandardMaterial;
  private readonly foliageDarkMat: THREE.MeshStandardMaterial;
  private readonly foliageOliveMat: THREE.MeshStandardMaterial;
  private readonly bushMat: THREE.MeshStandardMaterial;
  private readonly poleMat: THREE.MeshStandardMaterial;
  private readonly crossArmMat: THREE.MeshStandardMaterial;
  private readonly wireMat: THREE.LineBasicMaterial;
  private readonly concreteMat: THREE.MeshStandardMaterial;
  private readonly plasterMat: THREE.MeshStandardMaterial;
  private readonly darkDoorMat: THREE.MeshStandardMaterial;

  // Shared geometries for instanced roadside props
  private readonly trunkGeo = new THREE.CylinderGeometry(0.22, 0.36, 4.4, 6);
  private readonly canopyGeo = new THREE.IcosahedronGeometry(2.5, 1);
  private readonly bushGeo = new THREE.DodecahedronGeometry(1.45, 0);
  private readonly palmTrunkGeo = new THREE.CylinderGeometry(0.14, 0.24, 11.2, 6);
  private readonly palmFrondGeo = createPalmCrownGeometry();
  private readonly poleGeo = new THREE.CylinderGeometry(0.1, 0.14, 8.8, 6);
  private readonly crossArmGeo = new THREE.BoxGeometry(2.4, 0.12, 0.14);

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

    const asphaltPack = createAsphaltTexture();
    const shoulderPack = createShoulderTexture();
    const grassPack = createGrassTexture();
    const tinGreyPack = createTinRoofTexture('#646b73');
    const tinTealPack = createTinRoofTexture('#375a63');

    this.asphaltTex = asphaltPack.map;
    this.asphaltNormalTex = asphaltPack.normalMap;
    this.shoulderTex = shoulderPack.map;
    this.shoulderNormalTex = shoulderPack.normalMap;
    this.grassTex = grassPack.map;
    this.grassNormalTex = grassPack.normalMap;
    this.tinGreyTex = tinGreyPack.map;
    this.tinGreyNormalTex = tinGreyPack.normalMap;
    this.tinTealTex = tinTealPack.map;
    this.tinTealNormalTex = tinTealPack.normalMap;
    this.plasterNormalTex = createPlasterNormalMap();

    this.asphaltMat = new THREE.MeshStandardMaterial({
      map: this.asphaltTex,
      normalMap: this.asphaltNormalTex,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.88,
      metalness: 0.06,
      envMapIntensity: 0.65,
    });
    this.roughRoadMat = new THREE.MeshStandardMaterial({
      map: this.asphaltTex,
      normalMap: this.asphaltNormalTex,
      normalScale: new THREE.Vector2(1.5, 1.5),
      color: 0xd0c6b8,
      roughness: 0.96,
    });
    this.bridgeDeckMat = new THREE.MeshStandardMaterial({
      map: this.asphaltTex,
      normalMap: this.asphaltNormalTex,
      normalScale: new THREE.Vector2(0.7, 0.7),
      color: 0xd6dbe2,
      roughness: 0.84,
      metalness: 0.08,
    });
    this.shoulderMat = new THREE.MeshStandardMaterial({
      map: this.shoulderTex,
      normalMap: this.shoulderNormalTex,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughness: 0.98,
    });
    this.grassMat = new THREE.MeshStandardMaterial({
      map: this.grassTex,
      normalMap: this.grassNormalTex,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughness: 0.98,
    });
    this.trunkMat = new THREE.MeshStandardMaterial({
      color: 0x4f3d2e,
      roughness: 0.96,
    });
    this.palmTrunkMat = new THREE.MeshStandardMaterial({
      color: 0x5c4a3a,
      roughness: 0.96,
    });
    this.foliageDarkMat = new THREE.MeshStandardMaterial({
      color: 0x4e6632, // lifted rural mango shade green (prevents black silhouettes)
      roughness: 0.9,
    });
    this.foliageOliveMat = new THREE.MeshStandardMaterial({
      color: 0x6c843f, // sunlit olive canopy highlights
      roughness: 0.88,
    });
    this.bushMat = new THREE.MeshStandardMaterial({
      color: 0x4c662e,
      roughness: 0.94,
    });
    this.poleMat = new THREE.MeshStandardMaterial({
      color: 0x8b8e8d, // weathered concrete utility pole
      roughness: 0.86,
    });
    this.crossArmMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.72,
      metalness: 0.3,
    });
    this.wireMat = new THREE.LineBasicMaterial({
      color: 0x26292d,
      transparent: true,
      opacity: 0.72,
    });
    this.concreteMat = new THREE.MeshStandardMaterial({
      color: 0xd4d0c7,
      roughness: 0.86,
    });
    this.plasterMat = new THREE.MeshStandardMaterial({
      color: 0xc2bbb0, // weathered brick/cement roadside wall with stucco normal relief
      normalMap: this.plasterNormalTex,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughness: 0.94,
    });
    this.darkDoorMat = new THREE.MeshStandardMaterial({
      color: 0x1c1917,
      roughness: 0.9,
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

    for (const [idx, entry] of this.chunks.entries()) {
      if (idx < minKeep || idx > maxLoad) {
        this.scene.remove(entry.group);
        for (const d of entry.disposables) d.dispose();
        this.chunks.delete(idx);
      }
    }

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
    const isRoughStretch = index % 6 === 4;

    // 1. Wide rural Bengal grass verge (exact chunk endpoints now guarantee zero gaps)
    const grassGeo = buildRibbonGeometry(
      this.spline,
      startM,
      endM,
      -VERGE_WIDTH,
      VERGE_WIDTH,
      -0.14,
      20,
      16,
    );
    disposables.push(grassGeo);
    const grassMesh = new THREE.Mesh(grassGeo, this.grassMat);
    grassMesh.receiveShadow = this.preset !== 'low';
    group.add(grassMesh);

    // 2. Warm dusty compacted dirt shoulders (step matches road so zero clipping on slopes)
    const leftShGeo = buildRibbonGeometry(
      this.spline,
      startM,
      endM,
      -ROAD_HALF_WIDTH - SHOULDER_WIDTH,
      -ROAD_HALF_WIDTH,
      -0.015,
      10,
      14,
    );
    const rightShGeo = buildRibbonGeometry(
      this.spline,
      startM,
      endM,
      ROAD_HALF_WIDTH,
      ROAD_HALF_WIDTH + SHOULDER_WIDTH,
      -0.015,
      10,
      14,
    );
    disposables.push(leftShGeo, rightShGeo);
    group.add(new THREE.Mesh(leftShGeo, this.shoulderMat));
    group.add(new THREE.Mesh(rightShGeo, this.shoulderMat));

    // 3. Textured weathered asphalt road (with white edge + dashed center baked into UV texture!)
    const roadGeo = buildRibbonGeometry(
      this.spline,
      startM,
      endM,
      -ROAD_HALF_WIDTH,
      ROAD_HALF_WIDTH,
      0,
      10,
      18,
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

    // 4. Instanced lush tree mix (branching olive/dark mango trees + tall silhouette palms + roadside shrubs!)
    const dummy = new THREE.Object3D();
    const treeStep = this.preset === 'low' ? 28 : this.preset === 'balanced' ? 19 : 14;
    const trunkMats: THREE.Matrix4[] = [];
    const darkCanopyMats: THREE.Matrix4[] = [];
    const oliveCanopyMats: THREE.Matrix4[] = [];
    const palmTrunkMats: THREE.Matrix4[] = [];
    const palmFrondMats: THREE.Matrix4[] = [];
    const bushMats: THREE.Matrix4[] = [];

    for (let d = startM + 5; d < endM; d += treeStep) {
      for (const side of [-1, 1]) {
        // Leave slight clearing near major roadside shops/gates so signs stay super legible
        const nearLandmark = this.manifest.landmarks.some(
          (l) => Math.abs(l.atMeter - d) < 12 && (l.type === 'gate' || (l.side === (side === -1 ? 'left' : 'right'))),
        );
        const seed = Math.sin(d * 0.19 + side * 5.7);
        const baseLat = nearLandmark ? ROAD_HALF_WIDTH + SHOULDER_WIDTH + 11.5 : ROAD_HALF_WIDTH + SHOULDER_WIDTH + 6.4;
        const lateral = side * (baseLat + Math.abs(seed) * 9.5);
        const pos = this.spline.toWorld(d, lateral, 0, new THREE.Vector3(), this.tmpSample);

        // Tall palm / taal / coconut tree (~28% chance, iconic against golden sky!)
        if (Math.abs(Math.cos(d * 0.31 + side * 2.1)) > 0.72) {
          const pScale = 0.85 + Math.abs(seed) * 0.48;
          dummy.position.set(pos.x, pos.y + 5.3 * pScale, pos.z);
          dummy.rotation.set(seed * 0.08, seed * Math.PI, -side * 0.06);
          dummy.scale.set(pScale * 0.9, pScale, pScale * 0.9);
          dummy.updateMatrix();
          palmTrunkMats.push(dummy.matrix.clone());

          dummy.position.set(pos.x - side * 0.35, pos.y + 10.6 * pScale, pos.z);
          dummy.rotation.set(0, seed * Math.PI, 0);
          dummy.scale.set(pScale * 1.1, pScale * 1.0, pScale * 1.1);
          dummy.updateMatrix();
          palmFrondMats.push(dummy.matrix.clone());
        } else {
          // Layered rural mango / rain tree
          const scale = 0.82 + Math.abs(Math.cos(d * 0.11 + side)) * 0.72;
          dummy.position.set(pos.x, pos.y + 2.0 * scale, pos.z);
          dummy.rotation.set(seed * 0.09, seed * Math.PI, -seed * 0.07);
          dummy.scale.set(scale, scale, scale);
          dummy.updateMatrix();
          trunkMats.push(dummy.matrix.clone());

          // Main lower dark olive canopy puff
          dummy.position.set(pos.x, pos.y + 5.1 * scale, pos.z);
          dummy.rotation.set(seed * 0.25, seed * Math.PI, 0);
          dummy.scale.set(scale * 1.25, scale * 0.86, scale * 1.18);
          dummy.updateMatrix();
          darkCanopyMats.push(dummy.matrix.clone());

          // Sunlit upper offset foliage cluster
          dummy.position.set(
            pos.x + side * 0.8 * scale,
            pos.y + 6.0 * scale,
            pos.z + seed * 0.9,
          );
          dummy.rotation.set(0.3, seed * Math.PI * 1.4, 0.2);
          dummy.scale.set(scale * 0.95, scale * 0.72, scale * 0.95);
          dummy.updateMatrix();
          oliveCanopyMats.push(dummy.matrix.clone());
        }

        // Dense low roadside shrubs / hedge undergrowth (gives real Bengal highway enclosure)
        if (!nearLandmark) {
          const bLat = side * (ROAD_HALF_WIDTH + SHOULDER_WIDTH + 2.5 + Math.abs(seed) * 3.8);
          const bPos = this.spline.toWorld(d + 3, bLat, 0, new THREE.Vector3(), this.tmpSample);
          const bScale = 0.75 + Math.abs(seed) * 0.65;
          dummy.position.set(bPos.x, bPos.y + 0.55 * bScale, bPos.z);
          dummy.rotation.set(0, seed * Math.PI, 0);
          dummy.scale.set(bScale * 1.35, bScale * 0.72, bScale * 1.2);
          dummy.updateMatrix();
          bushMats.push(dummy.matrix.clone());
        }

        // Second deeper background tree cluster for lush Bengal rural horizon density
        if (this.preset !== 'low') {
          const bgLat = side * (ROAD_HALF_WIDTH + SHOULDER_WIDTH + 18 + Math.abs(Math.cos(d * 0.23)) * 14);
          const bgPos = this.spline.toWorld(d + 5, bgLat, 0, new THREE.Vector3(), this.tmpSample);
          const bgScale = 1.0 + Math.abs(seed) * 0.85;
          dummy.position.set(bgPos.x, bgPos.y + 2.0 * bgScale, bgPos.z);
          dummy.rotation.set(0, seed * 2.1, 0);
          dummy.scale.set(bgScale, bgScale, bgScale);
          dummy.updateMatrix();
          trunkMats.push(dummy.matrix.clone());

          dummy.position.set(bgPos.x, bgPos.y + 4.8 * bgScale, bgPos.z);
          dummy.rotation.set(0, seed * 2.1, 0);
          dummy.scale.set(bgScale * 1.4, bgScale * 0.95, bgScale * 1.3);
          dummy.updateMatrix();
          oliveCanopyMats.push(dummy.matrix.clone());
        }
      }
    }

    const addInstanced = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      mats: THREE.Matrix4[],
    ) => {
      if (mats.length === 0) return;
      const mesh = new THREE.InstancedMesh(geo, mat, mats.length);
      mats.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.instanceMatrix.needsUpdate = true;
      group.add(mesh);
    };

    addInstanced(this.trunkGeo, this.trunkMat, trunkMats);
    addInstanced(this.canopyGeo, this.foliageDarkMat, darkCanopyMats);
    addInstanced(this.canopyGeo, this.foliageOliveMat, oliveCanopyMats);
    addInstanced(this.palmTrunkGeo, this.palmTrunkMat, palmTrunkMats);
    addInstanced(this.palmFrondGeo, this.foliageDarkMat, palmFrondMats);
    addInstanced(this.bushGeo, this.bushMat, bushMats);

    // 5. Signature Bangladeshi double-sided utility poles + sagging catenary power lines!
    const poleSpacing = 45;
    const poleLat = ROAD_HALF_WIDTH + SHOULDER_WIDTH + 0.9;
    const polePtsLeft: THREE.Vector3[] = [];
    const polePtsRight: THREE.Vector3[] = [];
    const poleMats: THREE.Matrix4[] = [];
    const armMats: THREE.Matrix4[] = [];

    for (let d = startM; d <= endM; d += poleSpacing) {
      const s = this.spline.sampleInto(d, this.tmpSample);
      const yaw = Math.atan2(s.forward.x, s.forward.z);

      for (const side of [-1, 1]) {
        const p = s.position.clone().addScaledVector(s.right, side * poleLat);

        dummy.position.set(p.x, p.y + 4.3, p.z);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        poleMats.push(dummy.matrix.clone());

        // 2 stacked cross-arms like real rural BD distribution poles
        for (const h of [7.1, 8.15]) {
          dummy.position.set(p.x, p.y + h, p.z);
          dummy.rotation.set(0, yaw, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          armMats.push(dummy.matrix.clone());
        }

        const wireAnchor = new THREE.Vector3(p.x, p.y + 8.18, p.z);
        if (side === -1) polePtsLeft.push(wireAnchor);
        else polePtsRight.push(wireAnchor);
      }
    }

    addInstanced(this.poleGeo, this.poleMat, poleMats);
    addInstanced(this.crossArmGeo, this.crossArmMat, armMats);

    // Overhead sagging wires down both sides + occasional diagonal crossing lines
    if (this.preset !== 'low') {
      const wireOffsets = [-0.85, 0, 0.85];
      for (let i = 0; i < polePtsLeft.length - 1; i += 1) {
        const aL = polePtsLeft[i];
        const bL = polePtsLeft[i + 1];
        const aR = polePtsRight[i];
        const bR = polePtsRight[i + 1];

        for (const off of wireOffsets) {
          const lineL = buildCatenaryLine(
            new THREE.Vector3(aL.x + off, aL.y, aL.z),
            new THREE.Vector3(bL.x + off, bL.y, bL.z),
            0.55,
            this.wireMat,
          );
          const lineR = buildCatenaryLine(
            new THREE.Vector3(aR.x + off, aR.y, aR.z),
            new THREE.Vector3(bR.x + off, bR.y, bR.z),
            0.55,
            this.wireMat,
          );
          disposables.push(lineL.geometry, lineR.geometry);
          group.add(lineL, lineR);
        }

        // Cross-highway feeder wire (just like the attached Kushtia-Meherpur photo!)
        if ((index + i) % 2 === 0) {
          const cross = buildCatenaryLine(
            new THREE.Vector3(aL.x, aL.y - 1.1, aL.z),
            new THREE.Vector3(aR.x, aR.y - 1.1, aR.z),
            0.65,
            this.wireMat,
          );
          disposables.push(cross.geometry);
          group.add(cross);
        }
      }
    }

    // 6. Highway Kilometre Milestones (white/emerald)
    const firstKm = Math.ceil(startM / 1000);
    const lastKm = Math.floor(endM / 1000);
    for (let km = firstKm; km <= lastKm; km += 1) {
      if (km === 0 || km > this.manifest.distanceKm) continue;
      const dist = km * 1000;
      if (dist < startM || dist >= endM) continue;
      const s = this.spline.sampleInto(dist, this.tmpSample);
      const stoneGroup = new THREE.Group();
      const post = new THREE.Mesh(
        new THREE.BoxGeometry(0.6, 1.25, 0.22),
        this.concreteMat,
      );
      post.position.y = 0.62;
      stoneGroup.add(post);

      const capMat = new THREE.MeshBasicMaterial({ color: 0x047857 });
      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(0.62, 0.34, 0.24),
        capMat,
      );
      cap.position.y = 1.1;
      stoneGroup.add(cap);
      disposables.push(post.geometry, cap.geometry, capMat);

      stoneGroup.position
        .copy(s.position)
        .addScaledVector(s.right, -(ROAD_HALF_WIDTH + 0.95));
      stoneGroup.lookAt(stoneGroup.position.clone().add(s.forward));
      group.add(stoneGroup);
    }

    // 7. Overhead Place Gates & Real OSM Named Roadside Landmarks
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
    // Align +Z along highway forward direction
    const yaw = Math.atan2(s.forward.x, s.forward.z);
    group.rotation.y = yaw;

    if (lm.type === 'gate') {
      const isFinish = lm.atMeter >= this.manifest.distanceKm * 1000 - 100;
      const isStart = lm.atMeter < 200;
      const pillarMat = new THREE.MeshStandardMaterial({
        color: isFinish ? 0x0f766e : 0x64748b,
        roughness: 0.65,
        metalness: 0.22,
      });
      const pillarGeo = new THREE.BoxGeometry(0.95, 8.2, 0.95);
      const baseGeo = new THREE.BoxGeometry(1.4, 0.9, 1.4);
      disposables.push(pillarMat, pillarGeo, baseGeo);

      for (const sx of [-1, 1]) {
        const xPos = sx * (ROAD_HALF_WIDTH + 1.25);
        const pillar = new THREE.Mesh(pillarGeo, pillarMat);
        pillar.position.set(xPos, 4.1, 0);
        const base = new THREE.Mesh(baseGeo, this.concreteMat);
        base.position.set(xPos, 0.45, 0);
        group.add(pillar, base);
      }

      // Steel truss top beam
      const span = (ROAD_HALF_WIDTH + 1.65) * 2;
      const trussGeo = new THREE.BoxGeometry(span, 0.45, 0.72);
      const truss = new THREE.Mesh(trussGeo, pillarMat);
      truss.position.set(0, 8.15, 0);
      disposables.push(trussGeo);
      group.add(truss);

      // Large crisp Bangladeshi green/white highway overhead sign facing the approaching rider (-Z faces rider!)
      const bg = isFinish ? '#064e3b' : isStart ? '#0f5132' : '#0b5d3f';
      const fg = isFinish ? '#fde047' : '#f8fafc';
      const bannerTex = makeSignTexture(
        lm.label ?? 'HIGHWAY GATE',
        bg,
        fg,
        lm.subtitle ?? 'Kushtia – Meherpur Highway',
        true,
      );
      const bannerMat = new THREE.MeshBasicMaterial({ map: bannerTex });
      const bannerGeo = new THREE.BoxGeometry(span - 0.6, 2.55, 0.48);
      disposables.push(bannerTex, bannerMat, bannerGeo);
      const banner = new THREE.Mesh(bannerGeo, bannerMat);
      banner.position.set(0, 6.75, 0);
      group.add(banner);
    } else if (lm.type === 'tea_stall' || lm.type === 'shop' || lm.type === 'school' || lm.type === 'hospital') {
      const x = sideSign * (ROAD_HALF_WIDTH + SHOULDER_WIDTH + 4.0);
      const isLarge = lm.type === 'school' || lm.type === 'hospital';
      const w = isLarge ? 5.2 : 4.2;
      const h = isLarge ? 3.8 : 2.85;
      const len = isLarge ? 10.5 : 5.6;

      // Building body (weathered concrete/plaster)
      const wallGeo = new THREE.BoxGeometry(w, h, len);
      const wall = new THREE.Mesh(wallGeo, this.plasterMat);
      wall.position.set(x, h / 2, 0);
      disposables.push(wallGeo);
      group.add(wall);

      // Corrugated tin roof overhanging toward the road
      const roofGeo = new THREE.BoxGeometry(w + 1.4, 0.24, len + 0.8);
      const roofMat = new THREE.MeshStandardMaterial({
        map: lm.type === 'tea_stall' ? this.tinTealTex : this.tinGreyTex,
        normalMap:
          lm.type === 'tea_stall'
            ? this.tinTealNormalTex
            : this.tinGreyNormalTex,
        normalScale: new THREE.Vector2(1.4, 1.4),
        roughness: 0.58,
        metalness: 0.36,
        envMapIntensity: 0.95,
      });
      const roof = new THREE.Mesh(roofGeo, roofMat);
      roof.position.set(x - sideSign * 0.45, h + 0.16, 0);
      roof.rotation.z = sideSign * 0.12;
      disposables.push(roofGeo, roofMat);
      group.add(roof);

      // Dark interior doorway facing the road
      const doorGeo = new THREE.BoxGeometry(0.16, 2.0, len * 0.42);
      const door = new THREE.Mesh(doorGeo, this.darkDoorMat);
      door.position.set(x - sideSign * (w / 2 + 0.04), 1.0, 0);
      disposables.push(doorGeo);
      group.add(door);

      // Awning / shade tarp
      const awningGeo = new THREE.BoxGeometry(2.1, 0.12, len - 0.6);
      const awningMat = new THREE.MeshStandardMaterial({
        color: lm.signColor ? new THREE.Color(lm.signColor) : 0x0f766e,
        roughness: 0.82,
      });
      const awning = new THREE.Mesh(awningGeo, awningMat);
      awning.position.set(x - sideSign * (w / 2 + 0.9), 2.35, 0);
      awning.rotation.z = sideSign * 0.22;
      disposables.push(awningGeo, awningMat);
      group.add(awning);

      // HIGHLY LEGIBLE signboard angled perpendicular to the highway so approaching rider reads the real shop name!
      if (lm.label) {
        const signBg =
          lm.signColor ??
          (lm.type === 'tea_stall'
            ? '#7c2d12'
            : lm.type === 'hospital'
              ? '#991b1b'
              : '#1e3a8a');
        const tex = makeSignTexture(lm.label, signBg, '#ffffff', lm.subtitle, false);
        const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
        const signGeo = new THREE.PlaneGeometry(5.6, 1.45);
        const poleGeo = new THREE.CylinderGeometry(0.06, 0.06, 3.6, 6);
        disposables.push(tex, mat, signGeo, poleGeo);

        const signX = sideSign * (ROAD_HALF_WIDTH + SHOULDER_WIDTH + 1.4);
        const signY = h + 1.28; // always clears roof overhang on schools, hospitals, and shops!
        const pole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.06, 0.06, signY + 0.1, 6),
          this.crossArmMat,
        );
        pole.position.set(signX, (signY + 0.1) / 2, -len * 0.35);
        disposables.push(pole.geometry);
        group.add(pole);

        // Front plane faces approaching player (-Z)
        const signPlane = new THREE.Mesh(signGeo, mat);
        signPlane.position.set(signX, signY, -len * 0.35);
        // Rotate PI so front texture is NOT mirrored when viewed from -Z
        signPlane.rotation.y = Math.PI;
        group.add(signPlane);
      }
    } else if (lm.type === 'bus_stop') {
      const x = sideSign * (ROAD_HALF_WIDTH + SHOULDER_WIDTH + 2.8);
      const shelterGeo = new THREE.BoxGeometry(2.6, 2.9, 6.4);
      const shelterMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.78 });
      const roofGeo = new THREE.BoxGeometry(3.5, 0.28, 7.2);
      const roofMat = new THREE.MeshStandardMaterial({ map: this.tinGreyTex, roughness: 0.65 });
      disposables.push(shelterGeo, shelterMat, roofGeo, roofMat);

      const shelter = new THREE.Mesh(shelterGeo, shelterMat);
      shelter.position.set(x, 1.45, 0);
      const roof = new THREE.Mesh(roofGeo, roofMat);
      roof.position.set(x, 3.05, 0);
      group.add(shelter, roof);

      if (lm.label) {
        const tex = makeSignTexture(lm.label, '#0f5132', '#fef08a', 'Bus Stop', false);
        const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
        const geo = new THREE.PlaneGeometry(4.8, 1.25);
        disposables.push(tex, mat, geo);
        const sign = new THREE.Mesh(geo, mat);
        sign.position.set(sideSign * (ROAD_HALF_WIDTH + SHOULDER_WIDTH + 1.5), 3.65, -2.5);
        sign.rotation.y = Math.PI;
        group.add(sign);
      }
    } else if (lm.type === 'market') {
      const colors = [0x9f1239, 0x0e7490, 0xb45309, 0x065f46];
      for (let i = 0; i < 4; i += 1) {
        const z = -12 + i * 8;
        const x = sideSign * (ROAD_HALF_WIDTH + SHOULDER_WIDTH + 4.8);
        const shopGeo = new THREE.BoxGeometry(4.8, 3.2 + (i % 2) * 0.7, 6.4);
        const roofGeo = new THREE.BoxGeometry(5.6, 0.22, 6.8);
        const roofMat = new THREE.MeshStandardMaterial({ map: this.tinGreyTex, roughness: 0.75 });
        const tarpGeo = new THREE.BoxGeometry(2.4, 0.14, 6.0);
        const tarpMat = new THREE.MeshStandardMaterial({ color: colors[i], roughness: 0.85 });
        disposables.push(shopGeo, roofGeo, roofMat, tarpGeo, tarpMat);

        const shop = new THREE.Mesh(shopGeo, this.plasterMat);
        shop.position.set(x, (3.2 + (i % 2) * 0.7) / 2, z);
        const roof = new THREE.Mesh(roofGeo, roofMat);
        roof.position.set(x, 3.35 + (i % 2) * 0.7, z);
        const tarp = new THREE.Mesh(tarpGeo, tarpMat);
        tarp.position.set(x - sideSign * 2.8, 2.35, z);
        tarp.rotation.z = sideSign * 0.22;
        group.add(shop, roof, tarp);
      }
    } else if (lm.type === 'bridge') {
      const railGeo = new THREE.BoxGeometry(0.45, 1.15, 76);
      const railMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.8 });
      const waterGeo = new THREE.PlaneGeometry(140, 44);
      const waterMat = new THREE.MeshStandardMaterial({
        color: 0x3b6e8c,
        roughness: 0.24,
        metalness: 0.35,
      });
      disposables.push(railGeo, railMat, waterGeo, waterMat);

      for (const sx of [-1, 1]) {
        const rail = new THREE.Mesh(railGeo, railMat);
        rail.position.set(sx * (ROAD_HALF_WIDTH + 0.35), 0.58, 0);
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
    this.asphaltTex.dispose();
    this.asphaltNormalTex.dispose();
    this.shoulderTex.dispose();
    this.shoulderNormalTex.dispose();
    this.grassTex.dispose();
    this.grassNormalTex.dispose();
    this.tinGreyTex.dispose();
    this.tinGreyNormalTex.dispose();
    this.tinTealTex.dispose();
    this.tinTealNormalTex.dispose();
    this.plasterNormalTex.dispose();
    this.asphaltMat.dispose();
    this.roughRoadMat.dispose();
    this.bridgeDeckMat.dispose();
    this.shoulderMat.dispose();
    this.grassMat.dispose();
    this.trunkMat.dispose();
    this.palmTrunkMat.dispose();
    this.foliageDarkMat.dispose();
    this.foliageOliveMat.dispose();
    this.bushMat.dispose();
    this.poleMat.dispose();
    this.crossArmMat.dispose();
    this.wireMat.dispose();
    this.concreteMat.dispose();
    this.plasterMat.dispose();
    this.darkDoorMat.dispose();
    this.trunkGeo.dispose();
    this.canopyGeo.dispose();
    this.bushGeo.dispose();
    this.palmTrunkGeo.dispose();
    this.palmFrondGeo.dispose();
    this.poleGeo.dispose();
    this.crossArmGeo.dispose();
  }
}
