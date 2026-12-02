import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  ActivityLogEntry,
  Agent,
  APISettings,
  ArtifactItem,
  CustomTool,
  DecorationItem,
  DecorationType,
  KnowledgeDocument,
  LightingMode,
  OfficeConfig,
  OwnerInboxItem,
  PipelineStep,
  ProjectPipeline,
  TaskItem,
  ToastMessage,
} from '../types/office';
import {
  loadOrMigrateOfficeData,
  syncActivityLogToDb,
  syncAgentsToDb,
  syncArtifactsToDb,
  syncInboxToDb,
  syncKnowledgeToDb,
  syncMetaToDb,
} from '../db/officeDb';
import { soundEngine } from '../engine/soundEngine';
import {
  executeAgentTaskStream,
  executeCustomTool,
  planProjectPipeline,
  summarizeAgentMemory,
  triggerWebhook,
} from '../services/aiService';
import { estimateTokens, extractArtifactFromMarkdown } from '../utils/artifactParser';

const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export const DEFAULT_AGENTS: Agent[] = [
  {
    id: 'agent-admin',
    name: 'Admin & Dokumen',
    shortLabel: 'Admin',
    role: 'Otomasi dokumen, surat, ringkasan, follow-up',
    color: '#3b82f6',
    hairColor: '#1e293b',
    systemPrompt:
      'Kamu adalah Spesialis Admin & Dokumen. Tugasmu membuat surat resmi, merangkum dokumen, menyusun notulen, dan menyiapkan pesan follow-up yang rapi dan profesional.',
    status: 'idle',
    taskQueue: [],
    chatHistory: [],
    webhookUrl: '',
    customTools: [],
  },
  {
    id: 'agent-riset',
    name: 'Riset & Konten',
    shortLabel: 'Riset',
    role: 'Brainstorming ide, riset topik, penulisan draft',
    color: '#8b5cf6',
    hairColor: '#451a03',
    systemPrompt:
      'Kamu adalah Spesialis Riset & Konten Kreatif. Tugasmu melakukan brainstorming ide segar, meriset topik mendalam, dan menulis draf artikel, skrip, atau konten menarik.',
    status: 'idle',
    taskQueue: [],
    chatHistory: [],
    webhookUrl: '',
    customTools: [],
  },
  {
    id: 'agent-kajian',
    name: 'Analisis & Kajian',
    shortLabel: 'Kajian',
    role: 'Bedah data, evaluasi masalah, rekomendasi strategis',
    color: '#10b981',
    hairColor: '#0f172a',
    systemPrompt:
      'Kamu adalah Analis Strategis. Tugasmu membedah data atau permasalahan kompleks, mengidentifikasi akar masalah, mengevaluasi risiko, dan memberikan rekomendasi berbasis logika yang tajam.',
    status: 'idle',
    taskQueue: [],
    chatHistory: [],
    webhookUrl: '',
    customTools: [],
  },
  {
    id: 'agent-ops',
    name: 'Operasional',
    shortLabel: 'Ops',
    role: 'Checklist proyek, SOP, koordinasi tugas harian',
    color: '#f59e0b',
    hairColor: '#292524',
    systemPrompt:
      'Kamu adalah Manajer Operasional. Tugasmu menyusun SOP, membuat checklist proyek yang actionable, mengatur timeline, dan memastikan koordinasi tugas harian berjalan lancar.',
    status: 'idle',
    taskQueue: [],
    chatHistory: [],
    webhookUrl: '',
    customTools: [],
  },
  {
    id: 'agent-monitoring',
    name: 'Monitoring',
    shortLabel: 'Monitor',
    role: 'Rekap progres seluruh agen dan deteksi bottleneck',
    color: '#ec4899',
    hairColor: '#312e81',
    systemPrompt:
      'Kamu adalah Kepala Monitoring & Quality Control. Tugasmu merekap progres kerja, mendeteksi bottleneck atau hambatan proses, dan memberikan saran optimasi alur kerja.',
    status: 'idle',
    taskQueue: [],
    chatHistory: [],
    webhookUrl: '',
    customTools: [],
  },
];

export const DEFAULT_DECORATIONS: DecorationItem[] = [
  { id: 'dec-plant-1', type: 'plant', gx: 1, gy: 1 },
  { id: 'dec-plant-2', type: 'plant', gx: 12, gy: 1 },
  { id: 'dec-plant-3', type: 'plant', gx: 1, gy: 10 },
  { id: 'dec-plant-4', type: 'plant', gx: 12, gy: 9 },
  { id: 'dec-lamp-1', type: 'lamp', gx: 4, gy: 1 },
];

export const DEFAULT_KNOWLEDGE: KnowledgeDocument[] = [
  {
    id: 'kb-default-1',
    title: 'Profil Perusahaan & Nada Komunikasi',
    content:
      'Perusahaan bergerak di bidang solusi digital & otomasi AI. Gunakan bahasa Indonesia yang ringkas, jelas, profesional, dan berorientasi pada solusi nyata.',
    fileType: 'md',
    allowedAgentIds: ['agent-admin', 'agent-riset', 'agent-kajian'],
    createdAt: Date.now(),
  },
];

export const DEFAULT_API_SETTINGS: APISettings = {
  provider: 'demo',
  geminiApiKey: '',
  geminiModel: 'gemini-2.5-flash',
  openaiBaseUrl: 'https://openrouter.ai/api/v1',
  openaiApiKey: '',
  openaiModel: 'openai/gpt-4o-mini',
};

