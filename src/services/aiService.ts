import type {
  Agent,
  APISettings,
  CustomTool,
  KnowledgeDocument,
  MeetingMessage,
} from '../types/office';

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Dibatalkan oleh pengguna', 'AbortError'));
      return;
    }
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(new DOMException('Dibatalkan oleh pengguna', 'AbortError'));
      },
      { once: true }
    );
  });

export function isDemoMode(settings: APISettings): boolean {
  if (settings.provider === 'demo') return true;
  if (settings.provider === 'gemini' && !settings.geminiApiKey.trim()) return true;
  if (settings.provider === 'openai' && !settings.openaiApiKey.trim()) return true;
  return false;
}

function buildKnowledgeContext(agent: Agent, docs: KnowledgeDocument[]): string {
  const allowed = docs.filter((d) => d.allowedAgentIds.includes(agent.id));
  if (allowed.length === 0) return '';
  const body = allowed
    .map((d) => `### [Arsip: ${d.title}]\n${d.content.slice(0, 3500)}`)
    .join('\n\n');
  return `\n\nReferensi Pengetahuan Kantor (Lemari Arsip yang relevan untuk divisimu):\n${body}`;
}

async function streamGemini(
  systemPrompt: string,
  userPrompt: string,
  settings: APISettings,
  onChunk: (accumulated: string) => void,
  signal?: AbortSignal
): Promise<string> {
  const model = settings.geminiModel || 'gemini-2.5-flash';
  const apiKey = settings.geminiApiKey.trim();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig: { temperature: 0.7 },
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    if (response.status === 429) {
      throw new Error('Rate Limit (429): Kuota request API terlampaui. Silakan coba lagi sebentar.');
    }
    throw new Error(`Gemini API Error (${response.status}): ${errText.slice(0, 200)}`);
  }

  if (!response.body) {
    throw new Error('Streaming tidak didukung oleh respons server.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let accumulated = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const jsonStr = trimmed.slice(5).trim();
      if (!jsonStr || jsonStr === '[DONE]') continue;
      try {
        const parsed = JSON.parse(jsonStr);
        const chunk =
          parsed?.candidates?.[0]?.content?.parts
            ?.map((p: { text?: string }) => p.text ?? '')
            .join('') ?? '';
        if (chunk) {
          accumulated += chunk;
          onChunk(accumulated);
        }
      } catch {
        // Ignore partial SSE JSON
      }
    }
  }

  if (!accumulated) {
    throw new Error('Respons streaming Gemini API kosong.');
  }
  return accumulated;
}

