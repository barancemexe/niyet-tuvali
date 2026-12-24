import { h, ikon } from './dom.js';
import { ciz } from './bilesenler.js';
import { kararDogrula, kutuDogrula, KATALOG, SUTUN } from './sema.js';
import { yerelIso } from './istem.js';
import { llmKarar, NiyetHatasi } from './llm.js';
import { yerelKarar } from './niyet-yerel.js';
import { enYakinBos, boyutlandir, yerlestir, altSinir } from './yerlesim.js';
import * as depo from './depo.js';

const kok = document.getElementById('uygulama');
const simdi = () => yerelIso(new Date());
let S = null;        // oturum açıkken tuval durumu
let vekil = '';      // sunucuda bağlı modelin adı
let U = {};          // arayüz düğümleri

/* ---------- giriş ---------- */
function girisEkrani() {
  S = null;
  const ad = h('input', { id: 'ad', autocomplete: 'username', required: true, maxlength: '30' });
  const parola = h('input', { id: 'parola', type: 'password', autocomplete: 'current-password', required: true });
  const hata = h('p', { class: 'hata', role: 'alert' });
  const dene = async (fn) => {
    hata.textContent = '';
    if (!ad.value.trim() || !parola.value) { hata.textContent = 'Kullanıcı adını ve parolanı yaz.'; return; }
    try { tuvalEkrani(await fn(ad.value, parola.value)); } catch (e) { hata.textContent = e.message; }
  };
  document.body.className = 'giris';
  kok.replaceChildren(
    h('div', { class: 'giris-sol' }, h('p', { class: 'marka' }, 'Niyet Tuvali'), h('h1', {}, 'Boş başlar. Sen söyledikçe dolar.'),
      h('p', {}, 'Ne görmek istediğini yaz, kutusu tuvaline gelsin. Beğendiğini iğnele, beğenmediğini geri çevir.')),
    h('form', { class: 'giris-form', novalidate: true, onsubmit: (e) => { e.preventDefault(); dene(depo.girisYap); } },
      h('label', { for: 'ad' }, 'Kullanıcı adı'), ad, h('label', { for: 'parola' }, 'Parola'), parola, hata,
      h('button', { class: 'ana' }, 'Giriş yap'),
      h('button', { type: 'button', class: 'ikincil', onclick: () => dene(depo.hesapAc) }, 'Yeni tuval aç'),
      h('p', { class: 'alt' }, 'Hesabın ve kutuların yalnızca bu tarayıcıda saklanır.')));
  ad.focus();
}

/* ---------- tuval ---------- */
const motorAdi = () => (depo.anahtarOku() ? 'Gemini' : vekil || 'Yerel motor');

function tuvalEkrani(kullanici) {
  const { kutular, bozuk } = depo.tuvalOku(kullanici.id);
  S = { kullanici, kutular, taslak: [], hedef: null, onceki: null, mesgul: false, sira: 0 };
  document.body.className = 'tuval-sayfasi';
  U = {
    dugumler: new Map(),
    izgara: h('div', { class: 'izgara', 'aria-label': 'Tuval' }),
    mesaj: h('div', { class: 'mesaj', role: 'status' }),
    hedef: h('div', { class: 'hedef' }),
    motor: h('button', { type: 'button', class: 'duz', onclick: ayarlar }, motorAdi()),
    giris: h('input', { class: 'niyet', 'aria-label': 'Ne görmek istiyorsun?', placeholder: 'Ne görmek istiyorsun?', maxlength: '1000', autocomplete: 'off' }),
    gonder: h('button', { class: 'gonder', 'aria-label': 'Gönder' }, ikon('gonder')),
  };
  const form = h('form', { class: 'yaz', onsubmit: (e) => { e.preventDefault(); niyet(U.giris.value); } }, U.giris, sesDugmesi(), U.gonder);
  kok.replaceChildren(
    h('header', {}, h('span', { class: 'marka' }, `${kullanici.ad} için tuval`), h('nav', {}, U.motor, h('button', { type: 'button', class: 'duz', onclick: () => { depo.cikis(); girisEkrani(); } }, 'Çıkış'))),
    U.izgara, h('div', { class: 'dok' }, U.mesaj, U.hedef, form));
  yenile();
  if (bozuk) mesaj('Kayıttaki bazı kutular okunamadı ve atlandı. Diğerleri yerinde.');
  U.giris.focus();
}

