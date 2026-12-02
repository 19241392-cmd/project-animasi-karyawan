import React, { useEffect, useRef, useState } from 'react';
import mermaid from 'mermaid';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Check, Copy, Download, FileText, Image as ImageIcon, Printer, Table, X } from 'lucide-react';
import { useOfficeStore } from '../store/useOfficeStore';
import { downloadWordDocument, markdownTableToCsv } from '../utils/artifactParser';

mermaid.initialize({
  startOnLoad: false,
  theme: 'dark',
  securityLevel: 'strict',
});

export const ArtifactViewerModal: React.FC = () => {
  const artifact = useOfficeStore((s) => s.viewingArtifact);
  const setArtifact = useOfficeStore((s) => s.setViewingArtifact);

  const [copied, setCopied] = useState(false);
  const [mermaidSvg, setMermaidSvg] = useState<string>('');
  const [mermaidErr, setMermaidErr] = useState<string>('');
  const printRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!artifact || artifact.kind !== 'mermaid') {
      setMermaidSvg('');
      setMermaidErr('');
      return;
    }

    let cancelled = false;
    const renderDiagram = async () => {
      try {
        const id = `mermaid-${Date.now()}`;
        const { svg } = await mermaid.render(id, artifact.content);
        if (!cancelled) {
          setMermaidSvg(svg);
          setMermaidErr('');
        }
      } catch (err) {
        if (!cancelled) {
          setMermaidErr(
            err instanceof Error ? err.message : 'Gagal merender diagram Mermaid.'
          );
        }
      }
    };
    void renderDiagram();
    return () => {
      cancelled = true;
    };
  }, [artifact]);

  if (!artifact) return null;

  const csvData = artifact.kind === 'table' ? markdownTableToCsv(artifact.rawMarkdown) : '';

  const handleCopy = async () => {
    await navigator.clipboard.writeText(artifact.rawMarkdown);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const handleDownloadMd = () => {
    const blob = new Blob([artifact.rawMarkdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${artifact.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 35)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadCsv = () => {
    if (!csvData) return;
    const blob = new Blob([csvData], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${artifact.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 35)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadWord = () => {
    const htmlContent = printRef.current?.innerHTML || `<pre>${artifact.rawMarkdown}</pre>`;
    downloadWordDocument(artifact.title, htmlContent);
  };

  const handleDownloadPng = () => {
    if (artifact.kind !== 'image') return;
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width || 800;
      canvas.height = img.height || 500;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0);
      const pngUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = pngUrl;
      a.download = `${artifact.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 35)}.png`;
      a.click();
    };
    img.src = artifact.content;
  };

  const handleDownloadSvg = () => {
    if (artifact.kind !== 'image' || !artifact.content.startsWith('data:image/svg+xml')) return;
    const a = document.createElement('a');
    a.href = artifact.content;
    a.download = `${artifact.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 35)}.svg`;
    a.click();
  };

  const handlePrintPdf = () => {
    const htmlContent = printRef.current?.innerHTML || artifact.rawMarkdown;
    const win = window.open('', '_blank', 'width=900,height=700');
    if (!win) return;
    win.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>${artifact.title}</title>
          <style>
            body { font-family: system-ui, sans-serif; padding: 32px; color: #0f172a; line-height: 1.6; }
            table { width: 100%; border-collapse: collapse; margin: 16px 0; }
            th, td { border: 1px solid #cbd5e1; padding: 8px; text-align: left; }
            th { background: #f1f5f9; }
            pre { background: #f8fafc; padding: 12px; border-radius: 6px; overflow-x: auto; }
          </style>
        </head>
        <body>${htmlContent}</body>
      </html>
    `);
    win.document.close();
    win.focus();
    win.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
      <div className="w-full max-w-4xl max-h-[90vh] bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-md bg-indigo-500/20 text-indigo-300 text-[10px] font-bold uppercase tracking-wider">
                {artifact.kind}
              </span>
              <h3 className="text-sm font-bold text-white truncate">{artifact.title}</h3>
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Dibuat oleh {artifact.agentName} •{' '}
              {new Date(artifact.createdAt).toLocaleString('id-ID')}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              Salin
            </button>
            <button
              type="button"
              onClick={handleDownloadMd}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
            >
              <Download className="w-3.5 h-3.5" />
              .md
            </button>
            {artifact.kind !== 'image' && artifact.kind !== 'html' && (
              <button
                type="button"
                onClick={handleDownloadWord}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600/25 hover:bg-blue-600/40 text-xs text-blue-300 border border-blue-500/30"
              >
                <FileText className="w-3.5 h-3.5" />
                Export .doc
              </button>
            )}
            {artifact.kind === 'image' && (
              <>
                <button
                  type="button"
                  onClick={handleDownloadPng}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 text-xs text-emerald-300 border border-emerald-500/30"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  Download .png
                </button>
                {artifact.content.startsWith('data:image/svg+xml') && (
                  <button
                    type="button"
                    onClick={handleDownloadSvg}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-purple-600/25 hover:bg-purple-600/40 text-xs text-purple-300 border border-purple-500/30"
                  >
                    <Download className="w-3.5 h-3.5" />
                    .svg
                  </button>
                )}
              </>
            )}
            {csvData && (
              <button
                type="button"
                onClick={handleDownloadCsv}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 text-xs text-emerald-300 border border-emerald-500/30"
              >
                <Table className="w-3.5 h-3.5" />
                Export .csv
              </button>
            )}
            <button
              type="button"
              onClick={handlePrintPdf}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / PDF
            </button>
            <button
              type="button"
              onClick={() => setArtifact(null)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto custom-scrollbar p-5">
          {artifact.kind === 'image' ? (
            <div className="flex flex-col items-center gap-4">
              <img
                src={artifact.content}
                alt={artifact.title}
                className="max-w-full max-h-[60vh] rounded-2xl border border-slate-700 shadow-2xl"
              />
            </div>
          ) : artifact.kind === 'html' ? (
            <iframe
              title={artifact.title}
              sandbox="allow-scripts"
              srcDoc={artifact.content}
              className="w-full h-[65vh] rounded-xl bg-white border border-slate-700"
            />
          ) : artifact.kind === 'mermaid' ? (
            <div className="space-y-4">
              {mermaidErr ? (
                <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-xs text-red-200">
                  {mermaidErr}
                </div>
              ) : (
                <div
                  className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex justify-center overflow-x-auto"
                  dangerouslySetInnerHTML={{ __html: mermaidSvg }}
                />
              )}
              <div ref={printRef} className="prose-office">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {artifact.rawMarkdown}
                </ReactMarkdown>
              </div>
            </div>
          ) : (
            <div ref={printRef} className="prose-office">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                {artifact.rawMarkdown}
              </ReactMarkdown>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
