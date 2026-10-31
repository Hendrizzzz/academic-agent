import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

// Development build of the desktop: main + preload (Node/Electron, CJS) and the sandboxed
// renderer bundle. Output is dist/desktop; the engine is staged separately by `npm run build`.
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = join(root, 'dist', 'desktop');
rmSync(output, { recursive: true, force: true });
mkdirSync(join(output, 'renderer'), { recursive: true });

const common = { bundle: true, sourcemap: false, logLevel: 'warning', absWorkingDir: root };
await build({
  ...common,
  entryPoints: ['apps/desktop/electron/main.ts'],
  outfile: join(output, 'main.js'),
  platform: 'node',
  format: 'cjs',
  target: 'node24',
  external: ['electron'],
});
await build({
  ...common,
  entryPoints: ['apps/desktop/electron/preload.ts'],
  outfile: join(output, 'preload.js'),
  platform: 'node',
  format: 'cjs',
  target: 'node24',
  external: ['electron'],
});
await build({
  ...common,
  entryPoints: ['apps/desktop/src/renderer.tsx'],
  outfile: join(output, 'renderer', 'renderer.js'),
  platform: 'browser',
  format: 'iife',
  target: 'chrome140',
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
});
copyFileSync(join(root, 'apps/desktop/src/index.html'), join(output, 'renderer', 'index.html'));
copyFileSync(join(root, 'apps/desktop/src/styles.css'), join(output, 'renderer', 'styles.css'));
// The repository is "type": "module"; the CJS bundles need their own package scope.
writeFileSync(join(output, 'package.json'), JSON.stringify({ name: 'academic-agent-desktop', private: true, type: 'commonjs', main: 'main.js' }, null, 2));
console.log('Desktop built at ' + output);
