import React, { useEffect, useRef, useState } from 'react';
import {
  Eraser,
  Eye,
  Flower2,
  LampFloor,
  Minus,
  Move,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import { OfficeMotionManager } from '../engine/characterMotion';
import {
  type Camera,
  type HitRegion,
  gridToWorld,
  hitTestRegions,
  screenToWorld,
  worldToGrid,
} from '../engine/isometric';
import { renderOfficeScene } from '../engine/renderer';
import { useOfficeStore } from '../store/useOfficeStore';
import type { ClickTarget } from '../types/office';

const DEFAULT_CAMERA: Camera = {
  x: 40,
  y: 230,
  zoom: 1.05,
};

const SHIRT_COLORS = ['#3b82f6', '#8b5cf6', '#10b981', '#f59e0b', '#ec4899', '#06b6d4', '#ef4444'];
const HAIR_COLORS = ['#0f172a', '#451a03', '#78350f', '#312e81', '#71717a', '#b91c1c'];

export const OfficeCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cameraRef = useRef<Camera>({ ...DEFAULT_CAMERA });
  const targetCameraRef = useRef<Camera>({ ...DEFAULT_CAMERA });
  const hitRegionsRef = useRef<HitRegion[]>([]);
  const hoveredRef = useRef<ClickTarget | null>(null);
  const isDraggingRef = useRef(false);
  const dragMovedRef = useRef(false);
  const lastPointerRef = useRef({ x: 0, y: 0 });

  const [cursorStyle, setCursorStyle] = useState<'grab' | 'grabbing' | 'pointer'>('grab');
  const [zoomPercent, setZoomPercent] = useState(105);

  const agents = useOfficeStore((s) => s.agents);
  const decorations = useOfficeStore((s) => s.decorations);
  const lightingMode = useOfficeStore((s) => s.lightingMode);
  const knowledgeBase = useOfficeStore((s) => s.knowledgeBase);
  const ownerInbox = useOfficeStore((s) => s.ownerInbox);
  const handoverEvent = useOfficeStore((s) => s.handoverEvent);
  const selectedAgentId = useOfficeStore((s) => s.selectedAgentId);
  const followTargetId = useOfficeStore((s) => s.followTargetId);
  const isMeetingOpen = useOfficeStore((s) => s.isMeetingOpen);
  const isBuildMode = useOfficeStore((s) => s.isBuildMode);
  const buildTool = useOfficeStore((s) => s.buildTool);
  const buildSelectedAgentId = useOfficeStore((s) => s.buildSelectedAgentId);

  const setSelectedAgentId = useOfficeStore((s) => s.setSelectedAgentId);
  const setFollowTargetId = useOfficeStore((s) => s.setFollowTargetId);
  const setMeetingOpen = useOfficeStore((s) => s.setMeetingOpen);
  const setArchiveOpen = useOfficeStore((s) => s.setArchiveOpen);
  const setOwnerInboxOpen = useOfficeStore((s) => s.setOwnerInboxOpen);
  const setBuildMode = useOfficeStore((s) => s.setBuildMode);
  const setBuildTool = useOfficeStore((s) => s.setBuildTool);
  const setBuildSelectedAgentId = useOfficeStore((s) => s.setBuildSelectedAgentId);
  const moveAgentDesk = useOfficeStore((s) => s.moveAgentDesk);
  const addDecoration = useOfficeStore((s) => s.addDecoration);
  const removeDecorationAt = useOfficeStore((s) => s.removeDecorationAt);
  const updateAgentAppearance = useOfficeStore((s) => s.updateAgentAppearance);

  const motionManagerRef = useRef(new OfficeMotionManager());
  const unreadInboxCount = ownerInbox.filter((i) => !i.read).length;

  useEffect(() => {
    if (handoverEvent) {
      motionManagerRef.current.spawnHandoverPacket(
        handoverEvent.fromAgentId,
        handoverEvent.toAgentId,
        handoverEvent.color,
        agents
      );
    }
  }, [handoverEvent?.id]);

  const stateRef = useRef({
    agents,
    decorations,
    lightingMode,
    selectedAgentId,
    followTargetId,
    isMeetingOpen,
    isBuildMode,
    buildSelectedAgentId,
    knowledgeCount: knowledgeBase.length,
    unreadInboxCount,
  });
  stateRef.current = {
    agents,
    decorations,
    lightingMode,
    selectedAgentId,
    followTargetId,
    isMeetingOpen,
    isBuildMode,
    buildSelectedAgentId,
    knowledgeCount: knowledgeBase.length,
    unreadInboxCount,
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let lastTime = performance.now();

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const loop = (now: number) => {
      const rect = canvas.getBoundingClientRect();
      const time = now / 1000;
      const dtSec = Math.min(0.1, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const s = stateRef.current;
      const motion = motionManagerRef.current;
      motion.update(s.agents, s.decorations, s.isMeetingOpen, dtSec, time);

      // Follow Mode camera target
      if (s.followTargetId) {
        if (s.followTargetId === 'owner') {
          const om = motion.getOwnerState();
          const wp = gridToWorld(om.gx, om.gy, 0.5);
          targetCameraRef.current.x = wp.x;
          targetCameraRef.current.y = wp.y;
        } else {
          const idx = s.agents.findIndex((a) => a.id === s.followTargetId);
          if (idx !== -1) {
            const am = motion.getAgentState(s.agents[idx], idx, time);
            const wp = gridToWorld(am.gx, am.gy, 0.5);
            targetCameraRef.current.x = wp.x;
            targetCameraRef.current.y = wp.y;
          }
        }
      }

      // Smooth camera interpolation (lerp)
      const lerpFactor = 1 - Math.exp(-10 * dtSec);
      cameraRef.current.x += (targetCameraRef.current.x - cameraRef.current.x) * lerpFactor;
      cameraRef.current.y += (targetCameraRef.current.y - cameraRef.current.y) * lerpFactor;
      cameraRef.current.zoom +=
        (targetCameraRef.current.zoom - cameraRef.current.zoom) * lerpFactor;

      hitRegionsRef.current = renderOfficeScene(
        ctx,
        rect.width,
        rect.height,
        cameraRef.current,
        s.agents,
        s.decorations,
        s.lightingMode,
        s.isBuildMode,
        s.buildSelectedAgentId,
        motion.getCollisionGrid(),
        hoveredRef.current,
        s.selectedAgentId,
        time,
        motion.getOwnerState(),
        (agent, index) => motion.getAgentState(agent, index, time),
        motion.getDeliveryPackets(),
        s.knowledgeCount,
        s.unreadInboxCount
      );
      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    isDraggingRef.current = true;
    dragMovedRef.current = false;
    lastPointerRef.current = { x: e.clientX, y: e.clientY };
    setCursorStyle('grabbing');
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();

    if (isDraggingRef.current) {
      const dx = e.clientX - lastPointerRef.current.x;
      const dy = e.clientY - lastPointerRef.current.y;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
        dragMovedRef.current = true;
        if (followTargetId) setFollowTargetId(null);
      }
      targetCameraRef.current.x -= dx / cameraRef.current.zoom;
      targetCameraRef.current.y -= dy / cameraRef.current.zoom;
      lastPointerRef.current = { x: e.clientX, y: e.clientY };
      return;
    }

    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const world = screenToWorld(sx, sy, cameraRef.current, rect.width, rect.height);
    const hit = hitTestRegions(world.x, world.y, hitRegionsRef.current);
    hoveredRef.current = hit;
    setCursorStyle(hit || isBuildMode ? 'pointer' : 'grab');
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const world = screenToWorld(sx, sy, cameraRef.current, rect.width, rect.height);
    const hit = hitTestRegions(world.x, world.y, hitRegionsRef.current);
    hoveredRef.current = hit;
    setCursorStyle(hit || isBuildMode ? 'pointer' : 'grab');

    if (dragMovedRef.current) return;

    // Build Mode click handling
    if (isBuildMode) {
      if (hit?.type === 'agent') {
        setBuildSelectedAgentId(hit.agentId);
        return;
      }
      const { gx, gy } = worldToGrid(world.x, world.y);
      const tx = Math.round(gx);
      const ty = Math.round(gy);
      const extraRows = Math.max(0, Math.floor((agents.length - 1) / 3) - 1);
      const maxRow = 10 + extraRows * 3;
      if (tx < 1 || tx > 12 || ty < 1 || ty > maxRow) return;

      if (buildTool === 'move' && buildSelectedAgentId) {
        moveAgentDesk(buildSelectedAgentId, tx, ty);
      } else if (buildTool === 'plant') {
        addDecoration('plant', tx, ty);
      } else if (buildTool === 'lamp') {
        addDecoration('lamp', tx, ty);
      } else if (buildTool === 'erase') {
        removeDecorationAt(tx, ty);
      }
      return;
    }

    // Normal Mode click handling
    if (hit) {
      if (hit.type === 'agent') {
        setSelectedAgentId(hit.agentId);
      } else if (hit.type === 'meeting') {
        setMeetingOpen(true);
      } else if (hit.type === 'archive') {
        setArchiveOpen(true);
      } else if (hit.type === 'owner') {
        motionManagerRef.current.setOwnerTarget(2.1, 2.65);
        setOwnerInboxOpen(true);
      }
    } else {
      const { gx, gy } = worldToGrid(world.x, world.y);
      const extraRows = Math.max(0, Math.floor((agents.length - 1) / 3) - 1);
      const maxGy = 10.6 + extraRows * 3;
      if (gx >= 0.4 && gx <= 12.6 && gy >= 0.4 && gy <= maxGy) {
        motionManagerRef.current.setOwnerTarget(gx, gy);
      }
    }
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (isBuildMode) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const world = screenToWorld(
      e.clientX - rect.left,
      e.clientY - rect.top,
      cameraRef.current,
      rect.width,
      rect.height
    );
    const hit = hitTestRegions(world.x, world.y, hitRegionsRef.current);
    if (hit?.type === 'agent') {
      setFollowTargetId(followTargetId === hit.agentId ? null : hit.agentId);
    } else if (hit?.type === 'owner') {
      setFollowTargetId(followTargetId === 'owner' ? null : 'owner');
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const factor = e.deltaY < 0 ? 1.09 : 0.92;
    const nextZoom = Math.min(2.2, Math.max(0.55, targetCameraRef.current.zoom * factor));
    targetCameraRef.current.zoom = nextZoom;
    setZoomPercent(Math.round(nextZoom * 100));
  };

  const adjustZoom = (delta: number) => {
    const nextZoom = Math.min(2.2, Math.max(0.55, targetCameraRef.current.zoom + delta));
    targetCameraRef.current.zoom = nextZoom;
    setZoomPercent(Math.round(nextZoom * 100));
  };

  const resetView = () => {
    setFollowTargetId(null);
    targetCameraRef.current = { ...DEFAULT_CAMERA };
    setZoomPercent(Math.round(DEFAULT_CAMERA.zoom * 100));
  };

  const buildAgent = agents.find((a) => a.id === buildSelectedAgentId) ?? null;
  const followName =
    followTargetId === 'owner'
      ? 'Kamu (Owner)'
      : agents.find((a) => a.id === followTargetId)?.name ?? null;

  return (
    <div className="relative w-full h-full overflow-hidden">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onDoubleClick={handleDoubleClick}
        onPointerLeave={() => {
          isDraggingRef.current = false;
          hoveredRef.current = null;
          setCursorStyle('grab');
        }}
        onWheel={handleWheel}
        style={{ cursor: cursorStyle }}
        className="block w-full h-full touch-none"
      />

      {/* Follow Mode Pill */}
      {followName && !isBuildMode && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 bg-indigo-950/90 border border-indigo-500/50 text-indigo-100 px-3.5 py-1.5 rounded-full text-xs font-medium shadow-xl backdrop-blur-md">
          <Eye className="w-3.5 h-3.5 text-indigo-400 animate-pulse" />
          <span>Mengikuti: {followName}</span>
          <button
            type="button"
            onClick={() => setFollowTargetId(null)}
            className="p-0.5 rounded-full hover:bg-indigo-800/70"
            title="Berhenti Mengikuti"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Build Mode Toolbar */}
      {isBuildMode && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-30 flex flex-wrap items-center justify-center gap-2 bg-slate-900/95 border border-sky-500/40 rounded-2xl px-3 py-2 shadow-2xl backdrop-blur-xl max-w-[95vw]">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setBuildTool('move')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                buildTool === 'move'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Move className="w-3.5 h-3.5" />
              Pindah Meja
            </button>
            <button
              type="button"
              onClick={() => setBuildTool('plant')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                buildTool === 'plant'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Flower2 className="w-3.5 h-3.5" />
              Tanaman
            </button>
            <button
              type="button"
              onClick={() => setBuildTool('lamp')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                buildTool === 'lamp'
                  ? 'bg-amber-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <LampFloor className="w-3.5 h-3.5" />
              Lampu
            </button>
            <button
              type="button"
              onClick={() => setBuildTool('erase')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                buildTool === 'erase'
                  ? 'bg-red-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Eraser className="w-3.5 h-3.5" />
              Hapus Dekor
            </button>
          </div>

          {buildAgent && (
            <div className="flex items-center gap-2 pl-2 border-l border-slate-700 text-xs">
              <span className="text-slate-300 font-medium">{buildAgent.shortLabel}:</span>
              <div className="flex items-center gap-1" title="Warna Baju">
                {SHIRT_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => updateAgentAppearance(buildAgent.id, c, buildAgent.hairColor)}
                    className={`w-4 h-4 rounded-full border ${
                      buildAgent.color === c ? 'border-white scale-110' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
              <div className="flex items-center gap-1 pl-1 border-l border-slate-700" title="Warna Rambut">
                {HAIR_COLORS.map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => updateAgentAppearance(buildAgent.id, buildAgent.color, h)}
                    className={`w-4 h-4 rounded-full border ${
                      buildAgent.hairColor === h ? 'border-white scale-110' : 'border-slate-600'
                    }`}
                    style={{ backgroundColor: h }}
                  />
                ))}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => setBuildMode(false)}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white"
          >
            Selesai Edit
          </button>
        </div>
      )}

      {/* Zoom HUD Controls */}
      <div className="fixed bottom-24 right-4 z-20 flex flex-col gap-1.5 bg-slate-900/85 backdrop-blur-md border border-slate-700/70 rounded-xl p-1.5 shadow-xl">
        <button
          type="button"
          onClick={() => adjustZoom(0.15)}
          title="Perbesar (Zoom In)"
          className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
        >
          <Plus className="w-4 h-4" />
        </button>
        <div className="text-[10px] font-semibold text-center text-slate-400 select-none">
          {zoomPercent}%
        </div>
        <button
          type="button"
          onClick={() => adjustZoom(-0.15)}
          title="Perkecil (Zoom Out)"
          className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
        >
          <Minus className="w-4 h-4" />
        </button>
        <div className="h-px bg-slate-700/60 my-0.5" />
        <button
          type="button"
          onClick={resetView}
          title="Reset View"
          className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
