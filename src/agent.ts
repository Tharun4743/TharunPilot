import * as fs from 'fs';
import * as path from 'path';
import { exec } from 'child_process';
import { AntigravitySkill } from './skillsLoader';
import { startCommand, listTasks, getTaskStatus, sendTaskInput, killTask } from './terminalManager';

const NVIDIA_BASE_URL = 'https://integrate.api.nvidia.com/v1';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: any[];
  tool_call_id?: string;
}

export interface ToolLog {
  tool: string;
  args: Record<string, any>;
  result: string;
}

export const lastSnapshots = new Map<string, string | null>();

const TOOLS = [
  {
    type: 'function',
    function: {
      name: 'delete_file',
      description: 'Delete a file in the workspace.',
      parameters: {
        type: 'object',
        properties: { path: { type: 'string' } },
        required: ['path']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'list_files',
      description: 'List files and folders in the workspace.',
      parameters: {
        type: 'object',
        properties: { dir: { type: 'string', description: 'Optional relative subfolder' } }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'read_file',
      description: 'Read a file from the workspace.',
      parameters: {
        type: 'object',
        properties: { path: { type: 'string', description: 'Relative path from workspace root' } },
        required: ['path']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'write_file',
      description: 'Create or overwrite a file in the workspace.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string' },
          content: { type: 'string' }
        },
        required: ['path', 'content']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'edit_file',
      description: 'Replace an exact target string with replacement text in a workspace file.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string' },
          target: { type: 'string' },
          replacement: { type: 'string' }
        },
        required: ['path', 'target', 'replacement']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'find_by_name',
      description: 'Find files in the workspace matching a filename substring or extension.',
      parameters: {
        type: 'object',
        properties: {
          pattern: { type: 'string', description: 'Filename substring or extension (e.g. .ts, package.json)' }
        },
        required: ['pattern']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'grep_search',
      description: 'Search for a text pattern across workspace files.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Text or regex pattern to search for' }
        },
        required: ['query']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'run_command',
      description: 'Run a shell command in the workspace root. Set isDaemon=true for long-running dev servers.',
      parameters: {
        type: 'object',
        properties: {
          command: { type: 'string' },
          isDaemon: { type: 'boolean', description: 'Run in background as a daemon' }
        },
        required: ['command']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'manage_task',
      description: 'Manage background tasks: list, status, send_input, or kill.',
      parameters: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ['list', 'status', 'send_input', 'kill'] },
          taskId: { type: 'string' },
          input: { type: 'string' }
        },
        required: ['action']
      }
    }
  }
];

function safePath(workspaceRoot: string, relPath: string): string {
  const resolved = path.resolve(workspaceRoot, relPath || '');
  if (!resolved.startsWith(path.resolve(workspaceRoot))) {
    throw new Error('Access denied: path outside workspace');
  }
  return resolved;
}

function runShell(cmd: string, cwd: string): Promise<string> {
  return new Promise((resolve) => {
    exec(cmd, { cwd, timeout: 30000, maxBuffer: 1024 * 1024 }, (err, stdout, stderr) => {
      resolve(JSON.stringify({
        exitCode: err ? (err.code || 1) : 0,
        stdout: stdout || '',
        stderr: stderr || (err && !stderr ? err.message : '')
      }));
    });
  });
}

