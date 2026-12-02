import type { Agent, DecorationItem } from '../types/office';
import {
  type CollisionGrid,
  type GridPoint,
  buildCollisionGrid,
  findPath,
  getEffectiveDeskPos,
} from './pathfinding';
import { soundEngine } from './soundEngine';

export type AgentMotionMode =
  | 'idle_roaming'
  | 'walking_to_desk'
  | 'working'
  | 'walking_to_meeting'
  | 'delivering';

export interface CharacterMotionState {
  gx: number;
  gy: number;
  path: GridPoint[];
  isWalking: boolean;
  walkPhase: number;
  facingX: number;
  mode: AgentMotionMode;
  idleSince: number;
  nextWanderAt: number;
  speechText: string;
  prevAgentStatus: Agent['status'];
}

export interface DeliveryPacket {
  id: string;
  fromGx: number;
  fromGy: number;
  toGx: number;
  toGy: number;
  progress: number; // 0..1
  color: string;
}

const ROAM_WAYPOINTS: GridPoint[] = [
  { gx: 2.2, gy: 9.5 }, // Pantry / Mesin Kopi
  { gx: 2.3, gy: 7.3 }, // Sofa Istirahat
  { gx: 5.2, gy: 4.3 }, // Koridor Tengah
  { gx: 8.4, gy: 3.5 }, // Ruang Rapat
  { gx: 4.2, gy: 3.8 }, // Area Dekat Owner
];

const MEETING_SEATS: GridPoint[] = [
  { gx: 8.2, gy: 1.4 },
  { gx: 9.3, gy: 1.4 },
  { gx: 10.4, gy: 1.4 },
  { gx: 8.2, gy: 3.3 },
  { gx: 9.3, gy: 3.3 },
  { gx: 10.4, gy: 3.3 },
];

