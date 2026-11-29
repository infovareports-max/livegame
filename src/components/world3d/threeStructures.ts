import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DragonAspect, TileType } from '../../shared/gameTypes';
import { createNameplateSprite, RealmMaterials } from './threeMaterials';

function makeGrassTuftGeometry(): THREE.BufferGeometry {
  const blades: THREE.BufferGeometry[] = [];
  const bladeCount = 5;

  for (let b = 0; b < bladeCount; b++) {
    const ang = (b / bladeCount) * Math.PI * 2 + (b % 2) * 0.25;
    const h = 0.85 + (b % 3) * 0.22;
    const w = 0.14;
    const tilt = 0.18 + (b % 2) * 0.12;

    // Tapered 2-segment curved grass blade (5 vertices, 3 triangles)
    const cos = Math.cos(ang);
    const sin = Math.sin(ang);
    const perpX = -sin;
    const perpZ = cos;
    const offX = cos * 0.14;
    const offZ = sin * 0.14;

    const midX = offX + cos * tilt * 0.45;
    const midZ = offZ + sin * tilt * 0.45;
    const tipX = offX + cos * tilt * 1.15;
    const tipZ = offZ + sin * tilt * 1.15;

    const positions = new Float32Array([
      offX - perpX * w, 0, offZ - perpZ * w,
      offX + perpX * w, 0, offZ + perpZ * w,
      midX - perpX * w * 0.58, h * 0.52, midZ - perpZ * w * 0.58,
      midX + perpX * w * 0.58, h * 0.52, midZ + perpZ * w * 0.58,
      tipX, h, tipZ,
    ]);
    const indices = [0, 1, 2, 1, 3, 2, 2, 3, 4];

    // Dark soil-AO root -> bright sunlit blade tip
    const colors = new Float32Array([
      0.34, 0.44, 0.3,
      0.34, 0.44, 0.3,
      0.72, 0.88, 0.62,
      0.72, 0.88, 0.62,
      0.98, 1.0, 0.82,
    ]);

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    blades.push(g);
  }

  const merged = mergeGeometries(blades, false);
  for (const b of blades) b.dispose();
  return merged;
}

function makePineCanopyGeometry(): THREE.BufferGeometry {
  const tier1 = new THREE.ConeGeometry(1.35, 1.8, 7);
  tier1.translate(0, 1.85, 0);
  const tier2 = new THREE.ConeGeometry(1.05, 1.65, 7);
  tier2.rotateY(0.35);
  tier2.translate(0, 2.85, 0);
  const tier3 = new THREE.ConeGeometry(0.7, 1.45, 7);
  tier3.rotateY(0.7);
  tier3.translate(0, 3.75, 0);

  const merged = mergeGeometries([tier1, tier2, tier3], false);
  tier1.dispose();
  tier2.dispose();
  tier3.dispose();
  return merged;
}

function makeMountainPeakGeometry(): THREE.BufferGeometry {
  const geo = new THREE.ConeGeometry(18, 36, 9, 4);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (y > -16 && y < 17.5) {
      const ang = Math.atan2(z, x);
      const ridge = Math.sin(ang * 4 + y * 0.25) * 2.1 + Math.cos(ang * 7 - y * 0.15) * 1.1;
      const radial = Math.hypot(x, z);
      if (radial > 0.2) {
        const scale = Math.max(0.45, (radial + ridge) / radial);
        pos.setX(i, x * scale);
        pos.setZ(i, z * scale);
      }
    }
  }
  geo.computeVertexNormals();
  return geo;
}

function makeBoulderGeometry(): THREE.BufferGeometry {
  const geo = new THREE.DodecahedronGeometry(1.15, 1);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n = 0.84 + 0.28 * Math.sin(x * 3.1 + z * 2.7) * Math.cos(y * 2.9);
    pos.setXYZ(i, x * n * 1.15, Math.max(-0.45, y * n * 0.72), z * n);
  }
  geo.computeVertexNormals();
  return geo;
}

function makeShieldGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.36);
  shape.quadraticCurveTo(0.24, -0.18, 0.25, 0.16);
  shape.lineTo(0.22, 0.34);
  shape.lineTo(-0.22, 0.34);
  shape.lineTo(-0.25, 0.16);
  shape.quadraticCurveTo(-0.24, -0.18, 0, -0.36);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.05,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

function makeBannerGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.32);
  shape.lineTo(1.25, 0.24);
  shape.lineTo(0.96, 0.0);
  shape.lineTo(1.25, -0.24);
  shape.lineTo(0, -0.32);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.04,
    bevelEnabled: false,
  });
  return geo;
}

function makeArchGateGeometry(): THREE.BufferGeometry {
  const outer = new THREE.Shape();
  outer.moveTo(-0.78, 0);
  outer.lineTo(0.78, 0);
  outer.lineTo(0.78, 1.9);
  outer.lineTo(-0.78, 1.9);
  outer.closePath();

  const hole = new THREE.Path();
  hole.moveTo(-0.42, 0);
  hole.lineTo(0.42, 0);
  hole.lineTo(0.42, 0.92);
  hole.absarc(0, 0.92, 0.42, 0, Math.PI, false);
  hole.closePath();
  outer.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(outer, {
    depth: 0.65,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -0.325);
  return geo;
}

function makeCuirassTorsoGeometry(): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0.01, -0.36),
    new THREE.Vector2(0.22, -0.32),
    new THREE.Vector2(0.19, -0.1),
    new THREE.Vector2(0.27, 0.18),
    new THREE.Vector2(0.25, 0.34),
    new THREE.Vector2(0.11, 0.38),
    new THREE.Vector2(0.01, 0.38),
  ];
  const geo = new THREE.LatheGeometry(pts, 10);
  geo.scale(1.12, 1, 0.78);
  return geo;
}

function makeDragonTorsoGeometry(): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0.01, -1.1),
    new THREE.Vector2(0.24, -0.9),
    new THREE.Vector2(0.45, -0.35),
    new THREE.Vector2(0.62, 0.3),
    new THREE.Vector2(0.5, 0.78),
    new THREE.Vector2(0.26, 1.05),
    new THREE.Vector2(0.01, 1.12),
  ];
  const geo = new THREE.LatheGeometry(pts, 10);
  geo.rotateX(Math.PI / 2);
  geo.scale(0.92, 1.05, 1.0);
  return geo;
}

