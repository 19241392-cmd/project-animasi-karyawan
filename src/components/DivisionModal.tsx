import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useOfficeStore } from '../store/useOfficeStore';

const PRESET_COLORS = [
  '#3b82f6',
  '#8b5cf6',
  '#10b981',
  '#f59e0b',
  '#ec4899',
  '#06b6d4',
  '#ef4444',
  '#6366f1',
];

export const DivisionModal: React.FC = () => {
  const isOpen = useOfficeStore((s) => s.isDivisionModalOpen);
  const editingAgentId = useOfficeStore((s) => s.editingAgentId);
  const agents = useOfficeStore((s) => s.agents);
  const closeDivisionModal = useOfficeStore((s) => s.closeDivisionModal);
  const addAgent = useOfficeStore((s) => s.addAgent);
  const updateAgent = useOfficeStore((s) => s.updateAgent);

  const editingAgent = agents.find((a) => a.id === editingAgentId) ?? null;

  const [name, setName] = useState('');
  const [shortLabel, setShortLabel] = useState('');
  const [role, setRole] = useState('');
  const [color, setColor] = useState(PRESET_COLORS[0]);
  const [systemPrompt, setSystemPrompt] = useState('');
  const [webhookUrl, setWebhookUrl] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (editingAgent) {
      setName(editingAgent.name);
      setShortLabel(editingAgent.shortLabel);
      setRole(editingAgent.role);
      setColor(editingAgent.color);
      setSystemPrompt(editingAgent.systemPrompt);
      setWebhookUrl(editingAgent.webhookUrl || '');
    } else {
      setName('');
      setShortLabel('');
      setRole('');
      setColor(PRESET_COLORS[agents.length % PRESET_COLORS.length]);
      setSystemPrompt('');
      setWebhookUrl('');
    }
  }, [isOpen, editingAgent?.id]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !role.trim()) return;

    const payload = {
      name: name.trim(),
      shortLabel: shortLabel.trim() || name.trim().split(' ')[0],
      role: role.trim(),
      color,
      systemPrompt:
        systemPrompt.trim() ||
        `Kamu adalah AI Agent divisi ${name.trim()}. Fokus utamamu adalah ${role.trim()}.`,
      webhookUrl: webhookUrl.trim(),
    };

    if (editingAgent) {
      updateAgent(editingAgent.id, payload);
    } else {
      addAgent(payload);
    }
    closeDivisionModal();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm">
      <div className="w-full max-w-lg bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <h3 className="text-base font-bold text-white">
            {editingAgent ? 'Edit Divisi AI Agent' : 'Tambah Divisi Baru'}
          </h3>
          <button
            type="button"
            onClick={closeDivisionModal}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[80vh] overflow-y-auto custom-scrollbar">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Nama Divisi *
              </label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="mis. Legal & Kepatuhan"
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Label Badge
              </label>
              <input
                maxLength={12}
                value={shortLabel}
                onChange={(e) => setShortLabel(e.target.value)}
                placeholder="mis. Legal"
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Deskripsi Peran *
            </label>
            <input
              required
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="mis. Review kontrak, perizinan, dan kepatuhan regulasi"
              className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Warna Identitas Meja & Karakter
            </label>
            <div className="flex flex-wrap gap-2">
              {PRESET_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`w-7 h-7 rounded-full border-2 transition-transform ${
                    color === c ? 'border-white scale-110' : 'border-transparent opacity-75 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              System Prompt
            </label>
            <textarea
              rows={4}
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              placeholder="Instruksi khusus perilaku AI Agent ini..."
              className="w-full bg-slate-800 border border-slate-700 rounded-xl p-3 text-xs text-white outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Webhook URL (Opsional)
            </label>
            <input
              type="url"
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              placeholder="https://..."
              className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-indigo-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={closeDivisionModal}
              className="px-4 py-2 rounded-xl text-xs font-medium text-slate-300 hover:bg-slate-800"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white"
            >
              {editingAgent ? 'Simpan Perubahan' : 'Buat Divisi'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
