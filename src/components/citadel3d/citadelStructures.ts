import * as THREE from 'three';
import {
  BUILDING_CONFIGS,
  BuildingId,
  CITADEL_GRID_SIZE,
  DragonAspect,
} from '../../shared/gameTypes';
import { createNameplateSprite } from '../world3d/threeMaterials';
import {
  animateDragonWings,
  createDragonModel,
  SharedRealmGeometries,
} from '../world3d/threeStructures';

export const CITADEL_CELL_SIZE = 3.2;

export function gridToWorld(gx: number, gy: number): [number, number] {
  const half = (CITADEL_GRID_SIZE - 1) / 2;
  return [(gx - half) * CITADEL_CELL_SIZE, (gy - half) * CITADEL_CELL_SIZE];
}

export interface CitadelMaterials {
  stoneWall: THREE.MeshStandardMaterial;
  stoneDark: THREE.MeshStandardMaterial;
  marble: THREE.MeshStandardMaterial;
  gold: THREE.MeshStandardMaterial;
  bronze: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  roofSlate: THREE.MeshStandardMaterial;
  roofCrimson: THREE.MeshStandardMaterial;
  roofEmerald: THREE.MeshStandardMaterial;
  roofSapphire: THREE.MeshStandardMaterial;
  fireEmissive: THREE.MeshStandardMaterial;
  iceEmissive: THREE.MeshStandardMaterial;
  amberBeacon: THREE.MeshStandardMaterial;
  scaffoldWood: THREE.MeshStandardMaterial;
  shieldRing: THREE.MeshBasicMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  hitProxy: THREE.MeshBasicMaterial;
  bannerMat: THREE.MeshStandardMaterial;
  updateBannerColor: (hex: string) => void;
  dispose: () => void;
}

export function createCitadelMaterials(bannerHex: string): CitadelMaterials {
  const stoneWall = new THREE.MeshStandardMaterial({
    color: 0x6f7887,
    roughness: 0.82,
    metalness: 0.08,
  });
  const stoneDark = new THREE.MeshStandardMaterial({
    color: 0x2d3340,
    roughness: 0.9,
    metalness: 0.1,
  });
  const marble = new THREE.MeshStandardMaterial({
    color: 0xeae2d3,
    roughness: 0.42,
    metalness: 0.12,
  });
  const gold = new THREE.MeshStandardMaterial({
    color: 0xd4af37,
    roughness: 0.24,
    metalness: 0.86,
  });
  const bronze = new THREE.MeshStandardMaterial({
    color: 0xa16207,
    roughness: 0.35,
    metalness: 0.76,
  });
  const wood = new THREE.MeshStandardMaterial({
    color: 0x714724,
    roughness: 0.85,
    metalness: 0.05,
  });
  const scaffoldWood = new THREE.MeshStandardMaterial({
    color: 0x9c6b3b,
    roughness: 0.85,
    metalness: 0.05,
  });
  const roofSlate = new THREE.MeshStandardMaterial({
    color: 0x243045,
    roughness: 0.62,
    metalness: 0.24,
  });
  const roofCrimson = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    roughness: 0.56,
    metalness: 0.18,
  });
  const roofEmerald = new THREE.MeshStandardMaterial({
    color: 0x047857,
    roughness: 0.56,
    metalness: 0.18,
  });
  const roofSapphire = new THREE.MeshStandardMaterial({
    color: 0x1d4ed8,
    roughness: 0.56,
    metalness: 0.18,
  });
  const fireEmissive = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xea580c,
    emissiveIntensity: 1.35,
    roughness: 0.3,
    metalness: 0.35,
  });
  const iceEmissive = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 1.35,
    roughness: 0.24,
    metalness: 0.3,
  });
  const amberBeacon = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xd97706,
    emissiveIntensity: 1.1,
    roughness: 0.35,
  });
  const shieldRing = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const contactShadow = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });
  const hitProxy = new THREE.MeshBasicMaterial({ visible: false });
  const bannerMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(bannerHex),
    emissive: new THREE.Color(bannerHex),
    emissiveIntensity: 0.18,
    roughness: 0.48,
    metalness: 0.22,
  });

  const all: THREE.Material[] = [
    stoneWall,
    stoneDark,
    marble,
    gold,
    bronze,
    wood,
    scaffoldWood,
    roofSlate,
    roofCrimson,
    roofEmerald,
    roofSapphire,
    fireEmissive,
    iceEmissive,
    amberBeacon,
    shieldRing,
    contactShadow,
    hitProxy,
    bannerMat,
  ];

  return {
    stoneWall,
    stoneDark,
    marble,
    gold,
    bronze,
    wood,
    scaffoldWood,
    roofSlate,
    roofCrimson,
    roofEmerald,
    roofSapphire,
    fireEmissive,
    iceEmissive,
    amberBeacon,
    shieldRing,
    contactShadow,
    hitProxy,
    bannerMat,
    updateBannerColor: (hex: string) => {
      bannerMat.color.set(hex);
      bannerMat.emissive.set(hex);
    },
    dispose: () => {
      for (const m of all) m.dispose();
    },
  };
}

