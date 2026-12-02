import React, { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  BrainCircuit,
  Check,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Loader2,
  Plug,
  Plus,
  RefreshCw,
  Send,
  Settings2,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useOfficeStore } from '../store/useOfficeStore';
import { extractArtifactFromMarkdown } from '../utils/artifactParser';

export const AgentDrawer: React.FC = () => {
  const selectedAgentId = useOfficeStore((s) => s.selectedAgentId);
  const setSelectedAgentId = useOfficeStore((s) => s.setSelectedAgentId);
  const agents = useOfficeStore((s) => s.agents);
  const dispatchTask = useOfficeStore((s) => s.dispatchTask);
  const abortAgentTask = useOfficeStore((s) => s.abortAgentTask);
  const retryAgentTask = useOfficeStore((s) => s.retryAgentTask);
  const compressAgentMemory = useOfficeStore((s) => s.compressAgentMemory);
  const addCustomTool = useOfficeStore((s) => s.addCustomTool);
  const deleteCustomTool = useOfficeStore((s) => s.deleteCustomTool);
  const runCustomTool = useOfficeStore((s) => s.runCustomTool);
  const setViewingArtifact = useOfficeStore((s) => s.setViewingArtifact);
  const updateAgent = useOfficeStore((s) => s.updateAgent);
  const deleteAgent = useOfficeStore((s) => s.deleteAgent);
  const clearAgentHistory = useOfficeStore((s) => s.clearAgentHistory);
  const openDivisionModal = useOfficeStore((s) => s.openDivisionModal);
  const addToast = useOfficeStore((s) => s.addToast);

  const agent = agents.find((a) => a.id === selectedAgentId) ?? null;

  const [tab, setTab] = useState<'work' | 'prompt'>('work');
  const [instruction, setInstruction] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [draftPrompt, setDraftPrompt] = useState('');
  const [draftWebhook, setDraftWebhook] = useState('');
  const [isCompressing, setIsCompressing] = useState(false);
  const [toolName, setToolName] = useState('');
  const [toolUrl, setToolUrl] = useState('');
  const [toolMethod, setToolMethod] = useState<'POST' | 'GET'>('POST');
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (agent) {
      setDraftPrompt(agent.systemPrompt);
      setDraftWebhook(agent.webhookUrl || '');
      setTab('work');
    }
  }, [agent?.id]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [agent?.chatHistory.length]);

  if (!agent) return null;

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!instruction.trim()) return;
    dispatchTask(agent.id, instruction);
    setInstruction('');
  };

  const handleCopy = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleDownloadMd = (content: string, index: number) => {
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${agent.shortLabel.toLowerCase()}-hasil-${index + 1}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSavePrompt = (e: React.FormEvent) => {
    e.preventDefault();
    updateAgent(agent.id, {
      systemPrompt: draftPrompt.trim() || agent.systemPrompt,
      webhookUrl: draftWebhook.trim(),
    });
    addToast({
      type: 'success',
      title: 'System Prompt Disimpan',
      description: `Konfigurasi ${agent.name} berhasil diperbarui.`,
    });
    setTab('work');
  };

  const statusBadge = {
    idle: { label: 'Siap (Idle)', cls: 'bg-slate-800 text-slate-300 border-slate-700' },
    working: { label: 'Sedang Bekerja...', cls: 'bg-sky-500/20 text-sky-300 border-sky-500/40' },
    done: { label: 'Selesai', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' },
    error: { label: 'Error', cls: 'bg-red-500/20 text-red-300 border-red-500/40' },
  }[agent.status];

  return (
    <aside className="fixed top-3 right-3 bottom-3 z-40 w-[calc(100%-1.5rem)] max-w-md bg-slate-900/95 backdrop-blur-xl border border-slate-700/80 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
      {/* Header */}
      <div className="p-4 border-b border-slate-800 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className="w-3 h-3 rounded-full shrink-0"
              style={{ backgroundColor: agent.color }}
            />
            <h2 className="text-base font-bold text-white truncate">{agent.name}</h2>
            <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${statusBadge.cls}`}>
              {statusBadge.label}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1 line-clamp-2">{agent.role}</p>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => openDivisionModal(agent.id)}
            title="Edit Divisi"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <Edit3 className="w-4 h-4" />
          </button>
          {agents.length > 1 && (
            <button
              type="button"
              onClick={() => deleteAgent(agent.id)}
              title="Hapus Divisi"
              className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setSelectedAgentId(null)}
            title="Tutup Drawer"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="px-4 pt-2.5 pb-2 border-b border-slate-800/80 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 bg-slate-950/60 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setTab('work')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              tab === 'work'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Ruang Kerja ({agent.chatHistory.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('prompt')}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              tab === 'prompt'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Settings2 className="w-3.5 h-3.5" />
            System Prompt
          </button>
        </div>

        {tab === 'work' && agent.chatHistory.length > 0 && (
          <div className="flex items-center gap-2">
            {agent.chatHistory.length >= 3 && (
              <button
                type="button"
                disabled={isCompressing}
                onClick={async () => {
                  setIsCompressing(true);
                  await compressAgentMemory(agent.id);
                  setIsCompressing(false);
                }}
                title="Ringkas percakapan lama menjadi 1 blok memori padat"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-300 hover:text-indigo-200 disabled:opacity-50"
              >
                <BrainCircuit className="w-3.5 h-3.5" />
                {isCompressing ? 'Meringkas...' : 'Ringkas Memori'}
              </button>
            )}
            <button
              type="button"
              onClick={() => clearAgentHistory(agent.id)}
              className="text-[11px] text-slate-400 hover:text-red-400 transition-colors"
            >
              Bersihkan
            </button>
          </div>
        )}
      </div>

      {tab === 'work' ? (
        <>
          {/* Task Queue Banner */}
          {agent.taskQueue.length > 0 && (
            <div className="px-4 py-2.5 bg-sky-500/10 border-b border-sky-500/20">
              <div className="text-[11px] font-semibold text-sky-300 mb-1.5 flex items-center gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Antrean Tugas ({agent.taskQueue.length})
              </div>
              <div className="space-y-1 max-h-24 overflow-y-auto custom-scrollbar">
                {agent.taskQueue.map((t, idx) => (
                  <div
                    key={t.id}
                    className="text-xs text-slate-200 bg-slate-900/70 px-2.5 py-1 rounded-lg flex items-center justify-between gap-2"
                  >
                    <span className="truncate">
                      {idx + 1}. {t.instruction}
                    </span>
                    <span className="text-[10px] uppercase tracking-wider text-sky-400 shrink-0">
                      {t.status === 'running' ? 'Proses' : 'Antre'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Chat & Work History */}
          <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-4">
            {agent.chatHistory.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-6 py-10 text-slate-400">
                <div
                  className="w-12 h-12 rounded-2xl mb-3 flex items-center justify-center text-white font-bold text-lg shadow-lg"
                  style={{ backgroundColor: agent.color }}
                >
                  {agent.shortLabel.slice(0, 2).toUpperCase()}
                </div>
                <p className="text-sm font-medium text-slate-200">
                  Belum ada riwayat kerja
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  Ketik instruksi di bawah untuk menugaskan {agent.name}.
                </p>
              </div>
            ) : (
              agent.chatHistory.map((msg, idx) => (
                <div
                  key={msg.id}
                  className={`rounded-2xl p-3.5 ${
                    msg.role === 'user'
                      ? 'bg-indigo-600/20 border border-indigo-500/30 ml-6'
                      : msg.role === 'system'
                      ? 'bg-red-500/10 border border-red-500/30'
                      : 'bg-slate-800/75 border border-slate-700/70 mr-2'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="text-[11px] font-semibold text-slate-300">
                      {msg.role === 'user'
                        ? 'Owner (Kamu)'
                        : msg.role === 'system'
                        ? 'Sistem'
                        : agent.name}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] text-slate-500">
                        {new Date(msg.timestamp).toLocaleTimeString('id-ID', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      {msg.role === 'assistant' && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              const art = extractArtifactFromMarkdown(
                                msg.content,
                                agent.id,
                                agent.name
                              );
                              if (art) setViewingArtifact(art);
                            }}
                            title="Buka di Artifact Viewer"
                            className="p-1 rounded-md text-indigo-300 hover:text-white hover:bg-indigo-600/40 transition-colors"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopy(msg.id, msg.content)}
                            title="Salin Markdown"
                            className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-700/70 transition-colors"
                          >
                            {copiedId === msg.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadMd(msg.content, idx)}
                            title="Download .md"
                            className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-700/70 transition-colors"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {msg.role === 'user' ? (
                    <p className="text-sm text-slate-100 whitespace-pre-wrap">
                      {msg.content}
                    </p>
                  ) : (
                    <>
                      <div className="prose-office">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                          {msg.content}
                        </ReactMarkdown>
                      </div>
                      {msg.role === 'assistant' && (agent.customTools?.length ?? 0) > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-2.5 pt-2 border-t border-slate-700/60">
                          {agent.customTools?.map((tool) => (
                            <button
                              key={tool.id}
                              type="button"
                              onClick={() => void runCustomTool(agent.id, tool.id, msg.content)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/40 border border-emerald-500/35 text-[11px] font-semibold text-emerald-200 transition-colors"
                            >
                              <Plug className="w-3 h-3" />
                              Eksekusi Aksi: {tool.name}
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              ))
            )}

            {/* Live Streaming Output */}
            {agent.status === 'working' && (
              <div className="rounded-2xl p-3.5 bg-sky-950/35 border border-sky-500/40 mr-2 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-sky-300">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    {agent.name} sedang mengetik...
                  </span>
                  <button
                    type="button"
                    onClick={() => abortAgentTask(agent.id)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-red-500/20 hover:bg-red-500/35 text-red-300 text-[11px] font-semibold"
                  >
                    <Square className="w-3 h-3" />
                    Stop
                  </button>
                </div>
                {agent.streamingText ? (
                  <div className="prose-office">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {agent.streamingText}
                    </ReactMarkdown>
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 italic">Menunggu respons awal...</p>
                )}
              </div>
            )}

            {/* Error Retry Banner */}
            {agent.status === 'error' && agent.lastInstruction && (
              <div className="rounded-xl p-3 bg-red-500/10 border border-red-500/35 flex items-center justify-between gap-2">
                <span className="text-xs text-red-200">Tugas terakhir gagal dijalankan.</span>
                <button
                  type="button"
                  onClick={() => retryAgentTask(agent.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Retry
                </button>
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* New Instruction Input */}
          <form
            onSubmit={handleSend}
            className="p-3 border-t border-slate-800 bg-slate-950/60 flex items-center gap-2"
          >
            <input
              type="text"
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              placeholder={`Beri tugas ke ${agent.shortLabel}...`}
              className="flex-1 bg-slate-800/90 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white placeholder-slate-400 outline-none focus:border-indigo-500"
            />
            <button
              type="submit"
              disabled={!instruction.trim()}
              className="p-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white transition-colors"
              title="Kirim Instruksi"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </>
      ) : (
        <form
          onSubmit={handleSavePrompt}
          className="flex-1 overflow-y-auto custom-scrollbar p-4 flex flex-col gap-4"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              System Prompt Divisi
            </label>
            <textarea
              rows={8}
              value={draftPrompt}
              onChange={(e) => setDraftPrompt(e.target.value)}
              className="w-full bg-slate-800/90 border border-slate-700 rounded-xl p-3 text-xs leading-relaxed text-slate-100 outline-none focus:border-indigo-500"
              placeholder="Instruksi peran dan gaya kerja agen..."
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Webhook URL Opsional (n8n / Telegram / Zapier)
            </label>
            <input
              type="url"
              value={draftWebhook}
              onChange={(e) => setDraftWebhook(e.target.value)}
              placeholder="https://n8n.domainanda.com/webhook/..."
              className="w-full bg-slate-800/90 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-indigo-500"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Jika diisi, hasil tugas yang selesai akan dikirim otomatis via POST JSON.
            </p>
          </div>

          <div className="mt-auto flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setTab('work')}
              className="px-4 py-2 rounded-xl text-xs font-medium text-slate-300 hover:bg-slate-800"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white"
            >
              Simpan Perubahan
            </button>
          </div>

          {/* 2-Way Custom Tools / Webhook Actions */}
          <div className="pt-4 border-t border-slate-800 space-y-2.5">
            <div className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
              <Plug className="w-3.5 h-3.5 text-emerald-400" />
              Custom Tools / Webhook 2 Arah
            </div>
            {(agent.customTools ?? []).map((t) => (
              <div
                key={t.id}
                className="flex items-center justify-between gap-2 bg-slate-800/70 px-3 py-2 rounded-xl border border-slate-700/70 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-white truncate">
                    {t.name} ({t.method})
                  </div>
                  <div className="text-[10px] text-slate-400 truncate">{t.url}</div>
                </div>
                <button
                  type="button"
                  onClick={() => deleteCustomTool(agent.id, t.id)}
                  className="p-1 text-slate-400 hover:text-red-400"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            <div className="grid grid-cols-3 gap-1.5">
              <input
                value={toolName}
                onChange={(e) => setToolName(e.target.value)}
                placeholder="Nama Aksi"
                className="col-span-2 bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none"
              />
              <select
                value={toolMethod}
                onChange={(e) => setToolMethod(e.target.value as 'POST' | 'GET')}
                className="bg-slate-800 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white outline-none"
              >
                <option value="POST">POST</option>
                <option value="GET">GET</option>
              </select>
            </div>
            <div className="flex gap-1.5">
              <input
                value={toolUrl}
                onChange={(e) => setToolUrl(e.target.value)}
                placeholder="https://webhook-url..."
                className="flex-1 bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  if (!toolName.trim() || !toolUrl.trim()) return;
                  addCustomTool(agent.id, {
                    name: toolName.trim(),
                    description: 'Webhook 2 arah',
                    url: toolUrl.trim(),
                    method: toolMethod,
                    headersJson: '',
                    payloadTemplate: '{"agent":"{{agentName}}","output":"{{output}}"}',
                  });
                  setToolName('');
                  setToolUrl('');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah
              </button>
            </div>
          </div>
        </form>
      )}
    </aside>
  );
};
