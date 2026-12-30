// Gera docs/sw.js (lista de arquivos e versão) e widget/ceu-no-bolso.js. Rode sempre que mudar algo em docs/.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { build } from 'esbuild';
export const PAGINA = readFileSync('scripts/pagina.txt', 'utf8').trim();
const lista = readdirSync('docs', { recursive: true, withFileTypes: true }).filter((d) => d.isFile() && !['sw.js', '.nojekyll'].includes(d.name)).map((d) => `${d.parentPath}/${d.name}`.replaceAll('\\', '/').slice(5)).sort();
const h = createHash('sha256'); const modelo = readFileSync('scripts/sw.modelo.js', 'utf8').replaceAll('\r\n', '\n'); h.update(modelo);
for (const a of lista) { h.update(a); const b = readFileSync('docs/' + a); h.update(/\.png$/.test(a) ? b : b.toString('utf8').replaceAll('\r\n', '\n')); }
writeFileSync('docs/sw.js', modelo.replace('__VERSAO__', h.digest('hex').slice(0, 10)).replace('__ARQUIVOS__', JSON.stringify(['./', ...lista], null, 2)));
const r = await build({ entryPoints: ['docs/js/astros.js'], bundle: true, minify: true, format: 'iife', globalName: 'Ceu', legalComments: 'inline', target: 'es2020', write: false });
writeFileSync('widget/ceu-no-bolso.js', readFileSync('scripts/widget.modelo.js', 'utf8').replace('__PAGINA__', () => PAGINA).replace('__MOTOR__', () => r.outputFiles[0].text.trim()));
console.log(lista.length + 1, 'arquivos no modo offline; widget com', Math.round(readFileSync('widget/ceu-no-bolso.js').length / 1024), 'KB; página:', PAGINA || '(vazia)');
