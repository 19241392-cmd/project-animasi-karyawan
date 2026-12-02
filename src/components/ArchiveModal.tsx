import React, { useRef, useState } from 'react';
import { BookOpen, FileUp, Plus, Trash2, X } from 'lucide-react';
import { useOfficeStore } from '../store/useOfficeStore';

export const ArchiveModal: React.FC = () => {
  const isOpen = useOfficeStore((s) => s.isArchiveOpen);
  const setOpen = useOfficeStore((s) => s.setArchiveOpen);
  const agents = useOfficeStore((s) => s.agents);
  const knowledgeBase = useOfficeStore((s) => s.knowledgeBase);
  const addKnowledgeDoc = useOfficeStore((s) => s.addKnowledgeDoc);
  const updateKnowledgeDocAccess = useOfficeStore((s) => s.updateKnowledgeDocAccess);
  const deleteKnowledgeDoc = useOfficeStore((s) => s.deleteKnowledgeDoc);
  const addToast = useOfficeStore((s) => s.addToast);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [selectedAgents, setSelectedAgents] = useState<string[]>(() =>
    agents.map((a) => a.id)
  );
  const fileRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const toggleNewAgent = (id: string) => {
    setSelectedAgents((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const ext = file.name.split('.').pop() || 'txt';
    setTitle(file.name.replace(/\.[^/.]+$/, ''));
    setContent(text.slice(0, 12000));
    addToast({
      type: 'info',
      title: 'File Dimuat',
      description: `${file.name} (${ext.toUpperCase()}) siap ditambahkan ke Lemari Arsip.`,
    });
    e.target.value = '';
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    addKnowledgeDoc({
      title: title.trim(),
      content: content.trim(),
      fileType: 'txt',
      allowedAgentIds: selectedAgents,
    });
    setTitle('');
    setContent('');
    addToast({
      type: 'success',
      title: 'Dokumen Disimpan',
      description: 'Hanya divisi terpilih yang akan menerima konteks dokumen ini.',
    });
  };

  const toggleDocAccess = (docId: string, current: string[], agentId: string) => {
    const next = current.includes(agentId)
      ? current.filter((id) => id !== agentId)
      : [...current, agentId];
    updateKnowledgeDocAccess(docId, next);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm">
      <div className="w-full max-w-3xl max-h-[88vh] bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-purple-500/20 border border-purple-500/40 flex items-center justify-center text-purple-300">
              <BookOpen className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">
                Lemari Arsip — Shared Knowledge Base
              </h3>
              <p className="text-xs text-slate-400">
                Atur akses dokumen per divisi agar prompt tetap hemat token dan tepat sasaran.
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

        <div className="flex-1 overflow-y-auto custom-scrollbar p-5 space-y-6">
          {/* Add Document Form */}
          <form
            onSubmit={handleAdd}
            className="p-4 rounded-2xl bg-slate-800/50 border border-slate-700/70 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-200">
                Tambah Dokumen Baru
              </span>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-purple-300 border border-slate-700"
              >
                <FileUp className="w-3.5 h-3.5" />
                Upload .txt / .md / .json / .csv
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".txt,.md,.json,.csv"
                onChange={handleFileUpload}
                className="hidden"
              />
            </div>

            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Judul Dokumen / SOP / Profil Bisnis..."
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-purple-500"
            />

            <textarea
              required
              rows={3}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Tempel isi dokumen, SOP, katalog produk, atau panduan kerja..."
              className="w-full bg-slate-900 border border-slate-700 rounded-xl p-3 text-xs text-slate-100 outline-none focus:border-purple-500"
            />

            <div>
              <span className="block text-[11px] font-semibold text-slate-400 mb-1.5">
                Divisi yang Diberi Akses:
              </span>
              <div className="flex flex-wrap gap-2">
                {agents.map((a) => (
                  <label
                    key={a.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-200 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={selectedAgents.includes(a.id)}
                      onChange={() => toggleNewAgent(a.id)}
                      className="accent-purple-500"
                    />
                    <span>{a.shortLabel}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-purple-600 hover:bg-purple-500 text-white"
              >
                <Plus className="w-3.5 h-3.5" />
                Simpan ke Lemari Arsip
              </button>
            </div>
          </form>

          {/* Existing Documents */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
              Daftar Dokumen ({knowledgeBase.length})
            </h4>
            {knowledgeBase.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                Lemari Arsip masih kosong.
              </p>
            ) : (
              knowledgeBase.map((doc) => (
                <div
                  key={doc.id}
                  className="p-4 rounded-xl bg-slate-800/60 border border-slate-700/70 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-white">{doc.title}</div>
                      <p className="text-xs text-slate-400 line-clamp-2 mt-0.5">
                        {doc.content}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteKnowledgeDoc(doc.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10"
                      title="Hapus Dokumen"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-slate-700/60">
                    <span className="text-[11px] text-slate-400">Akses Divisi:</span>
                    {agents.map((a) => (
                      <label
                        key={a.id}
                        className="inline-flex items-center gap-1 text-[11px] text-slate-200 cursor-pointer bg-slate-900/70 px-2 py-0.5 rounded-md border border-slate-700/70"
                      >
                        <input
                          type="checkbox"
                          checked={doc.allowedAgentIds.includes(a.id)}
                          onChange={() =>
                            toggleDocAccess(doc.id, doc.allowedAgentIds, a.id)
                          }
                          className="accent-purple-500"
                        />
                        <span>{a.shortLabel}</span>
                      </label>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
