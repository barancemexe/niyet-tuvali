// Golden seti gerçek Gemini ile dener. GEMINI_API_KEY ister (.env ya da ortam değişkeni).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { llmKarar } from '../src/llm.js';
import { kararDogrula } from '../src/sema.js';
import { MODEL } from '../src/istem.js';

try { process.loadEnvFile(fileURLToPath(new URL('../.env', import.meta.url))); } catch { /* ortam değişkeni yeter */ }
const anahtar = process.env.GEMINI_API_KEY;
if (!anahtar) { console.error('GEMINI_API_KEY yok. .env dosyasına ekle.'); process.exit(2); }
const { simdi, ornekler } = JSON.parse(readFileSync(new URL('../tests/golden.json', import.meta.url)));
let sema = 0, tur = 0;
console.log(`Model: ${MODEL}, temperature 0\n`);
for (const { niyet, beklenen } of ornekler) {
  let sonuc;
  try {
    const d = kararDogrula(await llmKarar({ intent: niyet, now: simdi }, { anahtar }));
    if (d.ok) sema++;
    const w = d.value?.ops[0]?.widget;
    const dogru = w?.type === beklenen.type; if (dogru) tur++;
    const fark = Object.keys(beklenen).filter((k) => JSON.stringify(w?.[k]) !== JSON.stringify(beklenen[k]));
    sonuc = `${dogru ? 'GEÇTİ' : 'KALDI'}  ${d.ok ? w?.type ?? d.value.kind : d.error}${dogru && fark.length ? `  (farklı alan: ${fark.join(', ')})` : ''}`;
  } catch (e) { sonuc = `HATA   ${e.message}`; }
  console.log(`${sonuc.padEnd(48)} ${niyet}`);
  await new Promise((r) => setTimeout(r, 4500)); // ücretsiz katman dakika sınırı
}
console.log(`\nŞema: ${sema}/${ornekler.length}  Tür: ${tur}/${ornekler.length}`);
process.exit(tur === ornekler.length ? 0 : 1);
