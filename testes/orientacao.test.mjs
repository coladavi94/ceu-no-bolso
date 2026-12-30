import test from 'node:test'; import assert from 'node:assert/strict';
import { eixos, camera, azimute, altura, Norte, bussolaConfiavel, dif180, guia, direcao, cameraPara } from '../docs/js/orientacao.js';
const perto = (a, b, t = 1e-6, m = '') => assert.ok(Math.abs(dif180(a - b)) < t, `${m} esperado ${b}, veio ${a}`);
const RUMOS = { norte: 0, leste: 90, sul: 180, oeste: 270 };
// alpha cresce no sentido anti-horário: topo do aparelho no rumo R exige alpha = -R
for (const [nome, rumo] of Object.entries(RUMOS)) {
  test(`deitado, topo para ${nome}`, () => { const e = eixos(-rumo, 0, 0); perto(azimute(e.y), rumo); assert.ok(altura(camera(e).f) < -89.99); assert.ok(bussolaConfiavel(e)); });
  test(`em pé, costas para ${nome}`, () => { const c = camera(eixos(-rumo, 90, 0)); perto(azimute(c.f), rumo); perto(altura(c.f), 0); perto(altura(c.c), 90, 1e-4); perto(azimute(c.d), rumo + 90); });
  test(`passando da vertical (30° acima), costas para ${nome}`, () => { const e = eixos(-rumo, 120, 0), c = camera(e); perto(azimute(c.f), rumo); perto(altura(c.f), 30); assert.equal(bussolaConfiavel(e), false, 'a bússola não pode ser usada aqui'); perto(azimute(c.d), rumo + 90); });
  test(`inclinado para baixo (30° abaixo), costas para ${nome}`, () => { const c = camera(eixos(-rumo, 60, 0)); perto(azimute(c.f), rumo); perto(altura(c.f), -30); });
}
test('eixos formam base ortonormal em qualquer posição', () => {
  for (const a of [0, 77, 200]) for (const b of [-170, -40, 0, 89, 90, 91, 135]) for (const g of [-89, -20, 0, 45, 89]) {
    const e = eixos(a, b, g), p = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
    for (const u of [e.x, e.y, e.z]) assert.ok(Math.abs(p(u, u) - 1) < 1e-12); assert.ok(Math.abs(p(e.x, e.y)) + Math.abs(p(e.y, e.z)) < 1e-12);
    const z = [e.x[1] * e.y[2] - e.x[2] * e.y[1], e.x[2] * e.y[0] - e.x[0] * e.y[2], e.x[0] * e.y[1] - e.x[1] * e.y[0]]; assert.ok(Math.abs(p(z, e.z) - 1) < 1e-12);
  }
});
for (const decl of [0, -21.9, 13]) test(`bússola corrige alpha arbitrário, declinação ${decl}`, () => {
  for (const rumo of Object.values(RUMOS)) for (const zero of [0, 123, 301]) {
    const n = new Norte(), e = eixos(zero - rumo, 40, 0); // `zero` = para onde o alpha do iPhone caiu
    assert.ok(n.bussola(e, (rumo - decl + 360) % 360, 5, decl, 0)); // heading é magnético
    for (const [beta, alt] of [[60, -30], [90, 0], [120, 30], [160, 70]]) { const c = camera(eixos(zero - rumo, beta, 0), n.desvio); perto(azimute(c.f), rumo, 1e-6, `beta ${beta}`); perto(altura(c.f), alt); }
  }
});
test('heading invertido com o aparelho em pé não estraga o norte', () => {
  const n = new Norte(); n.bussola(eixos(50, 30, 0), 310, 5, 0, 0); const d = n.desvio;
  assert.equal(n.bussola(eixos(50, 110, 0), 130, 5, 0, 5000), false); assert.equal(n.desvio, d);
});
test('sem leitura (precisão negativa) não calibra', () => { const n = new Norte(); assert.equal(n.bussola(eixos(0, 0, 0), 0, -1, 0), false); assert.equal(n.pronto, false); });
test('a média da bússola passa bem por 360/0', () => { const n = new Norte(); n.bussola(eixos(0, 0, 0), 359, 5, 0, 0); for (let t = 1; t < 200; t++) n.bussola(eixos(0, 0, 0), t % 2 ? 1 : 359, 5, 0, t * 100); assert.ok(Math.abs(dif180(n.desvio)) < 1.01); });
test('alinhar à mão corrige o erro e sobrevive a novas leituras da bússola', () => {
  const n = new Norte(); n.bussola(eixos(0, 30, 0), 25, 30, 0, 0); // bússola 25° errada
  const e = eixos(0, 120, 0); n.alinhar(e, 0); perto(azimute(camera(e, n.desvio).f), 0);
  n.bussola(eixos(0, 30, 0), 25, 30, 0, 5000); perto(azimute(camera(e, n.desvio).f), 0); n.desfazer(); perto(azimute(camera(e, n.desvio).f), 25);
});
test('alinhar antes da primeira leitura da bússola também se mantém', () => { const n = new Norte(), e = eixos(10, 120, 0); n.alinhar(e, 200); assert.ok(n.pronto); n.bussola(eixos(10, 30, 0), 77, 9, -20, 1); perto(azimute(camera(e, n.desvio).f), 200); });
test('rotação da tela: direita e cima acompanham a imagem', () => {
  // aparelho em pé e girado 90° para a esquerda (anti-horário): o topo aponta para a esquerda, a tela informa 90
  // costas para o norte: x do aparelho para cima, y para oeste
  const e = { x: [0, 0, 1], y: [-1, 0, 0], z: [0, -1, 0] }, c = camera(e, 0, 90);
  perto(altura(c.c), 90, 1e-4); perto(azimute(c.d), 90); perto(azimute(c.f), 0);
  const e2 = { x: [0, 0, -1], y: [1, 0, 0], z: [0, -1, 0] }, c2 = camera(e2, 0, 270); perto(altura(c2.c), 90, 1e-4); perto(azimute(c2.d), 90);
  // os mesmos eixos saem dos ângulos do W3C: beta 0, gamma -90 é o topo na horizontal e o lado direito para cima
  const w = eixos(90, 0, -90); perto(altura(w.x), 90, 1e-4); perto(azimute(w.y), 270); perto(azimute(camera(w, 0, 90).f), 0);
});
test('câmera do modo arrastar', () => { const c = cameraPara(135, 20); perto(azimute(c.f), 135); perto(altura(c.f), 20); perto(azimute(c.d), 225); assert.ok(c.c[2] > 0); });
test('guia: direita, esquerda, subir, descer, volta pelo norte', () => {
  assert.equal(guia(350, 10, 20, 40).texto, 'Vire à direita 30° e suba 30°'); assert.equal(guia(20, 40, 350, 10).texto, 'Vire à esquerda 30° e desça 30°'); assert.ok(guia(100, 20, 101, 21).achou);
});
test('direções em palavras', () => { assert.equal(direcao(359), 'norte'); assert.equal(direcao(46), 'nordeste'); assert.equal(direcao(225), 'sudoeste'); });
