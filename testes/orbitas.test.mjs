import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { lerSatelites, criarSatelite, verSatelite, direcaoDoSol, proximaPassagem, lerCometas, posicaoCometa, Orbitas, FONTES, VALIDADE } from '../docs/js/orbitas.js'; import { vetor } from '../docs/js/orientacao.js'; import { posicao } from '../docs/js/astros.js';
const R = JSON.parse(readFileSync(new URL('./dados/orbitas.json', import.meta.url), 'utf8')), iss = () => criarSatelite(lerSatelites(R.iss)[0]), SP = { lat: -23.55, lon: -46.63 };
const sep = (a, b) => { const u = vetor(...a), v = vetor(...b); return Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]) * 180 / Math.PI; };
test('Estação Espacial contra o JPL Horizons, até 2 dias depois dos dados', () => {
  let p = [0]; for (const { lugar, v } of R.passagens) for (const c of v) { const ms = Date.parse(c.t), q = verSatelite(iss(), ms, lugar, direcaoDoSol(ms)), e = sep([q.az, q.alt], [c.a, c.b]); if (e > p[0]) p = [e, c.t, c.b, q.km]; assert.ok(e < 0.5, `${c.t} ${e}`); } console.log('maior erro da Estação:', p);
});
test('cometas contra o JPL Horizons, até 45 dias', () => {
  let p = [0]; for (const c of R.cometas) for (const v of c.v) { const o = lerCometas(c.linha)[0], q = posicaoCometa(o, Date.parse(v.t)), e = sep([q.ar, q.dec], [v.a, v.b]); if (e > p[0]) p = [e, c.nome, v.t]; assert.ok(e < 0.5, `${c.nome} ${v.t} ${e}`); } console.log('maior erro dos cometas:', p);
});
test('passagem visível: no início o satélite está alto, iluminado e o céu escureceu', () => {
  const s = iss(), p = proximaPassagem(s, s.epoca, SP); assert.ok(p); const q = verSatelite(s, p.ini.t, SP, direcaoDoSol(p.ini.t)); assert.ok(q.alt > 10 && q.aceso); assert.ok(posicao('Sun', new Date(p.ini.t), SP).alt < 0); assert.ok(p.fim.t - p.ini.t < 12 * 60000); assert.ok(p.pico.mag > -5 && p.pico.mag < 1);
});
const memoria = () => { const m = {}; return { m, ler: (k) => m[k] ?? null, por: (k, v) => { m[k] = v; } }; };
const linhas = R.cometas.map((c) => c.linha).join('\n'), hoje = () => R.iss.replace(/2026-12-\d\dT[\d:.]+/, new Date().toISOString().slice(0, -1));
test('rede: só dois endereços fixos, sem localização, e respeita o intervalo', async () => {
  const mem = memoria(), o = new Orbitas(mem), pedidos = [], busca = async (u, op) => { pedidos.push(u); assert.equal(op.credentials, 'omit'); assert.equal(op.referrerPolicy, 'no-referrer'); return { status: 200, text: async () => u.includes('celestrak') ? hoje() : linhas }; };
  await o.baixar(busca); assert.deepEqual(pedidos, [FONTES.satelites.url, FONTES.cometas.url]); assert.equal(o.satelites.length, 1); await o.baixar(busca); assert.equal(pedidos.length, 2, 'não pode baixar de novo antes da hora');
});
test('rede: depois de erro para de insistir; resposta inválida não apaga o que já havia', async () => {
  const mem = memoria(), o = new Orbitas(mem); let n = 0; const erro = async () => { n++; return { status: 503, text: async () => '' }; }; await o.baixar(erro); await o.baixar(erro); assert.equal(n, 2);
  const m2 = memoria(); m2.por('satelites', { quando: Date.now() - 7 * 3600000, txt: hoje() }); const o2 = new Orbitas(m2); await o2.baixar(async () => ({ status: 200, text: async () => '<html>' })); assert.equal(o2.satelites.length, 1);
});
test('dados velhos somem', () => { const m = memoria(); m.por('satelites', { quando: 0, txt: R.iss }); const o = new Orbitas(m), e = iss().epoca; o.limpar(e + VALIDADE.satelite - 1000); assert.equal(o.satelites.length, 1); o.limpar(e + VALIDADE.satelite + 1000); assert.equal(o.satelites.length, 0); });
