import Dexie, { type Table } from 'dexie';
import type {
  ActivityLogEntry,
  Agent,
  APISettings,
  ArtifactItem,
  DecorationItem,
  KnowledgeDocument,
  OwnerInboxItem,
} from '../types/office';

export interface MetaRecord {
  key: string;
  value: unknown;
}

class VirtualOfficeDatabase extends Dexie {
  agents!: Table<Agent, string>;
  knowledgeDocs!: Table<KnowledgeDocument, string>;
  ownerInbox!: Table<OwnerInboxItem, string>;
  artifacts!: Table<ArtifactItem, string>;
  activityLog!: Table<ActivityLogEntry, string>;
  meta!: Table<MetaRecord, string>;

  constructor() {
    super('VirtualAIOfficeDB');
    this.version(1).stores({
      agents: 'id',
      knowledgeDocs: 'id, createdAt',
      ownerInbox: 'id, timestamp',
      artifacts: 'id, createdAt, agentId, kind',
      activityLog: 'id, timestamp',
      meta: 'key',
    });
  }
}

export const officeDb = new VirtualOfficeDatabase();

export interface HydratedOfficeData {
  migratedOrLoaded: boolean;
  officeName?: string;
  agents?: Agent[];
  apiSettings?: APISettings;
  decorations?: DecorationItem[];
  knowledgeBase?: KnowledgeDocument[];
  ownerInbox?: OwnerInboxItem[];
  artifacts?: ArtifactItem[];
  activityLog?: ActivityLogEntry[];
  totalCompletedTasks?: number;
}

export async function loadOrMigrateOfficeData(): Promise<HydratedOfficeData> {
  try {
    const initialized = await officeDb.meta.get('initialized');
    if (initialized?.value === true) {
      const [
        agents,
        knowledgeBase,
        ownerInbox,
        artifacts,
        activityLog,
        officeNameRec,
        apiSettingsRec,
        decorationsRec,
        completedRec,
      ] = await Promise.all([
        officeDb.agents.toArray(),
        officeDb.knowledgeDocs.orderBy('createdAt').reverse().toArray(),
        officeDb.ownerInbox.orderBy('timestamp').reverse().toArray(),
        officeDb.artifacts.orderBy('createdAt').reverse().toArray(),
        officeDb.activityLog.orderBy('timestamp').reverse().limit(100).toArray(),
        officeDb.meta.get('officeName'),
        officeDb.meta.get('apiSettings'),
        officeDb.meta.get('decorations'),
        officeDb.meta.get('totalCompletedTasks'),
      ]);

      return {
        migratedOrLoaded: true,
        officeName: (officeNameRec?.value as string) || undefined,
        agents: agents.length > 0 ? agents : undefined,
        apiSettings: (apiSettingsRec?.value as APISettings) || undefined,
        decorations: (decorationsRec?.value as DecorationItem[]) || undefined,
        knowledgeBase,
        ownerInbox,
        artifacts,
        activityLog,
        totalCompletedTasks:
          typeof completedRec?.value === 'number' ? completedRec.value : 0,
      };
    }

    // Safe one-time migration from legacy localStorage (virtual-ai-office-v1)
    const legacyRaw = localStorage.getItem('virtual-ai-office-v1');
    if (legacyRaw) {
      try {
        const parsed = JSON.parse(legacyRaw) as {
          state?: {
            officeName?: string;
            agents?: Agent[];
            apiSettings?: APISettings;
            decorations?: DecorationItem[];
            knowledgeBase?: KnowledgeDocument[];
            ownerInbox?: OwnerInboxItem[];
            activityLog?: ActivityLogEntry[];
            totalCompletedTasks?: number;
          };
        };
        const st = parsed?.state;
        if (st) {
          await officeDb.transaction(
            'rw',
            [
              officeDb.agents,
              officeDb.knowledgeDocs,
              officeDb.ownerInbox,
              officeDb.activityLog,
              officeDb.meta,
            ],
            async () => {
              if (Array.isArray(st.agents) && st.agents.length > 0) {
                await officeDb.agents.bulkPut(
                  st.agents.map((a) => ({ ...a, status: 'idle' as const, taskQueue: [] }))
                );
              }
              if (Array.isArray(st.knowledgeBase) && st.knowledgeBase.length > 0) {
                await officeDb.knowledgeDocs.bulkPut(st.knowledgeBase);
              }
              if (Array.isArray(st.ownerInbox) && st.ownerInbox.length > 0) {
                await officeDb.ownerInbox.bulkPut(st.ownerInbox);
              }
              if (Array.isArray(st.activityLog) && st.activityLog.length > 0) {
                await officeDb.activityLog.bulkPut(st.activityLog);
              }
              if (st.officeName) await officeDb.meta.put({ key: 'officeName', value: st.officeName });
              if (st.apiSettings) await officeDb.meta.put({ key: 'apiSettings', value: st.apiSettings });
              if (st.decorations) await officeDb.meta.put({ key: 'decorations', value: st.decorations });
              if (typeof st.totalCompletedTasks === 'number') {
                await officeDb.meta.put({
                  key: 'totalCompletedTasks',
                  value: st.totalCompletedTasks,
                });
              }
              await officeDb.meta.put({ key: 'initialized', value: true });
            }
          );
          return {
            migratedOrLoaded: true,
            officeName: st.officeName,
            agents: st.agents,
            apiSettings: st.apiSettings,
            decorations: st.decorations,
            knowledgeBase: st.knowledgeBase,
            ownerInbox: st.ownerInbox,
            activityLog: st.activityLog,
            totalCompletedTasks: st.totalCompletedTasks,
          };
        }
      } catch {
        // Ignore malformed legacy localStorage
      }
    }

    await officeDb.meta.put({ key: 'initialized', value: true });
    return { migratedOrLoaded: false };
  } catch {
    return { migratedOrLoaded: false };
  }
}

