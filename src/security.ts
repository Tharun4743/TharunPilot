import * as fs from 'fs';
import * as path from 'path';

export interface AuditEntry {
  timestamp: string;
  tool: string;
  args: Record<string, any>;
}

const auditLog: AuditEntry[] = [];
let sessionTokens = 0;

export function redactSecrets(text: string): string {
  return text
    .replace(/nvapi-[A-Za-z0-9_-]{20,}/g, '[REDACTED_NVAPI_KEY]')
    .replace(/sk-[A-Za-z0-9_-]{20,}/g, '[REDACTED_API_KEY]')
    .replace(/ghp_[A-Za-z0-9]{20,}/g, '[REDACTED_GITHUB_TOKEN]');
}

export function isIgnored(workspaceRoot: string, relPath: string): boolean {
  const ignoreFile = path.join(workspaceRoot, '.tkagentignore');
  if (!fs.existsSync(ignoreFile)) return false;
  const patterns = fs.readFileSync(ignoreFile, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  return patterns.some((p) => relPath.includes(p.replace(/\*+/g, '')));
}

export function recordAudit(tool: string, args: Record<string, any>) {
  auditLog.push({ timestamp: new Date().toISOString(), tool, args });
  if (auditLog.length > 200) auditLog.shift();
}

export function getAuditLog(): AuditEntry[] {
  return [...auditLog];
}

export function trackTokens(chars: number) {
  sessionTokens += Math.ceil(chars / 4);
}

export function getSessionTokens(): number {
  return sessionTokens;
}
