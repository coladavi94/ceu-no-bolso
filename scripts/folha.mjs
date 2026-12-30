// Junta capturas numa imagem só para revisão. Uso: node scripts/folha.mjs saida.png a.png b.png ...
import { chromium } from 'playwright-core'; import { readFileSync } from 'node:fs';
const [s, ...a] = process.argv.slice(2), b = await chromium.launch({ channel: 'chrome' }), p = await b.newPage({ viewport: { width: a.length * 400, height: 864 } });
await p.setContent('<style>*{margin:0}body{display:flex;gap:7px;background:#777}img{height:864px}</style>' + a.map((f) => `<img src="data:image/png;base64,${readFileSync('capturas/' + f + '.png').toString('base64')}">`).join('')); await p.waitForTimeout(200); await p.screenshot({ path: 'capturas/' + s }); await b.close();