export async function syncAgentsToDb(agents: Agent[]) {
  try {
    await officeDb.transaction('rw', officeDb.agents, async () => {
      await officeDb.agents.clear();
      if (agents.length > 0) {
        await officeDb.agents.bulkPut(
          agents.map((a) => ({
            ...a,
            status: 'idle' as const,
            taskQueue: [],
            streamingText: undefined,
          }))
        );
      }
    });
  } catch {
    // Ignore transient IDB write errors
  }
}

export async function syncKnowledgeToDb(docs: KnowledgeDocument[]) {
  try {
    await officeDb.transaction('rw', officeDb.knowledgeDocs, async () => {
      await officeDb.knowledgeDocs.clear();
      if (docs.length > 0) await officeDb.knowledgeDocs.bulkPut(docs);
    });
  } catch {
    // Ignore
  }
}

export async function syncInboxToDb(items: OwnerInboxItem[]) {
  try {
    await officeDb.transaction('rw', officeDb.ownerInbox, async () => {
      await officeDb.ownerInbox.clear();
      if (items.length > 0) await officeDb.ownerInbox.bulkPut(items);
    });
  } catch {
    // Ignore
  }
}

export async function syncArtifactsToDb(artifacts: ArtifactItem[]) {
  try {
    await officeDb.transaction('rw', officeDb.artifacts, async () => {
      await officeDb.artifacts.clear();
      if (artifacts.length > 0) await officeDb.artifacts.bulkPut(artifacts);
    });
  } catch {
    // Ignore
  }
}

export async function syncActivityLogToDb(log: ActivityLogEntry[]) {
  try {
    await officeDb.transaction('rw', officeDb.activityLog, async () => {
      await officeDb.activityLog.clear();
      if (log.length > 0) await officeDb.activityLog.bulkPut(log);
    });
  } catch {
    // Ignore
  }
}

export async function syncMetaToDb(key: string, value: unknown) {
  try {
    await officeDb.meta.put({ key, value });
  } catch {
    // Ignore
  }
}
