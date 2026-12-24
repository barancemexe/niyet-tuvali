import { test, expect } from '@playwright/test';

const HAVA = { current: { temperature_2m: 10.8, weather_code: 3 }, daily: { time: ['2026-12-24', '2026-12-25', '2026-12-26'], temperature_2m_max: [13.5, 10.4, 9.3], temperature_2m_min: [8.5, 9.1, 7.5] } };
test.beforeEach(async ({ page }) => {
  page.hatalar = []; page.on('pageerror', (e) => page.hatalar.push(e.message));
  page.on('console', (m) => { if (/Content Security Policy/.test(m.text())) page.hatalar.push(m.text()); });
  await page.clock.setFixedTime(new Date('2026-12-24T12:00:00+03:00'));
  await page.route('https://geocoding-api.open-meteo.com/**', (r) => r.fulfill({ json: { results: [{ name: 'İstanbul', latitude: 41, longitude: 29 }] } }));
  await page.route('https://api.open-meteo.com/**', (r) => r.fulfill({ json: HAVA }));
});
test.afterEach(({ page }) => expect(page.hatalar).toEqual([]));

const ac = async (page, ad = 'Baran') => {
  await page.goto('/'); await page.getByLabel('Kullanıcı adı').fill(ad); await page.getByLabel('Parola').fill('gizli1');
  await page.getByRole('button', { name: 'Yeni tuval aç' }).click(); await expect(page.locator('.niyet')).toBeVisible();
};
const soyle = async (page, m) => { await page.locator('.niyet').fill(m); await page.getByRole('button', { name: 'Gönder' }).click(); };
const evet = (page) => page.getByRole('button', { name: 'Evet', exact: true }).click();
const ekle = async (page, m) => { await soyle(page, m); await evet(page); };
const yer = (l) => l.evaluate((e) => ['x', 'y', 'w', 'h'].map((a) => +e.style.getPropertyValue(`--${a}`)));
const DORT = ['Final sınavıma geri sayım koy, 15 Ocak 09:00', 'Bugünkü yapılacaklarım: rapor yaz, süt al, spor', 'İstanbul hava durumu', 'Çalışma saatlerim grafiği: Pzt 3, Sal 5, Çar 2, Per 6'];

test('Z1: kullanıcılar yalnızca kendi tuvalini görür', async ({ page }) => {
  await ac(page, 'Ayşe'); await ekle(page, 'Not al: gizli not');
  await page.getByRole('button', { name: 'Çıkış' }).click();
  await ac(page, 'Mert'); await expect(page.locator('.kutu')).toHaveCount(0);
  await page.getByRole('button', { name: 'Çıkış' }).click();
  await page.getByLabel('Kullanıcı adı').fill('ayşe'); await page.getByLabel('Parola').fill('yanlis');
  await page.getByRole('button', { name: 'Giriş yap' }).click(); await expect(page.getByRole('alert')).toHaveText('Parola yanlış.');
  await page.getByLabel('Parola').fill('gizli1'); await page.getByRole('button', { name: 'Giriş yap' }).click();
  await expect(page.locator('.kutu')).toHaveCount(1);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('gizli1');
});

test('Z2-Z4: boş tuval, önizleme, Hayır kaybeder, Evet saklar', async ({ page }) => {
  await ac(page); await expect(page.locator('.kutu')).toHaveCount(0);
  await soyle(page, DORT[2]); await expect(page.locator('.kutu.taslak')).toContainText('Saklayayım mı?'); await expect(page.locator('.kutu')).toContainText('11°');
  await page.getByRole('button', { name: 'Hayır' }).click(); await expect(page.locator('.kutu')).toHaveCount(0);
  await page.reload(); await expect(page.locator('.kutu')).toHaveCount(0);
  await ekle(page, DORT[2]); await expect(page.locator('.kutu:not(.taslak)')).toHaveCount(1);
});

test('eksik bilgi sorulur ve cevap niyeti tamamlar', async ({ page }) => {
  await ac(page); await soyle(page, 'Final sınavıma geri sayım koy');
  await expect(page.getByRole('status')).toContainText('Hangi tarihe'); await soyle(page, '15 Ocak 09:00');
  await expect(page.locator('.kutu')).toContainText('21 gün');
});