function kaydet() {
  try { depo.tuvalYaz(S.kullanici.id, S.kutular); return true; } catch {
    mesaj('Tarayıcı kaydetmeye izin vermedi; değişiklikler sayfa yenilenince kaybolabilir.', [], true); return false;
  }
}

function mesaj(metin, eylemler = [], hatali = false) {
  U.mesaj.className = `mesaj${hatali ? ' hatali' : ''}`;
  U.mesaj.replaceChildren(...(metin ? [h('p', {}, metin), ...eylemler.map(([ad, fn]) => h('button', { type: 'button', class: 'ufak', onclick: fn }, ad))] : []));
}

function hedefle(id) {
  S.hedef = id; S.onceki = null;
  const k = S.kutular.find((x) => x.id === id);
  U.hedef.replaceChildren(...(k ? [h('span', {}, `“${k.spec.title}” kutusunu değiştiriyorsun`), h('button', { type: 'button', class: 'ufak', onclick: () => hedefle(null) }, 'Vazgeç')] : []));
  U.giris.placeholder = k ? 'Nasıl değişsin?' : 'Ne görmek istiyorsun?';
  for (const [kid, d] of U.dugumler) d.el.classList.toggle('secili', kid === id);
  if (k) U.giris.focus();
}

/* ---------- niyet → karar → taslak ---------- */
async function niyet(ham, zorlaYerel = false) {
  const intent = ham.trim();
  if (!intent || S.mesgul) return;
  if (S.taslak.length) { mesaj('Önce bekleyen öneriye karar ver: saklayayım mı?'); return; }
  const oturum = S, baglam = {
    intent, now: simdi(), targetId: S.hedef, previous: S.onceki,
    widgets: S.kutular.map((k) => ({ id: k.id, ...k.spec })),
  };
  const anahtar = depo.anahtarOku(), yerel = zorlaYerel || !(anahtar || vekil);
  mesgul(true); mesaj('Düşünüyorum…');
  try {
    let ham2, yedek = '';
    if (yerel) ham2 = yerelKarar(baglam);
    else {
      try { ham2 = await llmKarar(baglam, { anahtar, vekil }); } catch (e) {
        // Sunucudaki model çalışmıyorsa yerel motor çözebildiği isteği üstlenir ve bunu söyler.
        const y = !anahtar && e instanceof NiyetHatasi ? yerelKarar(baglam) : null;
        if (!y || y.kind === 'refuse') throw e;
        ham2 = y; yedek = 'Yapay zekâ şu an yanıt vermiyor, bunu yerel motor hazırladı. ';
      }
    }
    if (S !== oturum) return;
    const karar = kararDogrula(ham2, S.kutular);
    if (!karar.ok) {
      console.warn('Reddedilen karar:', karar.error);
      throw new NiyetHatasi('sema', yerel ? 'Bu istekten geçerli bir kutu çıkmadı. Biraz daha açık yazar mısın?' : 'Yapay zekânın önerisi geçerli bir kutu değildi, bu yüzden uygulamadım.');
    }
    uygula({ ...karar.value, message: yedek + karar.value.message }, intent);
  } catch (e) {
    if (S !== oturum) return;
    if (!(e instanceof NiyetHatasi)) console.error(e);
    const eylem = [['Tekrar dene', () => niyet(intent, zorlaYerel)]];
    if (!yerel) eylem.push(['Yerel motorla dene', () => niyet(intent, true)]);
    mesaj(e instanceof NiyetHatasi ? e.message : 'Beklenmeyen bir sorun oldu. Tuvalinde hiçbir şey değişmedi.', eylem, true);
  } finally { if (S === oturum) mesgul(false); }
}

function mesgul(v) { S.mesgul = v; U.gonder.disabled = v; U.giris.readOnly = v; document.body.classList.toggle('mesgul', v); }

