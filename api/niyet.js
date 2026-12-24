// Vercel serverless vekil. Anahtar yalnızca sunucuda (OPENROUTER_API_KEY ya da GEMINI_API_KEY) durur.
// İstemci serbest istem gönderemez: istem ve şema burada kurulur, yani genel amaçlı LLM vekili değildir.
import { ADRES, istekGovdesi, OR_ADRES, openRouterGovdesi } from '../src/istem.js';

// OpenRouter anahtarı varsa o, yoksa Gemini kullanılır.
function saglayici() {
  const or = process.env.OPENROUTER_API_KEY?.trim(), gemini = process.env.GEMINI_API_KEY?.trim();
  if (or) return { ad: 'Nemotron', anahtar: or, adres: OR_ADRES, baslik: { authorization: `Bearer ${or}` }, govde: openRouterGovdesi };
  if (gemini) return { ad: 'Gemini', anahtar: gemini, adres: ADRES, baslik: { 'x-goog-api-key': gemini }, govde: istekGovdesi };
  return null;
}

// OpenRouter yanıtını istemcinin beklediği Gemini biçimine çevirir.
function ortakBicim(y) {
  if (!y?.choices) return y;
  const text = (y.choices[0]?.message?.content ?? '').trim().replace(/^```(?:json)?\s*|\s*```$/g, '');
  return { candidates: [{ content: { parts: [{ text }] } }], modelVersion: y.model, usageMetadata: { promptTokenCount: y.usage?.prompt_tokens, candidatesTokenCount: y.usage?.completion_tokens } };
}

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
  const s = saglayici();
  if (req.method === 'GET') return res.status(200).json({ hazir: Boolean(s), motor: s?.ad });
  if (req.method !== 'POST') return res.status(405).json({ hata: 'yontem' });
  if (!s) return res.status(503).json({ hata: 'anahtar yok' });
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
    const r = await fetch(s.adres, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...s.baslik },
      body: JSON.stringify(s.govde({ intent: b.intent, now: b.now, widgets: b.widgets, targetId: b.targetId, previous: b.previous })),
      signal: AbortSignal.timeout(27_000),
    });
    if (!r.ok) {
      const e = (await r.json().catch(() => null))?.error;
      const neden = e?.details?.find((d) => d.reason)?.reason ?? e?.status ?? e?.code ?? 'BILINMIYOR';
      console.error(s.ad, r.status, neden, e?.message?.slice(0, 500));
      // Teşhis için ileti de gider; anahtar ve proje numarası gibi değerler maskelenir.
      const ayrinti = e?.message?.replaceAll(s.anahtar, '***').replace(/\d{5,}/g, '***').slice(0, 300);
      return res.status(r.status === 429 ? 429 : 502).json({ hata: 'servis', durum: r.status, neden, ayrinti });
    }
    const y = await r.json();
    if (y?.error) { // OpenRouter bazı hataları 200 içinde döndürür
      console.error(s.ad, y.error.code);
      return res.status(y.error.code === 429 ? 429 : 502).json({ hata: 'servis', durum: 200, neden: y.error.code });
    }
    return res.status(200).json(ortakBicim(y));
  } catch (e) {
    console.error(s.ad, e.name);
    return res.status(504).json({ hata: 'zaman' });
  }
}
