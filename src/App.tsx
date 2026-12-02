import { useEffect } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { ActivityLog } from './components/ActivityLog';
import { AgentDrawer } from './components/AgentDrawer';
import { ArchiveModal } from './components/ArchiveModal';
import { ArtifactViewerModal } from './components/ArtifactViewerModal';
import { CommandBar } from './components/CommandBar';
import { DivisionModal } from './components/DivisionModal';
import { MeetingRoomModal } from './components/MeetingRoomModal';
import { OfficeCanvas } from './components/OfficeCanvas';
import { OwnerInboxModal } from './components/OwnerInboxModal';
import { PipelineTracker } from './components/PipelineTracker';
import { SettingsModal } from './components/SettingsModal';
import { TopBar } from './components/TopBar';
import { useOfficeStore } from './store/useOfficeStore';

export function App() {
  const toasts = useOfficeStore((s) => s.toasts);
  const dismissToast = useOfficeStore((s) => s.dismissToast);
  const hydrateFromDb = useOfficeStore((s) => s.hydrateFromDb);

  useEffect(() => {
    void hydrateFromDb();
  }, [hydrateFromDb]);

  return (
    <main className="relative w-screen h-screen bg-slate-950 text-slate-100 overflow-hidden">
      {/* Interactive 2.5D Isometric Office Canvas */}
      <OfficeCanvas />

      {/* HUD Overlay */}
      <TopBar />
      <PipelineTracker />
      <CommandBar />

      {/* Panels & Modals */}
      <AgentDrawer />
      <ActivityLog />
      <ArchiveModal />
      <OwnerInboxModal />
      <ArtifactViewerModal />
      <DivisionModal />
      <MeetingRoomModal />
      <SettingsModal />

      {/* Toast Notifications */}
      <div className="fixed top-16 right-3 z-50 flex flex-col gap-2 w-80 max-w-[calc(100vw-1.5rem)] pointer-events-none">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-2.5 p-3 rounded-xl border backdrop-blur-xl shadow-2xl transition-all ${
              toast.type === 'success'
                ? 'bg-emerald-950/90 border-emerald-500/40 text-emerald-100'
                : toast.type === 'error'
                ? 'bg-red-950/90 border-red-500/40 text-red-100'
                : 'bg-slate-900/90 border-slate-700 text-slate-100'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            ) : toast.type === 'error' ? (
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            ) : (
              <Info className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
            )}
            <div className="flex-1 min-w-0">
              <div className="text-xs font-bold">{toast.title}</div>
              {toast.description && (
                <div className="text-[11px] opacity-85 mt-0.5 line-clamp-2">
                  {toast.description}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="p-0.5 rounded text-slate-400 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </main>
  );
}

export default App;
