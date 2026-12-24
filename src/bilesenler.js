// Hazır bileşenler: doğrulanmış kutu tanımını çizer. Her biri {el, tik?} döndürür.
// api: { durum, durumYaz(yeni), specYaz(yeni), onizleme }
import { h, s } from './dom.js';

const iki = (n) => String(n).padStart(2, '0');
const sayi = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 });

function note(k, api) {
  const alan = h('textarea', { class: 'not', 'aria-label': `${k.title} metni`, placeholder: 'Buraya yaz', maxlength: '2000', readonly: api.onizleme, onchange: () => api.specYaz({ ...k, text: alan.value }) });
  alan.value = k.text;
  return { el: alan };
}

function todo(k, api) {
  const yaz = (items) => api.specYaz({ ...k, items });
  const biten = k.items.filter((i) => i.done).length;
  const yeni = h('input', { class: 'madde-ekle', placeholder: 'Madde ekle', 'aria-label': 'Yeni madde', maxlength: '200' });
  return { el: h('div', { class: 'liste' },
    h('ul', {}, k.items.map((m, n) => h('li', {}, h('label', {},
      h('input', { type: 'checkbox', checked: m.done, disabled: api.onizleme, onchange: (e) => yaz(k.items.map((x, i) => (i === n ? { ...x, done: e.target.checked } : x))) }),
      h('span', {}, m.text))))),
    !api.onizleme && k.items.length < 30 && h('form', { onsubmit: (e) => { e.preventDefault(); if (yeni.value.trim()) yaz([...k.items, { text: yeni.value.trim(), done: false }]); } }, yeni),
    k.items.length > 0 && h('p', { class: 'alt' }, `${biten}/${k.items.length} tamam`)) };
}

function countdown(k) {
  const hedef = new Date(k.target), bas = k.start ? new Date(k.start) : null;
  const buyuk = h('strong', { class: 'sayi' }), kucuk = h('span', { class: 'saatler' });
  const cubuk = k.progress && h('progress', { max: '100', 'aria-label': 'Geçen süre' });
  const tarih = hedef.toLocaleString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const tik = () => {
    const f = Math.max(0, hedef - Date.now()), sn = Math.floor(f / 1000);
    if (!sn) { buyuk.textContent = 'Geldi'; kucuk.textContent = ''; } else {
      const g = Math.floor(sn / 86400), sa = Math.floor(sn / 3600) % 24, d = Math.floor(sn / 60) % 60;
      buyuk.textContent = g ? `${g} gün` : `${iki(sa)}:${iki(d)}`;
      kucuk.textContent = g ? `${sa} saat ${d} dk` : `${iki(sn % 60)} saniye`;
    }
    if (cubuk) cubuk.value = bas && hedef > bas ? Math.min(100, Math.max(0, ((Date.now() - bas) / (hedef - bas)) * 100)) : 0;
  };
  tik();
  return { tik, el: h('div', { class: 'orta' }, h('p', { class: 'satir' }, buyuk, kucuk), cubuk, h('p', { class: 'alt' }, tarih)) };
}

function link(k) {
  return { el: h('a', { class: 'baglanti', href: k.url, target: '_blank', rel: 'noopener noreferrer' }, new URL(k.url).hostname.replace(/^www\./, ''), h('span', { 'aria-hidden': 'true' }, ' ↗')) };
}

function clock(k) {
  const saat = h('strong', { class: 'sayi' }), gun = h('p', { class: 'alt' });
  const f1 = new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: k.timezone });
  const f2 = new Intl.DateTimeFormat('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: k.timezone });
  const tik = () => { const d = new Date(); saat.textContent = f1.format(d); gun.textContent = f2.format(d); };
  tik();
  return { tik, el: h('div', { class: 'orta' }, saat, gun) };
}

