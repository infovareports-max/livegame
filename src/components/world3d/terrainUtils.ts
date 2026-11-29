import * as THREE from 'three';
import { getBiomeAt, MAP_SIZE, THRONE_COORD } from '../../shared/gameTypes';

function hash2D(ix: number, iz: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

export function valueNoise2D(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = smoothstep(x - ix);
  const fz = smoothstep(z - iz);

  const v00 = hash2D(ix, iz);
  const v10 = hash2D(ix + 1, iz);
  const v01 = hash2D(ix, iz + 1);
  const v11 = hash2D(ix + 1, iz + 1);

  const vx0 = v00 + (v10 - v00) * fx;
  const vx1 = v01 + (v11 - v01) * fx;
  return vx0 + (vx1 - vx0) * fz;
}

export function fbm2D(x: number, z: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise2D(x * freq, z * freq) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.05;
  }
  return sum / norm;
}

export const WATER_LEVEL = -0.35;

/**
 * Signed distance-like channel depth for two winding scenic rivers crossing the realm.
 * Returns 0..1 where 1 = center of river bed.
 */
export function riverFactorAt(x: number, z: number): number {
  // River 1: Sweeping Western Emerald River (curves north-west to south-west)
  const curve1X = 290 + Math.sin(z * 0.0085) * 68 + Math.cos(z * 0.021) * 22;
  const dist1 = Math.abs(x - curve1X);

  // River 2: Sweeping Eastern Sunstream River (curves north-east to south-east)
  const curve2X = 715 + Math.cos(z * 0.0075 + 0.8) * 65 + Math.sin(z * 0.019) * 20;
  const dist2 = Math.abs(x - curve2X);

  const halfWidth = 11.5;
  const minDist = Math.min(dist1, dist2);
  if (minDist >= halfWidth) return 0;

  // Keep Throne terrace (500,500) dry
  const throneDist = Math.hypot(x - THRONE_COORD, z - THRONE_COORD);
  if (throneDist < 95) return 0;

  const t = 1 - minDist / halfWidth;
  return smoothstep(t);
}

const MAJOR_HUBS: ReadonlyArray<[number, number, number]> = [
  [THRONE_COORD, THRONE_COORD, 34],
  [240, 240, 16],
  [760, 240, 16],
  [240, 760, 16],
  [760, 760, 16],
  [500, 140, 14],
  [500, 860, 14],
  [140, 500, 14],
  [860, 500, 14],
  [320, 320, 13],
  [680, 320, 13],
  [320, 680, 13],
  [680, 680, 13],
];

/**
 * Single source of truth for 3D terrain elevation at any (x, z) world coordinate.
 */
export function terrainHeightAt(x: number, z: number): number {
  const biome = getBiomeAt(x, z);
  const macro = fbm2D(x * 0.009, z * 0.009, 4);
  const detail = fbm2D(x * 0.036 + 17.3, z * 0.036 + 9.1, 3);

  let h = (macro - 0.35) * 6.5 + (detail - 0.5) * 1.6;

  if (biome === 'frost') {
    // Rugged northern alpine foothills
    const ridge = Math.abs(fbm2D(x * 0.014 + 4.2, z * 0.014, 3) - 0.5) * 2;
    h += 1.4 + (1 - ridge) * 3.4;
  } else if (biome === 'ashfire') {
    // Craggy volcanic ridges & calderas
    const crag = fbm2D(x * 0.02 + 31, z * 0.02 + 12, 3);
    h += 0.8 + Math.pow(crag, 1.5) * 4.0;
  } else if (biome === 'heartland') {
    // Gentle elevated central plateau
    h = h * 0.55 + 1.1;
  } else {
    // Rolling Emerald Wilds meadows
    h = Math.max(0.15, h * 0.85 + 0.9);
  }

  // Carve winding river channels down below WATER_LEVEL
  const rf = riverFactorAt(x, z);
  if (rf > 0) {
    h = h * (1 - rf) + (WATER_LEVEL - 0.95) * rf;
  }

  // Smooth level plateaus at the Imperial Throne & Sanctuary/Trade Hubs
  for (let i = 0; i < MAJOR_HUBS.length; i++) {
    const [hx, hz, rad] = MAJOR_HUBS[i];
    const d = Math.hypot(x - hx, z - hz);
    if (d < rad * 1.6) {
      const blend = 1 - smoothstep(Math.max(0, (d - rad * 0.55) / (rad * 1.05)));
      const targetH = i === 0 ? 1.55 : 0.95;
      h = h * (1 - blend) + targetH * blend;
    }
  }

  // Raised perimeter rim fading smoothly into outer mountains
  const edgeDist = Math.min(x, MAP_SIZE - x, z, MAP_SIZE - z);
  if (edgeDist < 42) {
    const rim = smoothstep(1 - Math.max(0, edgeDist) / 42);
    h += rim * (4.5 + macro * 5.5);
  }

  return h;
}

