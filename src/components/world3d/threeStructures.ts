import * as THREE from 'three';
import { DragonAspect, TileType } from '../../shared/gameTypes';
import { createNameplateSprite, RealmMaterials } from './threeMaterials';

// Shared geometries cached once and reused across all 3D map structures
export interface SharedRealmGeometries {
  plinth: THREE.CylinderGeometry;
  keepBase: THREE.BoxGeometry;
  keepSpire: THREE.CylinderGeometry;
  keepRoof: THREE.ConeGeometry;
  turret: THREE.CylinderGeometry;
  turretRoof: THREE.ConeGeometry;
  curtainWall: THREE.BoxGeometry;
  merlonBox: THREE.BoxGeometry;
  gateArch: THREE.BoxGeometry;
  torchFlame: THREE.ConeGeometry;
  flagPole: THREE.CylinderGeometry;
  flagBanner: THREE.BoxGeometry;
  shieldDome: THREE.SphereGeometry;
  shieldRing: THREE.TorusGeometry;
  contactPlane: THREE.CircleGeometry;
  hitBoxCastle: THREE.BoxGeometry;
  hitBoxNode: THREE.BoxGeometry;
  resourceCrystal: THREE.OctahedronGeometry;
  treeCone: THREE.ConeGeometry;
  treeTrunk: THREE.CylinderGeometry;
  wheatBlock: THREE.BoxGeometry;
  knightBody: THREE.CylinderGeometry;
  knightHead: THREE.SphereGeometry;
  spearShaft: THREE.CylinderGeometry;
  horseBody: THREE.BoxGeometry;
  wheelCylinder: THREE.CylinderGeometry;
  dragonBody: THREE.ConeGeometry;
  dragonNeck: THREE.CylinderGeometry;
  dragonTailSeg: THREE.ConeGeometry;
  dragonWingInner: THREE.BufferGeometry;
  dragonWingOuter: THREE.BufferGeometry;
  dragonAuraRing: THREE.RingGeometry;
  dispose: () => void;
}

