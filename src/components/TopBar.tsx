import React, { useState } from 'react';
import {
  Activity,
  BookOpen,
  Building2,
  CheckCircle2,
  Cpu,
  Hammer,
  Inbox,
  Moon,
  Pencil,
  Plus,
  Settings,
  Sun,
  Sunrise,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { isDemoMode } from '../services/aiService';
import { useOfficeStore } from '../store/useOfficeStore';
import type { LightingMode } from '../types/office';

export const TopBar: React.FC = () => {
  const officeName = useOfficeStore((s) => s.officeName);
  const setOfficeName = useOfficeStore((s) => s.setOfficeName);
  const agents = useOfficeStore((s) => s.agents);
  const totalCompletedTasks = useOfficeStore((s) => s.totalCompletedTasks);
  const apiSettings = useOfficeStore((s) => s.apiSettings);
  const lightingMode = useOfficeStore((s) => s.lightingMode);
  const setLightingMode = useOfficeStore((s) => s.setLightingMode);
  const isMuted = useOfficeStore((s) => s.isMuted);
  const toggleMute = useOfficeStore((s) => s.toggleMute);
  const isBuildMode = useOfficeStore((s) => s.isBuildMode);
  const setBuildMode = useOfficeStore((s) => s.setBuildMode);
  const openDivisionModal = useOfficeStore((s) => s.openDivisionModal);
  const setActivityLogOpen = useOfficeStore((s) => s.setActivityLogOpen);
  const setSettingsOpen = useOfficeStore((s) => s.setSettingsOpen);
  const setMeetingOpen = useOfficeStore((s) => s.setMeetingOpen);
  const setArchiveOpen = useOfficeStore((s) => s.setArchiveOpen);
  const setOwnerInboxOpen = useOfficeStore((s) => s.setOwnerInboxOpen);
  const ownerInbox = useOfficeStore((s) => s.ownerInbox);
  const unreadCount = ownerInbox.filter((i) => !i.read).length;

  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState(officeName);

  const workingCount = agents.filter((a) => a.status === 'working').length;
  const demoActive = isDemoMode(apiSettings);

  const saveTitle = () => {
    const trimmed = draftTitle.trim();
    if (trimmed) setOfficeName(trimmed);
    else setDraftTitle(officeName);
    setIsEditingTitle(false);
  };

  return (
    <header className="fixed top-3 left-3 right-3 z-30 pointer-events-none flex flex-wrap items-center justify-between gap-3">
      {/* Left: Office Title & Stats */}
      <div className="pointer-events-auto flex items-center gap-3 bg-slate-900/85 backdrop-blur-md border border-slate-700/70 rounded-2xl px-3.5 py-2 shadow-xl">
        <div className="w-8 h-8 rounded-xl bg-indigo-500/20 border border-indigo-400/40 flex items-center justify-center text-indigo-400">
          <Building2 className="w-4 h-4" />
        </div>

        {isEditingTitle ? (
          <input
            autoFocus
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            onBlur={saveTitle}
            onKeyDown={(e) => {
              if (e.key === 'Enter') saveTitle();
              if (e.key === 'Escape') {
                setDraftTitle(officeName);
                setIsEditingTitle(false);
              }
            }}
            className="bg-slate-800 text-white text-sm font-semibold px-2 py-1 rounded-lg border border-indigo-500 outline-none w-44"
          />
        ) : (
          <button
            type="button"
            onClick={() => {
              setDraftTitle(officeName);
              setIsEditingTitle(true);
            }}
            className="group flex items-center gap-1.5 text-left"
            title="Klik untuk ubah nama kantor"
          >
            <span className="text-sm font-bold text-slate-100 tracking-tight">
              {officeName}
            </span>
            <Pencil className="w-3 h-3 text-slate-500 opacity-0 group-hover:opacity-100 transition-opacity" />
          </button>
        )}

        <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-slate-700/70 text-xs">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-800/90 text-slate-300 border border-slate-700/60">
            <span
              className={`w-2 h-2 rounded-full ${
                workingCount > 0 ? 'bg-sky-400 animate-pulse' : 'bg-emerald-400'
              }`}
            />
            <span>
              {workingCount > 0 ? `${workingCount} Aktif` : `${agents.length} Divisi`}
            </span>
          </span>

          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-800/90 text-slate-300 border border-slate-700/60">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            <span>{totalCompletedTasks} Selesai</span>
          </span>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-xs font-medium transition-colors ${
              demoActive
                ? 'bg-amber-500/15 text-amber-300 border-amber-500/30 hover:bg-amber-500/25'
                : 'bg-sky-500/15 text-sky-300 border-sky-500/30 hover:bg-sky-500/25'
            }`}
          >
            <Cpu className="w-3 h-3" />
            <span>
              {demoActive
                ? 'Demo Mode'
                : apiSettings.provider === 'gemini'
                ? 'Gemini API'
                : 'OpenAI API'}
            </span>
          </button>
        </div>
      </div>

      {/* Right: Action Buttons */}
      <div className="pointer-events-auto flex items-center gap-1.5 bg-slate-900/85 backdrop-blur-md border border-slate-700/70 rounded-2xl p-1.5 shadow-xl">
        {/* Day / Night Cycle */}
        <button
          type="button"
          onClick={() => {
            const order: LightingMode[] = ['auto', 'pagi', 'sore', 'malam'];
            const next = order[(order.indexOf(lightingMode) + 1) % order.length];
            setLightingMode(next);
          }}
          title={`Pencahayaan: ${lightingMode.toUpperCase()} (Klik untuk ganti)`}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium text-amber-300 hover:text-white hover:bg-slate-800 transition-colors"
        >
          {lightingMode === 'malam' ? (
            <Moon className="w-3.5 h-3.5 text-indigo-300" />
          ) : lightingMode === 'sore' ? (
            <Sunrise className="w-3.5 h-3.5 text-orange-300" />
          ) : (
            <Sun className="w-3.5 h-3.5 text-amber-300" />
          )}
          <span className="hidden lg:inline capitalize">{lightingMode}</span>
        </button>

        {/* Mute / Unmute */}
        <button
          type="button"
          onClick={toggleMute}
          title={isMuted ? 'Aktifkan Suara' : 'Bisukan Suara'}
          className="p-1.5 rounded-xl text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
        >
          {isMuted ? <VolumeX className="w-4 h-4 text-slate-500" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
        </button>

        {/* Edit Kantor (Build Mode) */}
        <button
          type="button"
          onClick={() => setBuildMode(!isBuildMode)}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
            isBuildMode
              ? 'bg-amber-500 text-slate-950 border-amber-400'
              : 'text-slate-300 hover:text-white hover:bg-slate-800 border-transparent'
          }`}
          title="Edit Tata Letak & Avatar"
        >
          <Hammer className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Edit Kantor</span>
        </button>

        <button
          type="button"
          onClick={() => setOwnerInboxOpen(true)}
          className="relative inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium text-amber-300 hover:text-white hover:bg-slate-800 transition-colors"
          title="Inbox Meja Kamu"
        >
          <Inbox className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">Inbox</span>
          {unreadCount > 0 && (
            <span className="px-1.5 py-0.2 rounded-full bg-emerald-500 text-slate-950 text-[10px] font-bold">
              {unreadCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setArchiveOpen(true)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium text-purple-300 hover:text-white hover:bg-slate-800 transition-colors"
          title="Lemari Arsip (Knowledge Base)"
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">Arsip</span>
        </button>

        <button
          type="button"
          onClick={() => setMeetingOpen(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-sky-300 hover:text-white bg-sky-500/10 hover:bg-sky-500/25 border border-sky-500/30 transition-colors"
        >
          <Users className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Ruang Rapat</span>
        </button>

        <button
          type="button"
          onClick={() => openDivisionModal(null)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-indigo-300 hover:text-white bg-indigo-500/15 hover:bg-indigo-500/30 border border-indigo-500/30 transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Tambah Divisi</span>
        </button>

        <button
          type="button"
          onClick={() => setActivityLogOpen(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
          title="Log Aktivitas"
        >
          <Activity className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Log Aktivitas</span>
        </button>

        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
          title="Settings API & Konfigurasi"
        >
          <Settings className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Settings</span>
        </button>
      </div>
    </header>
  );
};