async function streamOpenAICompatible(
  systemPrompt: string,
  userPrompt: string,
  settings: APISettings,
  onChunk: (accumulated: string) => void,
  signal?: AbortSignal
): Promise<string> {
  const baseUrl = (settings.openaiBaseUrl || 'https://openrouter.ai/api/v1').replace(/\/+$/, '');
  const model = settings.openaiModel || 'openai/gpt-4o-mini';
  const apiKey = settings.openaiApiKey.trim();

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    signal,
    body: JSON.stringify({
      model,
      stream: true,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.7,
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    if (response.status === 429) {
      throw new Error('Rate Limit (429): Terlalu banyak permintaan. Coba Retry beberapa saat lagi.');
    }
    throw new Error(`API Error (${response.status}): ${errText.slice(0, 200)}`);
  }

  if (!response.body) {
    throw new Error('Streaming tidak didukung oleh respons server.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let accumulated = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const jsonStr = trimmed.slice(5).trim();
      if (!jsonStr || jsonStr === '[DONE]') continue;
      try {
        const parsed = JSON.parse(jsonStr);
        const delta = parsed?.choices?.[0]?.delta?.content ?? '';
        if (delta) {
          accumulated += delta;
          onChunk(accumulated);
        }
      } catch {
        // Ignore partial SSE JSON
      }
    }
  }

  if (!accumulated) {
    throw new Error('Respons streaming OpenAI-Compatible API kosong.');
  }
  return accumulated;
}

async function callLLMOnce(
  systemPrompt: string,
  userPrompt: string,
  settings: APISettings,
  signal?: AbortSignal
): Promise<string> {
  let out = '';
  if (settings.provider === 'gemini' && settings.geminiApiKey.trim()) {
    return streamGemini(systemPrompt, userPrompt, settings, (acc) => {
      out = acc;
    }, signal);
  }
  if (settings.provider === 'openai' && settings.openaiApiKey.trim()) {
    return streamOpenAICompatible(systemPrompt, userPrompt, settings, (acc) => {
      out = acc;
    }, signal);
  }
  return out;
}

function buildProceduralSvgImage(prompt: string, accentColor: string): string {
  const cleanTitle = prompt
    .replace(/[<>&"']/g, '')
    .trim()
    .slice(0, 44);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500" viewBox="0 0 800 500">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0f172a"/>
      <stop offset="55%" stop-color="#1e1b4b"/>
      <stop offset="100%" stop-color="#090d16"/>
    </linearGradient>
    <linearGradient id="glow" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${accentColor}" stop-opacity="0.85"/>
      <stop offset="100%" stop-color="#38bdf8" stop-opacity="0.35"/>
    </linearGradient>
  </defs>
  <rect width="800" height="500" rx="24" fill="url(#bg)"/>
  <circle cx="640" cy="120" r="140" fill="${accentColor}" fill-opacity="0.16"/>
  <circle cx="170" cy="400" r="170" fill="#38bdf8" fill-opacity="0.12"/>
  <g transform="translate(400,220)">
    <polygon points="0,-110 110,-50 0,10 -110,-50" fill="url(#glow)" stroke="#e2e8f0" stroke-opacity="0.4" stroke-width="2"/>
    <polygon points="-110,-50 0,10 0,115 -110,55" fill="#1e293b" fill-opacity="0.9" stroke="#64748b" stroke-width="1.5"/>
    <polygon points="110,-50 0,10 0,115 110,55" fill="#0f172a" fill-opacity="0.95" stroke="#475569" stroke-width="1.5"/>
    <circle cx="0" cy="-50" r="24" fill="#f8fafc" fill-opacity="0.92"/>
  </g>
  <rect x="64" y="380" width="672" height="72" rx="14" fill="#0f172a" fill-opacity="0.78" stroke="#334155"/>
  <text x="88" y="410" fill="#94a3b8" font-family="system-ui, sans-serif" font-size="13" font-weight="600">AI VISUAL STUDIO — GENERATED ARTWORK</text>
  <text x="88" y="435" fill="#f8fafc" font-family="system-ui, sans-serif" font-size="20" font-weight="700">${cleanTitle || 'Ilustrasi Konsep'}</text>
</svg>`;
  const base64 = btoa(unescape(encodeURIComponent(svg)));
  return `data:image/svg+xml;base64,${base64}`;
}

function isImageRequest(instruction: string): boolean {
  return /(buat|bikin|generate|gambar|ilustrasi|poster|logo|banner|desain|visual|foto)/i.test(
    instruction
  ) && /(gambar|ilustrasi|poster|logo|banner|visual|foto|ikon|icon)/i.test(instruction);
}

function generateDemoResponse(
  agent: Agent,
  instruction: string,
  knowledgeDocs: KnowledgeDocument[]
): string {
  const lower = agent.name.toLowerCase();
  const cleanTask = instruction.trim();
  const accessibleDocs = knowledgeDocs.filter((d) => d.allowedAgentIds.includes(agent.id));
  const kbNote =
    accessibleDocs.length > 0
      ? `\n\n> 📚 **Referensi Arsip Digunakan:** ${accessibleDocs.map((d) => d.title).join(', ')}`
      : '';

  if (isImageRequest(cleanTask)) {
    const dataUri = buildProceduralSvgImage(cleanTask, agent.color);
    return `### 🎨 Hasil Gambar — ${agent.name}

**Prompt Visual:** ${cleanTask}

![${cleanTask.slice(0, 40)}](${dataUri})

> Klik tombol **Buka di Artifact Viewer** di kanan atas pesan ini untuk mengunduh gambar sebagai **PNG** atau **SVG**.${kbNote}`;
  }

  if (lower.includes('admin') || lower.includes('dokumen')) {
    return `### 📄 Draf Dokumen — ${agent.name}

**Instruksi:** ${cleanTask}

---

**Ringkasan Eksekutif & Tindak Lanjut:**
1. **Tujuan Utama:** Menyusun dokumen resmi yang terstruktur dan siap didistribusikan.
2. **Poin Inti:**
   - Kelengkapan data pendukung dan lampiran telah diverifikasi.
   - Format penulisan disesuaikan dengan standar korespondensi perusahaan.
   - Siap untuk dikirim atau diarsipkan oleh Owner.${kbNote}`;
  }

  if (lower.includes('riset') || lower.includes('konten')) {
    return `### 💡 Hasil Riset & Konsep — ${agent.name}

**Topik:** ${cleanTask}

1. **Temuan Utama:** Audiens merespons paling baik terhadap pendekatan berbasis solusi praktis dan studi kasus nyata.
2. **Sudut Pandang Konten:**
   - *Angle Edukatif:* Menjawab masalah inti secara ringkas.
   - *Angle Strategis:* Menyoroti peluang pertumbuhan yang belum tergarap.
3. **Rekomendasi Draf:** Mulai dengan *hook* berbasis data, lanjutkan 3 poin actionable, dan tutup dengan ajakan kolaborasi.${kbNote}`;
  }

  if (lower.includes('analisis') || lower.includes('kajian')) {
    return `### 📊 Analisis & Rekomendasi Strategis — ${agent.name}

**Fokus Kajian:** ${cleanTask}

| Aspek | Evaluasi | Prioritas |
| :--- | :--- | :--- |
| **Efisiensi Alur** | Potensi optimalisasi proses hingga 30% | Tinggi |
| **Mitigasi Risiko** | Perlu validasi awal sebelum eksekusi penuh | Sedang |
| **Dampak Bisnis** | Mempercepat kualitas keputusan Owner | Tinggi |

**Kesimpulan:** Disarankan mengeksekusi fase uji coba terukur terlebih dahulu sebelum ekspansi penuh.${kbNote}`;
  }

  if (lower.includes('operasional') || lower.includes('ops')) {
    return `### ⚙️ Checklist Operasional & SOP — ${agent.name}

**Tugas:** ${cleanTask}

- [x] **Tahap 1:** Pemetaan PIC dan kebutuhan sumber daya.
- [ ] **Tahap 2:** Penetapan jadwal eksekusi & SLA antar divisi.
- [ ] **Tahap 3:** Eksekusi terpantau dan *quality check* akhir sebelum diserahkan ke Owner.${kbNote}`;
  }

  return `### ✅ Hasil Kerja — ${agent.name}

**Peran:** ${agent.role}  
**Instruksi:** ${cleanTask}

1. Tugas telah dianalisis sesuai konteks divisi **${agent.name}**.
2. Poin eksekusi dan rekomendasi tindak lanjut telah disiapkan secara terstruktur.
3. Siap ditinjau atau diteruskan ke tahap berikutnya.${kbNote}`;
}

export async function triggerWebhook(
  webhookUrl: string | undefined,
  payload: Record<string, unknown>
): Promise<void> {
  if (!webhookUrl || !webhookUrl.trim()) return;
  try {
    await fetch(webhookUrl.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    // Gracefully ignore webhook CORS/network errors
  }
}

export async function executeAgentTaskStream(
  agent: Agent,
  instruction: string,
  settings: APISettings,
  knowledgeDocs: KnowledgeDocument[],
  onChunk: (accumulated: string) => void,
  signal?: AbortSignal
): Promise<string> {
  if (isDemoMode(settings)) {
    const fullText = generateDemoResponse(agent, instruction, knowledgeDocs);
    if (isImageRequest(instruction)) {
      await sleep(700, signal);
      onChunk(fullText);
      return fullText;
    }
    const words = fullText.split(' ');
    let acc = '';
    for (let i = 0; i < words.length; i += 2) {
      await sleep(55 + Math.random() * 45, signal);
      acc += (i === 0 ? '' : ' ') + words.slice(i, i + 2).join(' ');
      onChunk(acc);
    }
    return fullText;
  }

  if (isImageRequest(instruction) && settings.provider === 'gemini' && settings.geminiApiKey.trim()) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/imagen-3.0-generate-002:predict?key=${encodeURIComponent(
        settings.geminiApiKey.trim()
      )}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal,
        body: JSON.stringify({
          instances: [{ prompt: instruction }],
          parameters: { sampleCount: 1 },
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const b64 = data?.predictions?.[0]?.bytesBase64Encoded;
        if (b64) {
          const out = `### 🎨 Gambar Dihasilkan (Imagen 3)\n\n**Prompt:** ${instruction}\n\n![${instruction.slice(0, 40)}](data:image/png;base64,${b64})`;
          onChunk(out);
          return out;
        }
      }
    } catch {
      // Fall back to SVG illustration below if Imagen is unavailable on the key
    }
    const fallbackUri = buildProceduralSvgImage(instruction, agent.color);
    const out = `### 🎨 Ilustrasi Visual — ${agent.name}\n\n**Prompt:** ${instruction}\n\n![${instruction.slice(0, 40)}](${fallbackUri})\n\n> *Catatan: Model Imagen tidak aktif di API Key ini, sehingga sistem membuat ilustrasi SVG otomatis yang bisa diunduh ke PNG/SVG.*`;
    onChunk(out);
    return out;
  }

  const kbContext = buildKnowledgeContext(agent, knowledgeDocs);
  const memoryBlock = agent.memorySummary
    ? `\n\nRingkasan Memori Percakapan Sebelumnya:\n${agent.memorySummary}`
    : '';
  const systemPrompt = `${agent.systemPrompt}${kbContext}${memoryBlock}\n\nKamu adalah AI Agent divisi "${agent.name}" (${agent.role}) di dalam Kantor Virtual AI. Jawab dalam Bahasa Indonesia yang rapi, profesional, dan gunakan format Markdown yang jelas.`;
  const historyContext = agent.chatHistory
    .slice(-4)
    .map((m) => `${m.role === 'user' ? 'Owner' : agent.name}: ${m.content}`)
    .join('\n\n');

  const userPrompt = historyContext
    ? `Konteks percakapan sebelumnya:\n${historyContext}\n\nInstruksi baru dari Owner:\n${instruction}`
    : instruction;

  if (settings.provider === 'gemini' && settings.geminiApiKey.trim()) {
    return streamGemini(systemPrompt, userPrompt, settings, onChunk, signal);
  }
  return streamOpenAICompatible(systemPrompt, userPrompt, settings, onChunk, signal);
}

