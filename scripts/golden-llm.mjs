// Golden seti gerçek model ile dener.
//   npm run test:golden:llm                      yerelde, .env içindeki anahtarla
//   npm run test:golden:llm -- https://site.app  yayındaki sitenin vekili üzerinden
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import handler from '../api/niyet.js';
import { yanitiCoz } from '../src/llm.js';
import { kararDogrula } from '../src/sema.js';

try { process.loadEnvFile(fileURLToPath(new URL('../.env', import.meta.url))); } catch { /* ortam değişkeni yeter */ }
const site = process.argv[2]?.replace(/\/$/, '');
async function sor(body) {
  if (site) {
    const r = await fetch(`${site}/api/niyet`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    return [r.status, await r.json()];
  }
  let durum, govde;
  const res = { setHeader() {}, status(s) { durum = s; return this; }, json(g) { govde = g; return this; } };
  await handler({ method: 'POST', headers: {}, body }, res);
  return [durum, govde];
}

const { simdi, ornekler } = JSON.parse(readFileSync(new URL('../tests/golden.json', import.meta.url)));
let sema = 0, tur = 0, tam = 0, model = '', hatalar = 0;
for (const { niyet, beklenen } of ornekler) {
  const t = Date.now(); let sonuc;
  try {
    const [durum, g] = await sor({ intent: niyet, now: simdi, widgets: [], targetId: null, previous: null });
    if (durum !== 200) throw new Error(`${durum} ${JSON.stringify(g)}`);
    model = g.modelVersion ?? model;
    const d = kararDogrula(yanitiCoz(g)), w = d.value?.ops[0]?.widget;
    if (d.ok) sema++;
    if (w?.type === beklenen.type) tur++;
    const fark = Object.keys(beklenen).filter((k) => JSON.stringify(w?.[k]) !== JSON.stringify(beklenen[k]));
    if (!fark.length) tam++;
    sonuc = `${fark.length ? 'FARK ' : 'TAMAM'} ${d.ok ? w?.type ?? d.value.kind : d.error} ${fark.map((k) => `${k}=${JSON.stringify(w?.[k])}`).join(' ')} [${g.usageMetadata?.promptTokenCount}/${g.usageMetadata?.candidatesTokenCount} token]`;
  } catch (e) { sonuc = `HATA  ${e.message}`; hatalar++; }
  console.log(`${String(Date.now() - t).padStart(5)} ms  ${niyet}\n          ${sonuc}`);
  if (hatalar > 1) break; // servis çalışmıyorsa kotayı harcama
  await new Promise((r) => setTimeout(r, 2500));
}
console.log(`\nModel: ${model}\nŞema: ${sema}/${ornekler.length}  Tür: ${tur}/${ornekler.length}  Bütün alanlar: ${tam}/${ornekler.length}`);
process.exitCode = tur === ornekler.length ? 0 : 1;
