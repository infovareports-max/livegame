import * as THREE from 'three';
import { HERO_CONFIGS, HeroId, HeroRarity } from '../../shared/gameTypes';

export type HeroWeaponKind = 'sword' | 'greatsword' | 'bow' | 'spear' | 'staff' | 'dualblades';
export type HeroHeadgearKind = 'crown' | 'diadem' | 'valkyrie' | 'helm' | 'hood' | 'horned';

export interface HeroVisualStyle {
  armorHex: number;
  trimHex: number;
  clothHex: number;
  skinHex: number;
  hairHex: number;
  glowHex: number;
  weapon: HeroWeaponKind;
  headgear: HeroHeadgearKind;
  hasWings?: boolean;
}

const HERO_STYLES: Record<HeroId, HeroVisualStyle> = {
  aldric: {
    armorHex: 0x5d6776,
    trimHex: 0xd4af37,
    clothHex: 0x223859,
    skinHex: 0xdfb89c,
    hairHex: 0x3b2c23,
    glowHex: 0x38bdf8,
    weapon: 'sword',
    headgear: 'helm',
  },
  cael: {
    armorHex: 0x252d3a,
    trimHex: 0x94a3b8,
    clothHex: 0x1e3a4c,
    skinHex: 0xe3bfa4,
    hairHex: 0x1a1c22,
    glowHex: 0x38bdf8,
    weapon: 'bow',
    headgear: 'hood',
  },
  seraphina: {
    armorHex: 0x8b212a,
    trimHex: 0xf5c85c,
    clothHex: 0xc81e32,
    skinHex: 0xefd0b8,
    hairHex: 0xb8292f,
    glowHex: 0xf59e0b,
    weapon: 'spear',
    headgear: 'diadem',
  },
  rozen: {
    armorHex: 0x2f254f,
    trimHex: 0xe0b4ff,
    clothHex: 0x5c2e8a,
    skinHex: 0xf3d7c6,
    hairHex: 0xd6e6ff,
    glowHex: 0xc084fc,
    weapon: 'staff',
    headgear: 'diadem',
  },
  evelyn: {
    armorHex: 0x21486b,
    trimHex: 0xdbeafe,
    clothHex: 0x1e6091,
    skinHex: 0xf4dac9,
    hairHex: 0xe8eef8,
    glowHex: 0x7dd3fc,
    weapon: 'dualblades',
    headgear: 'diadem',
  },
  lyra: {
    armorHex: 0xd6b057,
    trimHex: 0xfff0b3,
    clothHex: 0x991b2b,
    skinHex: 0xf2d1bb,
    hairHex: 0xf4ca64,
    glowHex: 0xfbbf24,
    weapon: 'spear',
    headgear: 'valkyrie',
    hasWings: true,
  },
  blackPrince: {
    armorHex: 0x191d26,
    trimHex: 0xd4af37,
    clothHex: 0x450a14,
    skinHex: 0xd9b399,
    hairHex: 0x111217,
    glowHex: 0xf59e0b,
    weapon: 'greatsword',
    headgear: 'crown',
  },
  lionheart: {
    armorHex: 0xc8cdd6,
    trimHex: 0xf0cf65,
    clothHex: 0x1d4ed8,
    skinHex: 0xe1baa0,
    hairHex: 0x9c6e37,
    glowHex: 0xfbbf24,
    weapon: 'greatsword',
    headgear: 'crown',
  },
  beastQueen: {
    armorHex: 0x264440,
    trimHex: 0x99f6e4,
    clothHex: 0x155e63,
    skinHex: 0xeed0ba,
    hairHex: 0x4b2a22,
    glowHex: 0x5eead4,
    weapon: 'bow',
    headgear: 'diadem',
  },
  immortal: {
    armorHex: 0x1e5245,
    trimHex: 0xf0cf65,
    clothHex: 0x7f1d1d,
    skinHex: 0xe3be9f,
    hairHex: 0x181a1f,
    glowHex: 0x34d399,
    weapon: 'spear',
    headgear: 'horned',
  },
  ignis: {
    armorHex: 0x3b1718,
    trimHex: 0xf97316,
    clothHex: 0x7c1d18,
    skinHex: 0xd9b092,
    hairHex: 0xff6b2c,
    glowHex: 0xf97316,
    weapon: 'staff',
    headgear: 'crown',
  },
};