function uygula(karar, intent) {
  U.giris.value = '';
  if (karar.kind !== 'ops') {
    S.onceki = karar.kind === 'ask' ? { intent: S.onceki ? `${S.onceki.intent} ${intent}` : intent, question: karar.message } : null;
    mesaj(karar.message); U.giris.focus(); return;
  }
  const tam = S.onceki ? `${S.onceki.intent} ${intent}` : intent;
  hedefle(null);
  const yerler = () => S.kutular.filter((k) => !S.taslak.some((t) => t.id === k.id)).concat(S.taslak);
  for (const op of karar.ops) {
    if (op.action === 'create') {
      const id = crypto.randomUUID().slice(0, 8);
      const spec = op.widget.type === 'countdown' ? { ...op.widget, start: simdi() } : op.widget;
      S.taslak.push({ mod: 'yeni', id, spec, ...yerlestir({ type: spec.type, size: op.size, position: op.position, digerleri: yerler() }), durum: {}, niyet: tam });
    } else {
      const k = S.kutular.find((x) => x.id === op.targetId);
      if (op.action === 'delete') { S.taslak.push({ ...k, mod: 'sil', niyet: tam }); continue; }
      let { size } = op;
      if (op.widget.type !== k.spec.type && size === 'keep') size = 'medium';
      const digerleri = yerler().filter((x) => x.id !== k.id);
      const r = yerlestir({ r: k, type: op.widget.type, size, position: op.position, digerleri });
      S.taslak.push({ ...k, ...r, spec: op.widget, durum: op.widget.type === k.spec.type ? k.durum : {}, mod: 'degis', niyet: tam });
    }
  }
  mesaj(karar.message); yenile();
  const ilk = U.dugumler.get(S.taslak[0].id).el;
  ilk.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  ilk.querySelector('.karar .ana').focus({ preventScroll: true });
}

function kararVer(t, evet) {
  S.taslak = S.taslak.filter((x) => x !== t);
  if (!evet) mesaj(t.mod === 'yeni' ? `“${t.spec.title}” saklanmadı.` : 'Olduğu gibi kaldı.');
  else if (t.mod === 'sil') kaldir(t.id);
  else {
    const adim = { niyet: t.niyet, spec: t.spec };
    const eski = S.kutular.find((k) => k.id === t.id);
    const yeni = { id: t.id, spec: t.spec, x: t.x, y: t.y, w: t.w, h: t.h, durum: t.durum, iz: [...(eski?.iz ?? []), adim].slice(-12) };
    S.kutular = eski ? S.kutular.map((k) => (k === eski ? yeni : k)) : [...S.kutular, yeni];
    if (kaydet()) mesaj(t.mod === 'yeni' ? `“${t.spec.title}” tuvaline iğnelendi.` : `“${t.spec.title}” güncellendi.`);
  }
  yenile();
  if (evet && t.mod === 'yeni') U.dugumler.get(t.id)?.el.classList.add('ignelendi');
  if (!S.taslak.length) U.giris.focus({ preventScroll: true });
}

function kaldir(id) {
  const k = S.kutular.find((x) => x.id === id), s = S;
  if (!k) return;
  S.kutular = S.kutular.filter((x) => x !== k);
  if (S.hedef === id) hedefle(null);
  if (kaydet()) mesaj(`“${k.spec.title}” silindi.`, [['Geri al', () => {
    if (S !== s) return;
    S.kutular.push({ ...k, ...enYakinBos(k, S.kutular.concat(S.taslak)) });
    if (kaydet()) mesaj(`“${k.spec.title}” geri geldi.`);
    yenile();
  }]]);
  yenile();
}