const runningAgents = new Set<string>();
const agentAbortControllers = new Map<string, AbortController>();
let pipelineAbortController: AbortController | null = null;

interface OfficeState {
  dbReady: boolean;
  officeName: string;
  agents: Agent[];
  apiSettings: APISettings;
  activityLog: ActivityLogEntry[];
  totalCompletedTasks: number;
  toasts: ToastMessage[];
  decorations: DecorationItem[];
  lightingMode: LightingMode;
  isMuted: boolean;
  knowledgeBase: KnowledgeDocument[];
  ownerInbox: OwnerInboxItem[];
  artifacts: ArtifactItem[];
  activePipeline: ProjectPipeline | null;
  handoverEvent: { id: string; fromAgentId: string; toAgentId: string; color: string } | null;

  // UI state
  selectedAgentId: string | null;
  followTargetId: string | null;
  isMeetingOpen: boolean;
  isSettingsOpen: boolean;
  isActivityLogOpen: boolean;
  isArchiveOpen: boolean;
  isOwnerInboxOpen: boolean;
  viewingArtifact: ArtifactItem | null;
  isDivisionModalOpen: boolean;
  editingAgentId: string | null;
  isBuildMode: boolean;
  buildTool: 'move' | 'plant' | 'lamp' | 'erase';
  buildSelectedAgentId: string | null;

  // Hydration
  hydrateFromDb: () => Promise<void>;

  // Actions
  setOfficeName: (name: string) => void;
  setApiSettings: (settings: Partial<APISettings>) => void;
  setLightingMode: (mode: LightingMode) => void;
  toggleMute: () => void;
  setSelectedAgentId: (id: string | null) => void;
  setFollowTargetId: (id: string | null) => void;
  setBuildMode: (open: boolean) => void;
  setBuildTool: (tool: 'move' | 'plant' | 'lamp' | 'erase') => void;
  setBuildSelectedAgentId: (id: string | null) => void;
  moveAgentDesk: (agentId: string, gx: number, gy: number) => void;
  addDecoration: (type: DecorationType, gx: number, gy: number) => void;
  removeDecorationAt: (gx: number, gy: number) => void;
  updateAgentAppearance: (agentId: string, color: string, hairColor: string) => void;
  setMeetingOpen: (open: boolean) => void;
  setSettingsOpen: (open: boolean) => void;
  setActivityLogOpen: (open: boolean) => void;
  setArchiveOpen: (open: boolean) => void;
  setOwnerInboxOpen: (open: boolean) => void;
  setViewingArtifact: (artifact: ArtifactItem | null) => void;
  openDivisionModal: (agentId?: string | null) => void;
  closeDivisionModal: () => void;

  addKnowledgeDoc: (doc: Omit<KnowledgeDocument, 'id' | 'createdAt'>) => void;
  updateKnowledgeDocAccess: (docId: string, allowedAgentIds: string[]) => void;
  deleteKnowledgeDoc: (docId: string) => void;

  markInboxRead: (id: string) => void;
  clearOwnerInbox: () => void;
  deleteArtifact: (id: string) => void;

  addAgent: (data: {
    name: string;
    shortLabel: string;
    role: string;
    color: string;
    systemPrompt: string;
    webhookUrl?: string;
  }) => void;
  updateAgent: (
    agentId: string,
    patch: Partial<
      Pick<Agent, 'name' | 'shortLabel' | 'role' | 'color' | 'systemPrompt' | 'webhookUrl'>
    >
  ) => void;
  deleteAgent: (agentId: string) => void;
  clearAgentHistory: (agentId: string) => void;
  compressAgentMemory: (agentId: string) => Promise<void>;
  resetTokenStats: () => void;

  addCustomTool: (agentId: string, tool: Omit<CustomTool, 'id'>) => void;
  deleteCustomTool: (agentId: string, toolId: string) => void;
  runCustomTool: (agentId: string, toolId: string, lastOutput: string) => Promise<void>;

  dispatchTask: (agentId: string, instruction: string) => void;
  abortAgentTask: (agentId: string) => void;
  retryAgentTask: (agentId: string) => void;

  startProjectPipeline: (goal: string, requireApproval: boolean) => Promise<void>;
  approvePipelineStep: (revisedInstruction?: string) => Promise<void>;
  retryPipelineStep: () => Promise<void>;
  abortPipeline: () => void;
  clearPipeline: () => void;

  clearActivityLog: () => void;
  addToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;

  exportConfig: () => string;
  importConfig: (jsonStr: string) => { ok: boolean; error?: string };
  resetToDefault: () => void;
}

