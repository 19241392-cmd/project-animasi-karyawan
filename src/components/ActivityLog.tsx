import React from 'react';
import { Activity, CheckCircle2, Clock, Trash2, X, XCircle } from 'lucide-react';
import { useOfficeStore } from '../store/useOfficeStore';

export const ActivityLog: React.FC = () => {
  const isOpen = useOfficeStore((s) => s.isActivityLogOpen);
  const setOpen = useOfficeStore((s) => s.setActivityLogOpen);
  const activityLog = useOfficeStore((s) => s.activityLog);
  const clearActivityLog = useOfficeStore((s) => s.clearActivityLog);

  if (!isOpen) return null;

  return (
    <aside className="fixed top-16 left-3 bottom-20 z-40 w-[calc(100%-1.5rem)] max-w-sm bg-slate-900/95 backdrop-blur-xl border border-slate-700/80 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
      <div className="px-4 py-3.5 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-indigo-400" />
          <h3 className="text-sm font-bold text-white">Log Aktivitas Kantor</h3>
        </div>
        <div className="flex items-center gap-1">
          {activityLog.length > 0 && (
            <button
              type="button"
              onClick={clearActivityLog}
              title="Bersihkan Log"
              className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-slate-800 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto custom-scrollbar p-3 space-y-2.5">
        {activityLog.length === 0 ? (
          <div className="text-center py-12 text-xs text-slate-400">
            Belum ada aktivitas tercatat. Kirim instruksi ke salah satu agen untuk memulai.
          </div>
        ) : (
          activityLog.map((entry) => (
            <div
              key={entry.id}
              className="p-3 rounded-xl bg-slate-800/65 border border-slate-700/60 space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: entry.agentColor }}
                  />
                  <span className="text-xs font-semibold text-slate-100 truncate">
                    {entry.agentName}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {entry.status === 'completed' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  ) : entry.status === 'failed' ? (
                    <XCircle className="w-3.5 h-3.5 text-red-400" />
                  ) : (
                    <Clock className="w-3.5 h-3.5 text-sky-400" />
                  )}
                  <span className="text-[10px] text-slate-400">
                    {new Date(entry.timestamp).toLocaleTimeString('id-ID', {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </span>
                </div>
              </div>
              <p className="text-xs text-slate-300 line-clamp-2">{entry.instruction}</p>
              {entry.summary && (
                <p className="text-[11px] text-slate-400 line-clamp-2 pt-0.5 border-t border-slate-700/50">
                  {entry.summary}
                </p>
              )}
            </div>
          ))
        )}
      </div>
    </aside>
  );
};
