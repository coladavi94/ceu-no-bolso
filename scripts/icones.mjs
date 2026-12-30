import { chromium } from 'playwright-core'; import { readFileSync } from 'node:fs';
const b = await chromium.launch({ channel: 'chrome' }); const svg = readFileSync('scripts/icone.svg', 'utf8');
for (const t of [180, 192, 512]) { const p = await b.newPage({ viewport: { width: t, height: t } }); await p.setContent(`<style>*{margin:0}svg{display:block;width:${t}px;height:${t}px}</style>${svg}`); await p.screenshot({ path: `docs/icones/icone-${t}.png` }); await p.close(); }
await b.close();
