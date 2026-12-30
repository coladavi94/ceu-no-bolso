// Orientação do aparelho. Tudo em vetores leste-norte-cima (ENU).
// A matriz vem de alpha/beta/gamma (W3C, Z-X'-Y''). No iPhone o alpha não aponta para o norte:
// a bússola só entra para descobrir esse desvio, e só em posições em que ela é confiável.
const GR = Math.PI / 180;
export const norm360 = (a) => ((a % 360) + 360) % 360;
export const dif180 = (a) => norm360(a + 180) - 180;

/** Colunas da matriz: eixos do aparelho (x direita, y topo, z saindo da tela) no referencial do alpha. */
export function eixos(alpha, beta, gamma) {
  const cA = Math.cos(alpha * GR), sA = Math.sin(alpha * GR), cB = Math.cos(beta * GR), sB = Math.sin(beta * GR), cG = Math.cos(gamma * GR), sG = Math.sin(gamma * GR);
  return {
    x: [cA * cG - sA * sB * sG, sA * cG + cA * sB * sG, -cB * sG],
    y: [-sA * cB, cA * cB, sB],
    z: [cA * sG + sA * sB * cG, sA * sG - cA * sB * cG, cB * cG],
  };
}
export const azimute = (v) => norm360(Math.atan2(v[0], v[1]) / GR);
export const altura = (v) => Math.asin(Math.max(-1, Math.min(1, v[2]))) / GR;
export function vetor(az, alt) { const c = Math.cos(alt * GR); return [Math.sin(az * GR) * c, Math.cos(az * GR) * c, Math.sin(alt * GR)]; }
/** Gira em torno da vertical, somando `d` graus ao azimute. */
export function girar(v, d) { const c = Math.cos(d * GR), s = Math.sin(d * GR); return [v[0] * c + v[1] * s, v[1] * c - v[0] * s, v[2]]; }
const soma = (a, ka, b, kb) => [a[0] * ka + b[0] * kb, a[1] * ka + b[1] * kb, a[2] * ka + b[2] * kb];

/** Câmera (direita, cima, frente = costas do aparelho) já com a rotação da tela e o desvio do norte. */
export function camera(e, desvio = 0, tela = 0) {
  const c = Math.cos(tela * GR), s = Math.sin(tela * GR);
  return { d: girar(soma(e.x, c, e.y, -s), desvio), c: girar(soma(e.x, s, e.y, c), desvio), f: girar(soma(e.z, -1, e.z, 0), desvio) };
}
export function cameraPara(az, alt) { return { d: vetor(az + 90, 0), c: alt > 89.9 ? vetor(az + 180, 0) : vetor(az, alt + 90), f: vetor(az, alt) }; }

/** A bússola do iPhone mede para onde aponta o TOPO do aparelho. Perto ou além da vertical isso vira ao contrário. */
export const bussolaConfiavel = (e) => Math.hypot(e.y[0], e.y[1]) > 0.5 && e.z[2] > 0.3;

export class Norte {
  constructor() { this.zerar(); }
  zerar() { this.base = null; this.extra = 0; this.precisao = null; this.quando = 0; this.alinhado = false; }
  get desvio() { return norm360((this.base ?? 0) + this.extra); }
  get pronto() { return this.base !== null || this.alinhado; }
  /** heading magnético em graus, precisão em graus (negativa = sem leitura), declinação leste positiva */
  bussola(e, heading, precisao, decl, agora = Date.now()) {
    this.precisao = precisao;
    if (!(heading >= 0) || !(precisao >= 0) || !bussolaConfiavel(e)) return false;
    const alvo = norm360(heading + decl - azimute(e.y));
    if (this.base === null) {
      if (this.alinhado) this.extra = dif180(this.extra - alvo); // já alinhado à mão: a bússola não pode mexer no resultado
      this.base = alvo;
    } else {
      const k = 1 - Math.exp(-Math.max(0, Math.min(1000, agora - this.quando)) / 1500);
      this.base = norm360(this.base + dif180(alvo - this.base) * k);
    }
    this.quando = agora; return true;
  }
  /** alpha já é relativo ao norte magnético (Android) */
  absoluto(decl) { if (this.base === null && this.alinhado) this.extra = dif180(this.extra - decl); this.base = decl; this.precisao = null; this.quando = Date.now(); }
  /** a pessoa centralizou um astro de azimute conhecido */
  alinhar(e, azReal) { const f = [-e.z[0], -e.z[1], -e.z[2]]; this.extra = dif180(azReal - azimute(f) - (this.base ?? 0)); this.alinhado = true; }
  desfazer() { this.extra = 0; this.alinhado = false; }
}

const DIR = ['norte', 'nordeste', 'leste', 'sudeste', 'sul', 'sudoeste', 'oeste', 'noroeste'];
export const direcao = (az) => DIR[Math.round(norm360(az) / 45) % 8];
/** Instrução para levar o centro da tela até o astro. */
export function guia(azAtual, altAtual, azAlvo, altAlvo) {
  const dAz = dif180(azAlvo - azAtual), dAlt = altAlvo - altAtual;
  const sep = Math.acos(Math.max(-1, Math.min(1, Math.sin(altAtual * GR) * Math.sin(altAlvo * GR) + Math.cos(altAtual * GR) * Math.cos(altAlvo * GR) * Math.cos(dAz * GR)))) / GR;
  if (sep < 4) return { achou: true, texto: 'Está aí!', dAz, dAlt, sep };
  const p = [];
  if (Math.abs(dAz) * Math.cos(altAlvo * GR) > 3 && altAtual < 80) p.push(`vire à ${dAz > 0 ? 'direita' : 'esquerda'} ${Math.round(Math.abs(dAz))}°`);
  if (Math.abs(dAlt) > 3) p.push(`${dAlt > 0 ? 'suba' : 'desça'} ${Math.round(Math.abs(dAlt))}°`);
  const t = p.join(' e ') || 'quase lá'; return { achou: false, texto: t[0].toUpperCase() + t.slice(1), dAz, dAlt, sep };
}