export function createSharedRealmGeometries(): SharedRealmGeometries {
  const plinth = new THREE.CylinderGeometry(3.4, 3.8, 0.7, 8);
  const keepBase = new THREE.BoxGeometry(2.6, 2.8, 2.6);
  const keepSpire = new THREE.CylinderGeometry(0.95, 1.15, 2.2, 6);
  const keepRoof = new THREE.ConeGeometry(1.5, 1.8, 6);
  const turret = new THREE.CylinderGeometry(0.55, 0.65, 2.5, 8);
  const turretRoof = new THREE.ConeGeometry(0.75, 1.1, 8);
  const curtainWall = new THREE.BoxGeometry(3.8, 1.45, 0.52);
  const merlonBox = new THREE.BoxGeometry(0.48, 0.34, 0.56);
  const gateArch = new THREE.BoxGeometry(1.25, 1.65, 0.72);
  const torchFlame = new THREE.ConeGeometry(0.18, 0.45, 6);
  const flagPole = new THREE.CylinderGeometry(0.06, 0.06, 2.1, 6);
  const flagBanner = new THREE.BoxGeometry(1.05, 0.55, 0.08);
  const shieldDome = new THREE.SphereGeometry(5.1, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.54);
  const shieldRing = new THREE.TorusGeometry(5.05, 0.14, 10, 48);
  const contactPlane = new THREE.CircleGeometry(4.2, 24);
  const hitBoxCastle = new THREE.BoxGeometry(7.6, 7.5, 7.6);
  const hitBoxNode = new THREE.BoxGeometry(5.2, 5.2, 5.2);
  const resourceCrystal = new THREE.OctahedronGeometry(1.25, 0);
  const treeCone = new THREE.ConeGeometry(1.05, 2.7, 7);
  const treeTrunk = new THREE.CylinderGeometry(0.24, 0.34, 1.1, 6);
  const wheatBlock = new THREE.BoxGeometry(0.85, 0.75, 0.85);
  const knightBody = new THREE.CylinderGeometry(0.28, 0.36, 0.95, 7);
  const knightHead = new THREE.SphereGeometry(0.24, 8, 8);
  const spearShaft = new THREE.CylinderGeometry(0.04, 0.04, 1.65, 5);
  const horseBody = new THREE.BoxGeometry(0.46, 0.5, 1.15);
  const wheelCylinder = new THREE.CylinderGeometry(0.36, 0.36, 0.14, 10);
  wheelCylinder.rotateZ(Math.PI / 2);

  const dragonBody = new THREE.ConeGeometry(0.54, 2.2, 8);
  dragonBody.rotateX(Math.PI / 2);

  const dragonNeck = new THREE.CylinderGeometry(0.22, 0.36, 1.15, 7);
  dragonNeck.rotateX(Math.PI / 2.6);

  const dragonTailSeg = new THREE.ConeGeometry(0.28, 0.95, 6);
  dragonTailSeg.rotateX(-Math.PI / 2);

  // Inner wing segment hinged at shoulder (x = 0 -> x = 1.45)
  const dragonWingInner = new THREE.BufferGeometry();
  const innerVerts = new Float32Array([
    0, 0, 0.45,
    1.45, 0.08, 0.25,
    1.45, 0.0, -0.78,
    0, 0, -0.58,
    0, 0, 0.45,
    1.45, 0.0, -0.78,
  ]);
  dragonWingInner.setAttribute('position', new THREE.BufferAttribute(innerVerts, 3));
  dragonWingInner.computeVertexNormals();

  // Outer swept bat wing tip hinged at elbow (x = 0 -> x = 1.75)
  const dragonWingOuter = new THREE.BufferGeometry();
  const outerVerts = new Float32Array([
    0, 0, 0.25,
    1.75, 0.12, -0.35,
    0.85, 0, -0.95,
    0, 0, -0.78,
    0, 0, 0.25,
    0.85, 0, -0.95,
  ]);
  dragonWingOuter.setAttribute('position', new THREE.BufferAttribute(outerVerts, 3));
  dragonWingOuter.computeVertexNormals();

  const dragonAuraRing = new THREE.RingGeometry(1.5, 2.2, 24);

  const all: THREE.BufferGeometry[] = [
    plinth,
    keepBase,
    keepSpire,
    keepRoof,
    turret,
    turretRoof,
    curtainWall,
    merlonBox,
    gateArch,
    torchFlame,
    flagPole,
    flagBanner,
    shieldDome,
    shieldRing,
    contactPlane,
    hitBoxCastle,
    hitBoxNode,
    resourceCrystal,
    treeCone,
    treeTrunk,
    wheatBlock,
    knightBody,
    knightHead,
    spearShaft,
    horseBody,
    wheelCylinder,
    dragonBody,
    dragonNeck,
    dragonTailSeg,
    dragonWingInner,
    dragonWingOuter,
    dragonAuraRing,
  ];

  return {
    plinth,
    keepBase,
    keepSpire,
    keepRoof,
    turret,
    turretRoof,
    curtainWall,
    merlonBox,
    gateArch,
    torchFlame,
    flagPole,
    flagBanner,
    shieldDome,
    shieldRing,
    contactPlane,
    hitBoxCastle,
    hitBoxNode,
    resourceCrystal,
    treeCone,
    treeTrunk,
    wheatBlock,
    knightBody,
    knightHead,
    spearShaft,
    horseBody,
    wheelCylinder,
    dragonBody,
    dragonNeck,
    dragonTailSeg,
    dragonWingInner,
    dragonWingOuter,
    dragonAuraRing,
    dispose: () => {
      for (const g of all) g.dispose();
    },
  };
}

export interface CastleVisualHandle {
  group: THREE.Group;
  shieldGroup: THREE.Group;
  shieldRingMesh: THREE.Mesh;
  bannerMesh: THREE.Mesh;
  hitMesh: THREE.Mesh;
  wyrmGroup: THREE.Group | null;
}

