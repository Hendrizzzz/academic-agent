import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { processAlive, registerOwnedProcess, terminateOwnedTree } from '../workers/process-tree.ts';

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
  for (const key of [String.raw`HKLM\SOFTWARE\LibreOffice\UNO\InstallPath`, String.raw`HKLM\SOFTWARE\WOW6432Node\LibreOffice\UNO\InstallPath`]) {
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

// Bounded parallelism: concurrent headless runs are allowed only with distinct profiles,
// never more than MAX_PARALLEL per process and never more than MAX_MACHINE_SLOTS across every
// process on the machine (the engine, a second app instance, test runners). Machine slots are
// atomic directories owned by a PID; a slot whose owner died is reclaimed.
const MAX_PARALLEL = 2;
const MAX_MACHINE_SLOTS = 2;
let active = 0;
const waiting: (() => void)[] = [];


async function acquireMachineSlot(maxWaitMs: number, directory: string): Promise<() => void> {
  mkdirSync(directory, { recursive: true });
  const deadline = Date.now() + maxWaitMs;
  for (;;) {
    for (let index = 0; index < MAX_MACHINE_SLOTS; index++) {
      const slot = join(directory, `slot-${index}`);
      try {
        mkdirSync(slot);
        writeFileSync(join(slot, 'owner'), String(process.pid));
        return () => rmSync(slot, { recursive: true, force: true });
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
        let owner = NaN;
        try {
          owner = Number(readFileSync(join(slot, 'owner'), 'utf8'));
        } catch {
          // The owner file may not exist yet; only a slot older than a few seconds is treated as abandoned.
          try {
            if (Date.now() - statSync(slot).mtimeMs > 5000) owner = 0;
          } catch {
            continue;
          }
        }
        if (owner === 0 || (Number.isSafeInteger(owner) && owner > 4 && owner !== process.pid && !processAlive(owner)))
          rmSync(slot, { recursive: true, force: true });
      }
    }
    if (Date.now() > deadline) throw new Error('RENDER_BUSY');
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
}

async function slot<T>(work: () => Promise<T>, maxWaitMs: number, directory: string): Promise<T> {
  if (active >= MAX_PARALLEL) await new Promise<void>((resolve) => waiting.push(resolve));
  active++;
  let release: (() => void) | undefined;
  try {
    release = await acquireMachineSlot(maxWaitMs, directory);
    return await work();
  } finally {
    release?.();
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
  // How long to wait for a machine-wide render slot before RENDER_BUSY.
  queueTimeoutMs?: number;
  // Machine-wide slot directory; tests pass an isolated one.
  slotDirectory?: string;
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
      // LibreOffice may set up a fresh settings folder, exit (code 81 asks for a restart) and convert
      // nothing; one more run with the same folder then converts. Timeouts are never retried.
      for (let launch = 1; ; launch++) {
        try {
          await convertOnce();
          break;
        } catch (error) {
          if (launch >= 2 || (error as Error).message !== 'RENDER_FAILED') throw error;
        }
      }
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
    function convertOnce() {
      return new Promise<void>((resolve, reject) => {
        const child = spawn(renderer.path, renderArguments(profileUrl, out, source), {
          stdio: 'ignore',
          windowsHide: true,
        });
        let settled = false;
        let timer: NodeJS.Timeout | undefined;
        const finish = (error?: Error) => {
          if (settled) return;
          settled = true;
          if (timer) clearTimeout(timer);
          error ? reject(error) : resolve();
        };
        // The error listener exists before anything else can throw, so a failed spawn
        // (missing or non-executable renderer) is a RENDER_FAILED, not an uncaught event.
        child.once('error', () => finish(new Error('RENDER_FAILED')));
        child.once('close', (code) => finish(code === 0 ? undefined : new Error('RENDER_FAILED')));
        if (child.pid === undefined) return finish(new Error('RENDER_FAILED'));
        registerOwnedProcess(child);
        timer = setTimeout(() => {
          try {
            terminateOwnedTree(child.pid as number, systemRoot());
          } catch {
            // survivors are reported below through the close/timeout outcome
          }
          finish(new Error('RENDER_TIMEOUT'));
        }, timeoutMs);
      });
    }
  },input.queueTimeoutMs ?? 10 * 60 * 1000, input.slotDirectory ?? join(tmpdir(), 'academic-agent-render-slots'));
}
