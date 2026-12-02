import type { ClickTarget } from '../types/office';

export const TILE_W = 76;
export const TILE_H = 38;

export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface HitRegion {
  target: ClickTarget;
  /** World-space polygon vertices (before camera transform) */
  polygon: Point2D[];
  /** Depth key for front-to-back hit priority */
  depth: number;
}

export function gridToWorld(gx: number, gy: number, gz = 0): Point2D {
  return {
    x: (gx - gy) * (TILE_W / 2),
    y: (gx + gy) * (TILE_H / 2) - gz * 28,
  };
}

export function worldToGrid(wx: number, wy: number): { gx: number; gy: number } {
  const halfW = TILE_W / 2;
  const halfH = TILE_H / 2;
  const gx = (wx / halfW + wy / halfH) / 2;
  const gy = (wy / halfH - wx / halfW) / 2;
  return { gx, gy };
}

export function worldToScreen(wx: number, wy: number, camera: Camera, width: number, height: number): Point2D {
  return {
    x: (wx - camera.x) * camera.zoom + width / 2,
    y: (wy - camera.y) * camera.zoom + height / 2,
  };
}

export function screenToWorld(sx: number, sy: number, camera: Camera, width: number, height: number): Point2D {
  return {
    x: (sx - width / 2) / camera.zoom + camera.x,
    y: (sy - height / 2) / camera.zoom + camera.y,
  };
}

export function pointInPolygon(px: number, py: number, polygon: Point2D[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;

    const intersect =
      yi > py !== yj > py &&
      px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function hitTestRegions(wx: number, wy: number, regions: HitRegion[]): ClickTarget | null {
  // Check front-most objects first (highest depth)
  const sorted = [...regions].sort((a, b) => b.depth - a.depth);
  for (const region of sorted) {
    if (pointInPolygon(wx, wy, region.polygon)) {
      return region.target;
    }
  }
  return null;
}

export function isSameTarget(a: ClickTarget | null, b: ClickTarget | null): boolean {
  if (!a || !b) return false;
  if (a.type !== b.type) return false;
  if (a.type === 'agent' && b.type === 'agent') {
    return a.agentId === b.agentId;
  }
  return true;
}

export function getAgentDeskPosition(index: number): { gx: number; gy: number } {
  // Clean 3-column grid starting at gy = 5.4, expanding downwards if > 6 agents
  const col = index % 3;
  const row = Math.floor(index / 3);
  const baseX = row === 0 ? 2.8 : 3.8;
  return {
    gx: baseX + col * 2.8,
    gy: 5.4 + row * 2.9,
  };
}
