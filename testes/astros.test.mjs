import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { posicao, nasceEPoe, visibilidade, limiteAgora, faseDaLua } from '../docs/js/astros.js';
import { Catalogo, chuvaAtiva } from '../docs/js/catalogo.js'; import { METEOROS } from '../docs/dados/meteoros.js'; import { vetor } from '../docs/js/orientacao.js';
const sep = (a, b) => { const u = vetor(a.az, a.alt), v = vetor(b.az, b.alt); return Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]) * 180 / Math.PI; };
const difAz = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
const json = (f) => JSON.parse(readFileSync(new URL('./dados/' + f, import.meta.url), 'utf8'));
const SP = { lat: -23.55, lon: -46.63 };
test('Sistema Solar contra o JPL Horizons: abaixo de 0,5 grau', () => {
  const C = json('horizons.json'); assert.equal(C.length, 9 * 3 * 4 * 2); let pAz = [0], pAlt = [0], pS = [0], acima = [0];
  for (const c of C) {
    if (c.modo === 'REFRACTED' && c.alt < 0) continue; // fora do alcance do modelo de refração do JPL
    const p = posicao(c.corpo, new Date(c.data), c.lugar, c.modo === 'REFRACTED'), dz = difAz(p.az, c.az), da = Math.abs(p.alt - c.alt), s = sep(p, c), q = `${c.modo}, ${c.corpo}, ${c.lugar.nome}, ${c.data}, altura ${c.alt.toFixed(1)}`;
    if (dz > pAz[0]) pAz = [dz, q]; if (da > pAlt[0]) pAlt = [da, q]; if (s > pS[0]) pS = [s, q]; if (c.alt > 0 && s > acima[0]) acima = [s, q];
    assert.ok(dz < 0.5 && da < 0.5, `${q}: az ${dz} alt ${da}`);
  }
  console.log('casos', C.length, '\nmaior erro azimute:', pAz, '\nmaior erro altura:', pAlt, '\nmaior separação:', pS, '\nmaior separação acima do horizonte:', acima);
});
test('estrelas contra o Observatório Naval dos EUA (USNO): abaixo de 0,5 grau', () => {
  const C = json('usno.json'); let pior = [0]; const nomes = new Set();
  for (const lote of C) {
    const cat = new Catalogo(new Date(lote.data)); cat.atualizar(new Date(lote.data), lote.lugar, 'campo');
    for (const s of lote.estrelas) {
      const it = cat.estrelas.find((e) => [e.nome, ...e.outro.split(' · ')].some((n) => n.toLowerCase() === s.nome.toLowerCase())); assert.ok(it, 'não achei ' + s.nome);
      const p = cat.azAlt(it); // o USNO dá a altura sem refração; soma a mesma refração antes de comparar
      const e = sep(p, { az: s.az, alt: s.alt - s.refr }); nomes.add(s.nome); if (e > pior[0]) pior = [e, s.nome, lote.data];
      assert.ok(e < 0.5, `${s.nome}: ${e}`);
    }
  }
  assert.ok(nomes.size >= 40); for (const n of ['ACRUX', 'Gacrux']) assert.ok(nomes.has(n)); console.log('estrelas diferentes:', nomes.size, 'maior erro:', pior);
});
test('Marte e Júpiter: nascer cruza o horizonte', () => { const d = new Date('2026-12-30T12:00:00Z'); for (const id of ['Mars', 'Jupiter', 'Moon', 'Sun']) { const { nasce, poe } = nasceEPoe(id, d, SP); assert.ok(Math.abs(posicao(id, nasce, SP).alt) < 0.6, id); assert.ok(Math.abs(posicao(id, poe, SP).alt) < 0.6, id); assert.ok(posicao(id, new Date(+nasce + 6e5), SP).alt > 1); } });
test('estrela que nunca nasce e que nunca se põe em São Paulo', () => { assert.equal(nasceEPoe({ ar: 37.95, dec: 89.26 }, new Date('2027-01-01T00:00:00Z'), SP).nasce, null); assert.equal(nasceEPoe({ ar: 0, dec: -85 }, new Date('2027-01-01T00:00:00Z'), SP).poe, null); });
test('regras de visibilidade', () => {
  const noite = { ceu: 'cidade', limite: 3.5, solAlt: -40 }, dia = { ceu: 'cidade', limite: limiteAgora('cidade', 30), solAlt: 30 };
  assert.equal(visibilidade({ alt: 40, mag: -2 }, noite).cod, 'olho'); assert.equal(visibilidade({ alt: 40, mag: -2 }, dia).cod, 'dia'); assert.equal(visibilidade({ alt: -5, mag: -2 }, noite).cod, 'abaixo');
  assert.equal(visibilidade({ alt: 60, mag: 5.7, optico: 'binóculo' }, noite).cod, 'binoculo'); assert.equal(visibilidade({ alt: 60, mag: 5.7, optico: 'binóculo' }, dia).ver, false);
  assert.equal(visibilidade({ alt: 60, mag: 5, soOlho: true }, noite).cod, 'fraco'); assert.ok(limiteAgora('campo', -30, 60, 1) < limiteAgora('campo', -30)); assert.equal(visibilidade({ alt: 1, mag: -2 }, noite).cod, 'baixo');
});
test('busca sem acento, filtros e contagem', () => {
  const d = new Date('2027-04-15T01:00:00Z'), c = new Catalogo(d); c.atualizar(d, SP, 'campo');
  const nomes = (t, ...a) => c.buscar(t, ...a).map((x) => x.it.nome);
  assert.equal(nomes('jupiter')[0], 'Júpiter'); assert.equal(nomes('plêiades')[0], nomes('pleiades')[0]); assert.ok(nomes('m42').includes('Nebulosa de Órion')); assert.ok(nomes('ngc 104').includes('47 Tucanae')); assert.ok(nomes('alfa centauro').includes('Alfa do Centauro')); assert.ok(nomes('omega centauri').includes('Ômega Centauri')); assert.equal(nomes('acrux')[0], 'Estrela de Magalhães');
  assert.equal(c.constelacoes.length, 88); assert.ok(c.estrelas.length > 8800); assert.ok(nomes('cruzeiro', 'constelacao', true).includes('Cruzeiro do Sul'));
  const campo = c.buscar('', 'estrela', true).length; c.atualizar(d, SP, 'cidade'); const cidade = c.buscar('', 'estrela', true).length; assert.ok(campo > cidade * 5, `${campo} x ${cidade}`); console.log('estrelas visíveis: campo', campo, 'cidade', cidade);
});
test('constelação na direção de cada estrela conhecida', () => { const d = new Date('2027-04-15T01:00:00Z'), c = new Catalogo(d); c.atualizar(d, SP, 'campo'); for (const n of ['Sirius', 'Espiga', 'Estrela de Magalhães', 'Antares', 'Vega']) { const e = c.estrelas.find((x) => x.nome === n); assert.equal(c.constelacaoEm(c.vetor(e)), e.con, n); } });
test('chuvas de meteoros só no período, inclusive na virada do ano', () => { const q = METEOROS[0]; assert.ok(chuvaAtiva(q, new Date(2026, 11, 30))); assert.ok(chuvaAtiva(q, new Date(2027, 0, 5))); assert.ok(!chuvaAtiva(q, new Date(2027, 5, 5))); });
test('fases da Lua', () => { assert.equal(faseDaLua(new Date('2027-01-07T20:25:00Z')).nome, 'Lua nova'); assert.equal(faseDaLua(new Date('2027-01-22T12:17:00Z')).nome, 'Lua cheia'); });
