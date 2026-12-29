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
  sprungGroup: THREE.Group;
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
  setMirrorTexture: (texture: THREE.Texture | null) => void;
  updateSuspension: (offsetY: number, pitchRad: number, leanRad: number) => void;
  updateUnderglow: (elapsedSec: number, speedRatio: number, throttle: number) => void;
  updateDash: (speedKmh: number, rpmRatio: number) => void;
  dispose: () => void;
}

/**
 * Helper to extrude a smooth curved side-profile Shape (defined in (z, y) coords,
 * facing -Z front for player bike!) centered cleanly on X with rounded bevels.
 */
function extrudeBikeProfile(
  shape: THREE.Shape,
  width: number,
  bevelSize = 0.03,
): THREE.BufferGeometry {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.04, width - bevelSize * 2),
    bevelEnabled: true,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 3,
    curveSegments: 10,
  });
  geo.translate(0, 0, -(width - bevelSize * 2) / 2);
  // Rotate so shape +X maps to bike -Z (forward)
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function createWheel(
  radius: number,
  width: number,
  tireMat: THREE.Material,
  rimMat: THREE.Material,
  accentMat: THREE.Material,
): THREE.Group {
  const group = new THREE.Group();

  // Rounded motorcycle torus tire profile (not a flat cylinder!)
  const tire = new THREE.Mesh(
    new THREE.TorusGeometry(radius - width * 0.42, width * 0.48, 12, 28),
    tireMat,
  );
  tire.rotation.y = Math.PI / 2;
  tire.castShadow = true;
  group.add(tire);

  // Inner alloy rim barrel
  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, width * 0.78, 18),
    rimMat,
  );
  rim.rotation.z = Math.PI / 2;
  group.add(rim);

  // Slotted brake disc rotor
  const rotor = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.48, radius * 0.48, width * 0.14, 16),
    rimMat,
  );
  rotor.rotation.z = Math.PI / 2;
  rotor.position.x = width * 0.44;
  group.add(rotor);

  // Colored rim pinstripe on both sides
  const stripeGeo = new THREE.TorusGeometry(radius * 0.64, 0.014, 6, 24);
  for (const sx of [-1, 1]) {
    const stripe = new THREE.Mesh(stripeGeo, accentMat);
    stripe.rotation.y = Math.PI / 2;
    stripe.position.x = sx * (width * 0.46);
    group.add(stripe);
  }

  // 5-spoke Y alloy wheel spokes so spin motion looks super sharp!
  for (let i = 0; i < 5; i += 1) {
    const spoke = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.25, radius * 1.15, 0.032),
      rimMat,
    );
    spoke.rotation.x = (i / 5) * Math.PI;
    group.add(spoke);
  }

  return group;
}

function buildCurvedExhaust(
  startX: number,
  chromeMat: THREE.Material,
  darkMat: THREE.Material,
  sportAngle = 0.22,
  lengthScale = 1.0,
): THREE.Group {
  const g = new THREE.Group();
  // Smooth bent stainless header pipe exiting engine down & sweeping upward to muffler
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(startX * 0.45, 0.44, -0.34),
    new THREE.Vector3(startX * 0.88, 0.28, -0.18),
    new THREE.Vector3(startX * 0.96, 0.28, 0.14),
    new THREE.Vector3(startX, 0.36 + sportAngle * 0.15, 0.42),
  ]);
  const header = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 14, 0.028, 8, false),
    chromeMat,
  );
  g.add(header);

  // Beveled sport muffler canister + dark exhaust outlet tip
  const mufflerLen = 0.56 * lengthScale;
  const muffler = new THREE.Mesh(
    new THREE.CylinderGeometry(0.062, 0.048, mufflerLen, 12),
    chromeMat,
  );
  muffler.rotation.x = Math.PI / 2 - sportAngle;
  muffler.position.set(startX, 0.44 + sportAngle * 0.24, 0.65);
  g.add(muffler);

  const tip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.046, 0.056, 0.08, 12),
    darkMat,
  );
  tip.rotation.x = Math.PI / 2 - sportAngle;
  tip.position.set(
    startX,
    0.44 + sportAngle * 0.24 + Math.sin(sportAngle) * (mufflerLen * 0.52),
    0.65 + Math.cos(sportAngle) * (mufflerLen * 0.52),
  );
  g.add(tip);
  return g;
}

