import * as THREE from 'three';

/**
 * Generates a procedural golden-hour equirectangular HDR-like environment map
 * compiled through PMREMGenerator for physically-based reflections on bike
 * fairings, chrome forks, mirrors, helmet visor, vehicle glass, and water.
 */
export function createGoldenHourEnvironment(
  renderer: THREE.WebGLRenderer,
): { envMap: THREE.Texture; dispose: () => void } {
  const width = 512;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Vertical sky-to-ground gradient matching the Kushtia–Meherpur golden hour
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0.0, '#7ea2c6'); // zenith sky blue
    grad.addColorStop(0.28, '#c8d6e3'); // soft upper mist
    grad.addColorStop(0.46, '#f7e5c6'); // glowing horizon band
    grad.addColorStop(0.51, '#ffefd0'); // bright horizon bounce
    grad.addColorStop(0.55, '#6b6759'); // asphalt/shoulder bounce
    grad.addColorStop(0.75, '#465432'); // rural olive vegetation bounce
    grad.addColorStop(1.0, '#2a331d'); // deep ground
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Soft bright sun disc + golden bloom right along horizon forward azimuth
    const sunX = width * 0.48;
    const sunY = height * 0.43;
    const bloom = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 108);
    bloom.addColorStop(0.0, 'rgba(255,252,240,1.0)');
    bloom.addColorStop(0.18, 'rgba(255,236,195,0.85)');
    bloom.addColorStop(0.5, 'rgba(252,209,150,0.28)');
    bloom.addColorStop(1.0, 'rgba(252,209,150,0.0)');
    ctx.fillStyle = bloom;
    ctx.fillRect(0, 0, width, height);

    // Subtle secondary rim sky highlight for crisp side reflections on tank & mirrors
    const rim = ctx.createRadialGradient(width * 0.85, height * 0.25, 2, width * 0.85, height * 0.25, 80);
    rim.addColorStop(0.0, 'rgba(214,234,255,0.55)');
    rim.addColorStop(1.0, 'rgba(214,234,255,0.0)');
    ctx.fillStyle = rim;
    ctx.fillRect(0, 0, width, height);
  }

  const eqTex = new THREE.CanvasTexture(canvas);
  eqTex.mapping = THREE.EquirectangularReflectionMapping;
  eqTex.colorSpace = THREE.SRGBColorSpace;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const renderTarget = pmrem.fromEquirectangular(eqTex);
  const envMap = renderTarget.texture;

  eqTex.dispose();
  pmrem.dispose();

  return {
    envMap,
    dispose: () => {
      renderTarget.dispose();
      envMap.dispose();
    },
  };
}

/**
 * Generates a tangent-space normal map from a height/albedo canvas using a
 * Sobel gradient operator so sunlight produces realistic surface relief.
 */
export function createNormalMapFromCanvas(
  sourceCanvas: HTMLCanvasElement,
  strength = 1.6,
  repeat = true,
): THREE.CanvasTexture {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const srcCtx = sourceCanvas.getContext('2d');
  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d');

  if (srcCtx && outCtx) {
    const src = srcCtx.getImageData(0, 0, w, h).data;
    const dst = outCtx.createImageData(w, h);
    const d = dst.data;

    const luma = (x: number, y: number): number => {
      const wx = ((x % w) + w) % w;
      const wy = ((y % h) + h) % h;
      const i = (wy * w + wx) * 4;
      return (src[i] * 0.299 + src[i + 1] * 0.587 + src[i + 2] * 0.114) / 255;
    };

    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const tl = luma(x - 1, y - 1);
        const t = luma(x, y - 1);
        const tr = luma(x + 1, y - 1);
        const l = luma(x - 1, y);
        const r = luma(x + 1, y);
        const bl = luma(x - 1, y + 1);
        const b = luma(x, y + 1);
        const br = luma(x + 1, y + 1);

        const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
        const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
        const dz = 1.0;

        const invLen = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);
        const idx = (y * w + x) * 4;
        d[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
        d[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
        d[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
        d[idx + 3] = 255;
      }
    }
    outCtx.putImageData(dst, 0, 0);
  }

  const tex = new THREE.CanvasTexture(outCanvas);
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.RepeatWrapping;
  return tex;
}

/**
 * Generates a subtle procedural normal map for rubber tire tread grip & carbon weave.
 */
export function createTireTreadNormalMap(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#303030';
    ctx.lineWidth = 6;
    for (let y = -16; y < 144; y += 16) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(64, y + 12);
      ctx.lineTo(128, y);
      ctx.stroke();
    }
  }
  return createNormalMapFromCanvas(c, 2.2, true);
}

/**
 * Generates a soft Gaussian contact shadow decal texture for grounding the
 * motorcycle and every traffic vehicle onto the road surface.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 128, 256);
    const grad = ctx.createRadialGradient(64, 128, 10, 64, 128, 112);
    grad.addColorStop(0.0, 'rgba(6,8,10,0.82)');
    grad.addColorStop(0.45, 'rgba(6,8,10,0.52)');
    grad.addColorStop(0.75, 'rgba(6,8,10,0.18)');
    grad.addColorStop(1.0, 'rgba(6,8,10,0.0)');
    ctx.save();
    ctx.translate(64, 128);
    ctx.scale(0.56, 1.0);
    ctx.translate(-64, -128);
    ctx.fillStyle = grad;
    ctx.fillRect(-64, 0, 256, 256);
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a smooth elongated neon underglow decal texture projected beneath
 * the motorcycle chassis using AdditiveBlending.
 */
export function createNeonGlowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 128, 256);
    const grad = ctx.createRadialGradient(64, 128, 6, 64, 128, 112);
    grad.addColorStop(0.0, 'rgba(255,255,255,0.95)');
    grad.addColorStop(0.35, 'rgba(255,255,255,0.55)');
    grad.addColorStop(0.7, 'rgba(255,255,255,0.18)');
    grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.save();
    ctx.translate(64, 128);
    ctx.scale(0.62, 1.0);
    ctx.translate(-64, -128);
    ctx.fillStyle = grad;
    ctx.fillRect(-64, 0, 256, 256);
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