function makeSpokedWheelGeometry(): THREE.BufferGeometry {
  const rim = new THREE.TorusGeometry(0.35, 0.06, 6, 14);
  rim.rotateY(Math.PI / 2);
  const spoke1 = new THREE.CylinderGeometry(0.035, 0.035, 0.66, 5);
  const spoke2 = new THREE.CylinderGeometry(0.035, 0.035, 0.66, 5);
  spoke2.rotateX(Math.PI / 2);
  const hub = new THREE.CylinderGeometry(0.1, 0.1, 0.16, 8);
  hub.rotateZ(Math.PI / 2);

  const merged = mergeGeometries([rim, spoke1, spoke2, hub], false);
  rim.dispose();
  spoke1.dispose();
  spoke2.dispose();
  hub.dispose();
  return merged;
}

export interface SharedRealmGeometries {
  plinth: THREE.CylinderGeometry;
  plinthBaseSkirt: THREE.CylinderGeometry;
  keepBase: THREE.BoxGeometry;
  keepSpire: THREE.CylinderGeometry;
  keepRoof: THREE.ConeGeometry;
  turret: THREE.CylinderGeometry;
  turretCrown: THREE.CylinderGeometry;
  turretRoof: THREE.ConeGeometry;
  curtainWall: THREE.BoxGeometry;
  merlonBox: THREE.BoxGeometry;
  gateArch: THREE.BufferGeometry;
  torchFlame: THREE.ConeGeometry;
  flagPole: THREE.CylinderGeometry;
  flagBanner: THREE.BufferGeometry;
  shieldDome: THREE.SphereGeometry;
  shieldRing: THREE.TorusGeometry;
  contactPlane: THREE.CircleGeometry;
  hitBoxCastle: THREE.BoxGeometry;
  hitBoxNode: THREE.BoxGeometry;
  resourceCrystal: THREE.OctahedronGeometry;
  treeCone: THREE.BufferGeometry;
  treeTrunk: THREE.CylinderGeometry;
  grassTuft: THREE.BufferGeometry;
  mountainPeak: THREE.BufferGeometry;
  boulder: THREE.BufferGeometry;
  wheatBlock: THREE.BoxGeometry;
  knightTorso: THREE.BufferGeometry;
  knightHead: THREE.SphereGeometry;
  knightLimb: THREE.CapsuleGeometry;
  knightShield: THREE.BufferGeometry;
  knightCape: THREE.BoxGeometry;
  spearShaft: THREE.CylinderGeometry;
  horseBody: THREE.CapsuleGeometry;
  horseNeck: THREE.CylinderGeometry;
  horseHead: THREE.BoxGeometry;
  wheelSpoked: THREE.BufferGeometry;
  dragonBody: THREE.BufferGeometry;
  dragonNeck: THREE.CylinderGeometry;
  dragonTailSeg: THREE.ConeGeometry;
  dragonWingInner: THREE.BufferGeometry;
  dragonWingOuter: THREE.BufferGeometry;
  dragonAuraRing: THREE.RingGeometry;
  dispose: () => void;
}