/* ---------- çizim ---------- */
function yenile() {
  const taslakta = new Map(S.taslak.map((t) => [t.id, t]));
  const liste = S.kutular.map((k) => taslakta.get(k.id) ?? k).concat(S.taslak.filter((t) => t.mod === 'yeni')).sort((a, b) => a.y - b.y || a.x - b.x);
  document.body.classList.toggle('bos', !liste.length);
  for (const [id, d] of U.dugumler) if (!liste.some((k) => k.id === id)) { d.el.remove(); U.dugumler.delete(id); }
  liste.forEach((k, i) => {
    const anahtar = JSON.stringify([k.spec, k.mod ?? '', k.iz?.length ?? 0]);
    let d = U.dugumler.get(k.id);
    if (d?.anahtar !== anahtar) {
      const yeni = kutuCiz(k); yeni.anahtar = anahtar;
      d ? d.el.replaceWith(yeni.el) : U.izgara.append(yeni.el);
      U.dugumler.set(k.id, d = yeni);
    }
    yerYaz(d.el, k);
    if (U.izgara.children[i] !== d.el) U.izgara.insertBefore(d.el, U.izgara.children[i] ?? null);
  });
}
const yerYaz = (el, r) => { for (const a of ['x', 'y', 'w', 'h']) el.style.setProperty(`--${a}`, r[a]); };

function kutuCiz(k) {
  const { spec, mod } = k;
  const canli = () => S.kutular.find((x) => x.id === k.id);
  const api = {
    onizleme: Boolean(mod),
    get durum() { return (mod ? k : canli())?.durum ?? {}; },
    durumYaz(d) { const c = canli(); if (c) { c.durum = d; kaydet(); } },
    specYaz(s) {
      const c = canli(), d = kutuDogrula(s);
      if (!c || !d.ok) return;
      c.spec = d.value; kaydet();
      const odak = U.dugumler.get(k.id)?.el.contains(document.activeElement) && document.activeElement.className === 'madde-ekle';
      yenile();
      if (odak) U.dugumler.get(k.id).el.querySelector('.madde-ekle')?.focus();
    },
  };
  let govde;
  try { govde = ciz(spec, api); } catch (e) { console.error(e); govde = { el: h('p', {}, 'Bu kutu çizilemedi.') }; }
  const el = h('article', { class: `kutu ${spec.type} r-${spec.color}${mod ? ` taslak ${mod}` : ''}`, 'data-id': k.id, 'aria-label': `${KATALOG[spec.type].ad}: ${spec.title}` });
  const tutamak = h(mod ? 'div' : 'button', mod ? { class: 'tutamak' } : { type: 'button', class: 'tutamak', 'aria-label': `${spec.title}. Taşımak için sürükle ya da ok tuşlarını kullan. Boyut için Shift ve ok.` }, h('h2', {}, spec.title));
  el.append(tutamak, h('div', { class: 'govde' }, govde.el));
  if (mod) {
    el.append(h('div', { class: 'karar', role: 'group', 'aria-label': 'Karar' }, h('span', {}, mod === 'sil' ? 'Sileyim mi?' : 'Saklayayım mı?'),
      h('button', { type: 'button', class: 'ana', onclick: () => kararVer(k, true) }, 'Evet'), h('button', { type: 'button', class: 'ikincil', onclick: () => kararVer(k, false) }, 'Hayır')));
  } else {
    const kose = h('span', { class: 'kose', 'aria-hidden': 'true' });
    el.append(h('i', { class: 'igne', 'aria-hidden': 'true' }),
      h('div', { class: 'araclar' },
        h('button', { type: 'button', title: 'Değiştir', 'aria-label': `${spec.title}: değiştir`, onclick: () => hedefle(k.id) }, ikon('kalem')),
        h('button', { type: 'button', title: 'Niyet izi', 'aria-label': `${spec.title}: niyet izi`, onclick: () => izGoster(k.id) }, ikon('iz')),
        h('button', { type: 'button', title: 'Sil', 'aria-label': `${spec.title}: sil`, onclick: () => kaldir(k.id) }, ikon('sil'))), kose);
    surukle(tutamak, el, k.id, 'tasi'); surukle(kose, el, k.id, 'boy');
    tutamak.addEventListener('keydown', (e) => tusla(e, k.id));
    el.classList.toggle('secili', S.hedef === k.id);
  }
  return { el, tik: govde.tik };
}

/* ---------- taşı ve boyutlandır ---------- */
const digerleri = (id) => S.kutular.filter((k) => k.id !== id).concat(S.taslak.filter((t) => t.id !== id));

