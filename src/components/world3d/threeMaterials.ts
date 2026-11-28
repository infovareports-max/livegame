import * as THREE from 'three';
import { getBiomeAt, MAP_SIZE, THRONE_COORD } from '../../shared/gameTypes';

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

export interface RealmMaterials {
  stoneWall: THREE.MeshStandardMaterial;
  stoneDark: THREE.MeshStandardMaterial;
  marble: THREE.MeshStandardMaterial;
  gold: THREE.MeshStandardMaterial;
  bronze: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  roofSlate: THREE.MeshStandardMaterial;
  shieldDome: THREE.MeshPhysicalMaterial;
  shieldRing: THREE.MeshBasicMaterial;
  fireEmissive: THREE.MeshStandardMaterial;
  iceEmissive: THREE.MeshStandardMaterial;
  emeraldEmissive: THREE.MeshStandardMaterial;
  crimsonEmissive: THREE.MeshStandardMaterial;
  hitProxy: THREE.MeshBasicMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  getBannerMaterial: (hex: string) => THREE.MeshStandardMaterial;
  dispose: () => void;
}

export function createRealmMaterials(isSoftwareGl: boolean): RealmMaterials {
  const bannerCache = new Map<string, THREE.MeshStandardMaterial>();

  const stoneWall = new THREE.MeshStandardMaterial({
    color: 0x646e7e,
    roughness: 0.84,
    metalness: 0.08,
  });
  const stoneDark = new THREE.MeshStandardMaterial({
    color: 0x2b313d,
    roughness: 0.9,
    metalness: 0.1,
  });
  const marble = new THREE.MeshStandardMaterial({
    color: 0xe6dfd1,
    roughness: 0.42,
    metalness: 0.14,
  });
  const gold = new THREE.MeshStandardMaterial({
    color: 0xd4af37,
    roughness: 0.24,
    metalness: 0.88,
  });
  const bronze = new THREE.MeshStandardMaterial({
    color: 0xa16207,
    roughness: 0.34,
    metalness: 0.78,
  });
  const wood = new THREE.MeshStandardMaterial({
    color: 0x6b4423,
    roughness: 0.86,
    metalness: 0.04,
  });
  const roofSlate = new THREE.MeshStandardMaterial({
    color: 0x232d3f,
    roughness: 0.65,
    metalness: 0.22,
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
    opacity: 0.75,
    depthWrite: false,
  });

  const fireEmissive = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xea580c,
    emissiveIntensity: 1.35,
    roughness: 0.32,
    metalness: 0.45,
  });

  const iceEmissive = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 1.35,
    roughness: 0.22,
    metalness: 0.35,
  });

  const emeraldEmissive = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x059669,
    emissiveIntensity: 0.9,
    roughness: 0.35,
    metalness: 0.3,
  });

  const crimsonEmissive = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xb91c1c,
    emissiveIntensity: 1.4,
    roughness: 0.3,
    metalness: 0.4,
  });

  const hitProxy = new THREE.MeshBasicMaterial({
    visible: false,
  });

  const contactShadow = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
  });

  const baseMats: THREE.Material[] = [
    stoneWall,
    stoneDark,
    marble,
    gold,
    bronze,
    wood,
    roofSlate,
    shieldDome,
    shieldRing,
    fireEmissive,
    iceEmissive,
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
        emissiveIntensity: 0.16,
        roughness: 0.48,
        metalness: 0.24,
      });
      bannerCache.set(key, mat);
    }
    return mat;
  };

  return {
    stoneWall,
    stoneDark,
    marble,
    gold,
    bronze,
    wood,
    roofSlate,
    shieldDome,
    shieldRing,
    fireEmissive,
    iceEmissive,
    emeraldEmissive,
    crimsonEmissive,
    hitProxy,
    contactShadow,
    getBannerMaterial,
    dispose: () => {
      for (const m of baseMats) m.dispose();
      for (const m of bannerCache.values()) m.dispose();
      bannerCache.clear();
    },
  };
}

/**
 * Generates the 1 km × 1 km (1000 × 1000) procedural biome & imperial road ground texture.
 */
export function createRealmTerrainTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const scale = size / MAP_SIZE;

  // Base biome fill across 40x40 macro blocks with subtle organic noise
  const step = 16;
  for (let my = 0; my < MAP_SIZE; my += step) {
    for (let mx = 0; mx < MAP_SIZE; mx += step) {
      const biome = getBiomeAt(mx + step * 0.5, my + step * 0.5);
      const n = (((mx * 73856093) ^ (my * 19349663)) & 31) / 31;
      let color = '#16231d';
      if (biome === 'heartland') {
        color = n > 0.5 ? '#2b251c' : '#241f18';
      } else if (biome === 'frost') {
        color = n > 0.5 ? '#1b2c3e' : '#162434';
      } else if (biome === 'ashfire') {
        color = n > 0.5 ? '#2c191a' : '#221416';
      } else {
        color = n > 0.5 ? '#162721' : '#12201b';
      }
      ctx.fillStyle = color;
      ctx.fillRect(mx * scale, my * scale, step * scale + 1, step * scale + 1);
    }
  }

  // Soft radial biome glow around Heartland Throne
  const cx = THRONE_COORD * scale;
  const cy = THRONE_COORD * scale;
  const heartGrad = ctx.createRadialGradient(cx, cy, 12, cx, cy, 150 * scale);
  heartGrad.addColorStop(0, 'rgba(212, 175, 55, 0.24)');
  heartGrad.addColorStop(0.65, 'rgba(180, 140, 60, 0.09)');
  heartGrad.addColorStop(1, 'rgba(212, 175, 55, 0)');
  ctx.fillStyle = heartGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 150 * scale, 0, Math.PI * 2);
  ctx.fill();

  // Imperial Stone Highways connecting Throne (500,500) to cardinal Sanctuaries & Trade Outposts
  const hubs = [
    [240, 240],
    [760, 240],
    [240, 760],
    [760, 760],
    [500, 140],
    [500, 860],
    [140, 500],
    [860, 500],
    [320, 320],
    [680, 320],
    [320, 680],
    [680, 680],
  ];

  ctx.strokeStyle = 'rgba(212, 175, 55, 0.22)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (const [hx, hy] of hubs) {
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(hx * scale, hy * scale);
    ctx.stroke();
  }

  // Outer Trade Ring Highway
  ctx.strokeStyle = 'rgba(236, 230, 216, 0.12)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 255 * scale, 0, Math.PI * 2);
  ctx.stroke();

  // Subtle 100m sector grid lines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.055)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= MAP_SIZE; i += 100) {
    const p = i * scale;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.max(1, maxAnisotropy);
  texture.needsUpdate = true;
  return texture;
}

export function createNameplateSprite(
  label: string,
  subLabel: string,
  accentHex: string,
  shielded = false
): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 84;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Dark solid slate banner
  ctx.fillStyle = 'rgba(11, 13, 18, 0.92)';
  ctx.beginPath();
  ctx.roundRect(10, 8, 300, 68, 12);
  ctx.fill();

  ctx.strokeStyle = shielded ? '#38BDF8' : accentHex;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = shielded ? '#7DD3FC' : accentHex;
  ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const clipped = label.length > 18 ? `${label.slice(0, 17)}…` : label;
  ctx.fillText(clipped, 160, 31);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '600 16px "JetBrains Mono", monospace';
  ctx.fillText(subLabel, 160, 56);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(14, 3.6, 1);
  sprite.renderOrder = 10;
  return sprite;
}
