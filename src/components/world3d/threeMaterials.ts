import * as THREE from 'three';

export function detectSoftwareGl(): boolean {
  if (typeof document === 'undefined') return true;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return [c, c.getContext('2d')!];
}

function createAshlarStoneMaps(maxAniso: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const [ac, actx] = makeCanvas(size);
  const [bc, bctx] = makeCanvas(size);

  actx.fillStyle = '#5a6370';
  actx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#404040';
  bctx.fillRect(0, 0, size, size);

  const rows = 8;
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 4;
    const colW = size / cols;
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const seed = ((r * 31 + c * 17) & 15) / 15;
      const x = c * colW + offset;
      const y = r * rowH;
      const tone = Math.floor(118 + seed * 36);
      actx.fillStyle = `rgb(${tone},${tone + 4},${tone + 10})`;
      actx.fillRect(x + 2, y + 2, colW - 4, rowH - 4);

      const bTone = Math.floor(165 + seed * 55);
      bctx.fillStyle = `rgb(${bTone},${bTone},${bTone})`;
      bctx.fillRect(x + 2, y + 2, colW - 4, rowH - 4);
    }
  }

  // Fine weathered grain
  for (let i = 0; i < 1400; i++) {
    const gx = ((i * 73856093) % size + size) % size;
    const gy = ((i * 19349663) % size + size) % size;
    const dark = i % 3 === 0;
    actx.fillStyle = dark ? 'rgba(20,25,32,0.14)' : 'rgba(255,255,255,0.09)';
    actx.fillRect(gx, gy, 2, 2);
    bctx.fillStyle = dark ? 'rgba(80,80,80,0.28)' : 'rgba(220,220,220,0.22)';
    bctx.fillRect(gx, gy, 2, 2);
  }

  const map = new THREE.CanvasTexture(ac);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.anisotropy = maxAniso;

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);
  bumpMap.anisotropy = maxAniso;

  return { map, bumpMap };
}

function createSlateRoofMaps(maxAniso: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const [ac, actx] = makeCanvas(size);
  const [bc, bctx] = makeCanvas(size);

  actx.fillStyle = '#263143';
  actx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#505050';
  bctx.fillRect(0, 0, size, size);

  const rows = 10;
  const cols = 8;
  const rh = size / rows;
  const cw = size / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const shade = (((r * 19 + c * 41) & 15) / 15) * 18;
      const x = c * cw + off;
      const y = r * rh;
      actx.fillStyle = `rgb(${38 + shade},${52 + shade},${72 + shade})`;
      actx.fillRect(x + 1, y + 1, cw - 2, rh - 3);
      actx.fillStyle = 'rgba(255,255,255,0.08)';
      actx.fillRect(x + 1, y + rh - 4, cw - 2, 2);

      const bv = Math.floor(150 + shade * 3);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(x + 1, y + 1, cw - 2, rh - 3);
    }
  }

  const map = new THREE.CanvasTexture(ac);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 2);
  map.anisotropy = maxAniso;

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 2);
  bumpMap.anisotropy = maxAniso;
  return { map, bumpMap };
}

function createWoodPlankMaps(maxAniso: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const [ac, actx] = makeCanvas(size);
  const [bc, bctx] = makeCanvas(size);

  actx.fillStyle = '#6f4826';
  actx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  const planks = 8;
  const pw = size / planks;
  for (let p = 0; p < planks; p++) {
    const shade = ((p * 23) & 7) * 4;
    actx.fillStyle = `rgb(${102 + shade},${66 + shade},${34 + Math.floor(shade * 0.6)})`;
    actx.fillRect(p * pw + 1, 0, pw - 2, size);
    actx.fillStyle = '#2d1a0c';
    actx.fillRect(p * pw, 0, 2, size);
    bctx.fillStyle = '#383838';
    bctx.fillRect(p * pw, 0, 2, size);

    for (let g = 0; g < 18; g++) {
      const gx = p * pw + 3 + ((g * 13) % Math.max(4, pw - 5));
      actx.fillStyle = 'rgba(40,20,8,0.16)';
      actx.fillRect(gx, 0, 1, size);
      bctx.fillStyle = 'rgba(110,110,110,0.22)';
      bctx.fillRect(gx, 0, 1, size);
    }
  }

  const map = new THREE.CanvasTexture(ac);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAniso;

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAniso;

  return { map, bumpMap };
}

