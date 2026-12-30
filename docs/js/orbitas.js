// Estação Espacial, satélites brilhantes e cometas. É a única parte que usa a internet:
// baixa dois arquivos públicos, iguais para todo mundo, e faz a conta toda no aparelho. A localização nunca é enviada.
import { json2satrec, sgp4, gstime } from '../vendor/sgp4.js';
import { AstroTime, HelioVector, GeoVector, Body, Rotation_EQJ_EQD, RotateVector, KM_PER_AU } from '../vendor/astronomy.js';
import { limiteDoSol } from './astros.js';
const GR = Math.PI / 180, H = 3600000, DIA = 24 * H;
export const FONTES = {
  satelites: { url: 'https://celestrak.org/NORAD/elements/gp.php?GROUP=visual&FORMAT=csv', cada: 6 * H }, // o CelesTrak atualiza a cada 2 h e pede no máximo um download por atualização
  cometas: { url: 'https://www.minorplanetcenter.net/iau/MPCORB/CometEls.txt', cada: 3 * DIA }, // o arquivo muda uma vez por dia
};
const ESPERA = 2 * H; // depois de um erro, não insiste antes disso
export const VALIDADE = { satelite: 3 * DIA, cometa: 45 * DIA };
const MAG_COMETA = 9; // mais fraco que isso não aparece em binóculo comum

// --- satélites
const CONHECIDOS = { 25544: ['Estação Espacial', -1.8, 'Estação Espacial Internacional, com pessoas a bordo'], 48274: ['Estação Chinesa', -0.3, 'Estação tripulada chinesa, a Tiangong'], 20580: ['Telescópio Hubble', 2, 'Telescópio em órbita desde 1990'] };
export function lerSatelites(csv) {
  const [cab, ...ls] = csv.trim().split(/\r?\n/), col = cab.split(','); if (!col.includes('MEAN_MOTION')) throw new Error('formato inesperado');
  return ls.map((l) => { const c = l.split(','), o = {}; col.forEach((k, i) => { o[k] = /^(OBJECT_NAME|OBJECT_ID|EPOCH|CLASSIFICATION_TYPE)$/.test(k) ? c[i] : Number(c[i]); }); return o; }).filter((o) => o.EPOCH && o.MEAN_MOTION > 0);
}
export function criarSatelite(o) {
  const rec = json2satrec(o), k = CONHECIDOS[o.NORAD_CAT_ID], foguete = /R\/B/.test(o.OBJECT_NAME);
  return { id: 's' + o.NORAD_CAT_ID, tipo: 'satelite', nome: k?.[0] ?? o.OBJECT_NAME, proprio: !!k, outro: k ? o.OBJECT_NAME : '', std: k?.[1] ?? 4, mag: k?.[1] ?? 4, brilhoCerto: !!k, soOlho: true, oque: k?.[2] ?? (foguete ? 'Resto de foguete em órbita' : 'Satélite em órbita da Terra'), epoca: Date.parse(o.EPOCH + 'Z'), rec };
}
/** Leste, norte, cima (km) do satélite visto do lugar, e se o Sol bate nele. */
export function verSatelite(s, ms, lugar, sol) {
  const r = sgp4(s.rec, (ms - s.epoca) / 60000); if (!r?.position || s.rec.error) return null; const p = r.position;
  const st = gstime(ms / 86400000 + 2440587.5), la = lugar.lat * GR, lo = lugar.lon * GR + st, f = 1 / 298.257223563, e2 = f * (2 - f), n = 6378.137 / Math.sqrt(1 - e2 * Math.sin(la) ** 2);
  const x = p.x - n * Math.cos(la) * Math.cos(lo), y = p.y - n * Math.cos(la) * Math.sin(lo), z = p.z - n * (1 - e2) * Math.sin(la);
  const e = -Math.sin(lo) * x + Math.cos(lo) * y, no = -Math.sin(la) * (Math.cos(lo) * x + Math.sin(lo) * y) + Math.cos(la) * z, u = Math.cos(la) * (Math.cos(lo) * x + Math.sin(lo) * y) + Math.sin(la) * z;
  const d = Math.hypot(e, no, u), a = p.x * sol[0] + p.y * sol[1] + p.z * sol[2], fora = Math.sqrt(Math.max(0, p.x ** 2 + p.y ** 2 + p.z ** 2 - a * a)), aceso = a > 0 || fora > 6378;
  const cosF = Math.max(-1, Math.min(1, -(x * sol[0] + y * sol[1] + z * sol[2]) / d)), F = Math.acos(cosF); // ângulo Sol-satélite-pessoa
  return { v: [e / d, no / d, u / d], km: d, alt: Math.asin(u / d) / GR, az: (Math.atan2(e, no) / GR + 360) % 360, aceso, mag: s.std - 15 + 2.5 * Math.log10(d * d / Math.max(0.02, Math.sin(F) + (Math.PI - F) * Math.cos(F))) };
}
/** Direção do Sol no referencial do equador da data */
export function direcaoDoSol(ms) { const t = new AstroTime(new Date(ms)), v = RotateVector(Rotation_EQJ_EQD(t), GeoVector(Body.Sun, t, true)), d = Math.hypot(v.x, v.y, v.z); return [v.x / d, v.y / d, v.z / d]; }
function solAltura(sol, ms, lugar) { const lo = lugar.lon * GR + gstime(ms / 86400000 + 2440587.5), la = lugar.lat * GR; return Math.asin(Math.cos(la) * (Math.cos(lo) * sol[0] + Math.sin(lo) * sol[1]) + Math.sin(la) * sol[2]) / GR; }
/** Próxima passagem visível: acima de 10 graus, iluminada e com céu escuro. Nunca olha além da validade dos dados. */
export function proximaPassagem(s, desde, lugar, limite = 3.5) {
  const fim = Math.min(desde + 5 * DIA, s.epoca + VALIDADE.satelite); let ini = null, pico = null, ult = null, sol = null;
  for (let t = desde, i = 0; t < fim; t += 20000, i++) {
    if (i % 90 === 0) sol = direcaoDoSol(t);
    const q = verSatelite(s, t, lugar, sol); if (!q) return null;
    const ok = q.alt > 10 && q.aceso && q.mag <= Math.min(limite, limiteDoSol(solAltura(sol, t, lugar)));
    if (ok) { ini ??= { t, az: q.az }; ult = { t, az: q.az }; if (!pico || q.alt > pico.alt) pico = { alt: q.alt, az: q.az, mag: q.mag }; }
    else if (ini) { if (ult.t - ini.t >= 40000) return { ini, pico, fim: ult }; ini = pico = null; }
    else if (q.alt < -30) t += 120000;
  }
  return null;
}

