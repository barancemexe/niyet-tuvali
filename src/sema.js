// Kutu kataloğu ve şema doğrulaması. LLM HTML üretmez; yalnızca bu katalogdan
// seçim yapan bir "karar" döndürür. Buradan geçemeyen hiçbir şey çizilmez.

export const SUTUN = 12;

// Boyutlar tuval birimidir: [genişlik, yükseklik]
export const KATALOG = {
  note:      { ad: 'Not',          renk: 'sari',    min: [2, 1], small: [2, 2], medium: [3, 2], large: [5, 4] },
  todo:      { ad: 'Yapılacaklar', renk: 'beyaz',   min: [2, 2], small: [3, 3], medium: [3, 4], large: [5, 5] },
  countdown: { ad: 'Geri sayım',   renk: 'kirmizi', min: [2, 2], small: [2, 2], medium: [4, 2], large: [6, 3] },
  link:      { ad: 'Bağlantı',     renk: 'mor',     min: [2, 1], small: [2, 1], medium: [3, 1], large: [4, 2] },
  clock:     { ad: 'Saat',         renk: 'yesil',   min: [2, 2], small: [2, 2], medium: [3, 2], large: [5, 3] },
  weather:   { ad: 'Hava durumu',  renk: 'mavi',    min: [2, 2], small: [2, 2], medium: [3, 3], large: [5, 3] },
  chart:     { ad: 'Grafik',       renk: 'beyaz',   min: [3, 3], small: [3, 3], medium: [5, 3], large: [7, 4] },
  timer:     { ad: 'Zamanlayıcı',  renk: 'yesil',   min: [2, 2], small: [2, 2], medium: [3, 2], large: [5, 3] },
  habit:     { ad: 'Alışkanlık',   renk: 'mor',     min: [3, 2], small: [3, 2], medium: [4, 2], large: [6, 3] },
};
export const TIPLER = Object.keys(KATALOG);
export const RENKLER = ['sari', 'mavi', 'kirmizi', 'yesil', 'mor', 'beyaz'];
export const BOYUTLAR = ['keep', 'small', 'medium', 'large', 'bigger', 'smaller'];
export const KONUMLAR = ['keep', 'left', 'center', 'right', 'top', 'bottom'];
const ISLEMLER = ['create', 'update', 'delete'];
const TURLER = ['ops', 'ask', 'refuse'];

// Gemini'ye verilen JSON şeması (responseJsonSchema).
const metin = (description) => ({ type: 'string', description });
export const KARAR_SEMASI = {
  type: 'object',
  properties: {
    kind: { type: 'string', enum: TURLER, description: 'ops: tuvalde işlem öner. ask: zorunlu bir bilgi eksik, sor. refuse: katalogla karşılanamaz.' },
    message: metin('Kullanıcıya kısa Türkçe cümle.'),
    ops: {
      type: 'array', maxItems: 4,
      items: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ISLEMLER },
          targetId: metin('update ve delete için var olan kutunun id değeri.'),
          size: { type: 'string', enum: BOYUTLAR },
          position: { type: 'string', enum: KONUMLAR },
          widget: {
            type: 'object',
            properties: {
              type: { type: 'string', enum: TIPLER },
              title: metin('En çok 60 karakter.'),
              color: { type: 'string', enum: RENKLER },
              text: metin('note: notun metni.'),
              items: {
                type: 'array', maxItems: 30,
                items: { type: 'object', properties: { text: { type: 'string' }, done: { type: 'boolean' } }, required: ['text', 'done'] },
              },
              target: metin('countdown: YYYY-MM-DDTHH:mm, yerel saat.'),
              progress: { type: 'boolean', description: 'countdown: ilerleme çubuğu.' },
              url: metin('link: http veya https adresi.'),
              timezone: metin('clock: IANA saat dilimi, örn. Asia/Tokyo.'),
              city: metin('weather: şehir adı.'),
              chart: { type: 'string', enum: ['bar', 'line'] },
              data: {
                type: 'array', maxItems: 12,
                items: { type: 'object', properties: { label: { type: 'string' }, value: { type: 'number' } }, required: ['label', 'value'] },
              },
              minutes: { type: 'number', description: 'timer: dakika, 1-180.' },
            },
            required: ['type', 'title'],
          },
        },
        required: ['action'],
      },
    },
  },
  required: ['kind', 'message', 'ops'],
};

class SemaHatasi extends Error {}
const hata = (m) => { throw new SemaHatasi(m); };
const nesne = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function yazi(v, ad, en, bosOlabilir = false) {
  if (typeof v !== 'string') hata(`${ad} metin olmalı`);
  const t = v.trim();
  if (!t && !bosOlabilir) hata(`${ad} boş olamaz`);
  return t.slice(0, en);
}

export function tarihGecerli(s) {
  const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)$/.exec(s);
  if (!m) return false;
  const [y, ay, g, sa, dk] = m.slice(1).map(Number);
  const d = new Date(y, ay - 1, g, sa, dk);
  return d.getFullYear() === y && d.getMonth() === ay - 1 && d.getDate() === g && sa < 24 && dk < 60;
}

