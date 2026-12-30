import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { createHash } from 'node:crypto';
import { posicao } from '../docs/js/astros.js'; import { direcao } from '../docs/js/orientacao.js';
const cod = readFileSync(new URL('../widget/ceu-no-bolso.js', import.meta.url), 'utf8');
// imita só a parte documentada do Scriptable que o script usa; qualquer outra coisa dá erro
async function rodar(familia, quando, { gps = true, pagina } = {}) {
  const textos = []; let posto = null, cheio = {};
  class Texto { constructor(t) { textos.push(t); } } class Pilha { addText(t) { return new Texto(t); } addSpacer() {} addStack() { return new Pilha(); } layoutHorizontally() {} centerAlignContent() {} }
  class ListWidget extends Pilha { setPadding() {} async presentMedium() {} }
  class Data extends Date { constructor(...a) { a.length ? super(...a) : super(quando); } static now() { return +new Date(quando); } }
  const G = { ListWidget, LinearGradient: class {}, Color: class { constructor(h) { assert.match(h, /^#[0-9a-f]{6}$/); } }, Font: { boldSystemFont() {}, systemFont() {}, semiboldSystemFont() {} }, Date: Data,
    Location: { setAccuracyToThreeKilometers() {}, async current() { if (!gps) throw new Error('sem'); return { latitude: -23.55, longitude: -46.63 }; } }, Keychain: { set(k, v) { cheio[k] = v; }, get: (k) => cheio[k], contains: (k) => k in cheio },
    config: { runsInWidget: true, widgetFamily: familia }, Script: { setWidget(w) { posto = w; }, complete() {} } };
  const f = Object.getPrototypeOf(async () => {}).constructor; await new f(...Object.keys(G), pagina === undefined ? cod : cod.replace(/const PAGINA = ".*";/, `const PAGINA = "${pagina}";`))(...Object.values(G)); return { textos, w: posto };
}
test('widget médio à noite: planetas, direção e altura certas', async () => { const q = '2026-12-31T03:00:00Z', { textos, w } = await rodar('medium', q); console.log(textos); const p = posicao('Jupiter', new Date(q), { lat: -23.55, lon: -46.63 }); assert.ok(textos.includes('Júpiter')); assert.ok(textos.includes(`${direcao(p.az)}, ${Math.round(p.alt)}° de altura`)); assert.ok(w.refreshAfterDate > new Date(q)); });
test('widget pequeno', async () => { const { textos } = await rodar('small', '2026-12-31T03:00:00Z'); console.log(textos); assert.ok(textos.some((t) => /° alt\.$/.test(t))); });
test('de dia diz quando aparece o próximo', async () => { const { textos } = await rodar('medium', '2026-12-30T15:00:00Z'); console.log(textos); assert.ok(textos.includes('De dia não dá para ver')); assert.ok(textos.some((t) => /a partir das \d\d:\d\d/.test(t))); });
test('sem GPS nem lugar guardado explica o que fazer', async () => { const { textos } = await rodar('small', '2026-12-31T03:00:00Z', { gps: false }); assert.equal(textos[0], 'Sem localização'); });
test('o toque abre a página quando o endereço existe', async () => { assert.equal((await rodar('small', '2026-12-31T03:00:00Z', { pagina: '' })).w.url, undefined); assert.equal((await rodar('small', '2026-12-31T03:00:00Z', { pagina: 'https://exemplo.test/a/' })).w.url, 'https://exemplo.test/a/'); });
test('sw.js está em dia com os arquivos de docs/', async () => { const antes = readFileSync('docs/sw.js', 'utf8'); await import('../scripts/montar.mjs'); assert.equal(readFileSync('docs/sw.js', 'utf8'), antes, 'rode npm run montar'); });
