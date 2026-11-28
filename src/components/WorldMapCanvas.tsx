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
  Plus,
  RotateCcw,
  Shield,
  Snowflake,
  Swords,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  ARTWORK_PATHS,
  Empire,
  HeroId,
  MAP_SIZE,
  MapTile,
  MissionType,
  RealmSnapshot,
  totalTroops,
  TroopBag,
} from '../shared/gameTypes';
import { MarchComposerModal } from './MarchComposerModal';
import { ResilientImage } from './ResilientImage';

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
}

const THRONE_CENTER = Math.floor(MAP_SIZE / 2); // (48, 48)

function drawCrownEmblem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  fill: string,
  stroke: string
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.moveTo(-8, 5);
  ctx.lineTo(-10, -4);
  ctx.lineTo(-4, 0);
  ctx.lineTo(0, -7);
  ctx.lineTo(4, 0);
  ctx.lineTo(10, -4);
  ctx.lineTo(8, 5);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();
}

function drawDragonWingEmblem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  fill: string,
  stroke: string
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.moveTo(0, -7);
  ctx.lineTo(9, -3);
  ctx.lineTo(6, 4);
  ctx.lineTo(0, 8);
  ctx.lineTo(-6, 4);
  ctx.lineTo(-9, -3);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-4, -1);
  ctx.lineTo(0, 3);
  ctx.lineTo(4, -1);
  ctx.strokeStyle = '#0B0D12';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();
}

function drawPatrolSentinel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  bannerColor: string,
  stridePhase: number,
  facingRight: boolean
) {
  const bob = Math.abs(Math.sin(stridePhase)) * 1.8;
  ctx.save();
  ctx.translate(x, y - bob);
  if (!facingRight) ctx.scale(-1, 1);

  // Ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.ellipse(0, 5.5 + bob, 4.5, 1.8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Animated legs
  const legSwing = Math.sin(stridePhase) * 2.1;
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-1.2, 1.5);
  ctx.lineTo(-1.2 - legSwing, 5);
  ctx.moveTo(1.2, 1.5);
  ctx.lineTo(1.2 + legSwing, 5);
  ctx.stroke();

  // Armored torso + cloak
  ctx.fillStyle = bannerColor;
  ctx.beginPath();
  ctx.roundRect(-2.6, -3.2, 5.2, 5.2, 1.5);
  ctx.fill();

  // Helmet & visor
  ctx.fillStyle = '#E2E8F0';
  ctx.beginPath();
  ctx.arc(0, -5, 2.3, 0, Math.PI * 2);
  ctx.fill();

  // Plume crest
  ctx.fillStyle = bannerColor;
  ctx.fillRect(-1, -8, 2.5, 1.8);

  // Shield & Lance
  ctx.fillStyle = '#1E293B';
  ctx.strokeStyle = '#D4AF37';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(1.5, -2.5, 3, 4.2, 1);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-2.5, 2);
  ctx.lineTo(-2.5, -8.5);
  ctx.stroke();

  ctx.restore();
}

