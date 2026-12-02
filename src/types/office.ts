export type AgentStatus = 'idle' | 'working' | 'done' | 'error';

export type APIProvider = 'demo' | 'gemini' | 'openai';

export type LightingMode = 'auto' | 'pagi' | 'sore' | 'malam';

export type DecorationType = 'plant' | 'lamp';

export interface DecorationItem {
  id: string;
  type: DecorationType;
  gx: number;
  gy: number;
}

export interface TaskItem {
  id: string;
  instruction: string;
  status: 'queued' | 'running' | 'completed' | 'failed';
  createdAt: number;
  completedAt?: number;
  result?: string;
  error?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: number;
  taskId?: string;
}

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  requestCount: number;
}

export interface CustomTool {
  id: string;
  name: string;
  description: string;
  url: string;
  method: 'POST' | 'GET';
  headersJson: string;
  payloadTemplate: string;
}

export type ArtifactKind = 'markdown' | 'table' | 'mermaid' | 'html' | 'image';

export interface ArtifactItem {
  id: string;
  title: string;
  kind: ArtifactKind;
  content: string;
  rawMarkdown: string;
  agentId: string;
  agentName: string;
  createdAt: number;
}

export interface Agent {
  id: string;
  name: string;
  shortLabel: string;
  role: string;
  color: string;
  hairColor: string;
  systemPrompt: string;
  status: AgentStatus;
  errorMessage?: string;
  lastDoneAt?: number;
  streamingText?: string;
  lastInstruction?: string;
  memorySummary?: string;
  tokenUsage?: TokenUsage;
  customTools?: CustomTool[];
  taskQueue: TaskItem[];
  chatHistory: ChatMessage[];
  webhookUrl?: string;
  deskPos?: { gx: number; gy: number };
}

export interface KnowledgeDocument {
  id: string;
  title: string;
  content: string;
  fileType: string;
  allowedAgentIds: string[];
  createdAt: number;
}

export interface PipelineStep {
  id: string;
  agentId: string;
  agentName: string;
  agentColor: string;
  instruction: string;
  status: 'pending' | 'running' | 'awaiting_approval' | 'completed' | 'failed';
  output?: string;
  error?: string;
}

export interface ProjectPipeline {
  id: string;
  goal: string;
  requireApproval: boolean;
  status: 'planning' | 'running' | 'paused_approval' | 'completed' | 'failed' | 'aborted';
  steps: PipelineStep[];
  currentStepIndex: number;
  createdAt: number;
}

export interface OwnerInboxItem {
  id: string;
  title: string;
  content: string;
  sourceName: string;
  timestamp: number;
  read: boolean;
}

export interface APISettings {
  provider: APIProvider;
  geminiApiKey: string;
  geminiModel: string;
  openaiBaseUrl: string;
  openaiApiKey: string;
  openaiModel: string;
}

export interface ActivityLogEntry {
  id: string;
  timestamp: number;
  agentId: string;
  agentName: string;
  agentColor: string;
  instruction: string;
  status: 'started' | 'completed' | 'failed';
  summary?: string;
}

export interface MeetingMessage {
  id: string;
  agentId: string;
  agentName: string;
  agentRole: string;
  agentColor: string;
  content: string;
  timestamp: number;
  isSummary?: boolean;
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  type: 'success' | 'error' | 'info';
}

export interface OfficeConfig {
  version: number;
  officeName: string;
  agents: Agent[];
  apiSettings: APISettings;
  decorations?: DecorationItem[];
  lightingMode?: LightingMode;
  knowledgeBase?: KnowledgeDocument[];
  ownerInbox?: OwnerInboxItem[];
  artifacts?: ArtifactItem[];
  activityLog?: ActivityLogEntry[];
  totalCompletedTasks?: number;
}

export type ClickTarget =
  | { type: 'agent'; agentId: string }
  | { type: 'meeting' }
  | { type: 'owner' }
  | { type: 'archive' };