const havaAdi = (c) => (c === 0 ? 'Açık' : c <= 2 ? 'Az bulutlu' : c === 3 ? 'Çok bulutlu' : c <= 48 ? 'Sisli' : c <= 57 ? 'Çisenti' : c <= 67 ? 'Yağmurlu' : c <= 77 ? 'Karlı' : c <= 82 ? 'Sağanak' : c <= 86 ? 'Kar sağanağı' : 'Fırtına');
const onbellek = new Map();
async function getir(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!r.ok) throw new Error('servis');
  return r.json();
}
async function havaGetir(sehir) {
  const o = onbellek.get(sehir);
  if (o && Date.now() - o.t < 600_000) return o.v;
  const yer = (await getir(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(sehir)}&count=1&language=tr`)).results?.[0];
  if (!yer) return null;
  const d = await getir(`https://api.open-meteo.com/v1/forecast?latitude=${yer.latitude}&longitude=${yer.longitude}&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=3`);
  const v = { ad: yer.name, isi: Math.round(d.current.temperature_2m), durum: havaAdi(d.current.weather_code), gunler: d.daily.time.map((t, i) => ({ t, ust: Math.round(d.daily.temperature_2m_max[i]), alt: Math.round(d.daily.temperature_2m_min[i]) })) };
  onbellek.set(sehir, { t: Date.now(), v });
  return v;
}
function weather(k) {
  const el = h('div', { class: 'orta' });
  let son = 0;
  const yukle = async () => {
    son = Date.now();
    if (!el.childElementCount) el.replaceChildren(h('p', { class: 'alt' }, `${k.city} için hava alınıyor…`));
    try {
      const v = await havaGetir(k.city);
      if (!v) { el.replaceChildren(h('p', {}, `“${k.city}” bulunamadı. Kalemle şehri düzeltebilirsin.`)); return; }
      el.replaceChildren(
        h('p', { class: 'satir' }, h('strong', { class: 'sayi' }, `${v.isi}°`), h('span', { class: 'saatler' }, `${v.ad}, ${v.durum.toLocaleLowerCase('tr')}`)),
        h('ul', { class: 'gunler' }, v.gunler.map((g, i) => h('li', {}, h('span', {}, i ? new Date(`${g.t}T12:00`).toLocaleDateString('tr-TR', { weekday: 'short' }) : 'Bugün'), h('span', {}, `${g.ust}° / ${g.alt}°`)))));
    } catch {
      el.replaceChildren(h('p', {}, 'Hava bilgisi alınamadı.'), h('button', { type: 'button', class: 'ufak', onclick: () => { el.replaceChildren(); yukle(); } }, 'Tekrar dene'));
    }
  };
  yukle();
  return { el, tik: () => { if (Date.now() - son > 900_000) yukle(); } };
}

function chart(k) {
  const G = 100, enb = Math.max(...k.data.map((d) => d.value)) || 1, n = k.data.length;
  const oran = (v) => (v / enb) * 100;
  const tablo = h('table', { class: 'gizli' }, h('caption', {}, k.title), k.data.map((d) => h('tr', {}, h('th', { scope: 'row' }, d.label), h('td', {}, sayi.format(d.value)))));
  const etiketler = h('div', { class: 'eksen' }, k.data.map((d) => h('span', { title: d.label }, d.label)));
  const sutunlar = k.data.map((d) => {
    const ic = k.chart === 'bar' ? h('i', { class: 'sutun' }) : h('i', { class: 'nokta' });
    const hiza = h('span', { class: 'kolon', title: `${d.label}: ${sayi.format(d.value)}` }, h('b', {}, sayi.format(d.value)), ic);
    hiza.style.setProperty('--v', `${oran(d.value)}%`);
    return hiza;
  });
  const cizgi = k.chart === 'line' && s('svg', { viewBox: `0 0 ${G} 100`, preserveAspectRatio: 'none', class: 'cizgi' },
    s('polyline', { points: k.data.map((d, i) => `${((i + 0.5) / n) * G},${100 - oran(d.value)}`).join(' ') }));
  return { el: h('div', { class: 'grafik' }, h('div', { class: `cizim ${k.chart}`, 'aria-hidden': 'true' }, h('div', { class: 'alan' }, cizgi, sutunlar)), etiketler, tablo) };
}

function timer(k, api) {
  const toplam = k.minutes * 60_000;
  const kalan = () => (api.durum.bitis ? Math.max(0, api.durum.bitis - Date.now()) : Math.min(toplam, api.durum.kalan ?? toplam));
  const saat = h('strong', { class: 'sayi', role: 'timer' });
  const dugme = h('button', { type: 'button', class: 'ufak', disabled: api.onizleme, onclick: () => {
    const f = kalan();
    api.durumYaz(api.durum.bitis && f > 0 ? { kalan: f } : { bitis: Date.now() + (f || toplam) }); tik();
  } });
  const sifirla = h('button', { type: 'button', class: 'ufak', disabled: api.onizleme, onclick: () => { api.durumYaz({}); tik(); } }, 'Sıfırla');
  function tik() {
    const sn = Math.ceil(kalan() / 1000);
    saat.textContent = `${iki(Math.floor(sn / 60))}:${iki(sn % 60)}`;
    dugme.textContent = sn === 0 ? 'Yeniden başlat' : api.durum.bitis ? 'Duraklat' : 'Başlat';
  }
  tik();
  return { tik, el: h('div', { class: 'orta' }, saat, h('p', { class: 'dugmeler' }, dugme, sifirla)) };
}

const gunAdi = (d) => `${d.getFullYear()}-${iki(d.getMonth() + 1)}-${iki(d.getDate())}`;
function habit(k, api) {
  const el = h('div', { class: 'orta' });
  let cizilen = '';
  const ciz = () => {
    const bugun = new Date(); cizilen = gunAdi(bugun);
    const yapilan = new Set(Array.isArray(api.durum.gunler) ? api.durum.gunler : []);
    const gun = (n) => { const d = new Date(bugun); d.setDate(d.getDate() - n); return d; };
    let seri = 0; for (let n = yapilan.has(cizilen) ? 0 : 1; yapilan.has(gunAdi(gun(n))); n++) seri++;
    el.replaceChildren(
      h('div', { class: 'hafta' }, [6, 5, 4, 3, 2, 1, 0].map((n) => {
        const d = gun(n), a = gunAdi(d);
        return h('button', { type: 'button', disabled: api.onizleme, 'aria-pressed': String(yapilan.has(a)), 'aria-label': d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' }), onclick: () => {
          yapilan.has(a) ? yapilan.delete(a) : yapilan.add(a);
          api.durumYaz({ gunler: [...yapilan].sort().slice(-400) }); ciz();
        } }, d.toLocaleDateString('tr-TR', { weekday: 'short' }));
      })),
      h('p', { class: 'alt' }, seri ? `${seri} gündür sürüyor` : 'Bugünü işaretleyerek başla'));
  };
  ciz();
  return { el, tik: () => { if (gunAdi(new Date()) !== cizilen) ciz(); } };
}

const HEPSI = { note, todo, countdown, link, clock, weather, chart, timer, habit };
export const ciz = (spec, api) => HEPSI[spec.type](spec, api);