// --- cometas: elementos do MPC, órbita de dois corpos
const OBLIQ = 84381.448 / 3600 * GR, K = 0.01720209895;
export function lerCometas(txt) {
  const r = []; for (const l of txt.split('\n')) {
    if (l.length < 150 || /\*/.test(l.slice(0, 20))) continue; const n = (a, b) => parseFloat(l.slice(a, b)), dia = n(22, 29);
    const c = { nome: l.slice(102, 158).trim(), T: Date.UTC(+l.slice(14, 18), +l.slice(19, 21) - 1, 1) + (dia - 1) * DIA, q: n(30, 39), e: n(41, 49), w: n(51, 59), no: n(61, 69), i: n(71, 79), ep: Date.UTC(+l.slice(81, 85), +l.slice(85, 87) - 1, +l.slice(87, 89)), H: n(91, 95), G: n(96, 100) };
    if (c.nome && [c.T, c.q, c.e, c.w, c.no, c.i, c.H, c.G].every(Number.isFinite) && c.q > 0) r.push(c);
  } if (!r.length) throw new Error('formato inesperado'); return r;
}
/** Posição heliocêntrica J2000 equatorial, em UA */
export function helio(c, ms) {
  const dt = (ms - c.T) / DIA, { q, e } = c; let v, r;
  if (Math.abs(e - 1) < 1e-6) { const W = 1.5 * K * dt / Math.sqrt(2 * q ** 3), y = Math.cbrt(W + Math.sqrt(W * W + 1)), s = y - 1 / y; v = 2 * Math.atan(s); r = q * (1 + s * s); }
  else if (e < 1) { const a = q / (1 - e); let M = K * dt / a ** 1.5; M = Math.atan2(Math.sin(M), Math.cos(M)); let E = e > 0.8 ? Math.sign(M || 1) * Math.PI * 0.9 : M; for (let i = 0; i < 200; i++) { const d = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E)); E -= Math.max(-1, Math.min(1, d)); if (Math.abs(d) < 1e-13) break; } v = 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2)); r = a * (1 - e * Math.cos(E)); }
  else { const a = q / (e - 1), M = K * dt / a ** 1.5; let F = Math.asinh(M / e); for (let i = 0; i < 200; i++) { const d = (e * Math.sinh(F) - F - M) / (e * Math.cosh(F) - 1); F -= Math.max(-2, Math.min(2, d)); if (Math.abs(d) < 1e-13) break; } v = 2 * Math.atan2(Math.sqrt(e + 1) * Math.sinh(F / 2), Math.sqrt(e - 1) * Math.cosh(F / 2)); r = a * (e * Math.cosh(F) - 1); }
  const u = v + c.w * GR, O = c.no * GR, I = c.i * GR, x = r * (Math.cos(O) * Math.cos(u) - Math.sin(O) * Math.sin(u) * Math.cos(I)), y = r * (Math.sin(O) * Math.cos(u) + Math.cos(O) * Math.sin(u) * Math.cos(I)), z = r * Math.sin(u) * Math.sin(I);
  return [x, y * Math.cos(OBLIQ) - z * Math.sin(OBLIQ), y * Math.sin(OBLIQ) + z * Math.cos(OBLIQ), r];
}
export function posicaoCometa(c, ms) {
  const t = new AstroTime(new Date(ms)), o = HelioVector(Body.Earth, t); let p = helio(c, ms), d = 0;
  for (let i = 0; i < 2; i++) { d = Math.hypot(p[0] - o.x, p[1] - o.y, p[2] - o.z); p = helio(c, ms - d * 499.004784 * 1000); }
  const x = p[0] - o.x, y = p[1] - o.y, z = p[2] - o.z; d = Math.hypot(x, y, z);
  return { ar: (Math.atan2(y, x) / GR + 360) % 360, dec: Math.asin(z / d) / GR, km: d * KM_PER_AU, mag: c.H + 5 * Math.log10(d) + 2.5 * c.G * Math.log10(p[3]) };
}
/** Só os cometas que ficam ao alcance de um binóculo hoje ou nas próximas semanas; o resto nem é guardado. */
export const cometasClaros = (l, ms, folga = 1.5) => l.filter((c) => Math.abs(ms - c.ep) < 400 * DIA && [0, 15, 30, 45].some((d) => posicaoCometa(c, ms + d * DIA).mag <= MAG_COMETA + folga));

