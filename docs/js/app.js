import { Catalogo } from './catalogo.js';
import { nasceEPoe, posicao, CEUS } from './astros.js';
import { eixos, camera, cameraPara, azimute, altura, Norte, direcao, guia, norm360, dif180 } from './orientacao.js';
import { declinacao, anoDecimal, WMM_FIM } from './wmm.js';
import { Orbitas, proximaPassagem } from './orbitas.js';
import { Desenho, lua } from './desenho.js';
import { CIDADES } from './cidades.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...filhos) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) k === 'aria' ? Object.entries(v).forEach(([a, b]) => e.setAttribute('aria-' + a, b)) : e[k] = v; e.append(...filhos.filter((f) => f != null)); return e; };
const guardado = { ler(k) { try { return JSON.parse(localStorage.getItem('ceu.' + k)); } catch { return null; } }, por(k, v) { try { localStorage.setItem('ceu.' + k, JSON.stringify(v)); } catch { /* modo privado */ } } };
const num = (n, c = 0) => n.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }).replace('-', '−');
const maiuscula = (s) => s[0].toUpperCase() + s.slice(1);

const cat = new Catalogo(), des = new Desenho($('ceu')), norte = new Norte(), orb = new Orbitas(guardado); cat.definirOrbitas(orb.satelites, orb.cometas);
const est = { modo: null, vista: 'janela', lugar: guardado.ler('lugar'), ceu: guardado.ler('ceu') ?? 'suburbio', decl: 0, eixos: null, suave: null, desvio: null, az: 0, alt: 25, foco: null, alvo: null, alinhando: null, folha: false, evento: 0, constelacao: null, calculo: 0, aberto: 0, movimentoNegado: false };
if (!CEUS[est.ceu]) est.ceu = 'suburbio';

// ---------- permissões e sensores
async function pedirMovimento() {
  const D = window.DeviceOrientationEvent;
  if (!D) return 'sem';
  if (typeof D.requestPermission === 'function') { try { return (await D.requestPermission()) === 'granted' ? 'sim' : 'negado'; } catch { return 'negado'; } }
  return 'sim';
}
const pedirLocal = () => new Promise((ok) => {
  if (!navigator.geolocation) return ok(null);
  navigator.geolocation.getCurrentPosition((p) => ok({ lat: +p.coords.latitude.toFixed(2), lon: +p.coords.longitude.toFixed(2), auto: true }), () => ok(null), { timeout: 12000, maximumAge: 3600000 });
});
function aoGirar(ev) {
  if (ev.alpha == null || ev.beta == null || ev.gamma == null) return;
  const agora = Date.now(), e = eixos(ev.alpha, ev.beta, ev.gamma); est.eixos = e; est.evento = agora;
  if (typeof ev.webkitCompassHeading === 'number') norte.bussola(e, ev.webkitCompassHeading, ev.webkitCompassAccuracy, est.decl, agora);
  else if (ev.absolute || ev.type === 'deviceorientationabsolute') norte.absoluto(est.decl);
  if (est.modo !== 'sensor') usarSensor();
}
function ligarSensor() { addEventListener('ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation', aoGirar); }
function usarSensor() { est.modo = 'sensor'; est.suave = null; $('b-vista').hidden = true; $('b-alinhar').hidden = false; }
function usarDedo() { est.modo = 'arrastar'; $('b-vista').hidden = false; $('b-alinhar').hidden = true; olharParaAlgo(); }
function olharParaAlgo() { const v = [...cat.sistema.slice(1), ...cat.estrelas.slice(0, 12)].find((s) => cat.ver(s).ver && cat.azAlt(s).alt > 12); if (v) { const p = cat.azAlt(v); est.az = p.az; est.alt = p.alt; } else { est.az = est.lugar.lat < 0 ? 180 : 0; est.alt = 35; } }
function porLugar(l) { est.lugar = l; guardado.por('lugar', l); est.decl = declinacao(l.lat, l.lon, anoDecimal(new Date())); const m = norte.alinhado; if (!m) norte.zerar(); recalcular(true); }
function recalcular(ja) { const t = Date.now(); if (!est.lugar || (!ja && t - est.calculo < 2000)) return; est.calculo = t; cat.atualizar(new Date(), est.lugar, est.ceu); }

