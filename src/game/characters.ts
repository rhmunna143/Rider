import * as THREE from 'three';
import {
  BIKE_PAINTS,
  UNDERGLOW_COLORS,
  type BikeCustomization,
  type BodyKitId,
  type RiderCharacter,
  type UnderglowColorId,
} from './types';
import {
  createContactShadowTexture,
  createNeonGlowTexture,
  createTireTreadNormalMap,
} from './textures';

export interface BikeRig {
  root: THREE.Group;
  leanGroup: THREE.Group;
  sprungGroup: THREE.Group; // moves vertically & pitches with real spring-damper suspension
  frontWheel: THREE.Group;
  rearWheel: THREE.Group;
  handlebarGroup: THREE.Group;
  riderGroup: THREE.Group;
  bodyKitGroup: THREE.Group;
  tailLightMat: THREE.MeshStandardMaterial;
  contactShadow: THREE.Mesh;
  underglowDecal: THREE.Mesh;
  underglowStrips: THREE.Mesh[];
  blinkMaterials: THREE.MeshStandardMaterial[];
  setCharacterVisibility: (helmetCam: boolean) => void;
  setCharacter: (character: RiderCharacter) => void;
  setCustomization: (custom: BikeCustomization) => void;
  updateSuspension: (offsetY: number, pitchRad: number, leanRad: number) => void;
  updateUnderglow: (elapsedSec: number, speedRatio: number, throttle: number) => void;
  updateDash: (speedKmh: number, rpmRatio: number) => void;
  dispose: () => void;
}

function createWheel(
  radius: number,
  width: number,
  tireMat: THREE.Material,
  rimMat: THREE.Material,
  accentMat: THREE.Material,
): THREE.Group {
  const group = new THREE.Group();
  const tire = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, width, 22),
    tireMat,
  );
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  group.add(tire);

  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, width + 0.02, 16),
    rimMat,
  );
  rim.rotation.z = Math.PI / 2;
  group.add(rim);

  // Brake disc rotor (metallic reflective ring)
  const rotor = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.44, radius * 0.44, width + 0.04, 14),
    rimMat,
  );
  rotor.rotation.z = Math.PI / 2;
  group.add(rotor);

  // Rim accent stripe ring on both sides
  const stripeGeo = new THREE.TorusGeometry(radius * 0.64, 0.014, 6, 20);
  for (const sx of [-1, 1]) {
    const stripe = new THREE.Mesh(stripeGeo, accentMat);
    stripe.rotation.y = Math.PI / 2;
    stripe.position.x = sx * (width * 0.52);
    group.add(stripe);
  }

  // Twin spoke bars for readable spin motion
  for (const rot of [0, Math.PI / 2]) {
    const spoke = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.025, radius * 1.16, 0.036),
      rimMat,
    );
    spoke.rotation.x = rot;
    group.add(spoke);
  }

  return group;
}