export function createSharedRealmGeometries(): SharedRealmGeometries {
  const plinth = new THREE.CylinderGeometry(3.4, 3.85, 0.72, 8);
  const plinthBaseSkirt = new THREE.CylinderGeometry(3.85, 4.35, 1.5, 8);
  const keepBase = new THREE.BoxGeometry(2.65, 2.8, 2.65);
  const keepSpire = new THREE.CylinderGeometry(0.95, 1.18, 2.2, 8);
  const keepRoof = new THREE.ConeGeometry(1.55, 1.9, 8);
  const turret = new THREE.CylinderGeometry(0.56, 0.68, 2.6, 10);
  const turretCrown = new THREE.CylinderGeometry(0.72, 0.62, 0.42, 10);
  const turretRoof = new THREE.ConeGeometry(0.84, 1.2, 10);
  const curtainWall = new THREE.BoxGeometry(3.8, 1.48, 0.56);
  const merlonBox = new THREE.BoxGeometry(0.46, 0.34, 0.58);
  const gateArch = makeArchGateGeometry();
  const torchFlame = new THREE.ConeGeometry(0.18, 0.45, 6);
  const flagPole = new THREE.CylinderGeometry(0.06, 0.06, 2.2, 6);
  const flagBanner = makeBannerGeometry();
  const shieldDome = new THREE.SphereGeometry(5.15, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.54);
  const shieldRing = new THREE.TorusGeometry(5.1, 0.14, 10, 48);
  const contactPlane = new THREE.CircleGeometry(4.35, 24);
  const hitBoxCastle = new THREE.BoxGeometry(7.8, 7.8, 7.8);
  const hitBoxNode = new THREE.BoxGeometry(5.4, 5.4, 5.4);
  const resourceCrystal = new THREE.OctahedronGeometry(1.25, 0);
  const treeCone = makePineCanopyGeometry();
  const treeTrunk = new THREE.CylinderGeometry(0.22, 0.36, 1.7, 7);
  const grassTuft = makeGrassTuftGeometry();
  const mountainPeak = makeMountainPeakGeometry();
  const boulder = makeBoulderGeometry();
  const wheatBlock = new THREE.BoxGeometry(0.85, 0.75, 0.85);

  const knightTorso = makeCuirassTorsoGeometry();
  const knightHead = new THREE.SphereGeometry(0.21, 10, 10);
  const knightLimb = new THREE.CapsuleGeometry(0.095, 0.34, 4, 7);
  const knightShield = makeShieldGeometry();
  const knightCape = new THREE.BoxGeometry(0.42, 0.72, 0.06);
  const spearShaft = new THREE.CylinderGeometry(0.04, 0.04, 1.65, 6);

  const horseBody = new THREE.CapsuleGeometry(0.32, 0.78, 5, 10);
  horseBody.rotateX(Math.PI / 2);
  const horseNeck = new THREE.CylinderGeometry(0.14, 0.24, 0.62, 8);
  const horseHead = new THREE.BoxGeometry(0.22, 0.24, 0.48);
  const wheelSpoked = makeSpokedWheelGeometry();

  const dragonBody = makeDragonTorsoGeometry();
  const dragonNeck = new THREE.CylinderGeometry(0.2, 0.34, 1.2, 8);
  dragonNeck.rotateX(Math.PI / 2.6);
  const dragonTailSeg = new THREE.ConeGeometry(0.26, 0.95, 7);
  dragonTailSeg.rotateX(-Math.PI / 2);

  // Inner wing segment with UVs for veined membrane texture
  const dragonWingInner = new THREE.BufferGeometry();
  const innerVerts = new Float32Array([
    0, 0, 0.45,
    1.5, 0.08, 0.25,
    1.5, 0.0, -0.82,
    0, 0, -0.58,
    0, 0, 0.45,
    1.5, 0.0, -0.82,
  ]);
  const innerUvs = new Float32Array([0, 1, 0.5, 1, 0.5, 0, 0, 0, 0, 1, 0.5, 0]);
  dragonWingInner.setAttribute('position', new THREE.BufferAttribute(innerVerts, 3));
  dragonWingInner.setAttribute('uv', new THREE.BufferAttribute(innerUvs, 2));
  dragonWingInner.computeVertexNormals();

  // Outer swept bat wing tip with UVs
  const dragonWingOuter = new THREE.BufferGeometry();
  const outerVerts = new Float32Array([
    0, 0, 0.25,
    1.85, 0.14, -0.35,
    0.88, 0, -0.98,
    0, 0, -0.82,
    0, 0, 0.25,
    0.88, 0, -0.98,
  ]);
  const outerUvs = new Float32Array([0.5, 1, 1, 0.6, 0.8, 0, 0.5, 0, 0.5, 1, 0.8, 0]);
  dragonWingOuter.setAttribute('position', new THREE.BufferAttribute(outerVerts, 3));
  dragonWingOuter.setAttribute('uv', new THREE.BufferAttribute(outerUvs, 2));
  dragonWingOuter.computeVertexNormals();

  const dragonAuraRing = new THREE.RingGeometry(1.5, 2.2, 24);

  const all: THREE.BufferGeometry[] = [
    plinth,
    plinthBaseSkirt,
    keepBase,
    keepSpire,
    keepRoof,
    turret,
    turretCrown,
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
    grassTuft,
    mountainPeak,
    boulder,
    wheatBlock,
    knightTorso,
    knightHead,
    knightLimb,
    knightShield,
    knightCape,
    spearShaft,
    horseBody,
    horseNeck,
    horseHead,
    wheelSpoked,
    dragonBody,
    dragonNeck,
    dragonTailSeg,
    dragonWingInner,
    dragonWingOuter,
    dragonAuraRing,
  ];

  return {
    plinth,
    plinthBaseSkirt,
    keepBase,
    keepSpire,
    keepRoof,
    turret,
    turretCrown,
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
    grassTuft,
    mountainPeak,
    boulder,
    wheatBlock,
    knightTorso,
    knightHead,
    knightLimb,
    knightShield,
    knightCape,
    spearShaft,
    horseBody,
    horseNeck,
    horseHead,
    wheelSpoked,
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
  const bannerMat = mats.getBannerMaterial(
    opts.isMine ? '#F0CF65' : opts.isAdmin ? '#10B981' : opts.bannerHex
  );
  const roofMat = opts.isMine ? mats.gold : bannerMat;

  // Grounding shadow
  const shadow = new THREE.Mesh(geos.contactPlane, mats.contactShadow);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.04;
  group.add(shadow);

  // 1. Deep stepped stone foundation terrace (prevents slope gaps on hills)
  const skirt = new THREE.Mesh(geos.plinthBaseSkirt, mats.stoneDark);
  skirt.position.y = -0.68;
  skirt.receiveShadow = true;
  group.add(skirt);

  const plinth = new THREE.Mesh(geos.plinth, mats.stoneDark);
  plinth.position.y = 0.36;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  // 2. Ashlar Curtain Walls + Battlement Merlons
  const wallOffsets: Array<[number, number, number]> = [
    [0, 2.08, 0],
    [0, -2.08, 0],
    [2.08, 0, Math.PI / 2],
    [-2.08, 0, Math.PI / 2],
  ];
  for (const [wx, wz, rot] of wallOffsets) {
    const wall = new THREE.Mesh(geos.curtainWall, mats.stoneWall);
    wall.position.set(wx, 1.42, wz);
    wall.rotation.y = rot;
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);

    for (let mIdx = -1; mIdx <= 1; mIdx++) {
      const merlon = new THREE.Mesh(geos.merlonBox, mats.stoneWall);
      const along = mIdx * 1.15;
      merlon.position.set(
        rot === 0 ? wx + along : wx,
        2.3,
        rot === 0 ? wz : wz + along
      );
      merlon.rotation.y = rot;
      group.add(merlon);
    }
  }

  // 3. Arched Stone Gatehouse + Iron Portcullis + Glowing Braziers
  const gatehouse = new THREE.Mesh(geos.gateArch, mats.stoneWall);
  gatehouse.position.set(0, 0.72, 2.25);
  gatehouse.castShadow = true;
  group.add(gatehouse);

  const portcullis = new THREE.Mesh(geos.merlonBox, mats.bronze);
  portcullis.scale.set(1.5, 2.2, 0.25);
  portcullis.position.set(0, 1.2, 2.38);
  group.add(portcullis);

  for (const sx of [-0.95, 0.95]) {
    const sconce = new THREE.Mesh(geos.merlonBox, mats.stoneDark);
    sconce.scale.set(0.45, 0.6, 0.45);
    sconce.position.set(sx, 2.0, 2.6);
    group.add(sconce);

    const torch = new THREE.Mesh(geos.torchFlame, mats.fireEmissive);
    torch.position.set(sx, 2.35, 2.62);
    group.add(torch);
  }

  // 4. Machicolated Corner Bastions with Slate Roofs & Gold Finials
  const corners: Array<[number, number]> = [
    [2.08, 2.08],
    [-2.08, 2.08],
    [2.08, -2.08],
    [-2.08, -2.08],
  ];
  for (const [cx, cz] of corners) {
    const t = new THREE.Mesh(geos.turret, mats.stoneWall);
    t.position.set(cx, 1.95, cz);
    t.castShadow = true;
    group.add(t);

    const crown = new THREE.Mesh(geos.turretCrown, mats.stoneDark);
    crown.position.set(cx, 3.25, cz);
    group.add(crown);

    const tr = new THREE.Mesh(geos.turretRoof, mats.roofSlate);
    tr.position.set(cx, 3.95, cz);
    tr.castShadow = true;
    group.add(tr);

    const finial = new THREE.Mesh(geos.torchFlame, mats.gold);
    finial.scale.set(0.55, 0.7, 0.55);
    finial.position.set(cx, 4.65, cz);
    group.add(finial);
  }

  // 5. Central Multi-Tier Keep scaled by keepLevel with glowing hearth windows
  const levelScale = 1 + Math.min(0.68, (opts.keepLevel - 1) * 0.065);
  const keepBase = new THREE.Mesh(geos.keepBase, mats.stoneWall);
  keepBase.scale.set(1, levelScale, 1);
  keepBase.position.y = 0.72 + 1.4 * levelScale;
  keepBase.castShadow = true;
  group.add(keepBase);

  // Corner buttresses on Keep
  for (const [bx, bz] of [
    [1.3, 1.3],
    [-1.3, 1.3],
    [1.3, -1.3],
    [-1.3, -1.3],
  ]) {
    const buttress = new THREE.Mesh(geos.merlonBox, mats.stoneDark);
    buttress.scale.set(0.7, 5.2 * levelScale, 0.7);
    buttress.position.set(bx, 0.72 + 0.9 * levelScale, bz);
    group.add(buttress);
  }

  // Warm lit keep windows
  for (const [wx, wz, rot] of [
    [0, 1.34, 0],
    [0, -1.34, 0],
    [1.34, 0, Math.PI / 2],
    [-1.34, 0, Math.PI / 2],
  ]) {
    const win = new THREE.Mesh(geos.merlonBox, mats.fireEmissive);
    win.scale.set(0.55, 1.4, 0.14);
    win.position.set(wx, 1.1 + 1.7 * levelScale, wz);
    win.rotation.y = rot;
    group.add(win);
  }

  const keepSpire = new THREE.Mesh(
    geos.keepSpire,
    opts.isMine ? mats.marble : mats.stoneWall
  );
  keepSpire.position.y = 0.72 + 2.8 * levelScale + 1.05;
  keepSpire.castShadow = true;
  group.add(keepSpire);

  const keepRoof = new THREE.Mesh(geos.keepRoof, roofMat);
  keepRoof.position.y = 0.72 + 2.8 * levelScale + 2.95;
  keepRoof.castShadow = true;
  group.add(keepRoof);

  // 6. Heraldic Pennant Flagpole
  const pole = new THREE.Mesh(geos.flagPole, mats.gold);
  pole.position.y = keepRoof.position.y + 1.5;
  group.add(pole);

  const bannerMesh = new THREE.Mesh(geos.flagBanner, bannerMat);
  bannerMesh.position.set(0.05, pole.position.y + 0.68, 0);
  group.add(bannerMesh);

  // 7. Visible 3D Peace Shield Dome + Energy Ring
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

  // 8. Orbiting Home Wyrm
  let wyrmGroup: THREE.Group | null = null;
  if (opts.hasHomeDragon) {
    wyrmGroup = createDragonModel(geos, mats, opts.dragonAspect, 0.8);
    wyrmGroup.position.set(2.6, keepRoof.position.y + 1.6, 0);
    group.add(wyrmGroup);
  }

  // 9. Nameplate Sprite
  const tagPrefix = opts.isAdmin ? '★ ' : opts.allianceTag ? `[${opts.allianceTag}] ` : '';
  const subLabel = `Lv.${opts.keepLevel}${
    opts.shielded ? ' · SHIELDED' : opts.isAdmin ? ' · ADMIN' : ''
  }`;
  const sprite = createNameplateSprite(
    `${tagPrefix}${opts.name}`,
    subLabel,
    opts.isMine ? '#F0CF65' : opts.isAdmin ? '#10B981' : opts.bannerHex,
    opts.shielded
  );
  sprite.position.set(0, keepRoof.position.y + 4.4, 0);
  group.add(sprite);

  // 10. Raycast Proxy Box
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
  shadow.scale.set(2.3, 2.3, 1);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.04;
  group.add(shadow);

  const skirt = new THREE.Mesh(geos.plinthBaseSkirt, mats.stoneDark);
  skirt.scale.set(2.4, 1.2, 2.4);
  skirt.position.y = -0.5;
  group.add(skirt);

  const base1 = new THREE.Mesh(geos.plinth, mats.stoneDark);
  base1.scale.set(2.4, 1.35, 2.4);
  base1.position.y = 0.45;
  base1.receiveShadow = true;
  group.add(base1);

  const base2 = new THREE.Mesh(geos.plinth, mats.marble);
  base2.scale.set(1.85, 1.25, 1.85);
  base2.position.y = 1.3;
  base2.castShadow = true;
  group.add(base2);

  // Grand south stone staircase
  for (let s = 0; s < 3; s++) {
    const step = new THREE.Mesh(geos.curtainWall, mats.marble);
    step.scale.set(0.85, 0.35, 1.4 - s * 0.25);
    step.position.set(0, 0.35 + s * 0.38, 6.9 - s * 0.65);
    group.add(step);
  }

  const angles = [Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4];
  for (const ang of angles) {
    const ob = new THREE.Mesh(geos.keepSpire, mats.gold);
    ob.scale.set(0.62, 2.35, 0.62);
    ob.position.set(Math.cos(ang) * 4.7, 3.9, Math.sin(ang) * 4.7);
    ob.castShadow = true;
    group.add(ob);

    const flame = new THREE.Mesh(geos.torchFlame, mats.fireEmissive);
    flame.scale.set(1.4, 1.8, 1.4);
    flame.position.set(Math.cos(ang) * 4.7, 6.85, Math.sin(ang) * 4.7);
    group.add(flame);
  }

  const spire = new THREE.Mesh(geos.keepBase, mats.marble);
  spire.scale.set(1.35, 2.25, 1.35);
  spire.position.y = 4.3;
  spire.castShadow = true;
  group.add(spire);

  const peak = new THREE.Mesh(geos.keepRoof, mats.gold);
  peak.scale.set(1.55, 2.2, 1.55);
  peak.position.y = 9.2;
  peak.castShadow = true;
  group.add(peak);

  const crownRing = new THREE.Mesh(geos.shieldRing, mats.gold);
  crownRing.scale.set(0.55, 0.55, 0.55);
  crownRing.rotation.x = Math.PI / 2;
  crownRing.position.y = 10.9;
  group.add(crownRing);

  const sprite = createNameplateSprite(
    'IMPERIAL THRONE',
    ownerName ? `Held by ${ownerName}` : 'Unclaimed Crown',
    '#F0CF65'
  );
  sprite.scale.set(17, 4.4, 1);
  sprite.position.set(0, 14.4, 0);
  group.add(sprite);

  const hitMesh = new THREE.Mesh(geos.hitBoxCastle, mats.hitProxy);
  hitMesh.scale.set(1.85, 1.85, 1.85);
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
  shadow.scale.set(1.2, 1.2, 1);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.04;
  group.add(shadow);

  const skirt = new THREE.Mesh(geos.plinthBaseSkirt, mats.stoneDark);
  skirt.scale.set(1.05, 0.85, 1.05);
  skirt.position.y = -0.5;
  group.add(skirt);

  const plinth = new THREE.Mesh(geos.plinth, mats.stoneDark);
  plinth.scale.set(1.08, 1.1, 1.08);
  plinth.position.y = 0.38;
  group.add(plinth);

  const tower = new THREE.Mesh(geos.keepSpire, mats.stoneWall);
  tower.scale.set(1.12, 1.85, 1.12);
  tower.position.y = 2.65;
  tower.castShadow = true;
  group.add(tower);

  const cap = new THREE.Mesh(geos.keepRoof, bannerMat);
  cap.scale.set(1.15, 1.2, 1.15);
  cap.position.y = 5.5;
  group.add(cap);

  const beacon = new THREE.Mesh(geos.resourceCrystal, mats.gold);
  beacon.scale.set(0.68, 0.92, 0.68);
  beacon.position.y = 7.5;
  group.add(beacon);

  const sprite = createNameplateSprite(label, 'Realm Sanctuary', bannerHex);
  sprite.position.set(0, 9.9, 0);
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

  const skirt = new THREE.Mesh(geos.plinthBaseSkirt, mats.stoneDark);
  skirt.scale.set(0.95, 0.8, 0.95);
  skirt.position.y = -0.45;
  group.add(skirt);

  const plinth = new THREE.Mesh(geos.plinth, mats.wood);
  plinth.scale.set(0.98, 0.65, 0.98);
  plinth.position.y = 0.24;
  group.add(plinth);

  const stallOffsets: Array<[number, number, THREE.Material]> = [
    [-1.45, 1.15, mats.emeraldEmissive],
    [1.45, 1.15, mats.getBannerMaterial('#B45309')],
    [0, -1.35, mats.getBannerMaterial('#1D4ED8')],
  ];
  for (const [sx, sz, awningMat] of stallOffsets) {
    const base = new THREE.Mesh(geos.wheatBlock, mats.wood);
    base.scale.set(1.45, 1.25, 1.1);
    base.position.set(sx, 0.88, sz);
    group.add(base);

    const canopy = new THREE.Mesh(geos.turretRoof, awningMat);
    canopy.scale.set(1.45, 0.92, 1.45);
    canopy.position.set(sx, 2.0, sz);
    group.add(canopy);
  }

  const lantern = new THREE.Mesh(geos.resourceCrystal, mats.gold);
  lantern.scale.set(0.65, 0.9, 0.65);
  lantern.position.y = 3.55;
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
    const veinMat = type === 'GOLD_NODE' ? mats.gold : mats.steelArmor;
    const base = new THREE.Mesh(geos.plinth, mats.stoneDark);
    base.scale.set(0.66, 0.75, 0.66);
    base.position.y = 0.05;
    group.add(base);

    // Craggy boulder outcrop + mine arch
    const rock = new THREE.Mesh(geos.boulder, mats.stoneWall);
    rock.scale.set(1.45, 1.3, 1.35);
    rock.position.set(-0.35, 0.8, -0.35);
    rock.castShadow = true;
    group.add(rock);

    const arch = new THREE.Mesh(geos.gateArch, mats.wood);
    arch.scale.set(0.85, 0.85, 0.85);
    arch.position.set(0.15, 0.25, 0.75);
    group.add(arch);

    const spikes: Array<[number, number, number, number]> = [
      [0.85, 0.45, 0.85, 0.28],
      [-0.85, 0.55, 0.72, -0.32],
      [0.2, -0.75, 0.95, 0.14],
    ];
    for (const [sx, sz, sc, tilt] of spikes) {
      const c = new THREE.Mesh(geos.resourceCrystal, veinMat);
      c.scale.set(sc * 0.68, sc * 1.25, sc * 0.68);
      c.position.set(sx, 0.95 * sc, sz);
      c.rotation.z = tilt;
      c.castShadow = true;
      group.add(c);
    }
  } else if (type === 'TIMBER_NODE') {
    const offsets: Array<[number, number, number]> = [
      [0, 0, 1.1],
      [-1.15, 0.8, 0.85],
      [1.1, -0.7, 0.95],
      [-0.7, -1.05, 0.8],
    ];
    for (const [tx, tz, sc] of offsets) {
      const trunk = new THREE.Mesh(geos.treeTrunk, mats.wood);
      trunk.scale.setScalar(sc);
      trunk.position.set(tx, 0.72 * sc, tz);
      group.add(trunk);

      const foliage = new THREE.Mesh(geos.treeCone, mats.emeraldEmissive);
      foliage.scale.setScalar(sc);
      foliage.position.set(tx, 0.2 * sc, tz);
      foliage.castShadow = true;
      group.add(foliage);
    }
    // Stacked felled logs
    for (let l = 0; l < 3; l++) {
      const log = new THREE.Mesh(geos.treeTrunk, mats.wood);
      log.rotation.z = Math.PI / 2;
      log.scale.set(0.6, 0.9, 0.6);
      log.position.set(0.6, 0.25 + (l === 2 ? 0.22 : 0), 1.3 + (l === 1 ? 0.35 : 0));
      group.add(log);
    }
  } else {
    // Rich Golden Wheat Farm + Stone Windmill with rotating 4-blade sails
    const terrace = new THREE.Mesh(geos.plinth, mats.wood);
    terrace.scale.set(0.75, 0.45, 0.75);
    terrace.position.y = 0.05;
    group.add(terrace);

    for (let i = -1; i <= 1; i++) {
      const row = new THREE.Mesh(geos.wheatBlock, mats.gold);
      row.scale.set(2.5, 0.62, 0.52);
      row.position.set(-0.2, 0.48, i * 0.88);
      group.add(row);
    }

    const millTower = new THREE.Mesh(geos.turret, mats.stoneWall);
    millTower.scale.set(0.95, 0.95, 0.95);
    millTower.position.set(1.2, 1.2, -0.9);
    millTower.castShadow = true;
    group.add(millTower);

    const millRoof = new THREE.Mesh(geos.turretRoof, mats.roofSlate);
    millRoof.scale.set(0.95, 0.85, 0.95);
    millRoof.position.set(1.2, 2.8, -0.9);
    group.add(millRoof);

    // 4-blade Windmill Rotor
    const rotor = new THREE.Group();
    rotor.name = 'windmillSails';
    rotor.position.set(1.2, 2.2, -0.15);
    for (let b = 0; b < 4; b++) {
      const armGroup = new THREE.Group();
      armGroup.rotation.z = (b * Math.PI) / 2;
      const spar = new THREE.Mesh(geos.spearShaft, mats.wood);
      spar.scale.set(0.7, 0.85, 0.7);
      spar.position.y = 0.72;
      armGroup.add(spar);

      const sail = new THREE.Mesh(geos.knightCape, mats.sailCanvas);
      sail.scale.set(0.85, 1.35, 0.5);
      sail.position.set(0.18, 0.82, 0.04);
      armGroup.add(sail);
      rotor.add(armGroup);
    }
    group.add(rotor);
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
  const wingMat = aspect === 'ice' ? mats.iceWing : mats.fireWing;

  // Armored Draconic Torso
  const body = new THREE.Mesh(geos.dragonBody, bodyMat);
  body.castShadow = true;
  group.add(body);

  // Dorsal Spine Crests
  for (let s = 0; s < 4; s++) {
    const spine = new THREE.Mesh(geos.torchFlame, mats.gold);
    spine.scale.set(0.62, 0.85, 0.62);
    spine.position.set(0, 0.52 - s * 0.05, 0.65 - s * 0.48);
    group.add(spine);
  }

  // Muscular Hind Legs
  for (const sx of [-0.36, 0.36]) {
    const leg = new THREE.Mesh(geos.knightLimb, bodyMat);
    leg.scale.set(1.2, 1.0, 1.2);
    leg.rotation.x = 0.55;
    leg.position.set(sx, -0.35, -0.45);
    group.add(leg);
  }

  // Neck + Horned Dragon Skull + Glowing Eyes
  const neckGroup = new THREE.Group();
  neckGroup.name = 'neckGroup';
  neckGroup.position.set(0, 0.16, 0.98);
  const neck = new THREE.Mesh(geos.dragonNeck, bodyMat);
  neck.position.set(0, 0.28, 0.36);
  neckGroup.add(neck);

  const head = new THREE.Mesh(geos.resourceCrystal, bodyMat);
  head.scale.set(0.38, 0.34, 0.78);
  head.position.set(0, 0.56, 0.95);
  neckGroup.add(head);

  // Twin swept horns
  for (const hx of [-0.22, 0.22]) {
    const horn = new THREE.Mesh(geos.torchFlame, mats.gold);
    horn.rotation.x = -Math.PI * 0.35;
    horn.rotation.z = hx > 0 ? -0.35 : 0.35;
    horn.scale.set(0.55, 1.15, 0.55);
    horn.position.set(hx, 0.78, 0.72);
    neckGroup.add(horn);
  }

  const jawCore = new THREE.Mesh(geos.torchFlame, mats.gold);
  jawCore.rotation.x = Math.PI / 2;
  jawCore.scale.set(0.55, 0.82, 0.55);
  jawCore.position.set(0, 0.48, 1.52);
  neckGroup.add(jawCore);
  group.add(neckGroup);

  // 5-Segment Articulated Tail
  let tailParent: THREE.Object3D = group;
  for (let t = 0; t < 5; t++) {
    const segGroup = new THREE.Group();
    segGroup.name = `tail${t}`;
    segGroup.position.set(0, t === 0 ? 0.02 : 0, t === 0 ? -1.05 : -0.64);
    const segMesh = new THREE.Mesh(geos.dragonTailSeg, bodyMat);
    const sc = 1 - t * 0.16;
    segMesh.scale.set(sc, sc, sc);
    segMesh.position.set(0, 0, -0.34);
    segGroup.add(segMesh);
    tailParent.add(segGroup);
    tailParent = segGroup;
  }

  // Articulated 2-Joint Wings with Textured Veined Wing Membrane
  const leftInner = new THREE.Group();
  leftInner.name = 'leftWingInner';
  leftInner.position.set(0.3, 0.22, 0.18);
  leftInner.add(new THREE.Mesh(geos.dragonWingInner, wingMat));
  const leftOuter = new THREE.Group();
  leftOuter.name = 'leftWingOuter';
  leftOuter.position.set(1.5, 0.04, 0);
  leftOuter.add(new THREE.Mesh(geos.dragonWingOuter, wingMat));
  leftInner.add(leftOuter);
  group.add(leftInner);

  const rightInner = new THREE.Group();
  rightInner.name = 'rightWingInner';
  rightInner.scale.x = -1;
  rightInner.position.set(-0.3, 0.22, 0.18);
  rightInner.add(new THREE.Mesh(geos.dragonWingInner, wingMat));
  const rightOuter = new THREE.Group();
  rightOuter.name = 'rightWingOuter';
  rightOuter.position.set(1.5, 0.04, 0);
  rightOuter.add(new THREE.Mesh(geos.dragonWingOuter, wingMat));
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

  const neck = dragon.getObjectByName('neckGroup');
  if (neck) {
    neck.rotation.x = Math.sin(phase * 0.5) * 0.08;
  }
  for (let t = 0; t < 5; t++) {
    const seg = dragon.getObjectByName(`tail${t}`);
    if (seg) {
      seg.rotation.y = Math.sin(phase * 0.65 - t * 0.72) * (0.14 + t * 0.045);
      seg.rotation.x = Math.cos(phase * 0.5 - t * 0.55) * 0.06;
    }
  }
}

