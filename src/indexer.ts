import * as fs from 'fs';
import * as path from 'path';

const NVIDIA_BASE_URL = 'https://integrate.api.nvidia.com/v1';

export interface CodeChunk {
  file: string;
  startLine: number;
  text: string;
  embedding?: number[];
}

function cosineSim(a: number[], b: number[]): number {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) || 1);
}

export async function embedText(apiKey: string, input: string): Promise<number[]> {
  const res = await fetch(`${NVIDIA_BASE_URL}/embeddings`, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'nvidia/nemotron-3.5-embed-8b', input: input.slice(0, 2000), input_type: 'query' })
  });
  if (!res.ok) throw new Error(`Embedding error ${res.status}`);
  const data: any = await res.json();
  return data.data?.[0]?.embedding || [];
}

export function chunkWorkspace(workspaceRoot: string, maxFiles = 60): CodeChunk[] {
  const chunks: CodeChunk[] = [];
  let fileCount = 0;

  function walk(dir: string, rel = '') {
    if (fileCount >= maxFiles) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (['node_modules', '.git', 'out', 'dist'].includes(e.name)) continue;
      const p = rel ? `${rel}/${e.name}` : e.name;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full, p);
      else if (/\.(ts|js|py|tsx|jsx|md|json|html|css)$/i.test(e.name)) {
        fileCount++;
        const lines = fs.readFileSync(full, 'utf8').split('\n');
        for (let i = 0; i < lines.length; i += 60) {
          chunks.push({ file: p, startLine: i + 1, text: lines.slice(i, i + 60).join('\n') });
        }
      }
    }
  }
  walk(workspaceRoot);
  return chunks;
}

export async function semanticSearch(apiKey: string, workspaceRoot: string, query: string, topK = 5): Promise<CodeChunk[]> {
  const qVec = await embedText(apiKey, query);
  const chunks = chunkWorkspace(workspaceRoot, 30).slice(0, 30);
  const scored: { chunk: CodeChunk; score: number }[] = [];
  for (const c of chunks) {
    try {
      const vec = await embedText(apiKey, c.text);
      scored.push({ chunk: c, score: cosineSim(qVec, vec) });
    } catch {}
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, topK).map((s) => s.chunk);
}
