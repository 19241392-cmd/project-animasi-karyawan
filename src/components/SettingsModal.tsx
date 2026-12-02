import React, { useRef, useState } from 'react';
import { Download, RotateCcw, Upload, X } from 'lucide-react';
import { useOfficeStore } from '../store/useOfficeStore';
import type { APIProvider } from '../types/office';

export const SettingsModal: React.FC = () => {
  const isOpen = useOfficeStore((s) => s.isSettingsOpen);
  const setOpen = useOfficeStore((s) => s.setSettingsOpen);
  const apiSettings = useOfficeStore((s) => s.apiSettings);
  const setApiSettings = useOfficeStore((s) => s.setApiSettings);
  const exportConfig = useOfficeStore((s) => s.exportConfig);
  const importConfig = useOfficeStore((s) => s.importConfig);
  const resetToDefault = useOfficeStore((s) => s.resetToDefault);
  const agents = useOfficeStore((s) => s.agents);
  const resetTokenStats = useOfficeStore((s) => s.resetTokenStats);
  const addToast = useOfficeStore((s) => s.addToast);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  if (!isOpen) return null;

  const handleExport = () => {
    const json = exportConfig();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kantor-virtual-config-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    addToast({
      type: 'success',
      title: 'Konfigurasi Diekspor',
      description: 'File JSON konfigurasi kantor berhasil diunduh.',
    });
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = importConfig(text);
    if (res.ok) {
      addToast({
        type: 'success',
        title: 'Konfigurasi Diimpor',
        description: 'Data kantor dan divisi berhasil dipulihkan.',
      });
      setOpen(false);
    } else {
      addToast({
        type: 'error',
        title: 'Gagal Impor',
        description: res.error,
      });
    }
    e.target.value = '';
  };

  const providers: Array<{ id: APIProvider; title: string; desc: string }> = [
    {
      id: 'demo',
      title: 'Demo / Simulation Mode',
      desc: 'Aktif tanpa API Key untuk menguji animasi kantor & alur tugas.',
    },
    {
      id: 'gemini',
      title: 'Google Gemini API',
      desc: 'Gunakan API Key dari Google AI Studio (gemini-2.5-flash / pro).',
    },
    {
      id: 'openai',
      title: 'OpenAI-Compatible / OpenRouter',
      desc: 'Gunakan Base URL, API Key, dan Model kustom.',
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm">
      <div className="w-full max-w-xl bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-white">
              Pengaturan AI & Konfigurasi Kantor
            </h3>
            <p className="text-xs text-slate-400">
              API Key disimpan secara lokal di browser Anda (localStorage).
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 overflow-y-auto custom-scrollbar">
          {/* Provider Cards */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-300">
              Pilih Provider AI
            </label>
            <div className="grid grid-cols-1 gap-2">
              {providers.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setApiSettings({ provider: p.id })}
                  className={`text-left p-3 rounded-xl border transition-colors ${
                    apiSettings.provider === p.id
                      ? 'bg-indigo-600/15 border-indigo-500 text-white'
                      : 'bg-slate-800/60 border-slate-700/70 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <div className="text-xs font-bold">{p.title}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{p.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Gemini Config */}
          {apiSettings.provider === 'gemini' && (
            <div className="space-y-3 p-4 rounded-xl bg-slate-800/50 border border-slate-700/70">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Google Gemini API Key
                </label>
                <input
                  type="password"
                  value={apiSettings.geminiApiKey}
                  onChange={(e) => setApiSettings({ geminiApiKey: e.target.value })}
                  placeholder="AIza..."
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Model Gemini
                </label>
                <select
                  value={apiSettings.geminiModel}
                  onChange={(e) => setApiSettings({ geminiModel: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
                >
                  <option value="gemini-2.5-flash">gemini-2.5-flash (Cepat & Efisien)</option>
                  <option value="gemini-2.5-pro">gemini-2.5-pro (Analisis Mendalam)</option>
                  <option value="gemini-2.0-flash">gemini-2.0-flash</option>
                </select>
              </div>
            </div>
          )}

          {/* OpenAI / OpenRouter Config */}
          {apiSettings.provider === 'openai' && (
            <div className="space-y-3 p-4 rounded-xl bg-slate-800/50 border border-slate-700/70">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Base URL
                </label>
                <input
                  type="url"
                  value={apiSettings.openaiBaseUrl}
                  onChange={(e) => setApiSettings({ openaiBaseUrl: e.target.value })}
                  placeholder="https://openrouter.ai/api/v1"
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  API Key
                </label>
                <input
                  type="password"
                  value={apiSettings.openaiApiKey}
                  onChange={(e) => setApiSettings({ openaiApiKey: e.target.value })}
                  placeholder="sk-or-... atau sk-..."
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Nama Model Kustom
                </label>
                <input
                  type="text"
                  value={apiSettings.openaiModel}
                  onChange={(e) => setApiSettings({ openaiModel: e.target.value })}
                  placeholder="openai/gpt-4o-mini"
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
                />
              </div>
            </div>
          )}

          {/* Token & Quota Monitor */}
          <div className="pt-2 border-t border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-300">
                Token & Quota Monitor (Estimasi Sesi)
              </label>
              <button
                type="button"
                onClick={resetTokenStats}
                className="text-[11px] text-slate-400 hover:text-white"
              >
                Reset Counter
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {agents.map((a) => {
                const inT = a.tokenUsage?.inputTokens ?? 0;
                const outT = a.tokenUsage?.outputTokens ?? 0;
                return (
                  <div
                    key={a.id}
                    className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-800/60 border border-slate-700/60 text-xs"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: a.color }}
                      />
                      <span className="text-slate-200 font-medium truncate">
                        {a.shortLabel}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-400 shrink-0">
                      {(inT + outT).toLocaleString('id-ID')} tok
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Export / Import JSON */}
          <div className="pt-2 border-t border-slate-800 space-y-2.5">
            <label className="block text-xs font-semibold text-slate-300">
              Backup & Restore Database Kantor (IndexedDB → JSON)
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExport}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Export JSON
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors"
              >
                <Upload className="w-3.5 h-3.5" />
                Import JSON
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json"
                onChange={handleImport}
                className="hidden"
              />

              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-red-400 hover:bg-red-500/10 border border-red-500/25 transition-colors ml-auto"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Default
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    resetToDefault();
                    setConfirmReset(false);
                    addToast({
                      type: 'info',
                      title: 'Kantor Direset',
                      description: 'Konfigurasi dikembalikan ke 5 divisi default.',
                    });
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-red-600 hover:bg-red-500 text-white transition-colors ml-auto"
                >
                  Konfirmasi Reset
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
};
