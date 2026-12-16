import { spawn, ChildProcess } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

export interface McpTool {
  server: string;
  name: string;
  description: string;
  inputSchema: any;
}

export class McpClientManager {
  private servers = new Map<string, ChildProcess>();
  private nextId = 1;

  loadConfig(workspaceRoot?: string): Record<string, { command: string; args?: string[]; env?: Record<string, string> }> {
    const candidates = [
      workspaceRoot ? path.join(workspaceRoot, '.vscode', 'mcp.json') : '',
      path.join(os.homedir(), '.tkagent', 'mcp.json')
    ].filter(Boolean);

    for (const file of candidates) {
      if (fs.existsSync(file)) {
        try {
          const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
          return parsed.mcpServers || {};
        } catch {}
      }
    }
    return {};
  }

  async callStdio(serverName: string, config: { command: string; args?: string[]; env?: Record<string, string> }, method: string, params: any = {}): Promise<any> {
    let proc = this.servers.get(serverName);
    if (!proc) {
      proc = spawn(config.command, config.args || [], { env: { ...process.env, ...(config.env || {}) } });
      this.servers.set(serverName, proc);
    }
    const id = this.nextId++;
    const payload = JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n';
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`MCP ${serverName} timeout`)), 10000);
      const onData = (chunk: Buffer) => {
        for (const line of chunk.toString('utf8').split('\n')) {
          if (!line.trim()) continue;
          try {
            const msg = JSON.parse(line);
            if (msg.id === id) {
              clearTimeout(timer);
              proc?.stdout?.off('data', onData);
              if (msg.error) reject(new Error(msg.error.message));
              else resolve(msg.result);
            }
          } catch {}
        }
      };
      proc!.stdout?.on('data', onData);
      proc!.stdin?.write(payload);
    });
  }

  dispose() {
    for (const p of this.servers.values()) p.kill();
    this.servers.clear();
  }
}