function buildRiderMesh(character: RiderCharacter): {
  group: THREE.Group;
  materials: THREE.MeshStandardMaterial[];
} {
  const group = new THREE.Group();
  const isFemale = character === 'FEMALE';

  const jacketMat = new THREE.MeshStandardMaterial({
    color: isFemale ? 0x0f766e : 0x1e293b,
    roughness: 0.46,
    metalness: 0.18,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: isFemale ? 0xf59e0b : 0xea580c,
    roughness: 0.36,
    metalness: 0.28,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: isFemale ? 0x1e293b : 0x334155,
    roughness: 0.85,
  });
  const helmetMat = new THREE.MeshStandardMaterial({
    color: isFemale ? 0xfef3c7 : 0xf8fafc,
    roughness: 0.12,
    metalness: 0.46,
    envMapIntensity: 1.6,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.05,
    metalness: 0.95,
    envMapIntensity: 1.9,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.6,
  });

  // Sculpted capsule torso (no boxy shoulders!)
  const torso = new THREE.Mesh(
    new THREE.CapsuleGeometry(isFemale ? 0.165 : 0.19, 0.36, 6, 12),
    jacketMat,
  );
  torso.scale.set(1.18, 1.0, 0.78);
  torso.position.set(0, 1.13, 0.11);
  torso.rotation.x = -0.34;
  torso.castShadow = true;
  group.add(torso);

  // Reflective racing shoulder band
  const band = new THREE.Mesh(
    new THREE.TorusGeometry(isFemale ? 0.17 : 0.195, 0.025, 8, 16),
    accentMat,
  );
  band.scale.set(1.18, 1, 0.78);
  band.position.set(0, 1.24, 0.06);
  band.rotation.x = Math.PI / 2 - 0.34;
  group.add(band);

  if (isFemale) {
    const scarfCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.02, 1.35, 0.08),
      new THREE.Vector3(0.11, 1.31, 0.28),
      new THREE.Vector3(0.16, 1.24, 0.5),
      new THREE.Vector3(0.12, 1.22, 0.66),
    ]);
    const scarf = new THREE.Mesh(
      new THREE.TubeGeometry(scarfCurve, 10, 0.032, 6, false),
      accentMat,
    );
    group.add(scarf);
  }

  // Smooth rounded pelvis
  const hips = new THREE.Mesh(
    new THREE.SphereGeometry(isFemale ? 0.165 : 0.175, 12, 10),
    pantsMat,
  );
  hips.scale.set(1.18, 0.72, 0.92);
  hips.position.set(0, 0.85, 0.26);
  group.add(hips);

  // Natural capsule limbs gripping tank & handlebars
  for (const side of [-1, 1]) {
    const thigh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.068, 0.3, 4, 8),
      pantsMat,
    );
    thigh.position.set(side * 0.21, 0.69, 0.12);
    thigh.rotation.x = 0.82;
    thigh.rotation.z = side * 0.1;
    group.add(thigh);

    const shin = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.056, 0.3, 4, 8),
      pantsMat,
    );
    shin.position.set(side * 0.22, 0.44, 0.18);
    shin.rotation.x = -0.32;
    group.add(shin);

    const boot = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.05, 0.16, 4, 8),
      bootMat,
    );
    boot.rotation.x = Math.PI / 2;
    boot.position.set(side * 0.22, 0.27, 0.11);
    group.add(boot);

    // Shoulder + upper arm + forearm curve
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * (isFemale ? 0.2 : 0.23), 1.26, 0.04),
      new THREE.Vector3(side * 0.29, 1.12, -0.18),
      new THREE.Vector3(side * 0.32, 1.02, -0.44),
    ]);
    const arm = new THREE.Mesh(
      new THREE.TubeGeometry(armCurve, 8, 0.054, 8, false),
      jacketMat,
    );
    group.add(arm);

    const glove = new THREE.Mesh(
      new THREE.SphereGeometry(0.048, 8, 8),
      bootMat,
    );
    glove.position.set(side * 0.32, 1.02, -0.44);
    group.add(glove);
  }

  // Aerodynamic full-face racing helmet + wrap-around dark visor
  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.19, 20, 18),
    helmetMat,
  );
  helmet.position.set(0, 1.54, -0.02);
  helmet.scale.set(0.94, 0.98, 1.14);
  helmet.castShadow = true;
  group.add(helmet);

  const visor = new THREE.Mesh(
    new THREE.SphereGeometry(0.192, 16, 12, Math.PI * 0.18, Math.PI * 0.64, Math.PI * 0.32, Math.PI * 0.28),
    visorMat,
  );
  visor.position.set(0, 1.54, -0.03);
  visor.rotation.y = Math.PI;
  visor.scale.set(0.95, 0.98, 1.15);
  group.add(visor);

  if (isFemale) {
    const hairMat = new THREE.MeshStandardMaterial({
      color: 0x1c1917,
      roughness: 0.72,
    });
    const ponytailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 1.48, 0.19),
      new THREE.Vector3(0, 1.41, 0.31),
      new THREE.Vector3(0.03, 1.32, 0.38),
    ]);
    const ponytail = new THREE.Mesh(
      new THREE.TubeGeometry(ponytailCurve, 8, 0.045, 7, false),
      hairMat,
    );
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

  // 1. Sculpted Bezier Fuel Tank (replaces flat box!)
  const tankShape = new THREE.Shape();
  if (kit === 'cafe') {
    // Classic rounded teardrop café racer tank
    tankShape.moveTo(-0.08, 0.74);
    tankShape.quadraticCurveTo(0.24, 0.72, 0.44, 0.8);
    tankShape.quadraticCurveTo(0.46, 0.96, 0.22, 0.98);
    tankShape.quadraticCurveTo(-0.02, 0.95, -0.1, 0.78);
  } else {
    // Muscular sport-commuter / GP sculpted tank with knee recesses
    tankShape.moveTo(-0.06, 0.72);
    tankShape.quadraticCurveTo(0.26, 0.68, 0.5, 0.82);
    tankShape.quadraticCurveTo(0.52, 0.98, 0.26, 1.02);
    tankShape.quadraticCurveTo(0.06, 0.96, -0.12, 0.78);
  }
  tankShape.closePath();

  const tank = new THREE.Mesh(
    extrudeBikeProfile(tankShape, kit === 'gp' ? 0.42 : kit === 'cafe' ? 0.34 : 0.38, 0.045),
    bodyMat,
  );
  tank.castShadow = true;
  g.add(tank);

  // Fuel filler cap detail
  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.05, 0.02, 10),
    chromeMat,
  );
  cap.position.set(0, kit === 'cafe' ? 0.99 : 1.02, -0.22);
  g.add(cap);

  // 2. Ergonomic Sculpted Seat
  const seatShape = new THREE.Shape();
  seatShape.moveTo(-0.76, kit === 'gp' ? 0.86 : 0.78);
  seatShape.lineTo(-0.04, 0.72);
  seatShape.lineTo(-0.02, 0.8);
  seatShape.quadraticCurveTo(-0.42, 0.78, -0.78, kit === 'gp' ? 0.92 : 0.82);
  seatShape.closePath();
  g.add(
    new THREE.Mesh(
      extrudeBikeProfile(seatShape, kit === 'cafe' ? 0.28 : 0.31, 0.025),
      seatMat,
    ),
  );

  // 3. Curved Front & Rear Fenders / Mudguards
  const fFender = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35, 0.35, 0.16, 14, 1, true, Math.PI * 0.22, Math.PI * 0.56),
    bodyMat,
  );
  fFender.rotation.z = Math.PI / 2;
  fFender.position.set(0, 0.32, -0.78);
  g.add(fFender);

  const rFender = new THREE.Mesh(
    new THREE.CylinderGeometry(0.37, 0.37, 0.18, 12, 1, true, Math.PI * 0.08, Math.PI * 0.36),
    frameMat,
  );
  rFender.rotation.z = Math.PI / 2;
  rFender.position.set(0, 0.33, 0.72);
  g.add(rFender);

  // 4. Sculpted Tail Cowl
  const tailShape = new THREE.Shape();
  if (kit === 'gp') {
    tailShape.moveTo(-0.98, 0.96);
    tailShape.lineTo(-0.62, 0.76);
    tailShape.lineTo(-0.46, 0.84);
    tailShape.quadraticCurveTo(-0.78, 1.02, -1.0, 0.98);
  } else if (kit === 'cafe') {
    tailShape.moveTo(-0.92, 0.78);
    tailShape.lineTo(-0.56, 0.76);
    tailShape.quadraticCurveTo(-0.66, 0.94, -0.92, 0.82);
  } else {
    tailShape.moveTo(-0.96, 0.86);
    tailShape.lineTo(-0.54, 0.72);
    tailShape.lineTo(-0.48, 0.82);
    tailShape.lineTo(-0.96, 0.9);
  }
  tailShape.closePath();
  g.add(
    new THREE.Mesh(
      extrudeBikeProfile(tailShape, kit === 'gp' ? 0.32 : 0.27, 0.03),
      bodyMat,
    ),
  );

  // 5. Kit-specific sculpted aero panels, headlights & curved exhausts
  if (kit === 'gp') {
    const fairingShape = new THREE.Shape();
    fairingShape.moveTo(-0.18, 0.34);
    fairingShape.lineTo(0.56, 0.36);
    fairingShape.quadraticCurveTo(0.82, 0.56, 0.84, 0.94);
    fairingShape.lineTo(0.56, 1.06);
    fairingShape.lineTo(0.18, 0.86);
    fairingShape.closePath();

    for (const sx of [-1, 1]) {
      const panel = new THREE.Mesh(
        extrudeBikeProfile(fairingShape, 0.06, 0.018),
        bodyMat,
      );
      panel.position.x = sx * 0.22;
      panel.rotation.y = sx * 0.06;
      panel.castShadow = true;
      g.add(panel);

      // Carbon aero winglet blade
      const wing = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.025, 0.18),
        frameMat,
      );
      wing.position.set(sx * 0.29, 0.76, -0.62);
      wing.rotation.z = -sx * 0.22;
      g.add(wing);

      // Twin curved titanium sport exhausts!
      g.add(buildCurvedExhaust(sx * 0.23, chromeMat, frameMat, 0.28, 1.02));
    }

    // Tall curved bubble windscreen
    const screen = new THREE.Mesh(
      new THREE.CylinderGeometry(0.19, 0.24, 0.34, 12, 1, true, -Math.PI * 0.38, Math.PI * 0.76),
      glassMat,
    );
    screen.position.set(0, 1.15, -0.62);
    screen.rotation.x = -0.78;
    screen.rotation.y = Math.PI;
    g.add(screen);

    // Aggressive angular LED DRL headlight brow
    const hl = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.075, 0.06),
      headlightMat,
    );
    hl.position.set(0, 0.9, -0.85);
    g.add(hl);
  } else if (kit === 'cafe') {
    // Exposed chrome trellis frame tubes
    for (const sx of [-1, 1]) {
      const rail = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.02, 0.72, 8),
        chromeMat,
      );
      rail.rotation.x = Math.PI / 2 - 0.12;
      rail.position.set(sx * 0.17, 0.62, -0.06);
      g.add(rail);
    }

    g.add(buildCurvedExhaust(0.23, chromeMat, frameMat, 0.08, 0.88));

    // Classic round chrome headlight bucket + lens
    const bucket = new THREE.Mesh(
      new THREE.CylinderGeometry(0.145, 0.11, 0.2, 18),
      chromeMat,
    );
    bucket.rotation.x = Math.PI / 2;
    bucket.position.set(0, 0.93, -0.68);
    g.add(bucket);
    const lens = new THREE.Mesh(
      new THREE.CircleGeometry(0.125, 18),
      headlightMat,
    );
    lens.position.set(0, 0.93, -0.785);
    lens.rotation.y = Math.PI;
    g.add(lens);
  } else {
    // Sculpted Street radiator shrouds
    const shroudShape = new THREE.Shape();
    shroudShape.moveTo(0.12, 0.54);
    shroudShape.lineTo(0.56, 0.66);
    shroudShape.lineTo(0.46, 0.9);
    shroudShape.lineTo(0.14, 0.8);
    shroudShape.closePath();
    for (const sx of [-1, 1]) {
      const shroud = new THREE.Mesh(
        extrudeBikeProfile(shroudShape, 0.05, 0.015),
        bodyMat,
      );
      shroud.position.x = sx * 0.2;
      g.add(shroud);
    }

    g.add(buildCurvedExhaust(0.22, chromeMat, frameMat, 0.2, 1.0));

    // Sculpted street nose cowl + LED headlamp (tucked cleanly below the raised speedometer!)
    const noseShape = new THREE.Shape();
    noseShape.moveTo(0.5, 0.78);
    noseShape.lineTo(0.8, 0.82);
    noseShape.quadraticCurveTo(0.76, 0.99, 0.56, 1.0);
    noseShape.closePath();
    g.add(new THREE.Mesh(extrudeBikeProfile(noseShape, 0.28, 0.03), bodyMat));

    const hl = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.09, 0.05),
      headlightMat,
    );
    hl.position.set(0, 0.88, -0.79);
    g.add(hl);
  }

  return g;
}

