import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Archive,
  Check,
  Copy,
  Download,
  ExternalLink,
  Inbox,
  Trash2,
  X,
} from 'lucide-react';
import { useOfficeStore } from '../store/useOfficeStore';

export const OwnerInboxModal: React.FC = () => {
  const isOpen = useOfficeStore((s) => s.isOwnerInboxOpen);
  const setOpen = useOfficeStore((s) => s.setOwnerInboxOpen);
  const ownerInbox = useOfficeStore((s) => s.ownerInbox);
  const artifacts = useOfficeStore((s) => s.artifacts);
  const markInboxRead = useOfficeStore((s) => s.markInboxRead);
  const clearOwnerInbox = useOfficeStore((s) => s.clearOwnerInbox);
  const setViewingArtifact = useOfficeStore((s) => s.setViewingArtifact);
  const deleteArtifact = useOfficeStore((s) => s.deleteArtifact);

  const [tab, setTab] = useState<'inbox' | 'vault'>('inbox');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleCopy = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    markInboxRead(id);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  const handleDownload = (id: string, title: string, content: string) => {
    markInboxRead(id);
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 30)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm">
      <div className="w-full max-w-3xl max-h-[85vh] bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-300">
              <Inbox className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">
                Meja Kamu — Inbox & Brankas Hasil
              </h3>
              <p className="text-xs text-slate-400">
                Laporan proyek multi-divisi & seluruh artifact terstruktur dari agen.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {tab === 'inbox' && ownerInbox.length > 0 && (
              <button
                type="button"
                onClick={clearOwnerInbox}
                className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-slate-800"
                title="Bersihkan Inbox"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-3 pb-2 border-b border-slate-800/80 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('inbox')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
              tab === 'inbox'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-400 hover:text-white bg-slate-800/50'
            }`}
          >
            <Inbox className="w-3.5 h-3.5" />
            Inbox Proyek ({ownerInbox.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('vault')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
              tab === 'vault'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-400 hover:text-white bg-slate-800/50'
            }`}
          >
            <Archive className="w-3.5 h-3.5" />
            Brankas Hasil ({artifacts.length})
          </button>
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar p-5 space-y-4">
          {tab === 'inbox' ? (
            ownerInbox.length === 0 ? (
              <div className="text-center py-12 text-xs text-slate-400">
                Inbox masih kosong. Jalankan <strong>Proyek Multi-Divisi</strong> di Command Bar untuk menerima laporan final di sini.
              </div>
            ) : (
              ownerInbox.map((item) => (
                <div
                  key={item.id}
                  onClick={() => !item.read && markInboxRead(item.id)}
                  className={`p-4 rounded-2xl border transition-colors ${
                    item.read
                      ? 'bg-slate-800/50 border-slate-700/60'
                      : 'bg-emerald-950/25 border-emerald-500/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div>
                      <div className="flex items-center gap-2">
                        {!item.read && (
                          <span className="w-2 h-2 rounded-full bg-emerald-400" />
                        )}
                        <span className="text-sm font-bold text-white">{item.title}</span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        Dari: {item.sourceName} •{' '}
                        {new Date(item.timestamp).toLocaleTimeString('id-ID', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleCopy(item.id, item.content)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700/70"
                        title="Salin"
                      >
                        {copiedId === item.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownload(item.id, item.title, item.content)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700/70"
                        title="Download .md"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="prose-office">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {item.content}
                    </ReactMarkdown>
                  </div>
                </div>
              ))
            )
          ) : artifacts.length === 0 ? (
            <div className="text-center py-12 text-xs text-slate-400">
              Brankas Hasil masih kosong. Output dokumen, tabel, diagram Mermaid, atau preview HTML dari agen akan tersimpan otomatis di sini.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {artifacts.map((art) => (
                <div
                  key={art.id}
                  className="p-3.5 rounded-xl bg-slate-800/65 border border-slate-700/70 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 text-[10px] font-bold uppercase">
                        {art.kind}
                      </span>
                      <button
                        type="button"
                        onClick={() => deleteArtifact(art.id)}
                        className="p-1 rounded text-slate-500 hover:text-red-400"
                        title="Hapus Artifact"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="text-xs font-bold text-white mt-2 line-clamp-1">
                      {art.title}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {art.agentName} •{' '}
                      {new Date(art.createdAt).toLocaleTimeString('id-ID', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      setViewingArtifact(art);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 w-full py-1.5 rounded-lg bg-indigo-600/25 hover:bg-indigo-600/45 border border-indigo-500/35 text-xs font-semibold text-indigo-200 transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Buka di Artifact Viewer
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