$('abrir').onclick = async () => {
  $('abrir').disabled = true; $('erro').textContent = '';
  const mov = await pedirMovimento(); est.movimentoNegado = mov === 'negado';
  if (mov === 'sim') ligarSensor();
  let l = est.lugar && !est.lugar.auto ? est.lugar : (await pedirLocal()) ?? est.lugar;
  if (!l) l = await escolherLugar(true);
  $('inicio').hidden = true; $('topo').hidden = $('base').hidden = false; est.aberto = Date.now(); porLugar(l); des.ajustar();
  if (mov === 'sim') setTimeout(() => { if (!est.evento) usarDedo(); }, 1500);
  if (mov !== 'sim') usarDedo(); else if (est.evento) usarSensor(); else { est.modo = 'arrastar'; olharParaAlgo(); $('b-alinhar').hidden = true; }
  acordado(); requestAnimationFrame(quadro); atualizarOrbitas();
};
let trava; async function acordado() { try { trava = await navigator.wakeLock?.request('screen'); } catch { /* sem suporte */ } }
document.addEventListener('visibilitychange', () => { if (!document.hidden && est.aberto) { acordado(); est.suave = null; recalcular(true); atualizarOrbitas(); } });

// ---------- órbitas: única parte com internet, e só para baixar
async function atualizarOrbitas() { if (navigator.onLine === false) return; const novo = await orb.baixar(); orb.limpar(Date.now()); if (novo || orb.satelites.length !== cat.satelites.length || orb.cometas.length !== cat.cometas.length) { cat.definirOrbitas(orb.satelites, orb.cometas); if (est.alvo) est.alvo = cat.porId.get(est.alvo.id) ?? null; if (est.lugar) { recalcular(true); paineis(); } } }
addEventListener('online', () => est.aberto && atualizarOrbitas()); setInterval(() => est.aberto && !document.hidden && atualizarOrbitas(), 1800000);

