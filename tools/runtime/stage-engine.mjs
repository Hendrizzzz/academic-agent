import { copyFileSync, cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Development staging only. Production provenance/license validation is an M4 gate.
if (process.platform !== 'win32' || process.versions.node !== '24.19.0') throw new Error('STAGING_REQUIRES_WINDOWS_NODE_24_19_0');
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = resolve(root, 'dist/engine');
// Validate every existing output component before recursive removal or copying.
for (const path of [join(root, 'dist'), output]) {
  if (existsSync(path) && (lstatSync(path).isSymbolicLink() || !lstatSync(path).isDirectory())) throw new Error('UNSAFE_STAGING_PATH');
}
if (output !== join(root, 'dist', 'engine')) throw new Error('UNSAFE_STAGING_PATH');
rmSync(output, { recursive: true, force: true });
// The whole engine source (it now runs work itself), the shared contracts, and the production
// libraries the engine imports with everything they depend on. No developer tooling is copied.
const ENGINE_LIBRARIES = ['docx', 'pdfjs-dist', '@napi-rs/canvas'];
for (const folder of ['apps/agent/src', 'packages/contracts/src', 'packages/contracts/schemas']) {
  for (const entry of readdirSync(join(root, folder), { recursive: true, withFileTypes: true })) {
    if (entry.isSymbolicLink()) throw new Error('UNSAFE_STAGING_PATH');
    if (!entry.isFile() || !/\.(ts|sql|json)$/.test(entry.name)) continue;
    const relative = join(entry.parentPath, entry.name).slice(join(root, folder).length + 1);
    const destination = join(output, folder, relative);
    mkdirSync(dirname(destination), { recursive: true });
    copyFileSync(join(root, folder, relative), destination);
  }
}
const staged = new Set();
const stageLibrary = (name) => {
  if (staged.has(name) || name.startsWith('@types/')) return; // type declarations are not run
  const source = join(root, 'node_modules', name);
  if (!existsSync(join(source, 'package.json'))) return; // an optional platform package for another system
  staged.add(name);
  cpSync(source, join(output, 'node_modules', name), { recursive: true, verbatimSymlinks: true, filter: (path) => !lstatSync(path).isSymbolicLink() });
  const manifest = JSON.parse(readFileSync(join(source, 'package.json'), 'utf8'));
  for (const dependency of Object.keys({ ...manifest.dependencies, ...manifest.optionalDependencies })) stageLibrary(dependency);
};
for (const name of ENGINE_LIBRARIES) stageLibrary(name);
mkdirSync(join(output, 'runtime'));
copyFileSync(process.execPath, join(output, 'runtime/node.exe'));
writeFileSync(join(output, 'package.json'), JSON.stringify({ name: 'academic-agent-engine', private: true, type: 'module' }, null, 2) + '\n');
writeFileSync(join(output, 'manifest.json'), JSON.stringify({
  schemaVersion: 1, distribution: 'DEVELOPMENT_HOST_COPY', nodeVersion: process.versions.node,
  runtimeSha256: createHash('sha256').update(readFileSync(process.execPath)).digest('hex'),
  runtimeSource: process.execPath, productionProvenanceVerified: false,
  entry: 'apps/agent/src/main.ts',
  libraries: [...staged].sort(),
}, null, 2) + '\n');
writeFileSync(join(output, 'engine.cmd'), '@echo off\r\n"%~dp0runtime\\node.exe" "%~dp0apps\\agent\\src\\main.ts" %*\r\n');
console.log('Development headless engine staged at ' + output);