export async function autoRouteInstruction(
  instruction: string,
  agents: Agent[],
  settings: APISettings
): Promise<Agent> {
  if (agents.length === 0) {
    throw new Error('Tidak ada divisi AI Agent yang tersedia.');
  }
  if (agents.length === 1) return agents[0];

  if (!isDemoMode(settings)) {
    try {
      const agentList = agents
        .map((a) => `- id: "${a.id}", nama: "${a.name}", peran: "${a.role}"`)
        .join('\n');
      const prompt = `Pilih SATU id agen yang paling tepat untuk mengerjakan instruksi berikut.\n\nDaftar Agen:\n${agentList}\n\nInstruksi User: "${instruction}"\n\nBalas HANYA dengan id agen yang paling cocok tanpa penjelasan tambahan.`;
      const result = await callLLMOnce(
        'Kamu adalah router tugas kantor virtual. Balas hanya dengan ID agen.',
        prompt,
        settings
      );
      const cleaned = result.trim().replace(/["'`]/g, '');
      const matched = agents.find((a) => a.id === cleaned || cleaned.includes(a.id));
      if (matched) return matched;
    } catch {
      // Fallback to keyword scoring
    }
  }

  const text = instruction.toLowerCase();
  const keywordGroups: Array<{ match: RegExp; targetKeywords: string[] }> = [
    {
      match: /(surat|dokumen|email|memo|notulen|proposal|kontrak|follow.?up|ringkas|admin)/i,
      targetKeywords: ['admin', 'dokumen'],
    },
    {
      match: /(riset|konten|ide|artikel|blog|caption|sosmed|script|brainstorm|copywriting|draft|gambar|ilustrasi|poster|logo|banner|desain|visual)/i,
      targetKeywords: ['riset', 'konten'],
    },
    {
      match: /(analisis|kajian|data|evaluasi|strategi|risiko|swot|audit|banding|rekomendasi)/i,
      targetKeywords: ['analisis', 'kajian'],
    },
    {
      match: /(sop|checklist|jadwal|operasional|koordinasi|proyek|timeline|alur|eksekusi)/i,
      targetKeywords: ['operasional', 'ops'],
    },
    {
      match: /(monitor|rekap|progres|bottleneck|kendala|laporan|status|pantau)/i,
      targetKeywords: ['monitoring', 'monitor'],
    },
  ];

  for (const group of keywordGroups) {
    if (group.match.test(text)) {
      const found = agents.find((a) =>
        group.targetKeywords.some(
          (kw) => a.name.toLowerCase().includes(kw) || a.role.toLowerCase().includes(kw)
        )
      );
      if (found) return found;
    }
  }

  return [...agents].sort((a, b) => a.taskQueue.length - b.taskQueue.length)[0];
}

export async function planProjectPipeline(
  goal: string,
  agents: Agent[],
  settings: APISettings
): Promise<Array<{ agentId: string; instruction: string }>> {
  if (agents.length === 0) {
    throw new Error('Tidak ada divisi AI Agent yang tersedia.');
  }

  if (!isDemoMode(settings)) {
    try {
      const agentList = agents
        .map((a) => `- id: "${a.id}", nama: "${a.name}", peran: "${a.role}"`)
        .join('\n');
      const prompt = `Pecah proyek berikut menjadi 2 sampai 4 langkah berurutan yang saling menyambung antar divisi.\n\nDaftar Divisi:\n${agentList}\n\nTujuan Proyek: "${goal}"\n\nBalas HANYA dalam format JSON array valid tanpa markdown fence:\n[{"agentId":"id-agen","instruction":"instruksi spesifik langkah ini"}]`;
      const raw = await callLLMOnce(
        'Kamu adalah Orchestrator Proyek AI. Balas hanya dengan JSON array valid.',
        prompt,
        settings
      );
      const match = raw.match(/\[[\s\S]*\]/);
      if (match) {
        const parsed = JSON.parse(match[0]) as Array<{ agentId?: string; instruction?: string }>;
        const valid = parsed
          .filter((s) => s.agentId && s.instruction)
          .map((s) => {
            const found = agents.find((a) => a.id === s.agentId) ?? agents[0];
            return { agentId: found.id, instruction: String(s.instruction) };
          });
        if (valid.length >= 2) return valid.slice(0, 5);
      }
    } catch {
      // Fallback to structured pipeline below
    }
  }

  // Demo Mode / Fallback Orchestration
  await sleep(700);
  const pick = (kw: string, fallbackIdx: number) =>
    agents.find((a) => a.name.toLowerCase().includes(kw)) ??
    agents[fallbackIdx % agents.length];

  const riset = pick('riset', 0);
  const kajian = pick('analisis', 1);
  const admin = pick('admin', 2);

  return [
    {
      agentId: riset.id,
      instruction: `Lakukan riset awal dan kumpulkan poin-poin penting untuk proyek: "${goal}"`,
    },
    {
      agentId: kajian.id,
      instruction: `Berdasarkan hasil riset sebelumnya, susun analisis strategis, evaluasi risiko, dan rekomendasi utama untuk: "${goal}"`,
    },
    {
      agentId: admin.id,
      instruction: `Rangkum seluruh hasil riset dan analisis menjadi laporan eksekutif final yang rapi untuk Owner terkait: "${goal}"`,
    },
  ];
}

export async function runMeetingAgentTurn(
  agent: Agent,
  topic: string,
  previousMessages: MeetingMessage[],
  settings: APISettings
): Promise<string> {
  if (isDemoMode(settings)) {
    await sleep(900 + Math.random() * 400);
    return `**Perspektif ${agent.name} (${agent.role}):**\n\nMenanggapi topik *"${topic}"*, dari sudut pandang **${agent.name}**, fokus utama kita adalah memastikan aspek *${agent.role.toLowerCase()}* berjalan selaras agar tim dapat mengeksekusi tanpa hambatan koordinasi.`;
  }

  const prevText =
    previousMessages.length > 0
      ? `\n\nPendapat peserta rapat sebelumnya:\n${previousMessages
          .map((m) => `- ${m.agentName}: ${m.content}`)
          .join('\n')}`
      : '';

  const systemPrompt = `${agent.systemPrompt}\n\nKamu sedang mengikuti rapat lintas divisi di Ruang Rapat Kantor Virtual. Berikan pendapat singkat, tajam, dan konstruktif (maksimal 2-3 paragraf atau poin ringkas) sesuai peranmu sebagai "${agent.name}" (${agent.role}) dalam Bahasa Indonesia.`;
  const userPrompt = `Topik Rapat: ${topic}${prevText}\n\nBerikan kontribusi pandangan dari divisimu.`;

  return callLLMOnce(systemPrompt, userPrompt, settings);
}

export async function summarizeMeeting(
  topic: string,
  messages: MeetingMessage[],
  settings: APISettings
): Promise<string> {
  if (isDemoMode(settings)) {
    await sleep(750);
    const participants = messages.map((m) => m.agentName).join(', ');
    return `### 📋 Ringkasan Keputusan Rapat

**Topik:** ${topic}  
**Peserta:** ${participants}

#### Kesepakatan Utama
1. Seluruh divisi peserta sepakat menyelaraskan prioritas eksekusi berdasarkan masukan masing-masing bidang.
2. Pembagian tanggung jawab dilakukan secara paralel dengan titik koordinasi di divisi Operasional dan pemantauan oleh Monitoring.
3. Evaluasi hasil awal dijadwalkan setelah fase eksekusi pertama selesai.`;
  }

  const transcript = messages
    .map((m) => `### ${m.agentName} (${m.agentRole})\n${m.content}`)
    .join('\n\n');

  return callLLMOnce(
    'Kamu adalah Notulis & Fasilitator Rapat Eksekutif. Buat ringkasan keputusan rapat dan action items dalam Bahasa Indonesia dengan format Markdown yang rapi.',
    `Topik Rapat: ${topic}\n\nTranskrip Diskusi:\n${transcript}\n\nBuatlah Ringkasan Keputusan Rapat & Action Items.`,
    settings
  );
}

export async function summarizeAgentMemory(
  agent: Agent,
  settings: APISettings
): Promise<string> {
  const historyText = agent.chatHistory
    .slice(0, -2)
    .map((m) => `${m.role === 'user' ? 'Owner' : agent.name}: ${m.content}`)
    .join('\n\n');

  if (!historyText.trim()) {
    return agent.memorySummary || 'Belum ada riwayat lama untuk diringkas.';
  }

  if (isDemoMode(settings)) {
    await sleep(600);
    const count = Math.max(1, agent.chatHistory.length - 2);
    return `${
      agent.memorySummary ? `${agent.memorySummary}\n` : ''
    }• Ringkasan ${count} pesan sebelumnya di divisi ${agent.name}: fokus pada eksekusi instruksi Owner dan penyusunan laporan/rekomendasi terkait.`;
  }

  const prompt = `Ringkas riwayat percakapan berikut menjadi maksimal 5 poin padat (bullet points) yang mempertahankan fakta, keputusan, dan konteks penting untuk menghemat token.\n\n${
    agent.memorySummary ? `Memori sebelumnya:\n${agent.memorySummary}\n\n` : ''
  }Percakapan baru untuk digabungkan:\n${historyText}`;

  return callLLMOnce(
    'Kamu adalah sistem kompresi memori AI. Buat ringkasan padat dalam Bahasa Indonesia.',
    prompt,
    settings
  );
}

export async function executeCustomTool(
  tool: CustomTool,
  agent: Agent,
  lastOutput: string
): Promise<{ ok: boolean; status: number; responseText: string }> {
  let headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (tool.headersJson.trim()) {
    try {
      headers = { ...headers, ...JSON.parse(tool.headersJson) };
    } catch {
      // Keep default headers if user JSON is invalid
    }
  }

  const bodyText = (tool.payloadTemplate || '{"agent":"{{agentName}}","output":"{{output}}"}')
    .replace(/\{\{agentName\}\}/g, agent.name.replace(/"/g, '\\"'))
    .replace(/\{\{instruction\}\}/g, (agent.lastInstruction || '').replace(/"/g, '\\"'))
    .replace(/\{\{output\}\}/g, lastOutput.slice(0, 2000).replace(/"/g, '\\"').replace(/\n/g, '\\n'));

  const response = await fetch(tool.url.trim(), {
    method: tool.method,
    headers,
    body: tool.method === 'POST' ? bodyText : undefined,
  });

  const text = await response.text().catch(() => '');
  return {
    ok: response.ok,
    status: response.status,
    responseText: text || `(Status ${response.status} — tidak ada body respons)`,
  };
}
