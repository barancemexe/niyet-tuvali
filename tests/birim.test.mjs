import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kutuDogrula, kararDogrula, KATALOG, SUTUN } from '../src/sema.js';
import { yerelKarar } from '../src/niyet-yerel.js';
import { bos, enYakinBos, boyutlandir, yerlestir, cakisir } from '../src/yerlesim.js';
import { llmKarar } from '../src/llm.js';
import handler from '../api/niyet.js';

const now = '2026-12-24T12:00';
const sayim = { id: 'a', type: 'countdown', title: 'Final sınavım', target: '2027-01-15T09:00', progress: false, color: 'kirmizi' };
const liste = { id: 'b', type: 'todo', title: 'Yapılacaklar', color: 'beyaz', items: [{ text: 'Rapor', done: true }] };
const tuval = [sayim, liste];
const spec = (l) => l.map(({ id, ...s }) => ({ id, spec: s }));
const calis = (intent, ek = {}) => {
  const d = kararDogrula(yerelKarar({ intent, now, widgets: tuval, ...ek }), spec(tuval));
  assert.ok(d.ok, d.error);
  return d.value;
};

test('şema: tehlikeli bağlantı, bilinmeyen tür ve bozuk tarih reddedilir', () => {
  for (const k of [
    { type: 'link', title: 'x', url: 'javascript:alert(1)' }, { type: 'html', title: 'x' }, { type: '__proto__', title: 'x' }, { type: 'constructor', title: 'x' },
    { type: 'countdown', title: 'x', target: '2027-02-31T09:00' }, { type: 'chart', title: 'x', data: [] },
    { type: 'chart', title: 'x', data: [{ label: 'a', value: '5' }] }, { type: 'clock', title: 'x', timezone: 'Ay/Krater' }, { type: 'timer', title: 'x', minutes: 0 }, null, 'metin',
  ]) assert.equal(kutuDogrula(k).ok, false, JSON.stringify(k));
});
test('şema: katalog dışı alanlar elenir', () => {
  assert.deepEqual(kutuDogrula({ type: 'note', title: 'N', text: 'a', html: '<b>', onclick: 'x' }).value, { type: 'note', title: 'N', color: 'sari', text: 'a' });
});
test('karar: olmayan hedef ve boş işlem reddedilir', () => {
  assert.equal(kararDogrula({ kind: 'ops', message: '', ops: [{ action: 'delete', targetId: 'yok' }] }, []).ok, false);
  assert.equal(kararDogrula({ kind: 'ops', message: '', ops: [] }).ok, false);
  assert.equal(kararDogrula('düz metin').ok, false);
});
test('karar: güncelleme verilmeyen alanları korur', () => {
  const d = kararDogrula({ kind: 'ops', message: '', ops: [{ action: 'update', targetId: 'a', widget: { type: 'countdown', title: '', progress: true, text: null } }] }, spec(tuval));
  assert.equal(d.value.ops[0].widget.title, 'Final sınavım');
  assert.equal(d.value.ops[0].widget.target, sayim.target);
  assert.equal(d.value.ops[0].widget.progress, true);
});
test('yerel: eksik bilgi uydurulmaz, sorulur; cevap önceki niyetle birleşir', () => {
  const q = yerelKarar({ intent: 'Final sınavıma geri sayım koy', now });
  assert.equal(q.kind, 'ask');
  const d = yerelKarar({ intent: '15 Ocak 10:30', now, previous: { intent: 'Final sınavıma geri sayım koy', question: q.message } });
  assert.equal(d.ops[0].widget.target, '2027-01-15T10:30');
  assert.equal(d.ops[0].widget.title, 'Final sınavım');
});
test('yerel: düzenleme niyetleri doğru kutuya gider', () => {
  assert.deepEqual(calis('geri sayıma ilerleme çubuğu ekle').ops[0].widget.progress, true);
  assert.equal(calis('geri sayımı büyüt').ops[0].size, 'bigger');
  assert.equal(calis('geri sayımı sil').ops[0].action, 'delete');
  assert.equal(calis('mavi yap', { targetId: 'a' }).ops[0].widget.color, 'mavi');
  assert.deepEqual(calis('listeye süt al ekle').ops[0].widget.items, [{ text: 'Rapor', done: true }, { text: 'Süt al', done: false }]);
  assert.equal(calis('adını Final yap', { targetId: 'a' }).ops[0].widget.title, 'Final');
  assert.equal(calis('sağa taşı', { targetId: 'b' }).ops[0].position, 'right');
});
test('yerel: anlamadığını söyler', () => assert.equal(yerelKarar({ intent: 'bana kahve yap', now }).kind, 'refuse'));

test('yerleşim: rastgele işlemlerde kutular asla çakışmaz ve taşmaz', () => {
  let t = 42; const r = (n) => { t = (t * 1103515245 + 12345) % 2147483648; return t % n; };
  const tur = Object.keys(KATALOG), l = [];
  for (let i = 0; i < 1500; i++) {
    const type = tur[r(tur.length)];
    if (l.length < 12) l.push({ type, ...yerlestir({ type, size: ['small', 'medium', 'large'][r(3)], position: 'keep', digerleri: l }) });
    else {
      const k = l[r(l.length)], d = l.filter((x) => x !== k), n = r(4);
      if (n === 0) Object.assign(k, enYakinBos({ ...k, x: r(14) - 1, y: r(12) }, d));
      else if (n === 1) Object.assign(k, boyutlandir(k, r(14), r(10), k.type, d));
      else if (n === 2) Object.assign(k, yerlestir({ r: k, type: k.type, size: ['bigger', 'smaller'][r(2)], position: ['keep', 'left', 'right', 'bottom'][r(4)], digerleri: d }));
      else l.splice(l.indexOf(k), 1);
    }
    for (const k of l) {
      assert.ok(bos(k, l.filter((x) => x !== k)), `çakışma: adım ${i}`);
      assert.ok(k.w >= KATALOG[k.type].min[0] && k.h >= KATALOG[k.type].min[1] && k.x + k.w <= SUTUN);
    }
  }
  assert.ok(!cakisir({ x: 0, y: 0, w: 2, h: 2 }, { x: 2, y: 0, w: 2, h: 2 }));
});