// ---------- quadro
let antes = 0, ultimoTexto = 0; const anguloTela = () => typeof window.orientation === 'number' ? window.orientation : screen.orientation?.angle ?? 0;
const mistura = (a, b, k) => { const v = [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * k), n = Math.hypot(...v) || 1; return v.map((x) => x / n); };
function cameraAtual(dt) {
  if (est.modo !== 'sensor') return cameraPara(est.az, est.alt);
  const k = 1 - Math.exp(-dt / 70), e = est.eixos, s = est.suave;
  if (!s) est.suave = e; else { const y = mistura(s.y, e.y, k), z0 = mistura(s.z, e.z, k), p = y[0] * z0[0] + y[1] * z0[1] + y[2] * z0[2], z = mistura(z0.map((v, i) => v - y[i] * p), z0.map((v, i) => v - y[i] * p), 0); est.suave = { y, z, x: [y[1] * z[2] - y[2] * z[1], y[2] * z[0] - y[0] * z[2], y[0] * z[1] - y[1] * z[0]] }; }
  const d = norte.desvio; est.desvio = est.desvio === null ? d : norm360(est.desvio + dif180(d - est.desvio) * (1 - Math.exp(-dt / 250)));
  return camera(est.suave, est.desvio, anguloTela());
}
function quadro(t) {
  requestAnimationFrame(quadro); const dt = Math.min(200, t - antes); antes = t; if (est.folha || document.hidden) return;
  const i = performance.now(); recalcular(); cat.moverSatelites(Date.now()); const cam = cameraAtual(dt); est.cam = cam; const az = azimute(cam.f), alt = altura(cam.f);
  if (est.modo === 'sensor') { est.vista = est.vista === 'bussola' ? (alt > -48 ? 'janela' : 'bussola') : alt < -60 ? 'bussola' : 'janela'; est.az = az; est.alt = alt; }
  const topo = $('topo').offsetHeight - 14, base = $('base').offsetHeight - 14;
  if (est.vista === 'bussola') { est.rumo = est.modo === 'sensor' ? azimute(cam.c) : est.az; est.foco = null; des.bussola({ cat, rumo: est.rumo, alvo: est.alvo, topo, base }); }
  else { let angulo; if (est.alvo) { const p = cat.azAlt(est.alvo), d = dif180(p.az - az); if (Math.abs(d) > 70 && Math.abs(alt) < 65) angulo = d > 0 ? 0 : Math.PI; } des.ceu({ cat, cam, foco: est.foco, alvo: est.alvo ?? est.alinhando?.astro, constelacao: est.constelacao, topo, base, angulo }); acharFoco(); }
  if (t - ultimoTexto > 160) { ultimoTexto = t; textos(az, alt); }
  const g = performance.now() - i; (est.tempos ??= []).push(g); if (est.tempos.length > 600) est.tempos.shift();
}
function acharFoco() {
  let melhor = null, nota = Infinity; const R = Math.min(des.L, des.A) * 0.34;
  for (const [it, x, y] of des.naTela) { const d = Math.hypot(x - des.L / 2, y - des.cy); if (d > R || (it.tipo === 'sistema' && it.alt < 0)) continue; const m = Math.max(0, it.mag + (it.penal ?? 0)), n = d * (it.tipo === 'sistema' ? 0.45 : it.tipo === 'meteoro' ? 1 : it.tipo === 'satelite' ? (it.visivel ? 0.5 : 1.2) : 0.6 + m * 0.22 + (m > cat.limiteDesenho ? 1 : 0)) - (it === est.foco ? 10 : 0); if (n < nota) { nota = n; melhor = it; } }
  est.foco = melhor;
}
const frase = (it) => { const p = cat.azAlt(it); return p.alt < 0 ? `Abaixo do horizonte, ${paraO(direcao(p.az))}` : `${Math.round(p.alt)}° de altura, ${direcao(p.az)}`; };
const paraO = (d) => `${d === 'norte' || d === 'sul' ? 'ao' : 'a'} ${d}`;
const classe = (v) => v.cod === 'binoculo' ? 'bin' : v.ver ? 'sim' : 'nao';
const por = (e, s) => { if (e.textContent !== s) e.textContent = s; };
function textos(az, alt) {
  const plano = est.vista === 'bussola', r = plano ? est.rumo : az;
  est.constelacao = !plano && alt > 0 ? cat.constelacaoEm(est.cam.f) : null; const c = est.constelacao && cat.porId.get('c' + est.constelacao);
  por($('rumo'), maiuscula(direcao(r)) + (plano ? ` ${Math.round(r) % 360}°` : '')); por($('rumo2'), plano ? 'Bússola do céu: mais no meio, mais alto' : alt < 0 ? 'Apontando para o chão' : `${Math.round(alt)}° de altura, em ${c.nome}`);
  avisos();
  if (est.alvo) return textoGuia(az, alt); if (est.alinhando) return;
  const f = est.foco ?? c;
  if (plano || !f) { const v = [...cat.satelites.filter((s) => s.proprio && s.visivel), ...cat.sistema.filter((s) => s.id !== 'Sun' && cat.ver(s).ver)].map((s) => s.nome); por($('foco-nome'), plano ? (est.modo === 'sensor' ? 'Erga o celular' : 'Vista de cima') : 'Suba o celular'); por($('foco-onde'), v.length ? 'No céu agora: ' + v.join(', ') : 'Nenhum planeta à vista agora'); por($('foco-ver'), ''); est.painel = null; return; }
  const v = cat.ver(f); est.painel = f; por($('foco-nome'), f.nome); por($('foco-onde'), frase(f)); por($('foco-ver'), v.texto); $('foco-ver').className = classe(v);
}
function avisos() {
  let t = '', f = null; const agora = Date.now(), a = $('aviso');
  if (est.modo === 'arrastar' && est.movimentoNegado && !est.avisoVisto) { t = 'Movimento bloqueado: arraste o céu com o dedo. Toque para saber como liberar.'; f = () => { est.avisoVisto = true; folhaMovimento(); }; }
  else if (est.modo === 'arrastar' && est.aberto && agora - est.aberto > 1500 && !est.avisoVisto) { t = 'Sem sensor de movimento. Arraste o céu com o dedo.'; f = () => { est.avisoVisto = true; }; }
  else if (est.modo === 'sensor' && !est.alinhando && !norte.alinhado) {
    if (!norte.pronto) { const sem = norte.precisao !== null && norte.precisao < 0; t = sem ? 'Bússola sem leitura. Faça um 8 no ar com o celular.' : 'Deite o celular um instante para achar o norte.'; }
    else if (norte.precisao !== null && (norte.precisao < 0 || norte.precisao > 20)) { t = norte.precisao < 0 ? 'Bússola sem leitura. Toque para alinhar com um astro.' : `Bússola imprecisa (±${Math.round(norte.precisao)}°). Toque para alinhar com um astro.`; f = abrirAlinhar; }
    else if (norte.precisao !== null && agora - norte.quando > 300000) t = 'Deite o celular um instante para reacertar o norte.';
  }
  a.hidden = !t; if (t) por(a, t); a.onclick = f;
}