export function createCastleGroup(
  geos: SharedRealmGeometries,
  mats: RealmMaterials,
  opts: {
    empireId: string;
    name: string;
    allianceTag: string | null;
    bannerHex: string;
    keepLevel: number;
    isMine: boolean;
    isAdmin: boolean;
    shielded: boolean;
    hasHomeDragon: boolean;
    dragonAspect: DragonAspect;
    mapX: number;
    mapY: number;
  }
): CastleVisualHandle {
  const group = new THREE.Group();
  const bannerMat = mats.getBannerMaterial(opts.isMine ? '#F0CF65' : opts.isAdmin ? '#10B981' : opts.bannerHex);
  const roofMat = opts.isMine ? mats.gold : bannerMat;

  // Contact shadow disc
  const shadow = new THREE.Mesh(geos.contactPlane, mats.contactShadow);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  group.add(shadow);

  // 1. Stone Plinth (grounded at y = 0)
  const plinth = new THREE.Mesh(geos.plinth, mats.stoneDark);
  plinth.position.y = 0.35;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  // 2. Outer Curtain Walls + Battlement Merlons (4 sides)
  const wallOffsets: Array<[number, number, number]> = [
    [0, 2.05, 0],
    [0, -2.05, 0],
    [2.05, 0, Math.PI / 2],
    [-2.05, 0, Math.PI / 2],
  ];
  for (const [wx, wz, rot] of wallOffsets) {
    const wall = new THREE.Mesh(geos.curtainWall, mats.stoneWall);
    wall.position.set(wx, 1.4, wz);
    wall.rotation.y = rot;
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);

    // 3 merlons per wall crest
    for (let mIdx = -1; mIdx <= 1; mIdx++) {
      const merlon = new THREE.Mesh(geos.merlonBox, mats.stoneWall);
      const along = mIdx * 1.15;
      merlon.position.set(
        rot === 0 ? wx + along : wx,
        2.28,
        rot === 0 ? wz : wz + along
      );
      merlon.rotation.y = rot;
      group.add(merlon);
    }
  }

  // Front Gatehouse & Portcullis with Twin Torches
  const gatehouse = new THREE.Mesh(geos.gateArch, mats.stoneDark);
  gatehouse.position.set(0, 1.5, 2.25);
  gatehouse.castShadow = true;
  group.add(gatehouse);

  const portcullis = new THREE.Mesh(geos.merlonBox, mats.bronze);
  portcullis.scale.set(1.5, 2.4, 0.35);
  portcullis.position.set(0, 1.15, 2.52);
  group.add(portcullis);

  for (const sx of [-0.88, 0.88]) {
    const torch = new THREE.Mesh(geos.torchFlame, mats.fireEmissive);
    torch.position.set(sx, 2.35, 2.58);
    group.add(torch);
  }

  // 3. 4 Corner Turrets + Conical Roofs
  const corners: Array<[number, number]> = [
    [2.05, 2.05],
    [-2.05, 2.05],
    [2.05, -2.05],
    [-2.05, -2.05],
  ];
  for (const [cx, cz] of corners) {
    const t = new THREE.Mesh(geos.turret, mats.stoneWall);
    t.position.set(cx, 1.9, cz);
    t.castShadow = true;
    group.add(t);

    const tr = new THREE.Mesh(geos.turretRoof, mats.roofSlate);
    tr.position.set(cx, 3.65, cz);
    tr.castShadow = true;
    group.add(tr);
  }

  // 4. Central Keep scaled by keepLevel
  const levelScale = 1 + Math.min(0.65, (opts.keepLevel - 1) * 0.065);
  const keepBase = new THREE.Mesh(geos.keepBase, mats.stoneWall);
  keepBase.scale.set(1, levelScale, 1);
  keepBase.position.y = 0.7 + 1.4 * levelScale;
  keepBase.castShadow = true;
  group.add(keepBase);

  const keepSpire = new THREE.Mesh(geos.keepSpire, opts.isMine ? mats.marble : mats.stoneWall);
  keepSpire.position.y = 0.7 + 2.8 * levelScale + 1.0;
  keepSpire.castShadow = true;
  group.add(keepSpire);

  const keepRoof = new THREE.Mesh(geos.keepRoof, roofMat);
  keepRoof.position.y = 0.7 + 2.8 * levelScale + 2.9;
  keepRoof.castShadow = true;
  group.add(keepRoof);

  // 5. Banner Flagpole
  const pole = new THREE.Mesh(geos.flagPole, mats.gold);
  pole.position.y = keepRoof.position.y + 1.5;
  group.add(pole);

  const bannerMesh = new THREE.Mesh(geos.flagBanner, bannerMat);
  bannerMesh.position.set(0.55, pole.position.y + 0.6, 0);
  group.add(bannerMesh);

  // 6. Visible 3D Peace Shield Dome + Energy Ring
  const shieldGroup = new THREE.Group();
  const domeMesh = new THREE.Mesh(geos.shieldDome, mats.shieldDome);
  domeMesh.position.y = 0.05;
  domeMesh.renderOrder = 6;
  shieldGroup.add(domeMesh);

  const shieldRingMesh = new THREE.Mesh(geos.shieldRing, mats.shieldRing);
  shieldRingMesh.rotation.x = Math.PI / 2;
  shieldRingMesh.position.y = 0.9;
  shieldRingMesh.renderOrder = 7;
  shieldGroup.add(shieldRingMesh);
  shieldGroup.visible = opts.shielded;
  group.add(shieldGroup);

  // 7. Home Orbiting Wyrm if stationed in Citadel
  let wyrmGroup: THREE.Group | null = null;
  if (opts.hasHomeDragon) {
    wyrmGroup = createDragonModel(geos, mats, opts.dragonAspect, 0.78);
    wyrmGroup.position.set(2.5, keepRoof.position.y + 1.4, 0);
    group.add(wyrmGroup);
  }

  // 8. Nameplate Sprite
  const tagPrefix = opts.isAdmin ? '★ ' : opts.allianceTag ? `[${opts.allianceTag}] ` : '';
  const subLabel = `Lv.${opts.keepLevel}${opts.shielded ? ' · SHIELDED' : opts.isAdmin ? ' · ADMIN' : ''}`;
  const sprite = createNameplateSprite(
    `${tagPrefix}${opts.name}`,
    subLabel,
    opts.isMine ? '#F0CF65' : opts.isAdmin ? '#10B981' : opts.bannerHex,
    opts.shielded
  );
  sprite.position.set(0, keepRoof.position.y + 4.4, 0);
  group.add(sprite);

  // 9. Raycast Proxy Box (Layer 1)
  const hitMesh = new THREE.Mesh(geos.hitBoxCastle, mats.hitProxy);
  hitMesh.position.y = 3.5;
  hitMesh.layers.set(1);
  hitMesh.userData = {
    kind: 'tile',
    x: opts.mapX,
    y: opts.mapY,
    label: `${opts.name}'s Citadel`,
  };
  group.add(hitMesh);

  return { group, shieldGroup, shieldRingMesh, bannerMesh, hitMesh, wyrmGroup };
}