/**
 * Multi-part articulated warrior with sculpted cuirass, shoulder pauldrons,
 * visored knight helmet with crest plume, flowing cape, heraldic kite shield,
 * spear/broadsword, and articulated swinging legs & arms.
 */
function buildArticulatedWarrior(
  geos: SharedRealmGeometries,
  mats: RealmMaterials,
  factionMat: THREE.MeshStandardMaterial,
  opts: { isCaptain?: boolean; mounted?: boolean; name: string }
): THREE.Group {
  const actor = new THREE.Group();
  actor.name = opts.name;

  const torso = new THREE.Group();
  torso.position.y = opts.mounted ? 0.36 : 0.78;
  actor.add(torso);

  // Sculpted armor cuirass + waist belt
  const chest = new THREE.Mesh(geos.knightTorso, opts.isCaptain ? mats.gold : mats.steelArmor);
  chest.castShadow = true;
  torso.add(chest);

  const tabard = new THREE.Mesh(geos.knightCape, factionMat);
  tabard.scale.set(0.85, 0.6, 1.4);
  tabard.position.set(0, -0.18, 0.16);
  torso.add(tabard);

  // Flowing Shoulder Cape
  const capePivot = new THREE.Group();
  capePivot.name = 'capePivot';
  capePivot.position.set(0, 0.3, -0.2);
  const cape = new THREE.Mesh(geos.knightCape, factionMat);
  cape.position.set(0, -0.34, -0.04);
  cape.rotation.x = 0.18;
  capePivot.add(cape);
  torso.add(capePivot);

  // Shoulder Pauldrons
  for (const sx of [-0.3, 0.3]) {
    const pauldron = new THREE.Mesh(geos.knightHead, opts.isCaptain ? mats.gold : mats.steelArmor);
    pauldron.scale.set(0.75, 0.6, 0.75);
    pauldron.position.set(sx, 0.26, 0);
    torso.add(pauldron);
  }

  // Visored Helmet + Crest Plume
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.54, 0);
  const helmet = new THREE.Mesh(geos.knightHead, opts.isCaptain ? mats.gold : mats.steelArmor);
  headGroup.add(helmet);

  const visor = new THREE.Mesh(geos.merlonBox, mats.stoneDark);
  visor.scale.set(0.55, 0.25, 0.35);
  visor.position.set(0, -0.02, 0.14);
  headGroup.add(visor);

  if (opts.isCaptain) {
    const plume = new THREE.Mesh(geos.knightCape, factionMat);
    plume.scale.set(0.24, 0.45, 2.2);
    plume.position.set(0, 0.24, -0.06);
    headGroup.add(plume);
  }
  torso.add(headGroup);

  // Left Arm + Beveled Kite Shield
  const armL = new THREE.Group();
  armL.name = 'armL';
  armL.position.set(-0.32, 0.22, 0);
  const armLMesh = new THREE.Mesh(geos.knightLimb, mats.steelArmor);
  armLMesh.position.set(0, -0.18, 0.08);
  armLMesh.rotation.x = -0.35;
  armL.add(armLMesh);

  const shield = new THREE.Mesh(geos.knightShield, factionMat);
  shield.position.set(-0.1, -0.18, 0.22);
  shield.rotation.y = -0.35;
  armL.add(shield);
  torso.add(armL);

  // Right Arm + Spear / Lance
  const armR = new THREE.Group();
  armR.name = 'armR';
  armR.position.set(0.32, 0.22, 0);
  const armRMesh = new THREE.Mesh(geos.knightLimb, mats.steelArmor);
  armRMesh.position.set(0, -0.18, 0.1);
  armRMesh.rotation.x = -0.5;
  armR.add(armRMesh);

  const spear = new THREE.Mesh(geos.spearShaft, opts.isCaptain ? mats.gold : mats.bronze);
  spear.scale.set(1, opts.isCaptain ? 1.25 : 1.0, 1);
  spear.position.set(0.05, 0.18, 0.24);
  spear.rotation.x = 0.28;
  armR.add(spear);

  if (opts.isCaptain) {
    const pennant = new THREE.Mesh(geos.flagBanner, factionMat);
    pennant.name = 'marchBanner';
    pennant.scale.set(0.55, 0.55, 0.55);
    pennant.position.set(0.05, 0.92, 0.45);
    pennant.rotation.y = -Math.PI / 2;
    armR.add(pennant);
  }
  torso.add(armR);

  // Articulated Left & Right Legs (for foot soldiers)
  if (!opts.mounted) {
    for (const [legName, lx] of [
      ['legL', -0.14],
      ['legR', 0.14],
    ] as const) {
      const leg = new THREE.Group();
      leg.name = legName;
      leg.position.set(lx, 0.45, 0);
      const legMesh = new THREE.Mesh(geos.knightLimb, mats.stoneDark);
      legMesh.scale.set(1.05, 1.05, 1.05);
      legMesh.position.y = -0.22;
      leg.add(legMesh);
      actor.add(leg);
    }
  }

  return actor;
}

