import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { registerOwnedProcess, terminateOwnedTree } from '../workers/opencode/process-tree.ts';

// LibreOffice headless rendering. Every render owns a unique UserInstallation profile
// and work directory, runs under a deadline, and the whole process tree is killed on
// timeout. No Office automation, no PATH lookup, no macros: only a discovered, absolute
// soffice.exe is ever launched.

export interface Renderer {
  readonly path: string;
  readonly version: string;
}

export interface RenderResult {
  readonly pdf: Buffer;
  readonly pdfHash: string;
  readonly renderer: Renderer;
  readonly profileUrl: string;
  readonly runDirectory: string;
  readonly durationMs: number;
}

function systemRoot(): string {
  const root = process.env.SystemRoot ?? process.env.SYSTEMROOT;
  if (!root) throw new Error('RENDERER_UNAVAILABLE');
  return root;
}

function registryInstallPath(): string | undefined {
  const reg = join(systemRoot(), 'System32', 'reg.exe');
  for (const key of ['HKLM\SOFTWARE\LibreOffice\UNO\InstallPath', 'HKLM\SOFTWARE\WOW6432Node\LibreOffice\UNO\InstallPath']) {
    const result = spawnSync(reg, ['query', key, '/ve'], { encoding: 'utf8', windowsHide: true, timeout: 10000 });
    const match = result.status === 0 ? /REG_SZ\s+(.+)\s*$/m.exec(result.stdout) : null;
    if (match) return join(match[1].trim(), 'soffice.exe');
  }
  return undefined;
}

export function rendererCandidates(configuredPath?: string): string[] {
  const roots = [process.env.ProgramFiles, process.env.ProgramW6432, process.env['ProgramFiles(x86)']].filter(
    (value): value is string => Boolean(value),
  );
  let registry: string | undefined;
  try {
    registry = registryInstallPath();
  } catch {
    registry = undefined;
  }
  return [
    ...(configuredPath ? [configuredPath] : []),
    ...(registry ? [registry] : []),
    ...roots.map((root) => join(root, 'LibreOffice', 'program', 'soffice.exe')),
  ].filter((path, index, all) => all.indexOf(path) === index);
}

const versions = new Map<string, string>();

// `soffice.com --version` exits immediately; `soffice.exe --version` can leave
// soffice.bin running, so the .com launcher is the only one used for probing.
export function discoverRenderer(configuredPath?: string, candidates: string[] = rendererCandidates(configuredPath)): Renderer {
  for (const path of candidates) {
    if (!/soffice\.exe$/i.test(path) || !existsSync(path)) continue;
    let version = versions.get(path);
    if (!version) {
      const probe = join(path, '..', 'soffice.com');
      const result = spawnSync(existsSync(probe) ? probe : path, ['--version'], {
        encoding: 'utf8',
        windowsHide: true,
        timeout: 30000,
        maxBuffer: 65536,
      });
      const match = result.status === 0 ? /LibreOffice\s+(\d+(?:\.\d+)+)/.exec(result.stdout) : null;
      if (!match) continue;
      version = match[1];
      versions.set(path, version);
    }
    return Object.freeze({ path, version });
  }
  throw new Error('RENDERER_UNAVAILABLE');
}

// Bounded parallelism: concurrent headless runs are allowed only with distinct
// profiles, and never more than this many at once.
const MAX_PARALLEL = 2;
let active = 0;
const waiting: (() => void)[] = [];
async function slot<T>(work: () => Promise<T>): Promise<T> {
  if (active >= MAX_PARALLEL) await new Promise<void>((resolve) => waiting.push(resolve));
  active++;
  try {
    return await work();
  } finally {
    active--;
    waiting.shift()?.();
  }
}

export function renderArguments(profileUrl: string, outDirectory: string, inputPath: string): string[] {
  return [
    `-env:UserInstallation=${profileUrl}`,
    '--headless',
    '--norestore',
    '--nolockcheck',
    '--nodefault',
    '--nologo',
    '--convert-to',
    'pdf',
    '--outdir',
    outDirectory,
    inputPath,
  ];
}

function removeTree(path: string) {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      rmSync(path, { recursive: true, force: true });
      return;
    } catch {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 200);
    }
  }
}

export async function renderDocxToPdf(input: {
  docx: Buffer;
  workDirectory: string;
  renderer?: Renderer;
  timeoutMs?: number;
}): Promise<RenderResult> {
  const renderer = input.renderer ?? discoverRenderer();
  const timeoutMs = input.timeoutMs ?? 120_000;
  const run = join(input.workDirectory, `render-${randomUUID()}`);
  const profile = join(run, 'profile');
  const out = join(run, 'out');
  const source = join(run, 'candidate.docx');
  mkdirSync(profile, { recursive: true });
  mkdirSync(out);
  writeFileSync(source, input.docx, { flag: 'wx' });
  const profileUrl = pathToFileURL(profile).href;
  return slot(async () => {
    const started = Date.now();
    try {
      await new Promise<void>((resolve, reject) => {
        const child = spawn(renderer.path, renderArguments(profileUrl, out, source), {
          stdio: 'ignore',
          windowsHide: true,
        });
        registerOwnedProcess(child);
        let settled = false;
        const finish = (error?: Error) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          error ? reject(error) : resolve();
        };
        const timer = setTimeout(() => {
          try {
            terminateOwnedTree(child.pid as number, systemRoot());
          } catch {
            // survivors are reported below through the close/timeout outcome
          }
          finish(new Error('RENDER_TIMEOUT'));
        }, timeoutMs);
        child.once('error', () => finish(new Error('RENDER_FAILED')));
        child.once('close', (code) => finish(code === 0 ? undefined : new Error('RENDER_FAILED')));
      });
      const produced = readdirSync(out).filter((name) => name.toLowerCase().endsWith('.pdf'));
      if (produced.length !== 1 || statSync(join(out, produced[0])).size === 0) throw new Error('RENDER_NO_OUTPUT');
      const pdf = readFileSync(join(out, produced[0]));
      return Object.freeze({
        pdf,
        pdfHash: createHash('sha256').update(pdf).digest('hex'),
        renderer,
        profileUrl,
        runDirectory: run,
        durationMs: Date.now() - started,
      });
    } finally {
      removeTree(profile);
    }
  });
}
