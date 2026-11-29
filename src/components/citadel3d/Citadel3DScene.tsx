import { Compass, Grid, Minus, Move, Plus, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { MapControls } from 'three/examples/jsm/controls/MapControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  BUILDING_CONFIGS,
  BuildingId,
  CITADEL_GRID_SIZE,
  Empire,
} from '../../shared/gameTypes';
import { createDetailGroundTextures } from '../world3d/terrainUtils';
import {
  createSkyDome,
  createWindGrassMaterial,
  detectSoftwareGl,
} from '../world3d/threeMaterials';
import { createSharedRealmGeometries } from '../world3d/threeStructures';
import {
  animateCitadelBuilding,
  buildCitadelPerimeter,
  CITADEL_CELL_SIZE,
  CitadelBuildingHandle,
  createCitadelBuildingHandle,
  createCitadelMaterials,
  createCourtyardTexture,
  gridToWorld,
} from './citadelStructures';

interface Citadel3DSceneProps {
  empire: Empire;
  selectedBuilding: BuildingId;
  arrangeMode: boolean;
  onToggleArrangeMode: () => void;
  onSelectBuilding: (id: BuildingId) => void;
  onMoveBuilding: (id: BuildingId, gx: number, gy: number) => void;
  onResetLayout: () => void;
}

const ALL_BUILDING_IDS = Object.keys(BUILDING_CONFIGS) as BuildingId[];

