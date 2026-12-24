# Niyet Tuvali

Boş başlayan, sen söyledikçe şekillenen kişisel web sayfası. Ne görmek istediğini yazarsın ya da söylersin; yapay zekâ bir kutu önerir ve sorar: **“Saklayayım mı?”** Evet dersen kutu tuvaline iğnelenir.

- **Canlı link:** https://niyet-tuvali-steel.vercel.app/
- **Yedek (GitHub Pages, yerel motorla):** https://barancemexe.github.io/niyet-tuvali/
- **Demo videosu:** _eklenecek_

| Boş tuval | Dolu tuval |
|---|---|
| ![Boş tuval](ekran-goruntuleri/bos-tuval.png) | ![Yedi kutulu tuval](ekran-goruntuleri/dolu-tuval.png) |

![Önizleme ve "Saklayayım mı?" sorusu](ekran-goruntuleri/onizleme.png)

## Neler yapıyor

- **Dokuz kutu türü:** not, yapılacaklar, geri sayım, bağlantı, saat, hava durumu, grafik, zamanlayıcı, alışkanlık.
- **Eksik bilgiyi uydurmaz, sorar.** “Final sınavıma geri sayım koy” dersen tarihi sorar ve cevabını ilk cümlenle birleştirir.
- **Niyet izi:** Her kutu, kendisini şekillendiren cümleleri saklar. Eski bir hâline önizleyerek dönebilirsin.
- **İğnelenen kutu yerinden oynamaz.** Taşınan ya da büyütülen kutu diğerlerini itmez; en yakın boş yere oturur.
- Sesle giriş (Web Speech API destekleyen tarayıcılarda), klavyeyle taşıma ve boyutlandırma, silineni geri alma.

## Mimari

```mermaid
flowchart LR
  N[Niyet: yazı ya da ses] --> M{Motor}
  M -->|sunucu anahtarı| V[Vercel /api/niyet] --> G[LLM: Nemotron ya da Gemini]
  M -->|kullanıcının anahtarı| G
  M -->|anahtar yok| Y[Yerel kural motoru]
  V -.->|servis çökerse| Y
  G --> K[Karar: JSON]
  Y --> K
  K --> S{Şema doğrulaması}
  S -->|geçersiz| H[Anlaşılır hata, tuval değişmez]
  S -->|geçerli| O[Önizleme: Saklayayım mı?]
  O -->|Evet| T[Tuval + localStorage]
  O -->|Hayır| X[Kaybolur]
```

LLM **HTML ya da kod üretmez**, karar verir: katalogdan bir kutu türü seçer ve parametrelerini doldurur.

```json
{ "kind": "ops", "message": "Bunu tuvaline hazırladım.",
  "ops": [{ "action": "create", "widget": { "type": "countdown", "title": "Final sınavım", "target": "2027-01-15T09:00" } }] }
```

Kararı `src/sema.js` doğrular, `src/bilesenler.js` içindeki hazır bileşenler çizer. Metinler yalnızca `textContent` ile yazılır, bağlantılar yalnızca `http/https` olabilir, sayfada sıkı bir CSP vardır.

| Dosya | Görevi |
|---|---|
| `src/sema.js` | Kutu kataloğu, Gemini'ye verilen JSON şeması, doğrulama |
| `src/istem.js` | Sabit model, istem ve istek gövdesi (tarayıcı ve sunucu ortak kullanır) |
| `src/llm.js` | LLM çağrısı, zaman aşımı, hataların kullanıcı mesajına çevrilmesi |
| `src/niyet-yerel.js` | LLM bağlı değilken çalışan Türkçe kural motoru |
| `src/yerlesim.js` | Çakışma, en yakın boş yer, boyutlandırma (saf fonksiyonlar) |
| `src/depo.js` | Yerel oturum ve kalıcılık |
| `src/app.js`, `src/bilesenler.js` | Arayüz ve kutu bileşenleri |
| `api/niyet.js` | Anahtarı sunucuda tutan Vercel vekili |

**Teknolojiler:** HTML, CSS ve sade JavaScript (ES modülleri, derleme adımı yok), OpenRouter ve Gemini API, Vercel Functions, Open-Meteo, Playwright, `node:test`.

### Zorunlu özellikler

