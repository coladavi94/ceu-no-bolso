// Baixa do JPL Horizons as posições de referência usadas em testes/astros.test.mjs.
// Só coordenadas genéricas de cidades. Um pedido por vez, como o JPL pede.
import { writeFileSync } from 'node:fs';
const ALVOS = { Sun: 10, Moon: 301, Mercury: 199, Venus: 299, Mars: 499, Jupiter: 599, Saturn: 699, Uranus: 799, Neptune: 899 };
const LUGARES = [
  { nome: 'São Paulo', lat: -23.55, lon: -46.63, alt: 760 },
  { nome: 'Tóquio', lat: 35.68, lon: 139.69, alt: 40 },
  { nome: 'Macapá', lat: 0.03, lon: -51.07, alt: 15 },
];
const DATAS = ['2026-12-30T23:00:00Z', '2027-06-15T03:30:00Z', '2028-03-20T09:00:00Z', '2029-10-02T18:45:00Z'];
const jd = (d) => Date.parse(d) / 86400000 + 2440587.5;
const casos = [];
// Sem atmosfera serve para tudo. Com refração só vale acima do horizonte: abaixo dele o JPL soma um valor fixo.
for (const modo of ['AIRLESS', 'REFRACTED']) for (const lugar of LUGARES) for (const [corpo, id] of Object.entries(ALVOS)) {
  const p = new URLSearchParams({
    format: 'json', COMMAND: `'${id}'`, OBJ_DATA: "'NO'", MAKE_EPHEM: "'YES'", EPHEM_TYPE: "'OBSERVER'",
    CENTER: "'coord@399'", COORD_TYPE: "'GEODETIC'", SITE_COORD: `'${lugar.lon},${lugar.lat},${lugar.alt / 1000}'`,
    TLIST: DATAS.map((d) => `'${jd(d)}'`).join(' '), QUANTITIES: "'4'", APPARENT: `'${modo}'`, CSV_FORMAT: "'YES'",
  });
  const r = await (await fetch('https://ssd.jpl.nasa.gov/api/horizons.api?' + p)).json();
  const bloco = /\$\$SOE\n([\s\S]*?)\$\$EOE/.exec(r.result);
  if (!bloco) throw new Error(corpo + '\n' + r.result);
  const linhas = bloco[1].trim().split('\n');
  if (linhas.length !== DATAS.length) throw new Error('linhas: ' + linhas.length);
  linhas.forEach((l, i) => {
    const n = l.split(',').map((s) => s.trim()).filter(Boolean).slice(-2).map(Number);
    casos.push({ modo, corpo, lugar, data: DATAS[i], az: n[0], alt: n[1] });
  });
  console.log(modo, lugar.nome, corpo, linhas[0]);
}
writeFileSync('testes/dados/horizons.json', JSON.stringify(casos, null, 1));
console.log(casos.length, 'casos');
