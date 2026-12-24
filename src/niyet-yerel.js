// Yerel kural motoru: LLM bağlı değilken sık görülen Türkçe istekleri çözer.
// LLM ile aynı karar biçimini döndürür ve aynı şema doğrulamasından geçer.
import { KATALOG } from './sema.js';
import { yerelIso } from './istem.js';

const HARF = { ı: 'i', ş: 's', ğ: 'g', ü: 'u', ö: 'o', ç: 'c', â: 'a', î: 'i', û: 'u' };
const kucuk = (s) => s.toLocaleLowerCase('tr');
export const sade = (s) => kucuk(s).replace(/[ışğüöçâîû]/g, (c) => HARF[c]);
const buyukBas = (s) => (s ? s[0].toLocaleUpperCase('tr') + s.slice(1) : s);

const AYLAR = ['ocak', 'subat', 'mart', 'nisan', 'mayis', 'haziran', 'temmuz', 'agustos', 'eylul', 'ekim', 'kasim', 'aralik'];
const RENK = { sari: 'sari', mavi: 'mavi', kirmizi: 'kirmizi', turuncu: 'kirmizi', yesil: 'yesil', mor: 'mor', beyaz: 'beyaz' };
const DILIM = {
  istanbul: 'Europe/Istanbul', ankara: 'Europe/Istanbul', turkiye: 'Europe/Istanbul', londra: 'Europe/London', dublin: 'Europe/Dublin',
  paris: 'Europe/Paris', berlin: 'Europe/Berlin', amsterdam: 'Europe/Amsterdam', roma: 'Europe/Rome', madrid: 'Europe/Madrid',
  'new york': 'America/New_York', 'san francisco': 'America/Los_Angeles', 'los angeles': 'America/Los_Angeles',
  tokyo: 'Asia/Tokyo', seul: 'Asia/Seoul', pekin: 'Asia/Shanghai', dubai: 'Asia/Dubai', baku: 'Asia/Baku', sidney: 'Australia/Sydney', moskova: 'Europe/Moscow',
};
const SITE = {
  github: 'https://github.com', youtube: 'https://www.youtube.com', gmail: 'https://mail.google.com', linkedin: 'https://www.linkedin.com',
  spotify: 'https://open.spotify.com', wikipedia: 'https://tr.wikipedia.org', vikipedi: 'https://tr.wikipedia.org', claude: 'https://claude.ai', gemini: 'https://gemini.google.com',
};
const TUR_KELIME = {
  countdown: /geri sayim/, todo: /yapilacak|gorev|liste/, weather: /hava/, chart: /grafi[kg]/, clock: /\bsaat[iy]?/, link: /baglanti|link/,
  timer: /zamanlayici|pomodoro/, habit: /aliskanlik/, note: /\bnot(u|um|umu|a|lar)?\b/,
};

/** Metindeki tarihi bulur; {iso, parca} ya da null döner. */
export function tarihBul(metin, now) {
  const s = sade(metin), simdi = new Date(now);
  let m, d = null, parca = '';
  const kur = (y, a, g) => { const t = new Date(y, a, g); return t.getMonth() === a && t.getDate() === g ? t : null; };
  const bugun = kur(simdi.getFullYear(), simdi.getMonth(), simdi.getDate());
  const gelecek = (a, g) => { const t = kur(simdi.getFullYear(), a, g); return t && t < bugun ? kur(simdi.getFullYear() + 1, a, g) : t; };
  if ((m = new RegExp(`\\b(\\d{1,2})\\s+(${AYLAR.join('|')})(?:[a-z']*)(?:\\s+(20\\d\\d))?`).exec(s))) {
    const a = AYLAR.indexOf(m[2]); d = m[3] ? kur(+m[3], a, +m[1]) : gelecek(a, +m[1]); parca = m[0];
  } else if ((m = /\b(\d{1,2})[./](\d{1,2})[./](20\d\d)\b/.exec(s))) { d = kur(+m[3], m[2] - 1, +m[1]); parca = m[0]; }
  else if ((m = /\b(20\d\d)-(\d\d)-(\d\d)\b/.exec(s))) { d = kur(+m[1], m[2] - 1, +m[3]); parca = m[0]; }
  else if ((m = /\b(\d{1,3})\s+(gun|hafta)\s+sonra(ki|ya|sina)?/.exec(s))) {
    d = new Date(bugun); d.setDate(d.getDate() + m[1] * (m[2] === 'hafta' ? 7 : 1)); parca = m[0];
  } else if ((m = /\byarin(ki)?\b/.exec(s))) { d = new Date(bugun); d.setDate(d.getDate() + 1); parca = m[0]; }
  else if (/\byilbasi/.test(s)) d = new Date(simdi.getFullYear() + 1, 0, 1);
  if (!d) return null;
  const saat = /\b([01]?\d|2[0-3])[:.]([0-5]\d)\b/.exec(parca ? s.replace(parca, ' ') : s);
  if (saat) d.setHours(+saat[1], +saat[2]);
  else if (/sinav|final|vize/.test(s)) d.setHours(9);
  // sade() uzunluğu koruduğu için konumlar özgün metinle birebir örtüşür
  let kalan = metin;
  for (const p of [saat?.[0], parca].filter(Boolean)) {
    const i = sade(kalan).indexOf(p);
    if (i >= 0) kalan = `${kalan.slice(0, i)} ${kalan.slice(i + p.length)}`;
  }
  return { iso: yerelIso(d), kalan };
}

