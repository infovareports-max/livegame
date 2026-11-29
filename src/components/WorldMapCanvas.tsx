import {
  Castle,
  ChevronLeft,
  ChevronRight,
  Compass,
  Crown,
  Eye,
  Flag,
  Flame,
  Minus,
  Navigation,
  Plus,
  RotateCcw,
  Shield,
  Shuffle,
  Skull,
  Snowflake,
  Store,
  Swords,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { MapControls } from 'three/examples/jsm/controls/MapControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  ARTWORK_PATHS,
  Empire,
  getBiomeAt,
  getBiomeLabel,
  HeroId,
  MAP_SIZE,
  MapTile,
  MissionType,
  RealmSnapshot,
  THRONE_COORD,
  totalTroops,
  TroopBag,
  VictoryCelebration,
  WorldBoss,
} from '../shared/gameTypes';
import { MarchComposerModal } from './MarchComposerModal';
import { ResilientImage } from './ResilientImage';
import {
  createDetailGroundTextures,
  createDisplacedTerrainGeometry,
  distanceToImperialRoad,
  riverFactorAt,
  terrainHeightAt,
  WATER_LEVEL,
} from './world3d/terrainUtils';
import {
  createNameplateSprite,
  createRealmMaterials,
  createSkyDome,
  createWaterMaterial,
  createWindGrassMaterial,
  detectSoftwareGl,
} from './world3d/threeMaterials';
import {
  animateDragonWings,
  animateMarchItem,
  CastleVisualHandle,
  createCastleGroup,
  createDragonModel,
  createMarchGroup,
  createResourceNodeGroup,
  createSanctuaryGroup,
  createSharedRealmGeometries,
  createThroneGroup,
  createTradeOutpostGroup,
} from './world3d/threeStructures';

// Pre-allocated math helpers outside render loop (zero GC churn)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();
const _ndc = new THREE.Vector2();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

interface WorldMapCanvasProps {
  snapshot: RealmSnapshot;
  playerEmpire: Empire;
  onDispatchMarch: (payload: {
    targetX: number;
    targetY: number;
    missionType: MissionType;
    heroId: HeroId | null;
    attachDragon: boolean;
    troops: TroopBag;
    bossId?: string;
  }) => void;
  onRecallMarch: (marchId: string) => void;
  onCreateRally: (payload: {
    targetX: number;
    targetY: number;
    prepSeconds: number;
    heroId: HeroId | null;
    attachDragon: boolean;
    troops: TroopBag;
  }) => void;
  onOpenBattle: (battleId: string) => void;
  onTeleport: (payload: { mode: 'targeted' | 'random'; targetX?: number; targetY?: number }) => void;
  onActivateShield: (duration: '8h' | '24h', useInventory: boolean) => void;
  onOpenTradeCenter: () => void;
  celebrationTrigger?: VictoryCelebration | null;
}

function makePlainsTile(x: number, y: number): MapTile {
  const biome = getBiomeAt(x, y);
  return {
    x,
    y,
    type: 'PLAINS',
    label: `${getBiomeLabel(biome)} Plains`,
    level: 1,
    ownerEmpireId: null,
    ownerAllianceId: null,
    resourceRemaining: 0,
    garrison: { infantry: 0, cavalry: 0, archers: 0, siege: 0 },
  };
}