export function createThroneGroup(
  geos: SharedRealmGeometries,
  mats: RealmMaterials,
  ownerName: string | null,
  mapX: number,
  mapY: number
): { group: THREE.Group; crownRing: THREE.Mesh; hitMesh: THREE.Mesh } {
  const group = new THREE.Group();

  const shadow = new THREE.Mesh(geos.contactPlane, mats.contactShadow);
  shadow.scale.set(2.1, 2.1, 1);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  group.add(shadow);

  const base1 = new THREE.Mesh(geos.plinth, mats.stoneDark);
  base1.scale.set(2.3, 1.3, 2.3);
  base1.position.y = 0.45;
  base1.receiveShadow = true;
  group.add(base1);

  const base2 = new THREE.Mesh(geos.plinth, mats.marble);
  base2.scale.set(1.75, 1.2, 1.75);
  base2.position.y = 1.25;
  base2.castShadow = true;
  group.add(base2);

  const angles = [Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4];
  for (const ang of angles) {
    const ob = new THREE.Mesh(geos.keepSpire, mats.gold);
    ob.scale.set(0.6, 2.2, 0.6);
    ob.position.set(Math.cos(ang) * 4.5, 3.8, Math.sin(ang) * 4.5);
    ob.castShadow = true;
    group.add(ob);
  }

  const spire = new THREE.Mesh(geos.keepBase, mats.marble);
  spire.scale.set(1.3, 2.2, 1.3);
  spire.position.y = 4.2;
  spire.castShadow = true;
  group.add(spire);

  const peak = new THREE.Mesh(geos.keepRoof, mats.gold);
  peak.scale.set(1.5, 2.1, 1.5);
  peak.position.y = 9.0;
  peak.castShadow = true;
  group.add(peak);

  const crownRing = new THREE.Mesh(geos.shieldRing, mats.gold);
  crownRing.scale.set(0.52, 0.52, 0.52);
  crownRing.rotation.x = Math.PI / 2;
  crownRing.position.y = 10.6;
  group.add(crownRing);

  const sprite = createNameplateSprite(
    'IMPERIAL THRONE',
    ownerName ? `Held by ${ownerName}` : 'Unclaimed Crown',
    '#F0CF65'
  );
  sprite.scale.set(17, 4.4, 1);
  sprite.position.set(0, 14.2, 0);
  group.add(sprite);

  const hitMesh = new THREE.Mesh(geos.hitBoxCastle, mats.hitProxy);
  hitMesh.scale.set(1.8, 1.8, 1.8);
  hitMesh.position.y = 5.5;
  hitMesh.layers.set(1);
  hitMesh.userData = {
    kind: 'tile',
    x: mapX,
    y: mapY,
    label: 'The Imperial Throne',
  };
  group.add(hitMesh);

  return { group, crownRing, hitMesh };
}