// --- rede e memória do aparelho
export class Orbitas {
  constructor(mem) { this.mem = mem; this.sats = []; this.coms = []; this.ler(); }
  ler() {
    const s = this.mem.ler('satelites'), c = this.mem.ler('cometas'), agora = Date.now(); this.dados = { satelites: s?.quando ?? null, cometas: c?.quando ?? null };
    try { this.sats = lerSatelites(s?.txt ?? '').map(criarSatelite); } catch { this.sats = []; }
    this.coms = (c?.lista ?? []).map((o, i) => ({ id: 'k' + i, tipo: 'cometa', nome: 'Cometa ' + (o.nome.match(/\(([^)]+)\)/)?.[1] ?? o.nome.split('/').slice(1).join('/')), proprio: true, outro: o.nome, penal: 1.5, oque: 'Cometa. O brilho é uma previsão e pode falhar', orb: o, epoca: o.ep }));
    this.limpar(agora);
  }
  /** Esconde o que ficou velho demais para confiar */
  limpar(agora) { this.satelites = this.sats.filter((s) => Math.abs(agora - s.epoca) < VALIDADE.satelite); const c = this.mem.ler('cometas'); this.cometas = c && Math.abs(agora - c.quando) < VALIDADE.cometa ? this.coms.filter((k) => { Object.assign(k, posicaoCometa(k.orb, agora)); return k.mag <= MAG_COMETA; }) : []; }
  async baixar(buscar = fetch) {
    let mudou = false; const agora = Date.now();
    for (const [k, f] of Object.entries(FONTES)) {
      const g = this.mem.ler(k), falha = this.mem.ler(k + '.falha') ?? 0; if ((g && agora - g.quando < f.cada && agora >= g.quando) || (agora - falha < ESPERA && agora >= falha)) continue;
      try {
        this.mem.por(k + '.falha', agora); // vale também para impedir pedidos repetidos se a página for fechada no meio
        const r = await buscar(f.url, { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: AbortSignal.timeout?.(20000) }); if (r.status !== 200) throw new Error(String(r.status)); const t = await r.text();
        if (k === 'satelites') { lerSatelites(t); this.mem.por(k, { quando: agora, txt: t }); } else this.mem.por(k, { quando: agora, lista: cometasClaros(lerCometas(t), agora) });
        this.mem.por(k + '.falha', 0); mudou = true;
      } catch { /* sem internet ou fonte fora do ar: segue com o que já tem */ }
    }
    if (mudou) this.ler(); return mudou;
  }
}
