// Desenho do céu em canvas. Projeção estereográfica: o centro da tela é para onde as costas do celular apontam.
const GR = Math.PI / 180, F = 'system-ui, -apple-system, "SF Pro Text", sans-serif';
const PONTOS = ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO'];
const CORES = [[-9, '#a9c4ff'], [0, '#cddcff'], [0.3, '#f6f7ff'], [0.6, '#fff3dc'], [0.9, '#ffe2b0'], [1.4, '#ffc78a'], [9, '#ffa36b']];
const corBV = (bv) => { for (let i = 0; i < CORES.length; i++) if (bv <= CORES[i][0]) return i; return 6; };
const pt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export class Desenho {
  constructor(tela) {
    this.tela = tela; this.g = tela.getContext('2d', { alpha: false }); this.campo = 66; this.rotulos = new Map(); this.ajustar();
    const s = this.nevoa = document.createElement('canvas'); s.width = s.height = 64; const q = s.getContext('2d'), d = q.createRadialGradient(32, 32, 0, 32, 32, 32);
    d.addColorStop(0, 'rgba(176,190,235,1)'); d.addColorStop(0.5, 'rgba(160,176,226,.4)'); d.addColorStop(1, 'rgba(150,168,220,0)'); q.fillStyle = d; q.fillRect(0, 0, 64, 64);
  }
  ajustar() {
    const r = Math.min(3, devicePixelRatio || 1), c = this.tela.getBoundingClientRect(); this.L = c.width; this.A = c.height; this.tela.width = Math.round(c.width * r); this.tela.height = Math.round(c.height * r); this.r = r;
    this.f = Math.max(this.L, this.A) / 2 / (2 * Math.tan(this.campo / 4 * GR));
  }
  /** vetor -> tela; null se estiver muito atrás */
  p(v) { const z = pt(v, this.cam.f); if (z < -0.2) return null; const k = 2 * this.f / (1 + z); return [this.L / 2 + pt(v, this.cam.d) * k, this.cy - pt(v, this.cam.c) * k, z]; }
  dentro(p, m = 0) { return p && p[0] > -m && p[0] < this.L + m && p[1] > -m && p[1] < this.A + m; }

  /** o: {cat, cam, foco, alvo, base (altura ocupada embaixo), topo} */
  ceu(o) {
    const { g, L, A, f } = this, { cat, cam } = o; this.cam = cam; this.cy = this.A * 0.46; const lim = cat.limiteDesenho, fraco = cat.claro;
    g.setTransform(this.r, 0, 0, this.r, 0, 0); g.globalAlpha = 1; g.fillStyle = '#060a16'; g.fillRect(0, 0, L, A);
    // Via Láctea: só aparece em céu razoavelmente escuro
    const via = Math.max(0, Math.min(1, (lim - 3.6) / 2.4)) * Math.max(0, (fraco - 0.6) / 0.4);
    if (via > 0.02) { const t = f * 0.19; for (let k = 0; k < cat.vn.length; k++) { const i = k * 3, v = cat.vh, z = v[i] * cam.f[0] + v[i + 1] * cam.f[1] + v[i + 2] * cam.f[2]; if (z < 0.3) continue; const q = 2 * f / (1 + z), x = L / 2 + (v[i] * cam.d[0] + v[i + 1] * cam.d[1] + v[i + 2] * cam.d[2]) * q, y = this.cy - (v[i] * cam.c[0] + v[i + 1] * cam.c[1] + v[i + 2] * cam.c[2]) * q; if (x < -t || x > L + t || y < -t || y > A + t) continue; g.globalAlpha = via * (0.004 + 0.0042 * cat.vn[k]); g.drawImage(this.nevoa, x - t, y - t, 2 * t, 2 * t); } }
    // linhas das constelações
    g.lineWidth = 1; const th = cat.th;
    for (const passo of [0, 1]) {
      g.beginPath(); g.globalAlpha = passo ? 0.95 : 0.5; g.strokeStyle = passo ? '#8fb2f2' : '#4a628f'; g.lineWidth = passo ? 1.6 : 1;
      for (let k = 0; k < cat.donoTraco.length; k++) {
        if ((cat.donoTraco[k] === o.constelacao) !== !!passo) continue; const i = k * 6; if (th[i + 2] < -0.03 && th[i + 5] < -0.03) continue;
        const a = this.p([th[i], th[i + 1], th[i + 2]]), b = this.p([th[i + 3], th[i + 4], th[i + 5]]); if (!a || !b || a[2] < 0.2 || b[2] < 0.2) continue; g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]);
      } g.stroke();
    }
    // estrelas, agrupadas por cor
    const nE = cat.estrelas.length, h = cat.h, grupos = this.grupos ??= CORES.map(() => []); for (const q of grupos) q.length = 0; const nomes = [];
    for (let k = 0; k < nE; k++) {
      const e = cat.estrelas[k]; if (e.mag > lim) break; const i = k * 3; if (h[i + 2] < -0.005) continue;
      const z = h[i] * cam.f[0] + h[i + 1] * cam.f[1] + h[i + 2] * cam.f[2]; if (z < 0.45) continue; const q = 2 * f / (1 + z), x = L / 2 + (h[i] * cam.d[0] + h[i + 1] * cam.d[1] + h[i + 2] * cam.d[2]) * q; if (x < -8 || x > L + 8) continue;
      const y = this.cy - (h[i] * cam.c[0] + h[i + 1] * cam.c[1] + h[i + 2] * cam.c[2]) * q; if (y < -8 || y > A + 8) continue;
      grupos[e.cor ??= corBV(e.bv)].push(x, y, e.mag); if (e.proprio ? e.mag < 3.2 : e.mag < 2.6) nomes.push([e, x, y]);
    }
    const folga = 6.5 - lim; // em céu claro as poucas que sobram continuam nítidas
    grupos.forEach((q, c) => {
      g.fillStyle = CORES[c][1];
      for (let k = 0; k < q.length; k += 3) { const m = q[k + 2], r = Math.max(0.65, 4.9 - 0.8 * (m + folga * 0.1)) * (m < 0.5 ? 1.12 : 1); g.globalAlpha = fraco * Math.max(0.3, Math.min(1, 1.15 - (m - 1.5) * 0.15)); if (r < 1) g.fillRect(q[k] - r, q[k + 1] - r, 2 * r, 2 * r); else { g.beginPath(); g.arc(q[k], q[k + 1], r, 0, 7); g.fill(); if (m < 1.2) { g.globalAlpha *= 0.16; g.beginPath(); g.arc(q[k], q[k + 1], r * 2.6, 0, 7); g.fill(); } } }
    });
    g.globalAlpha = 1;
    // céu profundo
    const vistos = [];
    for (const it of cat.profundo) { const v = cat.vetor(it); if (v[2] < 0) continue; if (it.mag + (it.penal ?? 0) > lim + 3.7) continue; const p = this.p(v); if (!this.dentro(p, 20)) continue; this.simbolo(it, p, f, fraco); vistos.push([it, p[0], p[1]]); }
    for (const it of cat.meteoros) { const v = cat.vetor(it); if (v[2] < 0) continue; const p = this.p(v); if (!this.dentro(p, 20)) continue; this.radiante(p); vistos.push([it, p[0], p[1]]); }
    for (const it of cat.cometas) { if (it.v[2] < 0) continue; const p = this.p(it.v); if (!this.dentro(p, 20)) continue; this.cometa(it, p, cat); vistos.push([it, p[0], p[1]]); }
    for (const it of cat.satelites) { if (it.v[2] < 0 || !(it.visivel || it.proprio || it === o.alvo)) continue; const p = this.p(it.v); if (!this.dentro(p, 20)) continue; this.satelite(p, it.visivel); vistos.push([it, p[0], p[1]]); }
    this.chao(o, A, L);
    // Sistema Solar por cima de tudo; abaixo do horizonte fica apagado
    const sis = []; for (const it of [...cat.sistema].reverse()) { const p = this.p(it.v); if (!this.dentro(p, 40)) continue; g.globalAlpha = it.alt < 0 ? 0.38 : 1; this.planeta(it, p, cat); g.globalAlpha = 1; sis.push([it, p[0], p[1]]); }
    this.naTela = [...sis, ...vistos, ...nomes]; this.escolherNomes(o, sis, vistos, nomes); this.mira(o);
    if (o.alvo) this.marcarAlvo(o);
  }
  simbolo(it, p, f, claro) {
    const g = this.g, r = Math.max(4.5, Math.min(60, it.tam / 120 * GR * f)); g.strokeStyle = it.penal + it.mag <= 5 ? '#9fd8c9' : '#6f9d94'; g.globalAlpha = 0.85 * (claro < 0.6 ? 0.25 : 1); g.lineWidth = 1.2; g.beginPath();
    if (it.sub === 'GX') g.ellipse(p[0], p[1], r * 1.2, r * 0.65, -0.5, 0, 7); else if (it.sub === 'NB') g.roundRect(p[0] - r, p[1] - r, 2 * r, 2 * r, r * 0.5); else { if (it.sub === 'AA' || it.sub === 'AN' || it.sub === 'NV') g.setLineDash([2, 3]); g.arc(p[0], p[1], r, 0, 7); if (it.sub === 'AG') { g.moveTo(p[0] - r, p[1]); g.lineTo(p[0] + r, p[1]); g.moveTo(p[0], p[1] - r); g.lineTo(p[0], p[1] + r); } }
    g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
  }
  satelite(p, v) { const g = this.g; g.globalAlpha = v ? 1 : 0.45; g.fillStyle = '#ffffff'; g.beginPath(); g.arc(p[0], p[1], 3.4, 0, 7); g.fill(); g.fillStyle = '#8fd0ff'; g.fillRect(p[0] - 14, p[1] - 3, 8, 6); g.fillRect(p[0] + 6, p[1] - 3, 8, 6); g.globalAlpha = 1; }
  cometa(it, p, cat) { // a cauda aponta para longe do Sol
    const g = this.g, s = cat.sistema[0].v, dx = pt(it.v, this.cam.d) - pt(s, this.cam.d), dy = pt(s, this.cam.c) - pt(it.v, this.cam.c), n = Math.hypot(dx, dy) || 1, x = p[0] + dx / n * 46, y = p[1] + dy / n * 46, d = g.createLinearGradient(p[0], p[1], x, y); d.addColorStop(0, 'rgba(190,255,232,.75)'); d.addColorStop(1, 'rgba(190,255,232,0)'); g.fillStyle = d; g.beginPath(); g.moveTo(p[0] - dy / n * 4, p[1] + dx / n * 4); g.lineTo(x - dy / n * 10, y + dx / n * 10); g.lineTo(x + dy / n * 10, y - dx / n * 10); g.lineTo(p[0] + dy / n * 4, p[1] - dx / n * 4); g.fill(); g.fillStyle = '#d6fff0'; g.beginPath(); g.arc(p[0], p[1], 4.5, 0, 7); g.fill(); }
  radiante(p) { const g = this.g; g.strokeStyle = '#ffcf8a'; g.lineWidth = 1.4; g.beginPath(); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, s = Math.sin(a), c = Math.cos(a), R = k % 2 ? 13 : 19; g.moveTo(p[0] + c * 6, p[1] + s * 6); g.lineTo(p[0] + c * R, p[1] + s * R); } g.stroke(); }
  planeta(it, p, cat) {
    const g = this.g, [x, y] = p;
    if (it.id === 'Moon') { const s = cat.sistema[0].v, dx = pt(s, this.cam.d) - pt(it.v, this.cam.d), dy = -(pt(s, this.cam.c) - pt(it.v, this.cam.c)); lua(g, x, y, 15, cat.fase.graus, Math.atan2(dy, dx)); return; }
    const r = it.id === 'Sun' ? 17 : Math.max(4, Math.min(8.5, 6.2 - 0.6 * it.mag)), a = g.globalAlpha, d = g.createRadialGradient(x, y, r * 0.6, x, y, r * 2.8); d.addColorStop(0, it.cor); d.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = a * 0.4; g.fillStyle = d; g.beginPath(); g.arc(x, y, r * 2.8, 0, 7); g.fill(); g.globalAlpha = a;
    g.fillStyle = it.cor; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); if (it.id === 'Saturn') { g.strokeStyle = it.cor; g.lineWidth = 1.6; g.beginPath(); g.ellipse(x, y, r * 1.9, r * 0.6, -0.35, 0, 7); g.stroke(); }
  }
  chao(o, A, L) {
    // o horizonte vira um círculo exato na projeção estereográfica
    const g = this.g, { cam } = o, nx = cam.d[2], ny = cam.c[2]; let nz = cam.f[2]; if (Math.abs(nz) < 2e-3) nz = nz < 0 ? -2e-3 : 2e-3; const f2 = 2 * this.f, X = L / 2 + f2 * nx / nz, Y = this.cy - f2 * ny / nz, R = f2 / Math.abs(nz);
    g.beginPath(); if (nz > 0) g.rect(-10, -10, L + 20, A + 20); g.arc(X, Y, R, 0, 2 * Math.PI, nz > 0); g.fillStyle = 'rgba(20,17,15,.86)'; g.fill('evenodd');
    g.beginPath(); g.arc(X, Y, R, 0, 2 * Math.PI); g.strokeStyle = '#b98a52'; g.lineWidth = 1.6; g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'top';
    for (let k = 0; k < 72; k++) { const a = k * 5 * GR, p = this.p([Math.sin(a), Math.cos(a), 0]); if (!this.dentro(p, 30)) continue; const forte = k % 9 === 0;
      const q = this.p([Math.sin(a) * 0.9998, Math.cos(a) * 0.9998, -0.02]); if (!q) continue; const dx = q[0] - p[0], dy = q[1] - p[1], n = Math.hypot(dx, dy) || 1; g.strokeStyle = '#b98a52'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(p[0], p[1]); const t = forte ? 10 : 5; g.lineTo(p[0] + dx / n * t, p[1] + dy / n * t); g.stroke();
      if (forte) { const c = k % 18 === 0; g.save(); g.translate(p[0] + dx / n * 14, p[1] + dy / n * 14); g.rotate(Math.atan2(dy, dx) - Math.PI / 2); g.font = `700 ${c ? 24 : 17}px ${F}`; g.fillStyle = c ? '#ffc873' : '#cda36c'; g.fillText(PONTOS[k / 9], 0, 0); g.restore(); } }
  }
  escolherNomes(o, sis, vistos, nomes) {
    // poucos nomes por vez: ganha quem é mais brilhante e está mais perto do centro
    const { g, L, A } = this, meia = Math.hypot(L, A) / 2, cand = []; const add = (it, x, y, base, tam, cor, peso = 500, desl = 0) => { const d = Math.hypot(x - L / 2, y - this.cy) / meia; cand.push({ it, x, y, n: base + d * 3 - (this.rotulos.has(it.id) ? 0.7 : 0), tam, cor, peso, desl }); };
    for (const [it, x, y] of sis) add(it, x, y, -9, 19, it.alt < 0 ? '#8b8f9c' : '#ffffff', 650, it.id === 'Sun' || it.id === 'Moon' ? (it === o.foco ? 32 : 21) : it === o.foco ? 24 : 14);
    for (const [it, x, y] of nomes) add(it, x, y, it.mag - (it.proprio ? 0.6 : -1), it.mag < 1.6 ? 16 : 14, it.mag < 1.6 ? '#dbe5fb' : '#a9b7d3', 500, it === o.foco ? 24 : 9);
    for (const [it, x, y] of vistos) if (it.tipo === 'satelite' || it.tipo === 'cometa') add(it, x, y, it.proprio ? -6 : 1, it.proprio ? 17 : 13, it.tipo === 'cometa' ? '#bff5e2' : it.visivel ? '#c9e8ff' : '#8b9bb5', 600, it === o.foco ? 24 : 18); else add(it, x, y, it.tipo === 'meteoro' ? -3 : it.mag * 0.6 + (it.proprio ? 0.2 : 3), 14, it.tipo === 'meteoro' ? '#ffcf8a' : '#9fd8c9', 500, it.tipo === 'meteoro' || it === o.foco ? 24 : 10);
    for (const c of o.cat.constelacoes) { const v = o.cat.vetor(c); if (v[2] < 0.05) continue; const p = this.p(v); if (this.dentro(p)) add(c, p[0], p[1], c.sigla === o.constelacao ? -4 : 1.6 + c.mag * 0.3, 14, c.sigla === o.constelacao ? '#a8c5ff' : '#7489b3', 600, -7); }
    cand.sort((a, b) => a.n - b.n); const ocup = [[0, 0, L, o.topo ?? 0], [0, A - (o.base ?? 0), L, A]], novos = new Map(); g.textBaseline = 'middle';
    for (const c of cand) {
      if (novos.size >= 13) break; const con = c.it.tipo === 'constelacao', txt = con ? c.it.nome.toUpperCase() : c.it.nome; g.font = `${c.peso} ${con ? 12 : c.tam}px ${F}`; if ('letterSpacing' in g) g.letterSpacing = con ? '1.5px' : '0px'; const w = g.measureText(txt).width, al = c.tam * 0.7;
      const ops = con ? [[c.x - w / 2, c.y]] : [[c.x + c.desl, c.y], [c.x - c.desl - w, c.y], [c.x - w / 2, c.y + c.desl + al], [c.x - w / 2, c.y - c.desl - al]];
      const foi = ops.find(([x, y]) => x > 4 && x + w < L - 4 && y > 8 && y < A - 8 && !ocup.some((r) => x < r[2] + 5 && x + w > r[0] - 5 && y - al < r[3] && y + al > r[1])); if (!foi) continue;
      ocup.push([foi[0], foi[1] - al, foi[0] + w, foi[1] + al]); if (!con) ocup.push([c.x - 6, c.y - 6, c.x + 6, c.y + 6]); novos.set(c.it.id, 1); g.textAlign = 'left'; g.lineJoin = 'round'; g.lineWidth = 3.5; g.strokeStyle = 'rgba(6,10,22,.8)'; g.strokeText(txt, foi[0], foi[1]); g.fillStyle = c.cor; g.fillText(txt, foi[0], foi[1]);
    }
    if ('letterSpacing' in g) g.letterSpacing = '0px'; this.rotulos = novos;
  }
  mira(o) {
    const g = this.g, x = this.L / 2, y = this.cy; g.strokeStyle = 'rgba(233,237,245,.5)'; g.lineWidth = 1.5; g.beginPath(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(x + a * 26, y + b * 26); g.lineTo(x + a * 34, y + b * 34); } g.stroke();
    if (o.foco && !o.alvo) { const p = this.p(o.cat.vetor(o.foco)); if (this.dentro(p, 40)) { g.strokeStyle = '#ffb84d'; g.lineWidth = 2; g.beginPath(); g.arc(p[0], p[1], o.foco.id === 'Sun' || o.foco.id === 'Moon' ? 27 : 19, 0, 7); g.stroke(); } }
  }
  marcarAlvo(o) {
    const g = this.g, v = o.cat.vetor(o.alvo), x = this.L / 2, y = this.cy, p = this.p(v); g.strokeStyle = g.fillStyle = '#ffb84d';
    const m = 42, vis = p && p[2] > 0.3 && p[0] > m && p[0] < this.L - m && p[1] > (o.topo ?? 0) + 20 && p[1] < this.A - (o.base ?? 0) - 20;
    if (vis) { g.lineWidth = 3; g.beginPath(); g.arc(p[0], p[1], 26, 0, 7); g.stroke(); if (Math.hypot(p[0] - x, p[1] - y) < 80) return; }
    const a = o.angulo ?? Math.atan2(-pt(v, this.cam.c), pt(v, this.cam.d)); seta(g, x + Math.cos(a) * 88, y + Math.sin(a) * 88, a, 1);
  }

  /** Bússola vista de cima. rumo = direção do topo da tela */
  bussola(o) {
    const { g, L, A } = this, { cat, rumo } = o; g.setTransform(this.r, 0, 0, this.r, 0, 0); g.globalAlpha = 1; g.fillStyle = '#060a16'; g.fillRect(0, 0, L, A); const util = A - (o.topo ?? 0) - (o.base ?? 0), X = L / 2, Y = (o.topo ?? 0) + util / 2, R = Math.max(90, Math.min(L / 2 - 40, util / 2 - 40)); this.naTela = [];
    const pos = (az, r) => { const a = (az - rumo) * GR; return [X + Math.sin(a) * r, Y - Math.cos(a) * r]; }, raio = (alt) => R * (1 - Math.max(0, alt) / 90 * 0.8);
    g.fillStyle = '#0b1226'; g.beginPath(); g.arc(X, Y, R, 0, 7); g.fill(); g.strokeStyle = '#b98a52'; g.lineWidth = 2; g.stroke(); g.strokeStyle = '#22304f'; g.lineWidth = 1; for (const h of [30, 60]) { g.beginPath(); g.arc(X, Y, raio(h), 0, 7); g.stroke(); }
    g.textAlign = 'center'; g.textBaseline = 'middle'; for (let k = 0; k < 72; k++) { const forte = k % 9 === 0, a = pos(k * 5, R), b = pos(k * 5, R - (forte ? 11 : 5)); g.strokeStyle = '#b98a52'; g.lineWidth = forte ? 2 : 1; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); if (forte) { const c = k % 18 === 0, q = pos(k * 5, R + 20); g.font = `700 ${c ? 24 : 15}px ${F}`; g.fillStyle = k === 0 ? '#ffb84d' : c ? '#f0e4d2' : '#a08a6d'; g.fillText(PONTOS[k / 9], ...q); } }
    for (const e of cat.estrelas) { if (e.mag > Math.min(3, cat.limiteDesenho)) break; const { az, alt } = cat.azAlt(e); if (alt < 0) continue; const q = pos(az, raio(alt)); g.globalAlpha = 0.65 * cat.claro; g.fillStyle = CORES[corBV(e.bv)][1]; g.beginPath(); g.arc(q[0], q[1], Math.max(0.8, 2.4 - 0.5 * e.mag), 0, 7); g.fill(); } g.globalAlpha = 1;
    const lista = [...cat.sistema.filter((s) => s.alt > 0), ...cat.cometas.filter((c) => c.alt > 0), ...cat.satelites.filter((s) => s.alt > 0 && s.visivel), ...cat.estrelas.filter((e) => e.mag < 1 && e.proprio && cat.ver(e).ver)], ocup = [];
    const pts = lista.map((it) => { const { az, alt } = cat.azAlt(it), q = pos(az, raio(alt)); this.naTela.push([it, q[0], q[1]]); const m = it.id === 'Sun' ? 17 : it.id === 'Moon' ? 13 : it.tipo === 'sistema' ? 8 : 0; if (m) ocup.push([q[0] - m, q[1] - m, q[0] + m, q[1] + m]); return [it, q, alt]; });
    this.cam = { d: [1, 0, 0], c: [0, 1, 0], f: [0, 0, 1] };
    for (const [it, q] of pts) if (it.tipo === 'sistema') { const v = cat.ver(it).ver; g.globalAlpha = v ? 1 : 0.45; if (it.id === 'Moon') { const s = pos(cat.sistema[0].az, R); lua(g, q[0], q[1], 12, cat.fase.graus, Math.atan2(s[1] - q[1], s[0] - q[0])); } else this.planeta(it, q, cat); g.globalAlpha = 1; } else if (it.tipo === 'satelite') this.satelite(q, true); else if (it.tipo === 'cometa') { g.fillStyle = '#bff5e2'; g.beginPath(); g.arc(q[0], q[1], 4.5, 0, 7); g.fill(); }
    for (const [it, q] of pts) { const s = it.tipo === 'sistema'; g.font = `${s ? 650 : 500} ${s ? 17 : 13}px ${F}`; const w = g.measureText(it.nome).width, al = s ? 11 : 9, dx = it.id === 'Sun' ? 22 : it.id === 'Moon' || it.tipo === 'satelite' ? 18 : s ? 13 : 7; const op = [[q[0] + dx, q[1]], [q[0] - dx - w, q[1]], [q[0] - w / 2, q[1] + dx + 9], [q[0] - w / 2, q[1] - dx - 9]].find(([x, y]) => x > 2 && x + w < L - 2 && !ocup.some((r) => x < r[2] + 3 && x + w > r[0] - 3 && y - al < r[3] && y + al > r[1])); if (!op) continue; ocup.push([op[0], op[1] - al, op[0] + w, op[1] + al]); g.textAlign = 'left'; g.lineWidth = 3.5; g.strokeStyle = 'rgba(11,18,38,.85)'; g.strokeText(it.nome, op[0], op[1]); g.fillStyle = s ? (cat.ver(it).ver ? '#fff' : '#98a2b8') : '#a9b7d3'; g.fillText(it.nome, op[0], op[1]); }
    g.fillStyle = '#ffb84d'; g.beginPath(); g.moveTo(X, Y - R + 3); g.lineTo(X - 9, Y - R + 21); g.lineTo(X + 9, Y - R + 21); g.fill();
    if (o.alvo) { const { az, alt } = cat.azAlt(o.alvo), q = pos(az, alt > 0 ? raio(alt) : R), a = Math.atan2(q[1] - Y, q[0] - X); g.strokeStyle = g.fillStyle = '#ffb84d'; g.lineWidth = 3; if (alt > 0) { g.beginPath(); g.arc(q[0], q[1], 22, 0, 7); g.stroke(); } seta(g, X + Math.cos(a) * 34, Y + Math.sin(a) * 34, a, 1); }
  }
}
function seta(g, x, y, a, k) { g.save(); g.translate(x, y); g.rotate(a); g.scale(k, k); g.beginPath(); g.moveTo(26, 0); g.lineTo(-6, -22); g.lineTo(-1, -8); g.lineTo(-24, -8); g.lineTo(-24, 8); g.lineTo(-1, 8); g.lineTo(-6, 22); g.closePath(); g.lineJoin = 'round'; g.lineWidth = 6; g.strokeStyle = 'rgba(6,10,22,.7)'; g.stroke(); g.fill(); g.restore(); }
/** Disco da Lua com a parte iluminada virada para o Sol. fase: 0 nova, 180 cheia; dir: ângulo na tela até o Sol */
export function lua(g, x, y, r, fase, dir) {
  const k = Math.cos(fase * GR); g.save(); g.translate(x, y); g.rotate(dir); g.fillStyle = '#39405a'; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
  g.fillStyle = '#f6f3e6'; g.beginPath(); g.arc(0, 0, r, -Math.PI / 2, Math.PI / 2); g.ellipse(0, 0, Math.abs(k) * r, r, 0, Math.PI / 2, -Math.PI / 2, k > 0); g.fill(); g.restore();
}