test('Z5-Z7: taşı, boyutlandır, iyileştir, sil, geri al, yenile', async ({ page }) => {
  await ac(page); await ekle(page, DORT[0]);
  const k = page.locator('.kutu'), once = await yer(k);
  const b = await k.locator('.tutamak').boundingBox();
  await page.mouse.move(b.x + 40, b.y + 18); await page.mouse.down(); await page.mouse.move(b.x + 420, b.y + 215, { steps: 8 }); await page.mouse.up();
  const tasinan = await yer(k); expect(tasinan).toEqual([4, 2, once[2], once[3]]);
  const c = await k.locator('.kose').boundingBox();
  await page.mouse.move(c.x + 12, c.y + 12); await page.mouse.down(); await page.mouse.move(c.x + 220, c.y + 110, { steps: 8 }); await page.mouse.up();
  const buyuk = await yer(k); expect(buyuk).toEqual([4, 2, 6, 3]);
  await soyle(page, 'geri sayıma ilerleme çubuğu ekle'); await expect(k.locator('progress')).toBeVisible(); await evet(page);
  await page.reload(); await expect(k.locator('progress')).toBeVisible(); expect(await yer(k)).toEqual(buyuk);
  await k.hover(); await page.getByRole('button', { name: /niyet izi/ }).click(); await expect(page.locator('dialog li')).toHaveCount(2);
  await page.getByRole('button', { name: 'Buna dön' }).click(); await expect(k.locator('progress')).toHaveCount(0);
  await page.getByRole('button', { name: 'Hayır' }).click();
  await k.hover(); await page.getByRole('button', { name: /: sil/ }).click(); await expect(k).toHaveCount(0);
  await page.getByRole('button', { name: 'Geri al' }).click(); expect(await yer(k)).toEqual(buyuk);
  await soyle(page, 'geri sayımı sil'); await expect(k).toContainText('Sileyim mi?'); await evet(page);
  await page.reload(); await expect(k).toHaveCount(0);
});

test('klavyeyle taşınır ve boyutlanır; liste işareti kalıcıdır', async ({ page }) => {
  await ac(page); await ekle(page, DORT[1]);
  const k = page.locator('.kutu'); await k.locator('.tutamak').focus();
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('Shift+ArrowRight'); expect(await yer(k)).toEqual([1, 0, 4, 4]);
  await page.getByRole('checkbox').first().check(); await page.reload(); await expect(page.getByRole('checkbox').first()).toBeChecked();
});

test.describe('Z9: LLM hataları', () => {
  const GEMINI = 'https://generativelanguage.googleapis.com/**';
  const durumlar = {
    'kota': [(r) => r.fulfill({ status: 429, json: {} }), 'sınırı doldu'],
    'ağ kopması': [(r) => r.abort(), 'ulaşılamadı'],
    'bozuk JSON': [(r) => r.fulfill({ json: { candidates: [{ content: { parts: [{ text: '{"kind":"op' }] } }] } }), 'bozuk bir yanıt'],
    'şema dışı kutu': [(r) => r.fulfill({ json: { candidates: [{ content: { parts: [{ text: JSON.stringify({ kind: 'ops', message: 'x', ops: [{ action: 'create', widget: { type: 'html', title: '<img src=x onerror=alert(1)>' } }] }) }] } }] } }), 'geçerli bir kutu değildi'],
  };
  for (const [ad, [yanit, metin]] of Object.entries(durumlar)) {
    test(ad, async ({ page }) => {
      await page.route(GEMINI, yanit); await page.addInitScript(() => localStorage.setItem('tuval:gemini-anahtari', 'sahte'));
      await ac(page); await soyle(page, 'Not al: deneme'); await expect(page.locator('.mesaj.hatali')).toContainText(metin);
      await expect(page.locator('.kutu')).toHaveCount(0);
      await page.getByRole('button', { name: 'Yerel motorla dene' }).click(); await expect(page.locator('.kutu')).toHaveCount(1);
    });
  }
  test('geçerli karar: birden çok kutu, HTML metin olarak kalır', async ({ page }) => {
    let govde; await page.route(GEMINI, (r) => { govde = r.request().postDataJSON(); return r.fulfill({ json: { candidates: [{ content: { parts: [{ text: JSON.stringify({ kind: 'ops', message: 'Hazır.', ops: [{ action: 'create', size: 'keep', widget: { type: 'note', title: '<b>N</b>', text: 'a' } }, { action: 'create', widget: { type: 'timer', title: 'Odak', minutes: 25 } }] }) }] } }] } }); });
    await page.addInitScript(() => localStorage.setItem('tuval:gemini-anahtari', 'sahte'));
    await ac(page); await soyle(page, 'sınav haftam için sayfa kur'); await expect(page.locator('.taslak')).toHaveCount(2);
    await expect(page.locator('h2').first()).toHaveText('<b>N</b>'); expect(govde.generationConfig.temperature).toBe(0);
    await page.getByRole('button', { name: 'Evet', exact: true }).first().click(); await page.getByRole('button', { name: 'Hayır' }).click();
    await expect(page.locator('.kutu')).toHaveCount(1);
  });
});

