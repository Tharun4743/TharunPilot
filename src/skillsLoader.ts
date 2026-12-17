import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

export interface AntigravitySkill {
  name: string;
  description: string;
  path: string;
  content: string;
}

function expandHome(p: string): string {
  if (p.startsWith('~/') || p.startsWith('~\\')) {
    return path.join(os.homedir(), p.slice(2));
  }
  return p;
}

function parseFrontmatter(raw: string): { name?: string; description?: string; body: string } {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) return { body: raw };

  const meta: Record<string, string> = {};
  for (const line of match[1].split(/\r?\n/)) {
    const idx = line.indexOf(':');
    if (idx > 0) {
      const key = line.slice(0, idx).trim();
      const val = line.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
      meta[key] = val;
    }
  }
  return { name: meta.name, description: meta.description, body: match[2] };
}

export function loadAntigravitySkills(extraPaths: string[] = []): AntigravitySkill[] {
  const home = os.homedir();
  const roots = new Set<string>([
    path.join(__dirname, '..', 'skills'),
    path.join(home, '.gemini', 'config', 'skills'),
    path.join(home, '.agents', 'skills'),
    path.join(home, '.gemini', 'antigravity', 'builtin', 'skills'),
    ...extraPaths.map(expandHome)
  ]);

  // Also scan plugin skills: ~/.gemini/config/plugins/<plugin>/skills
  const pluginsDir = path.join(home, '.gemini', 'config', 'plugins');
  if (fs.existsSync(pluginsDir)) {
    for (const entry of fs.readdirSync(pluginsDir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        const pSkills = path.join(pluginsDir, entry.name, 'skills');
        if (fs.existsSync(pSkills)) roots.add(pSkills);
      }
    }
  }

  const skills = new Map<string, AntigravitySkill>();

  for (const root of roots) {
    if (!fs.existsSync(root)) continue;
    for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const skillFile = path.join(root, entry.name, 'SKILL.md');
      if (!fs.existsSync(skillFile)) continue;

      try {
        const raw = fs.readFileSync(skillFile, 'utf8');
        const parsed = parseFrontmatter(raw);
        const name = parsed.name || entry.name;
        if (!skills.has(name)) {
          skills.set(name, {
            name,
            description: parsed.description || '',
            path: skillFile,
            content: parsed.body.trim()
          });
        }
      } catch {
        // Skip unreadable skill files
      }
    }
  }

  return Array.from(skills.values()).sort((a, b) => a.name.localeCompare(b.name));
}
