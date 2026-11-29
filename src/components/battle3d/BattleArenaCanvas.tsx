import { Eye } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ActiveBattle, HeroId, totalTroops } from '../../shared/gameTypes';
import { animateHeroRig, buildHeroRig, disposeHeroRig, HeroRigHandle } from '../hero3d/heroRigBuilder';
import { detectSoftwareGl } from '../world3d/threeMaterials';

type BattleCameraPreset = 'overview' | 'attacker' | 'defender';

interface FloatingDamagePopup {
  id: string;
  xPct: number;
  yPct: number;
  text: string;
  tone: 'atk' | 'def' | 'dragon' | 'skill';
}

interface BattleArenaCanvasProps {
  battle: ActiveBattle;
}

export function BattleArenaCanvas({ battle }: BattleArenaCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [preset, setPreset] = useState<BattleCameraPreset>('overview');
  const [popups, setPopups] = useState<FloatingDamagePopup[]>([]);
  const [contextLost, setContextLost] = useState(false);

  const battleRef = useRef<ActiveBattle>(battle);
  battleRef.current = battle;
  const presetRef = useRef<BattleCameraPreset>(preset);
  presetRef.current = preset;

  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const lastFxTsRef = useRef<number>(0);

  // Trigger floating 3D-to-2D projected combat popups whenever a new battle round executes
  useEffect(() => {
    const fx = battle.lastRoundFx;
    if (!fx || fx.timestamp === lastFxTsRef.current) return;
    lastFxTsRef.current = fx.timestamp;

    const cam = cameraRef.current;
    const projectPoint = (worldX: number, worldY: number, worldZ: number): [number, number] => {
      if (!cam) return [50, 40];
      const v = new THREE.Vector3(worldX, worldY, worldZ).project(cam);
      return [
        Math.max(12, Math.min(88, (v.x * 0.5 + 0.5) * 100)),
        Math.max(14, Math.min(82, (-v.y * 0.5 + 0.5) * 100)),
      ];
    };

    const nextPopups: FloatingDamagePopup[] = [];
    if (fx.atkDmg > 0) {
      const [xPct, yPct] = projectPoint(2.8, 2.3, 0);
      nextPopups.push({
        id: `${fx.timestamp}-atk`,
        xPct,
        yPct,
        text: `-${fx.atkDmg.toLocaleString()}`,
        tone: 'atk',
      });
    }
    if (fx.defDmg > 0) {
      const [xPct, yPct] = projectPoint(-2.8, 2.3, 0);
      nextPopups.push({
        id: `${fx.timestamp}-def`,
        xPct,
        yPct,
        text: `-${fx.defDmg.toLocaleString()}`,
        tone: 'def',
      });
    }
    if (fx.dragonBreathDmg > 0) {
      const [xPct, yPct] = projectPoint(0.4, 3.2, -0.4);
      nextPopups.push({
        id: `${fx.timestamp}-wyrm`,
        xPct,
        yPct,
        text: `WYRM -${fx.dragonBreathDmg.toLocaleString()}`,
        tone: 'dragon',
      });
    }
    if (fx.skillHeroId) {
      const sideX = fx.skillSide === 'defender' ? 2.4 : -2.4;
      const [xPct, yPct] = projectPoint(sideX, 2.9, 0.2);
      nextPopups.push({
        id: `${fx.timestamp}-skill`,
        xPct,
        yPct,
        text: 'HERO SKILL!',
        tone: 'skill',
      });
    }

    if (nextPopups.length > 0) {
      setPopups((prev) => [...prev.slice(-4), ...nextPopups]);
      const clearTimer = window.setTimeout(() => {
        setPopups((prev) => prev.filter((p) => !nextPopups.some((n) => n.id === p.id)));
      }, 1500);
      return () => clearTimeout(clearTimer);
    }
  }, [battle.lastRoundFx]);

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
    renderer.toneMappingExposure = 1.18;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x101826);
    scene.fog = new THREE.FogExp2(0x101826, 0.022);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const w0 = container.clientWidth || 640;
    const h0 = container.clientHeight || 260;
    renderer.setSize(w0, h0, false);

    const camera = new THREE.PerspectiveCamera(42, w0 / h0, 0.2, 120);
    camera.position.set(0, 6.2, 11.4);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 5;
    controls.maxDistance = 18;
    controls.minPolarAngle = Math.PI * 0.16;
    controls.maxPolarAngle = Math.PI * 0.44;
    controls.target.set(0, 1.0, 0);
    controls.update();
    controlsRef.current = controls;

    // Dramatic Battlefield Lighting
    const hemi = new THREE.HemisphereLight(0xbdd8ff, 0x263522, 1.0);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffe7c2, 2.3);
    sun.position.set(8, 14, 9);
    if (!isSoftwareGl) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.left = -12;
      sun.shadow.camera.right = 12;
      sun.shadow.camera.top = 10;
      sun.shadow.camera.bottom = -10;
      sun.shadow.bias = -0.0005;
    }
    scene.add(sun);

    const clashGlow = new THREE.PointLight(0xf59e0b, 1.8, 12);
    clashGlow.position.set(0, 2.2, 0.8);
    scene.add(clashGlow);

    // Terrain Slab + Cobblestone Clash Road + Defender Fortification Gatehouse
    const groundGeo = new THREE.BoxGeometry(26, 0.4, 16);
    const groundMat = new THREE.MeshStandardMaterial({ color: 0x2f4d2c, roughness: 0.92 });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.y = -0.2;
    ground.receiveShadow = true;
    scene.add(ground);

    const roadGeo = new THREE.PlaneGeometry(24, 5.2);
    roadGeo.rotateX(-Math.PI / 2);
    const roadMat = new THREE.MeshStandardMaterial({ color: 0x3b4250, roughness: 0.86 });
    const road = new THREE.Mesh(roadGeo, roadMat);
    road.position.y = 0.01;
    road.receiveShadow = true;
    scene.add(road);

    // Defender Castle Gatehouse Backdrop
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x5c6472, roughness: 0.72 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.75, roughness: 0.25 });
    const wallGeo = new THREE.BoxGeometry(1.4, 3.2, 8.6);
    const towerGeo = new THREE.CylinderGeometry(0.85, 0.95, 4.4, 12);
    const roofGeo = new THREE.ConeGeometry(1.05, 1.4, 12);
    const wallMesh = new THREE.Mesh(wallGeo, wallMat);
    wallMesh.position.set(7.2, 1.6, 0);
    wallMesh.castShadow = true;
    wallMesh.receiveShadow = true;
    scene.add(wallMesh);

    for (const zSide of [-3.8, 3.8]) {
      const tower = new THREE.Mesh(towerGeo, wallMat);
      tower.position.set(6.8, 2.2, zSide);
      tower.castShadow = true;
      const roof = new THREE.Mesh(roofGeo, trimMat);
      roof.position.set(6.8, 5.1, zSide);
      scene.add(tower, roof);
    }

    // Attacker & Defender Hero Rigs
    let atkHeroId: HeroId = battleRef.current.attacker.heroId || 'aldric';
    let defHeroId: HeroId = battleRef.current.defender.heroId || 'lionheart';
    let atkRig: HeroRigHandle = buildHeroRig(atkHeroId, 0.95);
    atkRig.root.position.set(-2.35, 0, 0);
    atkRig.root.rotation.y = Math.PI * 0.5;
    scene.add(atkRig.root);

    let defRig: HeroRigHandle = buildHeroRig(defHeroId, 0.95);
    defRig.root.position.set(2.35, 0, 0);
    defRig.root.rotation.y = -Math.PI * 0.5;
    scene.add(defRig.root);

    // Miniature Troop Squads (14 per side represented cleanly via InstancedMesh)
    const squadMax = 16;
    const soldierGeo = new THREE.CapsuleGeometry(0.14, 0.34, 4, 8);
    const atkSquadMat = new THREE.MeshStandardMaterial({
      color: battleRef.current.attacker.bannerColor || '#D4AF37',
      metalness: 0.45,
      roughness: 0.4,
    });
    const defSquadMat = new THREE.MeshStandardMaterial({
      color: battleRef.current.defender.bannerColor || '#DC2626',
      metalness: 0.45,
      roughness: 0.4,
    });
    const atkSquad = new THREE.InstancedMesh(soldierGeo, atkSquadMat, squadMax);
    const defSquad = new THREE.InstancedMesh(soldierGeo, defSquadMat, squadMax);
    atkSquad.castShadow = true;
    defSquad.castShadow = true;
    scene.add(atkSquad, defSquad);

    // War Wyrm Model (soars above attacker if dragonLevel > 0)
    const wyrmGroup = new THREE.Group();
    const wyrmBodyGeo = new THREE.ConeGeometry(0.42, 1.8, 8);
    wyrmBodyGeo.rotateX(Math.PI * 0.5);
    const wyrmWingGeo = new THREE.PlaneGeometry(2.6, 0.9);
    const wyrmMat = new THREE.MeshStandardMaterial({
      color: battleRef.current.attacker.dragonAspect === 'ice' ? 0x38bdf8 : 0xea580c,
      emissive: battleRef.current.attacker.dragonAspect === 'ice' ? 0x0284c7 : 0x9a3412,
      emissiveIntensity: 0.65,
      metalness: 0.4,
      roughness: 0.35,
      side: THREE.DoubleSide,
    });
    const wyrmBody = new THREE.Mesh(wyrmBodyGeo, wyrmMat);
    const wyrmWing = new THREE.Mesh(wyrmWingGeo, wyrmMat);
    wyrmWing.rotation.x = -Math.PI * 0.5;
    wyrmGroup.add(wyrmBody, wyrmWing);
    scene.add(wyrmGroup);

    // Wyrm Breath Beam Cone
    const breathGeo = new THREE.ConeGeometry(0.95, 5.2, 12, 1, true);
    breathGeo.rotateZ(-Math.PI * 0.5);
    const breathMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    });
    const breathMesh = new THREE.Mesh(breathGeo, breathMat);
    breathMesh.position.set(0.8, 2.1, 0);
    scene.add(breathMesh);

    // Arrow / Spell Projectiles
    const boltCount = 14;
    const boltGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.52, 6);
    boltGeo.rotateZ(Math.PI * 0.5);
    const boltMat = new THREE.MeshBasicMaterial({ color: 0xfde68a });
    const bolts = new THREE.InstancedMesh(boltGeo, boltMat, boltCount);
    scene.add(bolts);

    const dummy = new THREE.Object3D();
    let lastPreset: BattleCameraPreset = presetRef.current;

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => setContextLost(false);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(240, Math.floor(entry.contentRect.width));
        const h = Math.max(180, Math.floor(entry.contentRect.height));
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      }
    });
    ro.observe(container);

    const timer = new THREE.Timer();
    let disposed = false;
    let frameId = 0;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext();
      const sync = (gl as WebGL2RenderingContext).fenceSync?.(
        (gl as WebGL2RenderingContext).SYNC_GPU_COMMANDS_COMPLETE,
        0
      );
      if (!sync) {
        frameId = window.setTimeout(cb, 32);
        return;
      }
      gl.flush();
      let polls = 0;
      const poll = () => {
        if (disposed) {
          (gl as WebGL2RenderingContext).deleteSync(sync);
          return;
        }
        const status = (gl as WebGL2RenderingContext).clientWaitSync(sync, 0, 0);
        if (status !== (gl as WebGL2RenderingContext).TIMEOUT_EXPIRED) {
          (gl as WebGL2RenderingContext).deleteSync(sync);
          frameId = window.setTimeout(cb, 16);
        } else if (++polls < 20) {
          frameId = window.setTimeout(poll, 4);
        } else {
          (gl as WebGL2RenderingContext).deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 4);
    };

    const tick = () => {
      if (disposed) return;
      timer.update();
      const elapsed = timer.getElapsed();
      const curBattle = battleRef.current;

      // Hot-swap hero rigs if active battle selection changed
      const nextAtkHero: HeroId = curBattle.attacker.heroId || 'aldric';
      if (nextAtkHero !== atkHeroId) {
        scene.remove(atkRig.root);
        disposeHeroRig(atkRig);
        atkHeroId = nextAtkHero;
        atkRig = buildHeroRig(atkHeroId, 0.95);
        atkRig.root.position.set(-2.35, 0, 0);
        atkRig.root.rotation.y = Math.PI * 0.5;
        scene.add(atkRig.root);
      }

      const nextDefHero: HeroId = curBattle.defender.heroId || 'lionheart';
      if (nextDefHero !== defHeroId) {
        scene.remove(defRig.root);
        disposeHeroRig(defRig);
        defHeroId = nextDefHero;
        defRig = buildHeroRig(defHeroId, 0.95);
        defRig.root.position.set(2.35, 0, 0);
        defRig.root.rotation.y = -Math.PI * 0.5;
        scene.add(defRig.root);
      }

      // Camera Preset Switching
      if (presetRef.current !== lastPreset) {
        lastPreset = presetRef.current;
        if (lastPreset === 'overview') {
          camera.position.set(0, 6.2, 11.4);
          controls.target.set(0, 1.0, 0);
        } else if (lastPreset === 'attacker') {
          camera.position.set(-5.8, 3.8, 5.4);
          controls.target.set(-1.5, 1.1, 0);
        } else {
          camera.position.set(5.4, 4.1, 5.8);
          controls.target.set(2.0, 1.2, 0);
        }
      }

      // Skill / Round Attack Animation Cadence
      const isFighting = !curBattle.resolved;
      const fx = curBattle.lastRoundFx;
      const fxAge = fx ? (Date.now() - fx.timestamp) / 1000 : 99;
      const atkSkill =
        fx && fx.skillSide === 'attacker' && fxAge >= 0 && fxAge < 1.4
          ? fxAge / 1.4
          : isFighting
            ? ((elapsed * 0.8) % 1) * 0.5
            : 0;
      const defSkill =
        fx && fx.skillSide === 'defender' && fxAge >= 0 && fxAge < 1.4
          ? fxAge / 1.4
          : isFighting
            ? (((elapsed * 0.8 + 0.5) % 1) * 0.5)
            : 0;

      animateHeroRig(atkRig, elapsed, atkSkill, 0);
      animateHeroRig(defRig, elapsed, defSkill, 1.4);

      // Update Troop Formations dynamically based on surviving troop counts
      const atkTotal = totalTroops(curBattle.attacker.currentTroops);
      const defTotal = totalTroops(curBattle.defender.currentTroops);
      const atkVisible = atkTotal <= 0 ? 0 : Math.min(squadMax, Math.max(2, Math.ceil(atkTotal / 45)));
      const defVisible = defTotal <= 0 ? 0 : Math.min(squadMax, Math.max(2, Math.ceil(defTotal / 45)));

      for (let i = 0; i < squadMax; i++) {
        const row = Math.floor(i / 4);
        const col = (i % 4) - 1.5;
        const charge = isFighting ? Math.sin(elapsed * 4.5 + i) * 0.14 : 0;

        if (i < atkVisible) {
          dummy.position.set(-4.0 - row * 0.85 + charge, 0.35 + Math.abs(charge) * 0.4, col * 1.15);
          dummy.scale.setScalar(1);
        } else {
          dummy.position.set(0, -10, 0);
          dummy.scale.setScalar(0.01);
        }
        dummy.updateMatrix();
        atkSquad.setMatrixAt(i, dummy.matrix);

        if (i < defVisible) {
          dummy.position.set(4.0 + row * 0.85 - charge, 0.35 + Math.abs(charge) * 0.4, col * 1.15);
          dummy.scale.setScalar(1);
        } else {
          dummy.position.set(0, -10, 0);
          dummy.scale.setScalar(0.01);
        }
        dummy.updateMatrix();
        defSquad.setMatrixAt(i, dummy.matrix);
      }
      atkSquad.instanceMatrix.needsUpdate = true;
      defSquad.instanceMatrix.needsUpdate = true;

      // War Wyrm Hover & Breath Cone FX
      const hasWyrm = curBattle.attacker.dragonLevel > 0 || curBattle.defender.dragonLevel > 0;
      wyrmGroup.visible = hasWyrm;
      if (hasWyrm) {
        wyrmGroup.position.set(
          -1.8 + Math.sin(elapsed * 1.3) * 0.6,
          3.4 + Math.sin(elapsed * 2.6) * 0.32,
          Math.cos(elapsed * 1.1) * 0.9
        );
        wyrmGroup.rotation.y = Math.PI * 0.5 + Math.sin(elapsed * 1.2) * 0.14;
        wyrmWing.scale.x = 1 + Math.sin(elapsed * 7.2) * 0.18;
      }

      const breathActive = Boolean(fx && fx.dragonBreathDmg > 0 && fxAge >= 0 && fxAge < 1.3);
      if (breathActive) {
        breathMat.color.setHex(
          curBattle.attacker.dragonAspect === 'ice' ? 0x38bdf8 : 0xf97316
        );
        breathMat.opacity = Math.sin((fxAge / 1.3) * Math.PI) * 0.68;
      } else {
        breathMat.opacity = 0;
      }

      // Flying Arrow/Bolt Volleys during Live Combat
      for (let i = 0; i < boltCount; i++) {
        if (!isFighting) {
          dummy.position.set(0, -10, 0);
          dummy.scale.setScalar(0.01);
        } else {
          const fromAtk = i % 2 === 0;
          const prog = (elapsed * 1.45 + i * 0.19) % 1;
          const x = fromAtk ? -4.5 + prog * 9.0 : 4.5 - prog * 9.0;
          const arcY = 0.8 + Math.sin(prog * Math.PI) * 2.2;
          const z = ((i % 5) - 2) * 0.75;
          dummy.position.set(x, arcY, z);
          dummy.rotation.set(0, 0, (fromAtk ? 1 : -1) * Math.cos(prog * Math.PI) * 0.5);
          dummy.scale.setScalar(1);
        }
        dummy.updateMatrix();
        bolts.setMatrixAt(i, dummy.matrix);
      }
      bolts.instanceMatrix.needsUpdate = true;

      controls.update();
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
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      scene.remove(atkRig.root, defRig.root);
      disposeHeroRig(atkRig);
      disposeHeroRig(defRig);
      groundGeo.dispose();
      groundMat.dispose();
      roadGeo.dispose();
      roadMat.dispose();
      wallMat.dispose();
      trimMat.dispose();
      wallGeo.dispose();
      towerGeo.dispose();
      roofGeo.dispose();
      soldierGeo.dispose();
      atkSquadMat.dispose();
      defSquadMat.dispose();
      wyrmBodyGeo.dispose();
      wyrmWingGeo.dispose();
      wyrmMat.dispose();
      breathGeo.dispose();
      breathMat.dispose();
      boltGeo.dispose();
      boltMat.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="relative w-full h-[230px] sm:h-[260px] bg-[#0B0D12] border-b border-white/10 overflow-hidden shrink-0">
      <div
        ref={mountRef}
        className="w-full h-full touch-none cursor-grab active:cursor-grabbing"
      />

      {contextLost && (
        <div className="absolute inset-0 bg-[#0B0D12]/90 flex items-center justify-center z-20">
          <p className="text-xs text-[#D4AF37]">Restoring 3D Battle Arena...</p>
        </div>
      )}

      {/* Floating 3D-Projected Combat Damage Numbers */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden z-10">
        {popups.map((p) => (
          <div
            key={p.id}
            style={{ left: `${p.xPct}%`, top: `${p.yPct}%` }}
            className={`-translate-x-1/2 -translate-y-1/2 absolute font-mono-num text-xs sm:text-sm font-extrabold drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)] animate-bounce ${
              p.tone === 'dragon'
                ? 'text-[#F59E0B]'
                : p.tone === 'skill'
                  ? 'text-[#F0CF65]'
                  : p.tone === 'atk'
                    ? 'text-[#38BDF8]'
                    : 'text-[#FCA5A5]'
            }`}
          >
            {p.text}
          </div>
        ))}
      </div>

      {/* Camera Presets */}
      <div className="absolute top-2.5 left-2.5 flex items-center gap-1 z-10">
        {(
          [
            { id: 'overview', label: 'Overview' },
            { id: 'attacker', label: 'Vanguard' },
            { id: 'defender', label: 'Ramparts' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setPreset(item.id)}
            className={`px-2 py-1 rounded text-[11px] font-semibold border flex items-center gap-1 cursor-pointer ${
              preset === item.id
                ? 'bg-[#D4AF37] border-[#D4AF37] text-[#0B0D12]'
                : 'bg-[#10131B]/90 border-white/15 text-[#ECE6D8] hover:border-[#D4AF37]/60'
            }`}
          >
            <Eye className="w-3 h-3" />
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );
}