function buildRiderMesh(character: RiderCharacter): {
  group: THREE.Group;
  materials: THREE.MeshStandardMaterial[];
} {
  const group = new THREE.Group();
  const isFemale = character === 'FEMALE';

  const jacketMat = new THREE.MeshStandardMaterial({
    color: isFemale ? 0x0f766e : 0x1e293b,
    roughness: 0.48,
    metalness: 0.16,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: isFemale ? 0xf59e0b : 0xea580c,
    roughness: 0.38,
    metalness: 0.25,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: isFemale ? 0x1e293b : 0x334155,
    roughness: 0.85,
  });
  const helmetMat = new THREE.MeshStandardMaterial({
    color: isFemale ? 0xfef3c7 : 0xf8fafc,
    roughness: 0.14, // glossy clear-coat picks up HDRI golden sky reflections!
    metalness: 0.42,
    envMapIntensity: 1.45,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.06,
    metalness: 0.94,
    envMapIntensity: 1.8,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.65,
  });

  const torso = new THREE.Mesh(
    new THREE.BoxGeometry(isFemale ? 0.38 : 0.44, 0.56, 0.26),
    jacketMat,
  );
  torso.position.set(0, 1.12, 0.12);
  torso.rotation.x = -0.32;
  torso.castShadow = true;
  group.add(torso);

  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(isFemale ? 0.4 : 0.46, 0.08, 0.28),
    accentMat,
  );
  stripe.position.set(0, 1.24, 0.08);
  stripe.rotation.x = -0.32;
  group.add(stripe);

  if (isFemale) {
    const scarf = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.05, 0.5),
      accentMat,
    );
    scarf.position.set(0.08, 1.34, 0.34);
    scarf.rotation.x = -0.22;
    scarf.rotation.y = 0.18;
    group.add(scarf);
  }

  const hips = new THREE.Mesh(
    new THREE.BoxGeometry(isFemale ? 0.38 : 0.4, 0.2, 0.28),
    pantsMat,
  );
  hips.position.set(0, 0.84, 0.26);
  group.add(hips);

  for (const side of [-1, 1]) {
    const thigh = new THREE.Mesh(
      new THREE.BoxGeometry(0.13, 0.38, 0.15),
      pantsMat,
    );
    thigh.position.set(side * 0.2, 0.68, 0.14);
    thigh.rotation.x = 0.72;
    group.add(thigh);

    const shin = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.38, 0.12),
      pantsMat,
    );
    shin.position.set(side * 0.22, 0.42, 0.18);
    shin.rotation.x = -0.28;
    group.add(shin);

    const boot = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.1, 0.24),
      bootMat,
    );
    boot.position.set(side * 0.22, 0.26, 0.1);
    group.add(boot);

    const arm = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.11, 0.54),
      jacketMat,
    );
    arm.position.set(side * 0.26, 1.18, -0.18);
    arm.rotation.x = 0.28;
    arm.rotation.y = -side * 0.18;
    group.add(arm);
  }

  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.19, 18, 16),
    helmetMat,
  );
  helmet.position.set(0, 1.54, -0.02);
  helmet.scale.set(0.95, 1, 1.08);
  helmet.castShadow = true;
  group.add(helmet);

  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.11, 0.12),
    visorMat,
  );
  visor.position.set(0, 1.54, -0.19);
  group.add(visor);

  if (isFemale) {
    const hairMat = new THREE.MeshStandardMaterial({
      color: 0x1c1917,
      roughness: 0.75,
    });
    const ponytail = new THREE.Mesh(
      new THREE.ConeGeometry(0.065, 0.34, 8),
      hairMat,
    );
    ponytail.position.set(0, 1.42, 0.25);
    ponytail.rotation.x = Math.PI * 0.62;
    group.add(ponytail);
    return {
      group,
      materials: [
        jacketMat,
        accentMat,
        pantsMat,
        helmetMat,
        visorMat,
        bootMat,
        hairMat,
      ],
    };
  }

  return {
    group,
    materials: [jacketMat, accentMat, pantsMat, helmetMat, visorMat, bootMat],
  };
}