function createWingMembraneTexture(aspectHex: string, veinHex: string): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size);

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, aspectHex);
  grad.addColorStop(1, '#1a1110');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Wing finger ribs & glowing vein webbing
  ctx.strokeStyle = veinHex;
  ctx.lineWidth = 4;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(0, 20 + i * 24);
    ctx.quadraticCurveTo(size * 0.45, 35 + i * 48, size, 16 + i * 62);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 24; i++) {
    ctx.beginPath();
    ctx.moveTo((i * 29) % size, 0);
    ctx.lineTo(((i * 53) % size), size);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface RealmMaterials {
  stoneWall: THREE.MeshStandardMaterial;
  stoneDark: THREE.MeshStandardMaterial;
  marble: THREE.MeshStandardMaterial;
  steelArmor: THREE.MeshStandardMaterial;
  skinTone: THREE.MeshStandardMaterial;
  gold: THREE.MeshStandardMaterial;
  bronze: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  roofSlate: THREE.MeshStandardMaterial;
  horseBrown: THREE.MeshStandardMaterial;
  horseWhite: THREE.MeshStandardMaterial;
  sailCanvas: THREE.MeshStandardMaterial;
  shieldDome: THREE.MeshPhysicalMaterial;
  shieldRing: THREE.MeshBasicMaterial;
  fireEmissive: THREE.MeshStandardMaterial;
  iceEmissive: THREE.MeshStandardMaterial;
  fireWing: THREE.MeshStandardMaterial;
  iceWing: THREE.MeshStandardMaterial;
  emeraldEmissive: THREE.MeshStandardMaterial;
  crimsonEmissive: THREE.MeshStandardMaterial;
  hitProxy: THREE.MeshBasicMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  getBannerMaterial: (hex: string) => THREE.MeshStandardMaterial;
  dispose: () => void;
}

export function createRealmMaterials(
  isSoftwareGl: boolean,
  maxAnisotropy = 4
): RealmMaterials {
  const bannerCache = new Map<string, THREE.MeshStandardMaterial>();
  const disposableTextures: THREE.Texture[] = [];

  const stoneMaps = createAshlarStoneMaps(maxAnisotropy);
  const slateMaps = createSlateRoofMaps(maxAnisotropy);
  const woodMaps = createWoodPlankMaps(maxAnisotropy);
  const fireWingTex = createWingMembraneTexture('#9a3412', '#fbbf24');
  const iceWingTex = createWingMembraneTexture('#075985', '#7dd3fc');
  disposableTextures.push(
    stoneMaps.map,
    stoneMaps.bumpMap,
    slateMaps.map,
    slateMaps.bumpMap,
    woodMaps.map,
    woodMaps.bumpMap,
    fireWingTex,
    iceWingTex
  );

  const stoneWall = new THREE.MeshStandardMaterial({
    color: 0xb8c0cc,
    map: stoneMaps.map,
    bumpMap: stoneMaps.bumpMap,
    bumpScale: 0.14,
    roughness: 0.86,
    metalness: 0.06,
  });

  const stoneDark = new THREE.MeshStandardMaterial({
    color: 0x5c6472,
    map: stoneMaps.map,
    bumpMap: stoneMaps.bumpMap,
    bumpScale: 0.16,
    roughness: 0.92,
    metalness: 0.08,
  });

  const marble = new THREE.MeshStandardMaterial({
    color: 0xf1ece1,
    roughness: 0.36,
    metalness: 0.12,
  });

  const steelArmor = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.28,
    metalness: 0.88,
  });

  const skinTone = new THREE.MeshStandardMaterial({
    color: 0xd9a786,
    roughness: 0.72,
    metalness: 0.02,
  });

  const gold = new THREE.MeshStandardMaterial({
    color: 0xe6be46,
    roughness: 0.22,
    metalness: 0.92,
  });

  const bronze = new THREE.MeshStandardMaterial({
    color: 0xb47318,
    roughness: 0.34,
    metalness: 0.8,
  });

  const wood = new THREE.MeshStandardMaterial({
    color: 0xc89e74,
    map: woodMaps.map,
    bumpMap: woodMaps.bumpMap,
    bumpScale: 0.1,
    roughness: 0.84,
    metalness: 0.04,
  });

  const roofSlate = new THREE.MeshStandardMaterial({
    color: 0x9cb1cf,
    map: slateMaps.map,
    bumpMap: slateMaps.bumpMap,
    bumpScale: 0.12,
    roughness: 0.62,
    metalness: 0.22,
  });

  const horseBrown = new THREE.MeshStandardMaterial({
    color: 0x5c361d,
    roughness: 0.68,
    metalness: 0.06,
  });

  const horseWhite = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.56,
    metalness: 0.08,
  });

  const sailCanvas = new THREE.MeshStandardMaterial({
    color: 0xefe7d3,
    roughness: 0.82,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  const shieldDome = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.45,
    roughness: 0.15,
    metalness: 0.1,
    clearcoat: 1.0,
    transmission: isSoftwareGl ? 0 : 0.45,
    transparent: true,
    opacity: isSoftwareGl ? 0.32 : 0.44,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const shieldRing = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });

  const fireEmissive = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xea580c,
    emissiveIntensity: 1.25,
    roughness: 0.34,
    metalness: 0.42,
  });

  const iceEmissive = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 1.2,
    roughness: 0.22,
    metalness: 0.35,
  });

  const fireWing = new THREE.MeshStandardMaterial({
    map: fireWingTex,
    emissive: 0x9a3412,
    emissiveIntensity: 0.45,
    roughness: 0.45,
    metalness: 0.15,
    side: THREE.DoubleSide,
  });

  const iceWing = new THREE.MeshStandardMaterial({
    map: iceWingTex,
    emissive: 0x0369a1,
    emissiveIntensity: 0.45,
    roughness: 0.32,
    metalness: 0.2,
    side: THREE.DoubleSide,
  });

  const emeraldEmissive = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x059669,
    emissiveIntensity: 0.65,
    roughness: 0.48,
    metalness: 0.2,
  });

  const crimsonEmissive = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xb91c1c,
    emissiveIntensity: 1.35,
    roughness: 0.3,
    metalness: 0.4,
  });

  const hitProxy = new THREE.MeshBasicMaterial({
    visible: false,
  });

  const contactShadow = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });

  const baseMats: THREE.Material[] = [
    stoneWall,
    stoneDark,
    marble,
    steelArmor,
    skinTone,
    gold,
    bronze,
    wood,
    roofSlate,
    horseBrown,
    horseWhite,
    sailCanvas,
    shieldDome,
    shieldRing,
    fireEmissive,
    iceEmissive,
    fireWing,
    iceWing,
    emeraldEmissive,
    crimsonEmissive,
    hitProxy,
    contactShadow,
  ];

  const getBannerMaterial = (hex: string): THREE.MeshStandardMaterial => {
    const key = hex.toLowerCase();
    let mat = bannerCache.get(key);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(hex),
        emissive: new THREE.Color(hex),
        emissiveIntensity: 0.14,
        roughness: 0.56,
        metalness: 0.18,
        side: THREE.DoubleSide,
      });
      bannerCache.set(key, mat);
    }
    return mat;
  };

  return {
    stoneWall,
    stoneDark,
    marble,
    steelArmor,
    skinTone,
    gold,
    bronze,
    wood,
    roofSlate,
    horseBrown,
    horseWhite,
    sailCanvas,
    shieldDome,
    shieldRing,
    fireEmissive,
    iceEmissive,
    fireWing,
    iceWing,
    emeraldEmissive,
    crimsonEmissive,
    hitProxy,
    contactShadow,
    getBannerMaterial,
    dispose: () => {
      for (const t of disposableTextures) t.dispose();
      for (const m of baseMats) m.dispose();
      for (const m of bannerCache.values()) m.dispose();
      bannerCache.clear();
    },
  };
}

