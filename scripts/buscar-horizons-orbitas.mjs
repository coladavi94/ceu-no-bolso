// Referências do JPL Horizons para satélites e cometas. Grava também os elementos usados, para o teste não depender da internet.
// Uso: node scripts/buscar-horizons-orbitas.mjs <visual.csv> <CometEls.txt>
import { readFileSync, writeFileSync } from 'node:fs';
const [, , fs, fc] = process.argv, csv = readFileSync(fs, 'utf8').trim().split(/\r?\n/), iss = csv.find((l) => /,25544,/.test(l)), ep = Date.parse(iss.split(',')[2] + 'Z');
const jd = (ms) => (ms / 86400000 + 2440587.5).toFixed(7);
async function pedir(cmd, tempos, l, q) {
  const p = new URLSearchParams({ format: 'json', COMMAND: `'${cmd}'`, OBJ_DATA: "'NO'", EPHEM_TYPE: "'OBSERVER'", CENTER: l ? "'coord@399'" : "'500@399'", TLIST: tempos.map((t) => `'${jd(t)}'`).join(' '), QUANTITIES: `'${q}'`, ANG_FORMAT: "'DEG'", EXTRA_PREC: "'YES'", CSV_FORMAT: "'YES'" });
  if (l) { p.set('COORD_TYPE', "'GEODETIC'"); p.set('SITE_COORD', `'${l.lon},${l.lat},0'`); }
  const r = await (await fetch('https://ssd.jpl.nasa.gov/api/horizons.api?' + p)).json(), b = /\$\$SOE\n([\s\S]*?)\$\$EOE/.exec(r.result ?? ''); if (!b) throw new Error(cmd + ' ' + (r.result ?? r.error ?? '').slice(-900));
  return b[1].trim().split('\n').map((x, i) => { const n = x.split(',').map((s) => s.trim()).filter(Boolean).slice(-2).map(Number); return { t: new Date(tempos[i]).toISOString(), a: n[0], b: n[1] }; });
}
const saida = { iss: [csv[0], iss].join('\n'), passagens: [], cometas: [] }, H = 3600000;
for (const l of [{ lat: -23.55, lon: -46.63 }, { lat: 35.68, lon: 139.69 }, { lat: 0.03, lon: -51.07 }]) saida.passagens.push({ lugar: l, v: await pedir('-125544', [2, 5, 9, 13, 19, 26, 37, 47].map((h) => ep + h * H), l, 4) });
const com = readFileSync(fc, 'utf8').split('\n'), t0 = Date.parse('2026-12-30T00:00:00Z');
for (const [n, des] of [['2P/Encke', '2P'], ['1P/Halley', '1P'], ['C/2024 N1 (PANSTARRS)', 'C/2024 N1'], ['299P/Catalina-PANSTARRS', '299P']]) { const linha = com.find((l) => l.includes(n)); saida.cometas.push({ nome: n, linha, v: await pedir(`DES=${des};CAP;NOFRAG`, [0, 15, 45].map((d) => t0 + d * 24 * H), null, 1) }); }
writeFileSync('testes/dados/orbitas.json', JSON.stringify(saida, null, 1)); console.log('ok');
