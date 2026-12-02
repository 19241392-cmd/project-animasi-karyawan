import type { ArtifactItem, ArtifactKind } from '../types/office';

export function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.ceil(text.length / 4);
}

export function extractArtifactFromMarkdown(
  rawMarkdown: string,
  agentId: string,
  agentName: string
): ArtifactItem | null {
  const trimmed = rawMarkdown.trim();
  if (trimmed.length < 60) return null;

  // 1. Check Generated Image (data URI or SVG block)
  const imgDataMatch = trimmed.match(/!\[([^\]]*)\]\((data:image\/[^)]+)\)/i);
  if (imgDataMatch && imgDataMatch[2]) {
    return {
      id: `art-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      title: imgDataMatch[1]?.trim() || `Gambar — ${agentName}`,
      kind: 'image',
      content: imgDataMatch[2],
      rawMarkdown: trimmed,
      agentId,
      agentName,
      createdAt: Date.now(),
    };
  }

  const svgMatch = trimmed.match(/```svg\s+([\s\S]*?)```/i);
  if (svgMatch && svgMatch[1]?.trim()) {
    const svgCode = svgMatch[1].trim();
    const dataUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgCode)}`;
    return {
      id: `art-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      title: `Ilustrasi SVG — ${agentName}`,
      kind: 'image',
      content: dataUri,
      rawMarkdown: trimmed,
      agentId,
      agentName,
      createdAt: Date.now(),
    };
  }

  // 2. Check Mermaid diagram block
  const mermaidMatch = trimmed.match(/```mermaid\s+([\s\S]*?)```/i);
  if (mermaidMatch && mermaidMatch[1]?.trim()) {
    return {
      id: `art-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      title: `Diagram Alur — ${agentName}`,
      kind: 'mermaid',
      content: mermaidMatch[1].trim(),
      rawMarkdown: trimmed,
      agentId,
      agentName,
      createdAt: Date.now(),
    };
  }

  // 2. Check HTML/CSS preview block
  const htmlMatch = trimmed.match(/```html\s+([\s\S]*?)```/i);
  if (htmlMatch && htmlMatch[1]?.trim()) {
    return {
      id: `art-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      title: `Preview HTML — ${agentName}`,
      kind: 'html',
      content: htmlMatch[1].trim(),
      rawMarkdown: trimmed,
      agentId,
      agentName,
      createdAt: Date.now(),
    };
  }

  // 3. Check Markdown Table
  const hasTable = /\|.+\|\r?\n\|\s*:?-{2,}/.test(trimmed);
  let kind: ArtifactKind = 'markdown';
  if (hasTable) kind = 'table';

  // Extract heading as title if present
  const headingMatch = trimmed.match(/^#{1,3}\s+(.+)$/m);
  const title = headingMatch
    ? headingMatch[1].replace(/[*_`]/g, '').trim().slice(0, 60)
    : `Dokumen — ${agentName}`;

  return {
    id: `art-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    title,
    kind,
    content: trimmed,
    rawMarkdown: trimmed,
    agentId,
    agentName,
    createdAt: Date.now(),
  };
}

export function markdownTableToCsv(md: string): string {
  const lines = md.split(/\r?\n/);
  const tableLines = lines.filter((l) => l.trim().startsWith('|') && l.trim().endsWith('|'));
  if (tableLines.length < 2) return '';

  const rows: string[] = [];
  for (const line of tableLines) {
    // Skip separator row like | :--- | :--- |
    if (/^\|\s*:?-{2,}/.test(line.trim())) continue;
    const cells = line
      .trim()
      .slice(1, -1)
      .split('|')
      .map((c) => `"${c.trim().replace(/"/g, '""')}"`);
    rows.push(cells.join(','));
  }
  return rows.join('\n');
}

export function downloadWordDocument(title: string, htmlBody: string) {
  const safeTitle = title.replace(/[<>]/g, '');
  const docHtml = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office"
          xmlns:w="urn:schemas-microsoft-com:office:word"
          xmlns="http://www.w3.org/TR/REC-html40">
    <head>
      <meta charset="utf-8" />
      <title>${safeTitle}</title>
      <style>
        body { font-family: Calibri, Arial, sans-serif; font-size: 11pt; line-height: 1.5; color: #1e293b; }
        h1, h2, h3 { color: #0f172a; margin-top: 14pt; margin-bottom: 6pt; }
        table { border-collapse: collapse; width: 100%; margin: 10pt 0; }
        th, td { border: 1px solid #94a3b8; padding: 6pt; text-align: left; }
        th { background-color: #f1f5f9; font-weight: bold; }
        blockquote { border-left: 3pt solid #3b82f6; padding-left: 10pt; color: #475569; }
      </style>
    </head>
    <body>
      ${htmlBody}
    </body>
    </html>
  `;
  const blob = new Blob(['\ufeff', docHtml], { type: 'application/msword' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 35)}.doc`;
  a.click();
  URL.revokeObjectURL(url);
}