/**
 * Procedural atmospheric golden-hour sky dome (BackSide) matched with horizon fog.
 */
export function createSkyDome(): {
  mesh: THREE.Mesh;
  dispose: () => void;
} {
  const geo = new THREE.SphereGeometry(1400, 32, 20);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x0f1f38) },
      midColor: { value: new THREE.Color(0x28476b) },
      horizonColor: { value: new THREE.Color(0x4c6278) },
      sunDir: { value: new THREE.Vector3(0.55, 0.32, 0.45).normalize() },
      sunGlowColor: { value: new THREE.Color(0xf7c57c) },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      uniform vec3 sunDir;
      uniform vec3 sunGlowColor;
      varying vec3 vWorldDir;
      void main() {
        float h = clamp(vWorldDir.y, 0.0, 1.0);
        vec3 sky = mix(horizonColor, midColor, smoothstep(0.0, 0.28, h));
        sky = mix(sky, topColor, smoothstep(0.25, 0.85, h));
        float sunAmt = max(0.0, dot(normalize(vWorldDir), sunDir));
        sky += sunGlowColor * pow(sunAmt, 14.0) * 0.42;
        sky += sunGlowColor * pow(sunAmt, 120.0) * 0.7;
        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return {
    mesh,
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}

/**
 * Wind-swaying instanced 3D grass material using onBeforeCompile PBR extension.
 */
export function createWindGrassMaterial(
  timeUniform: { value: number }
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.74,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = timeUniform;
    shader.vertexShader =
      `uniform float uTime;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vec3 instPos = vec3(0.0);
        #ifdef USE_INSTANCING
          instPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        #endif
        float tipWeight = clamp(position.y / 1.15, 0.0, 1.0);
        float wave = sin(uTime * 2.3 + instPos.x * 0.14 + instPos.z * 0.11) * 0.22
                   + cos(uTime * 1.4 + instPos.x * 0.07 - instPos.z * 0.09) * 0.11;
        transformed.x += wave * tipWeight * tipWeight;
        transformed.z += wave * 0.45 * tipWeight * tipWeight;
        `
      );
  };
  return mat;
}