export function createSanctuaryGroup(
  geos: SharedRealmGeometries,
  mats: RealmMaterials,
  label: string,
  bannerHex: string,
  mapX: number,
  mapY: number
): THREE.Group {
  const group = new THREE.Group();
  const bannerMat = mats.getBannerMaterial(bannerHex);

  const shadow = new THREE.Mesh(geos.contactPlane, mats.contactShadow);
  shadow.scale.set(1.15, 1.15, 1);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  group.add(shadow);

  const plinth = new THREE.Mesh(geos.plinth, mats.stoneDark);
  plinth.scale.set(1.05, 1.1, 1.05);
  plinth.position.y = 0.38;
  group.add(plinth);

  const tower = new THREE.Mesh(geos.keepSpire, mats.stoneWall);
  tower.scale.set(1.1, 1.8, 1.1);
  tower.position.y = 2.6;
  tower.castShadow = true;
  group.add(tower);

  const cap = new THREE.Mesh(geos.keepRoof, bannerMat);
  cap.scale.set(1.1, 1.2, 1.1);
  cap.position.y = 5.4;
  group.add(cap);

  const beacon = new THREE.Mesh(geos.resourceCrystal, mats.gold);
  beacon.scale.set(0.65, 0.9, 0.65);
  beacon.position.y = 7.4;
  group.add(beacon);

  const sprite = createNameplateSprite(label, 'Realm Sanctuary', bannerHex);
  sprite.position.set(0, 9.8, 0);
  group.add(sprite);

  const hitMesh = new THREE.Mesh(geos.hitBoxCastle, mats.hitProxy);
  hitMesh.position.y = 3.5;
  hitMesh.layers.set(1);
  hitMesh.userData = { kind: 'tile', x: mapX, y: mapY, label };
  group.add(hitMesh);

  return group;
}

export function createTradeOutpostGroup(
  geos: SharedRealmGeometries,
  mats: RealmMaterials,
  label: string,
  mapX: number,
  mapY: number
): THREE.Group {
  const group = new THREE.Group();

  const plinth = new THREE.Mesh(geos.plinth, mats.wood);
  plinth.scale.set(0.95, 0.65, 0.95);
  plinth.position.y = 0.24;
  group.add(plinth);

  const stallOffsets: Array<[number, number]> = [
    [-1.4, 1.1],
    [1.4, 1.1],
    [0, -1.3],
  ];
  for (const [sx, sz] of stallOffsets) {
    const base = new THREE.Mesh(geos.wheatBlock, mats.wood);
    base.scale.set(1.4, 1.3, 1.1);
    base.position.set(sx, 0.9, sz);
    group.add(base);

    const canopy = new THREE.Mesh(geos.turretRoof, mats.emeraldEmissive);
    canopy.scale.set(1.4, 0.9, 1.4);
    canopy.position.set(sx, 2.0, sz);
    group.add(canopy);
  }

  const lantern = new THREE.Mesh(geos.resourceCrystal, mats.gold);
  lantern.scale.set(0.65, 0.9, 0.65);
  lantern.position.y = 3.5;
  group.add(lantern);

  const sprite = createNameplateSprite(label, 'Trade Outpost', '#10B981');
  sprite.position.set(0, 6.2, 0);
  group.add(sprite);

  const hitMesh = new THREE.Mesh(geos.hitBoxNode, mats.hitProxy);
  hitMesh.position.y = 2.4;
  hitMesh.layers.set(1);
  hitMesh.userData = { kind: 'tile', x: mapX, y: mapY, label };
  group.add(hitMesh);

  return group;
}

