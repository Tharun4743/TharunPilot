import { spawn, ChildProcess } from 'child_process';

export interface ManagedTask {
  id: string;
  command: string;
  cwd: string;
  status: 'running' | 'exited';
  exitCode: number | null;
  output: string;
  process: ChildProcess;
}

const tasks = new Map<string, ManagedTask>();
let counter = 1;

export function startCommand(command: string, cwd: string, isDaemon = false): Promise<ManagedTask> {
  const id = `task-${counter++}`;
  const child = spawn(command, { cwd, shell: true });
  const task: ManagedTask = {
    id,
    command,
    cwd,
    status: 'running',
    exitCode: null,
    output: '',
    process: child
  };
  tasks.set(id, task);

  const append = (chunk: Buffer) => {
    task.output = (task.output + chunk.toString('utf8')).slice(-50000);
  };
  child.stdout?.on('data', append);
  child.stderr?.on('data', append);
  child.on('close', (code) => {
    task.status = 'exited';
    task.exitCode = code ?? 0;
  });

  return new Promise((resolve) => {
    const waitMs = isDaemon ? 1500 : 15000;
    const timer = setTimeout(() => resolve(task), waitMs);
    child.on('close', () => {
      clearTimeout(timer);
      resolve(task);
    });
  });
}

export function listTasks() {
  return Array.from(tasks.values()).map((t) => ({
    id: t.id,
    command: t.command,
    status: t.status,
    exitCode: t.exitCode
  }));
}

export function getTaskStatus(id: string) {
  const t = tasks.get(id);
  if (!t) return null;
  return { id: t.id, command: t.command, status: t.status, exitCode: t.exitCode, output: t.output.slice(-4000) };
}

export function sendTaskInput(id: string, input: string): boolean {
  const t = tasks.get(id);
  if (!t || t.status !== 'running' || !t.process.stdin) return false;
  t.process.stdin.write(input + '\n');
  return true;
}

export function killTask(id: string): boolean {
  const t = tasks.get(id);
  if (!t) return false;
  t.process.kill();
  t.status = 'exited';
  return true;
}