export function getRarityGlowHex(rarity: HeroRarity): number {
  if (rarity === 'Legendary') return 0xf59e0b;
  if (rarity === 'Epic') return 0xc084fc;
  return 0x38bdf8;
}

export interface HeroRigHandle {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  capePivot: THREE.Group;
  hairPivot: THREE.Group | null;
  wingsPivot: THREE.Group | null;
  auraRing: THREE.Mesh;
  skillBurstRing: THREE.Mesh;
  weaponGlowMat: THREE.MeshStandardMaterial;
  disposables: Array<{ dispose: () => void }>;
}

function buildWeaponMesh(
  kind: HeroWeaponKind,
  trimMat: THREE.Material,
  bladeMat: THREE.Material,
  glowMat: THREE.MeshStandardMaterial,
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const g = new THREE.Group();

  if (kind === 'sword' || kind === 'greatsword' || kind === 'dualblades') {
    const scaleLen = kind === 'greatsword' ? 1.38 : kind === 'dualblades' ? 0.85 : 1.05;
    const hiltGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.24, 10);
    const guardGeo = new THREE.BoxGeometry(0.28, 0.05, 0.08);
    const bladeGeo = new THREE.ConeGeometry(0.065, scaleLen, 4);
    bladeGeo.scale(1, 1, 0.32);
    disposables.push(hiltGeo, guardGeo, bladeGeo);

    const hilt = new THREE.Mesh(hiltGeo, trimMat);
    hilt.position.y = 0.08;
    const guard = new THREE.Mesh(guardGeo, trimMat);
    guard.position.y = 0.2;
    const blade = new THREE.Mesh(bladeGeo, bladeMat);
    blade.position.y = 0.2 + scaleLen * 0.5;
    blade.castShadow = true;

    const edgeGeo = new THREE.BoxGeometry(0.025, scaleLen * 0.72, 0.025);
    disposables.push(edgeGeo);
    const edge = new THREE.Mesh(edgeGeo, glowMat);
    edge.position.y = 0.2 + scaleLen * 0.42;

    g.add(hilt, guard, blade, edge);
    g.rotation.x = Math.PI * 0.38;
    return g;
  }

  if (kind === 'spear') {
    const shaftGeo = new THREE.CylinderGeometry(0.024, 0.026, 2.05, 10);
    const collarGeo = new THREE.CylinderGeometry(0.05, 0.035, 0.14, 10);
    const tipGeo = new THREE.ConeGeometry(0.07, 0.42, 6);
    tipGeo.scale(1, 1, 0.45);
    disposables.push(shaftGeo, collarGeo, tipGeo);

    const shaft = new THREE.Mesh(shaftGeo, trimMat);
    shaft.position.y = 0.55;
    const collar = new THREE.Mesh(collarGeo, glowMat);
    collar.position.y = 1.56;
    const tip = new THREE.Mesh(tipGeo, bladeMat);
    tip.position.y = 1.82;
    shaft.castShadow = true;
    tip.castShadow = true;
    g.add(shaft, collar, tip);
    g.rotation.x = Math.PI * 0.16;
    return g;
  }

  if (kind === 'staff') {
    const shaftGeo = new THREE.CylinderGeometry(0.026, 0.022, 1.85, 10);
    const ringGeo = new THREE.TorusGeometry(0.11, 0.022, 8, 20);
    const orbGeo = new THREE.OctahedronGeometry(0.085, 1);
    disposables.push(shaftGeo, ringGeo, orbGeo);

    const shaft = new THREE.Mesh(shaftGeo, trimMat);
    shaft.position.y = 0.55;
    const ring = new THREE.Mesh(ringGeo, trimMat);
    ring.position.y = 1.58;
    const orb = new THREE.Mesh(orbGeo, glowMat);
    orb.position.y = 1.58;
    g.add(shaft, ring, orb);
    g.rotation.x = Math.PI * 0.12;
    return g;
  }

  // Bow
  const bowGeo = new THREE.TorusGeometry(0.55, 0.024, 8, 24, Math.PI * 1.15);
  const strGeo = new THREE.CylinderGeometry(0.005, 0.005, 1.05, 6);
  const arrowGeo = new THREE.ConeGeometry(0.025, 0.12, 6);
  disposables.push(bowGeo, strGeo, arrowGeo);

  const bow = new THREE.Mesh(bowGeo, trimMat);
  bow.rotation.z = -Math.PI * 0.57;
  const str = new THREE.Mesh(strGeo, glowMat);
  str.position.z = -0.14;
  const arrowTip = new THREE.Mesh(arrowGeo, glowMat);
  arrowTip.rotation.x = Math.PI * 0.5;
  arrowTip.position.set(0, 0, 0.45);
  g.add(bow, str, arrowTip);
  g.rotation.y = Math.PI * 0.08;
  return g;
}