export function createResourceNodeGroup(
  geos: SharedRealmGeometries,
  mats: RealmMaterials,
  type: TileType,
  level: number,
  mapX: number,
  mapY: number,
  label: string
): THREE.Group {
  const group = new THREE.Group();

  if (type === 'GOLD_NODE' || type === 'IRON_NODE') {
    const mat = type === 'GOLD_NODE' ? mats.gold : mats.stoneWall;
    const base = new THREE.Mesh(geos.plinth, mats.stoneDark);
    base.scale.set(0.62, 0.6, 0.62);
    base.position.y = 0.2;
    group.add(base);

    const spikes: Array<[number, number, number, number]> = [
      [0, 0, 1.15, 0],
      [0.85, 0.45, 0.75, 0.28],
      [-0.75, -0.5, 0.85, -0.24],
    ];
    for (const [sx, sz, sc, tilt] of spikes) {
      const c = new THREE.Mesh(geos.resourceCrystal, mat);
      c.scale.set(sc * 0.75, sc * 1.4, sc * 0.75);
      c.position.set(sx, 1.0 * sc, sz);
      c.rotation.z = tilt;
      c.castShadow = true;
      group.add(c);
    }
  } else if (type === 'TIMBER_NODE') {
    const offsets: Array<[number, number, number]> = [
      [0, 0, 1.15],
      [-1.05, 0.75, 0.85],
      [1.0, -0.65, 0.95],
    ];
    for (const [tx, tz, sc] of offsets) {
      const trunk = new THREE.Mesh(geos.treeTrunk, mats.wood);
      trunk.scale.setScalar(sc);
      trunk.position.set(tx, 0.55 * sc, tz);
      group.add(trunk);

      const foliage = new THREE.Mesh(geos.treeCone, mats.emeraldEmissive);
      foliage.scale.setScalar(sc);
      foliage.position.set(tx, 2.0 * sc, tz);
      foliage.castShadow = true;
      group.add(foliage);
    }
  } else {
    const base = new THREE.Mesh(geos.plinth, mats.wood);
    base.scale.set(0.68, 0.35, 0.68);
    base.position.y = 0.12;
    group.add(base);

    for (let i = -1; i <= 1; i++) {
      const row = new THREE.Mesh(geos.wheatBlock, mats.gold);
      row.scale.set(2.4, 0.85, 0.55);
      row.position.set(0, 0.55, i * 0.95);
      group.add(row);
    }
    const silo = new THREE.Mesh(geos.turret, mats.wood);
    silo.scale.set(0.8, 0.7, 0.8);
    silo.position.set(1.2, 0.9, -0.9);
    group.add(silo);
    const roof = new THREE.Mesh(geos.turretRoof, mats.bronze);
    roof.scale.set(0.85, 0.8, 0.85);
    roof.position.set(1.2, 2.1, -0.9);
    group.add(roof);
  }

  const hitMesh = new THREE.Mesh(geos.hitBoxNode, mats.hitProxy);
  hitMesh.position.y = 2.0;
  hitMesh.layers.set(1);
  hitMesh.userData = {
    kind: 'tile',
    x: mapX,
    y: mapY,
    label: `${label} (Lv.${level})`,
  };
  group.add(hitMesh);

  return group;
}

