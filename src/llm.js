// LLM çağrısı. Her başarısızlık, kullanıcıya gösterilebilecek bir NiyetHatasi olur (Z9).
import { ADRES, istekGovdesi } from './istem.js';

export class NiyetHatasi extends Error {
  constructor(kod, mesaj) { super(mesaj); this.kod = kod; }
}

const DURUM = {
  400: 'Gemini isteği kabul etmedi. API anahtarını kontrol et.',
  401: 'API anahtarı geçersiz.',
  403: 'Bu API anahtarının Gemini için izni yok.',
  404: 'Yapay zekâ modeli bulunamadı.',
  429: 'Ücretsiz kullanım sınırı doldu. Biraz sonra tekrar dene.',
};

export function yanitiCoz(govde) {
  const aday = govde?.candidates?.[0];
  const metin = aday?.content?.parts?.filter((p) => !p.thought).map((p) => p.text ?? '').join('');
  if (!metin) throw new NiyetHatasi('bos', 'Yapay zekâ bu isteğe yanıt vermedi. Başka türlü söylemeyi dene.');
  try { return JSON.parse(metin); } catch {
    throw new NiyetHatasi('bozuk', 'Yapay zekâdan bozuk bir yanıt geldi. Tuvalinde hiçbir şey değişmedi.');
  }
}

export async function llmKarar(baglam, { anahtar = '', vekil = false, sure = 20000, getir = fetch } = {}) {
  const kesici = new AbortController();
  const sayac = setTimeout(() => kesici.abort(), sure);
  try {
    const r = anahtar
      ? await getir(ADRES, { method: 'POST', signal: kesici.signal, headers: { 'content-type': 'application/json', 'x-goog-api-key': anahtar }, body: JSON.stringify(istekGovdesi(baglam)) })
      : vekil
        ? await getir('api/niyet', { method: 'POST', signal: kesici.signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify(baglam) })
        : null;
    if (!r) throw new NiyetHatasi('anahtar', 'Yapay zekâ bağlı değil.');
    if (!r.ok) throw new NiyetHatasi(`http-${r.status}`, DURUM[r.status] ?? 'Yapay zekâ servisi şu an yanıt veremiyor. Biraz sonra tekrar dene.');
    let govde;
    try { govde = await r.json(); } catch (e) {
      if (e.name === 'AbortError') throw e;
      throw new NiyetHatasi('bozuk', 'Yapay zekâdan bozuk bir yanıt geldi. Tuvalinde hiçbir şey değişmedi.');
    }
    return yanitiCoz(govde);
  } catch (e) {
    if (e instanceof NiyetHatasi) throw e;
    if (e.name === 'AbortError') throw new NiyetHatasi('zaman', 'Yapay zekâ zamanında yanıt vermedi. Tuvalinde hiçbir şey değişmedi.');
    throw new NiyetHatasi('ag', 'Yapay zekâya ulaşılamadı. İnternet bağlantını kontrol et.');
  } finally { clearTimeout(sayac); }
}
