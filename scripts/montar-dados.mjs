// Gera docs/dados/*.js a partir dos catálogos brutos.
// Uso: node scripts/montar-dados.mjs <pasta com hyg.csv ngc.csv add.csv lines.json const.json mw.json>
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Constellation } from '../docs/vendor/astronomy.js';
import { CONST, GREGO, ESTRELA_PT, CEU, CEU_FORA } from './nomes.mjs';
const pasta = process.argv[2];
const ler = (f) => readFileSync(join(pasta, f), 'utf8');
const r = (n, c) => +(+n).toFixed(c);
const grava = (nome, credito, exports) => {
  const s = `// Gerado por scripts/montar-dados.mjs. Não edite à mão.\n// ${credito}\n` + exports;
  writeFileSync(`docs/dados/${nome}.js`, s); console.log(nome, (s.length / 1024).toFixed(0) + ' KB');
};
const linhas = (nome, arr) => `export const ${nome} = [\n${arr.map((a) => JSON.stringify(a)).join(',\n')}\n];\n`;
const genitivo = new Map(CONST.map((c) => [c[0], c[2]]));
const SOBRE = { 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };

// --- estrelas
const cab = ler('hyg.csv').split('\n', 1)[0].replace(/"/g, '').split(',');
const col = Object.fromEntries(cab.map((n, i) => [n, i]));
const est = [];
for (const l of ler('hyg.csv').split('\n').slice(1)) {
  const c = l.replace(/"/g, '').split(','); const v = (n) => c[col[n]];
  if (!l || c[0] === '0' || v('mag') === '' || +v('mag') > 6.5) continue;
  // o HYG traz algumas siglas inválidas; nesse caso vale a constelação da posição
  const con = genitivo.has(v('con')) ? v('con') : Constellation(+v('ra'), +v('dec')).symbol;
  const g = genitivo.get(con);
  let desig = '';
  const [letra, num] = v('bayer').split('-');
  if (GREGO[letra]) desig = `${GREGO[letra]}${num ? [...num].map((d) => SOBRE[d]).join('') : ''} ${g}`;
  else if (v('flam')) desig = `${v('flam')} ${g}`;
  else if (v('hr')) desig = `HR ${v('hr')}`; else if (v('hip')) desig = `HIP ${v('hip')}`; else if (v('hd')) desig = `HD ${v('hd')}`; else if (v('gl')) desig = v('gl'); else desig = `Estrela ${g}`;
  const uai = v('proper'); const nome = ESTRELA_PT[uai] ?? uai;
  const tipo = /I[ab]/.test(v('spect')) || /[A-Z]\d[\d.]*I(?![IV])/.test(v('spect')) ? 1 : /\d[\d.]*(I{2,3})(?!V)/.test(v('spect')) ? 2 : 0;
  const dist = +v('dist') < 99999 ? r(+v('dist') * 3.26156, +v('dist') < 30 ? 1 : 0) : 0;
  const linha = [r(v('ra') * 15, 4), r(v('dec'), 4), r(v('mag'), 2), v('ci') === '' ? 0.6 : r(v('ci'), 2), dist, r(v('pmra'), 0), r(v('pmdec'), 0), con, desig === nome ? '' : desig, nome, tipo];
  if (uai && uai !== nome) linha.push(uai);
  est.push(linha);
}
est.sort((a, b) => a[2] - b[2]);
grava('estrelas', 'Estrelas até magnitude 6,5, do HYG Database v4 (astronexus), CC BY-SA 4.0. Este arquivo segue a mesma licença.',
  '// [AR J2000 graus, dec J2000 graus, mag V, B-V, distância anos-luz (0 = desconhecida), mov. próprio AR* e dec (mas/ano), constelação, designação, nome, 1 supergigante 2 gigante, nome internacional]\n' + linhas('ESTRELAS', est));
console.log('estrelas:', est.length, 'com nome:', est.filter((e) => e[9]).length);

// --- constelações: a posição central é a média dos pontos do desenho
const geo = JSON.parse(ler('lines.json')).features;
const cons = CONST.map(([sigla, nome]) => {
  const tr = geo.filter((f) => f.id === sigla).flatMap((f) => f.geometry.coordinates).map((l) => l.flatMap(([a, d]) => [r((a + 360) % 360, 2), r(d, 2)]));
  if (!tr.length) throw new Error('sem linhas: ' + sigla);
  let x = 0, y = 0, z = 0;
  for (const l of tr) for (let i = 0; i < l.length; i += 2) { const a = l[i] * Math.PI / 180, d = l[i + 1] * Math.PI / 180; x += Math.cos(a) * Math.cos(d); y += Math.sin(a) * Math.cos(d); z += Math.sin(d); }
  return [sigla, nome, r((Math.atan2(y, x) * 180 / Math.PI + 360) % 360, 2), r(Math.atan2(z, Math.hypot(x, y)) * 180 / Math.PI, 2), tr];
});
grava('constelacoes', 'Linhas do d3-celestial, Copyright (c) 2015 Olaf Frohn, licença BSD de 3 cláusulas (ver LICENCAS.txt).',
  '// [sigla, nome, AR central, dec central, [[ar, dec, ar, dec, ...], ...]]\n' + linhas('CONSTELACOES', cons));
console.log('constelações:', cons.length);

// --- céu profundo
const TIPO = { OCl: 'AA', GCl: 'AG', G: 'GX', 'Cl+N': 'AN', '*Ass': 'AA' };
const PENAL = { AA: 0.3, AG: 0.5, GX: 1, NB: 1, AN: 0.3, NE: 4, NV: 0.3 };
const graus = (s) => { const [a, b, c] = s.split(':').map((x) => Math.abs(parseFloat(x))); return (s.trim()[0] === '-' ? -1 : 1) * (a + b / 60 + c / 3600); };
const prof = [];
for (const l of [...ler('ngc.csv').split('\n').slice(1), ...ler('add.csv').split('\n').slice(1)]) {
  const c = l.split(';'); const id = c[0]; const m = +c[23] || 0; const cur = CEU[id];
  if (!id || CEU_FORA.has(id) || (!cur && !TIPO[c[1]])) continue;
  const tipo = cur?.[1] ?? TIPO[c[1]]; const mag = cur?.[2] ?? parseFloat(c[9] || c[8]);
  const lim = { AA: m ? 7.5 : 6.5, AN: 6.2, AG: m ? 8 : 7.3, GX: 0 }[tipo];
  if (!cur && !(mag <= lim)) continue;
  const cat = m ? `M${m}` : id.replace(/^(NGC|IC)0*/, '$1 ').replace(/^C0*(\d+)$/, 'Caldwell $1').replace(/^Mel0*/, 'Melotte ').replace(/^Cl(\d+)/, 'Collinder $1').replace('ESO056-115', '');
  const con = c[4].replace(/^Se[12]$/, 'Ser');
  if (!genitivo.has(con)) throw new Error('constelação ' + l);
  if (Number.isNaN(mag)) throw new Error('sem magnitude: ' + l);
  prof.push([r(graus(c[2]) * 15, 3), r(graus(c[3]), 3), r(mag, 1), con, tipo, cur?.[0] ?? '', cat, cur?.[3] ?? PENAL[tipo], cur?.[4] ?? 0, r(c[5] || (id === 'C099' ? 300 : 0), 0)]);
}
prof.push([51.08, 49.87, 1.2, 'Per', 'AA', CEU.Mel020[0], 'Melotte 20', 0.3, 570, 300]); // fora do OpenNGC
for (const id in CEU) if (id !== 'Mel020' && !prof.some((p) => p[5] === CEU[id][0] || !CEU[id][0])) console.log('FALTOU', id);
prof.sort((a, b) => a[2] - b[2]);
grava('ceuprofundo', 'Posições e brilhos do OpenNGC (Mattia Verga), CC BY-SA 4.0, com nomes e ajustes próprios. Este arquivo segue a mesma licença.',
  '// [AR J2000, dec J2000, magnitude, constelação, tipo, nome, catálogo, penalidade de brilho espalhado, distância anos-luz, tamanho em minutos de arco]\n' + linhas('CEU_PROFUNDO', prof));
console.log('céu profundo:', prof.length, prof.map((p) => p[6] + ' ' + p[2]).join(', '));

// --- Via Láctea: pontos espalhados na esfera, com a camada (1 a 5) de cada um
const camadas = JSON.parse(ler('mw.json')).features.map((f) => f.geometry.coordinates.flat());
const dentro = (aneis, a, d) => { // paridade de cruzamentos entre o ponto e o polo norte
  let n = 0;
  for (const g of aneis) for (let i = 1; i < g.length; i++) {
    const x1 = ((g[i - 1][0] - a + 540) % 360 + 360) % 360 - 180; let x2 = ((g[i][0] - a + 540) % 360 + 360) % 360 - 180;
    if (Math.abs(x1 - x2) > 180) continue; // cruza o lado oposto do céu
    if ((x1 < 0) !== (x2 < 0) && g[i - 1][1] + (g[i][1] - g[i - 1][1]) * (-x1 / (x2 - x1)) > d) n++;
  }
  return n % 2 === 1;
};
const via = []; const N = 9000;
for (let i = 0; i < N; i++) {
  const d = Math.asin(1 - 2 * (i + 0.5) / N) * 180 / Math.PI; const a = (i * 137.50776405) % 360;
  let k = 0; for (const c of camadas) if (dentro(c, a, d)) k++;
  if (k) via.push(r(a, 1), r(d, 1), k);
}
grava('vialactea', 'Contorno da Via Láctea do d3-celestial, Copyright (c) 2015 Olaf Frohn, licença BSD de 3 cláusulas (ver LICENCAS.txt).',
  '// ar, dec, camada (1 fraca a 5 forte), em sequência\nexport const VIA_LACTEA = ' + JSON.stringify(via) + ';\n');
console.log('via láctea:', via.length / 3);