/**
 * Multi-part articulated Warhorse with barrel chest, faction caparison cloth,
 * arched neck, sculpted equine head/ears, tail, and 4 articulated galloping legs.
 */
function buildArticulatedHorse(
  geos: SharedRealmGeometries,
  mats: RealmMaterials,
  coatMat: THREE.MeshStandardMaterial,
  bardingMat: THREE.MeshStandardMaterial | null,
  name: string
): THREE.Group {
  const horse = new THREE.Group();
  horse.name = name;

  const body = new THREE.Mesh(geos.horseBody, coatMat);
  body.position.set(0, 0.72, 0);
  body.castShadow = true;
  horse.add(body);

  if (bardingMat) {
    const caparison = new THREE.Mesh(geos.knightCape, bardingMat);
    caparison.rotation.x = Math.PI / 2;
    caparison.scale.set(1.65, 1.2, 1.6);
    caparison.position.set(0, 0.76, -0.02);
    horse.add(caparison);
  }

  // Arched Neck + Head + Mane
  const neckPivot = new THREE.Group();
  neckPivot.name = 'horseNeck';
  neckPivot.position.set(0, 0.85, 0.48);

  const neck = new THREE.Mesh(geos.horseNeck, coatMat);
  neck.rotation.x = 0.48;
  neck.position.set(0, 0.24, 0.14);
  neckPivot.add(neck);

  const head = new THREE.Mesh(geos.horseHead, coatMat);
  head.rotation.x = 0.35;
  head.position.set(0, 0.46, 0.36);
  neckPivot.add(head);

  for (const ex of [-0.08, 0.08]) {
    const ear = new THREE.Mesh(geos.torchFlame, coatMat);
    ear.scale.set(0.35, 0.35, 0.35);
    ear.position.set(ex, 0.62, 0.26);
    neckPivot.add(ear);
  }
  horse.add(neckPivot);

  // Flowing Tail
  const tailPivot = new THREE.Group();
  tailPivot.name = 'horseTail';
  tailPivot.position.set(0, 0.78, -0.62);
  const tail = new THREE.Mesh(geos.knightCape, mats.stoneDark);
  tail.scale.set(0.35, 0.72, 1.2);
  tail.rotation.x = 0.45;
  tail.position.set(0, -0.22, -0.12);
  tailPivot.add(tail);
  horse.add(tailPivot);

  // 4 Articulated Legs
  const legs: Array<[string, number, number]> = [
    ['legFL', -0.18, 0.38],
    ['legFR', 0.18, 0.38],
    ['legBL', -0.18, -0.42],
    ['legBR', 0.18, -0.42],
  ];
  for (const [lname, lx, lz] of legs) {
    const leg = new THREE.Group();
    leg.name = lname;
    leg.position.set(lx, 0.56, lz);
    const limb = new THREE.Mesh(geos.knightLimb, coatMat);
    limb.scale.set(0.82, 1.15, 0.82);
    limb.position.y = -0.24;
    leg.add(limb);
    horse.add(leg);
  }

  return horse;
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
    // Covered Merchant Wagon with Spoked Wheels + Articulated Draught Horse
    const bed = new THREE.Mesh(geos.wheatBlock, mats.wood);
    bed.scale.set(1.45, 0.48, 2.25);
    bed.position.set(0, 0.58, -0.42);
    bed.castShadow = true;
    group.add(bed);

    const cover = new THREE.Mesh(geos.turret, mats.sailCanvas);
    cover.rotation.x = Math.PI / 2;
    cover.scale.set(1.08, 0.72, 1.05);
    cover.position.set(0, 1.22, -0.42);
    group.add(cover);

    const wheelCoords: Array<[number, number]> = [
      [-0.78, 0.28],
      [0.78, 0.28],
      [-0.78, -1.12],
      [0.78, -1.12],
    ];
    wheelCoords.forEach(([wx, wz], idx) => {
      const wheel = new THREE.Mesh(geos.wheelSpoked, mats.bronze);
      wheel.name = `wheel${idx}`;
      wheel.position.set(wx, 0.38, wz);
      group.add(wheel);
    });

    const horse = buildArticulatedHorse(geos, mats, mats.horseBrown, mat, 'leadHorse');
    horse.position.set(0, 0, 1.38);
    group.add(horse);
  } else {
    // Mounted Knight Commander in Vanguard
    const commanderGroup = new THREE.Group();
    commanderGroup.name = 'soldier0';
    commanderGroup.position.set(0, 0, 1.15);

    const steed = buildArticulatedHorse(geos, mats, mats.horseWhite, mat, 'commanderHorse');
    commanderGroup.add(steed);

    const captain = buildArticulatedWarrior(geos, mats, mat, {
      isCaptain: true,
      mounted: true,
      name: 'captainRider',
    });
    captain.position.set(0, 0.7, 0);
    commanderGroup.add(captain);
    group.add(commanderGroup);

    // Articulated Infantry Escorts
    const escorts: Array<[number, number]> = [
      [-0.88, -0.35],
      [0.88, -0.35],
      [0, -1.18],
    ];
    escorts.forEach(([kx, kz], idx) => {
      const soldier = buildArticulatedWarrior(geos, mats, mat, {
        isCaptain: false,
        mounted: false,
        name: `soldier${idx + 1}`,
      });
      soldier.position.set(kx, 0, kz);
      group.add(soldier);
    });
  }

  let wyrm: THREE.Group | null = null;
  if (hasDragon) {
    wyrm = createDragonModel(geos, mats, dragonAspect, 0.9);
    wyrm.position.set(0, 4.6, 0);
    group.add(wyrm);
  }

  return { group, wyrm };
}