/**
 * Shimmering river water PBR material with subtle vertex wave motion.
 */
export function createWaterMaterial(
  timeUniform: { value: number }
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0x1d5f7a,
    emissive: 0x0a2536,
    emissiveIntensity: 0.35,
    roughness: 0.14,
    metalness: 0.32,
    transparent: true,
    opacity: 0.86,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = timeUniform;
    shader.vertexShader =
      `uniform float uTime;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        transformed.y += sin(position.x * 0.18 + uTime * 1.9) * 0.045
                       + cos(position.z * 0.22 + uTime * 1.5) * 0.045;
        `
      );
  };
  return mat;
}

export function createNameplateSprite(
  label: string,
  subLabel: string,
  accentHex: string,
  shielded = false
): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 340;
  canvas.height = 88;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Dark royal nameplate with subtle top highlight bevel
  ctx.fillStyle = 'rgba(11, 14, 20, 0.9)';
  ctx.beginPath();
  ctx.roundRect(10, 8, 320, 72, 10);
  ctx.fill();

  ctx.strokeStyle = shielded ? '#38BDF8' : accentHex;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = shielded ? '#7DD3FC' : accentHex;
  ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const clipped = label.length > 20 ? `${label.slice(0, 19)}…` : label;
  ctx.fillText(clipped, 170, 32);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '600 15px "JetBrains Mono", monospace';
  ctx.fillText(subLabel, 170, 58);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(14.5, 3.75, 1);
  sprite.renderOrder = 10;
  return sprite;
}