function getWorkingSpeech(agent: Agent): string {
  if (agent.streamingText && agent.streamingText.trim().length > 0) {
    const clean = agent.streamingText
      .replace(/[#*`_>\[\]|-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const words = clean.split(' ').filter(Boolean);
    if (words.length > 0) {
      const tail = words.slice(-4).join(' ');
      return tail.length > 26 ? `...${tail.slice(-24)}` : `${tail}...`;
    }
  }
  const active = agent.taskQueue[0]?.instruction?.toLowerCase() ?? agent.lastInstruction?.toLowerCase() ?? '';
  if (active.includes('surat') || active.includes('dokumen') || active.includes('draf')) {
    return 'Menyusun draf...';
  }
  if (active.includes('riset') || active.includes('ide') || active.includes('konten')) {
    return 'Meriset topik...';
  }
  if (active.includes('analisis') || active.includes('data') || active.includes('kajian')) {
    return 'Menganalisis...';
  }
  if (active.includes('sop') || active.includes('checklist')) {
    return 'Menyusun SOP...';
  }
  return 'Memproses tugas...';
}

export class OfficeMotionManager {
  private agentStates = new Map<string, CharacterMotionState>();
  private deliveryPackets: DeliveryPacket[] = [];
  private collisionGrid: CollisionGrid | null = null;

  private ownerState: CharacterMotionState = {
    gx: 2.1,
    gy: 2.65,
    path: [],
    isWalking: false,
    walkPhase: 0,
    facingX: 1,
    mode: 'idle_roaming',
    idleSince: 0,
    nextWanderAt: 999999,
    speechText: '',
    prevAgentStatus: 'idle',
  };

  getCollisionGrid(): CollisionGrid | null {
    return this.collisionGrid;
  }

  getOwnerState(): CharacterMotionState {
    return this.ownerState;
  }

  getDeliveryPackets(): DeliveryPacket[] {
    return this.deliveryPackets;
  }

  spawnHandoverPacket(fromAgentId: string, toAgentId: string, color: string, agents: Agent[]) {
    const fromIdx = agents.findIndex((a) => a.id === fromAgentId);
    const toIdx = agents.findIndex((a) => a.id === toAgentId);
    if (fromIdx === -1 || toIdx === -1) return;
    const fromPos = getEffectiveDeskPos(agents[fromIdx], fromIdx);
    const toPos = getEffectiveDeskPos(agents[toIdx], toIdx);
    this.deliveryPackets.push({
      id: `handover-${fromAgentId}-${toAgentId}-${Date.now()}`,
      fromGx: fromPos.gx,
      fromGy: fromPos.gy,
      toGx: toPos.gx,
      toGy: toPos.gy,
      progress: 0,
      color,
    });
  }

  setOwnerTarget(gx: number, gy: number) {
    if (!this.collisionGrid) {
      this.ownerState.path = [{ gx, gy }];
      return;
    }
    this.ownerState.path = findPath(
      this.ownerState.gx,
      this.ownerState.gy,
      gx,
      gy,
      this.collisionGrid
    );
  }

  getAgentState(agent: Agent, index: number, nowSec: number): CharacterMotionState {
    const desk = getEffectiveDeskPos(agent, index);
    const seatGx = desk.gx;
    const seatGy = desk.gy + 0.62;

    let state = this.agentStates.get(agent.id);
    if (!state) {
      state = {
        gx: seatGx,
        gy: seatGy,
        path: [],
        isWalking: false,
        walkPhase: Math.random() * Math.PI * 2,
        facingX: 1,
        mode: 'idle_roaming',
        idleSince: nowSec,
        nextWanderAt: nowSec + 15 + Math.random() * 8,
        speechText: '',
        prevAgentStatus: agent.status,
      };
      this.agentStates.set(agent.id, state);
    }
    return state;
  }

  update(
    agents: Agent[],
    decorations: DecorationItem[],
    isMeetingOpen: boolean,
    dtSec: number,
    nowSec: number
  ) {
    const extraRows = Math.max(0, Math.floor((agents.length - 1) / 3) - 1);
    const cols = 13;
    const rows = 11 + extraRows * 3;
    const grid = buildCollisionGrid(cols, rows, agents, decorations);
    this.collisionGrid = grid;

    // 1. Update Owner movement along A* path
    this.stepPathMotion(this.ownerState, dtSec, 2.7);

    let anyWorkingAtDesk = false;

    // 2. Update each AI Agent State Machine
    agents.forEach((agent, index) => {
      const state = this.getAgentState(agent, index, nowSec);
      const desk = getEffectiveDeskPos(agent, index);
      const seatGx = desk.gx;
      const seatGy = desk.gy + 0.62;
      const distToSeat = Math.hypot(state.gx - seatGx, state.gy - seatGy);

      // Detect completion -> spawn glowing delivery packet to Meja Owner (2.1, 2.0)
      if (state.prevAgentStatus === 'working' && agent.status === 'done') {
        state.mode = 'delivering';
        this.deliveryPackets.push({
          id: `${agent.id}-${nowSec}`,
          fromGx: desk.gx,
          fromGy: desk.gy,
          toGx: 2.1,
          toGy: 2.0,
          progress: 0,
          color: agent.color,
        });
      }
      state.prevAgentStatus = agent.status;

      if (agent.status === 'working') {
        state.idleSince = nowSec;
        state.speechText = getWorkingSpeech(agent);
        if (distToSeat > 0.18) {
          state.mode = 'walking_to_desk';
          if (state.path.length === 0) {
            state.path = findPath(state.gx, state.gy, seatGx, seatGy, grid);
          }
        } else {
          state.mode = 'working';
          state.path = [];
          anyWorkingAtDesk = true;
        }
      } else if (agent.status === 'done' || agent.status === 'error') {
        state.idleSince = nowSec;
        state.speechText = agent.status === 'done' ? 'Selesai!' : 'Ada kendala';
        if (distToSeat > 0.18 && state.path.length === 0) {
          state.path = findPath(state.gx, state.gy, seatGx, seatGy, grid);
        }
      } else if (isMeetingOpen) {
        state.mode = 'walking_to_meeting';
        state.speechText = 'Rapat...';
        const meetSeat = MEETING_SEATS[index % MEETING_SEATS.length];
        if (
          Math.hypot(state.gx - meetSeat.gx, state.gy - meetSeat.gy) > 0.25 &&
          state.path.length === 0
        ) {
          state.path = findPath(state.gx, state.gy, meetSeat.gx, meetSeat.gy, grid);
        }
      } else {
        // Idle state: roam after >15s idle
        state.mode = 'idle_roaming';
        state.speechText = '';
        if (!state.isWalking && nowSec >= state.nextWanderAt && nowSec - state.idleSince >= 15) {
          if (distToSeat < 0.35) {
            const wp = ROAM_WAYPOINTS[Math.floor(Math.random() * ROAM_WAYPOINTS.length)];
            state.path = findPath(state.gx, state.gy, wp.gx, wp.gy, grid);
            state.nextWanderAt = nowSec + 8 + Math.random() * 6;
          } else {
            state.path = findPath(state.gx, state.gy, seatGx, seatGy, grid);
            state.nextWanderAt = nowSec + 16 + Math.random() * 10;
          }
        }
      }

      const speed = state.mode === 'walking_to_desk' || state.mode === 'walking_to_meeting' ? 2.5 : 1.75;
      this.stepPathMotion(state, dtSec, speed);
    });

    // 3. Play soft typing sound when any agent is typing
    if (anyWorkingAtDesk) {
      soundEngine.playTypingTick(nowSec * 1000);
    }

    // 4. Update glowing delivery packets
    for (let i = this.deliveryPackets.length - 1; i >= 0; i--) {
      this.deliveryPackets[i].progress += dtSec * 0.9;
      if (this.deliveryPackets[i].progress >= 1) {
        this.deliveryPackets.splice(i, 1);
      }
    }
  }

  private stepPathMotion(state: CharacterMotionState, dtSec: number, speed: number) {
    if (state.path.length === 0) {
      state.isWalking = false;
      return;
    }

    state.isWalking = true;
    let remaining = speed * dtSec;

    while (remaining > 0 && state.path.length > 0) {
      const next = state.path[0];
      const dx = next.gx - state.gx;
      const dy = next.gy - state.gy;
      const dist = Math.hypot(dx, dy);

      if (dist <= remaining) {
        state.gx = next.gx;
        state.gy = next.gy;
        state.path.shift();
        remaining -= dist;
      } else {
        state.gx += (dx / dist) * remaining;
        state.gy += (dy / dist) * remaining;
        const screenDx = dx - dy;
        if (Math.abs(screenDx) > 0.01) {
          state.facingX = screenDx >= 0 ? 1 : -1;
        }
        remaining = 0;
      }
    }

    state.walkPhase += dtSec * 11.5;
    if (state.path.length === 0) {
      state.isWalking = false;
    }
  }
}