function buildBodyKitMeshes(
  kit: BodyKitId,
  bodyMat: THREE.MeshStandardMaterial,
  frameMat: THREE.MeshStandardMaterial,
  chromeMat: THREE.MeshStandardMaterial,
  glassMat: THREE.MeshStandardMaterial,
  seatMat: THREE.MeshStandardMaterial,
  headlightMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const g = new THREE.Group();

  // Base sculpted fuel tank
  const tank = new THREE.Mesh(
    new THREE.BoxGeometry(kit === 'gp' ? 0.42 : kit === 'cafe' ? 0.32 : 0.36, 0.24, 0.64),
    bodyMat,
  );
  tank.position.set(0, 0.83, -0.18);
  tank.rotation.x = kit === 'cafe' ? 0.02 : 0.09;
  tank.castShadow = true;
  g.add(tank);

  // Seat
  const seat = new THREE.Mesh(
    new THREE.BoxGeometry(kit === 'cafe' ? 0.29 : 0.31, kit === 'cafe' ? 0.1 : 0.12, 0.72),
    seatMat,
  );
  seat.position.set(0, 0.76, 0.36);
  g.add(seat);

  // Tail cowl
  const tail = new THREE.Mesh(
    new THREE.BoxGeometry(kit === 'gp' ? 0.32 : 0.26, kit === 'gp' ? 0.18 : 0.14, 0.38),
    bodyMat,
  );
  tail.position.set(0, kit === 'gp' ? 0.84 : 0.8, 0.78);
  tail.rotation.x = kit === 'gp' ? 0.24 : 0.1;
  g.add(tail);

  if (kit === 'gp') {
    // Aggressive Track Aero Fairing Kit: full side panels, belly pan, bubble windscreen, twin exhausts, rear winglet
    for (const sx of [-1, 1]) {
      const fairing = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.44, 0.82),
        bodyMat,
      );
      fairing.position.set(sx * 0.23, 0.6, -0.3);
      fairing.rotation.y = sx * 0.08;
      fairing.castShadow = true;
      g.add(fairing);

      const winglet = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.035, 0.2),
        frameMat,
      );
      winglet.position.set(sx * 0.28, 0.72, -0.58);
      winglet.rotation.z = -sx * 0.18;
      g.add(winglet);

      // Twin swept sport exhausts
      const exhaust = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.04, 0.9, 10),
        chromeMat,
      );
      exhaust.rotation.x = Math.PI / 2 - 0.18;
      exhaust.position.set(sx * 0.24, 0.4, 0.48);
      g.add(exhaust);
    }

    // Belly pan spoiler
    const belly = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.14, 0.66),
      frameMat,
    );
    belly.position.set(0, 0.32, -0.22);
    g.add(belly);

    // Tall tinted GP bubble windscreen
    const screen = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.24, 0.06),
      glassMat,
    );
    screen.position.set(0, 1.15, -0.66);
    screen.rotation.x = -0.65;
    g.add(screen);

    // Dual angular headlights
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.28), bodyMat);
    nose.position.set(0, 0.92, -0.66);
    g.add(nose);
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.05), headlightMat);
    hl.position.set(0, 0.9, -0.81);
    g.add(hl);
  } else if (kit === 'cafe') {
    // Dhaka Streetfighter / Café Racer Kit: round retro headlight, ribbed hump tail, exposed side rails, stubby megaphone exhaust
    const hump = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), bodyMat);
    hump.scale.set(1, 0.72, 1.4);
    hump.position.set(0, 0.82, 0.76);
    g.add(hump);

    for (const sx of [-1, 1]) {
      const rail = new THREE.Mesh(
        new THREE.CylinderGeometry(0.024, 0.024, 0.68, 8),
        chromeMat,
      );
      rail.rotation.x = Math.PI / 2;
      rail.position.set(sx * 0.18, 0.62, -0.08);
      g.add(rail);
    }

    const exhaust = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.038, 0.65, 10),
      chromeMat,
    );
    exhaust.rotation.x = Math.PI / 2 - 0.06;
    exhaust.position.set(0.24, 0.34, 0.45);
    g.add(exhaust);

    // Classic round headlight bezel
    const bucket = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.12, 0.18, 14),
      chromeMat,
    );
    bucket.rotation.x = Math.PI / 2;
    bucket.position.set(0, 0.92, -0.68);
    g.add(bucket);
    const lens = new THREE.Mesh(
      new THREE.CircleGeometry(0.12, 14),
      headlightMat,
    );
    lens.position.set(0, 0.92, -0.775);
    lens.rotation.y = Math.PI;
    g.add(lens);
  } else {
    // Stock Street Commuter-Sport Kit
    for (const sx of [-1, 1]) {
      const shroud = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.24, 0.36),
        bodyMat,
      );
      shroud.position.set(sx * 0.2, 0.76, -0.4);
      g.add(shroud);
    }
    const exhaust = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.045, 0.92, 10),
      chromeMat,
    );
    exhaust.rotation.x = Math.PI / 2 - 0.1;
    exhaust.position.set(0.23, 0.36, 0.42);
    g.add(exhaust);

    const cowl = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.22), bodyMat);
    cowl.position.set(0, 0.93, -0.64);
    g.add(cowl);
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.1, 0.05), headlightMat);
    hl.position.set(0, 0.92, -0.75);
    g.add(hl);
  }

  return g;
}

/**
 * Builds the motorcycle + swappable rider + custom body kits + neon underglow +
 * contact shadow + spring-damper suspension rig.
 * Both riders share identical hitbox, physics, handling, and scoring.
 */
