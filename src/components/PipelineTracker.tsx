import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  CheckCircle2,
  ChevronRight,
  Loader2,
  PauseCircle,
  Play,
  RefreshCw,
  Square,
  X,
  XCircle,
} from 'lucide-react';
import { useOfficeStore } from '../store/useOfficeStore';

export const PipelineTracker: React.FC = () => {
  const pipeline = useOfficeStore((s) => s.activePipeline);
  const agents = useOfficeStore((s) => s.agents);
  const approvePipelineStep = useOfficeStore((s) => s.approvePipelineStep);
  const retryPipelineStep = useOfficeStore((s) => s.retryPipelineStep);
  const abortPipeline = useOfficeStore((s) => s.abortPipeline);
  const clearPipeline = useOfficeStore((s) => s.clearPipeline);

  const [revisedNext, setRevisedNext] = useState('');

  if (!pipeline) return null;

  const currentStep = pipeline.steps[pipeline.currentStepIndex];
  const nextStep = pipeline.steps[pipeline.currentStepIndex + 1];
  const activeAgent = currentStep
    ? agents.find((a) => a.id === currentStep.agentId)
    : null;

  return (
    <div className="fixed top-16 left-3 z-30 w-[calc(100%-1.5rem)] max-w-md bg-slate-900/95 backdrop-blur-xl border border-indigo-500/40 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[68vh]">
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-2 bg-indigo-950/30">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            {pipeline.status === 'planning' || pipeline.status === 'running' ? (
              <Loader2 className="w-4 h-4 text-sky-400 animate-spin shrink-0" />
            ) : pipeline.status === 'paused_approval' ? (
              <PauseCircle className="w-4 h-4 text-amber-400 shrink-0" />
            ) : pipeline.status === 'completed' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <XCircle className="w-4 h-4 text-red-400 shrink-0" />
            )}
            <span className="text-xs font-bold text-white truncate">
              Proyek Multi-Divisi
            </span>
          </div>
          <p className="text-[11px] text-slate-300 truncate mt-0.5">{pipeline.goal}</p>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {(pipeline.status === 'running' || pipeline.status === 'planning') && (
            <button
              type="button"
              onClick={abortPipeline}
              title="Stop Pipeline"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-red-500/20 hover:bg-red-500/35 text-red-300 text-[11px] font-semibold"
            >
              <Square className="w-3 h-3" />
              Stop
            </button>
          )}
          <button
            type="button"
            onClick={clearPipeline}
            title="Tutup Tracker"
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Step Progress Bar */}
      <div className="p-3.5 space-y-2.5 overflow-y-auto custom-scrollbar">
        {pipeline.status === 'planning' ? (
          <div className="text-xs text-sky-300 flex items-center gap-2 py-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Orchestrator sedang memecah proyek ke divisi terkait...
          </div>
        ) : (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {pipeline.steps.map((step, idx) => (
              <React.Fragment key={step.id}>
                <div
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border shrink-0 ${
                    step.status === 'running'
                      ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                      : step.status === 'awaiting_approval'
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                      : step.status === 'completed'
                      ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-200'
                      : step.status === 'failed'
                      ? 'bg-red-500/20 border-red-500/50 text-red-200'
                      : 'bg-slate-800/80 border-slate-700 text-slate-400'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: step.agentColor }}
                  />
                  <span>
                    {idx + 1}. {step.agentName.split(' ')[0]}
                  </span>
                </div>
                {idx < pipeline.steps.length - 1 && (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                )}
              </React.Fragment>
            ))}
          </div>
        )}

        {/* Active Streaming Preview */}
        {pipeline.status === 'running' && currentStep && (
          <div className="p-3 rounded-xl bg-slate-800/70 border border-slate-700/70 space-y-1.5">
            <div className="text-[11px] font-semibold text-sky-300">
              Tahap {pipeline.currentStepIndex + 1}: {currentStep.agentName}
            </div>
            <p className="text-xs text-slate-300">{currentStep.instruction}</p>
            {activeAgent?.streamingText && (
              <div className="mt-2 pt-2 border-t border-slate-700/70 prose-office max-h-36 overflow-y-auto custom-scrollbar">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {activeAgent.streamingText}
                </ReactMarkdown>
              </div>
            )}
          </div>
        )}

        {/* Approval Gate */}
        {pipeline.status === 'paused_approval' && currentStep && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/35 space-y-2.5">
            <div className="text-xs font-bold text-amber-300">
              Approval Gate — Hasil Tahap {pipeline.currentStepIndex + 1} ({currentStep.agentName})
            </div>
            {currentStep.output && (
              <div className="prose-office max-h-36 overflow-y-auto custom-scrollbar bg-slate-950/60 p-2.5 rounded-lg">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {currentStep.output}
                </ReactMarkdown>
              </div>
            )}
            {nextStep && (
              <div>
                <label className="block text-[11px] text-slate-300 mb-1">
                  Revisi instruksi untuk tahap berikutnya ({nextStep.agentName}) — opsional:
                </label>
                <input
                  value={revisedNext}
                  onChange={(e) => setRevisedNext(e.target.value)}
                  placeholder={nextStep.instruction}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none focus:border-amber-400"
                />
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={abortPipeline}
                className="px-3 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-slate-800"
              >
                Batalkan
              </button>
              <button
                type="button"
                onClick={() => {
                  const rev = revisedNext;
                  setRevisedNext('');
                  void approvePipelineStep(rev);
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950"
              >
                <Play className="w-3.5 h-3.5" />
                Approve & Lanjut
              </button>
            </div>
          </div>
        )}

        {/* Failed Step Retry */}
        {pipeline.status === 'failed' && currentStep && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/35 flex items-center justify-between gap-2">
            <span className="text-xs text-red-200 line-clamp-2">
              {currentStep.error || 'Terjadi kesalahan saat eksekusi tahap.'}
            </span>
            <button
              type="button"
              onClick={() => void retryPipelineStep()}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-600 hover:bg-red-500 text-white shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry
            </button>
          </div>
        )}

        {/* Completed Banner */}
        {pipeline.status === 'completed' && (
          <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-xs text-emerald-200">
            Seluruh tahap proyek selesai! Laporan akhir telah dikirim ke <strong>Inbox Meja Kamu</strong>.
          </div>
        )}
      </div>
    </div>
  );
};