export const useOfficeStore = create<OfficeState>()(
  persist(
    (set, get) => {
      const recordTokensAndArtifact = (
        agentId: string,
        agentName: string,
        inputText: string,
        outputText: string
      ) => {
        const inTok = estimateTokens(inputText);
        const outTok = estimateTokens(outputText);
        const artifact = extractArtifactFromMarkdown(outputText, agentId, agentName);

        set((s) => {
          const nextAgents = s.agents.map((a) =>
            a.id === agentId
              ? {
                  ...a,
                  tokenUsage: {
                    inputTokens: (a.tokenUsage?.inputTokens ?? 0) + inTok,
                    outputTokens: (a.tokenUsage?.outputTokens ?? 0) + outTok,
                    requestCount: (a.tokenUsage?.requestCount ?? 0) + 1,
                  },
                }
              : a
          );
          const nextArtifacts = artifact
            ? [artifact, ...s.artifacts].slice(0, 80)
            : s.artifacts;
          void syncAgentsToDb(nextAgents);
          if (artifact) void syncArtifactsToDb(nextArtifacts);
          return { agents: nextAgents, artifacts: nextArtifacts };
        });
      };

      const processAgentQueue = async (agentId: string) => {
        if (runningAgents.has(agentId)) return;
        runningAgents.add(agentId);

        try {
          while (true) {
            const state = get();
            const agent = state.agents.find((a) => a.id === agentId);
            if (!agent) break;

            const nextTask = agent.taskQueue.find((t) => t.status === 'queued');
            if (!nextTask) break;

            const controller = new AbortController();
            agentAbortControllers.set(agentId, controller);

            set((s) => ({
              agents: s.agents.map((a) =>
                a.id === agentId
                  ? {
                      ...a,
                      status: 'working',
                      errorMessage: undefined,
                      streamingText: '',
                      lastInstruction: nextTask.instruction,
                      taskQueue: a.taskQueue.map((t) =>
                        t.id === nextTask.id ? { ...t, status: 'running' } : t
                      ),
                    }
                  : a
              ),
              activityLog: [
                {
                  id: uid(),
                  timestamp: Date.now(),
                  agentId: agent.id,
                  agentName: agent.name,
                  agentColor: agent.color,
                  instruction: nextTask.instruction,
                  status: 'started' as const,
                },
                ...s.activityLog,
              ].slice(0, 100),
            }));

            try {
              const latestAgent = get().agents.find((a) => a.id === agentId);
              if (!latestAgent) break;

              const result = await executeAgentTaskStream(
                latestAgent,
                nextTask.instruction,
                get().apiSettings,
                get().knowledgeBase,
                (accumulated) => {
                  set((s) => ({
                    agents: s.agents.map((a) =>
                      a.id === agentId ? { ...a, streamingText: accumulated } : a
                    ),
                  }));
                },
                controller.signal
              );

              if (latestAgent.webhookUrl) {
                void triggerWebhook(latestAgent.webhookUrl, {
                  event: 'task_completed',
                  agentId: latestAgent.id,
                  agentName: latestAgent.name,
                  instruction: nextTask.instruction,
                  result,
                  timestamp: Date.now(),
                });
              }

              const now = Date.now();
              set((s) => {
                const nextCompleted = s.totalCompletedTasks + 1;
                const nextLog = [
                  {
                    id: uid(),
                    timestamp: now,
                    agentId: latestAgent.id,
                    agentName: latestAgent.name,
                    agentColor: latestAgent.color,
                    instruction: nextTask.instruction,
                    status: 'completed' as const,
                    summary: result.slice(0, 120),
                  },
                  ...s.activityLog,
                ].slice(0, 100);

                void syncMetaToDb('totalCompletedTasks', nextCompleted);
                void syncActivityLogToDb(nextLog);

                return {
                  totalCompletedTasks: nextCompleted,
                  agents: s.agents.map((a) =>
                    a.id === agentId
                      ? {
                          ...a,
                          status: 'done',
                          lastDoneAt: now,
                          streamingText: undefined,
                          taskQueue: a.taskQueue.filter((t) => t.id !== nextTask.id),
                          chatHistory: [
                            ...a.chatHistory,
                            {
                              id: uid(),
                              role: 'assistant',
                              content: result,
                              timestamp: now,
                              taskId: nextTask.id,
                            },
                          ],
                        }
                      : a
                  ),
                  activityLog: nextLog,
                };
              });

              recordTokensAndArtifact(
                latestAgent.id,
                latestAgent.name,
                `${latestAgent.systemPrompt} ${nextTask.instruction}`,
                result
              );

              soundEngine.playDoneChime();
              get().addToast({
                type: 'success',
                title: `${latestAgent.name} selesai!`,
                description: nextTask.instruction.slice(0, 70),
              });

              setTimeout(() => {
                set((s) => ({
                  agents: s.agents.map((a) =>
                    a.id === agentId && a.status === 'done' && a.taskQueue.length === 0
                      ? { ...a, status: 'idle' }
                      : a
                  ),
                }));
              }, 2600);
            } catch (err) {
              const isAbort = err instanceof DOMException && err.name === 'AbortError';
              const message = isAbort
                ? 'Generasi dihentikan oleh pengguna.'
                : err instanceof Error
                ? err.message
                : 'Terjadi kesalahan saat memproses tugas.';
              const latestAgent = get().agents.find((a) => a.id === agentId);

              set((s) => ({
                agents: s.agents.map((a) =>
                  a.id === agentId
                    ? {
                        ...a,
                        status: isAbort ? 'idle' : 'error',
                        errorMessage: isAbort ? undefined : message,
                        streamingText: undefined,
                        taskQueue: a.taskQueue.filter((t) => t.id !== nextTask.id),
                        chatHistory: [
                          ...a.chatHistory,
                          {
                            id: uid(),
                            role: 'system',
                            content: isAbort
                              ? '⏹️ **Dihentikan:** Generasi dibatalkan oleh pengguna.'
                              : `⚠️ **Error:** ${message}`,
                            timestamp: Date.now(),
                            taskId: nextTask.id,
                          },
                        ],
                      }
                    : a
                ),
                activityLog: latestAgent
                  ? [
                      {
                        id: uid(),
                        timestamp: Date.now(),
                        agentId: latestAgent.id,
                        agentName: latestAgent.name,
                        agentColor: latestAgent.color,
                        instruction: nextTask.instruction,
                        status: 'failed' as const,
                        summary: message,
                      },
                      ...s.activityLog,
                    ].slice(0, 100)
                  : s.activityLog,
              }));

              if (!isAbort) {
                get().addToast({
                  type: 'error',
                  title: `Error di ${latestAgent?.name ?? 'Agen'}`,
                  description: message,
                });
              }
            } finally {
              agentAbortControllers.delete(agentId);
            }
          }
        } finally {
          runningAgents.delete(agentId);
        }
      };

      const executePipelineFromIndex = async (startIndex: number) => {
        const pipeline = get().activePipeline;
        if (!pipeline) return;

        pipelineAbortController = new AbortController();

        for (let i = startIndex; i < pipeline.steps.length; i++) {
          const currentPipe = get().activePipeline;
          if (!currentPipe || currentPipe.status === 'aborted') return;

          const step = currentPipe.steps[i];
          const agent = get().agents.find((a) => a.id === step.agentId);
          if (!agent) continue;

          const prevOutput = i > 0 ? currentPipe.steps[i - 1].output : undefined;
          const fullInstruction = prevOutput
            ? `${step.instruction}\n\n---\nKonteks hasil tahap sebelumnya:\n${prevOutput}`
            : step.instruction;

          set((s) => ({
            activePipeline: s.activePipeline
              ? {
                  ...s.activePipeline,
                  status: 'running',
                  currentStepIndex: i,
                  steps: s.activePipeline.steps.map((st, idx) =>
                    idx === i ? { ...st, status: 'running', error: undefined } : st
                  ),
                }
              : null,
            agents: s.agents.map((a) =>
              a.id === agent.id
                ? {
                    ...a,
                    status: 'working',
                    streamingText: '',
                    lastInstruction: step.instruction,
                  }
                : a
            ),
          }));

          try {
            const result = await executeAgentTaskStream(
              agent,
              fullInstruction,
              get().apiSettings,
              get().knowledgeBase,
              (accumulated) => {
                set((s) => ({
                  agents: s.agents.map((a) =>
                    a.id === agent.id ? { ...a, streamingText: accumulated } : a
                  ),
                }));
              },
              pipelineAbortController.signal
            );

            const nextStep = get().activePipeline?.steps[i + 1];
            const isLast = i === currentPipe.steps.length - 1;

            set((s) => {
              const nextCompleted = s.totalCompletedTasks + 1;
              void syncMetaToDb('totalCompletedTasks', nextCompleted);
              return {
                totalCompletedTasks: nextCompleted,
                handoverEvent: nextStep
                  ? {
                      id: uid(),
                      fromAgentId: agent.id,
                      toAgentId: nextStep.agentId,
                      color: agent.color,
                    }
                  : s.handoverEvent,
                agents: s.agents.map((a) =>
                  a.id === agent.id
                    ? {
                        ...a,
                        status: 'done',
                        streamingText: undefined,
                        chatHistory: [
                          ...a.chatHistory,
                          {
                            id: uid(),
                            role: 'user',
                            content: `[Proyek] ${step.instruction}`,
                            timestamp: Date.now(),
                          },
                          {
                            id: uid(),
                            role: 'assistant',
                            content: result,
                            timestamp: Date.now(),
                          },
                        ],
                      }
                    : a
                ),
                activePipeline: s.activePipeline
                  ? {
                      ...s.activePipeline,
                      status: isLast
                        ? 'completed'
                        : s.activePipeline.requireApproval
                        ? 'paused_approval'
                        : 'running',
                      steps: s.activePipeline.steps.map((st, idx) =>
                        idx === i
                          ? {
                              ...st,
                              status:
                                !isLast && s.activePipeline?.requireApproval
                                  ? 'awaiting_approval'
                                  : 'completed',
                              output: result,
                            }
                          : st
                      ),
                    }
                  : null,
              };
            });

            recordTokensAndArtifact(agent.id, agent.name, fullInstruction, result);

            setTimeout(() => {
              set((s) => ({
                agents: s.agents.map((a) =>
                  a.id === agent.id && a.status === 'done' ? { ...a, status: 'idle' } : a
                ),
              }));
            }, 2200);

            if (isLast) {
              soundEngine.playDoneChime();
              const goalTitle = get().activePipeline?.goal || 'Proyek Multi-Divisi';
              set((s) => {
                const nextInbox = [
                  {
                    id: uid(),
                    title: goalTitle,
                    content: result,
                    sourceName: `${agent.name} (Final Pipeline)`,
                    timestamp: Date.now(),
                    read: false,
                  },
                  ...s.ownerInbox,
                ].slice(0, 40);
                void syncInboxToDb(nextInbox);
                return { ownerInbox: nextInbox };
              });
              get().addToast({
                type: 'success',
                title: 'Proyek Multi-Divisi Selesai!',
                description: 'Hasil akhir telah masuk ke Inbox Meja Kamu.',
              });
              return;
            }

            if (get().activePipeline?.requireApproval) {
              get().addToast({
                type: 'info',
                title: `Tahap ${i + 1} Menunggu Approval`,
                description: `Periksa hasil ${agent.name} sebelum lanjut ke tahap berikutnya.`,
              });
              return;
            }
          } catch (err) {
            const isAbort = err instanceof DOMException && err.name === 'AbortError';
            const message = isAbort
              ? 'Pipeline dihentikan oleh pengguna.'
              : err instanceof Error
              ? err.message
              : 'Gagal mengeksekusi tahap proyek.';

            set((s) => ({
              agents: s.agents.map((a) =>
                a.id === agent.id
                  ? { ...a, status: isAbort ? 'idle' : 'error', streamingText: undefined }
                  : a
              ),
              activePipeline: s.activePipeline
                ? {
                    ...s.activePipeline,
                    status: isAbort ? 'aborted' : 'failed',
                    steps: s.activePipeline.steps.map((st, idx) =>
                      idx === i ? { ...st, status: 'failed', error: message } : st
                    ),
                  }
                : null,
            }));
            return;
          }
        }
      };

      return {
        dbReady: false,
        officeName: 'Kantor Virtual AI',
        agents: DEFAULT_AGENTS,
        apiSettings: DEFAULT_API_SETTINGS,
        activityLog: [],
        totalCompletedTasks: 0,
        toasts: [],
        decorations: DEFAULT_DECORATIONS,
        lightingMode: 'auto',
        isMuted: false,
        knowledgeBase: DEFAULT_KNOWLEDGE,
        ownerInbox: [],
        artifacts: [],
        activePipeline: null,
        handoverEvent: null,

        selectedAgentId: null,
        followTargetId: null,
        isMeetingOpen: false,
        isSettingsOpen: false,
        isActivityLogOpen: false,
        isArchiveOpen: false,
        isOwnerInboxOpen: false,
        viewingArtifact: null,
        isDivisionModalOpen: false,
        editingAgentId: null,
        isBuildMode: false,
        buildTool: 'move',
        buildSelectedAgentId: null,

        hydrateFromDb: async () => {
          const data = await loadOrMigrateOfficeData();
          soundEngine.setMuted(get().isMuted);
          if (data.migratedOrLoaded) {
            set({
              dbReady: true,
              officeName: data.officeName ?? get().officeName,
              agents: data.agents ?? get().agents,
              apiSettings: data.apiSettings ?? get().apiSettings,
              decorations: data.decorations ?? get().decorations,
              knowledgeBase: data.knowledgeBase ?? get().knowledgeBase,
              ownerInbox: data.ownerInbox ?? get().ownerInbox,
              artifacts: data.artifacts ?? get().artifacts,
              activityLog: data.activityLog ?? get().activityLog,
              totalCompletedTasks: data.totalCompletedTasks ?? get().totalCompletedTasks,
            });
          } else {
            set({ dbReady: true });
            void syncAgentsToDb(get().agents);
            void syncKnowledgeToDb(get().knowledgeBase);
            void syncMetaToDb('decorations', get().decorations);
          }
        },

        setOfficeName: (officeName) => {
          set({ officeName });
          void syncMetaToDb('officeName', officeName);
        },

        setApiSettings: (patch) =>
          set((s) => {
            const next = { ...s.apiSettings, ...patch };
            void syncMetaToDb('apiSettings', next);
            return { apiSettings: next };
          }),

        setLightingMode: (lightingMode) => set({ lightingMode }),
        toggleMute: () =>
          set((s) => {
            const next = !s.isMuted;
            soundEngine.setMuted(next);
            return { isMuted: next };
          }),

        setSelectedAgentId: (selectedAgentId) => set({ selectedAgentId }),
        setFollowTargetId: (followTargetId) => set({ followTargetId }),
        setBuildMode: (isBuildMode) =>
          set({
            isBuildMode,
            buildSelectedAgentId: null,
            selectedAgentId: isBuildMode ? null : get().selectedAgentId,
          }),
        setBuildTool: (buildTool) => set({ buildTool }),
        setBuildSelectedAgentId: (buildSelectedAgentId) => set({ buildSelectedAgentId }),

        moveAgentDesk: (agentId, gx, gy) =>
          set((s) => {
            const nextAgents = s.agents.map((a) =>
              a.id === agentId ? { ...a, deskPos: { gx, gy } } : a
            );
            void syncAgentsToDb(nextAgents);
            return { agents: nextAgents };
          }),

        addDecoration: (type, gx, gy) =>
          set((s) => {
            if (s.decorations.some((d) => d.gx === gx && d.gy === gy)) return s;
            const next = [...s.decorations, { id: `dec-${uid()}`, type, gx, gy }];
            void syncMetaToDb('decorations', next);
            return { decorations: next };
          }),

        removeDecorationAt: (gx, gy) =>
          set((s) => {
            const next = s.decorations.filter((d) => !(d.gx === gx && d.gy === gy));
            void syncMetaToDb('decorations', next);
            return { decorations: next };
          }),

        updateAgentAppearance: (agentId, color, hairColor) =>
          set((s) => {
            const nextAgents = s.agents.map((a) =>
              a.id === agentId ? { ...a, color, hairColor } : a
            );
            void syncAgentsToDb(nextAgents);
            return { agents: nextAgents };
          }),

        setMeetingOpen: (isMeetingOpen) => set({ isMeetingOpen }),
        setSettingsOpen: (isSettingsOpen) => set({ isSettingsOpen }),
        setActivityLogOpen: (isActivityLogOpen) => set({ isActivityLogOpen }),
        setArchiveOpen: (isArchiveOpen) => set({ isArchiveOpen }),
        setOwnerInboxOpen: (isOwnerInboxOpen) => set({ isOwnerInboxOpen }),
        setViewingArtifact: (viewingArtifact) => set({ viewingArtifact }),

        openDivisionModal: (agentId = null) =>
          set({ isDivisionModalOpen: true, editingAgentId: agentId }),
        closeDivisionModal: () => set({ isDivisionModalOpen: false, editingAgentId: null }),

        addKnowledgeDoc: (doc) =>
          set((s) => {
            const next = [{ ...doc, id: `kb-${uid()}`, createdAt: Date.now() }, ...s.knowledgeBase];
            void syncKnowledgeToDb(next);
            return { knowledgeBase: next };
          }),

        updateKnowledgeDocAccess: (docId, allowedAgentIds) =>
          set((s) => {
            const next = s.knowledgeBase.map((d) =>
              d.id === docId ? { ...d, allowedAgentIds } : d
            );
            void syncKnowledgeToDb(next);
            return { knowledgeBase: next };
          }),

        deleteKnowledgeDoc: (docId) =>
          set((s) => {
            const next = s.knowledgeBase.filter((d) => d.id !== docId);
            void syncKnowledgeToDb(next);
            return { knowledgeBase: next };
          }),

        markInboxRead: (id) =>
          set((s) => {
            const next = s.ownerInbox.map((item) =>
              item.id === id ? { ...item, read: true } : item
            );
            void syncInboxToDb(next);
            return { ownerInbox: next };
          }),

        clearOwnerInbox: () => {
          set({ ownerInbox: [] });
          void syncInboxToDb([]);
        },

        deleteArtifact: (id) =>
          set((s) => {
            const next = s.artifacts.filter((a) => a.id !== id);
            void syncArtifactsToDb(next);
            return { artifacts: next };
          }),

        addAgent: (data) => {
          const newAgent: Agent = {
            id: `agent-${uid()}`,
            name: data.name.trim(),
            shortLabel: data.shortLabel.trim() || data.name.trim().split(' ')[0],
            role: data.role.trim(),
            color: data.color,
            hairColor: '#1e293b',
            systemPrompt: data.systemPrompt.trim(),
            status: 'idle',
            taskQueue: [],
            chatHistory: [],
            webhookUrl: data.webhookUrl?.trim() || '',
            customTools: [],
          };
          set((s) => {
            const nextAgents = [...s.agents, newAgent];
            void syncAgentsToDb(nextAgents);
            return { agents: nextAgents };
          });
          get().addToast({
            type: 'info',
            title: 'Divisi Ditambahkan',
            description: `Meja "${newAgent.name}" telah ditempatkan di kantor.`,
          });
        },

        updateAgent: (agentId, patch) =>
          set((s) => {
            const nextAgents = s.agents.map((a) =>
              a.id === agentId ? { ...a, ...patch } : a
            );
            void syncAgentsToDb(nextAgents);
            return { agents: nextAgents };
          }),

        deleteAgent: (agentId) =>
          set((s) => {
            const nextAgents = s.agents.filter((a) => a.id !== agentId);
            void syncAgentsToDb(nextAgents);
            return {
              agents: nextAgents,
              selectedAgentId: s.selectedAgentId === agentId ? null : s.selectedAgentId,
            };
          }),

        clearAgentHistory: (agentId) =>
          set((s) => {
            const nextAgents = s.agents.map((a) =>
              a.id === agentId
                ? {
                    ...a,
                    chatHistory: [],
                    memorySummary: undefined,
                    status: 'idle' as const,
                    errorMessage: undefined,
                  }
                : a
            );
            void syncAgentsToDb(nextAgents);
            return { agents: nextAgents };
          }),

        compressAgentMemory: async (agentId) => {
          const agent = get().agents.find((a) => a.id === agentId);
          if (!agent || agent.chatHistory.length < 3) {
            get().addToast({
              type: 'info',
              title: 'Belum Perlu Diringkas',
              description: 'Minimal 3 pesan di riwayat agar memori bisa dikompresi.',
            });
            return;
          }

          try {
            const summary = await summarizeAgentMemory(agent, get().apiSettings);
            set((s) => {
              const nextAgents = s.agents.map((a) =>
                a.id === agentId
                  ? {
                      ...a,
                      memorySummary: summary,
                      chatHistory: a.chatHistory.slice(-2),
                    }
                  : a
              );
              void syncAgentsToDb(nextAgents);
              return { agents: nextAgents };
            });
            get().addToast({
              type: 'success',
              title: 'Memori Diringkas',
              description: `Konteks ${agent.name} berhasil dikompresi untuk hemat token.`,
            });
          } catch (err) {
            get().addToast({
              type: 'error',
              title: 'Gagal Ringkas Memori',
              description: err instanceof Error ? err.message : 'Kesalahan API.',
            });
          }
        },

        resetTokenStats: () =>
          set((s) => {
            const nextAgents = s.agents.map((a) => ({
              ...a,
              tokenUsage: { inputTokens: 0, outputTokens: 0, requestCount: 0 },
            }));
            void syncAgentsToDb(nextAgents);
            return { agents: nextAgents };
          }),

        addCustomTool: (agentId, tool) =>
          set((s) => {
            const nextAgents = s.agents.map((a) =>
              a.id === agentId
                ? {
                    ...a,
                    customTools: [...(a.customTools ?? []), { ...tool, id: `tool-${uid()}` }],
                  }
                : a
            );
            void syncAgentsToDb(nextAgents);
            return { agents: nextAgents };
          }),

        deleteCustomTool: (agentId, toolId) =>
          set((s) => {
            const nextAgents = s.agents.map((a) =>
              a.id === agentId
                ? {
                    ...a,
                    customTools: (a.customTools ?? []).filter((t) => t.id !== toolId),
                  }
                : a
            );
            void syncAgentsToDb(nextAgents);
            return { agents: nextAgents };
          }),

        runCustomTool: async (agentId, toolId, lastOutput) => {
          const agent = get().agents.find((a) => a.id === agentId);
          const tool = agent?.customTools?.find((t) => t.id === toolId);
          if (!agent || !tool) return;

          try {
            const res = await executeCustomTool(tool, agent, lastOutput);
            set((s) => {
              const nextAgents = s.agents.map((a) =>
                a.id === agentId
                  ? {
                      ...a,
                      chatHistory: [
                        ...a.chatHistory,
                        {
                          id: uid(),
                          role: 'system' as const,
                          content: `🔌 **Webhook "${tool.name}" (${res.status}):**\n\`\`\`json\n${res.responseText.slice(0, 800)}\n\`\`\``,
                          timestamp: Date.now(),
                        },
                      ],
                    }
                  : a
              );
              void syncAgentsToDb(nextAgents);
              return { agents: nextAgents };
            });
            get().addToast({
              type: res.ok ? 'success' : 'error',
              title: `Aksi "${tool.name}" (${res.status})`,
              description: res.responseText.slice(0, 70),
            });
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Gagal memanggil webhook (cek CORS/URL).';
            get().addToast({ type: 'error', title: `Gagal "${tool.name}"`, description: msg });
          }
        },

        dispatchTask: (agentId, instruction) => {
          const clean = instruction.trim();
          if (!clean) return;
          soundEngine.playDispatchPop();

          const task: TaskItem = {
            id: `task-${uid()}`,
            instruction: clean,
            status: 'queued',
            createdAt: Date.now(),
          };

          set((s) => ({
            agents: s.agents.map((a) =>
              a.id === agentId
                ? {
                    ...a,
                    taskQueue: [...a.taskQueue, task],
                    chatHistory: [
                      ...a.chatHistory,
                      {
                        id: uid(),
                        role: 'user',
                        content: clean,
                        timestamp: Date.now(),
                        taskId: task.id,
                      },
                    ],
                  }
                : a
            ),
          }));

          void processAgentQueue(agentId);
        },

        abortAgentTask: (agentId) => {
          agentAbortControllers.get(agentId)?.abort();
        },

        retryAgentTask: (agentId) => {
          const agent = get().agents.find((a) => a.id === agentId);
          if (!agent?.lastInstruction) return;
          get().dispatchTask(agentId, agent.lastInstruction);
        },

        startProjectPipeline: async (goal, requireApproval) => {
          const cleanGoal = goal.trim();
          if (!cleanGoal) return;
          soundEngine.playDispatchPop();

          const pipeId = `pipe-${uid()}`;
          set({
            activePipeline: {
              id: pipeId,
              goal: cleanGoal,
              requireApproval,
              status: 'planning',
              steps: [],
              currentStepIndex: 0,
              createdAt: Date.now(),
            },
          });

          try {
            const planned = await planProjectPipeline(
              cleanGoal,
              get().agents,
              get().apiSettings
            );
            const steps: PipelineStep[] = planned.map((p) => {
              const ag = get().agents.find((a) => a.id === p.agentId) ?? get().agents[0];
              return {
                id: `step-${uid()}`,
                agentId: ag.id,
                agentName: ag.name,
                agentColor: ag.color,
                instruction: p.instruction,
                status: 'pending',
              };
            });

            set((s) => ({
              activePipeline: s.activePipeline
                ? { ...s.activePipeline, status: 'running', steps }
                : null,
            }));

            await executePipelineFromIndex(0);
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Gagal merencanakan proyek.';
            set((s) => ({
              activePipeline: s.activePipeline
                ? { ...s.activePipeline, status: 'failed' }
                : null,
            }));
            get().addToast({ type: 'error', title: 'Gagal Orchestrator', description: msg });
          }
        },

        approvePipelineStep: async (revisedInstruction) => {
          const pipe = get().activePipeline;
          if (!pipe || pipe.status !== 'paused_approval') return;
          const curIdx = pipe.currentStepIndex;
          const nextIdx = curIdx + 1;

          set((s) => ({
            activePipeline: s.activePipeline
              ? {
                  ...s.activePipeline,
                  status: 'running',
                  steps: s.activePipeline.steps.map((st, idx) => {
                    if (idx === curIdx) return { ...st, status: 'completed' };
                    if (idx === nextIdx && revisedInstruction?.trim()) {
                      return { ...st, instruction: revisedInstruction.trim() };
                    }
                    return st;
                  }),
                }
              : null,
          }));

          if (nextIdx < pipe.steps.length) {
            await executePipelineFromIndex(nextIdx);
          }
        },

        retryPipelineStep: async () => {
          const pipe = get().activePipeline;
          if (!pipe) return;
          await executePipelineFromIndex(pipe.currentStepIndex);
        },

        abortPipeline: () => {
          pipelineAbortController?.abort();
          set((s) => ({
            activePipeline: s.activePipeline
              ? { ...s.activePipeline, status: 'aborted' }
              : null,
          }));
        },

        clearPipeline: () => set({ activePipeline: null }),

        clearActivityLog: () => {
          set({ activityLog: [] });
          void syncActivityLogToDb([]);
        },

        addToast: (toast) => {
          const id = uid();
          set((s) => ({ toasts: [...s.toasts, { ...toast, id }].slice(-4) }));
          setTimeout(() => {
            get().dismissToast(id);
          }, 4200);
        },

        dismissToast: (id) =>
          set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

        exportConfig: () => {
          const {
            officeName,
            agents,
            apiSettings,
            decorations,
            lightingMode,
            knowledgeBase,
            ownerInbox,
            artifacts,
            activityLog,
            totalCompletedTasks,
          } = get();
          const payload: OfficeConfig = {
            version: 3,
            officeName,
            agents: agents.map((a) => ({
              ...a,
              status: 'idle',
              taskQueue: [],
              streamingText: undefined,
            })),
            apiSettings,
            decorations,
            lightingMode,
            knowledgeBase,
            ownerInbox,
            artifacts,
            activityLog,
            totalCompletedTasks,
          };
          return JSON.stringify(payload, null, 2);
        },

        importConfig: (jsonStr) => {
          try {
            const parsed = JSON.parse(jsonStr) as Partial<OfficeConfig>;
            if (!parsed || !Array.isArray(parsed.agents)) {
              return { ok: false, error: 'Format JSON tidak valid (agents tidak ditemukan).' };
            }
            const nextAgents = parsed.agents.map((a) => ({
              ...a,
              status: 'idle' as const,
              taskQueue: [],
              chatHistory: Array.isArray(a.chatHistory) ? a.chatHistory : [],
            }));
            const nextKnowledge = Array.isArray(parsed.knowledgeBase)
              ? parsed.knowledgeBase
              : DEFAULT_KNOWLEDGE;
            const nextInbox = Array.isArray(parsed.ownerInbox) ? parsed.ownerInbox : [];
            const nextArtifacts = Array.isArray(parsed.artifacts) ? parsed.artifacts : [];
            const nextLog = Array.isArray(parsed.activityLog) ? parsed.activityLog : [];
            const nextDecorations = Array.isArray(parsed.decorations)
              ? parsed.decorations
              : DEFAULT_DECORATIONS;
            const nextApi = { ...DEFAULT_API_SETTINGS, ...(parsed.apiSettings || {}) };
            const nextName = parsed.officeName || 'Kantor Virtual AI';
            const nextCompleted = parsed.totalCompletedTasks ?? 0;

            set({
              officeName: nextName,
              agents: nextAgents,
              apiSettings: nextApi,
              decorations: nextDecorations,
              lightingMode: parsed.lightingMode || 'auto',
              knowledgeBase: nextKnowledge,
              ownerInbox: nextInbox,
              artifacts: nextArtifacts,
              activityLog: nextLog,
              totalCompletedTasks: nextCompleted,
              selectedAgentId: null,
            });

            void syncAgentsToDb(nextAgents);
            void syncKnowledgeToDb(nextKnowledge);
            void syncInboxToDb(nextInbox);
            void syncArtifactsToDb(nextArtifacts);
            void syncActivityLogToDb(nextLog);
            void syncMetaToDb('officeName', nextName);
            void syncMetaToDb('apiSettings', nextApi);
            void syncMetaToDb('decorations', nextDecorations);
            void syncMetaToDb('totalCompletedTasks', nextCompleted);

            return { ok: true };
          } catch {
            return { ok: false, error: 'Gagal membaca file JSON.' };
          }
        },

        resetToDefault: () => {
          set({
            officeName: 'Kantor Virtual AI',
            agents: DEFAULT_AGENTS,
            apiSettings: DEFAULT_API_SETTINGS,
            decorations: DEFAULT_DECORATIONS,
            lightingMode: 'auto',
            knowledgeBase: DEFAULT_KNOWLEDGE,
            ownerInbox: [],
            artifacts: [],
            activePipeline: null,
            activityLog: [],
            totalCompletedTasks: 0,
            selectedAgentId: null,
            followTargetId: null,
          });
          void syncAgentsToDb(DEFAULT_AGENTS);
          void syncKnowledgeToDb(DEFAULT_KNOWLEDGE);
          void syncInboxToDb([]);
          void syncArtifactsToDb([]);
          void syncActivityLogToDb([]);
          void syncMetaToDb('officeName', 'Kantor Virtual AI');
          void syncMetaToDb('apiSettings', DEFAULT_API_SETTINGS);
          void syncMetaToDb('decorations', DEFAULT_DECORATIONS);
          void syncMetaToDb('totalCompletedTasks', 0);
        },
      };
    },
    {
      name: 'virtual-ai-office-prefs-v1',
      partialize: (state) => ({
        lightingMode: state.lightingMode,
        isMuted: state.isMuted,
      }),
    }
  )
);