/**
 * Builds the ultra-sculpted motorcycle + capsule-anatomy rider + custom body
 * kits + neon underglow + contact shadow + spring-damper suspension rig.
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

  const sprungGroup = new THREE.Group();
  leanGroup.add(sprungGroup);

  const tireNormalTex = createTireTreadNormalMap();
  const contactShadowTex = createContactShadowTexture();
  const neonGlowTex = createNeonGlowTexture();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: BIKE_PAINTS[initialCustom.paint].hex,
    roughness: 0.18,
    metalness: 0.76,
    envMapIntensity: 1.6,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x161c24,
    roughness: 0.45,
    metalness: 0.62,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.12,
    metalness: 0.94,
    envMapIntensity: 1.75,
  });
  const goldForkMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.22,
    metalness: 0.88,
    envMapIntensity: 1.5,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x1a1b1f,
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
    roughness: 0.06,
    metalness: 0.88,
    transparent: true,
    opacity: 0.62,
    side: THREE.DoubleSide,
    envMapIntensity: 1.9,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfde68a,
    emissiveIntensity: 1.85,
    roughness: 0.12,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 1.0,
    roughness: 0.2,
  });

  // Grounded contact shadow decal
  const contactShadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    opacity: 0.84,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.58, 2.85),
    contactShadowMat,
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.set(0, 0.028, 0.0);
  root.add(contactShadow);

  // Neon underglow ground decal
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

  // Grounded alloy 5-spoke wheels with torus tires + brake rotors
  const frontWheel = createWheel(0.32, 0.13, tireMat, chromeMat, bodyMat);
  frontWheel.position.set(0, 0.32, -0.78);
  leanGroup.add(frontWheel);

  const rearWheel = createWheel(0.33, 0.16, tireMat, chromeMat, bodyMat);
  rearWheel.position.set(0, 0.33, 0.72);
  leanGroup.add(rearWheel);

  // Rear swingarm arms + visible golden coil monoshock spring!
  for (const sx of [-1, 1]) {
    const swing = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.06, 0.56),
      frameMat,
    );
    swing.position.set(sx * 0.12, 0.36, 0.44);
    swing.rotation.x = 0.08;
    leanGroup.add(swing);
  }
  const shock = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.042, 0.32, 10),
    goldForkMat,
  );
  shock.position.set(0, 0.52, 0.28);
  shock.rotation.x = -0.35;
  sprungGroup.add(shock);

  // Rounded engine crankcase + radiator grille
  const engine = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.17, 0.34, 12),
    frameMat,
  );
  engine.rotation.z = Math.PI / 2;
  engine.position.set(0, 0.44, -0.04);
  sprungGroup.add(engine);

  const cyl = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.26, 0.22),
    frameMat,
  );
  cyl.position.set(0, 0.58, -0.14);
  cyl.rotation.x = 0.28;
  sprungGroup.add(cyl);

  const radiator = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.22, 0.05),
    chromeMat,
  );
  radiator.position.set(0, 0.56, -0.36);
  radiator.rotation.x = 0.22;
  sprungGroup.add(radiator);

  // Neon LED chassis strips
  const neonStripMat = new THREE.MeshBasicMaterial({ color: underglowHex });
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

  // Sculpted LED taillight bar
  const tailLight = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.06, 0.06),
    tailLightMat,
  );
  tailLight.position.set(0, 0.84, 0.96);
  sprungGroup.add(tailLight);

  // Front telescopic USD forks
  const forkMeshes: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const fork = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.026, 0.8, 12),
      initialCustom.bodyKit === 'gp' ? goldForkMat : chromeMat,
    );
    fork.position.set(side * 0.13, 0.64, -0.64);
    fork.rotation.x = 0.34;
    sprungGroup.add(fork);
    forkMeshes.push(fork);
  }

  // Swappable custom sculpted body kit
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

  // Handlebars, grips, brake levers, mirrors, and live digital instrument cluster
  const handlebarGroup = new THREE.Group();
  handlebarGroup.position.set(0, 1.01, -0.46);
  sprungGroup.add(handlebarGroup);

  const barCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.36, -0.02, 0.06),
    new THREE.Vector3(-0.18, 0.02, 0),
    new THREE.Vector3(0.18, 0.02, 0),
    new THREE.Vector3(0.36, -0.02, 0.06),
  ]);
  handlebarGroup.add(
    new THREE.Mesh(new THREE.TubeGeometry(barCurve, 12, 0.018, 8, false), chromeMat),
  );

  // Real rear-view looking-glass mirror material (updated with live WebGLRenderTarget texture!)
  const mirrorGlassMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
  });
  const mirrorFallbackMat = new THREE.MeshStandardMaterial({
    color: 0x9fb5c8,
    roughness: 0.05,
    metalness: 0.95,
    envMapIntensity: 1.8,
  });
  const mirrorGlassMeshes: THREE.Mesh[] = [];

  for (const side of [-1, 1]) {
    const grip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.028, 0.14, 10),
      seatMat,
    );
    grip.rotation.z = Math.PI / 2;
    grip.position.set(side * 0.32, -0.015, 0.05);
    handlebarGroup.add(grip);

    const lever = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.014, 0.018),
      chromeMat,
    );
    lever.position.set(side * 0.29, -0.015, 0.01);
    lever.rotation.y = side * 0.18;
    handlebarGroup.add(lever);

    // Curved mirror stalk rising cleanly outward
    const stalk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.009, 0.01, 0.22, 6),
      frameMat,
    );
    stalk.position.set(side * 0.29, 0.11, 0.01);
    stalk.rotation.z = -side * 0.42;
    handlebarGroup.add(stalk);

    // Sleek sculpted trapezoidal motorcycle mirror housing angled toward rider!
    const mirrorAssembly = new THREE.Group();
    mirrorAssembly.position.set(side * 0.37, 0.205, 0.02);
    mirrorAssembly.rotation.y = -side * 0.16; // angle slightly inward toward rider eyes
    mirrorAssembly.rotation.x = -0.08;
    handlebarGroup.add(mirrorAssembly);

    const mShape = new THREE.Shape();
    mShape.moveTo(-0.085, -0.042);
    mShape.lineTo(0.085, -0.036);
    mShape.quadraticCurveTo(0.098, 0, 0.072, 0.045);
    mShape.lineTo(-0.078, 0.042);
    mShape.quadraticCurveTo(-0.098, 0, -0.085, -0.042);
    mShape.closePath();

    const housingGeo = new THREE.ExtrudeGeometry(mShape, {
      depth: 0.022,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.006,
      bevelSegments: 2,
    });
    housingGeo.translate(0, 0, -0.022);
    const housing = new THREE.Mesh(housingGeo, frameMat);
    mirrorAssembly.add(housing);

    // Recessed live rear-view mirror glass plane facing rider (+Z)
    const glassGeo = new THREE.PlaneGeometry(0.155, 0.072);
    // Flip UV horizontally so right/left mirror behaves like a real looking glass!
    const uvAttr = glassGeo.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uvAttr.count; i += 1) {
      uvAttr.setX(i, 1 - uvAttr.getX(i));
    }
    const glass = new THREE.Mesh(glassGeo, mirrorFallbackMat);
    glass.position.set(0, 0.002, 0.008);
    mirrorAssembly.add(glass);
    mirrorGlassMeshes.push(glass);
  }

  // Live digital speedometer cockpit — mounted cleanly ABOVE every body kit nose cowl!
  const dash = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.14, 0.048),
    frameMat,
  );
  dash.position.set(0, 0.145, -0.045);
  dash.rotation.x = -0.34;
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
    new THREE.PlaneGeometry(0.24, 0.115),
    screenMat,
  );
  // Mount as child of dash bezel so screen can NEVER separate or clip!
  dashScreen.position.set(0, 0, 0.027);
  dash.add(dashScreen);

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
    setMirrorTexture(texture: THREE.Texture | null) {
      if (texture) {
        mirrorGlassMat.map = texture;
        mirrorGlassMat.needsUpdate = true;
        for (const m of mirrorGlassMeshes) m.material = mirrorGlassMat;
      } else {
        for (const m of mirrorGlassMeshes) m.material = mirrorFallbackMat;
      }
    },
    updateSuspension(offsetY: number, pitchRad: number, leanRad: number) {
      sprungGroup.position.y = offsetY;
      sprungGroup.rotation.x = pitchRad;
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
      mirrorGlassMat.dispose();
      mirrorFallbackMat.dispose();
    },
  };
}