async function executeTool(name: string, args: any, workspaceRoot: string): Promise<string> {
  try {
    if (name === 'delete_file') {
      const target = safePath(workspaceRoot, args.path);
      if (fs.existsSync(target) && !lastSnapshots.has(target)) {
        lastSnapshots.set(target, fs.readFileSync(target, 'utf8'));
      }
      fs.rmSync(target, { force: true });
      return `Deleted ${args.path}`;
    }
    if (name === 'list_files') {
      const target = safePath(workspaceRoot, args.dir || '');
      const entries = fs.readdirSync(target, { withFileTypes: true })
        .filter((e) => e.name !== 'node_modules' && e.name !== '.git')
        .map((e) => (e.isDirectory() ? `${e.name}/` : e.name));
      return JSON.stringify(entries);
    }
    if (name === 'read_file') {
      if (/\.(env|pem|key|pfx|p12)$/i.test(args.path || '') || /(^|[\\/])\.env/i.test(args.path || '')) {
        return `Blocked: ${args.path} may contain secrets and cannot be sent to external APIs.`;
      }
      return fs.readFileSync(safePath(workspaceRoot, args.path), 'utf8');
    }
    if (name === 'write_file') {
      const target = safePath(workspaceRoot, args.path);
      if (!lastSnapshots.has(target)) {
        lastSnapshots.set(target, fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : null);
      }
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, args.content ?? '', 'utf8');
      return `Wrote ${args.path}`;
    }
    if (name === 'edit_file') {
      const target = safePath(workspaceRoot, args.path);
      const current = fs.readFileSync(target, 'utf8');
      if (!current.includes(args.target)) return `Target not found in ${args.path}`;
      if (!lastSnapshots.has(target)) {
        lastSnapshots.set(target, current);
      }
      fs.writeFileSync(target, current.replace(args.target, args.replacement), 'utf8');
      return `Edited ${args.path}`;
    }
    if (name === 'find_by_name') {
      const results: string[] = [];
      const q = String(args.pattern || '').toLowerCase();
      function walk(dir: string, rel = '') {
        if (results.length >= 100) return;
        for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
          if (e.name === 'node_modules' || e.name === '.git') continue;
          const p = rel ? `${rel}/${e.name}` : e.name;
          if (e.isDirectory()) walk(path.join(dir, e.name), p);
          else if (e.name.toLowerCase().includes(q)) results.push(p);
        }
      }
      walk(workspaceRoot);
      return JSON.stringify(results);
    }
    if (name === 'grep_search') {
      const cmd = process.platform === 'win32'
        ? `findstr /s /i /n /c:"${String(args.query || '').replace(/"/g, '')}" *.*`
        : `grep -rnI --exclude-dir=node_modules --exclude-dir=.git "${String(args.query || '').replace(/"/g, '')}" .`;
      return await runShell(cmd, workspaceRoot);
    }
    if (name === 'run_command') {
      const blocked = /\b(rm\s+-rf\s+[\/\\]|format\s+[a-z]:|del\s+\/s\s+\/q\s+[a-z]:\\)\b/i;
      if (blocked.test(args.command || '')) {
        return 'Blocked: potentially destructive command.';
      }
      const task = await startCommand(args.command, workspaceRoot, Boolean(args.isDaemon));
      return JSON.stringify({ taskId: task.id, status: task.status, exitCode: task.exitCode, output: task.output.slice(-4000) });
    }
    if (name === 'manage_task') {
      if (args.action === 'list') return JSON.stringify(listTasks());
      if (args.action === 'status') return JSON.stringify(getTaskStatus(args.taskId));
      if (args.action === 'send_input') return sendTaskInput(args.taskId, args.input || '') ? 'Sent input' : 'Failed';
      if (args.action === 'kill') return killTask(args.taskId) ? 'Killed task' : 'Task not found';
      return 'Unknown action';
    }
    return `Unknown tool: ${name}`;
  } catch (err: any) {
    return `Error: ${err.message}`;
  }
}