export function createDragonModel(
  geos: SharedRealmGeometries,
  mats: RealmMaterials,
  aspect: DragonAspect,
  scale = 1
): THREE.Group {
  const group = new THREE.Group();
  const bodyMat = aspect === 'ice' ? mats.iceEmissive : mats.fireEmissive;

  // Armored Torso
  const body = new THREE.Mesh(geos.dragonBody, bodyMat);
  body.castShadow = true;
  group.add(body);

  // Dorsal spine ridges
  for (let s = 0; s < 3; s++) {
    const spine = new THREE.Mesh(geos.torchFlame, mats.gold);
    spine.scale.set(0.7, 0.9, 0.7);
    spine.position.set(0, 0.48 - s * 0.05, 0.55 - s * 0.55);
    group.add(spine);
  }

  // Neck + Horned Head + Jaw Ember
  const neckGroup = new THREE.Group();
  neckGroup.name = 'neckGroup';
  neckGroup.position.set(0, 0.15, 0.95);
  const neck = new THREE.Mesh(geos.dragonNeck, bodyMat);
  neck.position.set(0, 0.25, 0.35);
  neckGroup.add(neck);

  const head = new THREE.Mesh(geos.resourceCrystal, mats.gold);
  head.scale.set(0.36, 0.36, 0.72);
  head.position.set(0, 0.52, 0.92);
  neckGroup.add(head);

  const jawCore = new THREE.Mesh(geos.torchFlame, bodyMat);
  jawCore.rotation.x = Math.PI / 2;
  jawCore.scale.set(0.65, 0.9, 0.65);
  jawCore.position.set(0, 0.46, 1.48);
  neckGroup.add(jawCore);
  group.add(neckGroup);

  // 4-Segment Articulated Tail
  let tailParent: THREE.Object3D = group;
  for (let t = 0; t < 4; t++) {
    const segGroup = new THREE.Group();
    segGroup.name = `tail${t}`;
    segGroup.position.set(0, t === 0 ? 0.02 : 0, t === 0 ? -1.05 : -0.68);
    const segMesh = new THREE.Mesh(geos.dragonTailSeg, bodyMat);
    const sc = 1 - t * 0.19;
    segMesh.scale.set(sc, sc, sc);
    segMesh.position.set(0, 0, -0.35);
    segGroup.add(segMesh);
    tailParent.add(segGroup);
    tailParent = segGroup;
  }

  // Articulated 2-Joint Left & Right Wings
  const leftInner = new THREE.Group();
  leftInner.name = 'leftWingInner';
  leftInner.position.set(0.28, 0.2, 0.15);
  leftInner.add(new THREE.Mesh(geos.dragonWingInner, bodyMat));
  const leftOuter = new THREE.Group();
  leftOuter.name = 'leftWingOuter';
  leftOuter.position.set(1.45, 0.04, 0);
  leftOuter.add(new THREE.Mesh(geos.dragonWingOuter, bodyMat));
  leftInner.add(leftOuter);
  group.add(leftInner);

  const rightInner = new THREE.Group();
  rightInner.name = 'rightWingInner';
  rightInner.scale.x = -1;
  rightInner.position.set(-0.28, 0.2, 0.15);
  rightInner.add(new THREE.Mesh(geos.dragonWingInner, bodyMat));
  const rightOuter = new THREE.Group();
  rightOuter.name = 'rightWingOuter';
  rightOuter.position.set(1.45, 0.04, 0);
  rightOuter.add(new THREE.Mesh(geos.dragonWingOuter, bodyMat));
  rightInner.add(rightOuter);
  group.add(rightInner);

  group.scale.setScalar(scale);
  return group;
}

export function animateDragonWings(dragon: THREE.Group, elapsedSec: number, speed = 7.5): void {
  const phase = elapsedSec * speed;
  const innerFlap = Math.sin(phase) * 0.56;
  const outerLagFlap = Math.sin(phase - 0.85) * 0.44;

  const li = dragon.getObjectByName('leftWingInner');
  const lo = dragon.getObjectByName('leftWingOuter');
  const ri = dragon.getObjectByName('rightWingInner');
  const ro = dragon.getObjectByName('rightWingOuter');
  if (li) li.rotation.z = innerFlap;
  if (lo) lo.rotation.z = outerLagFlap;
  if (ri) ri.rotation.z = -innerFlap;
  if (ro) ro.rotation.z = outerLagFlap;

  // Undulating neck + 4-segment tail whip
  const neck = dragon.getObjectByName('neckGroup');
  if (neck) {
    neck.rotation.x = Math.sin(phase * 0.5) * 0.08;
  }
  for (let t = 0; t < 4; t++) {
    const seg = dragon.getObjectByName(`tail${t}`);
    if (seg) {
      seg.rotation.y = Math.sin(phase * 0.65 - t * 0.75) * (0.14 + t * 0.05);
      seg.rotation.x = Math.cos(phase * 0.5 - t * 0.6) * 0.06;
    }
  }
}

