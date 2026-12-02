import type { Agent, DecorationItem } from '../types/office';
import { getAgentDeskPosition } from './isometric';

export interface GridPoint {
  gx: number;
  gy: number;
}

export interface CollisionGrid {
  cols: number;
  rows: number;
  blocked: boolean[][];
}

function markRect(grid: boolean[][], cols: number, rows: number, gx1: number, gy1: number, gx2: number, gy2: number) {
  const minX = Math.max(0, Math.floor(gx1));
  const maxX = Math.min(cols - 1, Math.floor(gx2));
  const minY = Math.max(0, Math.floor(gy1));
  const maxY = Math.min(rows - 1, Math.floor(gy2));
  for (let x = minX; x <= maxX; x++) {
    for (let y = minY; y <= maxY; y++) {
      grid[x][y] = true;
    }
  }
}

export function getEffectiveDeskPos(agent: Agent, index: number): GridPoint {
  if (agent.deskPos) return agent.deskPos;
  return getAgentDeskPosition(index);
}

export function buildCollisionGrid(
  cols: number,
  rows: number,
  agents: Agent[],
  decorations: DecorationItem[]
): CollisionGrid {
  const blocked: boolean[][] = Array.from({ length: cols }, () =>
    Array.from({ length: rows }, () => false)
  );

  // Perimeter border buffer
  markRect(blocked, cols, rows, 0, 0, cols - 1, 0);

  // Owner desk footprint (2.1, 2.0) — leave seat at (2, 2.6) walkable
  markRect(blocked, cols, rows, 1, 1, 3, 2);

  // Lemari Arsip (Archive Cabinet) at (5, 1)
  markRect(blocked, cols, rows, 5, 1, 5, 1);

  // Meeting room glass partitions (top wall y=0, left wall x=6, y=0..3)
  markRect(blocked, cols, rows, 6, 0, 12, 0);
  markRect(blocked, cols, rows, 6, 0, 6, 3);
  // Conference table (7.8..11.0, 1.85..3.0)
  markRect(blocked, cols, rows, 8, 2, 10, 2);

  // Lounge sofa & coffee table (0.6..2.1, 6.5..8.1)
  markRect(blocked, cols, rows, 0, 6, 1, 8);
  // Pantry / Coffee machine counter (0.7..2.0, 9.2..10.2)
  markRect(blocked, cols, rows, 0, 9, 1, 10);

  // Decorations (plants, lamps)
  for (const dec of decorations) {
    markRect(blocked, cols, rows, dec.gx, dec.gy, dec.gx, dec.gy);
  }

  // Agent desks (leave seat tile gy + 1 walkable!)
  agents.forEach((agent, index) => {
    const pos = getEffectiveDeskPos(agent, index);
    const dx = Math.round(pos.gx);
    const dy = Math.round(pos.gy);
    markRect(blocked, cols, rows, dx - 1, dy, dx, dy);
  });

  return { cols, rows, blocked };
}

export function isWalkable(gx: number, gy: number, grid: CollisionGrid): boolean {
  const x = Math.round(gx);
  const y = Math.round(gy);
  if (x < 0 || y < 0 || x >= grid.cols || y >= grid.rows) return false;
  return !grid.blocked[x][y];
}

export function findNearestWalkable(gx: number, gy: number, grid: CollisionGrid): GridPoint {
  const sx = Math.max(0, Math.min(grid.cols - 1, Math.round(gx)));
  const sy = Math.max(0, Math.min(grid.rows - 1, Math.round(gy)));
  if (!grid.blocked[sx][sy]) return { gx: sx, gy: sy };

  for (let r = 1; r <= 5; r++) {
    for (let dx = -r; dx <= r; dx++) {
      for (let dy = -r; dy <= r; dy++) {
        const nx = sx + dx;
        const ny = sy + dy;
        if (nx >= 0 && ny >= 0 && nx < grid.cols && ny < grid.rows && !grid.blocked[nx][ny]) {
          return { gx: nx, gy: ny };
        }
      }
    }
  }
  return { gx: 4, gy: 4 };
}

interface AStarNode {
  x: number;
  y: number;
  g: number;
  f: number;
  parent: AStarNode | null;
}

const DIRS = [
  { dx: 1, dy: 0, cost: 1 },
  { dx: -1, dy: 0, cost: 1 },
  { dx: 0, dy: 1, cost: 1 },
  { dx: 0, dy: -1, cost: 1 },
  { dx: 1, dy: 1, cost: 1.414 },
  { dx: 1, dy: -1, cost: 1.414 },
  { dx: -1, dy: 1, cost: 1.414 },
  { dx: -1, dy: -1, cost: 1.414 },
];

export function findPath(
  startGx: number,
  startGy: number,
  goalGx: number,
  goalGy: number,
  grid: CollisionGrid
): GridPoint[] {
  const start = findNearestWalkable(startGx, startGy, grid);
  const goal = findNearestWalkable(goalGx, goalGy, grid);

  if (start.gx === goal.gx && start.gy === goal.gy) {
    return [{ gx: goalGx, gy: goalGy }];
  }

  const key = (x: number, y: number) => `${x},${y}`;
  const open: AStarNode[] = [
    {
      x: start.gx,
      y: start.gy,
      g: 0,
      f: Math.hypot(goal.gx - start.gx, goal.gy - start.gy),
      parent: null,
    },
  ];
  const closed = new Set<string>();
  const bestG = new Map<string, number>([[key(start.gx, start.gy), 0]]);

  let iterations = 0;
  const maxIterations = 450;

  while (open.length > 0 && iterations < maxIterations) {
    iterations++;
    let bestIdx = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i].f < open[bestIdx].f) bestIdx = i;
    }
    const current = open.splice(bestIdx, 1)[0];

    if (current.x === goal.gx && current.y === goal.gy) {
      const path: GridPoint[] = [];
      let curr: AStarNode | null = current;
      while (curr && curr.parent) {
        path.unshift({ gx: curr.x, gy: curr.y });
        curr = curr.parent;
      }
      // Replace final integer step with exact sub-tile goal if walkable
      if (path.length > 0) {
        path[path.length - 1] = { gx: goalGx, gy: goalGy };
      } else {
        path.push({ gx: goalGx, gy: goalGy });
      }
      return path;
    }

    closed.add(key(current.x, current.y));

    for (const dir of DIRS) {
      const nx = current.x + dir.dx;
      const ny = current.y + dir.dy;
      if (nx < 0 || ny < 0 || nx >= grid.cols || ny >= grid.rows) continue;
      if (grid.blocked[nx][ny]) continue;
      const nKey = key(nx, ny);
      if (closed.has(nKey)) continue;

      // Prevent diagonal corner-cutting through obstacles
      if (dir.dx !== 0 && dir.dy !== 0) {
        if (grid.blocked[current.x + dir.dx][current.y] || grid.blocked[current.x][current.y + dir.dy]) {
          continue;
        }
      }

      const tentativeG = current.g + dir.cost;
      const prevG = bestG.get(nKey);
      if (prevG === undefined || tentativeG < prevG) {
        bestG.set(nKey, tentativeG);
        open.push({
          x: nx,
          y: ny,
          g: tentativeG,
          f: tentativeG + Math.hypot(goal.gx - nx, goal.gy - ny),
          parent: current,
        });
      }
    }
  }

  // Fallback direct target if grid is crowded
  return [{ gx: goal.gx, gy: goal.gy }];
}
