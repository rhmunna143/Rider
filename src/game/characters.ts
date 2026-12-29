import * as THREE from 'three';
import type { RiderCharacter } from './types';

export interface BikeRig {
  root: THREE.Group;
  leanGroup: THREE.Group;
  frontWheel: THREE.Group;
  rearWheel: THREE.Group;
  handlebarGroup: THREE.Group;
  riderGroup: THREE.Group;
  tailLightMat: THREE.MeshStandardMaterial;
  blinkMaterials: THREE.MeshStandardMaterial[];
  setCharacterVisibility: (helmetCam: boolean) => void;
  setCharacter: (character: RiderCharacter) => void;
  updateDash: (speedKmh: number, rpmRatio: number) => void;
}

function createWheel(radius: number, width: number, tireMat: THREE.Material, rimMat: THREE.Material): THREE.Group {
  const group = new THREE.Group();
  const tire = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, width, 18),
    tireMat,
  );
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  group.add(tire);

  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, width + 0.02, 12),
    rimMat,
  );
  rim.rotation.z = Math.PI / 2;
  group.add(rim);

  // Subtle spoke bar so spinning motion is readable
  const spoke = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.03, radius * 1.15, 0.04),
    rimMat,
  );
  group.add(spoke);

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
    roughness: 0.6,
    metalness: 0.12,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: isFemale ? 0xf59e0b : 0xea580c,
    roughness: 0.45,
    metalness: 0.15,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: isFemale ? 0x1e293b : 0x334155,
    roughness: 0.85,
  });
  const helmetMat = new THREE.MeshStandardMaterial({
    color: isFemale ? 0xfef3c7 : 0xf8fafc,
    roughness: 0.25,
    metalness: 0.35,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.12,
    metalness: 0.85,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.7,
  });

  // Torso (slightly forward leaning sport-commuter posture)
  const torso = new THREE.Mesh(
    new THREE.BoxGeometry(isFemale ? 0.38 : 0.44, 0.56, 0.26),
    jacketMat,
  );
  torso.position.set(0, 1.12, 0.12);
  torso.rotation.x = -0.32;
  torso.castShadow = true;
  group.add(torso);

  // Jacket reflective shoulder stripe
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(isFemale ? 0.4 : 0.46, 0.08, 0.28),
    accentMat,
  );
  stripe.position.set(0, 1.24, 0.08);
  stripe.rotation.x = -0.32;
  group.add(stripe);

  // Scarf / jacket tail accent for female rider silhouette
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

  // Pelvis / seat contact
  const hips = new THREE.Mesh(
    new THREE.BoxGeometry(isFemale ? 0.38 : 0.4, 0.2, 0.28),
    pantsMat,
  );
  hips.position.set(0, 0.84, 0.26);
  group.add(hips);

  // Legs hugging fuel tank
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

    // Arms reaching handlebars
    const arm = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.11, 0.54),
      jacketMat,
    );
    arm.position.set(side * 0.26, 1.18, -0.18);
    arm.rotation.x = 0.28;
    arm.rotation.y = -side * 0.18;
    group.add(arm);
  }

  // Helmet & Visor
  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.19, 16, 14),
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

  // Female rider ponytail emerging under rear helmet brim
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
      materials: [jacketMat, accentMat, pantsMat, helmetMat, visorMat, bootMat, hairMat],
    };
  }

  return {
    group,
    materials: [jacketMat, accentMat, pantsMat, helmetMat, visorMat, bootMat],
  };
}

/**
 * Builds the motorcycle + swappable male/female rider rig.
 * Both riders share identical hitbox, physics, handling, and scoring.
 */