export function Citadel3DScene({
  empire,
  selectedBuilding,
  arrangeMode,
  onToggleArrangeMode,
  onSelectBuilding,
  onMoveBuilding,
  onResetLayout,
}: Citadel3DSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const empireRef = useRef<Empire>(empire);
  empireRef.current = empire;
  const selectedRef = useRef<BuildingId>(selectedBuilding);
  selectedRef.current = selectedBuilding;
  const arrangeRef = useRef<boolean>(arrangeMode);
  arrangeRef.current = arrangeMode;
  const onSelectRef = useRef(onSelectBuilding);
  onSelectRef.current = onSelectBuilding;
  const onMoveRef = useRef(onMoveBuilding);
  onMoveRef.current = onMoveBuilding;

  const zoomAdjustRef = useRef<number>(0);
  const focusCenterRef = useRef<boolean>(false);
  const syncTriggerRef = useRef<(() => void) | null>(null);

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
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1b2b3d);
    scene.fog = new THREE.FogExp2(0x283a4e, 0.0055);

    const skyDome = createSkyDome();
    scene.add(skyDome.mesh);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const w0 = container.clientWidth || 720;
    const h0 = container.clientHeight || 420;
    renderer.setSize(w0, h0, false);

    const camera = new THREE.PerspectiveCamera(42, w0 / h0, 0.5, 2200);
    camera.position.set(0, 26, 29);

    const controls = new MapControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.screenSpacePanning = false;
    controls.minDistance = 14;
    controls.maxDistance = 54;
    controls.minPolarAngle = Math.PI * 0.16;
    controls.maxPolarAngle = Math.PI * 0.4;
    controls.target.set(0, 0.5, 0);
    controls.update();

    // Warm Golden-Hour Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0xaad0ff, 0x2e4526, 1.05);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xffeacc, 2.3);
    sunLight.position.set(24, 38, 22);
    if (!isSoftwareGl) {
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(1024, 1024);
      sunLight.shadow.camera.left = -26;
      sunLight.shadow.camera.right = 26;
      sunLight.shadow.camera.top = 26;
      sunLight.shadow.camera.bottom = -26;
      sunLight.shadow.bias = -0.0005;
      sunLight.shadow.normalBias = 0.02;
    }
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0x7cc4ff, 0.72);
    rimLight.position.set(-22, 18, -20);
    scene.add(rimLight);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const realmGeos = createSharedRealmGeometries();
    const mats = createCitadelMaterials(empireRef.current.bannerColor);
    const shaderTimeUniform = { value: 0 };

    // Lush Grass Meadow Surrounding Citadel Walls
    const { albedoMap: meadowAlbedo, bumpMap: meadowBump } = createDetailGroundTextures(maxAniso);
    meadowAlbedo.repeat.set(18, 18);
    meadowBump.repeat.set(18, 18);
    const outerGeo = new THREE.PlaneGeometry(240, 240);
    outerGeo.rotateX(-Math.PI / 2);
    const outerMat = new THREE.MeshStandardMaterial({
      color: 0x3b6333,
      map: meadowAlbedo,
      bumpMap: meadowBump,
      bumpScale: 0.14,
      roughness: 0.9,
      metalness: 0.03,
    });
    const outerMesh = new THREE.Mesh(outerGeo, outerMat);
    outerMesh.position.y = -0.04;
    outerMesh.receiveShadow = true;
    scene.add(outerMesh);

    // Instanced Surrounding 3D Grass Tufts & Pine Trees Outside Walls
    const outerWallHalf = (CITADEL_GRID_SIZE * CITADEL_CELL_SIZE) / 2 + 2.6;
    const grassCount = 1400;
    const grassMat = createWindGrassMaterial(shaderTimeUniform);
    const grassInst = new THREE.InstancedMesh(realmGeos.grassTuft, grassMat, grassCount);
    const dummy = new THREE.Object3D();
    const tmpCol = new THREE.Color();
    let gPlaced = 0;
    for (let i = 0; i < grassCount * 2 && gPlaced < grassCount; i++) {
      const rx = (((i * 73856093) % 1400) / 1400 - 0.5) * 140;
      const rz = (((i * 19349663) % 1400) / 1400 - 0.5) * 140;
      if (Math.abs(rx) < outerWallHalf && Math.abs(rz) < outerWallHalf) continue;
      const sc = 0.65 + ((i * 11) % 7) * 0.08;
      dummy.position.set(rx, -0.04, rz);
      dummy.rotation.set(0, (i % 9) * 0.65, 0);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      grassInst.setMatrixAt(gPlaced, dummy.matrix);
      const shade = 0.85 + (i % 5) * 0.06;
      tmpCol.setRGB(0.26 * shade, 0.58 * shade, 0.24 * shade);
      grassInst.setColorAt(gPlaced, tmpCol);
      gPlaced++;
    }
    grassInst.count = gPlaced;
    grassInst.instanceMatrix.needsUpdate = true;
    if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
    grassInst.computeBoundingSphere();
    scene.add(grassInst);

    const pineCount = 64;
    const pineTrunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3c22, roughness: 0.9 });
    const pineCanopyMat = new THREE.MeshStandardMaterial({ color: 0x225e3c, roughness: 0.8 });
    const pineTrunks = new THREE.InstancedMesh(realmGeos.treeTrunk, pineTrunkMat, pineCount);
    const pineCanopies = new THREE.InstancedMesh(realmGeos.treeCone, pineCanopyMat, pineCount);
    let pPlaced = 0;
    for (let i = 0; i < pineCount * 3 && pPlaced < pineCount; i++) {
      const ang = (i / pineCount) * Math.PI * 2 + (i % 3) * 0.14;
      const rad = outerWallHalf + 6 + ((i * 23) % 42);
      const rx = Math.cos(ang) * rad;
      const rz = Math.sin(ang) * rad;
      const sc = 0.85 + ((i * 13) % 7) * 0.09;
      dummy.position.set(rx, 0.7 * sc, rz);
      dummy.rotation.set(0, ang, 0);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      pineTrunks.setMatrixAt(pPlaced, dummy.matrix);
      dummy.position.set(rx, -0.02, rz);
      dummy.updateMatrix();
      pineCanopies.setMatrixAt(pPlaced, dummy.matrix);
      pPlaced++;
    }
    pineTrunks.count = pPlaced;
    pineCanopies.count = pPlaced;
    pineTrunks.instanceMatrix.needsUpdate = true;
    pineCanopies.instanceMatrix.needsUpdate = true;
    pineTrunks.computeBoundingSphere();
    pineCanopies.computeBoundingSphere();
    scene.add(pineTrunks, pineCanopies);

    // Courtyard 12x12 Cobblestone Floor
    const courtyardSize = CITADEL_GRID_SIZE * CITADEL_CELL_SIZE;
    const courtyardTex = createCourtyardTexture(maxAniso);
    const courtyardGeo = new THREE.PlaneGeometry(courtyardSize, courtyardSize);
    courtyardGeo.rotateX(-Math.PI / 2);
    const courtyardMat = new THREE.MeshStandardMaterial({
      map: courtyardTex,
      roughness: 0.84,
      metalness: 0.06,
    });
    const courtyardMesh = new THREE.Mesh(courtyardGeo, courtyardMat);
    courtyardMesh.receiveShadow = true;
    scene.add(courtyardMesh);

    // Selected Building Golden Ring
    const selectRingGeo = new THREE.RingGeometry(1.75, 2.05, 36);
    selectRingGeo.rotateX(-Math.PI / 2);
    const selectRingMat = new THREE.MeshBasicMaterial({
      color: 0xf0cf65,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const selectRingMesh = new THREE.Mesh(selectRingGeo, selectRingMat);
    selectRingMesh.position.y = 0.06;
    scene.add(selectRingMesh);

    // Interactive 12x12 Grid Slot Tiles for Arrange Mode
    const slotGroup = new THREE.Group();
    const slotGeo = new THREE.PlaneGeometry(CITADEL_CELL_SIZE * 0.9, CITADEL_CELL_SIZE * 0.9);
    slotGeo.rotateX(-Math.PI / 2);
    const slotEmptyMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const slotOccupiedMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const slotHoverMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const slotMeshes: THREE.Mesh[] = [];
    for (let gy = 0; gy < CITADEL_GRID_SIZE; gy++) {
      for (let gx = 0; gx < CITADEL_GRID_SIZE; gx++) {
        const slot = new THREE.Mesh(slotGeo, slotEmptyMat);
        const [wx, wz] = gridToWorld(gx, gy);
        slot.position.set(wx, 0.04, wz);
        slot.layers.set(1);
        slot.userData = { kind: 'slot', gx, gy };
        slotGroup.add(slot);
        slotMeshes.push(slot);
      }
    }
    scene.add(slotGroup);

    // Perimeter & Buildings Groups
    const perimeterGroup = new THREE.Group();
    const buildingsGroup = new THREE.Group();
    scene.add(perimeterGroup, buildingsGroup);

    const buildingHandles: CitadelBuildingHandle[] = [];
    const clickableBuildings: THREE.Object3D[] = [];
    const dynamicDisposables: Array<{ dispose: () => void }> = [];
    let perimeterShieldRing: THREE.Mesh | null = null;
    let lastFingerprint = '';
    let hoveredSlotKey: string | null = null;

    const rebuildCitadel = () => {
      const emp = empireRef.current;
      const now = Date.now();
      const shielded = emp.shieldUntil > now;

      const fp = [
        emp.bannerColor,
        shielded ? '1' : '0',
        emp.dragon.aspect,
        String(emp.dragon.level),
        ...ALL_BUILDING_IDS.map((bId) => {
          const st = emp.buildings[bId];
          const pos = emp.buildingLayout[bId] ?? { gx: 0, gy: 0 };
          const up = Boolean(st.upgradingUntil && st.upgradingUntil > now);
          return `${bId}:${st.level}:${up ? 1 : 0}:${pos.gx},${pos.gy}`;
        }),
      ].join('|');

      if (fp === lastFingerprint) return;
      lastFingerprint = fp;

      mats.updateBannerColor(emp.bannerColor);

      while (perimeterGroup.children.length > 0) {
        perimeterGroup.remove(perimeterGroup.children[0]);
      }
      while (buildingsGroup.children.length > 0) {
        buildingsGroup.remove(buildingsGroup.children[0]);
      }
      while (dynamicDisposables.length > 0) {
        dynamicDisposables.pop()?.dispose();
      }
      buildingHandles.length = 0;
      clickableBuildings.length = 0;

      const perim = buildCitadelPerimeter(mats, shielded);
      perimeterGroup.add(perim.group);
      perimeterShieldRing = perim.shieldRing;
      dynamicDisposables.push(...perim.disposables);

      for (const bId of ALL_BUILDING_IDS) {
        const st = emp.buildings[bId];
        const coord = emp.buildingLayout[bId] ?? { gx: 5, gy: 5 };
        const isUpgrading = Boolean(st.upgradingUntil && st.upgradingUntil > now);

        const { handle, disposables } = createCitadelBuildingHandle(bId, {
          level: st.level,
          isUpgrading,
          dragonAspect: emp.dragon.aspect,
          dragonLevel: emp.dragon.level,
          mats,
          realmGeos,
        });

        const [wx, wz] = gridToWorld(coord.gx, coord.gy);
        handle.group.position.set(wx, 0, wz);
        buildingsGroup.add(handle.group);
        buildingHandles.push(handle);
        clickableBuildings.push(handle.hitMesh);
        dynamicDisposables.push(...disposables);
      }
    };

    syncTriggerRef.current = rebuildCitadel;
    rebuildCitadel();

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Pointer / Raycasting (Building inspection OR Arrange Mode tile placement)
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const ndc = new THREE.Vector2();
    const downPos = { x: 0, y: 0 };

    const getNdc = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!arrangeRef.current) {
        hoveredSlotKey = null;
        return;
      }
      getNdc(e);
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObjects(slotMeshes, false);
      if (hits.length > 0) {
        const ud = hits[0].object.userData;
        hoveredSlotKey = `${ud.gx},${ud.gy}`;
      } else {
        hoveredSlotKey = null;
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      downPos.x = e.clientX;
      downPos.y = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 6) return;
      getNdc(e);
      raycaster.setFromCamera(ndc, camera);

      if (arrangeRef.current) {
        const slotHits = raycaster.intersectObjects(slotMeshes, false);
        if (slotHits.length > 0) {
          const ud = slotHits[0].object.userData;
          if (typeof ud?.gx === 'number' && typeof ud?.gy === 'number') {
            onMoveRef.current(selectedRef.current, ud.gx, ud.gy);
            return;
          }
        }
      }

      const buildingHits = raycaster.intersectObjects(clickableBuildings, false);
      if (buildingHits.length > 0) {
        const ud = buildingHits[0].object.userData;
        if (ud?.kind === 'building' && ud.buildingId) {
          onSelectRef.current(ud.buildingId as BuildingId);
        }
      }
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => setContextLost(false);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const ro = new ResizeObserver(() => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });
    ro.observe(container);

    const timer = new THREE.Timer();
    timer.connect(document);
    const zoomVec = new THREE.Vector3();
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
      shaderTimeUniform.value = elapsed;

      syncTriggerRef.current?.();

      // Smooth center-on-keep trigger
      if (focusCenterRef.current) {
        const nx = THREE.MathUtils.damp(controls.target.x, 0, 8, delta);
        const nz = THREE.MathUtils.damp(controls.target.z, 0, 8, delta);
        camera.position.x += nx - controls.target.x;
        camera.position.z += nz - controls.target.z;
        controls.target.set(nx, 0.5, nz);
        if (Math.hypot(nx, nz) < 0.15) focusCenterRef.current = false;
      }

      if (Math.abs(zoomAdjustRef.current) > 0.05) {
        const step = zoomAdjustRef.current * Math.min(1, delta * 9);
        zoomAdjustRef.current -= step;
        zoomVec.subVectors(camera.position, controls.target);
        const nextLen = THREE.MathUtils.clamp(
          zoomVec.length() + step,
          controls.minDistance,
          controls.maxDistance
        );
        zoomVec.setLength(nextLen);
        camera.position.copy(controls.target).add(zoomVec);
      }

      controls.update();

      // Update Arrange Mode Grid Visibility & Slot Highlights
      const isArrange = arrangeRef.current;
      slotGroup.visible = isArrange;
      if (isArrange) {
        const occupied = new Set<string>();
        const layout = empireRef.current.buildingLayout;
        for (const bId of ALL_BUILDING_IDS) {
          const c = layout[bId];
          if (c) occupied.add(`${c.gx},${c.gy}`);
        }
        for (const sMesh of slotMeshes) {
          const key = `${sMesh.userData.gx},${sMesh.userData.gy}`;
          sMesh.material =
            key === hoveredSlotKey
              ? slotHoverMat
              : occupied.has(key)
                ? slotOccupiedMat
                : slotEmptyMat;
        }
      }

      // Track selected building with golden ring
      const selCoord = empireRef.current.buildingLayout[selectedRef.current] ?? { gx: 5, gy: 5 };
      const [sx, sz] = gridToWorld(selCoord.gx, selCoord.gy);
      selectRingMesh.position.x = THREE.MathUtils.damp(selectRingMesh.position.x, sx, 14, delta);
      selectRingMesh.position.z = THREE.MathUtils.damp(selectRingMesh.position.z, sz, 14, delta);
      selectRingMesh.rotation.z = elapsed * 0.8;

      if (perimeterShieldRing && perimeterShieldRing.visible) {
        perimeterShieldRing.rotation.z = elapsed * 0.35;
      }

      for (let i = 0; i < buildingHandles.length; i++) {
        animateCitadelBuilding(buildingHandles[i], elapsed, i * 1.1);
      }

      renderer.render(scene, camera);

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
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      skyDome.dispose();
      meadowAlbedo.dispose();
      meadowBump.dispose();
      grassMat.dispose();
      pineTrunkMat.dispose();
      pineCanopyMat.dispose();
      outerGeo.dispose();
      outerMat.dispose();
      courtyardGeo.dispose();
      courtyardMat.dispose();
      courtyardTex.dispose();
      selectRingGeo.dispose();
      selectRingMat.dispose();
      slotGeo.dispose();
      slotEmptyMat.dispose();
      slotOccupiedMat.dispose();
      slotHoverMat.dispose();
      envTarget.dispose();
      while (dynamicDisposables.length > 0) dynamicDisposables.pop()?.dispose();
      realmGeos.dispose();
      mats.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const selectedCfg = BUILDING_CONFIGS[selectedBuilding];

  return (
    <div className="relative w-full h-[360px] sm:h-[430px] lg:h-[480px] rounded-xl border border-[#D4AF37]/30 overflow-hidden bg-[#0B0F18] shadow-2xl">
      <div
        ref={mountRef}
        className="w-full h-full touch-none cursor-grab active:cursor-grabbing"
      />

      {contextLost && (
        <div className="absolute inset-0 bg-[#0B0D12]/90 flex items-center justify-center z-20">
          <p className="text-xs text-[#D4AF37] font-display">
            Restoring 3D Citadel Graphics Context...
          </p>
        </div>
      )}

      {/* Top-Left 3D City Builder Controls (No backdrop-blur over WebGL) */}
      <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5 z-10 pointer-events-auto">
        <button
          type="button"
          onClick={onToggleArrangeMode}
          className={`px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 shadow-lg cursor-pointer ${
            arrangeMode
              ? 'bg-[#10B981] border-[#10B981] text-[#0B0D12]'
              : 'bg-[#151A24]/95 border-[#D4AF37]/40 text-[#ECE6D8] hover:border-[#D4AF37]'
          }`}
        >
          {arrangeMode ? <Grid className="w-3.5 h-3.5" /> : <Move className="w-3.5 h-3.5 text-[#D4AF37]" />}
          {arrangeMode ? 'Done Arranging' : 'Arrange Buildings'}
        </button>

        {arrangeMode && (
          <button
            type="button"
            onClick={onResetLayout}
            className="px-2.5 py-1.5 rounded-lg bg-[#151A24]/95 border border-white/15 text-xs font-medium text-[#ECE6D8] hover:border-[#D4AF37] flex items-center gap-1 shadow-lg cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#D4AF37]" />
            Reset Layout
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            focusCenterRef.current = true;
          }}
          title="Center camera on Castle Keep"
          className="px-2.5 py-1.5 rounded-lg bg-[#151A24]/95 border border-white/15 text-xs text-[#ECE6D8] hover:border-[#D4AF37] flex items-center gap-1 shadow-lg cursor-pointer"
        >
          <Compass className="w-3.5 h-3.5 text-[#D4AF37]" />
          <span className="hidden sm:inline">Center</span>
        </button>
      </div>

      {/* Top-Right Camera Zoom Controls */}
      <div className="absolute top-3 right-3 flex items-center rounded-lg bg-[#151A24]/95 border border-white/15 overflow-hidden shadow-lg z-10">
        <button
          type="button"
          onClick={() => {
            zoomAdjustRef.current += 6;
          }}
          aria-label="Zoom out Citadel"
          className="p-2 text-[#989EA9] hover:text-[#ECE6D8] cursor-pointer"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => {
            zoomAdjustRef.current -= 6;
          }}
          aria-label="Zoom in Citadel"
          className="p-2 text-[#989EA9] hover:text-[#ECE6D8] border-l border-white/10 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Bottom Helper Ribbon */}
      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none z-10">
        <div className="px-3 py-1.5 rounded-lg bg-[#10131B]/95 border border-white/10 text-[11px] text-[#ECE6D8] shadow-lg">
          {arrangeMode ? (
            <span>
              <strong className="text-[#10B981]">Arrange Mode:</strong> Click any green or amber courtyard tile to place or swap{' '}
              <strong className="text-[#F0CF65]">{selectedCfg.name}</strong>
            </span>
          ) : (
            <span>
              Selected: <strong className="text-[#F0CF65]">{selectedCfg.name}</strong> · Drag to pan/orbit, click any 3D structure to inspect &amp; upgrade
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