function surukle(tut, el, id, tur) {
  tut.addEventListener('pointerdown', (e) => {
    if (e.button || matchMedia('(max-width: 760px)').matches) return;
    const k = S.kutular.find((x) => x.id === id);
    if (!k) return;
    e.preventDefault(); tut.focus?.({ preventScroll: true }); tut.setPointerCapture(e.pointerId);
    const st = getComputedStyle(U.izgara), ara = parseFloat(st.columnGap);
    const kol = (U.izgara.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight) + ara) / SUTUN, sat = parseFloat(st.gridAutoRows) + ara;
    const bas = { x: e.pageX, y: e.pageY }, ilk = { x: k.x, y: k.y, w: k.w, h: k.h }, diger = digerleri(id);
    const golge = h('div', { class: 'golge' });
    let sonuc = ilk;
    U.izgara.append(golge); yerYaz(golge, ilk);
    U.izgara.classList.add('calisiyor'); el.classList.add('hareketli');
    const kay = (ev) => {
      const dx = ev.pageX - bas.x, dy = ev.pageY - bas.y, gx = Math.round(dx / kol), gy = Math.round(dy / sat);
      if (tur === 'tasi') { el.style.transform = `translate(${dx}px, ${dy}px)`; sonuc = enYakinBos({ ...ilk, x: ilk.x + gx, y: ilk.y + gy }, diger); }
      else { sonuc = boyutlandir(ilk, ilk.w + gx, ilk.h + gy, k.spec.type, diger); yerYaz(el, sonuc); }
      yerYaz(golge, sonuc);
    };
    const bitir = (ev) => {
      tut.removeEventListener('pointermove', kay); tut.removeEventListener('pointerup', bitir); tut.removeEventListener('pointercancel', bitir);
      golge.remove(); el.style.transform = ''; el.classList.remove('hareketli'); U.izgara.classList.remove('calisiyor');
      if (ev.type === 'pointerup') { Object.assign(k, sonuc); kaydet(); }
      yenile();
    };
    tut.addEventListener('pointermove', kay); tut.addEventListener('pointerup', bitir); tut.addEventListener('pointercancel', bitir);
  });
}

function tusla(e, id) {
  const y = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  const k = S.kutular.find((x) => x.id === id);
  if (!y || !k) return;
  e.preventDefault();
  const d = digerleri(id);
  if (e.shiftKey) Object.assign(k, boyutlandir(k, k.w + y[0], k.h + y[1], k.spec.type, d));
  else {
    // Aynı yönde ilk boş yere atla
    for (let r = { x: k.x + y[0], y: k.y + y[1], w: k.w, h: k.h }; r.x >= 0 && r.x + r.w <= SUTUN && r.y >= 0 && r.y <= altSinir(d) + 1; r = { ...r, x: r.x + y[0], y: r.y + y[1] }) {
      const b = enYakinBos(r, d);
      if (b && b.x === r.x && b.y === r.y) { Object.assign(k, r); break; }
    }
  }
  kaydet(); yenile();
  U.dugumler.get(id).el.querySelector('.tutamak').focus();
}

/* ---------- pencereler ---------- */
function pencere(baslik, ...ic) {
  const d = h('dialog', { 'aria-label': baslik, onclose: () => d.remove() }, h('h2', {}, baslik), ...ic);
  document.body.append(d); d.showModal(); return d;
}

function izGoster(id) {
  const k = S.kutular.find((x) => x.id === id);
  const d = pencere(`${k.spec.title}: niyet izi`, h('p', {}, 'Bu kutuyu şu cümleler şekillendirdi. Birine dönersen önce önizlemesini görürsün.'),
    h('ol', { class: 'iz' }, k.iz.map((a, n) => h('li', {}, h('span', {}, a.niyet), n < k.iz.length - 1 && h('button', { type: 'button', class: 'ufak', onclick: () => {
      d.close();
      if (S.taslak.length) { mesaj('Önce bekleyen öneriye karar ver: saklayayım mı?'); return; }
      const spec = kutuDogrula(a.spec).value;
      const r = yerlestir({ r: k, type: spec.type, size: 'keep', position: 'keep', digerleri: digerleri(id) });
      S.taslak.push({ ...k, ...r, spec, durum: spec.type === k.spec.type ? k.durum : {}, mod: 'degis', niyet: `Geri dön: ${a.niyet.replace(/^Geri dön: /, '')}` }); yenile();
    } }, 'Buna dön')))),
    h('button', { type: 'button', class: 'ikincil', onclick: () => d.close() }, 'Kapat'));
}

