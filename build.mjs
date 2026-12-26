// Bundle the model and renderer into a single page that also works on file://.
import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { validateBytes } from 'gltf-validator';
import assert from 'node:assert/strict';

process.chdir(fileURLToPath(new URL('.', import.meta.url)));
const text = async path => (await readFile(path, 'utf8')).replace(/\r\n/g, '\n');
const glb = await readFile('assets/wheel8.glb');
const {issues} = await validateBytes(glb);
assert.equal(issues.numErrors + issues.numWarnings, 0, JSON.stringify(issues.messages));
const thirdParty = await text('THIRD_PARTY_LICENSES.txt');
assert.ok(thirdParty.includes(await text('node_modules/three/LICENSE')));
const license = [await text('LICENSE'), thirdParty].join('\n');
const bundle = await build({
  entryPoints: ['src/viewer.js'],
  bundle: true, minify: true, write: false, format: 'iife',
  target: 'es2020', legalComments: 'none', loader: {'.glb': 'binary'},
});
const script = bundle.outputFiles[0].text;
const css = await text('src/style.css');
const html = (await text('src/template.html'))
  .replace('/*STYLE*/', () => css)
  .replace('<!--LICENSE-->', () => '<!--\n' + license + '\n-->')
  .replace('/*SCRIPT*/', () => script);
if (process.argv.includes('--check')) {
  assert.ok(html === await text('index.html'), 'Rebuild index.html with npm run build');
} else {
  await writeFile('index.html', html);
}
console.log('GLB validated · index.html ' + Buffer.byteLength(html) + ' bytes');
