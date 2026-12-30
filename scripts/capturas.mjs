// Abre a página num Chrome com tela de iPhone, dentro de uma subpasta, com sensores simulados, e grava capturas/.
// Uso: node scripts/capturas.mjs [parte da cena ...]   As cenas rodam em paralelo, três por vez.
import { chromium, webkit } from 'playwright-core'; import { createServer } from 'node:http'; import { readFileSync, existsSync, mkdirSync, statSync } from 'node:fs'; import { extname, join } from 'node:path';
import { declinacao, anoDecimal } from '../docs/js/wmm.js'; import { cameraPara } from '../docs/js/orientacao.js'; import { Catalogo } from '../docs/js/catalogo.js';
const TIPO = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json' };
const srv = createServer((q, r) => { let c = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (!c.startsWith('/ceu-no-bolso/')) { r.writeHead(404).end(); return; } c = join('docs', c.slice(14) || 'index.html'); if (!existsSync(c) || statSync(c).isDirectory()) { r.writeHead(404).end(); return; } r.writeHead(200, { 'content-type': TIPO[extname(c)] ?? 'application/octet-stream' }).end(readFileSync(c)); });
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok)); const URL0 = `http://127.0.0.1:${srv.address().port}/ceu-no-bolso/`; mkdirSync('capturas', { recursive: true });
const SP = { latitude: -23.55, longitude: -46.63 }, L = { lat: SP.latitude, lon: SP.longitude }, NOITE = '2026-12-31T04:00:00Z', ABRIL = '2027-04-07T01:00:00Z', DIA = '2026-12-30T17:00:00Z';
const WK = process.env.NAVEGADOR === 'webkit', PASTA = WK ? 'capturas/webkit' : 'capturas'; mkdirSync(PASTA, { recursive: true });
const b = WK ? await webkit.launch() : await chromium.launch({ channel: 'chrome' }); const problemas = [];
// O antivírus do computador de teste injeta um script nas páginas http e mexe na política de segurança. Não é da página.
const ANTIVIRUS = /kaspersky-labs\.com|directive 'base-uri' contains/;
export function alvo(quando, nome) { const c = new Catalogo(new Date(quando)); c.atualizar(new Date(quando), L, 'campo'); return c.azAlt(c.itens.find((i) => i.nome === nome)); }
async function abrir({ quando = NOITE, mov = 'granted', gps = true, tela = { width: 393, height: 852 }, precisao = 8, angulo = 0, ceu } = {}) {
  const cx = await b.newContext({ viewport: tela, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', geolocation: gps ? SP : undefined, permissions: gps ? ['geolocation'] : [], userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1' });
  const p = await cx.newPage(); p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !ANTIVIRUS.test(m.text()) && problemas.push(m.text())); p.on('pageerror', (e) => problemas.push(String(e))); p.on('response', (r) => r.status() >= 400 && problemas.push(r.status() + ' ' + r.url())); p.on('request', (r) => { if (!r.url().startsWith(URL0) && !r.url().startsWith('data:') && !ANTIVIRUS.test(r.url())) problemas.push('chamada para fora: ' + r.url()); });
  await p.clock.setFixedTime(new Date(quando));
  await p.addInitScript(({ mov, precisao, angulo, ceu, gps }) => {
    delete window.ondeviceorientationabsolute; for (const o of [Window.prototype, window]) delete o.ondeviceorientationabsolute; // o iPhone não tem
    window.DeviceOrientationEvent ??= class {}; DeviceOrientationEvent.requestPermission = async () => { if (navigator.userActivation && !navigator.userActivation.isActive) throw new Error('fora do toque'); return mov; };
    if (!gps) navigator.geolocation.getCurrentPosition = (_, f) => f({ code: 1 });
    Object.defineProperty(window, 'orientation', { get: () => angulo }); if (ceu) localStorage.setItem('ceu.ceu', JSON.stringify(ceu));
    let s = null; window.girar = (a, bb, g, h) => { s = [a, bb, g, h]; };
    setInterval(() => { if (!s) return; const e = new Event('deviceorientation'); Object.assign(e, { alpha: s[0], beta: s[1], gamma: s[2], absolute: false, webkitCompassHeading: s[3], webkitCompassAccuracy: precisao }); dispatchEvent(e); }, 33);
  }, { mov, precisao, angulo, ceu, gps });
  await p.goto(URL0); return p;
}
const ZERO = 137, decl = (q) => declinacao(L.lat, L.lon, anoDecimal(new Date(q))), n = (a) => ((a % 360) + 360) % 360;
/** Aponta as costas do celular: primeiro calibra deitado, depois ergue. heading é magnético, como no iPhone. */
async function apontar(p, quando, az, alt, sobe = true) { const h = n(az - decl(quando)); await p.evaluate((a) => girar(...a), [n(ZERO - az), 20, 0, h]); await p.waitForTimeout(500); if (sobe) { await p.evaluate((a) => girar(...a), [n(ZERO - az), 90 + alt, 0, alt > 0 ? n(h + 180) : h]); await p.waitForTimeout(900); } }
const foto = (p, nome) => p.screenshot({ path: `${PASTA}/${nome}.png` });
const comecar = async (p) => { await p.click('#abrir'); await p.waitForSelector('#base:not([hidden])'); await p.waitForTimeout(100); };
const verNoCentro = async (p, nome) => { const t = await p.textContent('#foco-nome'); if (t !== nome) problemas.push(`centro: esperado ${nome}, veio ${t}`); };
const CENAS = {
  '01-inicio': async (n) => { const p = await abrir(); await foto(p, n); },
  '02-planeta-no-centro': async (n) => { const p = await abrir(), a = alvo(NOITE, 'Júpiter'); await comecar(p); await apontar(p, NOITE, a.az, a.alt); await verNoCentro(p, 'Júpiter'); await foto(p, n); },
  '03-bussola-deitada': async (n) => { const p = await abrir(); await comecar(p); await apontar(p, NOITE, 40, 0, false); await foto(p, n); },
  '04-guia-ate-astro': async (n) => { const p = await abrir(), a = alvo(NOITE, 'Júpiter'); await comecar(p); await apontar(p, NOITE, a.az - 45, a.alt - 15); await p.click('#b-catalogo'); await p.click('.item:has-text("Júpiter")'); await p.click('text=Onde está?'); await p.waitForTimeout(400); await foto(p, n); await apontar(p, NOITE, a.az, a.alt); await foto(p, n + '-chegou'); if (await p.textContent('#guia-texto') !== 'Está aí!') problemas.push('guia não chegou'); },
  '05-guia-abaixo-do-horizonte': async (n) => { const p = await abrir(); await comecar(p); await apontar(p, NOITE, 90, 20); await p.click('#b-catalogo'); await p.click('[role=switch]'); await p.click('.item:has-text("Vênus")'); await p.waitForTimeout(150); await foto(p, n + '-ficha'); await p.click('text=Onde está?'); await p.waitForTimeout(400); await foto(p, n); },
  '06-movimento-negado': async (n) => { const p = await abrir({ mov: 'denied' }); await comecar(p); await p.waitForTimeout(500); await foto(p, n); const az = await p.evaluate(() => ceu.est.az); await p.mouse.move(200, 400); await p.mouse.down(); await p.mouse.move(120, 440, { steps: 5 }); await p.mouse.up(); if (await p.evaluate(() => ceu.est.az) === az) problemas.push('arrastar não moveu'); await p.click('#aviso'); await foto(p, n + '-ajuda'); },
  '07-localizacao-negada': async (n) => { const p = await abrir({ gps: false }); await p.click('#abrir'); await p.waitForSelector('#folha:not([hidden])'); await foto(p, n); await p.fill('.coord label:nth-child(1) input', '-23,55'); await p.fill('.coord label:nth-child(2) input', '-46,63'); await p.click('text=Usar estas coordenadas'); await p.waitForSelector('#base:not([hidden])'); const l = await p.evaluate(() => ceu.est.lugar.lat); if (l !== -23.55) problemas.push('coordenadas ' + l); },
  '08-cruzeiro-do-sul': async (n) => { const p = await abrir({ quando: ABRIL, ceu: 'campo' }), a = alvo(ABRIL, 'Mimosa'); await comecar(p); await apontar(p, ABRIL, a.az, a.alt - 2); await foto(p, n); },
  '09-catalogo-busca': async (n) => { const p = await abrir({ quando: ABRIL, ceu: 'campo' }); await comecar(p); await apontar(p, ABRIL, 180, 30); await p.click('#b-catalogo'); await p.waitForTimeout(200); await foto(p, n + '-tudo'); await p.fill('input[type=search]', 'orion'); await p.waitForTimeout(200); await foto(p, n); },
  '10-ficha': async (n) => { const p = await abrir({ quando: ABRIL, ceu: 'campo' }); await comecar(p); await apontar(p, ABRIL, 180, 30); await p.click('#b-catalogo'); await p.fill('input[type=search]', 'omega centauri'); await p.click('.item'); await p.waitForTimeout(150); await foto(p, n); await p.click('#folha-fim'); await p.fill('input[type=search]', 'lua'); await p.click('[role=switch]'); await p.click('.item >> nth=0'); await p.waitForTimeout(150); await foto(p, n + '-lua'); },
  '11-cidade': async (n) => { const p = await abrir({ quando: ABRIL, ceu: 'cidade' }); await comecar(p); await apontar(p, ABRIL, 165, 38); await foto(p, n); },
  '11-campo-escuro': async (n) => { const p = await abrir({ quando: ABRIL, ceu: 'campo' }); await comecar(p); await apontar(p, ABRIL, 165, 38); await foto(p, n); },
  '12-bussola-imprecisa-e-alinhar': async (n) => { const p = await abrir({ precisao: 38 }), a = alvo(NOITE, 'Júpiter'); await comecar(p); await apontar(p, NOITE, a.az + 25, a.alt); await foto(p, n); await p.click('#aviso'); await p.click('#alinhar-astros button:has-text("Júpiter")'); await p.waitForTimeout(300); await foto(p, n + '-2'); await p.click('#alinhar-ok'); await p.waitForTimeout(500); await verNoCentro(p, 'Júpiter'); },
  '13-de-dia': async (n) => { const p = await abrir({ quando: DIA }), a = alvo(DIA, 'Sol'); await comecar(p); await apontar(p, DIA, a.az - 12, Math.min(75, a.alt - 12)); await foto(p, n); },
  '14-horizonte': async (n) => { const p = await abrir({ ceu: 'campo' }); await comecar(p); await apontar(p, NOITE, 60, 8); await foto(p, n); },
  '15-paisagem': async (n) => { const p = await abrir({ tela: { width: 852, height: 393 }, angulo: 90 }), a = alvo(NOITE, 'Júpiter'); await comecar(p); await apontar(p, NOITE, a.az, a.alt, false); await p.evaluate((x) => girar(...x), angulos(a.az, a.alt)); await p.waitForTimeout(900); await verNoCentro(p, 'Júpiter'); await foto(p, n); },
  '16-ajustes-e-creditos': async (n) => { const p = await abrir(); await comecar(p); await apontar(p, NOITE, 60, 20); await p.click('#b-ajustes'); await foto(p, n); await p.click('text=Créditos'); await foto(p, n + '-2'); },
  '17-meteoros': async (n) => { const q = '2026-12-31T07:40:00Z', p = await abrir({ quando: q, ceu: 'campo' }); await comecar(p); await apontar(p, q, 20, 15); await p.click('#b-catalogo'); await p.click('text=Meteoros'); await p.click('[role=switch]'); await p.click('.item'); await p.waitForTimeout(150); await foto(p, n); },
  '18-se-pequeno': async (n) => { const p = await abrir({ tela: { width: 320, height: 568 } }); await foto(p, n + '-inicio'); const a = alvo(NOITE, 'Júpiter'); await comecar(p); await apontar(p, NOITE, a.az, a.alt); await foto(p, n); },
  '19-desempenho': async () => {
    const p = await abrir({ quando: ABRIL, ceu: 'campo' }); await comecar(p); await apontar(p, ABRIL, 165, 38); const c = await p.context().newCDPSession(p);
    for (const taxa of [1, 4, 6]) { await c.send('Emulation.setCPUThrottlingRate', { rate: taxa }); const r = await p.evaluate(async () => { ceu.est.tempos = []; let a = 0; const q = [], t0 = performance.now(); let u = t0; await new Promise((ok) => { const f = (t) => { q.push(t - u); u = t; a += 0.7; girar(300 - a, 128 + 8 * Math.sin(a / 20), 0, 0); t - t0 > 4000 ? ok() : requestAnimationFrame(f); }; requestAnimationFrame(f); }); const s = ceu.est.tempos.sort((x, y) => x - y), i = q.sort((x, y) => x - y); return { quadros: q.length, desenho: s[s.length >> 1], desenho95: s[Math.floor(s.length * 0.95)], intervalo95: i[Math.floor(i.length * 0.95)] }; }); console.log(`CPU ${taxa}x mais lenta: ${(r.quadros / 4).toFixed(0)} quadros/s, conta e desenho por quadro: mediana ${r.desenho.toFixed(1)} ms, 95% até ${r.desenho95.toFixed(1)} ms`); if (taxa === 4 && r.desenho95 > 16.7) problemas.push('lento com CPU 4x: ' + r.desenho95); }
  },
  '20-offline': async (n) => { const p = await abrir({ quando: ABRIL }); await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await p.context().setOffline(true); await p.reload(); await comecar(p); await apontar(p, ABRIL, 180, 40); await foto(p, n); const c = await p.evaluate(() => navigator.serviceWorker.controller !== null); if (!c) problemas.push('sem service worker'); console.log('offline: abriu e desenhou', await p.textContent('#rumo2')); },
};
/** Ângulos do W3C para o aparelho em paisagem, topo para a esquerda (tela informa 90). Fórmulas do WebKit. */
function angulos(az, alt) {
  const c = cameraPara(az + 360 - ZERO, alt), x = c.c, y = c.d.map((v) => -v), z = c.f.map((v) => -v), g = 180 / Math.PI;
  return z[2] > 0 ? [n(Math.atan2(-y[0], y[1]) * g), Math.asin(y[2]) * g, Math.atan2(-x[2], z[2]) * g, 0] : [n(Math.atan2(y[0], -y[1]) * g), (-Math.asin(y[2]) + (Math.asin(y[2]) <= 0 ? -Math.PI : Math.PI)) * g, Math.atan2(x[2], -z[2]) * g, 0];
}
const quer = process.argv.slice(2), fila = Object.entries(CENAS).filter(([k]) => k !== '19-desempenho' && (!quer.length || quer.some((q) => k.includes(q))));
await Promise.all([0, 1, 2].map(async () => { for (let c; (c = fila.shift());) { try { await c[1](c[0]); } catch (e) { problemas.push(c[0] + ': ' + e.message.split('\n').slice(0, 4).join(' ')); } } }));
if (!WK && (!quer.length || quer.some((q) => '19-desempenho'.includes(q)))) await CENAS['19-desempenho'](); // sozinho, para a medida valer
await b.close(); srv.close(); console.log(problemas.length ? 'PROBLEMAS:\n' + problemas.join('\n') : 'Nenhum erro, nenhum 404 e nenhuma chamada para fora.'); process.exit(problemas.length ? 1 : 0);
