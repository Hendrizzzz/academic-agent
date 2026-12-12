import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
const sources = [
  'packages/contracts/schemas/progress.schema.json', 'packages/contracts/schemas/references.schema.json',
  'apps/agent/src/main.ts', 'apps/agent/src/store/database.ts',
  'apps/agent/src/store/files.ts',
  'apps/agent/src/store/migrations/001-initial.sql', 'apps/agent/src/store/migrations/002-compatible-records.sql',
  'apps/agent/src/store/migrations/003-work-audit.sql', 'apps/agent/src/store/migrations/004-verification-reports.sql',
  'apps/agent/src/store/migrations/005-revision-requests.sql',
  'apps/agent/src/store/migrations/008-school.sql', 'apps/agent/src/store/migrations/007-inbox.sql',
    ...['adapter', 'http', 'index', 'normalize', 'sync', 'types'].map(name => 'apps/agent/src/sources/classroom/' + name + '.ts'), 'apps/agent/src/sources/import-inbox.ts', 'apps/agent/src/engine/scheduler.ts',
    'apps/agent/src/store/migrations/006-local-intake.sql', 'apps/agent/src/transport/intake.ts', 'packages/contracts/src/intake.ts',
  'apps/agent/src/transport/handshake.ts', 'apps/agent/src/transport/pipe-server.ts', 'apps/agent/src/transport/profile.ts', 'apps/agent/src/transport/queries.ts',
  'packages/contracts/src/index.ts', 'packages/contracts/src/records.ts', 'packages/contracts/src/states.ts',
];
for (const path of sources) {
  const destination = join(output, path);
  mkdirSync(dirname(destination), { recursive: true });
  if (path === 'apps/agent/src/store/database.ts') {
    writeFileSync(destination, assembleStore());
  } else {
    copyFileSync(join(root, path), destination);
  }
}
// Bundle the production pipeline separately so startup need not load the
// renderer or any native modules. Keep the candidate schemas relative to it.
const { build } = await import('esbuild');
const engine = join(output, 'apps/agent/src/engine');
await build({
  absWorkingDir: root, entryPoints: ['apps/agent/src/engine/preparation.ts'],
  outfile: join(engine, 'preparation.ts'), bundle: true, platform: 'node', format: 'esm', target: 'node24',
  banner: { js: "import { createRequire as makeRequire } from 'node:module'; const require = makeRequire(import.meta.url);" },
  plugins: [{ name: 'document-runtime', setup(b) {
    b.onResolve({ filter: /^(@napi-rs\/canvas|pdfjs-dist\/legacy\/build\/pdf\.mjs)$/ }, ({ path }) =>
      ({ path: path.startsWith('@') ? './vendor/canvas/index.js' : './vendor/pdf.mjs', external: true }));
  } }],
});
const vendor = join(engine, 'vendor');
const canvas = join(vendor, 'canvas');
mkdirSync(canvas, { recursive: true });
const pdf = join(root, 'node_modules/pdfjs-dist');
const napi = join(root, 'node_modules/@napi-rs');
for (const file of ['LICENSE', 'package.json', 'index.js', 'geometry.js', 'js-binding.js', 'load-image.js'])
  copyFileSync(join(napi, 'canvas', file), join(canvas, file));
for (const file of ['skia.win32-x64-msvc.node', 'icudtl.dat'])
  copyFileSync(join(napi, 'canvas-win32-x64-msvc', file), join(canvas, file));
copyFileSync(join(pdf, 'LICENSE'), join(vendor, 'pdfjs-LICENSE'));
copyFileSync(join(pdf, 'legacy/build/pdf.worker.mjs'), join(vendor, 'pdf.worker.mjs'));
const moduleText = readFileSync(join(pdf, 'legacy/build/pdf.mjs'), 'utf8');
if (!moduleText.includes('require("@napi-rs/canvas")')) throw new Error('UNRECOGNIZED_PDF_RUNTIME');
writeFileSync(join(vendor, 'pdf.mjs'), '// Local canvas path for the staged Windows runtime.\n' +
  moduleText.replaceAll('require("@napi-rs/canvas")', 'require("./canvas/index.js")'));
mkdirSync(join(output, 'runtime'));
copyFileSync(process.execPath, join(output, 'runtime/node.exe'));
writeFileSync(join(output, 'package.json'), JSON.stringify({ name: 'academic-agent-engine', private: true, type: 'module' }, null, 2) + '\n');
writeFileSync(join(output, 'manifest.json'), JSON.stringify({
  schemaVersion: 1, distribution: 'DEVELOPMENT_HOST_COPY', nodeVersion: process.versions.node,
  runtimeSha256: createHash('sha256').update(readFileSync(process.execPath)).digest('hex'),
  runtimeSource: process.execPath, productionProvenanceVerified: false,
  entry: 'apps/agent/src/main.ts',
}, null, 2) + '\n');
writeFileSync(join(output, 'engine.cmd'), '@echo off\r\n"%~dp0runtime\\node.exe" "%~dp0apps\\agent\\src\\main.ts" %*\r\n');
console.log('Development headless engine staged at ' + output);

// Preserve the existing distribution file list while keeping checkout code split
// by responsibility. This deliberately handles only these named-import modules;
// an unfamiliar import fails the build instead of adding a runtime dependency.
function assembleStore() {
  const modules = [
    'types.ts', 'sql.ts', 'connection.ts', 'records.ts',
    'attempts.ts', 'publication.ts', 'database.ts',
  ];
  const externalModules = new Set([
    'node:sqlite', 'node:crypto', 'node:fs', 'node:path', './files.ts',
    '../../../../packages/contracts/src/index.ts',
  ]);
  const imports = new Map();
  const bodies = modules.map(name => {
    const source = readFileSync(join(root, 'apps/agent/src/store', name), 'utf8');
    const body = source.replace(
      /^import (type )?\{([^}]+)\} from '([^']+)';\r?\n/gm,
      (_declaration, typeOnly, bindings, specifier) => {
        if (modules.some(module => specifier === './' + module)) return '';
        if (!externalModules.has(specifier)) throw new Error('UNSUPPORTED_STORE_IMPORT');
        const key = `${typeOnly ?? ''}${specifier}`;
        if (!imports.has(key)) imports.set(key, { typeOnly, specifier, bindings: new Set() });
        const entry = imports.get(key);
        for (const binding of bindings.split(',').map(value => value.trim()).filter(Boolean)) {
          entry.bindings.add(binding);
        }
        return '';
      },
    );
    if (/^import\b/m.test(body)) throw new Error('UNSUPPORTED_STORE_IMPORT');
    const declarations = name === 'database.ts' ? body : body.replace(/^export /gm, '');
    return `// Source: store/${name}\n${declarations.trim()}\n`;
  });
  const header = [...imports.values()].map(({ typeOnly, specifier, bindings }) =>
    `import ${typeOnly ?? ''}{ ${[...bindings].join(', ')} } from '${specifier}';`,
  );
  return header.join('\n') + '\n\n' + bodies.join('\n');
}
