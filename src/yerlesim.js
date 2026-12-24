// Tuval yerleşimi: saf fonksiyonlar. İlke: iğnelenmiş kutu, başkası yüzünden yerinden oynamaz.
import { SUTUN, KATALOG } from './sema.js';

const EN_YUKSEK = 8;
const kis = (n, a, b) => Math.max(a, Math.min(b, n));

export const cakisir = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
export const bos = (r, digerleri) => r.x >= 0 && r.y >= 0 && r.x + r.w <= SUTUN && !digerleri.some((d) => cakisir(r, d));
export const altSinir = (l) => l.reduce((m, k) => Math.max(m, k.y + k.h), 0);

/** Bırakılan noktaya en yakın boş yer. */
export function enYakinBos(r, digerleri) {
  const x0 = kis(r.x, 0, SUTUN - r.w), y0 = Math.max(0, r.y);
  let iyi = null, puan = Infinity;
  for (let y = 0; y <= Math.max(altSinir(digerleri), y0); y++) {
    for (let x = 0; x <= SUTUN - r.w; x++) {
      const p = (x - x0) ** 2 + (y - y0) ** 2;
      if (p < puan && bos({ ...r, x, y }, digerleri)) { iyi = { ...r, x, y }; puan = p; }
    }
  }
  return iyi;
}

/** Yeni kutu için okuma sırasındaki ilk boş yer. */
export function ilkBos(w, h, digerleri) {
  for (let y = 0; ; y++) for (let x = 0; x <= SUTUN - w; x++) {
    const r = { x, y, w, h };
    if (bos(r, digerleri)) return r;
  }
}

/** Yerinde büyütme/küçültme: komşuya ya da kenara dayanınca durur. */
export function boyutlandir(r, w, h, type, digerleri) {
  const [mw, mh] = KATALOG[type].min;
  const hedef = { ...r, w: kis(w, mw, SUTUN - r.x), h: kis(h, mh, EN_YUKSEK) };
  while (!bos(hedef, digerleri)) {
    const genis = hedef.w > Math.max(r.w, mw), uzun = hedef.h > Math.max(r.h, mh);
    if (!genis && !uzun) return { ...r };
    if (genis && bos({ ...hedef, w: Math.min(r.w, hedef.w) }, digerleri)) hedef.w--;
    else if (uzun) hedef.h--;
    else hedef.w--;
  }
  return hedef;
}

/** Sözle istenen boyut/konum. Büyüyen kutu sığmazsa en yakın boş yere geçer. */
export function yerlestir({ r, type, size, position, digerleri }) {
  const kat = KATALOG[type];
  let w = r?.w, h = r?.h;
  if (kat[size]?.length === 2 && ['small', 'medium', 'large'].includes(size)) [w, h] = kat[size];
  else if (!r) [w, h] = kat.medium;
  else if (size === 'bigger') { w += 2; h += 1; }
  else if (size === 'smaller') { w -= 1; h -= 1; }
  w = kis(w, kat.min[0], SUTUN); h = kis(h, kat.min[1], EN_YUKSEK);
  if (!r && position === 'keep') return ilkBos(w, h, digerleri);
  const alt = altSinir(digerleri);
  const p = { x: r?.x ?? 0, y: r?.y ?? 0, w, h };
  if (position === 'left') p.x = 0;
  if (position === 'right') p.x = SUTUN - w;
  if (position === 'center') p.x = Math.floor((SUTUN - w) / 2);
  if (position === 'top') p.y = 0;
  if (position === 'bottom') p.y = alt;
  return enYakinBos(p, digerleri);
}