export function createBikeRig(
  initialCharacter: RiderCharacter,
  initialCustom: BikeCustomization = {
    bodyKit: 'street',
    paint: 'crimson',
    underglow: 'emerald',
  },
): BikeRig {
  const root = new THREE.Group();
  const leanGroup = new THREE.Group();
  root.add(leanGroup);

  // Separate sprung chassis group for realistic squat / brake-dive / bump suspension!
  const sprungGroup = new THREE.Group();
  leanGroup.add(sprungGroup);

  const tireNormalTex = createTireTreadNormalMap();
  const contactShadowTex = createContactShadowTexture();
  const neonGlowTex = createNeonGlowTexture();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: BIKE_PAINTS[initialCustom.paint].hex,
    roughness: 0.2, // rich clear-coat picks up golden-hour HDRI reflections!
    metalness: 0.72,
    envMapIntensity: 1.5,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x161c24,
    roughness: 0.48,
    metalness: 0.58,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.14,
    metalness: 0.92,
    envMapIntensity: 1.65,
  });
  const goldForkMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.24,
    metalness: 0.85,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x1c1d21,
    roughness: 0.92,
    normalMap: tireNormalTex,
    normalScale: new THREE.Vector2(1.2, 1.2),
  });
  const seatMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.86,
    normalMap: tireNormalTex,
    normalScale: new THREE.Vector2(0.35, 0.35),
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.08,
    metalness: 0.85,
    transparent: true,
    opacity: 0.68,
    envMapIntensity: 1.8,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfde68a,
    emissiveIntensity: 1.8,
    roughness: 0.12,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });

  // Grounded soft contact shadow decal strictly flush with asphalt (moves directly under root!)
  const contactShadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.55, 2.85),
    contactShadowMat,
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.set(0, 0.028, 0.0);
  root.add(contactShadow);

  // Neon underglow ground decal (additive blending!)
  const underglowHex = UNDERGLOW_COLORS[initialCustom.underglow].hex;
  const underglowMat = new THREE.MeshBasicMaterial({
    map: neonGlowTex,
    color: underglowHex,
    transparent: true,
    opacity: initialCustom.underglow === 'off' ? 0 : 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
  });
  const underglowDecal = new THREE.Mesh(
    new THREE.PlaneGeometry(2.15, 3.2),
    underglowMat,
  );
  underglowDecal.rotation.x = -Math.PI / 2;
  underglowDecal.position.set(0, 0.032, -0.02);
  underglowDecal.visible = initialCustom.underglow !== 'off';
  root.add(underglowDecal);

  // Wheels remain firmly planted on asphalt (outside sprungGroup)
  const frontWheel = createWheel(0.32, 0.13, tireMat, chromeMat, bodyMat);
  frontWheel.position.set(0, 0.32, -0.78);
  leanGroup.add(frontWheel);

  const rearWheel = createWheel(0.33, 0.16, tireMat, chromeMat, bodyMat);
  rearWheel.position.set(0, 0.33, 0.72);
  leanGroup.add(rearWheel);

  // Engine block inside sprungGroup
  const engine = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.32, 0.58),
    frameMat,
  );
  engine.position.set(0, 0.46, 0);
  engine.castShadow = true;
  sprungGroup.add(engine);

  // Neon LED chassis strips under engine rails
  const neonStripMat = new THREE.MeshBasicMaterial({
    color: underglowHex,
  });
  const underglowStrips: THREE.Mesh[] = [];
  for (const sx of [-1, 1]) {
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 0.028, 0.74),
      neonStripMat,
    );
    strip.position.set(sx * 0.17, 0.3, -0.04);
    strip.visible = initialCustom.underglow !== 'off';
    sprungGroup.add(strip);
    underglowStrips.push(strip);
  }

  // Tail light
  const tailLight = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 0.07, 0.06),
    tailLightMat,
  );
  tailLight.position.set(0, 0.8, 0.96);
  sprungGroup.add(tailLight);

  // Front forks (gold anodized USD forks for GP kit!)
  const forkMeshes: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const fork = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.028, 0.78, 10),
      initialCustom.bodyKit === 'gp' ? goldForkMat : chromeMat,
    );
    fork.position.set(side * 0.13, 0.64, -0.64);
    fork.rotation.x = 0.34;
    sprungGroup.add(fork);
    forkMeshes.push(fork);
  }

  // Swappable Custom Body Kit Group
  const bodyKitGroup = new THREE.Group();
  sprungGroup.add(bodyKitGroup);

  const mountBodyKit = (kit: BodyKitId) => {
    while (bodyKitGroup.children.length > 0) {
      bodyKitGroup.remove(bodyKitGroup.children[0]);
    }
    bodyKitGroup.add(
      buildBodyKitMeshes(
        kit,
        bodyMat,
        frameMat,
        chromeMat,
        glassMat,
        seatMat,
        headlightMat,
      ),
    );
    for (const f of forkMeshes) {
      f.material = kit === 'gp' ? goldForkMat : chromeMat;
    }
  };
  mountBodyKit(initialCustom.bodyKit);

  // Handlebar & cockpit group (visible in helmet cam!)
  const handlebarGroup = new THREE.Group();
  handlebarGroup.position.set(0, 1.01, -0.46);
  sprungGroup.add(handlebarGroup);

  const bar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.02, 0.74, 8),
    chromeMat,
  );
  bar.rotation.z = Math.PI / 2;
  handlebarGroup.add(bar);

  for (const side of [-1, 1]) {
    const grip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.028, 0.14, 8),
      seatMat,
    );
    grip.rotation.z = Math.PI / 2;
    grip.position.set(side * 0.32, 0, 0.02);
    handlebarGroup.add(grip);

    const stalk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.008, 0.18, 6),
      frameMat,
    );
    stalk.position.set(side * 0.28, 0.1, 0);
    stalk.rotation.z = -side * 0.42;
    handlebarGroup.add(stalk);

    const mirror = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.065, 0.02),
      chromeMat,
    );
    mirror.position.set(side * 0.34, 0.17, 0);
    handlebarGroup.add(mirror);
  }

  // Live digital instrument cluster (renders real KM/H + RPM bar + Gear in helmet cam!)
  const dash = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.12, 0.05),
    frameMat,
  );
  dash.position.set(0, 0.06, -0.1);
  dash.rotation.x = -0.5;
  handlebarGroup.add(dash);

  const dashCanvas = document.createElement('canvas');
  dashCanvas.width = 256;
  dashCanvas.height = 128;
  const dashCtx = dashCanvas.getContext('2d');
  const dashTex = new THREE.CanvasTexture(dashCanvas);
  dashTex.colorSpace = THREE.SRGBColorSpace;
  let lastDashKey = '';

  const renderDash = (speedKmh: number, rpmRatio: number) => {
    const s = Math.max(0, Math.round(speedKmh));
    const rpmBlocks = Math.round(Math.max(0, Math.min(1, rpmRatio)) * 12);
    const key = `${s}-${rpmBlocks}`;
    if (!dashCtx || key === lastDashKey) return;
    lastDashKey = key;

    dashCtx.fillStyle = '#07111a';
    dashCtx.fillRect(0, 0, 256, 128);
    dashCtx.strokeStyle = '#10b981';
    dashCtx.lineWidth = 4;
    dashCtx.strokeRect(4, 4, 248, 120);

    for (let i = 0; i < 12; i += 1) {
      dashCtx.fillStyle =
        i < rpmBlocks
          ? i >= 9
            ? '#ef4444'
            : i >= 6
              ? '#f59e0b'
              : '#10b981'
          : '#1e293b';
      dashCtx.fillRect(16 + i * 19, 16, 15, 16);
    }

    dashCtx.fillStyle = '#f8fafc';
    dashCtx.font = 'bold 58px monospace';
    dashCtx.textAlign = 'center';
    dashCtx.textBaseline = 'middle';
    dashCtx.fillText(String(s).padStart(3, ' '), 106, 74);

    dashCtx.fillStyle = '#34d399';
    dashCtx.font = 'bold 20px sans-serif';
    dashCtx.fillText('KM/H', 202, 82);

    const gear =
      s === 0 ? 'N' : s < 28 ? '1' : s < 52 ? '2' : s < 82 ? '3' : s < 114 ? '4' : '5';
    dashCtx.fillStyle = '#fbbf24';
    dashCtx.font = 'bold 22px monospace';
    dashCtx.fillText(`G${gear}`, 202, 54);

    dashTex.needsUpdate = true;
  };
  renderDash(0, 0);

  const screenMat = new THREE.MeshBasicMaterial({ map: dashTex });
  const dashScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.2, 0.095),
    screenMat,
  );
  dashScreen.position.set(0, 0.068, -0.072);
  dashScreen.rotation.x = -0.5;
  handlebarGroup.add(dashScreen);

  // Rider mesh (male or female)
  const riderGroup = new THREE.Group();
  sprungGroup.add(riderGroup);

  const baseBlinkMaterials = [bodyMat, frameMat, chromeMat];
  let currentRiderMaterials: THREE.MeshStandardMaterial[] = [];
  let currentUnderglow: UnderglowColorId = initialCustom.underglow;

  const mountCharacter = (character: RiderCharacter) => {
    while (riderGroup.children.length > 0) {
      riderGroup.remove(riderGroup.children[0]);
    }
    const built = buildRiderMesh(character);
    riderGroup.add(built.group);
    currentRiderMaterials = built.materials;
  };
  mountCharacter(initialCharacter);

  const applyCustomization = (custom: BikeCustomization) => {
    bodyMat.color.setHex(BIKE_PAINTS[custom.paint].hex);
    mountBodyKit(custom.bodyKit);
    currentUnderglow = custom.underglow;
    const isOff = custom.underglow === 'off';
    const hex = UNDERGLOW_COLORS[custom.underglow].hex;
    underglowDecal.visible = !isOff;
    underglowMat.color.setHex(hex);
    neonStripMat.color.setHex(hex);
    for (const s of underglowStrips) s.visible = !isOff;
  };

  return {
    root,
    leanGroup,
    sprungGroup,
    frontWheel,
    rearWheel,
    handlebarGroup,
    riderGroup,
    bodyKitGroup,
    tailLightMat,
    contactShadow,
    underglowDecal,
    underglowStrips,
    get blinkMaterials() {
      return [...baseBlinkMaterials, ...currentRiderMaterials];
    },
    setCharacterVisibility(helmetCam: boolean) {
      riderGroup.visible = !helmetCam;
    },
    setCharacter(character: RiderCharacter) {
      mountCharacter(character);
    },
    setCustomization(custom: BikeCustomization) {
      applyCustomization(custom);
    },
    updateSuspension(offsetY: number, pitchRad: number, leanRad: number) {
      sprungGroup.position.y = offsetY;
      sprungGroup.rotation.x = pitchRad;
      // Contact shadow shifts & widens gently as bike leans or compresses
      contactShadow.position.x = -leanRad * 0.22;
      const scaleX = 1 + Math.abs(leanRad) * 0.35 - offsetY * 0.6;
      contactShadow.scale.set(Math.max(0.85, scaleX), 1, 1);
      underglowDecal.position.x = -leanRad * 0.24;
    },
    updateUnderglow(elapsedSec: number, speedRatio: number, throttle: number) {
      if (currentUnderglow === 'off') return;
      const pulse = 0.85 + Math.sin(elapsedSec * 4.5) * 0.12;
      const intensity = (0.58 + speedRatio * 0.28 + throttle * 0.14) * pulse;
      underglowMat.opacity = Math.min(0.95, intensity);
    },
    updateDash(speedKmh: number, rpmRatio: number) {
      renderDash(speedKmh, rpmRatio);
    },
    dispose() {
      tireNormalTex.dispose();
      contactShadowTex.dispose();
      neonGlowTex.dispose();
      dashTex.dispose();
      bodyMat.dispose();
      frameMat.dispose();
      chromeMat.dispose();
      goldForkMat.dispose();
      tireMat.dispose();
      seatMat.dispose();
      glassMat.dispose();
      headlightMat.dispose();
      tailLightMat.dispose();
      contactShadowMat.dispose();
      underglowMat.dispose();
      neonStripMat.dispose();
      screenMat.dispose();
    },
  };
}