export function buildHeroRig(heroId: HeroId, scale = 1): HeroRigHandle {
  const cfg = HERO_CONFIGS[heroId];
  const style = HERO_STYLES[heroId];
  const isFemale = cfg.gender === 'female';
  const disposables: Array<{ dispose: () => void }> = [];

  const armorMat = new THREE.MeshStandardMaterial({
    color: style.armorHex,
    metalness: 0.72,
    roughness: 0.28,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: style.trimHex,
    metalness: 0.85,
    roughness: 0.22,
  });
  const clothMat = new THREE.MeshStandardMaterial({
    color: style.clothHex,
    metalness: 0.1,
    roughness: 0.78,
    side: THREE.DoubleSide,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: style.skinHex,
    metalness: 0.04,
    roughness: 0.52,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: style.hairHex,
    metalness: 0.18,
    roughness: 0.48,
  });
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.92,
    roughness: 0.14,
  });
  const weaponGlowMat = new THREE.MeshStandardMaterial({
    color: style.glowHex,
    emissive: style.glowHex,
    emissiveIntensity: 1.4,
    roughness: 0.2,
    metalness: 0.3,
  });
  disposables.push(armorMat, trimMat, clothMat, skinMat, hairMat, bladeMat, weaponGlowMat);

  const root = new THREE.Group();
  root.scale.setScalar(scale);

  // Rarity Ground Aura Ring
  const rarityHex = getRarityGlowHex(cfg.rarity);
  const auraGeo = new THREE.RingGeometry(0.68, 0.82, 40);
  auraGeo.rotateX(-Math.PI / 2);
  const auraMat = new THREE.MeshBasicMaterial({
    color: rarityHex,
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
  });
  disposables.push(auraGeo, auraMat);
  const auraRing = new THREE.Mesh(auraGeo, auraMat);
  auraRing.position.y = 0.02;
  root.add(auraRing);

  // Skill Cast Expanding Shockwave Ring
  const burstGeo = new THREE.RingGeometry(0.4, 0.55, 40);
  burstGeo.rotateX(-Math.PI / 2);
  const burstMat = new THREE.MeshBasicMaterial({
    color: style.glowHex,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
  });
  disposables.push(burstGeo, burstMat);
  const skillBurstRing = new THREE.Mesh(burstGeo, burstMat);
  skillBurstRing.position.y = 0.05;
  root.add(skillBurstRing);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Sculpted Legs & Boots (graceful stance for female heroines, broad armored stance for male warriors)
  const legSpread = isFemale ? 0.14 : 0.19;
  const thighGeo = new THREE.CylinderGeometry(
    isFemale ? 0.095 : 0.12,
    isFemale ? 0.074 : 0.1,
    0.5,
    12
  );
  const bootGeo = new THREE.CylinderGeometry(
    isFemale ? 0.075 : 0.105,
    isFemale ? 0.062 : 0.095,
    0.48,
    12
  );
  const kneeGeo = new THREE.SphereGeometry(isFemale ? 0.068 : 0.09, 10, 8);
  disposables.push(thighGeo, bootGeo, kneeGeo);

  for (const side of [-1, 1]) {
    const thigh = new THREE.Mesh(thighGeo, isFemale ? skinMat : armorMat);
    thigh.position.set(side * legSpread, 0.72, 0);
    thigh.rotation.z = side * (isFemale ? 0.04 : 0.05);
    thigh.castShadow = true;

    const knee = new THREE.Mesh(kneeGeo, trimMat);
    knee.position.set(side * (legSpread + 0.01), 0.49, 0.03);

    const boot = new THREE.Mesh(bootGeo, armorMat);
    boot.position.set(side * (legSpread + 0.02), 0.24, 0);
    boot.castShadow = true;

    bodyPivot.add(thigh, knee, boot);
  }

  // Sculpted Torso via LatheGeometry for genuine heroic / graceful female silhouette
  const torsoProfile = isFemale
    ? [
        new THREE.Vector2(0.01, 0.0),
        new THREE.Vector2(0.24, 0.02), // hip flare
        new THREE.Vector2(0.16, 0.22), // slender waist
        new THREE.Vector2(0.23, 0.46), // sculpted bust/cuirass
        new THREE.Vector2(0.19, 0.62), // collarbone
        new THREE.Vector2(0.08, 0.68), // neck base
      ]
    : [
        new THREE.Vector2(0.01, 0.0),
        new THREE.Vector2(0.24, 0.02),
        new THREE.Vector2(0.23, 0.22),
        new THREE.Vector2(0.32, 0.5),
        new THREE.Vector2(0.26, 0.65),
        new THREE.Vector2(0.1, 0.71),
      ];
  const torsoGeo = new THREE.LatheGeometry(torsoProfile, 18);
  torsoGeo.scale(1, 1, isFemale ? 0.78 : 0.75);
  disposables.push(torsoGeo);
  const torsoMesh = new THREE.Mesh(torsoGeo, armorMat);
  torsoMesh.position.y = 0.92;
  torsoMesh.castShadow = true;
  bodyPivot.add(torsoMesh);

  // Ornamental Belt + High-Slit Battle Fauld / Skirt for female heroines or Tassets for males
  const beltGeo = new THREE.CylinderGeometry(
    isFemale ? 0.175 : 0.245,
    isFemale ? 0.21 : 0.255,
    0.1,
    16
  );
  beltGeo.scale(1, 1, 0.8);
  disposables.push(beltGeo);
  const belt = new THREE.Mesh(beltGeo, trimMat);
  belt.position.y = 1.09;
  bodyPivot.add(belt);

  if (isFemale) {
    // Graceful open-front armored battle skirt wrapping sides & back
    const skirtGeo = new THREE.CylinderGeometry(0.22, 0.4, 0.48, 18, 1, true, Math.PI * 0.28, Math.PI * 1.44);
    disposables.push(skirtGeo);
    const skirt = new THREE.Mesh(skirtGeo, clothMat);
    skirt.position.y = 0.82;
    skirt.castShadow = true;
    bodyPivot.add(skirt);

    const gemGeo = new THREE.OctahedronGeometry(0.05, 0);
    disposables.push(gemGeo);
    const gem = new THREE.Mesh(gemGeo, weaponGlowMat);
    gem.position.set(0, 1.38, 0.19);
    bodyPivot.add(gem);
  } else {
    const tassetGeo = new THREE.BoxGeometry(0.2, 0.32, 0.06);
    disposables.push(tassetGeo);
    for (const side of [-1, 1]) {
      const tasset = new THREE.Mesh(tassetGeo, trimMat);
      tasset.position.set(side * 0.21, 0.89, 0.14);
      tasset.rotation.z = side * 0.12;
      bodyPivot.add(tasset);
    }
  }

  // Pauldrons (Shoulder Armor)
  const pauldronGeo = new THREE.SphereGeometry(isFemale ? 0.12 : 0.165, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.65);
  disposables.push(pauldronGeo);
  for (const side of [-1, 1]) {
    const p = new THREE.Mesh(pauldronGeo, trimMat);
    p.position.set(side * (isFemale ? 0.26 : 0.35), isFemale ? 1.51 : 1.56, 0);
    p.rotation.z = -side * 0.32;
    p.castShadow = true;
    bodyPivot.add(p);
  }

  // Flowing Cape
  const capePivot = new THREE.Group();
  capePivot.position.set(0, 1.52, -0.14);
  const capeGeo = new THREE.PlaneGeometry(isFemale ? 0.62 : 0.78, 1.28, 6, 8);
  const posAttr = capeGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const y = posAttr.getY(i);
    const t = 0.5 - y / 1.28; // 0 top .. 1 bottom
    posAttr.setX(i, posAttr.getX(i) * (0.68 + t * 0.58));
    posAttr.setZ(i, -t * 0.24 - Math.sin(t * Math.PI) * 0.06);
  }
  capeGeo.computeVertexNormals();
  disposables.push(capeGeo);
  const capeMesh = new THREE.Mesh(capeGeo, clothMat);
  capeMesh.position.y = -0.62;
  capeMesh.castShadow = true;
  capePivot.add(capeMesh);
  bodyPivot.add(capePivot);

  // Optional Valkyrie Wings (Lyra)
  let wingsPivot: THREE.Group | null = null;
  if (style.hasWings) {
    wingsPivot = new THREE.Group();
    wingsPivot.position.set(0, 1.44, -0.18);
    const wingGeo = new THREE.ConeGeometry(0.18, 0.95, 4);
    wingGeo.scale(1.6, 1, 0.14);
    disposables.push(wingGeo);
    for (const side of [-1, 1]) {
      const upper = new THREE.Mesh(wingGeo, trimMat);
      upper.position.set(side * 0.42, 0.25, -0.08);
      upper.rotation.z = -side * 0.95;
      upper.rotation.y = side * 0.25;
      const lower = new THREE.Mesh(wingGeo, weaponGlowMat);
      lower.scale.setScalar(0.74);
      lower.position.set(side * 0.34, -0.02, -0.1);
      lower.rotation.z = -side * 1.3;
      wingsPivot.add(upper, lower);
    }
    bodyPivot.add(wingsPivot);
  }

  // Head + Stylized Hair + Headgear
  const headGroup = new THREE.Group();
  headGroup.position.set(0, isFemale ? 1.66 : 1.72, 0);
  bodyPivot.add(headGroup);

  const neckGeo = new THREE.CylinderGeometry(0.062, 0.075, 0.16, 10);
  const headGeo = new THREE.SphereGeometry(isFemale ? 0.145 : 0.16, 16, 14);
  headGeo.scale(0.92, 1.06, 0.95);
  disposables.push(neckGeo, headGeo);

  const neck = new THREE.Mesh(neckGeo, skinMat);
  neck.position.y = -0.04;
  const headMesh = new THREE.Mesh(headGeo, skinMat);
  headMesh.position.y = 0.08;
  headMesh.castShadow = true;
  headGroup.add(neck, headMesh);

  // Glowing Eyes
  const eyeGeo = new THREE.SphereGeometry(0.017, 6, 6);
  disposables.push(eyeGeo);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, weaponGlowMat);
    eye.position.set(side * 0.052, 0.095, 0.128);
    headGroup.add(eye);
  }

  // Hair Crown + Flowing Locks for Female Heroines / Styled Hair for Males
  let hairPivot: THREE.Group | null = null;
  const hairCapGeo = new THREE.SphereGeometry(isFemale ? 0.156 : 0.168, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.58);
  disposables.push(hairCapGeo);
  const hairCap = new THREE.Mesh(hairCapGeo, hairMat);
  hairCap.position.set(0, 0.09, -0.01);
  hairCap.rotation.x = -0.18;
  headGroup.add(hairCap);

  if (isFemale) {
    hairPivot = new THREE.Group();
    hairPivot.position.set(0, 0.07, -0.12);
    const lockGeo = new THREE.ConeGeometry(0.13, 0.72, 10);
    lockGeo.scale(1.2, 1, 0.45);
    const sideLockGeo = new THREE.ConeGeometry(0.05, 0.42, 8);
    disposables.push(lockGeo, sideLockGeo);

    const backHair = new THREE.Mesh(lockGeo, hairMat);
    backHair.position.set(0, -0.26, -0.02);
    backHair.rotation.x = 0.2;
    hairPivot.add(backHair);

    for (const side of [-1, 1]) {
      const sideLock = new THREE.Mesh(sideLockGeo, hairMat);
      sideLock.position.set(side * 0.13, -0.14, 0.12);
      sideLock.rotation.z = side * 0.12;
      hairPivot.add(sideLock);
    }
    headGroup.add(hairPivot);
  }

  // Headgear
  if (style.headgear === 'crown' || style.headgear === 'diadem') {
    const bandGeo = new THREE.TorusGeometry(isFemale ? 0.138 : 0.155, 0.016, 8, 20);
    bandGeo.rotateX(Math.PI / 2);
    const spireGeo = new THREE.ConeGeometry(0.025, 0.11, 5);
    disposables.push(bandGeo, spireGeo);

    const band = new THREE.Mesh(bandGeo, trimMat);
    band.position.y = 0.17;
    headGroup.add(band);

    const spireCount = style.headgear === 'crown' ? 5 : 3;
    for (let i = 0; i < spireCount; i++) {
      const ang = ((i - (spireCount - 1) / 2) * Math.PI) / 6;
      const sp = new THREE.Mesh(spireGeo, i === Math.floor(spireCount / 2) ? weaponGlowMat : trimMat);
      sp.position.set(Math.sin(ang) * 0.13, 0.22, Math.cos(ang) * 0.13);
      headGroup.add(sp);
    }
  } else if (style.headgear === 'valkyrie') {
    const crestGeo = new THREE.ConeGeometry(0.04, 0.22, 4);
    crestGeo.scale(0.4, 1, 1.3);
    disposables.push(crestGeo);
    for (const side of [-1, 1]) {
      const c = new THREE.Mesh(crestGeo, trimMat);
      c.position.set(side * 0.15, 0.2, 0);
      c.rotation.z = -side * 0.55;
      c.rotation.x = -0.35;
      headGroup.add(c);
    }
  } else if (style.headgear === 'helm' || style.headgear === 'horned') {
    const helmGeo = new THREE.SphereGeometry(0.172, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56);
    disposables.push(helmGeo);
    const helm = new THREE.Mesh(helmGeo, trimMat);
    helm.position.y = 0.1;
    headGroup.add(helm);
    if (style.headgear === 'horned') {
      const hornGeo = new THREE.ConeGeometry(0.03, 0.2, 6);
      disposables.push(hornGeo);
      for (const side of [-1, 1]) {
        const horn = new THREE.Mesh(hornGeo, trimMat);
        horn.position.set(side * 0.15, 0.24, 0);
        horn.rotation.z = -side * 0.65;
        headGroup.add(horn);
      }
    }
  } else if (style.headgear === 'hood') {
    const hoodGeo = new THREE.SphereGeometry(0.182, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.72);
    disposables.push(hoodGeo);
    const hood = new THREE.Mesh(hoodGeo, clothMat);
    hood.position.set(0, 0.1, -0.02);
    hood.rotation.x = -0.25;
    headGroup.add(hood);
  }

  // Arms + Signature Weapons
  const upperArmGeo = new THREE.CylinderGeometry(
    isFemale ? 0.048 : 0.068,
    isFemale ? 0.042 : 0.058,
    0.56,
    10
  );
  disposables.push(upperArmGeo);

  const leftArm = new THREE.Group();
  leftArm.position.set(-(isFemale ? 0.26 : 0.34), isFemale ? 1.46 : 1.5, 0);
  const leftMesh = new THREE.Mesh(upperArmGeo, isFemale ? skinMat : armorMat);
  leftMesh.position.y = -0.26;
  leftMesh.castShadow = true;
  leftArm.add(leftMesh);

  if (style.weapon === 'dualblades') {
    const offBlade = buildWeaponMesh('dualblades', trimMat, bladeMat, weaponGlowMat, disposables);
    offBlade.position.set(0, -0.5, 0.06);
    leftArm.add(offBlade);
  } else if (heroId === 'aldric' || heroId === 'lionheart') {
    // Shield on offhand
    const shieldGeo = new THREE.CylinderGeometry(0.32, 0.24, 0.05, 8);
    shieldGeo.rotateX(Math.PI / 2);
    disposables.push(shieldGeo);
    const shield = new THREE.Mesh(shieldGeo, trimMat);
    shield.position.set(-0.08, -0.38, 0.12);
    shield.rotation.y = 0.45;
    leftArm.add(shield);
  }
  bodyPivot.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(isFemale ? 0.26 : 0.34, isFemale ? 1.46 : 1.5, 0);
  const rightMesh = new THREE.Mesh(upperArmGeo, isFemale ? skinMat : armorMat);
  rightMesh.position.y = -0.26;
  rightMesh.castShadow = true;
  rightArm.add(rightMesh);

  const mainWeapon = buildWeaponMesh(style.weapon, trimMat, bladeMat, weaponGlowMat, disposables);
  mainWeapon.position.set(0, -0.5, 0.08);
  rightArm.add(mainWeapon);
  bodyPivot.add(rightArm);

  return {
    root,
    bodyPivot,
    headGroup,
    leftArm,
    rightArm,
    capePivot,
    hairPivot,
    wingsPivot,
    auraRing,
    skillBurstRing,
    weaponGlowMat,
    disposables,
  };
}