const yanit = (durum, govde) => async () => ({ ok: durum < 400, status: durum, json: async () => { if (govde instanceof Error) throw govde; return govde; } });
const metinli = (text) => ({ candidates: [{ content: { parts: [{ text }] } }] });
test('LLM: hata, bozuk çıktı, zaman aşımı ve ağ kopması anlaşılır hataya döner', async () => {
  const dene = (getir, sure = 50) => llmKarar({ intent: 'x', now }, { anahtar: 'k', getir, sure });
  await assert.rejects(dene(yanit(429, {})), { kod: 'http-429' });
  await assert.rejects(dene(yanit(500, {})), { kod: 'http-500' });
  await assert.rejects(dene(yanit(200, metinli('{"kind": "op'))), { kod: 'bozuk' });
  await assert.rejects(dene(yanit(200, new SyntaxError('html'))), { kod: 'bozuk' });
  await assert.rejects(dene(yanit(200, {})), { kod: 'bos' });
  await assert.rejects(dene(async () => { throw new TypeError('Failed to fetch'); }), { kod: 'ag' });
  await assert.rejects(dene((_, { signal }) => new Promise((_, r) => signal.addEventListener('abort', () => r(new DOMException('', 'AbortError')))), 10), { kod: 'zaman' });
  assert.deepEqual(await dene(yanit(200, metinli('{"kind":"ask"}'))), { kind: 'ask' });
});
test('LLM isteği deterministik: temperature 0, sabit model, sabit gövde', async () => {
  const g = []; const getir = async (u, o) => { g.push([u, o.body]); return { ok: true, json: async () => metinli('{}') }; };
  await llmKarar({ intent: 'x', now }, { anahtar: 'k', getir }); await llmKarar({ intent: 'x', now }, { anahtar: 'k', getir });
  assert.deepEqual(g[0], g[1]);
  assert.equal(JSON.parse(g[0][1]).generationConfig.temperature, 0);
});

const vekil = async (req) => {
  const c = {}; const res = { setHeader() {}, status(s) { c.durum = s; return this; }, json(b) { c.govde = b; return this; } };
  await handler({ headers: { host: 'a.app' }, ...req }, res); return c;
};
test('vekil: anahtar yoksa, yabancı kaynakta ve bozuk istekte kapalı', async () => {
  delete process.env.GEMINI_API_KEY;
  assert.deepEqual((await vekil({ method: 'GET' })).govde, { hazir: false, motor: undefined });
  assert.equal((await vekil({ method: 'POST' })).durum, 503);
  process.env.GEMINI_API_KEY = 'test';
  assert.equal((await vekil({ method: 'POST', headers: { host: 'a.app', origin: 'https://kotu.example' }, body: {} })).durum, 403);
  assert.equal((await vekil({ method: 'POST', body: { intent: 'x' } })).durum, 422);
  let son; for (let i = 0; i < 16; i++) son = await vekil({ method: 'POST', body: {} });
  assert.equal(son.durum, 429);
  delete process.env.GEMINI_API_KEY;
});
test('vekil: Gemini hatasının kodu iletilir, anahtar sızmaz', async () => {
  const asil = globalThis.fetch, log = console.error; process.env.GEMINI_API_KEY = ' gizli-anahtar\n'; let giden; console.error = () => {};
  globalThis.fetch = async (_, o) => { giden = o.headers['x-goog-api-key']; return { ok: false, status: 400, json: async () => ({ error: { status: 'INVALID_ARGUMENT', message: 'gizli-anahtar', details: [{ reason: 'API_KEY_INVALID' }] } }) }; };
  try {
    const c = await vekil({ method: 'POST', headers: { host: 'a.app', 'x-forwarded-for': '9.9.9.9' }, body: { intent: 'x', now, widgets: [] } });
    assert.equal(c.durum, 502); assert.equal(c.govde.neden, 'API_KEY_INVALID'); assert.equal(giden, 'gizli-anahtar'); assert.ok(!JSON.stringify(c.govde).includes('gizli-anahtar'));
  } finally { globalThis.fetch = asil; console.error = log; delete process.env.GEMINI_API_KEY; }
});
test('vekil: OpenRouter öncelikli, yanıtı ortak biçime çevrilir', async () => {
  const asil = globalThis.fetch; process.env.GEMINI_API_KEY = 'g'; process.env.OPENROUTER_API_KEY = 'o'; let g;
  globalThis.fetch = async (u, o) => { g = [u, o.headers.authorization, JSON.parse(o.body)]; return { ok: true, json: async () => ({ model: 'm', choices: [{ message: { content: '```json\n{"kind":"ask"}\n```' } }] }) }; };
  try {
    const c = await vekil({ method: 'POST', headers: { host: 'a.app', 'x-forwarded-for': '8.8.8.8' }, body: { intent: 'x', now, widgets: [] } });
    assert.equal(g[0], 'https://openrouter.ai/api/v1/chat/completions'); assert.equal(g[1], 'Bearer o'); assert.equal(g[2].temperature, 0);
    assert.equal(c.govde.candidates[0].content.parts[0].text, '{"kind":"ask"}');
  } finally { globalThis.fetch = asil; delete process.env.GEMINI_API_KEY; delete process.env.OPENROUTER_API_KEY; }
});
