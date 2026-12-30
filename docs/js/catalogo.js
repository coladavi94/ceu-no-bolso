// Junta todos os catálogos em itens com o mesmo formato e calcula a posição deles no céu.
import { Rotation_EQJ_HOR, Rotation_HOR_EQJ, Observer, AstroTime, Constellation } from '../vendor/astronomy.js';
import { ESTRELAS } from '../dados/estrelas.js';
import { CONSTELACOES } from '../dados/constelacoes.js';
import { CEU_PROFUNDO } from '../dados/ceuprofundo.js';
import { VIA_LACTEA } from '../dados/vialactea.js';
import { METEOROS } from '../dados/meteoros.js';
import { verSatelite, direcaoDoSol } from './orbitas.js';
import { SISTEMA, posicao, refracao, faseDaLua, limiteAgora, visibilidade, CEUS } from './astros.js';
const GR = Math.PI / 180;
export const semAcento = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const TIPOS = { AA: 'Aglomerado aberto de estrelas', AG: 'Aglomerado globular, uma bola de estrelas antigas', NB: 'Nebulosa', GX: 'Galáxia', AN: 'Aglomerado com nebulosa', NE: 'Nebulosa escura: uma mancha sem estrelas', NV: 'Nuvem de estrelas da Via Láctea' };
export const nomeConst = new Map(CONSTELACOES.map((c) => [c[0], c[1]]));

const corEstrela = (bv) => bv < 0 ? 'azulada' : bv < 0.3 ? 'branca' : bv < 0.6 ? 'branco-amarelada' : bv < 0.9 ? 'amarela' : bv < 1.4 ? 'alaranjada' : 'avermelhada';
const unit = (v, i, ar, dec) => { const c = Math.cos(dec * GR); v[i] = Math.cos(ar * GR) * c; v[i + 1] = Math.sin(ar * GR) * c; v[i + 2] = Math.sin(dec * GR); };

/** Chuva ativa na data? Considera períodos que viram o ano. */
export function chuvaAtiva(m, data) {
  const p = (n) => String(n).padStart(2, '0'), h = `${p(data.getMonth() + 1)}-${p(data.getDate())}`;
  return m[1] <= m[2] ? h >= m[1] && h <= m[2] : h >= m[1] || h <= m[2];
}

export class Catalogo {
  constructor(data = new Date()) {
    const anos = (data.getTime() - Date.UTC(2000, 0, 1, 12)) / 31557600000; // movimento próprio desde J2000
    this.estrelas = ESTRELAS.map((e, i) => {
      const dec = e[1] + e[6] * anos / 3.6e6, ar = e[0] + e[5] * anos / 3.6e6 / Math.cos(e[1] * GR);
      return { id: 'e' + i, tipo: 'estrela', nome: e[9] || e[8], proprio: !!e[9], outro: [e[11], e[9] && e[8]].filter(Boolean).join(' · '), ar, dec, mag: e[2], bv: e[3], al: e[4], con: e[7], soOlho: true,
        get oque() { const c = corEstrela(e[3]); return e[10] === 1 ? `Estrela supergigante ${c}` : e[10] === 2 ? `Estrela gigante ${c}` : `Estrela ${c}`; } };
    });
    this.profundo = CEU_PROFUNDO.map((p, i) => ({ id: 'p' + i, tipo: 'profundo', nome: p[5] || p[6], proprio: !!p[5], outro: p[5] ? p[6] : '', ar: p[0], dec: p[1], mag: p[2], con: p[3], sub: p[4], penal: p[7], al: p[8], tam: p[9], oque: TIPOS[p[4]] }));
    this.constelacoes = CONSTELACOES.map((c) => {
      const b = this.estrelas.find((e) => e.con === c[0]);
      return { id: 'c' + c[0], tipo: 'constelacao', nome: c[1], proprio: true, outro: '', sigla: c[0], ar: c[2], dec: c[3], mag: b?.mag ?? 6, con: c[0], tracos: c[4], soOlho: true, oque: `Constelação. A estrela mais brilhante é ${b?.nome}` };
    });
    this.sistema = SISTEMA.map((s) => ({ ...s, tipo: 'sistema', proprio: true, outro: '', corpo: s.id, especial: s.id === 'Sun' ? 'sol' : s.id === 'Moon' ? 'lua' : undefined }));
    this.meteoros = METEOROS.filter((m) => chuvaAtiva(m, data)).map((m, i) => ({ id: 'm' + i, tipo: 'meteoro', nome: m[0], proprio: true, outro: '', ar: m[4], dec: m[5], mag: 2.8, con: m[7], soOlho: true, inicio: m[1], fim: m[2], pico: m[3], zhr: m[6], oque: 'Chuva de meteoros. Eles parecem sair deste ponto' }));
    this.fixos = [...this.estrelas, ...this.profundo, ...this.constelacoes, ...this.meteoros];
    const n1 = this.estrelas.findIndex((e) => e.mag > 1.6);
    this.itens = [...this.sistema, ...this.meteoros, ...this.estrelas.slice(0, n1), ...this.constelacoes, ...this.profundo, ...this.estrelas.slice(n1)];
    this.porId = new Map(this.itens.map((i) => [i.id, i])); this.base = this.itens; this.satelites = []; this.cometas = []; this.instante = 0;
    // vetores: J2000 -> leste, norte, cima
    const n = this.fixos.length; this.j = new Float64Array(n * 3); this.h = new Float32Array(n * 3);
    this.fixos.forEach((f, i) => { f.i = i; unit(this.j, i * 3, f.ar, f.dec); });
    const t = []; for (const c of this.constelacoes) for (const l of c.tracos) for (let k = 2; k < l.length; k += 2) t.push(l[k - 2], l[k - 1], l[k], l[k + 1]);
    this.tj = new Float64Array(t.length / 2 * 3); this.th = new Float32Array(this.tj.length);
    for (let k = 0; k < t.length / 2; k++) unit(this.tj, k * 3, t[k * 2], t[k * 2 + 1]);
    this.donoTraco = []; for (const c of this.constelacoes) for (const l of c.tracos) for (let k = 2; k < l.length; k += 2) this.donoTraco.push(c.sigla);
    const v = VIA_LACTEA.length / 3; this.vj = new Float64Array(v * 3); this.vh = new Float32Array(v * 3); this.vn = new Uint8Array(v);
    for (let k = 0; k < v; k++) { unit(this.vj, k * 3, VIA_LACTEA[k * 3], VIA_LACTEA[k * 3 + 1]); this.vn[k] = VIA_LACTEA[k * 3 + 2]; }
  }