// ---------- guia
function hora(d) { if (!d) return null; const h = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }), z = new Date(), dia = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date(z).setHours(0, 0, 0, 0)) / 864e5); return dia === 0 ? h : dia === 1 ? `amanhã, ${h}` : `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}, ${h}`; }
const alvoDe = (it) => it.tipo === 'sistema' ? it.id : it;
function horarios(it) { if (it.tipo !== 'satelite') { const rs = nasceEPoe(alvoDe(it), new Date(), est.lugar); est.leste = rs.nasce && it.tipo === 'sistema' ? direcao(posicao(it.id, rs.nasce, est.lugar).az) : null; return rs; } const p = proximaPassagem(it, Date.now(), est.lugar, CEUS[est.ceu].lim); est.leste = p && direcao(p.ini.az); return { nasce: p && new Date(p.ini.t), passagem: p }; }
function guiar(it) { fecharFolha(); est.alinhando = null; est.alvo = it; est.rs = horarios(it); paineis(); textoGuia(est.az, est.alt); }
function textoGuia(az, alt) {
  const it = est.alvo, p = cat.azAlt(it);
  if (p.alt < 0) { if (est.rs.nasce && est.rs.nasce < new Date()) est.rs = horarios(it); por($('guia-texto'), `${it.nome}: abaixo do horizonte`); por($('guia-sub'), est.rs.nasce ? `${it.tipo === 'satelite' ? 'Dá para ver' : 'Nasce'} ${/,/.test(hora(est.rs.nasce)) ? '' : 'às '}${hora(est.rs.nasce)}${est.leste ? `, ${paraO(est.leste)}` : ''}` : it.tipo === 'satelite' ? 'Sem passagem visível nos próximos dias' : 'Nunca aparece neste lugar'); return; }
  if (est.vista === 'bussola') { const d = dif180(p.az - est.rumo); por($('guia-texto'), Math.abs(d) < 8 ? (est.modo === 'sensor' ? 'Agora erga o celular' : 'Nesta direção') : `Vire à ${d > 0 ? 'direita' : 'esquerda'} ${Math.round(Math.abs(d))}°`); }
  else por($('guia-texto'), guia(az, alt, p.az, p.alt).texto);
  por($('guia-sub'), it.id === 'Sun' ? 'Sol: olhe só para a tela' : `${it.nome}: ${frase(it)}`);
}
$('guia-fim').onclick = () => { est.alvo = null; paineis(); };
function paineis() { $('foco').hidden = !!(est.alvo || est.alinhando); $('guia').hidden = !est.alvo; $('alinhar').hidden = !est.alinhando; $('nav').hidden = !!est.alinhando; }

// ---------- alinhar
function abrirAlinhar() {
  est.alvo = null; const c = [cat.sistema[1], cat.sistema[0], ...cat.sistema.slice(2), ...cat.estrelas.slice(0, 12)].filter((s) => { const p = cat.azAlt(s); return p.alt > 4 && p.alt < 75 && (s.id === 'Sun' || cat.ver(s).cod === 'olho'); }).slice(0, 7);
  est.alinhando = { lista: c, astro: null }; const cx = $('alinhar-astros'); cx.replaceChildren(...c.map((s) => el('button', { textContent: s.nome, aria: { pressed: false }, onclick: (ev) => { est.alinhando.astro = s; for (const b of cx.children) b.setAttribute('aria-pressed', b === ev.currentTarget); textoAlinhar(); } })));
  $('alinhar-ok').hidden = !c.length; textoAlinhar(); paineis();
}
function textoAlinhar(erro) { const s = est.alinhando.astro; $('alinhar-ok').disabled = !s; $('alinhar-ok').style.opacity = s ? 1 : 0.45; por($('alinhar-texto'), erro ?? (!est.alinhando.lista.length ? 'Nenhum astro bom para alinhar agora. Tente à noite, com a Lua ou um planeta à vista.' : !s ? 'Qual destes você está vendo?' : s.id === 'Sun' ? 'Nunca olhe para o Sol. Olhe para o chão e gire até a sombra do celular cair no seu peito. Aí toque em Alinhar.' : `Aponte as costas do celular para ${s.id === 'Moon' ? 'a Lua' : s.nome}, com a mira em cima, e toque em Alinhar.`)); }
$('alinhar-ok').onclick = () => {
  const s = est.alinhando.astro; if (!s || !est.eixos) return; const p = cat.azAlt(s), a = est.alt;
  if (Math.abs(a - p.alt) > 12) return textoAlinhar(`${s.nome} está a ${Math.round(p.alt)}° de altura e o celular aponta para ${Math.round(a)}°. Confira a mira e tente de novo.`);
  norte.alinhar(est.suave ?? est.eixos, p.az); est.desvio = null; est.alinhando = null; paineis();
};
$('alinhar-fim').onclick = () => { est.alinhando = null; paineis(); };

// ---------- folhas
let aoFechar = null, voltar = null;
function folha(titulo, corpo, { fechar = 'Fechar', fim = null, volta = null } = {}) { est.folha = true; aoFechar = fim; voltar = volta; $('folha-titulo').textContent = titulo; $('folha-fim').textContent = volta ? 'Voltar' : fechar; $('folha-fim').hidden = fechar === null; $('folha-corpo').replaceChildren(...corpo.filter((c) => c != null)); $('folha-corpo').scrollTop = 0; $('folha').hidden = false; $('folha-titulo').tabIndex = -1; $('folha-titulo').focus({ preventScroll: true }); }
function fecharFolha() { est.folha = false; $('folha').hidden = true; voltar = null; const f = aoFechar; aoFechar = null; f?.(); }
$('folha-fim').onclick = () => voltar ? voltar() : fecharFolha();
addEventListener('keydown', (e) => { if (e.key === 'Escape' && est.folha && !$('folha-fim').hidden) $('folha-fim').click(); });