function animateHorseGait(horse: THREE.Object3D, phase: number): void {
  const fl = horse.getObjectByName('legFL');
  const fr = horse.getObjectByName('legFR');
  const bl = horse.getObjectByName('legBL');
  const br = horse.getObjectByName('legBR');
  if (fl) fl.rotation.x = Math.sin(phase) * 0.52;
  if (fr) fr.rotation.x = Math.sin(phase + 0.55) * 0.52;
  if (bl) bl.rotation.x = Math.sin(phase + Math.PI) * 0.52;
  if (br) br.rotation.x = Math.sin(phase + Math.PI + 0.55) * 0.52;

  const neck = horse.getObjectByName('horseNeck');
  if (neck) neck.rotation.x = Math.sin(phase) * 0.1;

  const tail = horse.getObjectByName('horseTail');
  if (tail) tail.rotation.y = Math.sin(phase * 0.7) * 0.28;
}

export function animateMarchItem(marchGroup: THREE.Group, elapsedSec: number, seed: number): void {
  const horse = marchGroup.getObjectByName('leadHorse');
  if (horse) {
    const phase = elapsedSec * 9.5 + seed;
    horse.position.y = Math.abs(Math.sin(phase)) * 0.08;
    animateHorseGait(horse, phase);
    for (let w = 0; w < 4; w++) {
      const wheel = marchGroup.getObjectByName(`wheel${w}`);
      if (wheel) wheel.rotation.x = elapsedSec * 8.5;
    }
    return;
  }

  // Vanguard cavalry rider + galloping warhorse
  const vanguard = marchGroup.getObjectByName('soldier0');
  if (vanguard) {
    const cavPhase = elapsedSec * 10.5 + seed;
    vanguard.position.y = Math.abs(Math.sin(cavPhase)) * 0.1;
    const steed = vanguard.getObjectByName('commanderHorse');
    if (steed) animateHorseGait(steed, cavPhase);
    const cape = vanguard.getObjectByName('capePivot');
    if (cape) cape.rotation.x = 0.28 + Math.sin(elapsedSec * 9 + seed) * 0.22;
  }

  // Foot soldiers with genuine alternating leg/arm march cycle & cape billow
  for (let s = 1; s < 4; s++) {
    const unit = marchGroup.getObjectByName(`soldier${s}`);
    if (!unit) continue;
    const phase = elapsedSec * 8.8 + s * 1.15 + seed;
    const stride = Math.sin(phase);
    unit.position.y = Math.abs(stride) * 0.08;

    const legL = unit.getObjectByName('legL');
    const legR = unit.getObjectByName('legR');
    const armL = unit.getObjectByName('armL');
    const armR = unit.getObjectByName('armR');
    const cape = unit.getObjectByName('capePivot');

    if (legL) legL.rotation.x = stride * 0.55;
    if (legR) legR.rotation.x = -stride * 0.55;
    if (armL) armL.rotation.x = -stride * 0.32;
    if (armR) armR.rotation.x = stride * 0.38;
    if (cape) cape.rotation.x = 0.2 + Math.sin(phase * 1.3) * 0.18;
  }

  const banner = marchGroup.getObjectByName('marchBanner');
  if (banner) {
    banner.rotation.y = -Math.PI / 2 + Math.sin(elapsedSec * 6.5 + seed) * 0.28;
  }
}
