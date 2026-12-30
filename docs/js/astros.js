// Sistema solar e regras de visibilidade. Também é usado pelo widget do Scriptable.
import { Body, Observer, Equator, Horizon, Illumination, SearchRiseSet, DefineStar, MoonPhase, Refraction, AstroTime } from '../vendor/astronomy.js';
export const SISTEMA = [
  { id: 'Sun', nome: 'Sol', o: 'o', oque: 'A estrela no centro do Sistema Solar', cor: '#ffd75e' },
  { id: 'Moon', nome: 'Lua', o: 'a', oque: 'O satélite natural da Terra', cor: '#f1efe6' },
  { id: 'Mercury', nome: 'Mercúrio', o: 'o', oque: 'O planeta mais perto do Sol', cor: '#cdbfae' },
  { id: 'Venus', nome: 'Vênus', o: 'o', oque: 'O planeta mais brilhante do céu', cor: '#fff3cf' },
  { id: 'Mars', nome: 'Marte', o: 'o', oque: 'O planeta vermelho', cor: '#ff8a5c' },
  { id: 'Jupiter', nome: 'Júpiter', o: 'o', oque: 'O maior planeta do Sistema Solar', cor: '#f6d9ae' },
  { id: 'Saturn', nome: 'Saturno', o: 'o', oque: 'O planeta dos anéis', cor: '#ecd48a' },
  { id: 'Uranus', nome: 'Urano', o: 'o', oque: 'Planeta gigante gelado', cor: '#a5e6e6', optico: 'binóculo' },
  { id: 'Neptune', nome: 'Netuno', o: 'o', oque: 'O planeta mais distante do Sol', cor: '#8fb0ff', optico: 'binóculo ou telescópio' },
];
const KM_UA = 149597870.7;
const obs = (l) => new Observer(l.lat, l.lon, l.alt ?? 0);

/** Azimute e altura aparentes (com refração), magnitude e distância de um astro do Sistema Solar. */
export function posicao(id, data, lugar, refrata = true) {
  const o = obs(lugar), t = new AstroTime(data), q = Equator(Body[id], t, o, true, true), h = Horizon(t, o, q.ra, q.dec, refrata ? 'normal' : null);
  const i = Illumination(Body[id], t);
  return { az: h.azimuth, alt: h.altitude, ar: q.ra * 15, dec: q.dec, mag: i.mag, km: q.dist * KM_UA, iluminado: i.phase_fraction };
}
export const refracao = (alt) => Refraction('normal', alt);

export function faseDaLua(data) {
  const g = MoonPhase(data);
  const nome = g < 7 || g > 353 ? 'Lua nova' : g < 83 ? 'Lua crescente' : g < 97 ? 'Quarto crescente' : g < 173 ? 'Crescente gibosa' : g <= 187 ? 'Lua cheia' : g < 263 ? 'Minguante gibosa' : g < 277 ? 'Quarto minguante' : 'Lua minguante';
  return { graus: g, nome };
}

/** Próximas horas em que nasce e se põe. `alvo` é o id do Sistema Solar ou {ar, dec} em J2000. */
export function nasceEPoe(alvo, data, lugar) {
  let corpo;
  if (typeof alvo === 'string') corpo = Body[alvo];
  else { DefineStar(Body.Star1, norm(alvo.ar) / 15, alvo.dec, 1000); corpo = Body.Star1; }
  const o = obs(lugar), busca = (d) => SearchRiseSet(corpo, o, d, data, 2)?.date ?? null;
  return { nasce: busca(+1), poe: busca(-1) };
}
const norm = (a) => ((a % 360) + 360) % 360;

// --- o que dá para ver
/** Brilho mais fraco visível em cada céu */
export const CEUS = { cidade: { nome: 'Cidade', lim: 3.5 }, suburbio: { nome: 'Subúrbio', lim: 5 }, campo: { nome: 'Campo escuro', lim: 6.5 } };
const CURVA = [[-18, 6.5], [-15, 5.8], [-12, 4.6], [-9, 3], [-6, 1], [-4, -1.5], [-1, -3.5], [0, -5]];
/** Limite imposto pela claridade do Sol */
export function limiteDoSol(alt) {
  if (alt <= -18) return 6.5; if (alt >= 0) return -5;
  for (let i = 1; i < CURVA.length; i++) if (alt <= CURVA[i][0]) { const [a, m] = CURVA[i - 1], [b, n] = CURVA[i]; return m + (n - m) * (alt - a) / (b - a); }
  return -5;
}
export function limiteAgora(ceu, solAlt, luaAlt = -90, luaIlum = 0) {
  const lua = luaAlt > 0 ? 6.5 - 2.2 * luaIlum * Math.min(1, luaAlt / 15) : 6.5;
  return Math.min(CEUS[ceu].lim, limiteDoSol(solAlt), lua);
}
/** Quanto o ar tira de brilho perto do horizonte */
export const extincao = (alt) => alt > 60 ? 0 : 0.2 * (Math.min(12, 1 / Math.max(0.06, Math.sin(alt * Math.PI / 180))) - 1);

/** v: {alt, mag, penal, optico, especial, iluminado}; c: {ceu, limite, solAlt}. Devolve {ver, cod, texto}. */
export function visibilidade(v, c) {
  const nao = (cod, texto) => ({ ver: false, cod, texto });
  if (v.alt < (v.especial === 'sol' ? -0.3 : 0)) return nao('abaixo', 'Abaixo do horizonte');
  if (v.especial === 'sol') return { ver: true, cod: 'olho', texto: 'No céu agora. Nunca olhe direto para o Sol' };
  if (v.especial === 'lua') {
    if (v.iluminado < 0.02) return nao('fraco', 'Lua nova: não dá para ver');
    if (c.solAlt > 0 && v.iluminado < 0.12) return nao('dia', 'Fina demais para ver de dia');
    return { ver: true, cod: 'olho', texto: 'Dá para ver a olho nu' };
  }
  const m = v.mag + (v.penal ?? 0) + extincao(v.alt) * (v.penal ? 1.6 : 1); // luz espalhada sofre mais perto do horizonte
  if (v.alt < 3) return nao('baixo', 'Muito baixo, colado no horizonte');
  if (!v.optico && m <= c.limite) return { ver: true, cod: 'olho', texto: 'Dá para ver a olho nu' };
  if (c.solAlt > 0) return nao('dia', 'Não dá para ver de dia');
  if (c.solAlt < -8 && !v.soOlho && m <= c.limite + (v.optico ? 5 : 3.7)) return { ver: true, cod: 'binoculo', texto: `Só com ${v.optico ?? 'binóculo'}` };
  if (m <= CEUS[c.ceu].lim && c.solAlt > -18) return nao('dia', 'O céu ainda está claro');
  if (v.optico) return nao('optico', `Só com ${v.optico}, em céu escuro`);
  return nao('fraco', c.ceu === 'campo' ? 'Fraco demais agora' : 'Fraco demais para o céu daqui');
}