const filtro = { texto: '', tipo: '', visiveis: true, rolagem: 0 };
const TIPOS = [['', 'Tudo'], ['sistema', 'Sistema solar'], ['estrela', 'Estrelas'], ['constelacao', 'Constelações'], ['profundo', 'Céu profundo'], ['satelite', 'Satélites'], ['cometa', 'Cometas'], ['meteoro', 'Meteoros']];
const corPonto = (it) => it.cor && it.tipo === 'sistema' ? it.cor : it.tipo === 'estrela' ? (it.bv < 0.3 ? '#cddcff' : it.bv < 0.9 ? '#fff3dc' : '#ffc78a') : it.tipo === 'profundo' ? '#7fc4b2' : it.tipo === 'meteoro' ? '#ffcf8a' : it.tipo === 'satelite' ? '#8fd0ff' : it.tipo === 'cometa' ? '#bff5e2' : '#7f9bd6';
function folhaCatalogo(manter) {
  if (!manter) filtro.rolagem = 0; recalcular(true);
  const lista = el('ul', { className: 'lista' }), conta = el('p', { className: 'nota', role: 'status' }), mais = el('div'); let achados = [], n = 0;
  const linha = ({ it, ver }) => { const p = cat.azAlt(it), t = it.tipo === 'estrela' ? Math.max(5, 14 - 1.6 * it.mag) : it.tipo === 'sistema' ? 16 : 11; const pt = el('span', { className: 'p' }); pt.style.cssText = `width:${t}px;height:${t}px;background:${it.tipo === 'constelacao' || it.tipo === 'profundo' ? 'none' : corPonto(it)};border:2px solid ${corPonto(it)}`;
    const sub = it.tipo === 'constelacao' ? 'Constelação' : [it.outro, it.tipo === 'sistema' || it.tipo === 'satelite' || (it.tipo === 'estrela' && it.outro) ? '' : cat.constelacaoDe(it)].filter(Boolean).join(' · ');
    return el('li', {}, el('button', { className: 'item', onclick: () => { filtro.rolagem = $('folha-corpo').scrollTop; filtro.n = n; folhaAstro(it, true); } }, pt, el('b', { textContent: it.nome }), el('small', { textContent: sub || it.oque }), el('span', { className: 'd ' + classe(ver), textContent: ver.ver ? (ver.cod === 'binoculo' ? 'Com binóculo' : `${Math.round(p.alt)}°, ${direcao(p.az)}`) : ver.cod === 'abaixo' ? 'Abaixo do horizonte' : ver.cod === 'dia' ? 'Céu claro' : ver.cod === 'baixo' ? 'Muito baixo' : ver.cod === 'sombra' ? 'Na sombra' : 'Fraco demais' }))); };
  const cresce = (q = 60) => { lista.append(...achados.slice(n, n + q).map(linha)); n = Math.min(achados.length, n + q); };
  const buscar = (q) => { achados = cat.buscar(filtro.texto, filtro.tipo, filtro.visiveis); n = 0; lista.replaceChildren(); mais.replaceChildren(); cresce(q); conta.textContent = achados.length ? `${num(achados.length)} ${achados.length === 1 ? 'astro' : 'astros'}` : filtro.tipo === 'meteoro' && !filtro.texto && !cat.meteoros.length ? 'Nenhuma chuva de meteoros ativa hoje.' : filtro.tipo === 'satelite' && !cat.satelites.length ? 'Sem dados recentes de satélites. Abra com internet para baixar.' : filtro.tipo === 'cometa' && !cat.cometas.length ? (orb.dados.cometas ? 'Nenhum cometa ao alcance de binóculo hoje.' : 'Sem dados de cometas. Abra com internet para baixar.') : filtro.visiveis ? 'Nada visível agora com esse filtro.' : 'Nada encontrado.';
    if (!achados.length && filtro.visiveis && !(filtro.tipo === 'satelite' && !cat.satelites.length) && !(filtro.tipo === 'cometa' && !cat.cometas.length)) mais.append(el('button', { textContent: 'Procurar em todo o céu', onclick: () => { filtro.visiveis = false; chave.setAttribute('aria-checked', false); buscar(); } })); };
  const campo = el('input', { type: 'search', placeholder: 'Buscar no céu', value: filtro.texto, autocomplete: 'off', enterKeyHint: 'search', aria: { label: 'Buscar no céu' }, oninput: () => { filtro.texto = campo.value; buscar(); } });
  const tipos = el('div', { className: 'fichas' }, ...TIPOS.map(([k, t]) => el('button', { textContent: t, aria: { pressed: filtro.tipo === k }, onclick: (ev) => { filtro.tipo = k; for (const b of tipos.children) b.setAttribute('aria-pressed', b === ev.currentTarget); buscar(); } })));
  const chave = el('button', { className: 'chave', role: 'switch', aria: { checked: filtro.visiveis }, onclick: () => { filtro.visiveis = !filtro.visiveis; chave.setAttribute('aria-checked', filtro.visiveis); buscar(); } }, 'Visível agora', el('i'));
  folha('Catálogo', [el('div', { className: 'busca' }, campo), tipos, chave, conta, lista, mais]); buscar(manter ? filtro.n : 60); if (manter) $('folha-corpo').scrollTop = filtro.rolagem;
  $('folha-corpo').onscroll = (e) => { const c = e.currentTarget; if (lista.isConnected && n < achados.length && c.scrollTop + c.clientHeight > c.scrollHeight - 700) cresce(); };
}
const dataHora = (ms) => new Date(ms).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
function distancia(it) { if (it.tipo === 'satelite') return it.alt > 0 ? `${num(it.km)} km` : null; if (it.km) return it.km < 1e6 ? `${num(it.km / 1000)} mil km` : `${num(it.km / 1e6)} milhões de km`; if (!it.al) return null; return it.al >= 1e6 ? `${num(it.al / 1e6, it.al % 1e6 ? 1 : 0)} milhões de anos-luz` : `${num(it.al, it.al < 100 && it.al % 1 ? 1 : 0)} anos-luz`; }
const brilho = (m) => `${num(m, 1)} (${m < -3 ? 'fortíssimo' : m < 0.5 ? 'muito forte' : m < 2 ? 'forte' : m < 4 ? 'médio' : m < 6 ? 'fraco' : 'muito fraco'})`;
const diaMes = (s) => s.split('-').reverse().join('/');
function folhaAstro(it, doCatalogo) {
  recalcular(true); const v = cat.ver(it), p = cat.azAlt(it), rs = horarios(it), l = [];
  if (it.outro) l.push(['Também chamado', it.outro]); if (it.id === 'Moon') l.push(['Fase', `${cat.fase.nome}, ${num(it.iluminado * 100)}% iluminada`]); if (it.tipo !== 'constelacao' && it.tipo !== 'satelite') l.push(['Constelação', cat.constelacaoDe(it)]);
  if (it.tipo === 'meteoro') l.push(['Período', `${diaMes(it.inicio)} a ${diaMes(it.fim)}`], ['Pico', diaMes(it.pico)], ['No pico', `até ${it.zhr} por hora, em céu ideal`]); else if (it.tipo === 'satelite' && !it.brilhoCerto) l.push(['Brilho', 'Varia, sem valor oficial']); else if (it.tipo === 'satelite' && !(it.alt > 0 && it.aceso)) { /* o brilho só faz sentido durante a passagem */ } else if (it.tipo !== 'constelacao' && it.sub !== 'NE' && it.id !== 'Sun' && it.id !== 'Moon') l.push(['Brilho (magnitude)', brilho(it.mag)]);
  const d = distancia(it); if (d) l.push(['Distância', d]);
  l.push(['Agora', p.alt < 0 ? 'Abaixo do horizonte' : `${Math.round(p.alt)}° de altura, ${direcao(p.az)}`]);
  if (it.tipo === 'satelite') { const q = rs.passagem; if (q) l.push([it.visivel ? 'Passagem' : 'Próxima passagem', it.visivel ? 'acontecendo agora' : hora(new Date(q.ini.t))], ['Caminho', direcao(q.ini.az) === direcao(q.fim.az) ? direcao(q.ini.az) : `${direcao(q.ini.az)} para ${direcao(q.fim.az)}`], ['Altura máxima', `${Math.round(q.pico.alt)}°`], ['Duração', `${Math.max(1, Math.round((q.fim.t - q.ini.t) / 60000))} min`]); else l.push(['Próxima passagem', 'nenhuma nos próximos dias']); }
  else if (!rs.nasce && !rs.poe) l.push(['Nasce e se põe', p.alt > 0 ? 'Sempre acima do horizonte aqui' : 'Nunca aparece aqui']); else l.push(['Nasce', hora(rs.nasce) ?? 'sem horário'], ['Se põe', hora(rs.poe) ?? 'sem horário']);
  if (it.epoca) l.push(['Dados de', dataHora(it.tipo === 'cometa' ? orb.dados.cometas : it.epoca)]);
  let img = null; if (it.id === 'Moon') { img = el('canvas', { width: 264, height: 264 }); img.style.cssText = 'width:88px;height:88px;display:block;margin:6px 0 10px'; const g = img.getContext('2d'); lua(g, 132, 132, 126, cat.fase.graus, (cat.fase.graus < 180) === (est.lugar.lat < 0) ? Math.PI : 0); }
  folha(it.nome, [img, el('p', { textContent: it.oque + '.' }), it.id === 'Sun' ? el('p', { className: 'alerta', textContent: 'Nunca olhe direto para o Sol, nem com binóculo ou câmera.' }) : null, el('p', { className: 'estado ' + classe(v), textContent: v.texto }), el('dl', {}, ...l.flatMap(([a, b]) => [el('dt', { textContent: a }), el('dd', { textContent: b })])), el('button', { className: 'forte largo', textContent: 'Onde está?', onclick: () => guiar(it) })], { volta: doCatalogo ? () => folhaCatalogo(true) : null });
}
function blocoLugar(aoEscolher) {
  const erro = el('p', { className: 'alerta', role: 'alert', hidden: true }), falha = (t) => { erro.textContent = t; erro.hidden = false; };
  const sel = el('select', { aria: { label: 'Cidade' }, onchange: () => { const c = CIDADES[sel.value]; if (c) aoEscolher({ lat: c[1], lon: c[2], nome: c[0] }); } }, el('option', { value: '', textContent: 'Escolha uma cidade' }), ...CIDADES.map((c, i) => el('option', { value: i, textContent: c[0] })));
  const la = el('input', { inputMode: 'text', placeholder: '-23,55', autocomplete: 'off' }), lo = el('input', { inputMode: 'text', placeholder: '-46,63', autocomplete: 'off' });
  const usar = () => { const f = (s) => s.trim() === '' ? NaN : Number(s.trim().replace(',', '.').replace('−', '-')), a = f(la.value), o = f(lo.value); if (!(Math.abs(a) <= 90) || !(Math.abs(o) <= 180)) return falha('Confira os números. No Brasil, os dois são quase sempre negativos.'); aoEscolher({ lat: a, lon: o, nome: 'Coordenadas digitadas' }); };
  return [sel, el('h3', { textContent: 'Ou digite as coordenadas' }), el('div', { className: 'coord' }, el('label', {}, 'Latitude', la), el('label', {}, 'Longitude', lo)), el('button', { textContent: 'Usar estas coordenadas', onclick: usar }), erro];
}
const escolherLugar = () => new Promise((ok) => { folha('Onde você está?', [el('p', { textContent: 'Sem a localização, escolha a cidade mais perto.' }), ...blocoLugar((l) => { fecharFolha(); ok(l); })], { fechar: null }); });
function folhaAjustes() {
  const l = est.lugar, seg = el('div', { className: 'seg' }, ...Object.entries(CEUS).map(([k, c]) => el('button', { textContent: c.nome, aria: { pressed: est.ceu === k }, onclick: (ev) => { est.ceu = k; guardado.por('ceu', k); for (const b of seg.children) b.setAttribute('aria-pressed', b === ev.currentTarget); recalcular(true); } })));
  const aviso = el('p', { className: 'alerta', hidden: true, textContent: 'Localização bloqueada. No iPhone: Ajustes, Privacidade e Segurança, Serviços de Localização, Sites do Safari.' });
  const mudar = (n) => { porLugar(n); if (est.modo === 'arrastar') olharParaAlgo(); folhaAjustes(); };
  folha('Ajustes', [el('h3', { textContent: 'Seu céu' }), seg, el('p', { className: 'nota', textContent: 'Quanto mais escuro o lugar, mais estrelas aparecem.' }),
    el('h3', { textContent: 'Lugar' }), el('p', { textContent: `${l.nome ?? 'Sua localização'} (${num(l.lat, 2)}; ${num(l.lon, 2)})` }), l.nome ? el('p', { className: 'nota', textContent: 'Os horários seguem o relógio do celular.' }) : null, el('button', { textContent: 'Usar minha localização', onclick: async (ev) => { ev.currentTarget.disabled = true; const b = ev.currentTarget, n = await pedirLocal(); b.disabled = false; n ? mudar(n) : aviso.hidden = false; } }), aviso, el('h3', { textContent: 'Outro lugar' }), ...blocoLugar(mudar),
    norte.alinhado ? el('h3', { textContent: 'Bússola' }) : null, norte.alinhado ? el('button', { textContent: 'Desfazer alinhamento', onclick: () => { norte.desfazer(); est.desvio = null; folhaAjustes(); } }) : null,
    anoDecimal(new Date()) >= WMM_FIM ? el('p', { className: 'alerta', textContent: 'O modelo do norte magnético venceu. A direção pode ter um pequeno erro.' }) : null,
    el('h3', { textContent: 'Satélites e cometas' }), el('p', { textContent: orb.dados.satelites ? `Dados baixados em ${dataHora(orb.dados.satelites)}${cat.satelites.length ? '' : ', velhos demais para usar'}.` : 'Ainda sem dados. Abra com internet para baixar.' }), el('p', { className: 'nota', textContent: 'O download é um arquivo público, igual para todos. Sua localização não é enviada.' }),
    el('h3', { textContent: 'Sobre' }), el('div', { className: 'dupla' }, el('button', { textContent: 'Movimento', onclick: () => folhaMovimento(true) }), el('button', { textContent: 'Créditos', onclick: folhaCreditos }))]);
}
function folhaMovimento(volta) { folha('Liberar o movimento', [el('p', { textContent: 'Sem o sensor, o céu só anda com o dedo. Para liberar no iPhone:' }), el('ol', {}, el('li', { textContent: 'Feche o Céu no bolso por completo.' }), el('li', { textContent: 'Abra de novo e toque em Abrir o céu.' }), el('li', { textContent: 'Quando o iPhone perguntar, toque em Permitir.' })), el('p', { className: 'nota', textContent: 'Se ele não perguntar, apague o ícone, abra a página no Safari e adicione à Tela de Início outra vez.' })], { volta: volta === true ? folhaAjustes : null }); }
function folhaCreditos() {
  const c = (t, d, u) => el('li', {}, el('strong', { textContent: t }), el('br'), d + ' ', el('a', { href: u, target: '_blank', rel: 'noopener noreferrer', textContent: 'Fonte' }));
  folha('Créditos', [el('ul', {}, c('Estrelas', 'HYG Database v4, astronexus. CC BY-SA 4.0, adaptado.', 'https://github.com/astronexus/HYG-Database'), c('Céu profundo', 'OpenNGC, Mattia Verga. CC BY-SA 4.0, adaptado.', 'https://github.com/mattiaverga/OpenNGC'), c('Constelações e Via Láctea', 'd3-celestial, © 2015 Olaf Frohn. Licença BSD.', 'https://github.com/ofrohn/d3-celestial'), c('Cálculo dos astros', 'Astronomy Engine, © 2019-2023 Don Cross. Licença MIT.', 'https://github.com/cosinekitty/astronomy'), c('Norte magnético', 'World Magnetic Model 2025, NOAA/NCEI e BGS. Domínio público.', 'https://www.ncei.noaa.gov/products/world-magnetic-model'), c('Chuvas de meteoros', 'Datas do calendário 2027 da International Meteor Organization.', 'https://www.imo.net'), c('Satélites', 'Órbitas do CelesTrak. Conta do satellite.js, © 2013 Shashwat Kandadai, licença MIT.', 'https://celestrak.org'), c('Cometas', 'Órbitas do IAU Minor Planet Center.', 'https://www.minorplanetcenter.net')), el('p', {}, el('a', { href: 'LICENCAS.txt', target: '_blank', textContent: 'Textos completos das licenças' })), el('p', { className: 'nota', textContent: 'Sua localização não sai do aparelho.' })], { volta: folhaAjustes });
}
$('b-catalogo').onclick = () => folhaCatalogo(); $('b-ajustes').onclick = folhaAjustes; $('b-alinhar').onclick = abrirAlinhar; $('foco').onclick = () => est.painel && folhaAstro(est.painel);
$('b-vista').onclick = () => { est.vista = est.vista === 'bussola' ? 'janela' : 'bussola'; $('b-vista').textContent = est.vista === 'bussola' ? 'Ver o céu' : 'Ver de cima'; };