export function WorldMapCanvas({
  snapshot,
  playerEmpire,
  onDispatchMarch,
  onRecallMarch,
  onCreateRally,
  onOpenBattle,
  onTeleport,
  onActivateShield,
  onOpenTradeCenter,
  celebrationTrigger,
}: WorldMapCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);

  const snapshotRef = useRef<RealmSnapshot>(snapshot);
  snapshotRef.current = snapshot;
  const playerEmpireRef = useRef<Empire>(playerEmpire);
  playerEmpireRef.current = playerEmpire;

  const [selectedCoord, setSelectedCoord] = useState<{ x: number; y: number }>({
    x: playerEmpire.x,
    y: playerEmpire.y,
  });
  const selectedCoordRef = useRef(selectedCoord);
  selectedCoordRef.current = selectedCoord;

  const [selectedBossId, setSelectedBossId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [shieldMenuOpen, setShieldMenuOpen] = useState(false);
  const [coordJumpOpen, setCoordJumpOpen] = useState(false);
  const [jumpX, setJumpX] = useState(String(THRONE_COORD));
  const [jumpY, setJumpY] = useState(String(THRONE_COORD));
  const [contextLost, setContextLost] = useState(false);

  const [composerState, setComposerState] = useState<{
    mode: 'march' | 'rally';
    mission: MissionType;
    boss?: WorldBoss | null;
  } | null>(null);

  // Camera flight target ref (cleared when reached or user interacts)
  const flyTargetRef = useRef<{ x: number; z: number; distance?: number } | null>(null);
  const cameraZoomAdjustRef = useRef<number>(0);

  const centerOn = useCallback((tx: number, ty: number, select = true) => {
    const cx = Math.max(0, Math.min(MAP_SIZE - 1, Math.round(tx)));
    const cy = Math.max(0, Math.min(MAP_SIZE - 1, Math.round(ty)));
    flyTargetRef.current = { x: cx, z: cy };
    if (select) {
      setSelectedBossId(null);
      setSelectedCoord({ x: cx, y: cy });
    }
  }, []);

  // Sparse tile lookup Map
  const tileLookup = useMemo(() => {
    const map = new Map<string, MapTile>();
    for (const t of snapshot.tiles) {
      map.set(`${t.x},${t.y}`, t);
    }
    return map;
  }, [snapshot.tiles]);

  // Three.js Static Scene Bootstrap + Continuous 3D Loop
  const syncSceneEntitiesRef = useRef<(() => void) | null>(null);
  const spawnVictoryBurstRef = useRef<((x: number, y: number, kind: VictoryCelebration['kind']) => void) | null>(null);
  const lastCelebrationIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!celebrationTrigger || celebrationTrigger.id === lastCelebrationIdRef.current) return;
    lastCelebrationIdRef.current = celebrationTrigger.id;
    const vx = celebrationTrigger.mapX ?? playerEmpireRef.current.x;
    const vz = celebrationTrigger.mapY ?? playerEmpireRef.current.y;
    spawnVictoryBurstRef.current?.(vx, vz, celebrationTrigger.kind);
  }, [celebrationTrigger]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1b2b3d);
    scene.fog = new THREE.FogExp2(0x283a4e, 0.00165);

    const skyDome = createSkyDome();
    scene.add(skyDome.mesh);

    // Studio Environment Map (RoomEnvironment)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 600;
    renderer.setSize(width, height, false);

    const camera = new THREE.PerspectiveCamera(44, width / height, 1.5, 1600);
    const startX = playerEmpireRef.current.x;
    const startZ = playerEmpireRef.current.y;
    const startY = terrainHeightAt(startX, startZ);
    camera.position.set(startX, startY + 56, startZ + 54);

    const controls = new MapControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.screenSpacePanning = false;
    controls.minDistance = 20;
    controls.maxDistance = 260;
    controls.minPolarAngle = Math.PI * 0.14;
    controls.maxPolarAngle = Math.PI * 0.42;
    controls.target.set(startX, startY, startZ);
    controls.update();

    controls.addEventListener('start', () => {
      flyTargetRef.current = null;
    });

    // Warm Golden-Hour Sunlight + Lush Sky/Earth Hemisphere Rig
    const hemiLight = new THREE.HemisphereLight(0xaad0ff, 0x2f4328, 1.08);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffeacc, 2.35);
    keyLight.position.set(THRONE_COORD + 220, 260, THRONE_COORD + 180);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -220;
      keyLight.shadow.camera.right = 220;
      keyLight.shadow.camera.top = 220;
      keyLight.shadow.camera.bottom = -220;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x7cc4ff, 0.72);
    rimLight.position.set(THRONE_COORD - 220, 140, THRONE_COORD - 180);
    scene.add(rimLight);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const geos = createSharedRealmGeometries();
    const mats = createRealmMaterials(isSoftwareGl, maxAniso);
    const shaderTimeUniform = { value: 0 };

    // Outer Horizon Borderlands + 1000x1000 High-Res Displaced Heightfield Terrain
    const outerGroundGeo = new THREE.PlaneGeometry(2800, 2800);
    outerGroundGeo.rotateX(-Math.PI / 2);
    const outerGroundMat = new THREE.MeshStandardMaterial({
      color: 0x1a2824,
      roughness: 0.96,
      metalness: 0.02,
    });
    const outerGround = new THREE.Mesh(outerGroundGeo, outerGroundMat);
    outerGround.position.set(THRONE_COORD, -0.6, THRONE_COORD);
    outerGround.receiveShadow = true;
    scene.add(outerGround);

    const { albedoMap: groundAlbedo, bumpMap: groundBump } = createDetailGroundTextures(maxAniso);
    const realmPlaneGeo = createDisplacedTerrainGeometry(224);
    const realmPlaneMat = new THREE.MeshStandardMaterial({
      map: groundAlbedo,
      bumpMap: groundBump,
      bumpScale: 0.18,
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.04,
    });
    const realmPlane = new THREE.Mesh(realmPlaneGeo, realmPlaneMat);
    realmPlane.position.set(THRONE_COORD - 0.5, 0, THRONE_COORD - 0.5);
    realmPlane.receiveShadow = true;
    realmPlane.layers.enable(1);
    scene.add(realmPlane);

    // Animated Shimmering Rivers Surface Plane
    const waterGeo = new THREE.PlaneGeometry(MAP_SIZE, MAP_SIZE, 96, 96);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = createWaterMaterial(shaderTimeUniform);
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.set(THRONE_COORD - 0.5, WATER_LEVEL, THRONE_COORD - 0.5);
    scene.add(waterMesh);

    // Rugged Natural Mountain Ring Perimeter (Zero boxy walls!)
    const mountainMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.06,
      flatShading: true,
    });
    const mountainCount = 220;
    const mountainInst = new THREE.InstancedMesh(geos.mountainPeak, mountainMat, mountainCount);
    for (let i = 0; i < mountainCount; i++) {
      const ang = (i / mountainCount) * Math.PI * 2;
      const rad = 528 + ((i * 41) % 115);
      const px = THRONE_COORD + Math.cos(ang) * rad;
      const pz = THRONE_COORD + Math.sin(ang) * rad;
      const sc = 0.85 + ((i * 19) % 12) * 0.09;
      const hScale = sc * (0.85 + (i % 4) * 0.25);
      _euler.set(0, ang + i * 0.7, 0);
      _quat.setFromEuler(_euler);
      _scale.set(sc * 1.15, hScale, sc * 1.15);
      _vec3A.set(px, 14.5 * hScale, pz);
      _mat4.compose(_vec3A, _quat, _scale);
      mountainInst.setMatrixAt(i, _mat4);
      const northness = Math.max(0, 1 - pz / 620);
      _color.setRGB(
        0.26 + northness * 0.22,
        0.3 + northness * 0.23,
        0.35 + northness * 0.25
      );
      mountainInst.setColorAt(i, _color);
    }
    mountainInst.instanceMatrix.needsUpdate = true;
    if (mountainInst.instanceColor) mountainInst.instanceColor.needsUpdate = true;
    mountainInst.computeBoundingSphere();
    scene.add(mountainInst);

    // Instanced Multi-Part Biome Trees (Trunk + Tiered Boughs)
    const treeMax = 920;
    const treeTrunkMat = new THREE.MeshStandardMaterial({
      color: 0x5c3c22,
      roughness: 0.9,
      metalness: 0.03,
    });
    const treeCanopyMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.8,
      metalness: 0.02,
    });
    const trunkInst = new THREE.InstancedMesh(geos.treeTrunk, treeTrunkMat, treeMax);
    const canopyInst = new THREE.InstancedMesh(geos.treeCone, treeCanopyMat, treeMax);
    let treePlaced = 0;
    for (let i = 0; i < treeMax * 3 && treePlaced < treeMax; i++) {
      const rx = ((i * 73856093) % 940) + 30;
      const rz = ((i * 19349663) % 940) + 30;
      if (Math.hypot(rx - THRONE_COORD, rz - THRONE_COORD) < 42) continue;
      if (riverFactorAt(rx, rz) > 0.08) continue;
      if (distanceToImperialRoad(rx, rz) < 6.8) continue;

      const hy = terrainHeightAt(rx, rz);
      if (hy < WATER_LEVEL + 0.35) continue;

      const biome = getBiomeAt(rx, rz);
      const sc = 0.8 + ((i * 13) % 9) * 0.075;
      _euler.set(0, (i % 11) * 0.55, 0);
      _quat.setFromEuler(_euler);
      _scale.set(sc, sc, sc);

      _vec3A.set(rx, hy + 0.72 * sc, rz);
      _mat4.compose(_vec3A, _quat, _scale);
      trunkInst.setMatrixAt(treePlaced, _mat4);

      _vec3A.set(rx, hy, rz);
      _mat4.compose(_vec3A, _quat, _scale);
      canopyInst.setMatrixAt(treePlaced, _mat4);

      const tint = ((i * 17) % 10) / 30 - 0.15;
      if (biome === 'frost') {
        _color.setRGB(0.45 + tint * 0.3, 0.7 + tint * 0.2, 0.76 + tint * 0.15);
      } else if (biome === 'ashfire') {
        _color.setRGB(0.36 + tint * 0.2, 0.23 + tint * 0.15, 0.18 + tint * 0.1);
      } else if (biome === 'heartland') {
        _color.setRGB(0.2 + tint * 0.2, 0.44 + tint * 0.25, 0.2 + tint * 0.15);
      } else {
        _color.setRGB(0.14 + tint * 0.15, 0.42 + tint * 0.25, 0.22 + tint * 0.15);
      }
      canopyInst.setColorAt(treePlaced, _color);
      treePlaced++;
    }
    trunkInst.count = treePlaced;
    canopyInst.count = treePlaced;
    trunkInst.instanceMatrix.needsUpdate = true;
    canopyInst.instanceMatrix.needsUpdate = true;
    if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
    trunkInst.computeBoundingSphere();
    canopyInst.computeBoundingSphere();
    scene.add(trunkInst, canopyInst);

    // Instanced Sculpted Field Boulders & Cliff Rocks
    const boulderMax = 420;
    const boulderMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.06,
      flatShading: true,
    });
    const boulderInst = new THREE.InstancedMesh(geos.boulder, boulderMat, boulderMax);
    let boulderPlaced = 0;
    for (let i = 0; i < boulderMax * 3 && boulderPlaced < boulderMax; i++) {
      const rx = ((i * 49979687) % 950) + 25;
      const rz = ((i * 86028121) % 950) + 25;
      if (Math.hypot(rx - THRONE_COORD, rz - THRONE_COORD) < 36) continue;
      if (distanceToImperialRoad(rx, rz) < 6.0) continue;
      const hy = terrainHeightAt(rx, rz);
      const sc = 0.65 + ((i * 29) % 11) * 0.11;
      _euler.set((i % 5) * 0.15, (i % 9) * 0.7, (i % 3) * 0.12);
      _quat.setFromEuler(_euler);
      _scale.set(sc * 1.15, sc * 0.85, sc);
      _vec3A.set(rx, hy + 0.15 * sc, rz);
      _mat4.compose(_vec3A, _quat, _scale);
      boulderInst.setMatrixAt(boulderPlaced, _mat4);

      const biome = getBiomeAt(rx, rz);
      _color.setHex(
        biome === 'frost' ? 0x7c8a99 : biome === 'ashfire' ? 0x3b3030 : 0x5c626b
      );
      boulderInst.setColorAt(boulderPlaced, _color);
      boulderPlaced++;
    }
    boulderInst.count = boulderPlaced;
    boulderInst.instanceMatrix.needsUpdate = true;
    if (boulderInst.instanceColor) boulderInst.instanceColor.needsUpdate = true;
    boulderInst.computeBoundingSphere();
    scene.add(boulderInst);

    // Instanced Wind-Swaying 3D Grass Field (16,000 tufts = 80,000 grass blades in 1 draw call!)
    const grassMax = 16000;
    const grassMat = createWindGrassMaterial(shaderTimeUniform);
    const grassInst = new THREE.InstancedMesh(geos.grassTuft, grassMat, grassMax);
    let grassPlaced = 0;
    for (let i = 0; i < grassMax * 2 && grassPlaced < grassMax; i++) {
      // Deterministic golden-ratio scatter across playable 1 km x 1 km realm
      const u = ((i * 0.61803398875) % 1);
      const v = (((i * 2654435761) >>> 0) / 4294967296);
      const rx = 20 + u * 960;
      const rz = 20 + v * 960;
      if (Math.hypot(rx - THRONE_COORD, rz - THRONE_COORD) < 30) continue;
      if (riverFactorAt(rx, rz) > 0.1) continue;
      if (distanceToImperialRoad(rx, rz) < 5.2) continue;
      const hy = terrainHeightAt(rx, rz);
      if (hy < WATER_LEVEL + 0.25) continue;

      const biome = getBiomeAt(rx, rz);
      // Sparse frost grass only at lower altitudes; sparse ash weeds in ashfire
      if (biome === 'frost' && hy > 2.8) continue;
      if (biome === 'ashfire' && i % 3 !== 0) continue;

      const sc = 0.72 + ((i * 11) % 9) * 0.085;
      _euler.set(0, (i % 13) * 0.48, 0);
      _quat.setFromEuler(_euler);
      _scale.set(sc, sc * (biome === 'ashfire' ? 0.68 : 1.05), sc);
      _vec3A.set(rx, hy - 0.04, rz);
      _mat4.compose(_vec3A, _quat, _scale);
      grassInst.setMatrixAt(grassPlaced, _mat4);

      const shade = 0.85 + ((i * 7) % 5) * 0.08;
      if (biome === 'frost') {
        _color.setRGB(0.35 * shade, 0.52 * shade, 0.44 * shade);
      } else if (biome === 'ashfire') {
        _color.setRGB(0.45 * shade, 0.36 * shade, 0.22 * shade);
      } else if (biome === 'heartland') {
        _color.setRGB(0.42 * shade, 0.64 * shade, 0.24 * shade);
      } else {
        _color.setRGB(0.24 * shade, 0.58 * shade, 0.24 * shade);
      }
      grassInst.setColorAt(grassPlaced, _color);
      grassPlaced++;
    }
    grassInst.count = grassPlaced;
    grassInst.instanceMatrix.needsUpdate = true;
    if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
    grassInst.computeBoundingSphere();
    scene.add(grassInst);

    // Selection Reticle Ring on Ground
    const reticleGeo = new THREE.RingGeometry(3.8, 4.45, 32);
    reticleGeo.rotateX(-Math.PI / 2);
    const reticleMat = new THREE.MeshBasicMaterial({
      color: 0xf0cf65,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const reticleMesh = new THREE.Mesh(reticleGeo, reticleMat);
    reticleMesh.position.set(startX, startY + 0.14, startZ);
    reticleMesh.renderOrder = 8;
    scene.add(reticleMesh);

    // Dynamic Scene Sub-Groups
    const staticStructuresGroup = new THREE.Group();
    const marchesGroup = new THREE.Group();
    const bossesGroup = new THREE.Group();
    const weatherGroup = new THREE.Group();
    const battlesGroup = new THREE.Group();
    const victoryBurstsGroup = new THREE.Group();
    scene.add(
      staticStructuresGroup,
      marchesGroup,
      bossesGroup,
      weatherGroup,
      battlesGroup,
      victoryBurstsGroup
    );

    const clickableMeshes: THREE.Object3D[] = [];
    const castleHandles: CastleVisualHandle[] = [];
    const throneRings: THREE.Mesh[] = [];
    const windmillRotors: THREE.Object3D[] = [];
    const activeWyrms: THREE.Group[] = [];
    const stormRings: THREE.Mesh[] = [];
    const battleClashHandles: Array<{
      ring: THREE.Mesh;
      bladeA: THREE.Mesh;
      bladeB: THREE.Mesh;
      seed: number;
    }> = [];
    const dynamicDisposables: Array<{ dispose: () => void }> = [];
    const victoryBursts: Array<{
      group: THREE.Group;
      ring: THREE.Mesh;
      ringMat: THREE.MeshBasicMaterial;
      sparks: Array<{ mesh: THREE.Mesh; vx: number; vy: number; vz: number }>;
      sparkMat: THREE.MeshBasicMaterial;
      disposables: Array<{ dispose: () => void }>;
      startedAt: number;
    }> = [];
    const marchRenderItems: Array<{
      group: THREE.Group;
      wyrm: THREE.Group | null;
      departedAt: number;
      arrivesAt: number;
      ox: number;
      oz: number;
      tx: number;
      tz: number;
    }> = [];
    const bossVisuals: Array<{
      wyrm: THREE.Group;
      baseX: number;
      baseZ: number;
      ring: THREE.Mesh;
      seed: number;
    }> = [];

    let lastStaticFingerprint = '';
    let lastDynamicFingerprint = '';

    const rebuildStaticStructures = () => {
      const snap = snapshotRef.current;
      const pEmp = playerEmpireRef.current;
      const now = Date.now();
      const fp =
        snap.empires
          .map(
            (e) =>
              `${e.id}:${e.x},${e.y}:${e.buildings.keep.level}:${e.shieldUntil > now ? 1 : 0}:${
                e.dragon.assignedMarchId ? 0 : 1
              }:${e.dragon.aspect}`
          )
          .join('|') +
        '#' +
        snap.tiles
          .filter((t) => t.type !== 'CITADEL')
          .map((t) => `${t.x},${t.y},${t.ownerEmpireId || ''},${t.ownerAllianceId || ''}`)
          .join('|');

      if (fp === lastStaticFingerprint) return;
      lastStaticFingerprint = fp;

      // Clear previous static objects
      while (staticStructuresGroup.children.length > 0) {
        const child = staticStructuresGroup.children[0];
        staticStructuresGroup.remove(child);
      }
      clickableMeshes.length = 0;
      castleHandles.length = 0;
      throneRings.length = 0;
      windmillRotors.length = 0;
      activeWyrms.length = 0;

      const allianceTagMap = new Map<string, string>();
      const allianceColorMap = new Map<string, string>();
      for (const al of snap.alliances) {
        allianceTagMap.set(al.id, al.tag);
        allianceColorMap.set(al.id, al.color);
      }
      const empMap = new Map<string, Empire>();
      for (const e of snap.empires) empMap.set(e.id, e);

      for (const tile of snap.tiles) {
        const groundY = Math.max(WATER_LEVEL + 0.15, terrainHeightAt(tile.x, tile.y));
        if (tile.type === 'IMPERIAL_THRONE') {
          const owner = tile.ownerEmpireId ? empMap.get(tile.ownerEmpireId)?.name ?? null : null;
          const { group, crownRing, hitMesh } = createThroneGroup(
            geos,
            mats,
            owner,
            tile.x,
            tile.y
          );
          group.position.set(tile.x, groundY, tile.y);
          staticStructuresGroup.add(group);
          throneRings.push(crownRing);
          clickableMeshes.push(hitMesh);
        } else if (tile.type === 'SANCTUARY') {
          const col = tile.ownerAllianceId
            ? allianceColorMap.get(tile.ownerAllianceId) || '#D4AF37'
            : '#D4AF37';
          const group = createSanctuaryGroup(geos, mats, tile.label, col, tile.x, tile.y);
          group.position.set(tile.x, groundY, tile.y);
          staticStructuresGroup.add(group);
          group.traverse((obj) => {
            if (obj.layers.isEnabled(1)) clickableMeshes.push(obj);
          });
        } else if (tile.type === 'TRADE_OUTPOST') {
          const group = createTradeOutpostGroup(geos, mats, tile.label, tile.x, tile.y);
          group.position.set(tile.x, groundY, tile.y);
          staticStructuresGroup.add(group);
          group.traverse((obj) => {
            if (obj.layers.isEnabled(1)) clickableMeshes.push(obj);
          });
        } else if (tile.type === 'CITADEL') {
          const owner = tile.ownerEmpireId ? empMap.get(tile.ownerEmpireId) : null;
          if (!owner) continue;
          const handle = createCastleGroup(geos, mats, {
            empireId: owner.id,
            name: owner.name,
            allianceTag: owner.allianceId ? allianceTagMap.get(owner.allianceId) ?? null : null,
            bannerHex: owner.bannerColor,
            keepLevel: owner.buildings.keep.level,
            isMine: owner.id === pEmp.id,
            isAdmin: Boolean(owner.isAdminEmpire),
            shielded: owner.shieldUntil > now,
            hasHomeDragon:
              !owner.dragon.assignedMarchId &&
              (owner.id === pEmp.id || Boolean(owner.isAdminEmpire)),
            dragonAspect: owner.dragon.aspect,
            mapX: tile.x,
            mapY: tile.y,
          });
          handle.group.position.set(tile.x, groundY, tile.y);
          staticStructuresGroup.add(handle.group);
          castleHandles.push(handle);
          clickableMeshes.push(handle.hitMesh);
          if (handle.wyrmGroup) activeWyrms.push(handle.wyrmGroup);
        } else if (
          tile.type === 'FARM_NODE' ||
          tile.type === 'TIMBER_NODE' ||
          tile.type === 'IRON_NODE' ||
          tile.type === 'GOLD_NODE'
        ) {
          const group = createResourceNodeGroup(
            geos,
            mats,
            tile.type,
            tile.level,
            tile.x,
            tile.y,
            tile.label
          );
          group.position.set(tile.x, groundY, tile.y);
          staticStructuresGroup.add(group);
          const rotor = group.getObjectByName('windmillSails');
          if (rotor) windmillRotors.push(rotor);
          group.traverse((obj) => {
            if (obj.layers.isEnabled(1)) clickableMeshes.push(obj);
          });
        }
      }
    };

    const rebuildDynamicActors = () => {
      const snap = snapshotRef.current;
      const pEmp = playerEmpireRef.current;

      const fp =
        snap.marches.map((m) => `${m.id}:${m.departedAt}:${m.arrivesAt}`).join('|') +
        '#' +
        snap.worldBosses.map((b) => `${b.id}:${Math.round(b.hp)}`).join('|') +
        '#' +
        snap.weatherZones.map((w) => `${w.id}:${w.x},${w.y}`).join('|') +
        '#' +
        snap.battles
          .filter((b) => !b.resolved)
          .map((b) => `${b.id}:${b.round}`)
          .join('|');

      if (fp === lastDynamicFingerprint) return;
      lastDynamicFingerprint = fp;

      while (marchesGroup.children.length > 0) marchesGroup.remove(marchesGroup.children[0]);
      while (bossesGroup.children.length > 0) bossesGroup.remove(bossesGroup.children[0]);
      while (weatherGroup.children.length > 0) weatherGroup.remove(weatherGroup.children[0]);
      while (battlesGroup.children.length > 0) battlesGroup.remove(battlesGroup.children[0]);
      while (dynamicDisposables.length > 0) {
        dynamicDisposables.pop()?.dispose();
      }
      marchRenderItems.length = 0;
      bossVisuals.length = 0;
      stormRings.length = 0;
      battleClashHandles.length = 0;

      // Remove old boss proxies from clickableMeshes then re-append active boss proxies
      for (let i = clickableMeshes.length - 1; i >= 0; i--) {
        if (clickableMeshes[i].userData?.kind === 'boss') clickableMeshes.splice(i, 1);
      }

      // 1. Marches & Trade Caravans
      for (const m of snap.marches) {
        const isMine = m.empireId === pEmp.id;
        const isAlly = Boolean(pEmp.allianceId && m.allianceId === pEmp.allianceId);
        const lineHex =
          m.missionType === 'TRADE_CARAVAN'
            ? '#10B981'
            : isMine
              ? '#F0CF65'
              : isAlly
                ? '#10B981'
                : '#DC2626';

        // Terrain-draped path trajectory line
        const points: THREE.Vector3[] = [];
        const steps = 12;
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const px = m.originX + (m.targetX - m.originX) * t;
          const pz = m.originY + (m.targetY - m.originY) * t;
          const py = Math.max(WATER_LEVEL + 0.16, terrainHeightAt(px, pz) + 0.25);
          points.push(new THREE.Vector3(px, py, pz));
        }
        const lineGeo = new THREE.BufferGeometry().setFromPoints(points);
        const lineMat = new THREE.LineBasicMaterial({
          color: new THREE.Color(lineHex),
          transparent: true,
          opacity: isMine ? 0.85 : 0.45,
        });
        dynamicDisposables.push(lineGeo, lineMat);
        const line = new THREE.Line(lineGeo, lineMat);
        marchesGroup.add(line);

        const { group, wyrm } = createMarchGroup(
          geos,
          mats,
          lineHex,
          m.missionType === 'TRADE_CARAVAN',
          m.dragonAttached,
          m.dragonAspect
        );
        const startGroundY = Math.max(WATER_LEVEL + 0.08, terrainHeightAt(m.originX, m.originY));
        const endGroundY = Math.max(WATER_LEVEL + 0.08, terrainHeightAt(m.targetX, m.targetY));
        group.position.set(m.originX, startGroundY, m.originY);
        group.lookAt(m.targetX, endGroundY, m.targetY);
        marchesGroup.add(group);
        marchRenderItems.push({
          group,
          wyrm,
          departedAt: m.departedAt,
          arrivesAt: m.arrivesAt,
          ox: m.originX,
          oz: m.originY,
          tx: m.targetX,
          tz: m.targetY,
        });
      }

      // 2. Roaming 3D World Boss Dragons
      snap.worldBosses.forEach((boss, idx) => {
        const bGroup = new THREE.Group();
        const bossGroundY = Math.max(WATER_LEVEL + 0.1, terrainHeightAt(boss.x, boss.y));
        bGroup.position.set(boss.x, bossGroundY, boss.y);

        const wyrm = createDragonModel(geos, mats, boss.aspect, 2.6);
        wyrm.position.set(0, 6.2, 0);
        bGroup.add(wyrm);

        const auraRing = new THREE.Mesh(
          geos.dragonAuraRing,
          boss.aspect === 'ice' ? mats.iceEmissive : mats.crimsonEmissive
        );
        auraRing.rotation.x = -Math.PI / 2;
        auraRing.scale.setScalar(2.8);
        auraRing.position.y = 0.14;
        bGroup.add(auraRing);

        const pct = Math.max(0, Math.round((boss.hp / boss.maxHp) * 100));
        const sprite = createNameplateSprite(
          `Lv.${boss.level} ${boss.name}`,
          `BOSS HP ${pct}% · ${boss.rewardDiamonds}♦`,
          boss.aspect === 'ice' ? '#38BDF8' : '#F59E0B'
        );
        sprite.scale.set(18, 4.6, 1);
        sprite.position.set(0, 12.2, 0);
        bGroup.add(sprite);
        if (sprite.material.map) dynamicDisposables.push(sprite.material.map);
        dynamicDisposables.push(sprite.material);

        const hitMesh = new THREE.Mesh(geos.hitBoxCastle, mats.hitProxy);
        hitMesh.scale.set(1.45, 1.8, 1.45);
        hitMesh.position.y = 5.5;
        hitMesh.layers.set(1);
        hitMesh.userData = {
          kind: 'boss',
          bossId: boss.id,
          x: Math.round(boss.x),
          y: Math.round(boss.y),
          label: boss.name,
        };
        bGroup.add(hitMesh);
        clickableMeshes.push(hitMesh);

        bossesGroup.add(bGroup);
        bossVisuals.push({
          wyrm,
          baseX: boss.x,
          baseZ: boss.y,
          ring: auraRing,
          seed: idx * 2.1,
        });
      });

      // 3. Dynamic Frost / Ashfire Weather Storm Zones
      for (const wz of snap.weatherZones) {
        const stormMat = new THREE.MeshBasicMaterial({
          color: wz.kind === 'frost_blizzard' ? 0x38bdf8 : 0xf97316,
          transparent: true,
          opacity: 0.22,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const ringGeo = new THREE.RingGeometry(wz.radius * 0.72, wz.radius, 40);
        ringGeo.rotateX(-Math.PI / 2);
        dynamicDisposables.push(ringGeo, stormMat);
        const ring = new THREE.Mesh(ringGeo, stormMat);
        ring.position.set(wz.x, terrainHeightAt(wz.x, wz.y) + 0.65, wz.y);
        weatherGroup.add(ring);
        stormRings.push(ring);
      }

      // 4. Active Battles Clash Rings + Crossed Clash Blades
      snap.battles.forEach((battle, idx) => {
        if (battle.resolved) return;
        const clashGroup = new THREE.Group();
        clashGroup.position.set(battle.x, terrainHeightAt(battle.x, battle.y) + 0.28, battle.y);

        const clashGeo = new THREE.RingGeometry(4.0, 5.2, 28);
        clashGeo.rotateX(-Math.PI / 2);
        dynamicDisposables.push(clashGeo);
        const clashMesh = new THREE.Mesh(clashGeo, mats.crimsonEmissive);
        clashGroup.add(clashMesh);

        const bladeA = new THREE.Mesh(geos.spearShaft, mats.gold);
        bladeA.scale.set(1.6, 2.2, 1.6);
        bladeA.position.set(-0.7, 3.6, 0);
        bladeA.rotation.z = -0.65;
        clashGroup.add(bladeA);

        const bladeB = new THREE.Mesh(geos.spearShaft, mats.fireEmissive);
        bladeB.scale.set(1.6, 2.2, 1.6);
        bladeB.position.set(0.7, 3.6, 0);
        bladeB.rotation.z = 0.65;
        clashGroup.add(bladeB);

        battlesGroup.add(clashGroup);
        battleClashHandles.push({ ring: clashMesh, bladeA, bladeB, seed: idx * 1.4 });
      });
    };

    spawnVictoryBurstRef.current = (vx: number, vz: number, kind: VictoryCelebration['kind']) => {
      const burstGroup = new THREE.Group();
      burstGroup.position.set(vx, terrainHeightAt(vx, vz) + 0.4, vz);

      const accentColor =
        kind === 'boss' ? 0xf97316 : kind === 'quest' ? 0x10b981 : 0xf0cf65;

      const ringGeo = new THREE.RingGeometry(1.2, 2.3, 36);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: accentColor,
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      burstGroup.add(ring);

      const sparkGeo = new THREE.OctahedronGeometry(0.45, 0);
      const sparkMat = new THREE.MeshBasicMaterial({
        color: accentColor,
        transparent: true,
        opacity: 1,
      });

      const sparks: Array<{ mesh: THREE.Mesh; vx: number; vy: number; vz: number }> = [];
      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2;
        const speed = 3.5 + (i % 3) * 1.8;
        const mesh = new THREE.Mesh(sparkGeo, sparkMat);
        mesh.position.set(Math.cos(ang) * 0.8, 1.5, Math.sin(ang) * 0.8);
        burstGroup.add(mesh);
        sparks.push({
          mesh,
          vx: Math.cos(ang) * speed,
          vy: 5.5 + (i % 4) * 1.7,
          vz: Math.sin(ang) * speed,
        });
      }

      victoryBurstsGroup.add(burstGroup);
      victoryBursts.push({
        group: burstGroup,
        ring,
        ringMat,
        sparks,
        sparkMat,
        disposables: [ringGeo, ringMat, sparkGeo, sparkMat],
        startedAt: performance.now(),
      });
    };

    syncSceneEntitiesRef.current = () => {
      rebuildStaticStructures();
      rebuildDynamicActors();
    };
    syncSceneEntitiesRef.current();

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycasting & Tap Detection
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointerDownPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos.x = e.clientX;
      pointerDownPos.y = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      const distMoved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (distMoved > 6) return;

      const rect = renderer.domElement.getBoundingClientRect();
      _ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(_ndc, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);

      if (hits.length > 0) {
        const ud = hits[0].object.userData;
        if (ud?.kind === 'boss') {
          setSelectedBossId(ud.bossId);
          setSelectedCoord({ x: ud.x, y: ud.y });
          setDrawerOpen(true);
          return;
        }
        if (typeof ud?.x === 'number' && typeof ud?.y === 'number') {
          setSelectedBossId(null);
          setSelectedCoord({ x: ud.x, y: ud.y });
          setDrawerOpen(true);
          return;
        }
      }

      // Displaced Terrain Mesh click -> exact hillside/valley coordinate
      const terrainHits = raycaster.intersectObject(realmPlane, false);
      if (terrainHits.length > 0) {
        const pt = terrainHits[0].point;
        const gx = Math.max(0, Math.min(MAP_SIZE - 1, Math.round(pt.x)));
        const gy = Math.max(0, Math.min(MAP_SIZE - 1, Math.round(pt.z)));
        setSelectedBossId(null);
        setSelectedCoord({ x: gx, y: gy });
        setDrawerOpen(true);
        return;
      }

      // Ground plane click fallback
      if (raycaster.ray.intersectPlane(_groundPlane, _vec3A)) {
        const gx = Math.max(0, Math.min(MAP_SIZE - 1, Math.round(_vec3A.x)));
        const gy = Math.max(0, Math.min(MAP_SIZE - 1, Math.round(_vec3A.z)));
        setSelectedBossId(null);
        setSelectedCoord({ x: gx, y: gy });
        setDrawerOpen(true);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // WebGL Context Loss Recovery
    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    // Resize Observer
    const ro = new ResizeObserver(() => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });
    ro.observe(container);

    // Animation Loop + Software WebGL Fence Pacing
    const timer = new THREE.Timer();
    timer.connect(document);
    let frameId = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      timer.update();
      const delta = Math.min(0.1, timer.getDelta());
      const elapsed = timer.getElapsed();
      const now = Date.now();
      shaderTimeUniform.value = elapsed;

      syncSceneEntitiesRef.current?.();

      // Smooth Camera Flight to target
      if (flyTargetRef.current) {
        const ft = flyTargetRef.current;
        const targetY = terrainHeightAt(ft.x, ft.z);
        const dx = ft.x - controls.target.x;
        const dz = ft.z - controls.target.z;
        const nextTx = THREE.MathUtils.damp(controls.target.x, ft.x, 7.5, delta);
        const nextTy = THREE.MathUtils.damp(controls.target.y, targetY, 7.5, delta);
        const nextTz = THREE.MathUtils.damp(controls.target.z, ft.z, 7.5, delta);
        camera.position.x += nextTx - controls.target.x;
        camera.position.y += nextTy - controls.target.y;
        camera.position.z += nextTz - controls.target.z;
        controls.target.set(nextTx, nextTy, nextTz);
        if (Math.hypot(dx, dz) < 0.25) {
          flyTargetRef.current = null;
        }
      }

      // Smooth Zoom Buttons
      if (Math.abs(cameraZoomAdjustRef.current) > 0.05) {
        const zoomStep = cameraZoomAdjustRef.current * Math.min(1, delta * 9);
        cameraZoomAdjustRef.current -= zoomStep;
        _vec3B.subVectors(camera.position, controls.target);
        const curLen = _vec3B.length();
        const nextLen = THREE.MathUtils.clamp(curLen + zoomStep, controls.minDistance, controls.maxDistance);
        _vec3B.setLength(nextLen);
        camera.position.copy(controls.target).add(_vec3B);
      }

      controls.update();

      // Update Selection Reticle grounded on hill elevation
      const sel = selectedCoordRef.current;
      const rx = THREE.MathUtils.damp(reticleMesh.position.x, sel.x, 14, delta);
      const rz = THREE.MathUtils.damp(reticleMesh.position.z, sel.y, 14, delta);
      const ry = Math.max(WATER_LEVEL + 0.14, terrainHeightAt(rx, rz) + 0.18);
      reticleMesh.position.set(rx, ry, rz);
      reticleMesh.rotation.y = elapsed * 0.9;

      // Animate Castle Banners, Peace Shield Rings & Home Dragons
      for (let i = 0; i < castleHandles.length; i++) {
        const ch = castleHandles[i];
        ch.bannerMesh.rotation.y = Math.sin(elapsed * 3.1 + i) * 0.25;
        if (ch.shieldGroup.visible) {
          ch.shieldRingMesh.rotation.z = elapsed * 0.9;
        }
        if (ch.wyrmGroup) {
          const ang = elapsed * 0.85 + i;
          ch.wyrmGroup.position.x = Math.cos(ang) * 2.7;
          ch.wyrmGroup.position.z = Math.sin(ang) * 2.7;
          ch.wyrmGroup.rotation.y = -ang;
          animateDragonWings(ch.wyrmGroup, elapsed + i, 8.2);
        }
      }

      // Spin Farm Windmill Sails
      for (let i = 0; i < windmillRotors.length; i++) {
        windmillRotors[i].rotation.z = elapsed * 1.45 + i;
      }

      // Animate Imperial Throne Crown Ring
      for (const ring of throneRings) {
        ring.rotation.z = elapsed * 0.8;
      }

      // Animate Marches & Caravans grounded to terrain elevation
      for (let i = 0; i < marchRenderItems.length; i++) {
        const m = marchRenderItems[i];
        const dur = Math.max(1000, m.arrivesAt - m.departedAt);
        const p = Math.min(1, Math.max(0, (now - m.departedAt) / dur));
        const mx = m.ox + (m.tx - m.ox) * p;
        const mz = m.oz + (m.tz - m.oz) * p;
        const my = Math.max(WATER_LEVEL + 0.08, terrainHeightAt(mx, mz));
        m.group.position.set(mx, my, mz);
        animateMarchItem(m.group, elapsed, i * 1.3);
        if (m.wyrm) {
          m.wyrm.position.y = 4.6 + Math.sin(elapsed * 4 + i) * 0.35;
          animateDragonWings(m.wyrm, elapsed + i, 9.0);
        }
      }

      // Animate World Boss Dragons
      for (const bv of bossVisuals) {
        const ang = elapsed * 0.55 + bv.seed;
        bv.wyrm.position.x = Math.cos(ang) * 3.5;
        bv.wyrm.position.z = Math.sin(ang) * 3.5;
        bv.wyrm.position.y = 6.2 + Math.sin(elapsed * 2.2 + bv.seed) * 0.6;
        bv.wyrm.rotation.y = -ang;
        bv.ring.rotation.z = elapsed * 0.7;
        animateDragonWings(bv.wyrm, elapsed + bv.seed, 6.2);
      }

      // Animate Weather Storm Rings
      for (let i = 0; i < stormRings.length; i++) {
        stormRings[i].rotation.z = elapsed * (i % 2 === 0 ? 0.35 : -0.35);
      }

      // Animate Active Battle Clashes
      for (const bc of battleClashHandles) {
        const pulse = 1 + Math.sin(elapsed * 5.2 + bc.seed) * 0.14;
        bc.ring.scale.setScalar(pulse);
        bc.bladeA.rotation.z = -0.65 + Math.sin(elapsed * 9.5 + bc.seed) * 0.28;
        bc.bladeB.rotation.z = 0.65 - Math.sin(elapsed * 9.5 + bc.seed) * 0.28;
      }

      // Animate 3D Victory Fireworks / Golden Shockwaves
      const perfNow = performance.now();
      for (let i = victoryBursts.length - 1; i >= 0; i--) {
        const vb = victoryBursts[i];
        const ageSec = (perfNow - vb.startedAt) / 1000;
        const duration = 2.6;
        if (ageSec >= duration) {
          victoryBurstsGroup.remove(vb.group);
          for (const d of vb.disposables) d.dispose();
          victoryBursts.splice(i, 1);
          continue;
        }
        const t = ageSec / duration;
        vb.ring.scale.setScalar(1 + t * 5.5);
        vb.ringMat.opacity = Math.max(0, 1 - t);
        vb.sparkMat.opacity = Math.max(0, 1 - t * 1.1);
        for (const sp of vb.sparks) {
          sp.mesh.position.x += sp.vx * delta;
          sp.mesh.position.y += sp.vy * delta;
          sp.mesh.position.z += sp.vz * delta;
          sp.vy -= 4.8 * delta; // gravity arc
          sp.mesh.rotation.y += delta * 6;
        }
      }

      renderer.render(scene, camera);

      // Update 2D Minimap
      const mini = minimapRef.current;
      if (mini) {
        const mCtx = mini.getContext('2d');
        if (mCtx) {
          const mw = mini.width;
          const mh = mini.height;
          const cell = mw / MAP_SIZE;
          const snap = snapshotRef.current;
          const pEmp = playerEmpireRef.current;

          mCtx.fillStyle = '#090B10';
          mCtx.fillRect(0, 0, mw, mh);

          // Biome Quadrant Hints
          mCtx.fillStyle = 'rgba(56, 189, 248, 0.08)';
          mCtx.fillRect(0, 0, mw * 0.58, mh * 0.42);
          mCtx.fillStyle = 'rgba(245, 158, 11, 0.07)';
          mCtx.fillRect(mw * 0.56, mh * 0.32, mw * 0.44, mh * 0.68);

          const empMap = new Map<string, Empire>();
          for (const e of snap.empires) empMap.set(e.id, e);

          for (const tile of snap.tiles) {
            const mx = tile.x * cell;
            const my = tile.y * cell;
            if (tile.type === 'IMPERIAL_THRONE') {
              mCtx.fillStyle = '#F0CF65';
              mCtx.fillRect(mx - 2.5, my - 2.5, 5, 5);
            } else if (tile.type === 'SANCTUARY') {
              mCtx.fillStyle = '#D4AF37';
              mCtx.fillRect(mx - 1.5, my - 1.5, 3, 3);
            } else if (tile.type === 'TRADE_OUTPOST') {
              mCtx.fillStyle = '#10B981';
              mCtx.fillRect(mx - 1.5, my - 1.5, 3, 3);
            } else if (tile.type === 'CITADEL') {
              const owner = tile.ownerEmpireId ? empMap.get(tile.ownerEmpireId) : null;
              mCtx.fillStyle =
                owner?.id === pEmp.id
                  ? '#FFFFFF'
                  : owner?.shieldUntil && owner.shieldUntil > now
                    ? '#38BDF8'
                    : owner?.bannerColor || '#DC2626';
              mCtx.fillRect(mx - 1.5, my - 1.5, 3.5, 3.5);
            } else {
              mCtx.fillStyle = 'rgba(16, 185, 129, 0.45)';
              mCtx.fillRect(mx, my, 1.6, 1.6);
            }
          }

          // World Bosses
          for (const boss of snap.worldBosses) {
            mCtx.fillStyle = boss.aspect === 'ice' ? '#38BDF8' : '#F97316';
            mCtx.beginPath();
            mCtx.arc(boss.x * cell, boss.y * cell, 2.5, 0, Math.PI * 2);
            mCtx.fill();
          }

          // Camera Target Crosshair
          const vx = controls.target.x * cell;
          const vz = controls.target.z * cell;
          mCtx.strokeStyle = '#F0CF65';
          mCtx.lineWidth = 1.2;
          mCtx.strokeRect(vx - 8, vz - 6, 16, 12);
        }
      }

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    if (isSoftwareGl) frameId = window.setTimeout(tick, 16);
    else frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      timer.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      skyDome.dispose();
      outerGroundGeo.dispose();
      outerGroundMat.dispose();
      realmPlaneGeo.dispose();
      realmPlaneMat.dispose();
      groundAlbedo.dispose();
      groundBump.dispose();
      waterGeo.dispose();
      waterMat.dispose();
      mountainMat.dispose();
      treeTrunkMat.dispose();
      treeCanopyMat.dispose();
      boulderMat.dispose();
      grassMat.dispose();
      reticleGeo.dispose();
      reticleMat.dispose();
      envTarget.dispose();
      while (dynamicDisposables.length > 0) dynamicDisposables.pop()?.dispose();
      for (const vb of victoryBursts) {
        for (const d of vb.disposables) d.dispose();
      }
      geos.dispose();
      mats.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const handleMinimapClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.floor(((e.clientX - rect.left) / rect.width) * MAP_SIZE);
    const ny = Math.floor(((e.clientY - rect.top) / rect.height) * MAP_SIZE);
    centerOn(nx, ny, true);
  };

  const selectedTile: MapTile =
    tileLookup.get(`${selectedCoord.x},${selectedCoord.y}`) ??
    makePlainsTile(selectedCoord.x, selectedCoord.y);

  const selectedBoss: WorldBoss | null = selectedBossId
    ? snapshot.worldBosses.find((b) => b.id === selectedBossId) ?? null
    : null;

  const tileOwner = selectedTile.ownerEmpireId
    ? snapshot.empires.find((e) => e.id === selectedTile.ownerEmpireId) ?? null
    : null;
  const tileAlliance = selectedTile.ownerAllianceId
    ? snapshot.alliances.find((a) => a.id === selectedTile.ownerAllianceId) ?? null
    : null;

  const nowMs = Date.now();
  const myShieldActive = playerEmpire.shieldUntil > nowMs;
  const myShieldHoursLeft = myShieldActive
    ? Math.max(0.1, (playerEmpire.shieldUntil - nowMs) / 3600000).toFixed(1)
    : null;
  const targetShielded = Boolean(tileOwner && tileOwner.shieldUntil > nowMs);

  const isOwnTile = selectedTile.ownerEmpireId === playerEmpire.id;
  const isAllyTile = Boolean(
    playerEmpire.allianceId && selectedTile.ownerAllianceId === playerEmpire.allianceId
  );
  const isResourceNode =
    selectedTile.type === 'FARM_NODE' ||
    selectedTile.type === 'TIMBER_NODE' ||
    selectedTile.type === 'IRON_NODE' ||
    selectedTile.type === 'GOLD_NODE';
  const isContestTarget =
    !selectedBoss &&
    !isOwnTile &&
    !isAllyTile &&
    (selectedTile.type === 'CITADEL' ||
      selectedTile.type === 'SANCTUARY' ||
      selectedTile.type === 'IMPERIAL_THRONE');

  const activeBattleOnTile = snapshot.battles.find(
    (b) => !b.resolved && b.x === selectedTile.x && b.y === selectedTile.y
  );

  const playerMarches = snapshot.marches.filter((m) => m.empireId === playerEmpire.id);

  const myStandingTotal = totalTroops(playerEmpire.troops);
  const enemyEstimatedTotal = tileOwner
    ? totalTroops(tileOwner.troops)
    : totalTroops(selectedTile.garrison);
  const oddsLabel =
    enemyEstimatedTotal === 0
      ? 'Unguarded'
      : myStandingTotal >= enemyEstimatedTotal * 1.25
        ? 'Favorable Odds'
        : myStandingTotal >= enemyEstimatedTotal * 0.85
          ? 'Even Clash'
          : 'Heavy Resistance';
  const oddsColor =
    enemyEstimatedTotal === 0 || myStandingTotal >= enemyEstimatedTotal * 1.25
      ? 'text-[#10B981]'
      : myStandingTotal >= enemyEstimatedTotal * 0.85
        ? 'text-[#F59E0B]'
        : 'text-[#DC2626]';

  const tileArtwork = selectedBoss
    ? ARTWORK_PATHS.warDragon
    : selectedTile.type === 'IMPERIAL_THRONE'
      ? ARTWORK_PATHS.mapThrone
      : selectedTile.type === 'CITADEL' || selectedTile.type === 'SANCTUARY'
        ? ARTWORK_PATHS.mapCastle
        : ARTWORK_PATHS.buildingEconomy;

  const handleQuickGather = () => {
    const troops: TroopBag = {
      infantry: Math.min(playerEmpire.troops.infantry, 35),
      cavalry: Math.min(playerEmpire.troops.cavalry, 25),
      archers: 0,
      siege: 0,
    };
    onDispatchMarch({
      targetX: selectedTile.x,
      targetY: selectedTile.y,
      missionType: 'GATHER',
      heroId: null,
      attachDragon: false,
      troops,
    });
  };

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden relative">
      {/* Isolated Full-Bleed Three.js 3D World Map Stage */}
      <div className="flex-1 relative min-h-0 bg-[#080A0F]">
        <div
          ref={mountRef}
          className="w-full h-full touch-none cursor-grab active:cursor-grabbing"
        />

        {contextLost && (
          <div className="absolute inset-0 bg-[#0B0D12]/90 flex items-center justify-center z-30">
            <p className="text-sm text-[#D4AF37] font-display">
              Restoring 3D Realm Graphics Context...
            </p>
          </div>
        )}

        {/* Top-Left Camera & Realm Controls (No backdrop-blur over WebGL) */}
        <div className="absolute top-2.5 left-2.5 sm:top-4 sm:left-4 right-2.5 sm:right-auto flex flex-wrap items-center gap-1.5 sm:gap-2 z-10 pointer-events-none">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 pointer-events-auto">
            <button
              type="button"
              onClick={() => centerOn(playerEmpire.x, playerEmpire.y)}
              className="px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg bg-[#151A24]/95 border border-[#D4AF37]/40 text-[11px] sm:text-xs font-medium text-[#ECE6D8] hover:border-[#D4AF37] flex items-center gap-1.5 shadow-lg whitespace-nowrap cursor-pointer"
            >
              <Castle className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span className="hidden sm:inline">
                My Citadel ({playerEmpire.x}, {playerEmpire.y})
              </span>
              <span className="sm:hidden">Citadel</span>
            </button>

            <button
              type="button"
              onClick={() => centerOn(THRONE_COORD, THRONE_COORD)}
              className="px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg bg-[#151A24]/95 border border-white/15 text-[11px] sm:text-xs font-medium text-[#ECE6D8] hover:border-[#D4AF37] flex items-center gap-1.5 shadow-lg whitespace-nowrap cursor-pointer"
            >
              <Crown className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span className="hidden sm:inline">Throne (500, 500)</span>
              <span className="sm:hidden">Throne</span>
            </button>

            <button
              type="button"
              onClick={() => onTeleport({ mode: 'random' })}
              title={
                playerEmpire.inventory.randomTeleports > 0
                  ? `Use Random Teleport (${playerEmpire.inventory.randomTeleports} owned)`
                  : 'Random Teleport (120 Diamonds)'
              }
              className="px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg bg-[#151A24]/95 border border-[#38BDF8]/40 text-[11px] sm:text-xs font-medium text-[#7DD3FC] hover:border-[#38BDF8] flex items-center gap-1.5 shadow-lg whitespace-nowrap cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5" />
              <span className="hidden md:inline">
                Random TP (
                {playerEmpire.inventory.randomTeleports > 0
                  ? `${playerEmpire.inventory.randomTeleports} owned`
                  : '120♦'}
                )
              </span>
              <span className="md:hidden">TP</span>
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShieldMenuOpen((v) => !v);
                  setCoordJumpOpen(false);
                }}
                className={`px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg border text-[11px] sm:text-xs font-medium flex items-center gap-1.5 shadow-lg whitespace-nowrap cursor-pointer ${
                  myShieldActive
                    ? 'bg-[#0C2538]/95 border-[#38BDF8] text-[#7DD3FC]'
                    : 'bg-[#151A24]/95 border-white/15 text-[#ECE6D8] hover:border-[#38BDF8]'
                }`}
              >
                <Shield className="w-3.5 h-3.5 text-[#38BDF8]" />
                <span>{myShieldActive ? `Shield ${myShieldHoursLeft}h` : 'Peace Shield'}</span>
              </button>

              {shieldMenuOpen && (
                <div className="absolute left-0 mt-1.5 w-64 p-3 rounded-xl bg-[#10131B] border border-[#38BDF8]/40 shadow-2xl space-y-2 z-30">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-display font-bold text-[#7DD3FC]">
                      Citadel 3D Barrier
                    </span>
                    <button
                      type="button"
                      onClick={() => setShieldMenuOpen(false)}
                      className="text-[#989EA9] hover:text-[#ECE6D8] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-[11px] text-[#989EA9]">
                    Raises a visible glowing 3D dome that blocks rival attacks. Drops if you attack a player Citadel.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onActivateShield('8h', playerEmpire.inventory.shields8h > 0);
                      setShieldMenuOpen(false);
                    }}
                    className="w-full py-2 px-3 rounded-lg bg-[#0C2538] hover:bg-[#133652] border border-[#38BDF8]/40 text-xs font-semibold text-[#ECE6D8] flex items-center justify-between cursor-pointer"
                  >
                    <span>8-Hour Shield</span>
                    <span className="font-mono-num text-[#7DD3FC]">
                      {playerEmpire.inventory.shields8h > 0
                        ? `Use Token (${playerEmpire.inventory.shields8h})`
                        : '150 ♦'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onActivateShield('24h', playerEmpire.inventory.shields24h > 0);
                      setShieldMenuOpen(false);
                    }}
                    className="w-full py-2 px-3 rounded-lg bg-[#151A24] hover:bg-[#1C2230] border border-[#38BDF8]/40 text-xs font-semibold text-[#ECE6D8] flex items-center justify-between cursor-pointer"
                  >
                    <span>24-Hour Shield</span>
                    <span className="font-mono-num text-[#7DD3FC]">
                      {playerEmpire.inventory.shields24h > 0
                        ? `Use Token (${playerEmpire.inventory.shields24h})`
                        : '380 ♦'}
                    </span>
                  </button>
                </div>
              )}
            </div>

            <div className="relative hidden sm:block">
              <button
                type="button"
                onClick={() => {
                  setCoordJumpOpen((v) => !v);
                  setShieldMenuOpen(false);
                }}
                className="px-2.5 py-2 rounded-lg bg-[#151A24]/95 border border-white/15 text-xs text-[#989EA9] hover:text-[#ECE6D8] flex items-center gap-1 shadow-lg cursor-pointer"
              >
                <Navigation className="w-3.5 h-3.5 text-[#D4AF37]" />
                Go To
              </button>
              {coordJumpOpen && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    centerOn(Number(jumpX) || 500, Number(jumpY) || 500, true);
                    setCoordJumpOpen(false);
                    setDrawerOpen(true);
                  }}
                  className="absolute left-0 mt-1.5 p-2.5 rounded-xl bg-[#10131B] border border-[#D4AF37]/40 shadow-2xl flex items-center gap-1.5 z-30"
                >
                  <input
                    type="number"
                    min={0}
                    max={999}
                    value={jumpX}
                    onChange={(e) => setJumpX(e.target.value)}
                    className="w-16 px-2 py-1 rounded bg-[#151A24] border border-white/15 text-xs font-mono-num text-[#ECE6D8]"
                    placeholder="X"
                  />
                  <input
                    type="number"
                    min={0}
                    max={999}
                    value={jumpY}
                    onChange={(e) => setJumpY(e.target.value)}
                    className="w-16 px-2 py-1 rounded bg-[#151A24] border border-white/15 text-xs font-mono-num text-[#ECE6D8]"
                    placeholder="Y"
                  />
                  <button
                    type="submit"
                    className="px-2.5 py-1 rounded bg-[#D4AF37] text-[#0B0D12] text-xs font-semibold cursor-pointer"
                  >
                    Go
                  </button>
                </form>
              )}
            </div>

            <div className="flex items-center rounded-lg bg-[#151A24]/95 border border-white/15 overflow-hidden shadow-lg">
              <button
                type="button"
                onClick={() => {
                  cameraZoomAdjustRef.current += 22;
                }}
                aria-label="Zoom out"
                className="p-1.5 sm:p-2 text-[#989EA9] hover:text-[#ECE6D8] cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  cameraZoomAdjustRef.current -= 22;
                }}
                aria-label="Zoom in"
                className="p-1.5 sm:p-2 text-[#989EA9] hover:text-[#ECE6D8] border-l border-white/10 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            {!drawerOpen && (
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg bg-[#D4AF37] text-[#0B0D12] text-[11px] sm:text-xs font-semibold flex items-center gap-1 shadow-lg whitespace-nowrap cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Inspector
              </button>
            )}
          </div>
        </div>

        {/* Active Emperor Decree Banner */}
        {snapshot.activeDecree && snapshot.activeDecree.expiresAt > nowMs && (
          <div className="hidden md:flex items-center gap-2 absolute top-16 left-4 px-3 py-1.5 rounded-lg bg-[#151A24]/95 border border-[#D4AF37]/40 text-[11px] text-[#ECE6D8] pointer-events-none z-10">
            <Crown className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span className="font-semibold text-[#F0CF65]">{snapshot.activeDecree.title}:</span>
            <span className="text-[#989EA9]">{snapshot.activeDecree.description}</span>
          </div>
        )}

        {/* Top-Right Interactive Minimap (1000 x 1000 Radar) */}
        <div className="hidden sm:flex flex-col gap-1.5 absolute top-4 right-4 p-2 rounded-xl bg-[#151A24]/95 border border-[#D4AF37]/30 shadow-xl z-10">
          <div className="flex items-center justify-between text-[10px] text-[#989EA9] px-0.5">
            <span className="font-display font-semibold text-[#D4AF37]">3D Realm Radar</span>
            <span className="font-mono-num">1km × 1km</span>
          </div>
          <canvas
            ref={minimapRef}
            width={136}
            height={136}
            onClick={handleMinimapClick}
            className="rounded border border-white/10 cursor-crosshair block"
            title="Click anywhere to jump 3D camera"
          />
        </div>

        {/* World Boss Quick Tracker Chips (Bottom-Right) */}
        {snapshot.worldBosses.length > 0 && (
          <div className="hidden md:flex items-center gap-2 absolute bottom-4 right-4 px-3 py-2 rounded-lg bg-[#151A24]/95 border border-white/10 text-[11px] text-[#989EA9] z-10">
            <span className="text-[#D4AF37] font-semibold flex items-center gap-1">
              <Skull className="w-3.5 h-3.5" />
              Bosses:
            </span>
            {snapshot.worldBosses.slice(0, 3).map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => {
                  centerOn(b.x, b.y, false);
                  setSelectedBossId(b.id);
                  setSelectedCoord({ x: Math.round(b.x), y: Math.round(b.y) });
                  setDrawerOpen(true);
                }}
                className="px-2 py-0.5 rounded bg-[#0B0D12] border border-white/10 hover:border-[#D4AF37] text-[#ECE6D8] cursor-pointer"
              >
                {b.name.split(' ')[0]} ({Math.round(b.x)},{Math.round(b.y)})
              </button>
            ))}
          </div>
        )}

        {/* Bottom-Left Active Marches Tracker */}
        {playerMarches.length > 0 && (
          <div className="absolute bottom-3 left-3 sm:bottom-4 sm:left-4 w-64 sm:w-80 max-w-[calc(100%-1.5rem)] bg-[#151A24]/95 border border-[#D4AF37]/30 rounded-xl p-2.5 sm:p-3 space-y-2 shadow-xl z-10">
            <div className="flex items-center justify-between text-xs">
              <span className="font-display font-semibold text-[#D4AF37]">
                Active Legions ({playerMarches.length})
              </span>
              <span className="text-[11px] text-[#989EA9]">Tap to track</span>
            </div>
            <div className="space-y-1.5 max-h-28 sm:max-h-36 overflow-y-auto">
              {playerMarches.map((m) => {
                const eta = Math.max(0, Math.ceil((m.arrivesAt - nowMs) / 1000));
                return (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-[#0B0D12] border border-white/10 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => centerOn(Math.round(m.targetX), Math.round(m.targetY))}
                      className="text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <div className="text-[#ECE6D8] font-medium truncate flex items-center gap-1">
                        {m.dragonAttached &&
                          (m.dragonAspect === 'ice' ? (
                            <Snowflake className="w-3 h-3 text-[#38BDF8] shrink-0" />
                          ) : (
                            <Flame className="w-3 h-3 text-[#F59E0B] shrink-0" />
                          ))}
                        {m.returning ? 'Returning Home' : m.missionType} ({Math.round(m.targetX)},{' '}
                        {Math.round(m.targetY)})
                      </div>
                      <div className="text-[11px] font-mono-num text-[#989EA9]">
                        {m.missionType === 'TRADE_CARAVAN'
                          ? `Caravan · ETA ${eta}s`
                          : `${totalTroops(m.troops)} troops · ETA ${eta}s`}
                      </div>
                    </button>
                    {!m.returning && m.missionType !== 'TRADE_CARAVAN' && (
                      <button
                        type="button"
                        onClick={() => onRecallMarch(m.id)}
                        title="Recall Legion"
                        className="p-1 rounded hover:bg-white/10 text-[#989EA9] hover:text-[#ECE6D8] shrink-0 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Collapsible Sector & World Boss Tactical Drawer */}
      {drawerOpen && (
        <aside className="fixed inset-x-0 bottom-14 max-h-[60dvh] z-30 rounded-t-2xl border-t border-[#D4AF37]/35 shadow-2xl lg:static lg:max-h-none lg:rounded-none lg:z-auto lg:w-[360px] lg:border-t-0 lg:border-l lg:border-white/10 bg-[#10131B] overflow-y-auto shrink-0 flex flex-col">
          <div className="relative h-28 sm:h-36 bg-[#0B0D12] shrink-0">
            <ResilientImage
              src={tileArtwork}
              alt={selectedBoss ? selectedBoss.name : selectedTile.label}
              className="w-full h-full object-cover"
              fallbackLabel={selectedBoss ? selectedBoss.name : selectedTile.label}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#10131B] via-[#10131B]/45 to-transparent" />
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              title="Collapse inspector"
              aria-label="Close sector inspector"
              className="absolute top-3 right-3 p-1.5 rounded-lg bg-[#0B0D12]/85 border border-white/15 text-[#ECE6D8] hover:border-[#D4AF37] cursor-pointer"
            >
              <ChevronRight className="w-4 h-4 hidden lg:block" />
              <X className="w-4 h-4 lg:hidden" />
            </button>
            <div className="absolute bottom-3 left-4 right-4">
              <div className="flex items-center justify-between text-[11px] text-[#D4AF37]">
                <span className="font-mono-num">
                  Sector ({selectedTile.x}, {selectedTile.y})
                </span>
                <span className="flex items-center gap-1 text-[#ECE6D8]/80">
                  <Compass className="w-3 h-3" />
                  {selectedBoss ? 'WORLD BOSS' : selectedTile.type.replace('_', ' ')}
                </span>
              </div>
              <h2 className="font-display text-lg font-bold text-[#ECE6D8] truncate">
                {selectedBoss ? selectedBoss.name : selectedTile.label}
              </h2>
            </div>
          </div>

          <div className="p-5 space-y-5 flex-1">
            {selectedBoss ? (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-[#151A24] border border-[#D4AF37]/30 space-y-2.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#989EA9]">Boss Tier</span>
                    <span className="font-mono-num font-bold text-[#F0CF65]">
                      Level {selectedBoss.level} ({selectedBoss.aspect.toUpperCase()})
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#989EA9]">Remaining HP</span>
                    <span className="font-mono-num text-[#ECE6D8]">
                      {Math.round(selectedBoss.hp).toLocaleString()} /{' '}
                      {selectedBoss.maxHp.toLocaleString()}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#0B0D12] overflow-hidden">
                    <div
                      className="h-full bg-[#DC2626]"
                      style={{
                        width: `${Math.max(4, Math.min(100, (selectedBoss.hp / selectedBoss.maxHp) * 100))}%`,
                      }}
                    />
                  </div>
                  <div className="flex justify-between pt-1">
                    <span className="text-[#989EA9]">Slay Bounty</span>
                    <span className="font-mono-num text-[#38BDF8]">
                      +{selectedBoss.rewardDiamonds}♦ · +{selectedBoss.rewardRelicShards} Relic Shards
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setComposerState({
                      mode: 'march',
                      mission: 'BOSS_STRIKE',
                      boss: selectedBoss,
                    })
                  }
                  className="w-full py-2.5 px-4 rounded-lg bg-[#DC2626] hover:bg-[#EF4444] text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Skull className="w-4 h-4" />
                  Launch Wyrm Hunt Strike
                </button>
              </div>
            ) : (
              <>
                {selectedTile.buffText && (
                  <p className="text-xs text-[#D4AF37] bg-[#151A24] px-3 py-2 rounded-lg border border-[#D4AF37]/25">
                    {selectedTile.buffText}
                  </p>
                )}

                {targetShielded && (
                  <div className="p-3 rounded-lg bg-[#0C2538] border border-[#38BDF8]/50 text-xs text-[#7DD3FC] flex items-center gap-2">
                    <Shield className="w-4 h-4 shrink-0" />
                    <span>
                      Protected by an active 3D Peace Shield. Sieges and Rallies cannot strike this Citadel until it expires.
                    </span>
                  </div>
                )}

                <div className="p-4 rounded-xl bg-[#151A24] border border-white/10 space-y-2.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#989EA9]">Biome Sector</span>
                    <span className="text-[#ECE6D8] font-medium">
                      {getBiomeLabel(getBiomeAt(selectedTile.x, selectedTile.y))}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#989EA9]">Sovereign Owner</span>
                    <span className="text-[#ECE6D8] font-medium">
                      {tileOwner
                        ? tileOwner.name
                        : selectedTile.type === 'SANCTUARY' ||
                            selectedTile.type === 'IMPERIAL_THRONE'
                          ? 'Neutral Guard'
                          : selectedTile.type === 'TRADE_OUTPOST'
                            ? 'Imperial Guild'
                            : 'Open Wilds'}
                    </span>
                  </div>
                  {tileAlliance && (
                    <div className="flex justify-between">
                      <span className="text-[#989EA9]">Alliance Banner</span>
                      <span className="font-semibold" style={{ color: tileAlliance.color }}>
                        [{tileAlliance.tag}] {tileAlliance.name}
                      </span>
                    </div>
                  )}
                  {tileOwner && (
                    <>
                      <div className="flex justify-between">
                        <span className="text-[#989EA9]">Empire Power</span>
                        <span className="font-mono-num text-[#D4AF37]">
                          {tileOwner.powerScore.toLocaleString()}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#989EA9]">Citadel Walls</span>
                        <span className="font-mono-num text-[#ECE6D8]">
                          {Math.round(tileOwner.wallHp)} / {tileOwner.maxWallHp}
                        </span>
                      </div>
                    </>
                  )}
                  {isResourceNode && (
                    <div className="flex justify-between">
                      <span className="text-[#989EA9]">Vein Reserves</span>
                      <span className="font-mono-num text-[#10B981]">
                        {Math.round(selectedTile.resourceRemaining).toLocaleString()} units
                      </span>
                    </div>
                  )}
                  {isContestTarget && (
                    <div className="flex justify-between pt-1 border-t border-white/10">
                      <span className="text-[#989EA9]">Battle Forecast</span>
                      <span className={`font-semibold ${oddsColor}`}>
                        {oddsLabel} ({enemyEstimatedTotal} garrison)
                      </span>
                    </div>
                  )}
                </div>

                {activeBattleOnTile && (
                  <div className="p-4 rounded-xl bg-[#DC2626]/15 border border-[#DC2626]/50 space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#DC2626]">ACTIVE COMBAT CLASH</span>
                      <span className="font-mono-num text-[#ECE6D8]">
                        Round {activeBattleOnTile.round}
                      </span>
                    </div>
                    <p className="text-xs text-[#ECE6D8]">
                      {activeBattleOnTile.attacker.name} vs {activeBattleOnTile.defender.name}
                    </p>
                    <button
                      type="button"
                      onClick={() => onOpenBattle(activeBattleOnTile.id)}
                      className="w-full py-2 px-3 rounded-lg bg-[#DC2626] hover:bg-[#EF4444] text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Open Live Battle Command
                    </button>
                  </div>
                )}

                <div className="space-y-2.5">
                  {selectedTile.type === 'PLAINS' && (
                    <button
                      type="button"
                      onClick={() =>
                        onTeleport({
                          mode: 'targeted',
                          targetX: selectedTile.x,
                          targetY: selectedTile.y,
                        })
                      }
                      className="w-full py-2.5 px-4 rounded-lg bg-[#38BDF8] hover:bg-[#7DD3FC] text-[#0B0D12] text-xs font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      {playerEmpire.inventory.targetedTeleports > 0
                        ? `Teleport Citadel Here (${playerEmpire.inventory.targetedTeleports} Token)`
                        : 'Teleport Citadel Here (250 ♦)'}
                    </button>
                  )}

                  {selectedTile.type === 'TRADE_OUTPOST' && (
                    <button
                      type="button"
                      onClick={onOpenTradeCenter}
                      className="w-full py-2.5 px-4 rounded-lg bg-[#10B981] hover:bg-[#059669] text-[#0B0D12] text-xs font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Store className="w-3.5 h-3.5" />
                      Open Trade Center Exchange
                    </button>
                  )}

                  {isOwnTile && (
                    <p className="text-xs text-[#989EA9] leading-relaxed">
                      Your 3D fortified Citadel stands ready. Click any open terrain coordinate to Teleport, hunt glowing World Boss Dragons, or siege rival Castles.
                    </p>
                  )}

                  {isResourceNode && (
                    <>
                      <button
                        type="button"
                        onClick={handleQuickGather}
                        className="w-full py-2.5 px-4 rounded-lg bg-[#10B981] hover:bg-[#059669] text-[#0B0D12] text-xs font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Flag className="w-3.5 h-3.5" />
                        Quick Gather (60 Escorts)
                      </button>
                      <button
                        type="button"
                        onClick={() => setComposerState({ mode: 'march', mission: 'GATHER' })}
                        className="w-full py-2 px-4 rounded-lg bg-[#151A24] hover:bg-[#1C2230] border border-white/15 text-xs font-medium text-[#ECE6D8] transition-colors cursor-pointer"
                      >
                        Customize Gather Legion...
                      </button>
                    </>
                  )}

                  {!isOwnTile && isAllyTile && (
                    <button
                      type="button"
                      onClick={() => setComposerState({ mode: 'march', mission: 'REINFORCE' })}
                      className="w-full py-2.5 px-4 rounded-lg bg-[#10B981] hover:bg-[#059669] text-[#0B0D12] text-xs font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Shield className="w-3.5 h-3.5" />
                      Reinforce Ally Garrison
                    </button>
                  )}

                  {isContestTarget && (
                    <>
                      <button
                        type="button"
                        disabled={targetShielded}
                        onClick={() => setComposerState({ mode: 'march', mission: 'ATTACK' })}
                        className="w-full py-2.5 px-4 rounded-lg bg-[#DC2626] hover:bg-[#EF4444] disabled:opacity-40 text-white text-xs font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Swords className="w-3.5 h-3.5" />
                        {targetShielded ? 'Target Shielded' : 'Launch Siege Attack'}
                      </button>

                      <button
                        type="button"
                        disabled={!playerEmpire.allianceId || targetShielded}
                        onClick={() =>
                          setComposerState({ mode: 'rally', mission: 'RALLY_STRIKE' })
                        }
                        className="w-full py-2.5 px-4 rounded-lg bg-[#D4AF37] hover:bg-[#F0CF65] disabled:opacity-40 text-[#0B0D12] text-xs font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Users className="w-3.5 h-3.5" />
                        {playerEmpire.allianceId
                          ? 'Call Alliance Rally'
                          : 'Join Alliance to Call Rally'}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onDispatchMarch({
                            targetX: selectedTile.x,
                            targetY: selectedTile.y,
                            missionType: 'SCOUT',
                            heroId: null,
                            attachDragon: false,
                            troops: { infantry: 0, cavalry: 5, archers: 0, siege: 0 },
                          })
                        }
                        className="w-full py-2 px-4 rounded-lg bg-[#151A24] hover:bg-[#1C2230] border border-white/15 text-xs font-medium text-[#ECE6D8] transition-colors flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 text-[#D4AF37]" />
                        Send Outriders to Scout
                      </button>
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        </aside>
      )}

      {composerState && (
        <MarchComposerModal
          empire={playerEmpire}
          targetTile={selectedTile}
          targetBoss={composerState.boss}
          mode={composerState.mode}
          initialMission={composerState.mission}
          onClose={() => setComposerState(null)}
          onDispatchMarch={onDispatchMarch}
          onCreateRally={onCreateRally}
        />
      )}
    </div>
  );
}