const maddeler = (s) => s.split(/\s*[,;\n]\s*|\s+ve\s+/).map((x) => buyukBas(x.trim().replace(/[.!]$/, ''))).filter(Boolean).slice(0, 30);
const ikiNokta = (s) => { const i = s.search(/:(?!\/\/|\d)/); return i < 0 ? null : [s.slice(0, i).trim(), s.slice(i + 1).trim()]; };
const ciftler = (s) => [...s.matchAll(/(\p{L}[\p{L}\d.]*)\s*[:=]?\s+(\d+(?:[.,]\d+)?)/gu)].map((m) => ({ label: buyukBas(m[1]), value: Number(m[2].replace(',', '.')) })).slice(0, 12);

const sor = (message) => ({ kind: 'ask', message, ops: [] });
const ops = (message, ...l) => ({ kind: 'ops', message, ops: l });
const yeni = (widget, size) => ops('Bunu tuvaline hazırladım.', { action: 'create', size, widget });

function sayimBasligi(kalan) {
  const s = sade(kalan);
  const i = s.search(/\bgeri sayim|\bne kadar kaldi|\bkac gun|\bkalan/);
  const t = (i >= 0 ? kalan.slice(0, i) : kalan)
    .replace(/^\s*(bana|benim|bir)\s+/i, '').replace(/[’'][\p{L}]+/gu, '').replace(/\s+(için|icin|bir)\s*$/i, '').replace(/[,:–-]+\s*$/, '').replace(/\s+/g, ' ').trim()
    .replace(/([ıiuü])n[ae]$/u, '$1').replace(/([ıiuü]m)[ae]$/u, '$1').replace(/y[ae]$/u, '');
  return buyukBas(t) || 'Geri sayım';
}

function olustur(metin, now) {
  const s = sade(metin);
  const iki = ikiNokta(metin);
  const url = /https?:\/\/\S+/i.exec(metin)?.[0];
  let m;

  if (/pomodoro|zamanlayici|kronometre|odaklan|odak suresi/.test(s)) {
    m = /(\d{1,3})\s*(dakika|dk)/.exec(s);
    return yeni({ type: 'timer', title: /pomodoro/.test(s) ? 'Pomodoro' : 'Odak süresi', minutes: m ? +m[1] : 25 });
  }
  if (/geri sayim|kac gun|ne kadar kaldi|\bkalan (gun|sure)/.test(s)) {
    const t = tarihBul(metin, now);
    if (!t) return sor('Hangi tarihe kadar sayayım? Örneğin “15 Ocak 09:00”.');
    return yeni({ type: 'countdown', title: sayimBasligi(t.kalan), target: t.iso, progress: /ilerleme/.test(s) });
  }
  if (/grafi[kg]|cizelge/.test(s)) {
    const data = ciftler(iki ? iki[1] : metin);
    if (!data.length) return sor('Grafikte hangi değerler olsun? Örneğin “Pzt 3, Sal 5, Çar 2”.');
    const ad = (iki ? iki[0] : '').replace(/\s*(çizgi|sütun|çubuk)?\s*(grafiği|grafigi|grafik).*$/i, '').trim();
    return yeni({ type: 'chart', title: buyukBas(ad) || 'Grafik', chart: /cizgi/.test(s) ? 'line' : 'bar', data });
  }
  if (/hava/.test(s)) {
    m = /([\p{L}]+(?:\s+[\p{L}]+)?)(?:['’][\p{L}]+)?\s+(?:için\s+)?hava/iu.exec(metin);
    const city = m ? m[1].split(/\s+/).filter((k) => !/^(bugun|bugunku|yarin|yarinki|bana|guncel|bir|icin|haftalik|simdiki)$/.test(sade(k))).join(' ') : '';
    if (!city) return sor('Hangi şehrin hava durumunu göstereyim?');
    return yeni({ type: 'weather', title: 'Hava durumu', city: buyukBas(city) });
  }
  if (/yapilacak|\bgorev|alisveris|listesi\b|todo/.test(s)) {
    const title = /alisveris/.test(s) ? 'Alışveriş listesi' : /bugun/.test(s) ? 'Bugünkü yapılacaklar' : 'Yapılacaklar';
    return yeni({ type: 'todo', title, items: iki ? maddeler(iki[1]).map((text) => ({ text, done: false })) : [] });
  }
  const site = Object.keys(SITE).find((k) => new RegExp(`\\b${k}`).test(s));
  if (url || (site && /link|baglanti|kisayol|ekle|koy/.test(s))) {
    const adres = url ?? SITE[site];
    let host = ''; try { host = new URL(adres).hostname.replace(/^www\./, ''); } catch { /* şema reddeder */ }
    return yeni({ type: 'link', title: url ? host || 'Bağlantı' : metin.match(new RegExp(site, 'i'))?.[0] ?? buyukBas(site), url: adres });
  }
  if (/link|baglanti/.test(s)) return sor('Hangi adrese bağlansın? Tam adresi yaz.');
  if (/aliskanlik|her gun/.test(s)) {
    const t = metin.replace(/her gün/i, '').replace(/alışkanl\S*/i, '').replace(/\b(takip\S*|takibi|ekle|koy|bir|için)(?=\s|$)/gi, '').replace(/\s+/g, ' ').trim();
    return yeni({ type: 'habit', title: buyukBas(t) || 'Alışkanlık' });
  }
  if (/\bsaat/.test(s)) {
    const y = Object.keys(DILIM).find((k) => s.includes(k));
    return yeni({ type: 'clock', title: y ? y.split(' ').map(buyukBas).join(' ') : 'Saat', timezone: DILIM[y] ?? 'Europe/Istanbul' });
  }
  if (/\bnot\b|\bnotu\b|\byaz\b|hatirlat/.test(s)) {
    const text = iki ? iki[1] : metin.replace(/^\s*(şunu\s+)?(not al|not ekle|not|yaz)\s*/i, '').replace(/\s*(diye|not al|not ekle|yaz|ekle)\s*$/i, '').trim();
    return yeni({ type: 'note', title: 'Not', text: buyukBas(text) });
  }
  return null;
}

function hedefBul(s, widgets) {
  const kok = (t) => sade(t).split(/\s+/).filter((k) => k.length > 2);
  const puanli = widgets.map((w) => ({
    w, p: (TUR_KELIME[w.type]?.test(s) ? 2 : 0) + kok(w.title).filter((k) => s.includes(k.slice(0, Math.max(3, k.length - 1)))).length * 3,
  })).filter((x) => x.p).sort((a, b) => b.p - a.p);
  if (!puanli.length) return [];
  return puanli.filter((x) => x.p === puanli[0].p).map((x) => x.w);
}

const FIIL = /\b(sil|kaldir|buyut|kucult|tasi|degistir|guncelle|tamamla|isaretle)|ilerleme cubu|\b(adi|ismi|basligi|rengi)(ni|n)?\b|\b(sari|mavi|kirmizi|turuncu|yesil|mor|beyaz) (yap|olsun)|cizgi yap|sutun yap|listeye|listeme|listesine|\b(saga|sola|yukari|asagi|ortaya)\b/;

function guncelle(metin, now, w) {
  const s = sade(metin), op = (ek, mesaj = 'Değişikliği hazırladım.') => ops(mesaj, { action: 'update', targetId: w.id, ...ek });
  let m;
  if (/\b(sil|kaldir)/.test(s) && !/\b(cubu|ilerleme)/.test(s)) return ops(`“${w.title}” kutusunu kaldırayım mı?`, { action: 'delete', targetId: w.id });
  if (/buyut|daha buyuk/.test(s)) return op({ size: 'bigger' });
  if (/kucult|daha kucuk/.test(s)) return op({ size: 'smaller' });
  if (/ilerleme|\bcubu/.test(s) && w.type === 'countdown') return op({ widget: { progress: !/(kaldir|sil)/.test(s) } });
  if ((m = /\b(sari|mavi|kirmizi|turuncu|yesil|mor|beyaz)\b/.exec(s))) return op({ widget: { color: RENK[m[1]] } });
  if ((m = /(?:adını|ismini|başlığını|adı|ismi|başlığı)\s+[“"']?(.+?)[”"']?\s+(?:yap|olsun|olarak değiştir)/iu.exec(metin))) return op({ widget: { title: m[1] } });
  if (w.type === 'chart' && /cizgi|sutun|cubuk/.test(s)) return op({ widget: { chart: /cizgi/.test(s) ? 'line' : 'bar' } });
  const yer = [[/\bsaga\b/, 'right'], [/\bsola\b/, 'left'], [/\bortaya\b/, 'center'], [/\b(yukari|uste)\b/, 'top'], [/\b(asagi|alta)\b/, 'bottom']].find(([r]) => r.test(s));
  if (yer) return op({ position: yer[1] });
  if (w.type === 'todo') {
    if (/tamamla|isaretle|bitti/.test(s)) {
      const items = w.items.map((i) => ({ ...i, done: i.done || s.includes(sade(i.text)) }));
      if (items.some((i, n) => i.done !== w.items[n].done)) return op({ widget: { items } });
      return sor('Hangi maddeyi tamamladın?');
    }
    const iki = ikiNokta(metin);
    const ham = iki ? iki[1] : metin.replace(/^.*?(listeye|listeme|listesine|yapılacaklara|yapılacaklarıma)\s+/iu, '').replace(/\s+(ekle|koy|yaz)\S*\s*$/iu, '');
    if (ham.trim()) return op({ widget: { items: [...w.items, ...maddeler(ham).map((text) => ({ text, done: false }))].slice(0, 30) } });
  }
  if (w.type === 'countdown') { const t = tarihBul(metin, now); if (t) return op({ widget: { target: t.iso } }); }
  if (w.type === 'chart') {
    const ek = ciftler(metin);
    if (ek.length) return op({ widget: { data: [...w.data.filter((d) => !ek.some((e) => e.label === d.label)), ...ek].slice(0, 12) } });
  }
  if (w.type === 'timer' && (m = /(\d{1,3})\s*(dakika|dk)?/.exec(s))) return op({ widget: { minutes: +m[1] } });
  if (w.type === 'clock') { const y = Object.keys(DILIM).find((k) => s.includes(k)); if (y) return op({ widget: { title: y.split(' ').map(buyukBas).join(' '), timezone: DILIM[y] } }); }
  if (w.type === 'weather') { const c = metin.trim().split(/\s+/)[0].replace(/['’].*$/, ''); if (c && !FIIL.test(sade(c))) return op({ widget: { city: buyukBas(c) } }); }
  if (w.type === 'note') {
    const ek = metin.replace(/\s+(ekle|yaz)\s*$/iu, '').trim();
    if (ek) return op({ widget: { text: w.text ? `${w.text}\n${ek}` : ek } });
  }
  if (w.type === 'link') { const u = /https?:\/\/\S+/i.exec(metin)?.[0]; if (u) return op({ widget: { url: u } }); }
  return sor(`“${w.title}” için bunu çözemedim. “Büyüt”, “mavi yap”, “adını Final yap” ya da “sil” gibi söyleyebilirsin.`);
}

export function yerelKarar({ intent, now, widgets = [], targetId = null, previous = null }) {
  const metin = (previous ? `${previous.intent} ${intent}` : intent).trim();
  const s = sade(metin);
  if (targetId) {
    const w = widgets.find((x) => x.id === targetId);
    if (w) return guncelle(intent, now, w);
  }
  if (FIIL.test(s) && widgets.length) {
    const h = hedefBul(s, widgets);
    if (h.length === 1) return guncelle(metin, now, h[0]);
    if (h.length > 1) return sor(`Hangisi: ${h.map((w) => `“${w.title}”`).join(', ')}? Kutunun üstündeki kaleme basıp da söyleyebilirsin.`);
  }
  return olustur(metin, now) ?? {
    kind: 'refuse', ops: [],
    message: `Yerel motor bunu anlamadı. Şunları yapabilirim: ${Object.values(KATALOG).map((k) => k.ad.toLocaleLowerCase('tr')).join(', ')}.`,
  };
}