const ALANLAR = {
  note: (h) => ({ text: yazi(h.text ?? '', 'text', 2000, true) }),
  todo: (h) => {
    const l = h.items ?? [];
    if (!Array.isArray(l) || l.length > 30) hata('items en çok 30 maddelik liste olmalı');
    return { items: l.map((i) => {
      if (!nesne(i)) hata('madde nesne olmalı');
      return { text: yazi(i.text, 'madde', 200), done: i.done === true };
    }) };
  },
  countdown: (h) => {
    const target = typeof h.target === 'string' ? h.target.slice(0, 16) : '';
    if (!tarihGecerli(target)) hata('target geçerli bir tarih değil');
    const s = { target, progress: h.progress === true };
    if (typeof h.start === 'string' && tarihGecerli(h.start)) s.start = h.start;
    return s;
  },
  link: (h) => {
    let u;
    try { u = new URL(h.url); } catch { hata('url geçersiz'); }
    if (!['http:', 'https:'].includes(u.protocol)) hata('yalnızca http/https bağlantısı kabul edilir');
    if (u.username || u.password) hata('url kullanıcı bilgisi içeremez');
    return { url: u.href.slice(0, 1000) };
  },
  clock: (h) => {
    const timezone = h.timezone ?? 'Europe/Istanbul';
    try { new Intl.DateTimeFormat('tr', { timeZone: timezone }); } catch { hata('saat dilimi geçersiz'); }
    return { timezone };
  },
  weather: (h) => ({ city: yazi(h.city, 'city', 80) }),
  chart: (h) => {
    if (!Array.isArray(h.data) || h.data.length < 1 || h.data.length > 12) hata('grafik 1-12 veri ister');
    return {
      chart: h.chart === 'line' ? 'line' : 'bar',
      data: h.data.map((d) => {
        if (!nesne(d) || !Number.isFinite(d.value) || d.value < 0) hata('grafik değeri sıfır veya pozitif sayı olmalı');
        return { label: yazi(d.label, 'etiket', 24), value: d.value };
      }),
    };
  },
  timer: (h) => {
    if (!Number.isFinite(h.minutes) || h.minutes < 1 || h.minutes > 180) hata('süre 1-180 dakika olmalı');
    return { minutes: Math.round(h.minutes) };
  },
  habit: () => ({}),
};

function kutuyuKur(ham) {
  if (!nesne(ham)) hata('kutu tanımı nesne olmalı');
  if (!Object.hasOwn(KATALOG, ham.type)) hata(`bilinmeyen kutu türü: ${String(ham.type).slice(0, 30)}`);
  const title = yazi(ham.title ?? KATALOG[ham.type].ad, 'title', 60);
  const color = RENKLER.includes(ham.color) ? ham.color : KATALOG[ham.type].renk;
  return { type: ham.type, title, color, ...ALANLAR[ham.type](ham) }; // yalnızca tanınan alanlar geçer
}

const sar = (fn) => (...a) => {
  try { return { ok: true, value: fn(...a) }; } catch (e) {
    if (e instanceof SemaHatasi) return { ok: false, error: e.message };
    throw e;
  }
};

export const kutuDogrula = sar(kutuyuKur);

// Modelin boş bıraktığı alanlar var olan değeri ezmesin.
const dolu = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined && v !== ''));

/** Ham kararı doğrular. widgets: tuvaldeki kutular [{id, spec}] */
export const kararDogrula = sar((ham, widgets = []) => {
  if (!nesne(ham)) hata('karar nesne olmalı');
  if (!TURLER.includes(ham.kind)) hata('kind geçersiz');
  const message = yazi(ham.message ?? '', 'message', 300, true);
  if (ham.kind !== 'ops') return { kind: ham.kind, message: message || 'Bunu biraz daha açar mısın?', ops: [] };
  if (!Array.isArray(ham.ops) || ham.ops.length < 1 || ham.ops.length > 4) hata('1-4 işlem bekleniyor');
  const gorulen = new Set();
  const ops = ham.ops.map((op) => {
    if (!nesne(op) || !ISLEMLER.includes(op.action)) hata('işlem geçersiz');
    const size = BOYUTLAR.includes(op.size) ? op.size : 'keep';
    const position = KONUMLAR.includes(op.position) ? op.position : 'keep';
    if (op.action === 'create') return { action: 'create', size, position, widget: kutuyuKur(dolu(nesne(op.widget) ? op.widget : {})) };
    const hedef = widgets.find((w) => w.id === op.targetId);
    if (!hedef) hata('hedef kutu tuvalde yok');
    if (gorulen.has(hedef.id)) hata('aynı kutu için iki işlem');
    gorulen.add(hedef.id);
    if (op.action === 'delete') return { action: 'delete', targetId: hedef.id };
    const yeni = dolu(nesne(op.widget) ? op.widget : {});
    const taban = !yeni.type || yeni.type === hedef.spec.type ? hedef.spec : { title: hedef.spec.title };
    return { action: 'update', targetId: hedef.id, size, position, widget: kutuyuKur({ ...taban, ...yeni }) };
  });
  return { kind: 'ops', message, ops };
});