test('sunucudaki model çökerse yerel motor üstlenir ve bunu söyler', async ({ page }) => {
  await page.route('**/api/niyet', (r) => (r.request().method() === 'GET' ? r.fulfill({ json: { hazir: true, motor: 'Nemotron' } }) : r.fulfill({ status: 502, json: {} })));
  await ac(page); await expect(page.getByRole('button', { name: 'Nemotron' })).toBeVisible();
  await soyle(page, DORT[2]); await expect(page.locator('.taslak')).toHaveCount(1); await expect(page.getByRole('status')).toContainText('yerel motor hazırladı');
  await page.getByRole('button', { name: 'Hayır' }).click(); await soyle(page, 'bana kahve yap'); await expect(page.locator('.mesaj.hatali')).toContainText('yanıt veremiyor');
});

test('bozuk kayıt sayfayı düşürmez', async ({ page }) => {
  await ac(page); await ekle(page, DORT[1]);
  await page.evaluate(() => { const l = JSON.parse(localStorage['tuval:v1:baran']); l.push({ id: 'z', spec: { type: 'link', url: 'javascript:1' } }); localStorage['tuval:v1:baran'] = JSON.stringify(l); });
  await page.reload(); await expect(page.locator('.kutu')).toHaveCount(1); await expect(page.getByRole('status')).toContainText('okunamadı');
});

test('mobilde hiçbir şey taşmaz', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await ac(page); await ekle(page, DORT[0]); await soyle(page, DORT[1]);
  for (const l of ['.yaz', '.gonder', '.kutu >> nth=0', '.karar']) { const b = await page.locator(l).boundingBox(); expect(b.x).toBeGreaterThanOrEqual(0); expect(b.x + b.width, l).toBeLessThanOrEqual(390 - 8); }
});

test('ekran görüntüsü: boş ve dolu tuval', async ({ page }) => {
  await ac(page); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(600);
  await expect(page).toHaveScreenshot('bos-tuval.png', { maxDiffPixelRatio: 0.01 });
  if (process.env.GORUNTU) await page.screenshot({ path: 'ekran-goruntuleri/bos-tuval.png' });
  for (const n of [...DORT, 'Tokyo saatini göster', 'Not al: kütüphane kitabını cuma günü iade et', 'Her gün kitap okuma alışkanlığı']) await ekle(page, n);
  await soyle(page, 'geri sayıma ilerleme çubuğu ekle'); await evet(page);
  await page.mouse.move(5, 790); await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(300);
  await expect(page).toHaveScreenshot('dolu-tuval.png', { maxDiffPixelRatio: 0.01 });
  if (process.env.GORUNTU) await page.screenshot({ path: 'ekran-goruntuleri/dolu-tuval.png' });
  await soyle(page, 'GitHub bağlantısı koy'); await page.waitForTimeout(600);
  if (process.env.GORUNTU) await page.screenshot({ path: 'ekran-goruntuleri/onizleme.png' });
});
