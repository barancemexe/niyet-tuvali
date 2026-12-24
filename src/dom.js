// Tüm metinler textContent ile yazılır; innerHTML hiçbir yerde kullanılmaz.
const SVG = 'http://www.w3.org/2000/svg';
function kur(el, ozellik, cocuklar) {
  for (const [k, v] of Object.entries(ozellik ?? {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value' || k === 'checked') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...cocuklar.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}
export const h = (ad, ozellik, ...c) => kur(document.createElement(ad), ozellik, c);
export const s = (ad, ozellik, ...c) => kur(document.createElementNS(SVG, ad), ozellik, c);

const YOL = {
  kalem: 'M4 20l1-4L16 5l3 3L8 19z M14 7l3 3', sil: 'M6 6l12 12 M18 6L6 18', iz: 'M12 7v5l3 2 M4 12a8 8 0 1 0 2.5-5.8 M4 4v4h4',
  ses: 'M12 4a2.5 2.5 0 0 1 2.5 2.5v5a2.5 2.5 0 0 1-5 0v-5A2.5 2.5 0 0 1 12 4z M6 11a6 6 0 0 0 12 0 M12 17v3', gonder: 'M12 19V5 M6 11l6-6 6 6',
};
export const ikon = (ad) => s('svg', { viewBox: '0 0 24 24', class: 'ikon', 'aria-hidden': 'true' }, s('path', { d: YOL[ad] }));
