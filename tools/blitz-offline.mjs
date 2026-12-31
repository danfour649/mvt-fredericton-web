// Build a single file for offline playtests. No server, CDN, environment
// variables, external media, or other MVTF pages are part of this bundle.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { build } from 'vite';
import { dirname } from 'node:path';

const target = process.argv[2] || 'dist/Billion-Dollar-Blitz.html';
const bundle = await build({
  configFile: false,
  build: {
    write: false,
    modulePreload: false,
    assetsInlineLimit: 50000,
    rolldownOptions: { input: 'blitz/index.html' },
  },
});
const files = bundle.output;
const one = (ext) => {
  const found = files.filter((f) => f.fileName.endsWith(ext));
  if (found.length !== 1) throw Error('Expected one ' + ext + ' file');
  return found[0];
};
let html = String(one('.html').source);
const css = String(one('.css').source);
const js = one('.js').code;
if (one('.js').imports.length || one('.js').dynamicImports.length)
  throw Error('Bundle needs additional chunks');
html = html
  .replace(
    /<script type="module"[^>]+><\/script>/,
    () => '<script type="module">' + js.replace(/<\/script/gi, '<\\/script') + '</script>',
  )
  .replace(/<link rel="stylesheet"[^>]+>/, () => '<style>' + css + '</style>');
for (const [name, type] of Object.entries({
  'assembly.glb': 'model/gltf-binary',
  'sue.glb': 'model/gltf-binary',
  'runner.png': 'image/png',
  'sue.webp': 'image/webp',
  'board.webp': 'image/webp',
  'scene.webp': 'image/webp',
  'credits.txt': 'text/plain;charset=utf-8',
})) {
  const uri = 'data:' + type + ';base64,' + (await readFile('public/blitz/' + name)).toString('base64');
  html = html.replaceAll('/blitz/' + name, uri);
}
html = html.replace('target="_blank" rel="noopener"', 'download="Blitz-credits.txt"');
if (/["'(]\/assets\//.test(html)) throw Error('Unexpected external asset');
await mkdir(dirname(target), { recursive: true });
await writeFile(target, html);
console.log('Wrote ' + target);