export async function fetchNvidiaModels(apiKey: string): Promise<string[]> {
  const res = await fetch(`${NVIDIA_BASE_URL}/models`, {
    headers: { Authorization: `Bearer ${apiKey}` }
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data: any = await res.json();
  const excluded = /embed|nvclip|guard|detector|gliner|translate|calibration|decider|decision/i;
  const preferred = [
    'qwen/qwen4-35b-a3b',
    'nvidia/nemotron-3.5-lightning-30b-a3b',
    'nvidia/nemotron-3-ultra-550b-a55b',
    'moonshotai/kimi-k3.1-pro'
  ];
  const ids: string[] = (data.data || [])
    .map((m: any) => m.id as string)
    .filter((id: string) => !excluded.test(id))
    .sort();
  return [
    ...preferred.filter((p) => ids.includes(p)),
    ...ids.filter((id) => !preferred.includes(id))
  ];
}

export async function runAgentTurn(params: {
  apiKey: string;
  model: string;
  workspaceRoot?: string;
  activeFile?: string;
  activeSkills: AntigravitySkill[];
  messages: ChatMessage[];
  temperature?: number;
  signal?: AbortSignal;
  confirmTool?: (name: string, args: Record<string, any>) => Promise<boolean>;
  onToken?: (chunk: string) => void;
  onToolCall?: (log: ToolLog) => void;
}): Promise<{ reply: string; toolLogs: ToolLog[] }> {
  const skillsSection = params.activeSkills.length > 0
    ? `\n\n# Active Antigravity Skills\n${params.activeSkills.map((s) => `## Skill: ${s.name}\n${s.content}`).join('\n\n')}`
    : '';

  let projectRules = '';
  if (params.workspaceRoot) {
    for (const ruleFile of ['.tkagentrules', '.cursorrules']) {
      const rulePath = path.join(params.workspaceRoot, ruleFile);
      if (fs.existsSync(rulePath)) {
        try {
          projectRules = `\n\n# Project Rules (${ruleFile})\n${fs.readFileSync(rulePath, 'utf8').slice(0, 4000)}`;
          break;
        } catch {}
      }
    }
  }

  const workspaceInfo = params.workspaceRoot
    ? `Workspace root: ${params.workspaceRoot}\nUse your tools (list_files, read_file, write_file, edit_file, run_command) to inspect and modify the workspace directly.`
    : `No workspace folder is currently open. Answer questions directly without calling workspace file/command tools.`;

  const systemPrompt = `You are an expert AI coding agent inside VS Code / Antigravity, powered by NVIDIA NIM.
${workspaceInfo}
${params.activeFile ? `Currently open file: ${params.activeFile}` : ''}${projectRules}${skillsSection}`;

  const convo: ChatMessage[] = [{ role: 'system', content: systemPrompt }, ...params.messages];
  const toolLogs: ToolLog[] = [];

  const fallbackModels = [
    params.model,
    'qwen/qwen4-35b-a3b',
    'nvidia/nemotron-3.5-lightning-30b-a3b',
    'z-ai/glm-5.3-flash',
    'minimaxai/minimax-m3.1-flash'
  ].filter((v, i, a) => a.indexOf(v) === i);

  for (let step = 0; step < 10; step++) {
    let response: Response | null = null;
    let lastErr: any = null;
    for (const candidateModel of fallbackModels) {
      response = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          response = await fetch(`${NVIDIA_BASE_URL}/chat/completions`, {
            method: 'POST',
            signal: params.signal,
            headers: {
              'Authorization': `Bearer ${params.apiKey}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              model: candidateModel,
              messages: convo,
              ...(params.workspaceRoot ? { tools: TOOLS } : {}),
              temperature: params.temperature ?? 0.2,
              max_tokens: 4096,
              stream: !params.workspaceRoot && Boolean(params.onToken)
            })
          });
          if (response.status !== 429 && response.status !== 503) break;
        } catch (err: any) {
          if (err.name === 'AbortError') throw err;
          lastErr = err;
        }
        await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
      }
      if (response && response.ok) break;
      if (response && response.status !== 503 && response.status !== 429) break;
    }

    if (!response) {
      throw new Error(`Network error: ${lastErr?.cause?.message || lastErr?.message || 'fetch failed'}`);
    }
    if (!response.ok) {
      throw new Error(`NVIDIA API ${response.status}: ${await response.text()}`);
    }

    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('text/event-stream') && response.body && params.onToken) {
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let fullText = '';
      let buffer = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:') || trimmed === 'data: [DONE]') continue;
          try {
            const json = JSON.parse(trimmed.slice(5).trim());
            const delta = json.choices?.[0]?.delta?.content;
            if (delta) {
              fullText += delta;
              params.onToken(delta);
            }
          } catch {}
        }
      }
      return { reply: fullText, toolLogs };
    }

    const data: any = await response.json();
    const msg = data.choices?.[0]?.message;
    if (!msg) throw new Error('Empty response from NVIDIA API');

    convo.push(msg);

    if (!msg.tool_calls || msg.tool_calls.length === 0) {
      return { reply: msg.content || '', toolLogs };
    }

    for (const tc of msg.tool_calls) {
      const fnName = tc.function.name;
      let fnArgs: Record<string, any> = {};
      try {
        fnArgs = JSON.parse(tc.function.arguments || '{}');
      } catch { }

      const isMutating = fnName === 'write_file' || fnName === 'edit_file' || fnName === 'delete_file' || fnName === 'run_command';
      let result: string;
      if (isMutating && params.confirmTool && !(await params.confirmTool(fnName, fnArgs))) {
        result = `User denied ${fnName}.`;
      } else {
        result = await executeTool(fnName, fnArgs, params.workspaceRoot || '');
      }
      const log: ToolLog = { tool: fnName, args: fnArgs, result: result.slice(0, 400) };
      toolLogs.push(log);
      params.onToolCall?.(log);

      convo.push({
        role: 'tool',
        tool_call_id: tc.id,
        content: result
      });
    }
  }

  return { reply: 'Reached maximum tool-calling steps.', toolLogs };
}