export function animateHeroRig(
  rig: HeroRigHandle,
  elapsed: number,
  skillCastProgress = 0, // 0 when idle, 0..1 during cast
  phaseOffset = 0
): void {
  const t = elapsed + phaseOffset;
  const breath = Math.sin(t * 2.2) * 0.025;
  const sway = Math.sin(t * 1.4) * 0.035;

  rig.bodyPivot.position.y = breath;
  rig.bodyPivot.rotation.y = sway;
  rig.headGroup.rotation.y = Math.sin(t * 0.9) * 0.08;
  rig.headGroup.rotation.x = Math.sin(t * 1.8) * 0.03;

  rig.capePivot.rotation.x = 0.14 + Math.sin(t * 2.8) * 0.07 + skillCastProgress * 0.35;
  if (rig.hairPivot) {
    rig.hairPivot.rotation.x = 0.08 + Math.sin(t * 2.5 - 0.6) * 0.06 + skillCastProgress * 0.28;
  }
  if (rig.wingsPivot) {
    const flap = Math.sin(t * 3.1) * 0.08 + Math.sin(skillCastProgress * Math.PI) * 0.25;
    rig.wingsPivot.scale.x = 1 + flap;
  }

  rig.auraRing.rotation.z = t * 0.7;

  if (skillCastProgress > 0 && skillCastProgress < 1) {
    const pulse = Math.sin(skillCastProgress * Math.PI);
    rig.rightArm.rotation.x = -0.35 - pulse * 1.45;
    rig.rightArm.rotation.z = -0.15 - pulse * 0.35;
    rig.leftArm.rotation.x = -0.25 - pulse * 0.7;
    rig.bodyPivot.position.y += pulse * 0.22;
    rig.weaponGlowMat.emissiveIntensity = 1.4 + pulse * 3.0;

    rig.skillBurstRing.scale.setScalar(1 + skillCastProgress * 3.4);
    (rig.skillBurstRing.material as THREE.MeshBasicMaterial).opacity = (1 - skillCastProgress) * 0.85;
  } else {
    rig.rightArm.rotation.x = -0.22 + Math.sin(t * 2.1) * 0.08;
    rig.rightArm.rotation.z = -0.14;
    rig.leftArm.rotation.x = 0.12 - Math.sin(t * 2.1) * 0.08;
    rig.leftArm.rotation.z = 0.14;
    rig.weaponGlowMat.emissiveIntensity = 1.2 + Math.sin(t * 3.5) * 0.35;
    rig.skillBurstRing.scale.setScalar(1);
    (rig.skillBurstRing.material as THREE.MeshBasicMaterial).opacity = 0;
  }
}

export function disposeHeroRig(rig: HeroRigHandle): void {
  for (const d of rig.disposables) {
    d.dispose();
  }
}
