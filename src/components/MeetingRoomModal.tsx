import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Check, Download, Loader2, Play, Users, X } from 'lucide-react';
import { runMeetingAgentTurn, summarizeMeeting } from '../services/aiService';
import { useOfficeStore } from '../store/useOfficeStore';
import type { MeetingMessage } from '../types/office';

export const MeetingRoomModal: React.FC = () => {
  const isOpen = useOfficeStore((s) => s.isMeetingOpen);
  const setOpen = useOfficeStore((s) => s.setMeetingOpen);
  const agents = useOfficeStore((s) => s.agents);
  const apiSettings = useOfficeStore((s) => s.apiSettings);
  const addToast = useOfficeStore((s) => s.addToast);

  const [topic, setTopic] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    agents.slice(0, 3).map((a) => a.id)
  );
  const [messages, setMessages] = useState<MeetingMessage[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [currentSpeaker, setCurrentSpeaker] = useState<string | null>(null);

  if (!isOpen) return null;

  const toggleAgent = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        return prev.filter((x) => x !== id);
      }
      if (prev.length >= 5) {
        addToast({
          type: 'info',
          title: 'Maksimal 5 Peserta',
          description: 'Pilih antara 2 sampai 5 divisi untuk rapat.',
        });
        return prev;
      }
      return [...prev, id];
    });
  };

  const handleStartMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTopic = topic.trim();
    if (!cleanTopic || selectedIds.length < 2 || isRunning) return;

    setIsRunning(true);
    setMessages([]);
    const collected: MeetingMessage[] = [];

    try {
      const participants = agents.filter((a) => selectedIds.includes(a.id));

      for (const agent of participants) {
        setCurrentSpeaker(agent.name);
        const content = await runMeetingAgentTurn(
          agent,
          cleanTopic,
          collected,
          apiSettings
        );
        const msg: MeetingMessage = {
          id: `${Date.now()}-${agent.id}`,
          agentId: agent.id,
          agentName: agent.name,
          agentRole: agent.role,
          agentColor: agent.color,
          content,
          timestamp: Date.now(),
        };
        collected.push(msg);
        setMessages([...collected]);
      }

      setCurrentSpeaker('Notulis AI (Merangkum Keputusan)');
      const summaryContent = await summarizeMeeting(
        cleanTopic,
        collected,
        apiSettings
      );
      const summaryMsg: MeetingMessage = {
        id: `${Date.now()}-summary`,
        agentId: 'facilitator',
        agentName: 'Ringkasan Keputusan Rapat',
        agentRole: 'Fasilitator Rapat',
        agentColor: '#38bdf8',
        content: summaryContent,
        timestamp: Date.now(),
        isSummary: true,
      };
      setMessages([...collected, summaryMsg]);

      addToast({
        type: 'success',
        title: 'Rapat Selesai',
        description: `Notulen rapat "${cleanTopic.slice(0, 45)}" telah dibuat.`,
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Rapat Terhenti',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan API.',
      });
    } finally {
      setIsRunning(false);
      setCurrentSpeaker(null);
    }
  };

  const handleDownloadMinutes = () => {
    if (messages.length === 0) return;
    const md = [
      `# Notulen Ruang Rapat`,
      `**Topik:** ${topic}`,
      `**Tanggal:** ${new Date().toLocaleString('id-ID')}`,
      '',
      ...messages.map((m) => `## ${m.agentName}\n${m.content}\n`),
    ].join('\n');

    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `notulen-rapat-${Date.now()}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm">
      <div className="w-full max-w-3xl max-h-[88vh] bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-sky-500/20 border border-sky-500/40 flex items-center justify-center text-sky-400">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">
                Ruang Rapat — Kolaborasi Multi-Agen
              </h3>
              <p className="text-xs text-slate-400">
                Pilih 2–5 divisi untuk membahas satu topik secara berurutan lalu merangkum keputusan.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Setup Form */}
        <form onSubmit={handleStartMeeting} className="p-5 border-b border-slate-800 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Topik / Masalah Rapat
            </label>
            <div className="flex gap-2">
              <input
                required
                disabled={isRunning}
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="mis. Strategi peluncuran produk baru Q3 dan pembagian tugas tim"
                className="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-sky-500"
              />
              <button
                type="submit"
                disabled={isRunning || !topic.trim() || selectedIds.length < 2}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white transition-colors shrink-0"
              >
                {isRunning ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Play className="w-4 h-4" />
                )}
                Mulai Rapat
              </button>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-semibold text-slate-300">
                Peserta Divisi ({selectedIds.length}/5 dipilih, minimal 2)
              </span>
              {messages.length > 0 && !isRunning && (
                <button
                  type="button"
                  onClick={handleDownloadMinutes}
                  className="inline-flex items-center gap-1 text-xs text-sky-400 hover:text-sky-300"
                >
                  <Download className="w-3.5 h-3.5" />
                  Unduh Notulen (.md)
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {agents.map((agent) => {
                const active = selectedIds.includes(agent.id);
                return (
                  <button
                    key={agent.id}
                    type="button"
                    disabled={isRunning}
                    onClick={() => toggleAgent(agent.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                      active
                        ? 'bg-slate-800 text-white border-sky-500'
                        : 'bg-slate-950/50 text-slate-400 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: agent.color }}
                    />
                    <span>{agent.name}</span>
                    {active && <Check className="w-3 h-3 text-sky-400" />}
                  </button>
                );
              })}
            </div>
          </div>
        </form>

        {/* Discussion Transcript */}
        <div className="flex-1 overflow-y-auto custom-scrollbar p-5 space-y-4">
          {messages.length === 0 && !isRunning ? (
            <div className="text-center py-10 text-xs text-slate-400">
              Masukkan topik dan klik <strong>Mulai Rapat</strong> untuk memulai diskusi multi-agen.
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`rounded-2xl p-4 border ${
                  msg.isSummary
                    ? 'bg-sky-500/10 border-sky-500/40'
                    : 'bg-slate-800/65 border-slate-700/70'
                }`}
              >
                <div className="flex items-center gap-2 mb-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: msg.agentColor }}
                  />
                  <span className="text-xs font-bold text-white">{msg.agentName}</span>
                  <span className="text-[11px] text-slate-400">• {msg.agentRole}</span>
                </div>
                <div className="prose-office">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {msg.content}
                  </ReactMarkdown>
                </div>
              </div>
            ))
          )}

          {isRunning && currentSpeaker && (
            <div className="flex items-center gap-2.5 p-3.5 rounded-xl bg-slate-800/50 border border-slate-700/60 text-xs text-sky-300">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>
                Sedang berbicara: <strong>{currentSpeaker}</strong>...
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
