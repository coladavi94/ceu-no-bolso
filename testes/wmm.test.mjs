import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { declinacao, anoDecimal } from '../docs/js/wmm.js';
test('bate com os 100 valores de teste oficiais do WMM2025', () => {
  const L = readFileSync(new URL('./dados/WMM2025_TestValues.txt', import.meta.url), 'utf8').split('\n').filter((l) => /^\s*20/.test(l)).map((l) => l.trim().split(/\s+/).map(Number));
  assert.ok(L.length >= 100, 'linhas: ' + L.length); let pior = 0;
  for (const [ano, alt, lat, lon, d] of L) { const e = Math.abs(((declinacao(lat, lon, ano, alt) - d + 540) % 360) - 180); pior = Math.max(pior, e); assert.ok(e < 0.011, `${ano} ${lat} ${lon}: erro ${e}`); }
  console.log('maior erro da declinação:', pior.toFixed(4), 'graus');
});
test('declinação forte e para oeste no Brasil', () => {
  const ano = anoDecimal(new Date('2026-12-30T00:00:00Z'));
  for (const [n, la, lo] of [['São Paulo', -23.55, -46.63], ['Recife', -8.05, -34.9], ['Manaus', -3.1, -60]]) { const d = declinacao(la, lo, ano); console.log(n, d.toFixed(1)); assert.ok(d < -10 && d > -25); }
});
