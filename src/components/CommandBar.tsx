import React, { useState } from 'react';
import { GitBranch, Loader2, Send, ShieldCheck, Sparkles } from 'lucide-react';
import { autoRouteInstruction } from '../services/aiService';
import { useOfficeStore } from '../store/useOfficeStore';

export const CommandBar: React.FC = () => {
  const agents = useOfficeStore((s) => s.agents);
  const apiSettings = useOfficeStore((s) => s.apiSettings);
  const dispatchTask = useOfficeStore((s) => s.dispatchTask);
  const startProjectPipeline = useOfficeStore((s) => s.startProjectPipeline);
  const addToast = useOfficeStore((s) => s.addToast);

  const [mode, setMode] = useState<'single' | 'pipeline'>('single');
  const [target, setTarget] = useState<string>('auto');
  const [requireApproval, setRequireApproval] = useState(false);
  const [instruction, setInstruction] = useState('');
  const [isRouting, setIsRouting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = instruction.trim();
    if (!clean || isRouting || agents.length === 0) return;

    setInstruction('');

    if (mode === 'pipeline') {
      await startProjectPipeline(clean, requireApproval);
      return;
    }

    if (target === 'auto') {
      setIsRouting(true);
      try {
        const chosen = await autoRouteInstruction(clean, agents, apiSettings);
        addToast({
          type: 'info',
          title: `Auto-Route → ${chosen.name}`,
          description: clean.slice(0, 65),
        });
        dispatchTask(chosen.id, clean);
      } catch (err) {
        addToast({
          type: 'error',
          title: 'Gagal Auto-Route',
          description: err instanceof Error ? err.message : 'Coba pilih divisi manual.',
        });
      } finally {
        setIsRouting(false);
      }
    } else {
      dispatchTask(target, clean);
    }
  };

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-1.5rem)] max-w-3xl space-y-1.5">
      {/* Mode Switcher + Approval Gate */}
      <div className="flex items-center justify-between px-2">
        <div className="inline-flex items-center gap-1 bg-slate-900/90 backdrop-blur-md border border-slate-700/80 rounded-xl p-1 shadow-lg">
          <button
            type="button"
            onClick={() => setMode('single')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
              mode === 'single'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Sparkles className="w-3 h-3" />
            Perintah Satuan
          </button>
          <button
            type="button"
            onClick={() => setMode('pipeline')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
              mode === 'pipeline'
                ? 'bg-sky-600 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <GitBranch className="w-3 h-3" />
            Proyek Multi-Divisi
          </button>
        </div>

        {mode === 'pipeline' && (
          <label className="inline-flex items-center gap-1.5 bg-slate-900/90 backdrop-blur-md border border-amber-500/35 rounded-xl px-2.5 py-1 text-[11px] text-amber-200 cursor-pointer shadow-lg">
            <input
              type="checkbox"
              checked={requireApproval}
              onChange={(e) => setRequireApproval(e.target.checked)}
              className="accent-amber-500"
            />
            <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
            <span>Approval Gate tiap tahap</span>
          </label>
        )}
      </div>

      {/* Main Input Bar */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 bg-slate-900/90 backdrop-blur-xl border border-slate-700/80 rounded-2xl p-2 shadow-2xl"
      >
        {mode === 'single' && (
          <div className="relative shrink-0">
            <select
              id="command-target-select"
              name="commandTarget"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              aria-label="Pilih Divisi Target"
              className="appearance-none bg-slate-800/90 hover:bg-slate-800 text-slate-100 text-xs font-semibold pl-3 pr-7 py-2.5 rounded-xl border border-slate-700/80 outline-none focus:border-indigo-500 cursor-pointer"
            >
              <option value="auto">✨ Auto-Route</option>
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            <Sparkles className="w-3.5 h-3.5 text-indigo-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
          </div>
        )}

        <input
          id="command-instruction-input"
          name="commandInstruction"
          type="text"
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
          placeholder={
            mode === 'pipeline'
              ? "Masukkan proyek besar (mis. 'Riset tren AI, analisis strategi, lalu tulis laporan final')..."
              : "Ketik arahan cepat untuk AI Agent..."
          }
          className="flex-1 bg-transparent text-sm text-slate-100 placeholder-slate-400 px-2 py-2 outline-none min-w-0"
        />

        <button
          type="submit"
          disabled={!instruction.trim() || isRouting}
          className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed text-white transition-colors shrink-0 shadow-lg ${
            mode === 'pipeline'
              ? 'bg-sky-600 hover:bg-sky-500 shadow-sky-600/25'
              : 'bg-indigo-600 hover:bg-indigo-500 shadow-indigo-600/25'
          }`}
        >
          {isRouting ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Send className="w-4 h-4" />
          )}
          <span className="hidden sm:inline">
            {mode === 'pipeline' ? 'Jalankan Proyek' : 'Kirim'}
          </span>
        </button>
      </form>
    </div>
  );
};
