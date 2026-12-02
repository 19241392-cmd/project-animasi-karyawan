import type {
  Agent,
  AgentStatus,
  ClickTarget,
  DecorationItem,
  LightingMode,
} from '../types/office';
import type { CharacterMotionState, DeliveryPacket } from './characterMotion';
import {
  type Camera,
  type HitRegion,
  type Point2D,
  gridToWorld,
  isSameTarget,
} from './isometric';
import { type CollisionGrid, getEffectiveDeskPos } from './pathfinding';

interface RenderableItem {
  depth: number;
  draw: () => void;
}

export function resolveLightingPeriod(mode: LightingMode): 'pagi' | 'sore' | 'malam' {
  if (mode !== 'auto') return mode;
  const hour = new Date().getHours();
  if (hour >= 6 && hour < 15) return 'pagi';
  if (hour >= 15 && hour < 18) return 'sore';
  return 'malam';
}

function drawPolygon(
  ctx: CanvasRenderingContext2D,
  points: Point2D[],
  fill?: string | CanvasGradient,
  stroke?: string,
  lineWidth = 1
) {
  if (points.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(points[i].x, points[i].y);
  }
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function drawIsoRect(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  w: number,
  h: number,
  gz: number,
  fill: string,
  stroke?: string,
  lineWidth = 1
) {
  const p1 = gridToWorld(gx, gy, gz);
  const p2 = gridToWorld(gx + w, gy, gz);
  const p3 = gridToWorld(gx + w, gy + h, gz);
  const p4 = gridToWorld(gx, gy + h, gz);
  drawPolygon(ctx, [p1, p2, p3, p4], fill, stroke, lineWidth);
}

function drawIsoBox(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  gz: number,
  sx: number,
  sy: number,
  sz: number,
  topColor: string,
  leftColor: string,
  rightColor: string,
  strokeColor?: string
) {
  const t1 = gridToWorld(gx, gy, gz + sz);
  const t2 = gridToWorld(gx + sx, gy, gz + sz);
  const t3 = gridToWorld(gx + sx, gy + sy, gz + sz);
  const t4 = gridToWorld(gx, gy + sy, gz + sz);

  const b2 = gridToWorld(gx + sx, gy, gz);
  const b3 = gridToWorld(gx + sx, gy + sy, gz);
  const b4 = gridToWorld(gx, gy + sy, gz);

  drawPolygon(ctx, [t4, t3, b3, b4], leftColor, strokeColor, 0.8);
  drawPolygon(ctx, [t3, t2, b2, b3], rightColor, strokeColor, 0.8);
  drawPolygon(ctx, [t1, t2, t3, t4], topColor, strokeColor, 0.8);
}

function drawGlassPartition(
  ctx: CanvasRenderingContext2D,
  gx1: number,
  gy1: number,
  gx2: number,
  gy2: number,
  height = 1.6
) {
  const b1 = gridToWorld(gx1, gy1, 0);
  const b2 = gridToWorld(gx2, gy2, 0);
  const t2 = gridToWorld(gx2, gy2, height);
  const t1 = gridToWorld(gx1, gy1, height);

  drawPolygon(
    ctx,
    [b1, b2, t2, t1],
    'rgba(148, 210, 245, 0.16)',
    'rgba(148, 163, 184, 0.55)',
    1.5
  );

  ctx.beginPath();
  ctx.moveTo(t1.x, t1.y);
  ctx.lineTo(t2.x, t2.y);
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(b1.x, b1.y);
  ctx.lineTo(b2.x, b2.y);
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 2.5;
  ctx.stroke();
}

function drawPlant(ctx: CanvasRenderingContext2D, gx: number, gy: number, time: number) {
  drawIsoBox(ctx, gx - 0.22, gy - 0.22, 0, 0.44, 0.44, 0.42, '#b45309', '#92400e', '#78350f', '#451a03');
  const soil = gridToWorld(gx, gy, 0.44);
  const sway = Math.sin(time * 1.5 + gx) * 1.2;

  const leaves = [
    { dx: -10, dy: -16, rx: 9, ry: 5, rot: -0.5, color: '#15803d' },
    { dx: 10, dy: -15, rx: 9, ry: 5, rot: 0.5, color: '#16a34a' },
    { dx: -6, dy: -24, rx: 8, ry: 4.5, rot: -0.25, color: '#22c55e' },
    { dx: 6, dy: -23, rx: 8, ry: 4.5, rot: 0.25, color: '#4ade80' },
    { dx: 0, dy: -28, rx: 7, ry: 5, rot: 0, color: '#22c55e' },
  ];

  for (const leaf of leaves) {
    ctx.save();
    ctx.translate(soil.x + leaf.dx + sway, soil.y + leaf.dy);
    ctx.rotate(leaf.rot);
    ctx.beginPath();
    ctx.ellipse(0, 0, leaf.rx, leaf.ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = leaf.color;
    ctx.fill();
    ctx.strokeStyle = '#14532d';
    ctx.lineWidth = 0.7;
    ctx.stroke();
    ctx.restore();
  }
}

function drawFloorLamp(ctx: CanvasRenderingContext2D, gx: number, gy: number, isNight: boolean) {
  drawIsoBox(ctx, gx - 0.16, gy - 0.16, 0, 0.32, 0.32, 0.08, '#475569', '#334155', '#1e293b');
  const base = gridToWorld(gx, gy, 0.08);
  const top = gridToWorld(gx, gy, 1.35);

  ctx.beginPath();
  ctx.moveTo(base.x, base.y);
  ctx.lineTo(top.x, top.y);
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  if (isNight) {
    const glow = ctx.createRadialGradient(top.x, top.y, 4, top.x, top.y, 75);
    glow.addColorStop(0, 'rgba(253, 224, 71, 0.45)');
    glow.addColorStop(1, 'rgba(253, 224, 71, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(top.x, top.y, 75, 0, Math.PI * 2);
    ctx.fill();
  }

  // Lamp shade
  ctx.beginPath();
  ctx.moveTo(top.x - 10, top.y + 4);
  ctx.lineTo(top.x + 10, top.y + 4);
  ctx.lineTo(top.x + 6, top.y - 10);
  ctx.lineTo(top.x - 6, top.y - 10);
  ctx.closePath();
  ctx.fillStyle = isNight ? '#fef08a' : '#e2e8f0';
  ctx.fill();
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawPantry(ctx: CanvasRenderingContext2D, gx: number, gy: number, isNight: boolean) {
  // Pantry counter
  drawIsoBox(ctx, gx, gy, 0, 1.3, 0.65, 0.62, '#e2e8f0', '#94a3b8', '#64748b', '#475569');
  // Espresso / Coffee Machine
  drawIsoBox(ctx, gx + 0.22, gy + 0.12, 0.62, 0.42, 0.36, 0.44, '#334155', '#1e293b', '#0f172a', '#475569');
  const led = gridToWorld(gx + 0.43, gy + 0.49, 0.92);
  ctx.beginPath();
  ctx.arc(led.x, led.y, 2.2, 0, Math.PI * 2);
  ctx.fillStyle = '#34d399';
  ctx.fill();

  // Warm ambient glow at night
  if (isNight) {
    const glowPos = gridToWorld(gx + 0.5, gy + 0.3, 0.9);
    const glow = ctx.createRadialGradient(glowPos.x, glowPos.y, 4, glowPos.x, glowPos.y, 60);
    glow.addColorStop(0, 'rgba(251, 191, 36, 0.25)');
    glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(glowPos.x, glowPos.y, 60, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSofa(ctx: CanvasRenderingContext2D, gx: number, gy: number) {
  drawIsoBox(ctx, gx, gy, 0, 1.5, 0.75, 0.34, '#475569', '#334155', '#1e293b', '#0f172a');
  drawIsoBox(ctx, gx, gy, 0.34, 1.5, 0.22, 0.42, '#64748b', '#475569', '#334155', '#1e293b');
  drawIsoBox(ctx, gx, gy + 0.15, 0.34, 0.2, 0.6, 0.24, '#64748b', '#475569', '#334155');
  drawIsoBox(ctx, gx + 1.3, gy + 0.15, 0.34, 0.2, 0.6, 0.24, '#64748b', '#475569', '#334155');
  drawIsoBox(ctx, gx + 0.24, gy + 0.25, 0.34, 0.48, 0.46, 0.1, '#94a3b8', '#64748b', '#475569');
  drawIsoBox(ctx, gx + 0.78, gy + 0.25, 0.34, 0.48, 0.46, 0.1, '#94a3b8', '#64748b', '#475569');

  drawIsoBox(ctx, gx + 0.3, gy + 1.05, 0, 0.9, 0.55, 0.28, '#d97706', '#b45309', '#92400e', '#78350f');
  const mug = gridToWorld(gx + 0.7, gy + 1.3, 0.32);
  ctx.beginPath();
  ctx.arc(mug.x, mug.y, 3.5, 0, Math.PI * 2);
  ctx.fillStyle = '#f8fafc';
  ctx.fill();
}

function drawMonitor(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  gz: number,
  status: AgentStatus,
  time: number,
  isNight: boolean
) {
  drawIsoBox(ctx, gx - 0.06, gy - 0.06, gz, 0.12, 0.12, 0.18, '#334155', '#1e293b', '#0f172a');
  drawIsoBox(ctx, gx - 0.35, gy - 0.04, gz + 0.18, 0.7, 0.08, 0.42, '#1e293b', '#0f172a', '#020617', '#334155');

  const p1 = gridToWorld(gx - 0.3, gy + 0.045, gz + 0.56);
  const p2 = gridToWorld(gx + 0.3, gy + 0.045, gz + 0.56);
  const p3 = gridToWorld(gx + 0.3, gy + 0.045, gz + 0.22);
  const p4 = gridToWorld(gx - 0.3, gy + 0.045, gz + 0.22);

  let screenFill = '#1e293b';
  if (status === 'working') {
    const pulse = 0.78 + Math.sin(time * 8) * 0.2;
    screenFill = `rgba(56, 189, 248, ${pulse})`;
  } else if (status === 'done') {
    screenFill = '#10b981';
  } else if (status === 'error') {
    screenFill = '#ef4444';
  } else {
    screenFill = isNight ? '#334155' : '#293548';
  }

  if (isNight && (status === 'working' || status === 'done')) {
    const center = gridToWorld(gx, gy + 0.1, gz + 0.4);
    const glow = ctx.createRadialGradient(center.x, center.y, 3, center.x, center.y, 52);
    glow.addColorStop(
      0,
      status === 'done' ? 'rgba(16, 185, 129, 0.35)' : 'rgba(56, 189, 248, 0.42)'
    );
    glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(center.x, center.y, 52, 0, Math.PI * 2);
    ctx.fill();
  }

  drawPolygon(ctx, [p1, p2, p3, p4], screenFill);

  if (status === 'working') {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 3; i++) {
      const offset = ((time * 1.5 + i * 0.33) % 1) * 0.22;
      const ly = gz + 0.48 - offset;
      const l1 = gridToWorld(gx - 0.22, gy + 0.05, ly);
      const l2 = gridToWorld(gx + (i % 2 === 0 ? 0.18 : 0.05), gy + 0.05, ly);
      ctx.beginPath();
      ctx.moveTo(l1.x, l1.y);
      ctx.lineTo(l2.x, l2.y);
      ctx.stroke();
    }
  }
}

function drawDeskChair(ctx: CanvasRenderingContext2D, gx: number, gy: number) {
  drawIsoBox(ctx, gx - 0.22, gy + 0.1, 0, 0.44, 0.44, 0.28, '#334155', '#1e293b', '#0f172a');
  drawIsoBox(ctx, gx - 0.2, gy + 0.45, 0.28, 0.4, 0.1, 0.48, '#475569', '#334155', '#1e293b');
}

function drawCharacter(
  ctx: CanvasRenderingContext2D,
  motion: CharacterMotionState,
  shirtColor: string,
  hairColor: string,
  status: AgentStatus,
  time: number,
  isOwner = false,
  walkLabel?: string
) {
  const { gx, gy, isWalking, walkPhase, speechText } = motion;
  const gz = isWalking ? 0.05 : 0.25;
  const base = gridToWorld(gx, gy, gz);
  const breath = !isWalking && status === 'idle' ? Math.sin(time * 2.4 + gx) * 1.1 : 0;
  const typingBounce = !isWalking && status === 'working' ? Math.sin(time * 14) * 1.5 : 0;
  const walkBounce = isWalking ? -Math.abs(Math.sin(walkPhase)) * 3.5 : 0;
  const cx = base.x;
  const cy = base.y + breath + typingBounce * 0.3 + walkBounce;

  if (isWalking) {
    const shadowPos = gridToWorld(gx, gy, 0.02);
    ctx.beginPath();
    ctx.ellipse(shadowPos.x, shadowPos.y, 10, 5, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.fill();

    const legSwing = Math.sin(walkPhase) * 5;
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 3.5, cy - 3);
    ctx.lineTo(cx - 3.5 + legSwing, cy + 7);
    ctx.moveTo(cx + 3.5, cy - 3);
    ctx.lineTo(cx + 3.5 - legSwing, cy + 7);
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.roundRect(cx - 8, cy - 20, 16, 18, 5);
  ctx.fillStyle = shirtColor;
  ctx.fill();
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.5)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const armOffsetL = isWalking
    ? -Math.sin(walkPhase) * 4.5
    : status === 'working'
    ? Math.sin(time * 16) * 2.5
    : 0;
  const armOffsetR = isWalking
    ? Math.sin(walkPhase) * 4.5
    : status === 'working'
    ? Math.cos(time * 16) * 2.5
    : 0;
  ctx.strokeStyle = shirtColor;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 7, cy - 15);
  ctx.lineTo(cx - 11, cy - 8 + armOffsetL);
  ctx.moveTo(cx + 7, cy - 15);
  ctx.lineTo(cx + 11, cy - 8 + armOffsetR);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy - 28, 8.5, 0, Math.PI * 2);
  ctx.fillStyle = '#fde68a';
  ctx.fill();
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
  ctx.lineWidth = 0.8;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy - 30.5, 8.5, Math.PI, Math.PI * 2);
  ctx.fillStyle = hairColor;
  ctx.fill();

  if (isOwner) {
    ctx.beginPath();
    ctx.arc(cx + 6, cy - 35, 3, 0, Math.PI * 2);
    ctx.fillStyle = '#fbbf24';
    ctx.fill();
  }

  // Live floating speech bubble when working at desk
  if (!isWalking && status === 'working') {
    const label = speechText || 'Memproses...';
    ctx.save();
    ctx.font = '600 10px Inter, system-ui, sans-serif';
    const tw = ctx.measureText(label).width;
    const bw = Math.max(38, tw + 16);
    const bx = cx;
    const by = cy - 51 + Math.sin(time * 4) * 1.8;

    ctx.beginPath();
    ctx.roundRect(bx - bw / 2, by - 10, bw, 20, 10);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.fillStyle = '#bae6fd';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, bx, by);
    ctx.restore();
  } else if (isWalking && walkLabel) {
    ctx.save();
    ctx.font = '600 10px Inter, system-ui, sans-serif';
    const tw = ctx.measureText(walkLabel).width;
    const pw = tw + 12;
    ctx.beginPath();
    ctx.roundRect(cx - pw / 2, cy - 52, pw, 16, 999);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.fill();
    ctx.strokeStyle = shirtColor;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(walkLabel, cx, cy - 44);
    ctx.restore();
  }
}

function drawFloatingBadge(
  ctx: CanvasRenderingContext2D,
  wx: number,
  wy: number,
  label: string,
  countText: string,
  accentColor: string,
  status: AgentStatus | 'static',
  isHovered: boolean,
  time: number
) {
  ctx.save();
  ctx.font = '600 11px Inter, system-ui, sans-serif';
  const labelW = ctx.measureText(label).width;
  ctx.font = '700 11px Inter, system-ui, sans-serif';
  const countW = countText ? ctx.measureText(countText).width : 0;

  const padX = 10;
  const gap = countText ? 6 : 0;
  const dotSpace = 12;
  const totalW = padX * 2 + dotSpace + labelW + gap + countW;
  const totalH = 24;

  const x = wx - totalW / 2;
  const y = wy - totalH / 2;

  ctx.shadowColor =
    status === 'working'
      ? 'rgba(56, 189, 248, 0.55)'
      : isHovered
      ? 'rgba(255, 255, 255, 0.25)'
      : 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = status === 'working' || isHovered ? 14 : 8;
  ctx.shadowOffsetY = 3;

  ctx.beginPath();
  ctx.roundRect(x, y, totalW, totalH, 999);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  let borderColor = 'rgba(148, 163, 184, 0.35)';
  if (status === 'working') borderColor = '#38bdf8';
  else if (status === 'done') borderColor = '#10b981';
  else if (status === 'error') borderColor = '#ef4444';
  else if (isHovered) borderColor = '#f8fafc';

  ctx.strokeStyle = borderColor;
  ctx.lineWidth = status === 'working' || isHovered ? 1.6 : 1;
  ctx.stroke();

  let dotColor = accentColor;
  if (status === 'working') {
    dotColor = Math.sin(time * 8) > 0 ? '#38bdf8' : '#0284c7';
  } else if (status === 'done') {
    dotColor = '#10b981';
  } else if (status === 'error') {
    dotColor = '#ef4444';
  }
  ctx.beginPath();
  ctx.arc(x + padX + 3, wy, 3.5, 0, Math.PI * 2);
  ctx.fillStyle = dotColor;
  ctx.fill();

  ctx.font = '600 11px Inter, system-ui, sans-serif';
  ctx.fillStyle = '#f1f5f9';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + padX + dotSpace, wy + 0.5);

  if (countText) {
    ctx.font = '700 11px Inter, system-ui, sans-serif';
    ctx.fillStyle =
      status === 'working'
        ? '#38bdf8'
        : status === 'error'
        ? '#f87171'
        : '#94a3b8';
    ctx.fillText(countText, x + padX + dotSpace + labelW + gap, wy + 0.5);
  }

  ctx.restore();
}

export function renderOfficeScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  camera: Camera,
  agents: Agent[],
  decorations: DecorationItem[],
  lightingMode: LightingMode,
  isBuildMode: boolean,
  buildSelectedAgentId: string | null,
  collisionGrid: CollisionGrid | null,
  hoveredTarget: ClickTarget | null,
  selectedAgentId: string | null,
  time: number,
  ownerMotion: CharacterMotionState,
  getAgentMotion: (agent: Agent, index: number) => CharacterMotionState,
  deliveryPackets: DeliveryPacket[],
  knowledgeCount = 0,
  unreadInboxCount = 0
): HitRegion[] {
  const hitRegions: HitRegion[] = [];
  const period = resolveLightingPeriod(lightingMode);
  const isNight = period === 'malam';
  const isSunset = period === 'sore';

  // Background gradient per time of day
  const bg = ctx.createRadialGradient(
    width * 0.5,
    height * 0.45,
    60,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.8
  );
  if (period === 'pagi') {
    bg.addColorStop(0, '#2b3a55');
    bg.addColorStop(1, '#0f172a');
  } else if (isSunset) {
    bg.addColorStop(0, '#3b263c');
    bg.addColorStop(1, '#120f1e');
  } else {
    bg.addColorStop(0, '#131c31');
    bg.addColorStop(1, '#050811');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);

  const extraRows = Math.max(0, Math.floor((agents.length - 1) / 3) - 1);
  const gridCols = 13;
  const gridRows = 11 + extraRows * 3;

  // 1. Floor Base Slab
  drawIsoBox(
    ctx,
    0,
    0,
    -0.35,
    gridCols,
    gridRows,
    0.35,
    '#b8895a',
    '#785332',
    '#5c3e24',
    '#3b2615'
  );

  // 2. Warm Wood Plank Floor Tiles
  for (let gx = 0; gx < gridCols; gx++) {
    for (let gy = 0; gy < gridRows; gy++) {
      const tone = (gx + gy) % 2 === 0 ? '#c99b6d' : '#be8f61';
      drawIsoRect(ctx, gx, gy, 1, 1, 0, tone, 'rgba(101, 67, 33, 0.22)', 0.7);
    }
  }

  // 3. Area Carpets
  drawIsoRect(ctx, 0.6, 0.6, 3.6, 3.2, 0.01, 'rgba(51, 65, 85, 0.78)', 'rgba(99, 102, 241, 0.45)', 1.5);
  drawIsoRect(ctx, 6.8, 0.6, 5.4, 3.6, 0.01, 'rgba(30, 58, 95, 0.72)', 'rgba(56, 189, 248, 0.4)', 1.5);
  drawIsoRect(
    ctx,
    1.5,
    4.6,
    10.5,
    gridRows - 5.2,
    0.01,
    'rgba(241, 245, 249, 0.24)',
    'rgba(226, 232, 240, 0.35)',
    1.2
  );

  // Build Mode Grid Overlay
  if (isBuildMode && collisionGrid) {
    for (let gx = 0; gx < collisionGrid.cols; gx++) {
      for (let gy = 0; gy < collisionGrid.rows; gy++) {
        const blocked = collisionGrid.blocked[gx][gy];
        drawIsoRect(
          ctx,
          gx,
          gy,
          1,
          1,
          0.02,
          blocked ? 'rgba(239, 68, 68, 0.16)' : 'rgba(56, 189, 248, 0.09)',
          'rgba(56, 189, 248, 0.45)',
          0.9
        );
      }
    }
  }

  const items: RenderableItem[] = [];

  // 4. Glass Partitions
  items.push({
    depth: 6.8 + 0.6,
    draw: () => {
      drawGlassPartition(ctx, 6.8, 0.6, 12.2, 0.6, 1.55);
      drawGlassPartition(ctx, 6.8, 0.6, 6.8, 4.2, 1.55);
    },
  });

  // 5. Dynamic Decorations (Plants & Lamps), Lounge Sofa, & Pantry
  decorations.forEach((dec) => {
    items.push({
      depth: dec.gx + dec.gy,
      draw: () => {
        if (dec.type === 'plant') drawPlant(ctx, dec.gx, dec.gy, time);
        else drawFloorLamp(ctx, dec.gx, dec.gy, isNight);
      },
    });
  });

  items.push({ depth: 0.7 + 6.8, draw: () => drawSofa(ctx, 0.6, 6.5) });
  items.push({ depth: 0.7 + 9.2, draw: () => drawPantry(ctx, 0.7, 9.2, isNight) });

  // 6. Meja Owner ("Meja Kamu")
  const ownerGx = 2.1;
  const ownerGy = 2.0;
  const ownerTarget: ClickTarget = { type: 'owner' };
  const ownerHovered = isSameTarget(hoveredTarget, ownerTarget);

  const ownerPoly = [
    gridToWorld(ownerGx - 0.9, ownerGy - 0.7, 0),
    gridToWorld(ownerGx + 1.2, ownerGy - 0.7, 0),
    gridToWorld(ownerGx + 1.2, ownerGy + 1.1, 0),
    gridToWorld(ownerGx - 0.9, ownerGy + 1.1, 0),
  ];
  hitRegions.push({ target: ownerTarget, polygon: ownerPoly, depth: ownerGx + ownerGy });

  items.push({
    depth: ownerGx + ownerGy,
    draw: () => {
      if (ownerHovered) {
        drawPolygon(ctx, ownerPoly, 'rgba(251, 191, 36, 0.16)', '#fbbf24', 2);
      }
      drawIsoBox(ctx, ownerGx - 0.8, ownerGy - 0.4, 0, 1.65, 0.78, 0.56, '#334155', '#1e293b', '#0f172a', '#475569');
      drawMonitor(ctx, ownerGx - 0.35, ownerGy - 0.1, 0.56, 'working', time * 0.4, isNight);
      drawMonitor(ctx, ownerGx + 0.38, ownerGy - 0.1, 0.56, 'done', time, isNight);
      drawDeskChair(ctx, ownerGx, ownerGy + 0.62);
      const badgePos = gridToWorld(ownerGx, ownerGy, 1.85);
      drawFloatingBadge(
        ctx,
        badgePos.x,
        badgePos.y,
        'Meja Kamu',
        unreadInboxCount > 0 ? `Inbox ${unreadInboxCount}` : 'Owner',
        unreadInboxCount > 0 ? '#10b981' : '#fbbf24',
        unreadInboxCount > 0 ? 'done' : 'static',
        ownerHovered,
        time
      );
    },
  });

  // 6b. Lemari Arsip (Shared Knowledge Base)
  const archGx = 5.1;
  const archGy = 1.25;
  const archTarget: ClickTarget = { type: 'archive' };
  const archHovered = isSameTarget(hoveredTarget, archTarget);
  const archPoly = [
    gridToWorld(archGx - 0.55, archGy - 0.45, 0),
    gridToWorld(archGx + 0.55, archGy - 0.45, 0),
    gridToWorld(archGx + 0.55, archGy + 0.55, 0),
    gridToWorld(archGx - 0.55, archGy + 0.55, 0),
  ];
  hitRegions.push({ target: archTarget, polygon: archPoly, depth: archGx + archGy });

  items.push({
    depth: archGx + archGy,
    draw: () => {
      if (archHovered) {
        drawPolygon(ctx, archPoly, 'rgba(168, 85, 247, 0.18)', '#c084fc', 2);
      }
      // Tall Filing Cabinet
      drawIsoBox(ctx, archGx - 0.36, archGy - 0.28, 0, 0.72, 0.56, 1.25, '#64748b', '#475569', '#334155', '#1e293b');
      // Drawer dividers & handles
      for (let d = 0; d < 3; d++) {
        const dz = 0.25 + d * 0.34;
        const pL = gridToWorld(archGx - 0.32, archGy + 0.29, dz);
        const pR = gridToWorld(archGx + 0.32, archGy + 0.29, dz);
        ctx.beginPath();
        ctx.moveTo(pL.x, pL.y);
        ctx.lineTo(pR.x, pR.y);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.3;
        ctx.stroke();
      }
      const badgePos = gridToWorld(archGx, archGy, 1.9);
      drawFloatingBadge(
        ctx,
        badgePos.x,
        badgePos.y,
        'Lemari Arsip',
        `${knowledgeCount} Dok`,
        '#c084fc',
        'static',
        archHovered,
        time
      );
    },
  });

  items.push({
    depth: ownerMotion.gx + ownerMotion.gy,
    draw: () => {
      drawCharacter(ctx, ownerMotion, '#6366f1', '#0f172a', 'idle', time, true, 'Kamu');
    },
  });

  // 7. Ruang Rapat
  const meetGx = 9.5;
  const meetGy = 2.3;
  const meetTarget: ClickTarget = { type: 'meeting' };
  const meetHovered = isSameTarget(hoveredTarget, meetTarget);

  const meetPoly = [
    gridToWorld(6.9, 0.7, 0),
    gridToWorld(12.1, 0.7, 0),
    gridToWorld(12.1, 4.1, 0),
    gridToWorld(6.9, 4.1, 0),
  ];
  hitRegions.push({ target: meetTarget, polygon: meetPoly, depth: meetGx + meetGy });

  items.push({
    depth: meetGx + meetGy,
    draw: () => {
      if (meetHovered) {
        drawPolygon(ctx, meetPoly, 'rgba(56, 189, 248, 0.14)', '#38bdf8', 2);
      }
      drawIsoBox(ctx, 8.2, 1.35, 0, 0.36, 0.36, 0.35, '#475569', '#334155', '#1e293b');
      drawIsoBox(ctx, 9.3, 1.35, 0, 0.36, 0.36, 0.35, '#475569', '#334155', '#1e293b');
      drawIsoBox(ctx, 10.4, 1.35, 0, 0.36, 0.36, 0.35, '#475569', '#334155', '#1e293b');
      drawIsoBox(ctx, 7.8, 1.85, 0, 3.2, 1.15, 0.54, '#e2e8f0', '#94a3b8', '#64748b', '#475569');
      drawIsoBox(ctx, 8.2, 3.15, 0, 0.36, 0.36, 0.35, '#475569', '#334155', '#1e293b');
      drawIsoBox(ctx, 9.3, 3.15, 0, 0.36, 0.36, 0.35, '#475569', '#334155', '#1e293b');
      drawIsoBox(ctx, 10.4, 3.15, 0, 0.36, 0.36, 0.35, '#475569', '#334155', '#1e293b');
      const badgePos = gridToWorld(meetGx, meetGy, 2.05);
      drawFloatingBadge(ctx, badgePos.x, badgePos.y, 'Ruang Rapat', 'Multi-Agent', '#38bdf8', 'static', meetHovered, time);
    },
  });

  // 8. Dynamic AI Agent Desks & Characters
  agents.forEach((agent, index) => {
    const { gx, gy } = getEffectiveDeskPos(agent, index);
    const target: ClickTarget = { type: 'agent', agentId: agent.id };
    const isHovered = isSameTarget(hoveredTarget, target);
    const isSelected = selectedAgentId === agent.id || (isBuildMode && buildSelectedAgentId === agent.id);

    const poly = [
      gridToWorld(gx - 0.85, gy - 0.65, 0),
      gridToWorld(gx + 0.95, gy - 0.65, 0),
      gridToWorld(gx + 0.95, gy + 1.05, 0),
      gridToWorld(gx - 0.85, gy + 1.05, 0),
    ];
    hitRegions.push({ target, polygon: poly, depth: gx + gy });

    items.push({
      depth: gx + gy,
      draw: () => {
        if (agent.status === 'done') {
          const pulse = 0.25 + Math.sin(time * 10) * 0.15;
          drawPolygon(ctx, poly, `rgba(16, 185, 129, ${pulse})`, '#10b981', 2);
        } else if (agent.status === 'error') {
          drawPolygon(ctx, poly, 'rgba(239, 68, 68, 0.18)', '#ef4444', 2);
        } else if (isSelected) {
          drawPolygon(ctx, poly, 'rgba(99, 102, 241, 0.24)', '#818cf8', 2.4);
        } else if (isHovered) {
          drawPolygon(ctx, poly, 'rgba(248, 250, 252, 0.15)', '#f8fafc', 1.8);
        }

        drawIsoBox(ctx, gx - 0.7, gy - 0.35, 0, 1.4, 0.7, 0.52, '#f8fafc', '#cbd5e1', '#94a3b8', '#64748b');
        drawIsoRect(ctx, gx - 0.35, gy - 0.15, 0.7, 0.35, 0.53, agent.color);
        drawMonitor(ctx, gx, gy - 0.1, 0.52, agent.status, time, isNight);
        drawDeskChair(ctx, gx, gy + 0.58);

        const activeCount = agent.taskQueue.length;
        const badgePos = gridToWorld(gx, gy, 1.85);
        drawFloatingBadge(
          ctx,
          badgePos.x,
          badgePos.y,
          agent.shortLabel,
          String(activeCount),
          agent.color,
          agent.status,
          isHovered || isSelected,
          time
        );
      },
    });

    const agentMotion = getAgentMotion(agent, index);
    items.push({
      depth: agentMotion.gx + agentMotion.gy,
      draw: () => {
        drawCharacter(
          ctx,
          agentMotion,
          agent.color,
          agent.hairColor,
          agent.status,
          time,
          false,
          agent.shortLabel
        );
      },
    });
  });

  // Sort & draw all 3D items back-to-front (Painter's Algorithm)
  items.sort((a, b) => a.depth - b.depth);
  for (const item of items) {
    item.draw();
  }

  // 9. Glowing Document Delivery Packets gliding to Meja Owner
  for (const pkt of deliveryPackets) {
    const t = pkt.progress;
    const gx = pkt.fromGx + (pkt.toGx - pkt.fromGx) * t;
    const gy = pkt.fromGy + (pkt.toGy - pkt.fromGy) * t;
    const gz = 0.8 + Math.sin(t * Math.PI) * 1.4;
    const pos = gridToWorld(gx, gy, gz);

    ctx.save();
    ctx.shadowColor = pkt.color;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.roundRect(pos.x - 6, pos.y - 5, 12, 10, 2);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();
    ctx.strokeStyle = pkt.color;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();

  // 10. Day/Night Screen Ambient Tint Overlay
  if (isNight) {
    ctx.fillStyle = 'rgba(6, 12, 28, 0.26)';
    ctx.fillRect(0, 0, width, height);
  } else if (isSunset) {
    ctx.fillStyle = 'rgba(180, 83, 9, 0.08)';
    ctx.fillRect(0, 0, width, height);
  }

  return hitRegions;
}