function ayarlar() {
  const a = h('input', { id: 'anahtar', type: 'password', autocomplete: 'off', value: depo.anahtarOku() });
  const bitir = (v) => { depo.anahtarYaz(v); U.motor.textContent = motorAdi(); d.close(); mesaj(`Şu an kullanılan: ${motorAdi()}.`); };
  const d = pencere('Yapay zekâ bağlantısı',
    h('p', {}, vekil ? `${vekil} sunucu üzerinden bağlı, anahtar girmen gerekmiyor. İstersen kendi Gemini anahtarını kullanabilirsin.` : 'Şu an istekleri yerel kural motoru çözüyor; yalnızca sık görülen cümleleri anlar. Serbest konuşmak için ücretsiz bir Gemini anahtarı gir.'),
    h('form', { onsubmit: (e) => { e.preventDefault(); bitir(a.value.trim()); } }, h('label', { for: 'anahtar' }, 'Gemini API anahtarı'), a,
      h('p', { class: 'alt' }, 'Anahtar yalnızca bu tarayıcıda durur ve doğrudan Google’a gönderilir. ', h('a', { href: 'https://aistudio.google.com/apikey', target: '_blank', rel: 'noopener noreferrer' }, 'Ücretsiz anahtar al')),
      h('p', { class: 'dugmeler' }, h('button', { class: 'ana' }, 'Kaydet'), depo.anahtarOku() && h('button', { type: 'button', class: 'ikincil', onclick: () => bitir('') }, 'Anahtarı sil'), h('button', { type: 'button', class: 'ikincil', onclick: () => d.close() }, 'Kapat'))));
}

/* ---------- ses ---------- */
function sesDugmesi() {
  const Tanima = window.SpeechRecognition ?? window.webkitSpeechRecognition;
  if (!Tanima) return null;
  let aktif = null;
  const b = h('button', { type: 'button', class: 'ses', 'aria-label': 'Sesle söyle', 'aria-pressed': 'false', onclick: () => {
    if (aktif) { aktif.stop(); return; }
    const t = aktif = new Tanima(), s = S; let son = '';
    t.lang = 'tr-TR'; t.interimResults = true;
    t.onresult = (e) => { son = [...e.results].map((r) => r[0].transcript).join(''); U.giris.value = son; };
    t.onerror = (e) => { son = ''; if (S === s) mesaj(e.error === 'not-allowed' ? 'Mikrofon izni verilmedi. Yazarak devam edebilirsin.' : 'Seni duyamadım. Tekrar dene ya da yaz.', [], true); };
    t.onend = () => { aktif = null; b.setAttribute('aria-pressed', 'false'); if (S === s && son) niyet(son); };
    try { t.start(); b.setAttribute('aria-pressed', 'true'); } catch { aktif = null; }
  } }, ikon('ses'));
  return b;
}

/* ---------- başlat ---------- */
setInterval(() => { if (S) for (const d of U.dugumler.values()) d.tik?.(); }, 1000);
addEventListener('storage', (e) => { // aynı tuval başka sekmede değişti
  if (S && !S.taslak.length && !S.mesgul && e.key === depo.tuvalAdi(S.kullanici.id)) { S.kutular = depo.tuvalOku(S.kullanici.id).kutular; yenile(); }
});
addEventListener('unhandledrejection', (e) => { console.error(e.reason); if (S) mesaj('Beklenmeyen bir sorun oldu. Tuvalin yerinde duruyor.', [], true); });

fetch('api/niyet', { signal: AbortSignal.timeout(8000) }).then((r) => (r.ok ? r.json() : null)).then((v) => { vekil = v?.hazir ? v.motor ?? 'Yapay zekâ' : ''; if (S) U.motor.textContent = motorAdi(); }).catch(() => {});
const o = depo.oturum();
o ? tuvalEkrani(o) : girisEkrani();