// ---------- toque
let dedo = null; const tela = $('ceu');
tela.onpointerdown = (e) => { dedo = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY }; tela.setPointerCapture(e.pointerId); };
tela.onpointermove = (e) => { if (!dedo || e.pointerId !== dedo.id) return; const dx = e.clientX - dedo.x, dy = e.clientY - dedo.y; dedo.x = e.clientX; dedo.y = e.clientY; if (est.modo !== 'arrastar') return;
  if (est.vista === 'bussola') { const cx = des.L / 2, cy = des.A / 2, a = (x, y) => Math.atan2(y - cy, x - cx) * 180 / Math.PI; est.az = norm360(est.az - dif180(a(e.clientX, e.clientY) - a(e.clientX - dx, e.clientY - dy))); return; }
  const g = 180 / Math.PI / des.f; est.az = norm360(est.az - dx * g / Math.max(0.25, Math.cos(est.alt * Math.PI / 180))); est.alt = Math.max(-40, Math.min(90, est.alt + dy * g)); };
tela.onpointerup = (e) => { const d = dedo; dedo = null; if (!d || Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 9 || est.alinhando || est.alvo) return; let m = null, md = 32; for (const [it, x, y] of des.naTela ?? []) { const q = Math.hypot(x - e.clientX, y - e.clientY); if (q < md) { md = q; m = it; } } if (m) folhaAstro(m); };
tela.onpointercancel = () => { dedo = null; };
addEventListener('resize', () => des.ajustar());

// ---------- instalação e modo offline
const instalado = matchMedia('(display-mode: standalone)').matches || navigator.standalone; $('instalar').hidden = !!instalado || !/iPhone|iPad/.test(navigator.userAgent);
if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
window.ceu = { est, cat, norte, des }; // usado nos testes