  /** Satélites e cometas entram e saem conforme os dados baixados */
  definirOrbitas(satelites, cometas) {
    this.satelites = satelites; this.cometas = cometas; const n = this.sistema.length, conhecidos = satelites.filter((s) => s.proprio);
    this.itens = [...this.base.slice(0, n), ...conhecidos, ...cometas, ...this.base.slice(n), ...satelites.filter((s) => !s.proprio)]; this.porId = new Map(this.itens.map((i) => [i.id, i])); this.instante = 0;
  }
  /** Um satélite cruza o céu em minutos: calcula a cada segundo e desliza entre as duas posições. */
  moverSatelites(ms) {
    if (!this.satelites.length || !this.lugar) return;
    if (!(ms >= this.instante && ms < this.instante + 1000)) {
      this.instante = ms; for (const s of this.satelites) { const a = verSatelite(s, ms, this.lugar, this.dirSol), b = a && verSatelite(s, ms + 1000, this.lugar, this.dirSol); s.a = b ? a.v : [0, 0, -1]; s.b = b ? b.v : [0, 0, -1]; if (b) { s.km = a.km; s.mag = a.mag; s.aceso = a.aceso; } }
    }
    const k = (ms - this.instante) / 1000; for (const s of this.satelites) { const v = [0, 1, 2].map((i) => s.a[i] + (s.b[i] - s.a[i]) * k), n = Math.hypot(...v) || 1; s.v = v.map((x) => x / n); s.alt = Math.asin(Math.max(-1, Math.min(1, s.v[2]))) / GR; s.az = (Math.atan2(s.v[0], s.v[1]) / GR + 360) % 360; if (k === 0) s.visivel = this.ver(s).ver; }
  }