function drawFlyingWyrm(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  isIce: boolean,
  now: number
) {
  const wingFlap = Math.sin(now / 120) * 6.5;
  const bodyColor = isIce ? '#38BDF8' : '#F59E0B';
  const glowColor = isIce ? 'rgba(56, 189, 248, 0.35)' : 'rgba(245, 158, 11, 0.35)';

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  // Ember/Frost aura
  ctx.fillStyle = glowColor;
  ctx.beginPath();
  ctx.arc(0, 0, 14, 0, Math.PI * 2);
  ctx.fill();

  // Flapping Wings
  ctx.fillStyle = isIce ? '#0284C7' : '#B45309';
  ctx.strokeStyle = bodyColor;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(2, 0);
  ctx.lineTo(-5, -10 - wingFlap);
  ctx.lineTo(-9, -2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(2, 0);
  ctx.lineTo(-5, 10 + wingFlap);
  ctx.lineTo(-9, 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Wyrm Spine & Head
  ctx.fillStyle = bodyColor;
  ctx.beginPath();
  ctx.moveTo(10, 0);
  ctx.lineTo(-10, -2.8);
  ctx.lineTo(-14, 0);
  ctx.lineTo(-10, 2.8);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

export function WorldMapCanvas({
  snapshot,
  playerEmpire,
  onDispatchMarch,
  onRecallMarch,
  onCreateRally,
  onOpenBattle,
}: WorldMapCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const snapshotRef = useRef<RealmSnapshot>(snapshot);
  snapshotRef.current = snapshot;

  const playerEmpireRef = useRef<Empire>(playerEmpire);
  playerEmpireRef.current = playerEmpire;

  const spritesRef = useRef<{
    castle: HTMLImageElement | null;
    throne: HTMLImageElement | null;
    dragon: HTMLImageElement | null;
  }>({ castle: null, throne: null, dragon: null });

  useEffect(() => {
    const loadImg = (src: string, onReady: (img: HTMLImageElement) => void) => {
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.onload = () => onReady(img);
      img.src = src;
    };
    loadImg(ARTWORK_PATHS.mapCastle, (img) => {
      spritesRef.current.castle = img;
    });
    loadImg(ARTWORK_PATHS.mapThrone, (img) => {
      spritesRef.current.throne = img;
    });
    loadImg(ARTWORK_PATHS.warDragon, (img) => {
      spritesRef.current.dragon = img;
    });
  }, []);

  const cameraRef = useRef<{ x: number; y: number; zoom: number }>({
    x: playerEmpire.x,
    y: playerEmpire.y,
    zoom: 64,
  });

  const dragRef = useRef<{
    dragging: boolean;
    startX: number;
    startY: number;
    camStartX: number;
    camStartY: number;
    moved: boolean;
  }>({
    dragging: false,
    startX: 0,
    startY: 0,
    camStartX: 0,
    camStartY: 0,
    moved: false,
  });

  const [selectedCoord, setSelectedCoord] = useState<{ x: number; y: number }>({
    x: THRONE_CENTER,
    y: THRONE_CENTER,
  });
  const selectedCoordRef = useRef(selectedCoord);
  selectedCoordRef.current = selectedCoord;

  const hoveredCoordRef = useRef<{ x: number; y: number } | null>(null);
  const [hoveredTileInfo, setHoveredTileInfo] = useState<{
    x: number;
    y: number;
    label: string;
  } | null>(null);

  const [drawerOpen, setDrawerOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [composerState, setComposerState] = useState<{
    mode: 'march' | 'rally';
    mission: MissionType;
  } | null>(null);

  const centerOn = (tx: number, ty: number) => {
    cameraRef.current.x = tx;
    cameraRef.current.y = ty;
    setSelectedCoord({ x: tx, y: ty });
  };

  // High-FPS 2D World Map & Minimap Render Loop
  useEffect(() => {
    let animId = 0;

    const drawRoundedClipImage = (
      ctx: CanvasRenderingContext2D,
      img: HTMLImageElement,
      x: number,
      y: number,
      size: number,
      radius: number
    ) => {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x, y, size, size, radius);
      ctx.clip();
      ctx.drawImage(img, x, y, size, size);
      ctx.restore();
    };

    const render = () => {
      const canvas = canvasRef.current;
      if (!canvas) {
        animId = requestAnimationFrame(render);
        return;
      }
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      if (
        canvas.width !== Math.floor(rect.width * dpr) ||
        canvas.height !== Math.floor(rect.height * dpr)
      ) {
        canvas.width = Math.floor(rect.width * dpr);
        canvas.height = Math.floor(rect.height * dpr);
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        animId = requestAnimationFrame(render);
        return;
      }

      const snap = snapshotRef.current;
      const pEmp = playerEmpireRef.current;
      const cam = cameraRef.current;
      const sel = selectedCoordRef.current;
      const hov = hoveredCoordRef.current;
      const now = Date.now();
      const w = rect.width;
      const h = rect.height;

      // Shared pulse & hover oscillation curves
      const pulsePhase = 0.5 + 0.5 * Math.sin(now / 650);
      const fastPulse = 0.5 + 0.5 * Math.sin(now / 360);
      const castleHoverY = Math.sin(now / 480) * 3.5;
      const dragonHoverY = Math.sin(now / 360) * 4.2;

      ctx.save();
      ctx.scale(dpr, dpr);

      // Atmospheric Obsidian Cartographic Terrain Base
      const bgGrad = ctx.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, Math.max(w, h) * 0.78);
      bgGrad.addColorStop(0, '#131924');
      bgGrad.addColorStop(1, '#080A0F');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      const tileSize = cam.zoom;
      const worldOffsetX = w / 2 - (cam.x + 0.5) * tileSize;
      const worldOffsetY = h / 2 - (cam.y + 0.5) * tileSize;

      const allianceColors = new Map<string, string>();
      const allianceTags = new Map<string, string>();
      for (const al of snap.alliances) {
        allianceColors.set(al.id, al.color);
        allianceTags.set(al.id, al.tag);
      }
      const empireMap = new Map<string, Empire>();
      for (const e of snap.empires) {
        empireMap.set(e.id, e);
      }

      // Imperial Stone Roads radiating from Central Throne (48, 48) to the 8 Sanctuaries
      const roadTargets = [
        { x: 24, y: 24 },
        { x: 72, y: 24 },
        { x: 24, y: 72 },
        { x: 72, y: 72 },
        { x: 48, y: 18 },
        { x: 48, y: 78 },
        { x: 18, y: 48 },
        { x: 78, y: 48 },
      ];
      ctx.save();
      ctx.strokeStyle = 'rgba(212, 175, 55, 0.11)';
      ctx.lineWidth = Math.max(4, tileSize * 0.13);
      ctx.lineCap = 'round';
      for (const rt of roadTargets) {
        ctx.beginPath();
        ctx.moveTo(
          worldOffsetX + (THRONE_CENTER + 0.5) * tileSize,
          worldOffsetY + (THRONE_CENTER + 0.5) * tileSize
        );
        ctx.lineTo(worldOffsetX + (rt.x + 0.5) * tileSize, worldOffsetY + (rt.y + 0.5) * tileSize);
        ctx.stroke();
      }
      ctx.restore();

      const minX = Math.max(0, Math.floor(-worldOffsetX / tileSize) - 1);
      const maxX = Math.min(MAP_SIZE - 1, Math.ceil((w - worldOffsetX) / tileSize) + 1);
      const minY = Math.max(0, Math.floor(-worldOffsetY / tileSize) - 1);
      const maxY = Math.min(MAP_SIZE - 1, Math.ceil((h - worldOffsetY) / tileSize) + 1);

      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          const tile = snap.tiles[y * MAP_SIZE + x];
          if (!tile) continue;
          const px = worldOffsetX + x * tileSize;
          const py = worldOffsetY + y * tileSize;
          const cx = px + tileSize / 2;
          const cy = py + tileSize / 2;

          // Ice & Fire Biome Terrain Shading scaled to 96x96
          const hash = ((x * 73856093) ^ (y * 19349663)) & 255;
          const isFrostRegion = y < 36 && x < 54;
          const isAshfireRegion = x > 56 && y >= 30;
          const distThrone = Math.hypot(x - THRONE_CENTER, y - THRONE_CENTER);

          if (distThrone < 13) {
            ctx.fillStyle = (x + y) % 2 === 0 ? 'rgba(34, 30, 24, 0.62)' : 'rgba(26, 23, 20, 0.62)';
          } else if (isFrostRegion) {
            ctx.fillStyle = (x + y) % 2 === 0 ? 'rgba(20, 32, 46, 0.58)' : 'rgba(15, 25, 38, 0.58)';
          } else if (isAshfireRegion) {
            ctx.fillStyle = (x + y) % 2 === 0 ? 'rgba(34, 22, 22, 0.56)' : 'rgba(26, 17, 19, 0.56)';
          } else {
            ctx.fillStyle = (x + y) % 2 === 0 ? 'rgba(20, 26, 38, 0.55)' : 'rgba(15, 20, 30, 0.55)';
          }
          ctx.fillRect(px, py, tileSize, tileSize);

          // Decorative ambient biome flora / glacial shards / volcanic rocks
          if (tile.type === 'PLAINS' && hash < 44) {
            ctx.fillStyle = isFrostRegion
              ? 'rgba(56, 189, 248, 0.11)'
              : isAshfireRegion
                ? 'rgba(245, 158, 11, 0.09)'
                : 'rgba(16, 185, 129, 0.10)';
            ctx.beginPath();
            ctx.arc(cx - tileSize * 0.12, cy + tileSize * 0.08, tileSize * 0.13, 0, Math.PI * 2);
            ctx.arc(cx + tileSize * 0.12, cy - tileSize * 0.05, tileSize * 0.1, 0, Math.PI * 2);
            ctx.fill();
          } else if (tile.type === 'PLAINS' && hash > 228) {
            ctx.fillStyle = isFrostRegion
              ? 'rgba(186, 230, 253, 0.09)'
              : 'rgba(148, 163, 184, 0.09)';
            ctx.beginPath();
            ctx.moveTo(cx - tileSize * 0.16, cy + tileSize * 0.14);
            ctx.lineTo(cx, cy - tileSize * 0.15);
            ctx.lineTo(cx + tileSize * 0.18, cy + tileSize * 0.14);
            ctx.closePath();
            ctx.fill();
          }

          // Alliance Sovereignty Glow
          if (tile.ownerAllianceId) {
            const col = allianceColors.get(tile.ownerAllianceId) || '#D4AF37';
            ctx.fillStyle = `${col}22`;
            ctx.fillRect(px + 1, py + 1, tileSize - 2, tileSize - 2);
            ctx.strokeStyle = `${col}77`;
            ctx.lineWidth = 1.5;
            ctx.strokeRect(px + 1.5, py + 1.5, tileSize - 3, tileSize - 3);
          }

          // Subtle Cartography Grid Line
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
          ctx.lineWidth = 1;
          ctx.strokeRect(px, py, tileSize, tileSize);

          // Landmarks
          if (tile.type === 'IMPERIAL_THRONE') {
            // Radiant Pulsing Sovereignty Aura
            const haloRadius = tileSize * (0.56 + pulsePhase * 0.14);
            const grad = ctx.createRadialGradient(cx, cy, tileSize * 0.2, cx, cy, haloRadius);
            grad.addColorStop(0, `rgba(240, 207, 101, ${0.35 + pulsePhase * 0.15})`);
            grad.addColorStop(1, 'rgba(212, 175, 55, 0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(cx, cy, haloRadius, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = `rgba(240, 207, 101, ${0.35 + pulsePhase * 0.4})`;
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.arc(cx, cy, tileSize * (0.48 + pulsePhase * 0.08), 0, Math.PI * 2);
            ctx.stroke();

            const spriteSize = tileSize * 0.86;
            if (spritesRef.current.throne) {
              drawRoundedClipImage(
                ctx,
                spritesRef.current.throne,
                cx - spriteSize / 2,
                cy - spriteSize / 2,
                spriteSize,
                10
              );
              ctx.strokeStyle = '#F0CF65';
              ctx.lineWidth = 2.2;
              ctx.beginPath();
              ctx.roundRect(cx - spriteSize / 2, cy - spriteSize / 2, spriteSize, spriteSize, 10);
              ctx.stroke();
            } else {
              ctx.fillStyle = '#D4AF37';
              ctx.beginPath();
              ctx.arc(cx, cy, tileSize * 0.36, 0, Math.PI * 2);
              ctx.fill();
            }

            // Hovering Imperial Crown Emblem above the Throne
            drawCrownEmblem(
              ctx,
              cx,
              cy - spriteSize * 0.56 + castleHoverY,
              Math.max(0.85, tileSize / 72),
              '#F0CF65',
              '#0B0D12'
            );

            // Two animated Imperial Sentinels orbiting the Throne
            if (tileSize >= 42) {
              for (let s = 0; s < 2; s++) {
                const orbitAngle = now / 1400 + s * Math.PI;
                const sx = cx + Math.cos(orbitAngle) * tileSize * 0.44;
                const sy = cy + Math.sin(orbitAngle) * tileSize * 0.36;
                drawPatrolSentinel(ctx, sx, sy, '#F0CF65', now / 120 + s * 2, Math.sin(orbitAngle) < 0);
              }
            }

            // Throne Label
            ctx.fillStyle = 'rgba(11, 13, 18, 0.9)';
            ctx.beginPath();
            ctx.roundRect(cx - tileSize * 0.58, py + tileSize * 0.78, tileSize * 1.16, 17, 4);
            ctx.fill();
            ctx.strokeStyle = '#D4AF37';
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.fillStyle = '#F0CF65';
            ctx.font = '700 10px Cinzel, serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('IMPERIAL THRONE', cx, py + tileSize * 0.78 + 8.5);
          } else if (tile.type === 'SANCTUARY') {
            const ownerColor = tile.ownerAllianceId
              ? allianceColors.get(tile.ownerAllianceId) || '#D4AF37'
              : '#D4AF37';

            // Subtle breathing pulse ring around Sanctuary
            ctx.strokeStyle = `${ownerColor}${Math.round((0.28 + pulsePhase * 0.35) * 255)
              .toString(16)
              .padStart(2, '0')}`;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(cx, cy, tileSize * (0.42 + pulsePhase * 0.06), 0, Math.PI * 2);
            ctx.stroke();

            const spriteSize = tileSize * 0.72;
            if (spritesRef.current.castle) {
              drawRoundedClipImage(
                ctx,
                spritesRef.current.castle,
                cx - spriteSize / 2,
                cy - spriteSize / 2,
                spriteSize,
                8
              );
            }
            ctx.strokeStyle = ownerColor;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(cx - spriteSize / 2, cy - spriteSize / 2, spriteSize, spriteSize, 8);
            ctx.stroke();

            // Hovering Sanctuary Emblem
            drawCrownEmblem(
              ctx,
              cx,
              cy - spriteSize * 0.56 + castleHoverY * 0.85,
              Math.max(0.68, tileSize / 88),
              ownerColor,
              '#0B0D12'
            );

            // Animated Sanctuary Garrison Sentinel
            if (tileSize >= 46) {
              const orbitAngle = now / 1700 + x * 0.4;
              const sx = cx + Math.cos(orbitAngle) * tileSize * 0.39;
              const sy = cy + Math.sin(orbitAngle) * tileSize * 0.32;
              drawPatrolSentinel(ctx, sx, sy, ownerColor, now / 130 + x, Math.sin(orbitAngle) < 0);
            }

            ctx.fillStyle = 'rgba(11, 13, 18, 0.88)';
            ctx.beginPath();
            ctx.roundRect(cx - tileSize * 0.48, py + tileSize * 0.78, tileSize * 0.96, 16, 4);
            ctx.fill();
            ctx.fillStyle = '#ECE6D8';
            ctx.font = '600 9.5px "Plus Jakarta Sans", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(tile.label.split(' ')[0] + ' Keep', cx, py + tileSize * 0.78 + 8);
          } else if (tile.type === 'CITADEL') {
            const owner = tile.ownerEmpireId ? empireMap.get(tile.ownerEmpireId) : null;
            const color = owner?.bannerColor || '#D4AF37';
            const isMine = owner?.id === pEmp.id;
            const isAdminCitadel = Boolean(owner?.isAdminEmpire);
            const spriteSize = tileSize * 0.76;

            // Subtle pulsing aura ring around every Citadel (distinct golden/emerald rotating halo for Admin Citadel)
            const ringScale = 0.44 + pulsePhase * 0.07;
            ctx.strokeStyle = isMine
              ? `rgba(240, 207, 101, ${0.42 + pulsePhase * 0.4})`
              : isAdminCitadel
                ? `rgba(16, 185, 129, ${0.45 + pulsePhase * 0.4})`
                : `${color}${Math.round((0.2 + pulsePhase * 0.28) * 255)
                    .toString(16)
                    .padStart(2, '0')}`;
            ctx.lineWidth = isMine || isAdminCitadel ? 2.2 : 1.4;
            ctx.beginPath();
            ctx.arc(cx, cy, tileSize * ringScale, 0, Math.PI * 2);
            ctx.stroke();

            if (isAdminCitadel) {
              ctx.save();
              ctx.translate(cx, cy);
              ctx.rotate(now / 1800);
              ctx.setLineDash([5, 5]);
              ctx.strokeStyle = owner?.autoPilot ? '#10B981' : '#D4AF37';
              ctx.lineWidth = 1.6;
              ctx.beginPath();
              ctx.arc(0, 0, tileSize * 0.51, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            }

            if (spritesRef.current.castle) {
              drawRoundedClipImage(
                ctx,
                spritesRef.current.castle,
                cx - spriteSize / 2,
                cy - spriteSize / 2,
                spriteSize,
                8
              );
            } else {
              ctx.fillStyle = '#181E2B';
              ctx.fillRect(cx - spriteSize / 2, cy - spriteSize / 2, spriteSize, spriteSize);
            }

            ctx.strokeStyle = isMine ? '#F0CF65' : isAdminCitadel ? '#10B981' : color;
            ctx.lineWidth = isMine || isAdminCitadel ? 2.6 : 1.8;
            ctx.beginPath();
            ctx.roundRect(cx - spriteSize / 2, cy - spriteSize / 2, spriteSize, spriteSize, 8);
            ctx.stroke();

            // Hovering Castle Emblem above Citadel
            const localHover = Math.sin(now / 460 + x * 0.7 + y * 0.5) * 3.2;
            if (isMine || isAdminCitadel) {
              drawCrownEmblem(
                ctx,
                cx,
                cy - spriteSize * 0.58 + localHover,
                Math.max(0.75, tileSize / 82),
                isMine ? '#F0CF65' : '#10B981',
                '#0B0D12'
              );
              if (owner && !owner.dragon.assignedMarchId) {
                const wyrmCol = owner.dragon.aspect === 'ice' ? '#38BDF8' : '#F59E0B';
                ctx.fillStyle = `${wyrmCol}33`;
                ctx.beginPath();
                ctx.arc(cx + spriteSize * 0.44, cy - spriteSize * 0.42 + dragonHoverY * 0.65, 9, 0, Math.PI * 2);
                ctx.fill();
                drawDragonWingEmblem(
                  ctx,
                  cx + spriteSize * 0.44,
                  cy - spriteSize * 0.42 + dragonHoverY * 0.65,
                  0.68,
                  wyrmCol,
                  '#0B0D12'
                );
              }
            } else {
              ctx.save();
              ctx.translate(cx, cy - spriteSize * 0.56 + localHover);
              ctx.fillStyle = color;
              ctx.strokeStyle = '#0B0D12';
              ctx.lineWidth = 1.3;
              ctx.beginPath();
              ctx.moveTo(0, -6);
              ctx.lineTo(5.5, 0);
              ctx.lineTo(0, 6);
              ctx.lineTo(-5.5, 0);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
              ctx.restore();
            }

            // Animated Patrolling Sentinel Character around Citadel
            if (tileSize >= 44) {
              const orbitAngle = now / 1550 + x * 0.9 + y * 0.3;
              const sx = cx + Math.cos(orbitAngle) * tileSize * 0.41;
              const sy = cy + Math.sin(orbitAngle) * tileSize * 0.33;
              drawPatrolSentinel(
                ctx,
                sx,
                sy,
                isMine ? '#F0CF65' : color,
                now / 120 + x,
                Math.sin(orbitAngle) < 0
              );
            }

            // Level Crest Badge (Top-Left of Castle)
            const lv = owner?.buildings.keep.level ?? tile.level;
            ctx.fillStyle = isMine ? '#D4AF37' : isAdminCitadel ? '#10B981' : color;
            ctx.beginPath();
            ctx.roundRect(cx - spriteSize / 2 - 2, cy - spriteSize / 2 - 2, 20, 15, 4);
            ctx.fill();
            ctx.fillStyle = '#0B0D12';
            ctx.font = '700 9px "JetBrains Mono", monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(`L${lv}`, cx - spriteSize / 2 + 8, cy - spriteSize / 2 + 5.5);

            // Auto-Pilot Badge on Admin Citadel
            if (isAdminCitadel && owner?.autoPilot) {
              ctx.fillStyle = '#10B981';
              ctx.beginPath();
              ctx.roundRect(cx + spriteSize / 2 - 26, cy - spriteSize / 2 - 2, 28, 13, 3);
              ctx.fill();
              ctx.fillStyle = '#0B0D12';
              ctx.font = '700 8px "JetBrains Mono", monospace';
              ctx.textAlign = 'center';
              ctx.fillText('AUTO', cx + spriteSize / 2 - 12, cy - spriteSize / 2 + 4.5);
            }

            // Nameplate Banner
            if (owner && tileSize >= 38) {
              const tag = owner.allianceId ? allianceTags.get(owner.allianceId) : null;
              const label = isAdminCitadel
                ? `★ ${owner.name}`
                : tag
                  ? `[${tag}] ${owner.name}`
                  : owner.name;
              const clipped = label.length > 16 ? label.slice(0, 15) + '…' : label;
              ctx.fillStyle = 'rgba(11, 13, 18, 0.88)';
              ctx.beginPath();
              ctx.roundRect(cx - tileSize * 0.5, py + tileSize * 0.78, tileSize, 16, 4);
              ctx.fill();
              ctx.fillStyle = isMine ? '#F0CF65' : isAdminCitadel ? '#10B981' : '#ECE6D8';
              ctx.font = '600 9.5px "Plus Jakarta Sans", sans-serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(clipped, cx, py + tileSize * 0.78 + 8);
            }
          } else if (
            tile.type === 'FARM_NODE' ||
            tile.type === 'TIMBER_NODE' ||
            tile.type === 'IRON_NODE' ||
            tile.type === 'GOLD_NODE'
          ) {
            const nodePalette: Record<string, { col: string; short: string }> = {
              FARM_NODE: { col: '#84CC16', short: 'Farm' },
              TIMBER_NODE: { col: '#10B981', short: 'Wood' },
              IRON_NODE: { col: '#94A3B8', short: 'Iron' },
              GOLD_NODE: { col: '#D4AF37', short: 'Gold' },
            };
            const spec = nodePalette[tile.type];

            ctx.fillStyle = `${spec.col}22`;
            ctx.beginPath();
            ctx.arc(cx, cy - 3, tileSize * 0.27, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = spec.col;
            ctx.lineWidth = 1.6;
            ctx.stroke();

            if (tile.type === 'TIMBER_NODE') {
              ctx.fillStyle = spec.col;
              ctx.beginPath();
              ctx.moveTo(cx, cy - tileSize * 0.2);
              ctx.lineTo(cx + tileSize * 0.14, cy + tileSize * 0.08);
              ctx.lineTo(cx - tileSize * 0.14, cy + tileSize * 0.08);
              ctx.closePath();
              ctx.fill();
            } else if (tile.type === 'IRON_NODE' || tile.type === 'GOLD_NODE') {
              ctx.fillStyle = spec.col;
              ctx.beginPath();
              ctx.moveTo(cx, cy - tileSize * 0.17);
              ctx.lineTo(cx + tileSize * 0.13, cy - 2);
              ctx.lineTo(cx, cy + tileSize * 0.13);
              ctx.lineTo(cx - tileSize * 0.13, cy - 2);
              ctx.closePath();
              ctx.fill();
            } else {
              ctx.fillStyle = spec.col;
              ctx.fillRect(cx - 5, cy - 9, 3, 12);
              ctx.fillRect(cx, cy - 11, 3, 14);
              ctx.fillRect(cx + 5, cy - 8, 3, 11);
            }

            if (tileSize >= 50) {
              ctx.fillStyle = spec.col;
              ctx.font = '600 9px "JetBrains Mono", monospace';
              ctx.textAlign = 'center';
              ctx.fillText(`${spec.short} ${tile.level}`, cx, cy + tileSize * 0.34);
            }
          }

          // Subtle Hover Highlight Reticle
          if (hov && hov.x === x && hov.y === y && !(sel.x === x && sel.y === y)) {
            ctx.strokeStyle = 'rgba(240, 207, 101, 0.45)';
            ctx.lineWidth = 1.6;
            ctx.strokeRect(px + 2, py + 2, tileSize - 4, tileSize - 4);
          }

          // Crisp Target Selection Reticle
          if (sel.x === x && sel.y === y) {
            ctx.strokeStyle = '#F0CF65';
            ctx.lineWidth = 2.5;
            ctx.strokeRect(px + 2, py + 2, tileSize - 4, tileSize - 4);
          }
        }
      }

      // Draw Live Marches with Animated Squad Characters & Flying Fire/Ice Wyrms
      for (const march of snap.marches) {
        const ox = worldOffsetX + (march.originX + 0.5) * tileSize;
        const oy = worldOffsetY + (march.originY + 0.5) * tileSize;
        const tx = worldOffsetX + (march.targetX + 0.5) * tileSize;
        const ty = worldOffsetY + (march.targetY + 0.5) * tileSize;

        const dur = Math.max(1000, march.arrivesAt - march.departedAt);
        const progress = Math.min(1, Math.max(0, (now - march.departedAt) / dur));
        const mx = ox + (tx - ox) * progress;
        const my = oy + (ty - oy) * progress;
        const moveAngle = Math.atan2(ty - oy, tx - ox);
        const facingRight = tx >= ox;

        const isMine = march.empireId === pEmp.id;
        const isAlly = Boolean(pEmp.allianceId && march.allianceId === pEmp.allianceId);
        const lineColor = isMine ? '#D4AF37' : isAlly ? '#10B981' : '#DC2626';

        ctx.save();
        ctx.strokeStyle = lineColor;
        ctx.lineWidth = isMine ? 2.4 : 1.8;
        ctx.setLineDash([7, 5]);
        ctx.lineDashOffset = -(now / 45) % 12;
        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.restore();

        // Animated Marching Warrior Squad (3 soldiers advancing in formation)
        drawPatrolSentinel(ctx, mx - 8, my + 4, lineColor, now / 95, facingRight);
        drawPatrolSentinel(ctx, mx + 8, my + 4, lineColor, now / 95 + 1.5, facingRight);
        drawPatrolSentinel(ctx, mx, my - 3, march.bannerColor || lineColor, now / 95 + 3, facingRight);

        // Hero Vanguard Badge if Hero leads the march
        if (march.heroId) {
          ctx.fillStyle = '#0B0D12';
          ctx.strokeStyle = '#F0CF65';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(mx + 12, my - 10, 6.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#F0CF65';
          ctx.font = '700 8px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('H', mx + 12, my - 9.5);
        }

        if (march.dragonAttached) {
          const isIce = march.dragonAspect === 'ice';
          const wyrmRgba = isIce ? '56, 189, 248' : '245, 158, 11';

          // Trailing ember / frost particles behind the flying Wyrm
          for (let p = 1; p <= 4; p++) {
            const pOffset = p * 8;
            const pxTrail = mx - Math.cos(moveAngle) * pOffset;
            const pyTrail = my - 18 + dragonHoverY - Math.sin(moveAngle) * pOffset;
            ctx.fillStyle = `rgba(${wyrmRgba}, ${0.5 - p * 0.1})`;
            ctx.beginPath();
            ctx.arc(pxTrail, pyTrail, Math.max(1.5, 4 - p * 0.6), 0, Math.PI * 2);
            ctx.fill();
          }

          // Animated Flying Wyrm overhead
          drawFlyingWyrm(ctx, mx, my - 18 + dragonHoverY, moveAngle, isIce, now);
        }

        const remainSec = Math.max(0, Math.ceil((march.arrivesAt - now) / 1000));
        const labelOffset = march.dragonAttached ? -38 + dragonHoverY * 0.4 : -22;
        ctx.fillStyle = 'rgba(11, 13, 18, 0.9)';
        ctx.beginPath();
        ctx.roundRect(mx - 20, my + labelOffset - 7, 40, 14, 4);
        ctx.fill();
        ctx.fillStyle = '#ECE6D8';
        ctx.font = '600 9.5px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${remainSec}s`, mx, my + labelOffset);
      }

      // Active Battles with Animated Clash Sparks
      for (const battle of snap.battles) {
        if (battle.resolved) continue;
        const bx = worldOffsetX + (battle.x + 0.5) * tileSize;
        const by = worldOffsetY + (battle.y + 0.5) * tileSize;
        const pulse = 0.5 + 0.5 * Math.sin(now / 170);

        ctx.strokeStyle = `rgba(220, 38, 38, ${0.45 + pulse * 0.45})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(bx, by, tileSize * (0.42 + pulse * 0.14), 0, Math.PI * 2);
        ctx.stroke();

        // Radiating Spark Burst
        for (let s = 0; s < 6; s++) {
          const ang = (now / 300) + (s * Math.PI) / 3;
          const r1 = tileSize * 0.16;
          const r2 = tileSize * (0.28 + fastPulse * 0.12);
          ctx.strokeStyle = s % 2 === 0 ? '#F59E0B' : '#F0CF65';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(bx + Math.cos(ang) * r1, by + Math.sin(ang) * r1);
          ctx.lineTo(bx + Math.cos(ang) * r2, by + Math.sin(ang) * r2);
          ctx.stroke();
        }

        ctx.fillStyle = '#DC2626';
        ctx.beginPath();
        ctx.roundRect(bx - 26, by - tileSize * 0.45 - 8, 52, 16, 4);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 9px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('BATTLE', bx, by - tileSize * 0.45);
      }

      ctx.restore();

      // Draw Live Interactive Minimap
      const mini = minimapRef.current;
      if (mini) {
        const mCtx = mini.getContext('2d');
        if (mCtx) {
          const mw = mini.width;
          const mh = mini.height;
          const cell = mw / MAP_SIZE;
          mCtx.fillStyle = '#090B10';
          mCtx.fillRect(0, 0, mw, mh);

          // Frost North / Ashfire East subtle quadrant hints on minimap
          mCtx.fillStyle = 'rgba(56, 189, 248, 0.06)';
          mCtx.fillRect(0, 0, mw * 0.56, mh * 0.38);
          mCtx.fillStyle = 'rgba(245, 158, 11, 0.05)';
          mCtx.fillRect(mw * 0.59, mh * 0.31, mw * 0.41, mh * 0.69);

          for (const tile of snap.tiles) {
            if (tile.type === 'PLAINS') continue;
            const mx = tile.x * cell;
            const my = tile.y * cell;
            if (tile.type === 'IMPERIAL_THRONE') {
              mCtx.fillStyle = '#F0CF65';
              mCtx.fillRect(mx - 1.5, my - 1.5, cell + 3, cell + 3);
            } else if (tile.type === 'SANCTUARY') {
              mCtx.fillStyle = '#D4AF37';
              mCtx.fillRect(mx - 0.5, my - 0.5, cell + 1.5, cell + 1.5);
            } else if (tile.type === 'CITADEL') {
              const owner = tile.ownerEmpireId ? empireMap.get(tile.ownerEmpireId) : null;
              mCtx.fillStyle = owner?.id === pEmp.id ? '#FFFFFF' : owner?.bannerColor || '#DC2626';
              mCtx.fillRect(mx - 0.5, my - 0.5, cell + 2, cell + 2);
            } else {
              mCtx.fillStyle = 'rgba(16, 185, 129, 0.45)';
              mCtx.fillRect(mx, my, Math.max(1.5, cell), Math.max(1.5, cell));
            }
          }

          // Camera Viewport Box on Minimap
          const viewTilesX = w / tileSize;
          const viewTilesY = h / tileSize;
          const vx = (cam.x - viewTilesX / 2) * cell;
          const vy = (cam.y - viewTilesY / 2) * cell;
          mCtx.strokeStyle = 'rgba(240, 207, 101, 0.85)';
          mCtx.lineWidth = 1.2;
          mCtx.strokeRect(vx, vy, viewTilesX * cell, viewTilesY * cell);
        }
      }

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current = {
      dragging: true,
      startX: e.clientX,
      startY: e.clientY,
      camStartX: cameraRef.current.x,
      camStartY: cameraRef.current.y,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current.dragging) {
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      if (Math.hypot(dx, dy) > 5) dragRef.current.moved = true;
      const zoom = cameraRef.current.zoom;
      cameraRef.current.x = Math.max(0, Math.min(MAP_SIZE - 1, dragRef.current.camStartX - dx / zoom));
      cameraRef.current.y = Math.max(0, Math.min(MAP_SIZE - 1, dragRef.current.camStartY - dy / zoom));
      return;
    }

    if (!canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const cam = cameraRef.current;
    const worldOffsetX = rect.width / 2 - (cam.x + 0.5) * cam.zoom;
    const worldOffsetY = rect.height / 2 - (cam.y + 0.5) * cam.zoom;
    const tx = Math.floor((px - worldOffsetX) / cam.zoom);
    const ty = Math.floor((py - worldOffsetY) / cam.zoom);

    if (tx >= 0 && tx < MAP_SIZE && ty >= 0 && ty < MAP_SIZE) {
      const prev = hoveredCoordRef.current;
      if (!prev || prev.x !== tx || prev.y !== ty) {
        hoveredCoordRef.current = { x: tx, y: ty };
        const tile = snapshot.tiles[ty * MAP_SIZE + tx];
        if (tile) {
          setHoveredTileInfo({ x: tx, y: ty, label: tile.label });
        }
      }
    } else if (hoveredCoordRef.current) {
      hoveredCoordRef.current = null;
      setHoveredTileInfo(null);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const wasClick = !dragRef.current.moved;
    dragRef.current.dragging = false;
    if (!wasClick || !canvasRef.current) return;

    const rect = canvasRef.current.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;
    const cam = cameraRef.current;
    const worldOffsetX = rect.width / 2 - (cam.x + 0.5) * cam.zoom;
    const worldOffsetY = rect.height / 2 - (cam.y + 0.5) * cam.zoom;

    const tx = Math.floor((clickX - worldOffsetX) / cam.zoom);
    const ty = Math.floor((clickY - worldOffsetY) / cam.zoom);
    if (tx >= 0 && tx < MAP_SIZE && ty >= 0 && ty < MAP_SIZE) {
      setSelectedCoord({ x: tx, y: ty });
      setDrawerOpen(true);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const delta = e.deltaY > 0 ? -6 : 6;
    cameraRef.current.zoom = Math.max(30, Math.min(124, cameraRef.current.zoom + delta));
  };

  const handleMinimapClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.floor(((e.clientX - rect.left) / rect.width) * MAP_SIZE);
    const ny = Math.floor(((e.clientY - rect.top) / rect.height) * MAP_SIZE);
    cameraRef.current.x = Math.max(0, Math.min(MAP_SIZE - 1, nx));
    cameraRef.current.y = Math.max(0, Math.min(MAP_SIZE - 1, ny));
  };

  const selectedTile: MapTile =
    snapshot.tiles[selectedCoord.y * MAP_SIZE + selectedCoord.x] ?? snapshot.tiles[0];
  const tileOwner = selectedTile.ownerEmpireId
    ? snapshot.empires.find((e) => e.id === selectedTile.ownerEmpireId) ?? null
    : null;
  const tileAlliance = selectedTile.ownerAllianceId
    ? snapshot.alliances.find((a) => a.id === selectedTile.ownerAllianceId) ?? null
    : null;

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

  const tileArtwork =
    selectedTile.type === 'IMPERIAL_THRONE'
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
      {/* Full-Bleed Interactive 2D World Map Stage */}
      <div className="flex-1 relative min-h-0 bg-[#080A0F]">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={() => {
            dragRef.current.dragging = false;
            hoveredCoordRef.current = null;
            setHoveredTileInfo(null);
          }}
          onWheel={handleWheel}
          className="w-full h-full block cursor-grab active:cursor-grabbing touch-none"
        />

        {/* Top-Left Camera Navigation */}
        <div className="absolute top-2.5 left-2.5 sm:top-4 sm:left-4 right-2.5 sm:right-auto flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => centerOn(playerEmpire.x, playerEmpire.y)}
            className="px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-lg bg-[#151A24]/90 backdrop-blur-md border border-[#D4AF37]/40 text-[11px] sm:text-xs font-medium text-[#ECE6D8] hover:border-[#D4AF37] flex items-center gap-1.5 shadow-lg cursor-pointer"
          >
            <Castle className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span className="hidden sm:inline">
              My Citadel ({playerEmpire.x}, {playerEmpire.y})
            </span>
            <span className="sm:hidden">My Citadel</span>
          </button>
          <button
            type="button"
            onClick={() => centerOn(THRONE_CENTER, THRONE_CENTER)}
            className="px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-lg bg-[#151A24]/90 backdrop-blur-md border border-white/15 text-[11px] sm:text-xs font-medium text-[#ECE6D8] hover:border-[#D4AF37] flex items-center gap-1.5 shadow-lg cursor-pointer"
          >
            <Crown className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span className="hidden sm:inline">
              Imperial Throne ({THRONE_CENTER}, {THRONE_CENTER})
            </span>
            <span className="sm:hidden">Throne</span>
          </button>
          <div className="flex items-center rounded-lg bg-[#151A24]/90 backdrop-blur-md border border-white/15 overflow-hidden shadow-lg">
            <button
              type="button"
              onClick={() => {
                cameraRef.current.zoom = Math.max(30, cameraRef.current.zoom - 10);
              }}
              aria-label="Zoom out"
              className="p-1.5 sm:p-2 text-[#989EA9] hover:text-[#ECE6D8] cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                cameraRef.current.zoom = Math.min(124, cameraRef.current.zoom + 10);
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
              className="px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg bg-[#D4AF37] text-[#0B0D12] text-[11px] sm:text-xs font-semibold flex items-center gap-1 shadow-lg cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Inspector
            </button>
          )}
        </div>

        {/* Hovered Sector Readout */}
        {hoveredTileInfo && (
          <div className="hidden sm:flex items-center gap-2 absolute top-16 left-4 px-3 py-1.5 rounded-lg bg-[#0B0D12]/85 backdrop-blur-md border border-white/10 text-[11px] text-[#ECE6D8] pointer-events-none">
            <span className="font-mono-num text-[#D4AF37]">
              ({hoveredTileInfo.x}, {hoveredTileInfo.y})
            </span>
            <span aria-hidden="true" className="text-white/25">
              ·
            </span>
            <span>{hoveredTileInfo.label}</span>
          </div>
        )}

        {/* Top-Right Interactive Minimap */}
        <div className="hidden sm:flex flex-col gap-1.5 absolute top-4 right-4 p-2 rounded-xl bg-[#151A24]/90 backdrop-blur-md border border-[#D4AF37]/30 shadow-xl">
          <div className="flex items-center justify-between text-[10px] text-[#989EA9] px-0.5">
            <span className="font-display font-semibold text-[#D4AF37]">Realm Radar</span>
            <span className="font-mono-num">
              {MAP_SIZE}×{MAP_SIZE}
            </span>
          </div>
          <canvas
            ref={minimapRef}
            width={136}
            height={136}
            onClick={handleMinimapClick}
            className="rounded border border-white/10 cursor-crosshair block"
            title="Click anywhere to jump camera"
          />
        </div>

        {/* Bottom-Right Clean Map Legend */}
        <div className="hidden md:flex items-center gap-3 absolute bottom-4 right-4 px-3.5 py-2 rounded-lg bg-[#151A24]/90 backdrop-blur-md border border-white/10 text-[11px] text-[#989EA9]">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#F0CF65]" />
            Your Citadel
          </span>
          <span aria-hidden="true">·</span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#DC2626]" />
            Rival Castle
          </span>
          <span aria-hidden="true">·</span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#10B981]" />
            Resource Vein
          </span>
          <span aria-hidden="true">·</span>
          <span>Drag map to pan · Scroll to zoom</span>
        </div>

        {/* Bottom-Left Active Marches Tracker */}
        {playerMarches.length > 0 && (
          <div className="absolute bottom-3 left-3 sm:bottom-4 sm:left-4 w-64 sm:w-80 max-w-[calc(100%-1.5rem)] bg-[#151A24]/95 backdrop-blur-md border border-[#D4AF37]/30 rounded-xl p-2.5 sm:p-3 space-y-2 shadow-xl">
            <div className="flex items-center justify-between text-xs">
              <span className="font-display font-semibold text-[#D4AF37]">
                Active Legions ({playerMarches.length})
              </span>
              <span className="text-[11px] text-[#989EA9]">Tap to track</span>
            </div>
            <div className="space-y-1.5 max-h-28 sm:max-h-36 overflow-y-auto">
              {playerMarches.map((m) => {
                const eta = Math.max(0, Math.ceil((m.arrivesAt - Date.now()) / 1000));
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
                        {totalTroops(m.troops)} troops · ETA {eta}s
                      </div>
                    </button>
                    {!m.returning && (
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

      {/* Collapsible Sector Tactical Drawer (Slide-Up Bottom Sheet on Mobile, Side Panel on Desktop) */}
      {drawerOpen && (
        <aside className="fixed inset-x-0 bottom-14 max-h-[60dvh] z-30 rounded-t-2xl border-t border-[#D4AF37]/35 shadow-2xl lg:static lg:max-h-none lg:rounded-none lg:z-auto lg:w-[360px] lg:border-t-0 lg:border-l lg:border-white/10 bg-[#10131B] overflow-y-auto shrink-0 flex flex-col">
          {/* Painted Landmark Header */}
          <div className="relative h-28 sm:h-36 bg-[#0B0D12] shrink-0">
            <ResilientImage
              src={tileArtwork}
              alt={selectedTile.label}
              className="w-full h-full object-cover"
              fallbackLabel={selectedTile.label}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#10131B] via-[#10131B]/45 to-transparent" />
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              title="Collapse panel for larger map"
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
                  {selectedTile.type.replace('_', ' ')}
                </span>
              </div>
              <h2 className="font-display text-lg font-bold text-[#ECE6D8] truncate">
                {selectedTile.label}
              </h2>
            </div>
          </div>

          <div className="p-5 space-y-5 flex-1">
            {selectedTile.buffText && (
              <p className="text-xs text-[#D4AF37] bg-[#151A24] px-3 py-2 rounded-lg border border-[#D4AF37]/25">
                {selectedTile.buffText}
              </p>
            )}

            {/* Sovereignty & Tactical Odds */}
            <div className="p-4 rounded-xl bg-[#151A24] border border-white/10 space-y-2.5 text-xs">
              <div className="flex justify-between">
                <span className="text-[#989EA9]">Sovereign Owner</span>
                <span className="text-[#ECE6D8] font-medium">
                  {tileOwner
                    ? tileOwner.name
                    : selectedTile.type === 'SANCTUARY' || selectedTile.type === 'IMPERIAL_THRONE'
                      ? 'Neutral Guard'
                      : 'Unclaimed Wilds'}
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
                  <span className={`font-semibold ${oddsLabel ? oddsColor : ''}`}>
                    {oddsLabel} ({enemyEstimatedTotal} garrison)
                  </span>
                </div>
              )}
            </div>

            {/* Active Battle Alert on Tile */}
            {activeBattleOnTile && (
              <div className="p-4 rounded-xl bg-[#DC2626]/15 border border-[#DC2626]/50 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#DC2626]">ACTIVE COMBAT CLASH</span>
                  <span className="font-mono-num text-[#ECE6D8]">Round {activeBattleOnTile.round}</span>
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

            {/* Tactical Actions */}
            <div className="space-y-2.5">
              {isOwnTile && (
                <p className="text-xs text-[#989EA9] leading-relaxed">
                  Your fortified Citadel stands ready. Click any glowing Resource Vein to gather supplies, or select a rival Castle or Sanctuary to launch a Siege!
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

              {(isOwnTile ? false : isAllyTile) && (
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
                    onClick={() => setComposerState({ mode: 'march', mission: 'ATTACK' })}
                    className="w-full py-2.5 px-4 rounded-lg bg-[#DC2626] hover:bg-[#EF4444] text-white text-xs font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Swords className="w-3.5 h-3.5" />
                    Launch Siege Attack
                  </button>

                  <button
                    type="button"
                    disabled={!playerEmpire.allianceId}
                    onClick={() => setComposerState({ mode: 'rally', mission: 'RALLY_STRIKE' })}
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
          </div>
        </aside>
      )}

      {composerState && (
        <MarchComposerModal
          empire={playerEmpire}
          targetTile={selectedTile}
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