/**
 * Approximate distance from any major imperial highway segment for road texturing & tree clearance.
 */
export function distanceToImperialRoad(x: number, z: number): number {
  let minD = 9999;
  const cx = THRONE_COORD;
  const cz = THRONE_COORD;

  // Radial highways from Throne to hubs
  for (let i = 1; i < MAJOR_HUBS.length; i++) {
    const [hx, hz] = MAJOR_HUBS[i];
    const vx = hx - cx;
    const vz = hz - cz;
    const lenSq = vx * vx + vz * vz;
    const t = Math.max(0, Math.min(1, ((x - cx) * vx + (z - cz) * vz) / lenSq));
    const px = cx + vx * t;
    const pz = cz + vz * t;
    const d = Math.hypot(x - px, z - pz);
    if (d < minD) minD = d;
  }

  // Outer Trade Ring Highway (r = 255)
  const r = Math.hypot(x - cx, z - cz);
  const ringD = Math.abs(r - 255);
  if (ringD < minD) minD = ringD;

  return minD;
}

/**
 * Generates a high-resolution 224x224 displaced terrain PlaneGeometry with rich vertex colors
 * blending grass meadows, soil trails, riverbanks, frost tundra, and volcanic ash.
 */
export function createDisplacedTerrainGeometry(segments = 224): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(MAP_SIZE, MAP_SIZE, segments, segments);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const count = pos.count;
  const colors = new Float32Array(count * 3);
  const col = new THREE.Color();
  const cRiverSand = new THREE.Color(0x5c5340);
  const cRoadStone = new THREE.Color(0x7c7465);
  const cAlpineRock = new THREE.Color(0x6b7785);
  const cSnow = new THREE.Color(0xdbeafe);

  const offset = THRONE_COORD - 0.5;

  for (let i = 0; i < count; i++) {
    const lx = pos.getX(i);
    const lz = pos.getZ(i);
    const wx = lx + offset;
    const wz = lz + offset;

    const h = terrainHeightAt(wx, wz);
    pos.setY(i, h);

    const biome = getBiomeAt(wx, wz);
    const patch = fbm2D(wx * 0.045 + 3.7, wz * 0.045 + 8.2, 2);
    const micro = valueNoise2D(wx * 0.12, wz * 0.12);

    if (biome === 'heartland') {
      // Rich sunlit olive-emerald & golden meadow
      col.setRGB(
        0.24 + patch * 0.11 + micro * 0.04,
        0.37 + patch * 0.1 + micro * 0.04,
        0.16 + patch * 0.05
      );
    } else if (biome === 'frost') {
      // Cool tundra moss transitioning to snowy highlands
      const snowBlend = smoothstep(Math.max(0, Math.min(1, (h - 2.3) / 2.6)));
      col.setRGB(0.24 + patch * 0.08, 0.34 + patch * 0.08, 0.31 + patch * 0.08);
      col.lerp(cAlpineRock, 0.28);
      col.lerp(cSnow, snowBlend * 0.82);
    } else if (biome === 'ashfire') {
      // Charred volcanic highland soil with warm basalt highlights
      const ember = Math.max(0, patch - 0.62) * 2.2;
      col.setRGB(
        0.23 + patch * 0.1 + ember * 0.22,
        0.17 + patch * 0.06 + ember * 0.05,
        0.14 + patch * 0.04
      );
    } else {
      // Lush Emerald Wilds grass & clover variation
      col.setRGB(
        0.14 + patch * 0.1 + micro * 0.04,
        0.34 + patch * 0.14 + micro * 0.05,
        0.14 + patch * 0.06
      );
    }

    // Riverbanks & sandy beds
    const rf = riverFactorAt(wx, wz);
    if (rf > 0.05) {
      col.lerp(cRiverSand, Math.min(1, rf * 1.15));
    } else if (h < WATER_LEVEL + 0.45) {
      col.lerp(cRiverSand, 0.45);
    }

    // Paved Imperial Highways
    const roadDist = distanceToImperialRoad(wx, wz);
    if (roadDist < 5.0 && rf < 0.2) {
      const roadBlend = smoothstep(1 - roadDist / 5.0);
      col.lerp(cRoadStone, roadBlend * 0.85);
    }

    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates high-detail seamless tileable grass/soil albedo + bump textures
 * for close-up ground crispness across the 1 km x 1 km realm.
 */
export function createDetailGroundTextures(maxAnisotropy: number): {
  albedoMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Neutral-bright warm white base (multiplied by rich terrain vertex colors!)
  aCtx.fillStyle = '#e8ece2';
  aCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Subtle organic turf & soil speckles + fine grass blade strokes
  for (let i = 0; i < 6500; i++) {
    const x = hash2D(i * 3, 17) * size;
    const y = hash2D(i * 5, 43) * size;
    const shade = hash2D(i, 99);
    const len = 3 + hash2D(i, 211) * 5;
    const ang = (hash2D(i, 307) - 0.5) * 0.9;

    aCtx.strokeStyle =
      shade > 0.6
        ? 'rgba(255, 255, 240, 0.18)'
        : shade > 0.25
          ? 'rgba(180, 200, 160, 0.16)'
          : 'rgba(110, 120, 95, 0.18)';
    aCtx.lineWidth = 1.2;
    aCtx.beginPath();
    aCtx.moveTo(x, y);
    aCtx.lineTo(x + Math.sin(ang) * len, y - Math.cos(ang) * len);
    aCtx.stroke();

    const bVal = Math.floor(110 + shade * 65);
    bCtx.strokeStyle = `rgb(${bVal},${bVal},${bVal})`;
    bCtx.lineWidth = 1.4;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + Math.sin(ang) * len, y - Math.cos(ang) * len);
    bCtx.stroke();
  }

  // Subtle pebble / turf mottling patches
  for (let i = 0; i < 420; i++) {
    const x = hash2D(i + 8000, 13) * size;
    const y = hash2D(i + 8000, 29) * size;
    const r = 4 + hash2D(i, 71) * 14;
    const bright = hash2D(i, 149) > 0.5;
    aCtx.fillStyle = bright ? 'rgba(255,255,255,0.06)' : 'rgba(60,70,50,0.08)';
    aCtx.beginPath();
    aCtx.arc(x, y, r, 0, Math.PI * 2);
    aCtx.fill();
  }

  const albedoMap = new THREE.CanvasTexture(albedoCanvas);
  albedoMap.colorSpace = THREE.SRGBColorSpace;
  albedoMap.wrapS = THREE.RepeatWrapping;
  albedoMap.wrapT = THREE.RepeatWrapping;
  albedoMap.repeat.set(70, 70);
  albedoMap.anisotropy = Math.max(1, maxAnisotropy);
  albedoMap.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(70, 70);
  bumpMap.anisotropy = Math.max(1, maxAnisotropy);
  bumpMap.needsUpdate = true;

  return { albedoMap, bumpMap };
}