export function createCourtyardTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#181e28';
  ctx.fillRect(0, 0, size, size);

  const cellPx = size / CITADEL_GRID_SIZE;
  // Flagstone grid tiles with subtle tonal variation
  for (let gy = 0; gy < CITADEL_GRID_SIZE; gy++) {
    for (let gx = 0; gx < CITADEL_GRID_SIZE; gx++) {
      const hash = (((gx * 73856093) ^ (gy * 19349663)) & 15) / 15;
      const inCenter = gx >= 4 && gx <= 7 && gy >= 4 && gy <= 7;
      ctx.fillStyle = inCenter
        ? hash > 0.5
          ? '#2a2824'
          : '#24221e'
        : hash > 0.5
          ? '#1e2430'
          : '#191f2a';
      ctx.fillRect(gx * cellPx + 2, gy * cellPx + 2, cellPx - 4, cellPx - 4);
    }
  }

  // Grand Cross Cobblestone Boulevards leading from South Gate to Keep
  ctx.fillStyle = 'rgba(212, 175, 55, 0.14)';
  ctx.fillRect(5 * cellPx, 2 * cellPx, cellPx * 1.4, size - 2 * cellPx);
  ctx.fillRect(1 * cellPx, 5 * cellPx, size - 2 * cellPx, cellPx * 1.4);

  // Grid mortar grooves
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= CITADEL_GRID_SIZE; i++) {
    const p = i * cellPx;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

export interface CitadelBuildingHandle {
  buildingId: BuildingId;
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  wyrmGroup: THREE.Group | null;
  rotator: THREE.Object3D | null;
  craneArm: THREE.Object3D | null;
  spriteMaterial: THREE.SpriteMaterial;
}

export function buildCitadelPerimeter(
  mats: CitadelMaterials,
  shielded: boolean
): {
  group: THREE.Group;
  shieldRing: THREE.Mesh;
  torches: THREE.Mesh[];
  disposables: Array<{ dispose: () => void }>;
} {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const torches: THREE.Mesh[] = [];

  const extent = (CITADEL_GRID_SIZE * CITADEL_CELL_SIZE) / 2 + 1.4; // ~20.6
  const wallGeo = new THREE.BoxGeometry(extent * 2, 2.8, 1.3);
  const gateWallGeo = new THREE.BoxGeometry(extent - 2.4, 2.8, 1.3);
  const cornerTowerGeo = new THREE.CylinderGeometry(1.75, 2.05, 5.2, 8);
  const cornerRoofGeo = new THREE.ConeGeometry(2.2, 2.3, 8);
  const gateTowerGeo = new THREE.CylinderGeometry(1.3, 1.5, 4.4, 8);
  const flameGeo = new THREE.ConeGeometry(0.32, 0.78, 6);
  const shieldRingGeo = new THREE.TorusGeometry(extent + 2.8, 0.22, 10, 64);

  disposables.push(
    wallGeo,
    gateWallGeo,
    cornerTowerGeo,
    cornerRoofGeo,
    gateTowerGeo,
    flameGeo,
    shieldRingGeo
  );

  // North, East, West Curtain Walls
  const wallNorth = new THREE.Mesh(wallGeo, mats.stoneWall);
  wallNorth.position.set(0, 1.4, -extent);
  wallNorth.castShadow = true;
  wallNorth.receiveShadow = true;
  group.add(wallNorth);

  const wallEast = new THREE.Mesh(wallGeo, mats.stoneWall);
  wallEast.rotation.y = Math.PI / 2;
  wallEast.position.set(extent, 1.4, 0);
  wallEast.castShadow = true;
  wallEast.receiveShadow = true;
  group.add(wallEast);

  const wallWest = new THREE.Mesh(wallGeo, mats.stoneWall);
  wallWest.rotation.y = Math.PI / 2;
  wallWest.position.set(-extent, 1.4, 0);
  wallWest.castShadow = true;
  wallWest.receiveShadow = true;
  group.add(wallWest);

  // South Curtain Wall split with Grand Gatehouse
  const wallSouthL = new THREE.Mesh(gateWallGeo, mats.stoneWall);
  wallSouthL.position.set(-(extent + 2.4) / 2, 1.4, extent);
  wallSouthL.castShadow = true;
  group.add(wallSouthL);

  const wallSouthR = new THREE.Mesh(gateWallGeo, mats.stoneWall);
  wallSouthR.position.set((extent + 2.4) / 2, 1.4, extent);
  wallSouthR.castShadow = true;
  group.add(wallSouthR);

  // Twin Gatehouse Towers + Torches
  for (const sx of [-2.4, 2.4]) {
    const gt = new THREE.Mesh(gateTowerGeo, mats.stoneDark);
    gt.position.set(sx, 2.2, extent + 0.3);
    gt.castShadow = true;
    group.add(gt);

    const roof = new THREE.Mesh(cornerRoofGeo, mats.gold);
    roof.scale.setScalar(0.76);
    roof.position.set(sx, 5.1, extent + 0.3);
    group.add(roof);

    const torch = new THREE.Mesh(flameGeo, mats.fireEmissive);
    torch.position.set(sx, 2.6, extent + 1.9);
    group.add(torch);
    torches.push(torch);
  }

  // 4 Corner Bastion Towers
  const corners: Array<[number, number]> = [
    [-extent, -extent],
    [extent, -extent],
    [-extent, extent],
    [extent, extent],
  ];
  for (const [cx, cz] of corners) {
    const tower = new THREE.Mesh(cornerTowerGeo, mats.stoneDark);
    tower.position.set(cx, 2.6, cz);
    tower.castShadow = true;
    group.add(tower);

    const roof = new THREE.Mesh(cornerRoofGeo, mats.roofSlate);
    roof.position.set(cx, 6.2, cz);
    roof.castShadow = true;
    group.add(roof);
  }

  // Outer Peace Shield Ring
  const shieldRing = new THREE.Mesh(shieldRingGeo, mats.shieldRing);
  shieldRing.rotation.x = Math.PI / 2;
  shieldRing.position.y = 1.6;
  shieldRing.visible = shielded;
  group.add(shieldRing);

  return { group, shieldRing, torches, disposables };
}

export function createCitadelBuildingHandle(
  id: BuildingId,
  opts: {
    level: number;
    isUpgrading: boolean;
    dragonAspect: DragonAspect;
    dragonLevel: number;
    mats: CitadelMaterials;
    realmGeos: SharedRealmGeometries;
  }
): { handle: CitadelBuildingHandle; disposables: Array<{ dispose: () => void }> } {
  const { mats, realmGeos } = opts;
  const disposables: Array<{ dispose: () => void }> = [];
  const group = new THREE.Group();
  const cfg = BUILDING_CONFIGS[id];

  // Ground contact shadow + stone pad
  const padGeo = new THREE.BoxGeometry(2.75, 0.22, 2.75);
  disposables.push(padGeo);
  const pad = new THREE.Mesh(padGeo, mats.stoneDark);
  pad.position.y = 0.11;
  pad.receiveShadow = true;
  group.add(pad);

  let wyrmGroup: THREE.Group | null = null;
  let rotator: THREE.Object3D | null = null;
  let craneArm: THREE.Object3D | null = null;

  const lvScale = 1 + Math.min(0.45, (opts.level - 1) * 0.045);

  if (id === 'keep') {
    const base = new THREE.Mesh(realmGeos.keepBase, mats.marble);
    base.scale.set(1.02, 1.1 * lvScale, 1.02);
    base.position.y = 0.22 + 1.55 * lvScale;
    base.castShadow = true;
    group.add(base);

    const spire = new THREE.Mesh(realmGeos.keepSpire, mats.stoneWall);
    spire.scale.set(0.95, 1.15, 0.95);
    spire.position.y = base.position.y + 1.55 * lvScale + 1.1;
    spire.castShadow = true;
    group.add(spire);

    const roof = new THREE.Mesh(realmGeos.keepRoof, mats.gold);
    roof.scale.set(1.08, 1.25, 1.08);
    roof.position.y = spire.position.y + 1.95;
    roof.castShadow = true;
    group.add(roof);

    for (const [tx, tz] of [
      [-1.2, -1.2],
      [1.2, -1.2],
      [-1.2, 1.2],
      [1.2, 1.2],
    ]) {
      const tur = new THREE.Mesh(realmGeos.turret, mats.stoneWall);
      tur.scale.set(0.75, 1.05, 0.75);
      tur.position.set(tx, 1.5, tz);
      tur.castShadow = true;
      group.add(tur);
      const tRoof = new THREE.Mesh(realmGeos.turretRoof, mats.bannerMat);
      tRoof.scale.set(0.75, 0.85, 0.75);
      tRoof.position.set(tx, 3.15, tz);
      group.add(tRoof);
    }

    const crownRing = new THREE.Mesh(realmGeos.dragonAuraRing, mats.gold);
    crownRing.rotation.x = Math.PI / 2;
    crownRing.scale.setScalar(0.55);
    crownRing.position.y = roof.position.y + 1.2;
    group.add(crownRing);
    rotator = crownRing;
  } else if (id === 'eyrie') {
    const dais = new THREE.Mesh(realmGeos.plinth, mats.stoneDark);
    dais.scale.set(0.38, 1.1, 0.38);
    dais.position.y = 0.55;
    group.add(dais);

    const wyrmMat = opts.dragonAspect === 'ice' ? mats.iceEmissive : mats.fireEmissive;
    const rune = new THREE.Mesh(realmGeos.resourceCrystal, wyrmMat);
    rune.scale.set(0.65, 1.1, 0.65);
    rune.position.y = 1.65;
    group.add(rune);

    // Full 3D Citadel War Dragon hovering above the Altar
    wyrmGroup = createDragonModel(
      realmGeos,
      {
        fireEmissive: mats.fireEmissive,
        iceEmissive: mats.iceEmissive,
        gold: mats.gold,
      } as never,
      opts.dragonAspect,
      0.85 + Math.min(0.35, (opts.dragonLevel - 1) * 0.05)
    );
    wyrmGroup.position.set(0, 3.85, 0);
    group.add(wyrmGroup);
  } else if (id === 'tavern') {
    const hall = new THREE.Mesh(realmGeos.keepBase, mats.wood);
    hall.scale.set(0.88, 0.52, 0.72);
    hall.position.y = 0.95;
    hall.castShadow = true;
    group.add(hall);

    const roofGeo = new THREE.ConeGeometry(1.75, 1.25, 4);
    disposables.push(roofGeo);
    const roof = new THREE.Mesh(roofGeo, mats.roofCrimson);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 2.3;
    roof.castShadow = true;
    group.add(roof);

    const sign = new THREE.Mesh(realmGeos.flagBanner, mats.amberBeacon);
    sign.scale.set(0.8, 0.75, 1.2);
    sign.position.set(0, 1.2, 1.05);
    group.add(sign);
  } else if (id === 'academy') {
    const base = new THREE.Mesh(realmGeos.plinth, mats.marble);
    base.scale.set(0.35, 1.6, 0.35);
    base.position.y = 0.78;
    base.castShadow = true;
    group.add(base);

    const domeGeo = new THREE.SphereGeometry(1.05, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52);
    disposables.push(domeGeo);
    const dome = new THREE.Mesh(domeGeo, mats.roofSapphire);
    dome.position.y = 1.35;
    dome.castShadow = true;
    group.add(dome);

    const ring = new THREE.Mesh(realmGeos.dragonAuraRing, mats.gold);
    ring.scale.setScalar(0.65);
    ring.position.y = 2.8;
    group.add(ring);
    rotator = ring;
  } else if (id === 'classGuild') {
    const hall = new THREE.Mesh(realmGeos.plinth, mats.stoneWall);
    hall.scale.set(0.34, 1.8, 0.34);
    hall.position.y = 0.85;
    group.add(hall);
    const cap = new THREE.Mesh(realmGeos.keepRoof, mats.bannerMat);
    cap.scale.set(0.95, 0.95, 0.95);
    cap.position.y = 2.25;
    group.add(cap);
  } else if (id === 'allianceHall') {
    const hall = new THREE.Mesh(realmGeos.keepBase, mats.marble);
    hall.scale.set(0.92, 0.55, 0.78);
    hall.position.y = 1.0;
    hall.castShadow = true;
    group.add(hall);
    const roof = new THREE.Mesh(realmGeos.keepRoof, mats.roofEmerald);
    roof.scale.set(1.0, 0.85, 1.0);
    roof.position.y = 2.45;
    group.add(roof);
    const pole = new THREE.Mesh(realmGeos.flagPole, mats.gold);
    pole.position.set(0, 3.6, 0);
    group.add(pole);
    const banner = new THREE.Mesh(realmGeos.flagBanner, mats.bannerMat);
    banner.position.set(0.45, 4.2, 0);
    group.add(banner);
  } else if (id === 'watchtower') {
    const tower = new THREE.Mesh(realmGeos.turret, mats.stoneWall);
    tower.scale.set(1.35, 1.55, 1.35);
    tower.position.y = 2.15;
    tower.castShadow = true;
    group.add(tower);
    const roof = new THREE.Mesh(realmGeos.turretRoof, mats.roofSlate);
    roof.scale.set(1.4, 1.1, 1.4);
    roof.position.y = 4.6;
    group.add(roof);
    const beacon = new THREE.Mesh(realmGeos.torchFlame, mats.fireEmissive);
    beacon.scale.set(1.3, 1.3, 1.3);
    beacon.position.y = 5.45;
    group.add(beacon);
  } else if (id === 'tradeCenter') {
    const stalls: Array<[number, number]> = [
      [-0.68, 0.55],
      [0.68, 0.55],
      [0, -0.65],
    ];
    for (const [sx, sz] of stalls) {
      const box = new THREE.Mesh(realmGeos.wheatBlock, mats.wood);
      box.scale.set(0.95, 0.85, 0.8);
      box.position.set(sx, 0.58, sz);
      group.add(box);
      const canopy = new THREE.Mesh(realmGeos.turretRoof, mats.roofEmerald);
      canopy.scale.set(0.95, 0.72, 0.95);
      canopy.position.set(sx, 1.4, sz);
      group.add(canopy);
    }
    const lantern = new THREE.Mesh(realmGeos.resourceCrystal, mats.gold);
    lantern.scale.set(0.4, 0.65, 0.4);
    lantern.position.y = 2.4;
    group.add(lantern);
  } else if (id === 'hospital') {
    const hall = new THREE.Mesh(realmGeos.keepBase, mats.marble);
    hall.scale.set(0.9, 0.54, 0.78);
    hall.position.y = 0.95;
    hall.castShadow = true;
    group.add(hall);
    const roof = new THREE.Mesh(realmGeos.turretRoof, mats.roofCrimson);
    roof.scale.set(1.55, 0.95, 1.55);
    roof.position.y = 2.25;
    group.add(roof);
  } else if (id === 'barracks') {
    const hall = new THREE.Mesh(realmGeos.keepBase, mats.stoneWall);
    hall.scale.set(0.92, 0.6, 0.8);
    hall.position.y = 1.05;
    hall.castShadow = true;
    group.add(hall);
    const roof = new THREE.Mesh(realmGeos.keepRoof, mats.roofCrimson);
    roof.scale.set(1.05, 0.95, 1.05);
    roof.position.y = 2.6;
    group.add(roof);
  } else if (id === 'stables') {
    const barn = new THREE.Mesh(realmGeos.keepBase, mats.wood);
    barn.scale.set(0.95, 0.46, 0.72);
    barn.position.y = 0.86;
    barn.castShadow = true;
    group.add(barn);
    const roof = new THREE.Mesh(realmGeos.turretRoof, mats.bronze);
    roof.scale.set(1.65, 0.9, 1.4);
    roof.position.y = 1.98;
    group.add(roof);
  } else if (id === 'archery') {
    const shed = new THREE.Mesh(realmGeos.keepBase, mats.wood);
    shed.scale.set(0.86, 0.44, 0.65);
    shed.position.set(-0.25, 0.84, 0);
    group.add(shed);
    const roof = new THREE.Mesh(realmGeos.turretRoof, mats.roofEmerald);
    roof.scale.set(1.3, 0.85, 1.2);
    roof.position.set(-0.25, 1.88, 0);
    group.add(roof);
    const target = new THREE.Mesh(realmGeos.dragonAuraRing, mats.gold);
    target.scale.setScalar(0.28);
    target.position.set(0.9, 0.95, 0.6);
    group.add(target);
  } else if (id === 'granary') {
    for (const [sx, sz, sc] of [
      [-0.65, -0.4, 1],
      [0.45, -0.5, 0.8],
    ]) {
      const silo = new THREE.Mesh(realmGeos.turret, mats.wood);
      silo.scale.set(sc, sc * 0.95, sc);
      silo.position.set(sx, 1.2 * sc, sz);
      silo.castShadow = true;
      group.add(silo);
      const cap = new THREE.Mesh(realmGeos.turretRoof, mats.gold);
      cap.scale.set(sc, sc * 0.8, sc);
      cap.position.set(sx, 2.75 * sc, sz);
      group.add(cap);
    }
    const wheat = new THREE.Mesh(realmGeos.wheatBlock, mats.gold);
    wheat.scale.set(1.5, 0.48, 0.85);
    wheat.position.set(0.15, 0.44, 0.72);
    group.add(wheat);
  } else if (id === 'lumberyard') {
    const mill = new THREE.Mesh(realmGeos.keepBase, mats.wood);
    mill.scale.set(0.75, 0.48, 0.72);
    mill.position.set(-0.2, 0.9, -0.15);
    mill.castShadow = true;
    group.add(mill);
    const saw = new THREE.Mesh(realmGeos.wheelSpoked, mats.marble);
    saw.scale.set(1.65, 1.65, 1.65);
    saw.position.set(0.78, 0.95, 0.3);
    group.add(saw);
    rotator = saw;
    const pine = new THREE.Mesh(realmGeos.treeCone, mats.roofEmerald);
    pine.scale.setScalar(0.65);
    pine.position.set(-0.95, 1.15, 0.72);
    group.add(pine);
  } else if (id === 'foundry') {
    const forge = new THREE.Mesh(realmGeos.keepBase, mats.stoneDark);
    forge.scale.set(0.84, 0.56, 0.76);
    forge.position.y = 0.98;
    forge.castShadow = true;
    group.add(forge);
    const chimney = new THREE.Mesh(realmGeos.turret, mats.stoneWall);
    chimney.scale.set(0.65, 1.15, 0.65);
    chimney.position.set(-0.55, 2.25, -0.45);
    group.add(chimney);
    const glow = new THREE.Mesh(realmGeos.torchFlame, mats.fireEmissive);
    glow.scale.set(1.4, 1.2, 1.4);
    glow.position.set(-0.55, 3.85, -0.45);
    group.add(glow);
  } else if (id === 'treasury') {
    const vault = new THREE.Mesh(realmGeos.keepBase, mats.marble);
    vault.scale.set(0.88, 0.58, 0.82);
    vault.position.y = 1.0;
    vault.castShadow = true;
    group.add(vault);
    const domeGeo = new THREE.SphereGeometry(0.95, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52);
    disposables.push(domeGeo);
    const dome = new THREE.Mesh(domeGeo, mats.gold);
    dome.position.y = 1.75;
    dome.castShadow = true;
    group.add(dome);
  }

  // Active Construction Scaffolding & Crane Arm
  if (opts.isUpgrading) {
    const mast = new THREE.Mesh(realmGeos.flagPole, mats.scaffoldWood);
    mast.scale.set(1.4, 1.85, 1.4);
    mast.position.set(1.15, 2.1, 1.05);
    group.add(mast);

    const armPivot = new THREE.Group();
    armPivot.position.set(1.15, 3.85, 1.05);
    const beam = new THREE.Mesh(realmGeos.curtainWall, mats.scaffoldWood);
    beam.scale.set(0.55, 0.22, 0.35);
    beam.position.set(-0.85, 0, 0);
    armPivot.add(beam);
    const beacon = new THREE.Mesh(realmGeos.torchFlame, mats.amberBeacon);
    beacon.position.set(0, 0.35, 0);
    armPivot.add(beacon);
    group.add(armPivot);
    craneArm = armPivot;
  }

  // Nameplate Sprite
  const sprite = createNameplateSprite(
    cfg.name,
    opts.isUpgrading ? `Upgrading -> Lv.${opts.level + 1}` : `Lv.${opts.level}`,
    opts.isUpgrading ? '#F59E0B' : '#F0CF65'
  );
  sprite.scale.set(4.1, 1.08, 1);
  sprite.position.set(0, id === 'keep' ? 6.4 : id === 'watchtower' ? 6.1 : 4.25, 0);
  group.add(sprite);
  if (sprite.material.map) disposables.push(sprite.material.map);
  disposables.push(sprite.material);

  // Layer 1 Raycast Hit Box
  const hitGeo = new THREE.BoxGeometry(2.85, 4.4, 2.85);
  disposables.push(hitGeo);
  const hitMesh = new THREE.Mesh(hitGeo, mats.hitProxy);
  hitMesh.position.y = 2.1;
  hitMesh.layers.set(1);
  hitMesh.userData = { kind: 'building', buildingId: id };
  group.add(hitMesh);

  return {
    handle: {
      buildingId: id,
      group,
      hitMesh,
      wyrmGroup,
      rotator,
      craneArm,
      spriteMaterial: sprite.material,
    },
    disposables,
  };
}

export function animateCitadelBuilding(
  handle: CitadelBuildingHandle,
  elapsedSec: number,
  seed: number
): void {
  if (handle.wyrmGroup) {
    handle.wyrmGroup.position.y = 3.85 + Math.sin(elapsedSec * 2.6) * 0.28;
    handle.wyrmGroup.rotation.y = Math.sin(elapsedSec * 0.55) * 0.55;
    animateDragonWings(handle.wyrmGroup, elapsedSec, 6.8);
  }
  if (handle.rotator) {
    if (handle.buildingId === 'lumberyard') {
      handle.rotator.rotation.x = elapsedSec * 5.2;
    } else if (handle.buildingId === 'academy') {
      handle.rotator.rotation.y = elapsedSec * 0.9;
      handle.rotator.rotation.x = Math.sin(elapsedSec * 0.7) * 0.35;
    } else {
      handle.rotator.rotation.z = elapsedSec * 0.85;
    }
  }
  if (handle.craneArm) {
    handle.craneArm.rotation.y = Math.sin(elapsedSec * 1.1 + seed) * 0.65;
  }
}