  /** Recalcula tudo para uma data, um lugar e a escuridão do céu. */
  atualizar(data, lugar, ceu) {
    const o = new Observer(lugar.lat, lugar.lon, 0), t = new AstroTime(data), r = Rotation_EQJ_HOR(t, o).rot;
    // a biblioteca devolve norte, oeste, cima; aqui usamos leste, norte, cima
    const passa = (de, para, refrata) => {
      for (let k = 0; k < de.length; k += 3) {
        const x = de[k], y = de[k + 1], z = de[k + 2];
        let e = -(r[0][1] * x + r[1][1] * y + r[2][1] * z), n = r[0][0] * x + r[1][0] * y + r[2][0] * z, u = r[0][2] * x + r[1][2] * y + r[2][2] * z;
        if (refrata && u > -0.03 && u < 0.5) { const a = Math.asin(u), b = a + refracao(a / GR) * GR, q = Math.cos(b) / Math.cos(a); e *= q; n *= q; u = Math.sin(b); }
        para[k] = e; para[k + 1] = n; para[k + 2] = u;
      }
    };
    passa(this.j, this.h, true); passa(this.tj, this.th, true); passa(this.vj, this.vh, false);
    for (const s of this.sistema) { Object.assign(s, posicao(s.corpo, data, lugar)); const c = Math.cos(s.alt * GR); s.v = [Math.sin(s.az * GR) * c, Math.cos(s.az * GR) * c, Math.sin(s.alt * GR)]; }
    for (const c of this.cometas) { const e = [0, 0, 0], q = new Float64Array(3); unit(q, 0, c.ar, c.dec); passa(q, e, true); c.v = e; c.alt = Math.asin(Math.max(-1, Math.min(1, e[2]))) / GR; c.az = (Math.atan2(e[0], e[1]) / GR + 360) % 360; }
    this.dirSol = direcaoDoSol(data.getTime());
    const [sol, lua] = this.sistema;
    this.data = data; this.lugar = lugar; this.fase = faseDaLua(data); this.inversa = Rotation_HOR_EQJ(t, o).rot;
    this.limiteDesenho = CEUS[ceu].lim; this.claro = 0.35 + 0.65 * Math.max(0, Math.min(1, -sol.alt / 12)); // de dia as estrelas ficam apagadas
    this.ctx = { ceu, solAlt: sol.alt, limite: limiteAgora(ceu, sol.alt, lua.alt, lua.iluminado) };
    this.instante = 0; this.moverSatelites(data.getTime());
  }
  vetor(it) { return it.v ?? [this.h[it.i * 3], this.h[it.i * 3 + 1], this.h[it.i * 3 + 2]]; }
  azAlt(it) { if (it.v) return { az: it.az, alt: it.alt }; const v = this.vetor(it); return { az: (Math.atan2(v[0], v[1]) / GR + 360) % 360, alt: Math.asin(Math.max(-1, Math.min(1, v[2]))) / GR }; }
  ver(it) {
    if (it.tipo === 'satelite' && it.v[2] > 0 && !it.aceso) return { ver: false, cod: 'sombra', texto: 'Na sombra da Terra, apagado' };
    const { alt } = this.azAlt(it), r = visibilidade({ ...pega(it), alt }, this.ctx);
    if (r.ver && it.tipo === 'constelacao') { if (alt < 10) return { ver: false, cod: 'baixo', texto: 'Muito baixa no horizonte' }; return { ...r, texto: 'Dá para ver agora' }; }
    if (r.ver && it.tipo === 'meteoro') return { ...r, texto: 'Dá para ver meteoros agora' };
    return r;
  }
  /** Constelação na direção de um vetor leste-norte-cima */
  constelacaoEm(v) {
    const r = this.inversa, a = v[1], b = -v[0], c = v[2];
    const x = r[0][0] * a + r[1][0] * b + r[2][0] * c, y = r[0][1] * a + r[1][1] * b + r[2][1] * c, z = r[0][2] * a + r[1][2] * b + r[2][2] * c;
    return Constellation(((Math.atan2(y, x) / GR + 360) % 360) / 15, Math.asin(Math.max(-1, Math.min(1, z))) / GR).symbol;
  }
  constelacaoDe(it) {
    if (it.con) return nomeConst.get(it.con);
    return nomeConst.get(this.constelacaoEm(it.v));
  }
  /** Busca sem exigir acento. Todas as palavras precisam aparecer. */
  buscar(texto, tipo, soVisiveis) {
    const p = semAcento(texto).split(/\s+/).filter(Boolean), junto = p.join('');
    const r = [];
    for (const it of this.itens) {
      if (tipo && it.tipo !== tipo) continue;
      if (p.length) {
        it.chave ??= semAcento(`${it.nome} ${it.outro} ${nomeConst.get(it.con) ?? ''}`);
        if (!p.every((w) => it.chave.includes(w)) && !(junto.length > 1 && it.chave.replace(/\s/g, '').includes(junto))) continue;
      }
      const ver = this.ver(it); if (soVisiveis && !ver.ver) continue;
      r.push({ it, ver, peso: p.length && (' ' + it.chave).includes(' ' + p[0]) ? 0 : 1 });
    }
    if (p.length) r.sort((a, b) => a.peso - b.peso);
    return r;
  }
}
const pega = (it) => ({ mag: it.mag, penal: it.penal, optico: it.optico, especial: it.especial, iluminado: it.iluminado, soOlho: it.soOlho });