| # | Nerede |
|---|---|
| Z1 Giriş | Kullanıcı adı ve parola ile yerel oturum; her kullanıcının tuvali ayrı |
| Z2 Boş tuval | İlk girişte yalnızca yazma alanı var |
| Z3 Niyetten kutu | Yazı ya da ses → LLM / yerel motor → kutu |
| Z4 Onay | Kesik çerçeveli önizleme, “Saklayayım mı?”, Evet / Hayır |
| Z5 Pin, taşı, boyutlandır | Başlıktan sürükle, köşeden boyutlandır; ya da ok tuşları ve Shift + ok |
| Z6 Düzenle ve sil | “geri sayıma ilerleme çubuğu ekle”, “geri sayımı sil” ya da kutudaki düğmeler |
| Z7 Kalıcılık | `localStorage` |
| Z8 Canlı yayın | Vercel (GitHub Pages'te de çalışır) |
| Z9 Hata yönetimi | Kota, ağ, zaman aşımı, bozuk JSON ve şema dışı çıktı için ayrı mesajlar |

### Bilinen sınırlar

- Hesaplar ve kutular yalnızca o tarayıcıda durur; başka cihazda görünmez. Parola PBKDF2 özetiyle saklanır, ama bu aynı tarayıcıyı paylaşanları ayırmaya yarar, sunucu tabanlı bir kimlik sistemi değildir.
- Telefonda kutular tek sütunda sıralanır; sürükleme ve boyutlandırma geniş ekrandadır.
- Yerel motor yalnızca sık görülen kalıpları anlar. Serbest cümleler için LLM bağlantısı gerekir.

## Kurulum

Node.js 20.12 ya da üstü gerekir. Uygulamanın çalışma zamanı bağımlılığı yoktur.

```bash
npm install            # yalnızca testler için
cp .env.example .env   # isteğe bağlı: OPENROUTER_API_KEY ya da GEMINI_API_KEY ekle
npm start              # http://localhost:5173
```

**Vercel:** Repoyu içe aktar (Framework: Other), `OPENROUTER_API_KEY` ya da `GEMINI_API_KEY` ortam değişkenini ekle, yayınla.
**GitHub Pages:** Settings → Pages → `main` / root. Sunucu işlevi olmadığı için yerel motor çalışır; kullanıcı isterse kendi anahtarını girer (yalnızca kendi tarayıcısında durur).

API anahtarı repoda yoktur; `.env` dosyası `.gitignore` içindedir.

## Model ve maliyet

Modeller ve ayarlar sabittir: `temperature: 0`, `seed: 301`.

| Bağlantı | Model | Sorgu başına maliyet |
|---|---|---|
| Sunucu, `OPENROUTER_API_KEY` (öncelikli) | `nvidia/nemotron-3.5-super-vl:free`, düşünme kapalı | 0 (ücretsiz model, günlük sınırı var) |
| Sunucu, `GEMINI_API_KEY` ya da kullanıcının kendi anahtarı | `gemini-3.5-flash-lite` | Ücretsiz katmanda 0; ücretlide tahminen ~0,001 ABD doları |

Gemini tarafında bu modelin seçilme nedeni determinizm: Google belgelerine göre `temperature`, Gemini 3.6 Flash ve sonrasında sessizce yok sayılıyor. Sunucudaki model yanıt vermezse yerel motor çözebildiği isteği üstlenir ve kullanıcıya bunu söyler.

## Testler

```bash
npm test                  # şema, yerleşim, LLM hataları, vekil ve golden set
npm run test:e2e          # Chrome ile uçtan uca ve ekran görüntüsü testleri
npm run test:golden:llm   # golden set gerçek model ile (.env'deki anahtar ya da -- <site adresi>)
```

| Test | Sonuç (24 Aralık 2026) |
|---|---|
| Birim testleri | 13/13 |
| Golden set, yerel motor (10 niyet: şema, tür ve alanlar) | 10/10 |
| Uçtan uca, ekran görüntüsü karşılaştırması dahil | 14/14 |
| Golden set, gerçek model | _henüz çalıştırılmadı_ |

Uçtan uca testlerde Gemini ve hava servisi yanıtları taklit edilir, böylece sonuç her çalıştırmada aynıdır. Ekran görüntüsü referansları Windows + Chrome içindir.

Yazı tipi: Schibsted Grotesk (SIL OFL 1.1, `fonts/OFL.txt`). Hava verisi: [Open-Meteo](https://open-meteo.com/).