export function createMarchGroup(
  geos: SharedRealmGeometries,
  mats: RealmMaterials,
  bannerHex: string,
  isCaravan: boolean,
  hasDragon: boolean,
  dragonAspect: DragonAspect
): { group: THREE.Group; wyrm: THREE.Group | null } {
  const group = new THREE.Group();
  const mat = mats.getBannerMaterial(bannerHex);

  if (isCaravan) {
    // 4-wheeled covered trade wagon + front draught horse
    const bed = new THREE.Mesh(geos.wheatBlock, mats.wood);
    bed.scale.set(1.4, 0.55, 2.2);
    bed.position.set(0, 0.62, -0.35);
    group.add(bed);

    const cover = new THREE.Mesh(geos.turret, mats.emeraldEmissive);
    cover.rotation.x = Math.PI / 2;
    cover.scale.set(1.05, 0.72, 1.05);
    cover.position.set(0, 1.25, -0.35);
    group.add(cover);

    const wheelCoords: Array<[number, number]> = [
      [-0.78, 0.35],
      [0.78, 0.35],
      [-0.78, -1.05],
      [0.78, -1.05],
    ];
    wheelCoords.forEach(([wx, wz], idx) => {
      const wheel = new THREE.Mesh(geos.wheelCylinder, mats.bronze);
      wheel.name = `wheel${idx}`;
      wheel.position.set(wx, 0.36, wz);
      group.add(wheel);
    });

    const horse = new THREE.Group();
    horse.name = 'leadHorse';
    horse.position.set(0, 0.52, 1.25);
    const hBody = new THREE.Mesh(geos.horseBody, mats.wood);
    horse.add(hBody);
    const hHead = new THREE.Mesh(geos.knightHead, mats.marble);
    hHead.position.set(0, 0.45, 0.52);
    horse.add(hHead);
    group.add(horse);
  } else {
    // Mounted Cavalry Commander in vanguard
    const vanguard = new THREE.Group();
    vanguard.name = 'soldier0';
    vanguard.position.set(0, 0, 1.05);
    const steed = new THREE.Mesh(geos.horseBody, mats.stoneDark);
    steed.position.y = 0.52;
    vanguard.add(steed);
    const riderBody = new THREE.Mesh(geos.knightBody, mat);
    riderBody.position.y = 1.15;
    vanguard.add(riderBody);
    const riderHead = new THREE.Mesh(geos.knightHead, mats.gold);
    riderHead.position.y = 1.75;
    vanguard.add(riderHead);
    const lance = new THREE.Mesh(geos.spearShaft, mats.gold);
    lance.position.set(0.32, 1.45, 0.15);
    vanguard.add(lance);
    const pennant = new THREE.Mesh(geos.flagBanner, mat);
    pennant.name = 'marchBanner';
    pennant.scale.set(0.65, 0.55, 0.65);
    pennant.position.set(0.32, 2.05, -0.15);
    vanguard.add(pennant);
    group.add(vanguard);

    // Marching Infantry Escorts
    const escorts: Array<[number, number]> = [
      [-0.78, -0.35],
      [0.78, -0.35],
      [0, -1.05],
    ];
    escorts.forEach(([kx, kz], idx) => {
      const unit = new THREE.Group();
      unit.name = `soldier${idx + 1}`;
      unit.position.set(kx, 0, kz);
      const body = new THREE.Mesh(geos.knightBody, mat);
      body.position.y = 0.55;
      unit.add(body);
      const head = new THREE.Mesh(geos.knightHead, mats.marble);
      head.position.y = 1.18;
      unit.add(head);
      const spear = new THREE.Mesh(geos.spearShaft, mats.bronze);
      spear.scale.set(0.9, 0.85, 0.9);
      spear.position.set(0.24, 0.95, 0.08);
      unit.add(spear);
      group.add(unit);
    });
  }

  let wyrm: THREE.Group | null = null;
  if (hasDragon) {
    wyrm = createDragonModel(geos, mats, dragonAspect, 0.88);
    wyrm.position.set(0, 4.4, 0);
    group.add(wyrm);
  }

  return { group, wyrm };
}

export function animateMarchItem(marchGroup: THREE.Group, elapsedSec: number, seed: number): void {
  // Spin caravan wheels & trot draught horse if present
  const horse = marchGroup.getObjectByName('leadHorse');
  if (horse) {
    horse.position.y = 0.52 + Math.abs(Math.sin(elapsedSec * 9.5 + seed)) * 0.14;
    horse.rotation.x = Math.sin(elapsedSec * 9.5 + seed) * 0.08;
    for (let w = 0; w < 4; w++) {
      const wheel = marchGroup.getObjectByName(`wheel${w}`);
      if (wheel) wheel.rotation.x = elapsedSec * 9.0;
    }
    return;
  }

  // Stride bob + side sway for cavalry commander & marching soldiers
  for (let s = 0; s < 4; s++) {
    const unit = marchGroup.getObjectByName(`soldier${s}`);
    if (!unit) continue;
    const phase = elapsedSec * (s === 0 ? 10.5 : 8.5) + s * 1.1 + seed;
    unit.position.y = Math.abs(Math.sin(phase)) * (s === 0 ? 0.18 : 0.11);
    unit.rotation.z = Math.sin(phase * 0.5) * 0.07;
  }
  const banner = marchGroup.getObjectByName('marchBanner');
  if (banner) {
    banner.rotation.y = Math.sin(elapsedSec * 6.5 + seed) * 0.35;
  }
}

