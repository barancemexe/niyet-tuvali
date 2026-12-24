// Yerel oturum ve kalıcılık. Parola düz yazılmaz; PBKDF2 özeti tutulur.
// Bu, aynı tarayıcıyı paylaşan kişileri ayırır; sunucu tabanlı bir kimlik sistemi değildir.
import { kutuDogrula, KATALOG, SUTUN } from './sema.js';

const KULLANICI = 'tuval:kullanicilar', OTURUM = 'tuval:oturum', ANAHTAR = 'tuval:gemini-anahtari';
export const tuvalAdi = (u) => `tuval:v1:${u}`;

const b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b)));
const oku = (k, y) => { try { return JSON.parse(localStorage.getItem(k)) ?? y; } catch { return y; } };
export const kimlik = (ad) => ad.trim().toLocaleLowerCase('tr');

async function ozet(parola, tuz) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(parola), 'PBKDF2', false, ['deriveBits']);
  return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(tuz), iterations: 210_000 }, k, 256));
}

export async function hesapAc(ad, parola) {
  const id = kimlik(ad), hepsi = oku(KULLANICI, {});
  if (id.length < 2 || id.length > 30) throw new Error('Kullanıcı adı 2-30 karakter olmalı.');
  if (parola.length < 4) throw new Error('Parola en az 4 karakter olmalı.');
  if (Object.hasOwn(hepsi, id)) throw new Error('Bu adda bir tuval var. Giriş yapmayı dene.');
  const tuz = b64(crypto.getRandomValues(new Uint8Array(16)));
  hepsi[id] = { ad: ad.trim(), tuz, ozet: await ozet(parola, tuz) };
  localStorage.setItem(KULLANICI, JSON.stringify(hepsi));
  localStorage.setItem(OTURUM, id);
  return { id, ad: ad.trim() };
}

export async function girisYap(ad, parola) {
  const id = kimlik(ad), hepsi = oku(KULLANICI, {});
  if (!Object.hasOwn(hepsi, id)) throw new Error('Bu tarayıcıda bu adda bir tuval yok. “Yeni tuval aç” ile başlayabilirsin.');
  if (await ozet(parola, hepsi[id].tuz) !== hepsi[id].ozet) throw new Error('Parola yanlış.');
  localStorage.setItem(OTURUM, id);
  return { id, ad: hepsi[id].ad };
}

export function oturum() {
  const id = localStorage.getItem(OTURUM), hepsi = oku(KULLANICI, {});
  return id && Object.hasOwn(hepsi, id) ? { id, ad: hepsi[id].ad } : null;
}
export const cikis = () => localStorage.removeItem(OTURUM);

export const anahtarOku = () => localStorage.getItem(ANAHTAR) ?? '';
export const anahtarYaz = (a) => (a ? localStorage.setItem(ANAHTAR, a) : localStorage.removeItem(ANAHTAR));

const tam = (n, a, b) => Number.isInteger(n) && n >= a && n <= b;

/** Bozuk kayıt sayfayı düşürmez: okunamayan kutular atlanır, ham kayıt yedeklenir. */
export function tuvalOku(id) {
  const ham = localStorage.getItem(tuvalAdi(id));
  if (!ham) return { kutular: [], bozuk: 0 };
  let l;
  try { l = JSON.parse(ham); } catch { l = null; }
  if (!Array.isArray(l)) { localStorage.setItem(`${tuvalAdi(id)}:bozuk`, ham); return { kutular: [], bozuk: 1 }; }
  const kutular = [];
  for (const k of l) {
    const d = kutuDogrula(k?.spec);
    if (!d.ok || typeof k.id !== 'string' || !tam(k.w, KATALOG[d.value.type].min[0], SUTUN) || !tam(k.h, 1, 8) || !tam(k.x, 0, SUTUN - k.w) || !tam(k.y, 0, 5000)) continue;
    const iz = Array.isArray(k.iz) ? k.iz.filter((i) => typeof i?.niyet === 'string' && kutuDogrula(i.spec).ok) : [];
    kutular.push({ id: k.id, spec: d.value, x: k.x, y: k.y, w: k.w, h: k.h, iz, durum: k.durum && typeof k.durum === 'object' ? k.durum : {} });
  }
  const bozuk = l.length - kutular.length;
  if (bozuk) localStorage.setItem(`${tuvalAdi(id)}:bozuk`, ham);
  return { kutular, bozuk };
}
export const tuvalYaz = (id, kutular) => localStorage.setItem(tuvalAdi(id), JSON.stringify(kutular));
