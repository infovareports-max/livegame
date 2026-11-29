import { RotateCcw, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { HERO_CONFIGS, HeroId } from '../../shared/gameTypes';
import { detectSoftwareGl } from '../world3d/threeMaterials';
import { animateHeroRig, buildHeroRig, disposeHeroRig, HeroRigHandle } from './heroRigBuilder';

interface HeroModelCanvasProps {
  heroId: HeroId;
  unlocked: boolean;
  stars: number;
  skillCastNonce: number;
  onTriggerSkill: () => void;
}

export function HeroModelCanvas({
  heroId,
  unlocked,
  stars,
  skillCastNonce,
  onTriggerSkill,
}: HeroModelCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const heroIdRef = useRef<HeroId>(heroId);
  heroIdRef.current = heroId;
  const castStartRef = useRef<number>(-10);
  const resetCamRef = useRef(false);

  useEffect(() => {
    if (skillCastNonce > 0) {
      castStartRef.current = performance.now();
    }
  }, [skillCastNonce]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b0f18);
    scene.fog = new THREE.FogExp2(0x0b0f18, 0.045);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const w0 = container.clientWidth || 420;
    const h0 = container.clientHeight || 340;
    renderer.setSize(w0, h0, false);

    const camera = new THREE.PerspectiveCamera(38, w0 / h0, 0.1, 80);
    camera.position.set(0.35, 1.85, 3.85);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 2.4;
    controls.maxDistance = 6.2;
    controls.minPolarAngle = Math.PI * 0.22;
    controls.maxPolarAngle = Math.PI * 0.56;
    controls.target.set(0, 1.05, 0);
    controls.autoRotate = true;
    controls.autoRotateSpeed = 1.1;
    controls.update();

    // Studio & Fantasy Rim Lighting
    const hemi = new THREE.HemisphereLight(0xc2dcff, 0x261d14, 1.1);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffedd5, 2.4);
    keyLight.position.set(2.8, 4.5, 3.2);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.bias = -0.0004;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x60a5fa, 1.15);
    rimLight.position.set(-3.2, 2.6, -2.6);
    scene.add(rimLight);

    const goldFill = new THREE.PointLight(0xd4af37, 1.4, 8);
    goldFill.position.set(1.4, 0.8, 1.6);
    scene.add(goldFill);

    // Ornate Pedestal Plinth
    const plinthGeo = new THREE.CylinderGeometry(1.15, 1.32, 0.22, 32);
    const plinthTrimGeo = new THREE.TorusGeometry(1.16, 0.032, 10, 48);
    plinthTrimGeo.rotateX(Math.PI / 2);
    const plinthMat = new THREE.MeshStandardMaterial({
      color: 0x1a2232,
      metalness: 0.45,
      roughness: 0.48,
    });
    const plinthTrimMat = new THREE.MeshStandardMaterial({
      color: 0xd4af37,
      metalness: 0.85,
      roughness: 0.22,
    });
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.y = -0.11;
    plinth.receiveShadow = true;
    const plinthTrim = new THREE.Mesh(plinthTrimGeo, plinthTrimMat);
    plinthTrim.position.y = 0.01;
    scene.add(plinth, plinthTrim);

    // Ambient Floating Embers
    const emberCount = 26;
    const emberPos = new Float32Array(emberCount * 3);
    for (let i = 0; i < emberCount; i++) {
      const ang = (i / emberCount) * Math.PI * 2;
      const rad = 0.7 + ((i * 19) % 10) * 0.09;
      emberPos[i * 3] = Math.cos(ang) * rad;
      emberPos[i * 3 + 1] = 0.15 + ((i * 7) % 14) * 0.14;
      emberPos[i * 3 + 2] = Math.sin(ang) * rad;
    }
    const emberGeo = new THREE.BufferGeometry();
    emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
    const emberMat = new THREE.PointsMaterial({
      color: 0xf0cf65,
      size: 0.055,
      transparent: true,
      opacity: 0.75,
    });
    const embers = new THREE.Points(emberGeo, emberMat);
    scene.add(embers);

    let currentHeroId: HeroId = heroIdRef.current;
    let rig: HeroRigHandle = buildHeroRig(currentHeroId, 1.0);
    scene.add(rig.root);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => setContextLost(false);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(200, Math.floor(entry.contentRect.width));
        const h = Math.max(200, Math.floor(entry.contentRect.height));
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

      if (heroIdRef.current !== currentHeroId) {
        scene.remove(rig.root);
        disposeHeroRig(rig);
        currentHeroId = heroIdRef.current;
        rig = buildHeroRig(currentHeroId, 1.0);
        scene.add(rig.root);
      }

      if (resetCamRef.current) {
        camera.position.set(0.35, 1.85, 3.85);
        controls.target.set(0, 1.05, 0);
        resetCamRef.current = false;
      }

      const castElapsedSec = (performance.now() - castStartRef.current) / 1000;
      const castProgress =
        castElapsedSec >= 0 && castElapsedSec < 1.35 ? castElapsedSec / 1.35 : 0;

      animateHeroRig(rig, elapsed, castProgress);

      embers.rotation.y = elapsed * 0.25;
      embers.position.y = Math.sin(elapsed * 1.4) * 0.08;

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
      scene.remove(rig.root);
      disposeHeroRig(rig);
      plinthGeo.dispose();
      plinthTrimGeo.dispose();
      plinthMat.dispose();
      plinthTrimMat.dispose();
      emberGeo.dispose();
      emberMat.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const cfg = HERO_CONFIGS[heroId];

  return (
    <div className="relative w-full h-[300px] sm:h-[340px] rounded-xl overflow-hidden border border-[#D4AF37]/35 bg-[#0B0F18] shadow-xl">
      <div
        ref={mountRef}
        className="w-full h-full touch-none cursor-grab active:cursor-grabbing"
      />

      {contextLost && (
        <div className="absolute inset-0 bg-[#0B0D12]/90 flex items-center justify-center z-20">
          <p className="text-xs text-[#D4AF37] font-display">Restoring 3D Hero Graphics...</p>
        </div>
      )}

      {/* Top Overlay: Hero Name & Rank */}
      <div className="absolute top-3 left-3 right-3 flex items-start justify-between gap-2 pointer-events-none z-10">
        <div className="px-2.5 py-1.5 rounded-lg bg-[#0B0D12]/85 border border-white/10">
          <div className="text-[10px] font-semibold text-[#D4AF37]">
            {cfg.rarity} · {cfg.gender === 'female' ? 'Heroine' : 'Warrior'}
          </div>
          <div className="font-display text-sm font-bold text-[#ECE6D8]">{cfg.name}</div>
        </div>
        <div className="px-2.5 py-1 rounded-lg bg-[#0B0D12]/85 border border-white/10 text-[11px] font-mono-num text-[#F0CF65]">
          {unlocked ? `${'★'.repeat(Math.max(1, stars))}` : 'Locked Preview'}
        </div>
      </div>

      {/* Bottom Controls: Cast Skill Animation & Reset Camera */}
      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 z-10">
        <button
          type="button"
          onClick={() => {
            resetCamRef.current = true;
          }}
          className="px-2.5 py-1.5 rounded-lg bg-[#151A24]/95 border border-white/15 text-[11px] text-[#ECE6D8] hover:border-[#D4AF37] flex items-center gap-1 cursor-pointer"
        >
          <RotateCcw className="w-3 h-3 text-[#D4AF37]" />
          Reset Angle
        </button>

        <button
          type="button"
          onClick={onTriggerSkill}
          className="px-3 py-1.5 rounded-lg bg-[#D4AF37] hover:bg-[#F0CF65] text-[#0B0D12] text-xs font-semibold flex items-center gap-1.5 shadow-lg cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5" />
          Preview {cfg.skillName}
        </button>
      </div>
    </div>
  );
}