export function createBikeRig(initialCharacter: RiderCharacter): BikeRig {
  const root = new THREE.Group();
  const leanGroup = new THREE.Group();
  root.add(leanGroup);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626, // classic highway crimson commuter-sport tank
    roughness: 0.28,
    metalness: 0.45,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.55,
    metalness: 0.5,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.2,
    metalness: 0.85,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.92,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfde68a,
    emissiveIntensity: 1.5,
    roughness: 0.15,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 0.8,
    roughness: 0.2,
  });

  // Wheels
  const frontWheel = createWheel(0.32, 0.13, tireMat, chromeMat);
  frontWheel.position.set(0, 0.32, -0.78);
  leanGroup.add(frontWheel);

  const rearWheel = createWheel(0.33, 0.16, tireMat, chromeMat);
  rearWheel.position.set(0, 0.33, 0.72);
  leanGroup.add(rearWheel);

  // Main chassis / engine block
  const engine = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.32, 0.58),
    frameMat,
  );
  engine.position.set(0, 0.46, 0);
  engine.castShadow = true;
  leanGroup.add(engine);

  // Fuel tank
  const tank = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.24, 0.62),
    bodyMat,
  );
  tank.position.set(0, 0.82, -0.18);
  tank.rotation.x = 0.08;
  tank.castShadow = true;
  leanGroup.add(tank);

  // Seat
  const seat = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 0.12, 0.72),
    tireMat,
  );
  seat.position.set(0, 0.76, 0.36);
  leanGroup.add(seat);

  // Rear cowl + tail light
  const tail = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.14, 0.34),
    bodyMat,
  );
  tail.position.set(0, 0.8, 0.78);
  tail.rotation.x = 0.12;
  leanGroup.add(tail);

  const tailLight = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 0.07, 0.06),
    tailLightMat,
  );
  tailLight.position.set(0, 0.8, 0.96);
  leanGroup.add(tailLight);

  // Exhaust pipe (right side)
  const exhaust = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.045, 0.92, 10),
    chromeMat,
  );
  exhaust.rotation.x = Math.PI / 2 - 0.1;
  exhaust.position.set(0.23, 0.36, 0.42);
  leanGroup.add(exhaust);

  // Front forks
  for (const side of [-1, 1]) {
    const fork = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.028, 0.76, 8),
      chromeMat,
    );
    fork.position.set(side * 0.13, 0.64, -0.64);
    fork.rotation.x = 0.34;
    leanGroup.add(fork);
  }

  // Handlebar & cockpit group (visible in helmet cam!)
  const handlebarGroup = new THREE.Group();
  handlebarGroup.position.set(0, 1.01, -0.46);
  leanGroup.add(handlebarGroup);

  const bar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.02, 0.74, 8),
    chromeMat,
  );
  bar.rotation.z = Math.PI / 2;
  handlebarGroup.add(bar);

  for (const side of [-1, 1]) {
    const grip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.028, 0.14, 8),
      tireMat,
    );
    grip.rotation.z = Math.PI / 2;
    grip.position.set(side * 0.32, 0, 0.02);
    handlebarGroup.add(grip);

    // Side mirrors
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

  // Live digital instrument cluster (renders real KM/H + RPM bar in helmet cam!)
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

    // RPM segments along top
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

    // Digital speed readout
    dashCtx.fillStyle = '#f8fafc';
    dashCtx.font = 'bold 58px monospace';
    dashCtx.textAlign = 'center';
    dashCtx.textBaseline = 'middle';
    dashCtx.fillText(String(s).padStart(3, ' '), 106, 74);

    dashCtx.fillStyle = '#34d399';
    dashCtx.font = 'bold 20px sans-serif';
    dashCtx.fillText('KM/H', 202, 82);

    const gear = s === 0 ? 'N' : s < 28 ? '1' : s < 52 ? '2' : s < 82 ? '3' : s < 114 ? '4' : '5';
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

  // Headlight fairing
  const cowl = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.22, 0.22),
    bodyMat,
  );
  cowl.position.set(0, -0.08, -0.18);
  handlebarGroup.add(cowl);

  const headlight = new THREE.Mesh(
    new THREE.BoxGeometry(0.19, 0.1, 0.05),
    headlightMat,
  );
  headlight.position.set(0, -0.09, -0.29);
  handlebarGroup.add(headlight);

  // Rider mesh (male or female)
  const riderGroup = new THREE.Group();
  leanGroup.add(riderGroup);

  const baseBlinkMaterials = [bodyMat, frameMat, chromeMat];
  let currentRiderMaterials: THREE.MeshStandardMaterial[] = [];

  const mountCharacter = (character: RiderCharacter) => {
    while (riderGroup.children.length > 0) {
      riderGroup.remove(riderGroup.children[0]);
    }
    const built = buildRiderMesh(character);
    riderGroup.add(built.group);
    currentRiderMaterials = built.materials;
  };

  mountCharacter(initialCharacter);

  const rig: BikeRig = {
    root,
    leanGroup,
    frontWheel,
    rearWheel,
    handlebarGroup,
    riderGroup,
    tailLightMat,
    get blinkMaterials() {
      return [...baseBlinkMaterials, ...currentRiderMaterials];
    },
    setCharacterVisibility(helmetCam: boolean) {
      riderGroup.visible = !helmetCam;
    },
    setCharacter(character: RiderCharacter) {
      mountCharacter(character);
    },
    updateDash(speedKmh: number, rpmRatio: number) {
      renderDash(speedKmh, rpmRatio);
    },
  };

  return rig;
}
