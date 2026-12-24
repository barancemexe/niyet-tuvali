// Vercel serverless vekil. Anahtar yalnızca sunucuda (GEMINI_API_KEY) durur.
// İstemci serbest istem gönderemez: istem ve şema burada kurulur, yani genel amaçlı LLM vekili değildir.
import { ADRES, istekGovdesi } from '../src/istem.js';

const PENCERE = 60_000, SINIR = 15;
const sayaclar = new Map(); // örnek başına, en iyi çaba sınırı

function sinirAsildi(ip) {
  const t = Date.now();
  if (sayaclar.size > 5000) sayaclar.clear();
  const son = (sayaclar.get(ip) ?? []).filter((x) => t - x < PENCERE);
  son.push(t); sayaclar.set(ip, son);
  return son.length > SINIR;
}

export default async function handler(req, res) {
  res.setHeader('cache-control', 'no-store');
  const anahtar = process.env.GEMINI_API_KEY?.trim();
  if (req.method === 'GET') return res.status(200).json({ hazir: Boolean(anahtar) });
  if (req.method !== 'POST') return res.status(405).json({ hata: 'yontem' });
  if (!anahtar) return res.status(503).json({ hata: 'anahtar yok' });
  const kaynak = req.headers.origin;
  if (kaynak) {
    let host = null;
    try { host = new URL(kaynak).host; } catch { /* geçersiz kaynak */ }
    if (host !== req.headers.host) return res.status(403).json({ hata: 'kaynak' });
  }
  if (sinirAsildi(String(req.headers['x-forwarded-for'] ?? 'yerel').split(',')[0])) return res.status(429).json({ hata: 'sinir' });

  const b = req.body;
  const uygun = b && typeof b === 'object' && typeof b.intent === 'string' && b.intent.length > 0 && b.intent.length <= 1000
    && /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(b.now) && Array.isArray(b.widgets) && b.widgets.length <= 60
    && JSON.stringify(b).length <= 60_000;
  if (!uygun) return res.status(422).json({ hata: 'istek' });

  try {
    const r = await fetch(ADRES, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': anahtar },
      body: JSON.stringify(istekGovdesi({ intent: b.intent, now: b.now, widgets: b.widgets, targetId: b.targetId, previous: b.previous })),
      signal: AbortSignal.timeout(18_000),
    });
    if (!r.ok) {
      const e = (await r.json().catch(() => null))?.error;
      const neden = e?.details?.find((d) => d.reason)?.reason ?? e?.status ?? 'BILINMIYOR';
      console.error('Gemini', r.status, neden, e?.message?.slice(0, 500));
      // Yalnızca hata kodu iletilir; şema hatasında ileti, repodaki şemanın alan adlarını içerir.
      const ayrinti = neden === 'INVALID_ARGUMENT' ? e?.message?.slice(0, 300) : undefined;
      return res.status(r.status === 429 ? 429 : 502).json({ hata: 'servis', durum: r.status, neden, ayrinti });
    }
    return res.status(200).json(await r.json());
  } catch (e) {
    console.error('Gemini', e.name);
    return res.status(504).json({ hata: 'zaman' });
  }
}
