// Regenerate the committed catalog snapshot from the full Open Publisher repository.
// Run from landing-react/: npm run catalog
import { build } from 'esbuild';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInThisContext } from 'node:vm';
import { createRequire } from 'node:module';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repo = resolve(root, '..');
const source = resolve(repo, 'landing/scripts/build-catalog.ts');
const output = resolve(root, 'src/generated');

if (!existsSync(source)) {
  console.error('Catalog regeneration requires the full Open Publisher repository. Builds only need the committed snapshot.');
  process.exit(1);
}

const original = readFileSync(source, 'utf8');
const target = "const outDir = resolve(root, 'src/generated');";
if (original.split(target).length !== 2) {
  throw new Error('The canonical catalog generator changed. Update scripts/build-catalog.ts.');
}

const result = await build({
  stdin: {
    contents: original.replace(target, 'const outDir = ' + JSON.stringify(output) + ';'),
    resolveDir: dirname(source),
    sourcefile: source,
    loader: 'ts',
  },
  bundle: true,
  platform: 'node',
  format: 'cjs',
  write: false,
  nodePaths: [resolve(root, 'node_modules'), resolve(repo, 'landing/node_modules')],
  define: {
    'import.meta.url': JSON.stringify(new URL('../../landing/scripts/build-catalog.ts', import.meta.url).href),
  },
});

const fn = runInThisContext('(function (require, module, exports, __filename, __dirname) {\n' + result.outputFiles[0].text + '\n})');
const mod = { exports: {} };
fn(createRequire(resolve(root, 'package.json')), mod, mod.exports, source, dirname(source));
