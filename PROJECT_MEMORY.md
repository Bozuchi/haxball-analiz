# 🧠 Haxball Analyzer (Amori Haxball Maç Analiz Motoru) - Proje Hafızası

> **Son Güncelleme:** 14 Ağustos 2026  
> **Durum:** Aktif & Tamamen Kararlı (Haxball Analyzer V2 Motoru Entegre)

Bu dosya, projenin mimarisini, dosya yapısını, uygulanan matematiksel formülleri, çözülen kritik sorunları ve yeni bir sohbete geçildiğinde ihtiyaç duyulacak tüm teknik bağlamı içerir.

---

## 📌 Proje Genel Bakışı (Project Overview)
**Haxball Analyzer** (Amori Haxball Maç Analiz Motoru), Haxball `.hbr2` replay dosyalarını tarayıcı üzerinde yerel olarak ayrıştıran (parser), tam simülasyonunu koşan, profesyonel futbol analitiği (xG, xA, Yönsel Paslar, İkili Mücadeleler, Kurtarışlar, Efektif Topla Oynama) üreten ve 2D saha üzerinde görselleştiren modern bir web uygulamasıdır.

* **Teknoloji Yığını:** Vanilla JavaScript (ES6 Modules), Vanilla CSS (Özel Tasarım Sistemi), HTML5 Canvas API, Pako.js (Decompression), Headless Haxball Physics Simulator.

---

## 📂 Dosya ve Dizin Yapısı (File Structure)

```text
beautiful-pasteur/
├── index.html                     # Ana arayüz (Header, dropzone, özet kartları, 2D saha, 12 sütunlu tablo, modal)
├── src/
│   └── icon.png                   # Uygulama logosu ve favicon görseli
├── css/
│   ├── main.css                   # Global renk tokenları, tipografi, reset, dark theme
│   ├── components.css             # Kartlar, rozetler, butonlar, modal, istatistik çubukları
│   └── pitch.css                  # 2D saha tuvali stilleri, tooltip ve buton barları
├── js/
│   ├── app.js                     # Ana kontrolcü, dosya yükleme, sekme yönetimi, UI render fonksiyonları
│   ├── parser/
│   │   ├── hax-reader.js          # .hbr2 ikili dosya okuyucu ve match array ayırıcı
│   │   ├── hax-sim-core.js        # Haxball fizik motoru simülasyonu ve vuruş/gol yakalayıcı
│   │   └── pako.min.js            # Replay verisi zlib decompressor kütüphanesi
│   ├── analytics/
│   │   ├── analytics-service.js   # Analiz orkestratörü (maçları işler, takım ve oyuncu istatistiklerini birleştirir)
│   │   ├── xg-engine.js           # Beklenen Gol (xG) modeli, şut haritası, büyük fırsatlar
│   │   ├── pass-engine.js         # Yönsel paslar (İleri/Yan/Geri), kilit pas, xA, pas ağı koordinatları
│   │   ├── defense-engine.js      # Düellolar (% kazanma), top kapma, pas arası, uzaklaştırma, dönen top, kurtarışlar
│   │   └── rating-engine.js       # Sofascore tarzı 1.0 - 10.0 dinamik oyuncu reytingi, MOTM, taktiksel roller
│   ├── visualizer/
│   │   ├── pitch-renderer.js      # 2D Canvas Saha: Şut Haritası (xG baloncukları & goller), Pas Ağı, Isı Haritası
│   │   └── radar-chart.js         # 5 Eksenli Radar Grafiği (Bitiricilik, Pas, Görüş, Savunma, Top Hakimiyeti)
│   └── ai/
│       └── prompt-builder.js      # AI için token tasarruflu, önyargısız tekil ve toplu JSON dışa aktarma modülü
└── PROJECT_MEMORY.md              # Proje hafıza dosyası
```

---

## ⚙️ Uygulanan Temel Algoritmalar ve Kurallar

### 1. Yönsel Pas Dağılımı (Directional Passes)
* **İleri Pas (`forward`):** Hücum açısına göre trigonometrik fark $\Delta\theta < 60^\circ$ olan dikine paslar.
* **Yan Pas (`lateral`):** $60^\circ \le \Delta\theta < 120^\circ$ olan enine paslar.
* **Geri Pas (`backward`):** $\Delta\theta \ge 120^\circ$ olan geriye paslar.
* **İlerletici Pas (`progressive`):** Topu rakip kaleye doğru en az 80px ilerleten ve minimum 100px mesafeli paslar.

### 2. İkili Mücadele & Düello Sistemi (Duels & Duel Win Rate)
* İki rakip oyuncu arasındaki her top mücadelesi (`turnover` / temas) bir **Düello** sayılır.
* Topu kazanan oyuncuya `duelWins++`, kaybeden oyuncuya `duelLosses++` işlenir.
* `duelWinRate = Math.round((duelWins / duels) * 100)`.

### 3. Kaleci Kurtarışları (Goalkeeper Saves)
* Bir şutun "Kurtarış" sayılması için:
  1. Şutun kaleyi bulması (`onTarget === true`),
  2. Gol olmaması (`!isGoal`),
  3. Savunma veya kalecinin **fiilen topa dokunarak/çelerek** golü önlemesi (`savedBy !== null`) şarttır.
* Gol çizgisi üzerindeki devam temasları veya ağlara giren topların peşinden gelen vuruşlar kurtarış havuzundan elenir.

### 4. Duvar Pası Filtresi (Self Wall-Pass Filter)
* Oyuncunun kendi kendine duvar pası atması (`nextTouch.player === currentTouch.player`) şut sayılmaz.

### 5. Efektif Topla Oynama (Effective Possession)
* Ölü zamanlar filtrelenerek sadece aktif top temas süreleri üzerinden net topla oynama yüzdesi hesaplanır.

### 6. Beklenen Gol (xG) & Son İşleme Modeli (Referans V2 Uyarlaması)
* **Temel Model:** Mesafe bozulması ($e^{-0.0048 \cdot d}$), iki direk arası açı $\sin(\theta/2)$ ve savunma hattı engeli (`defensiveFactor`).
* **Tap-in Primi:** $d < 70\text{px}$ ve $\theta > 40^\circ \implies \max(\text{rawXG}, 0.72)$.
* **Son İşleme (Post-Processing):**
  * **İsabetli Şut (`isOnTarget`):** $\text{finalXG} = \text{clamp}(\text{rawXG} + 0.05, 0.05, 0.92)$.
  * **İsabetsiz Şut (`isOffTarget`):** $\text{finalXG} = \text{clamp}(0.45 \cdot \text{rawXG}, 0.01, 0.30)$.
  * **Varsayılan:** $\text{clamp}(\text{rawXG}, 0.02, 0.90)$.
  * **Gol:** $\min(\text{finalXG}) = 0.45$.

### 7. Dönen Top & Rebound Tespiti (Rebounds)
* Aynı oyuncunun $\le 12$ tick içinde topa peş peşe temas etmesi (`current.player === next.player && dt > 0 && dt <= 12`) dönen top/rebound kontrolü olarak kaydedilir.

### 8. Gol Zinciri & 2. / 3. Asist Tespiti (Goal Chain & Secondary Assists)
* Her golden önce $\le 720$ tick (12 saniye) içindeki hücum temasları geriye doğru taranır (en fazla 5 oyuncu):
  * **İndeks 0:** Golü atan oyuncu (`goalChainTouches++`).
  * **İndeks 1:** Asisti yapan oyuncu (`goalChainTouches++`).
  * **İndeks 2:** 2. Asist (`secondaryAssists++`, `goalChainTouches++`).
  * **İndeks 3:** 3. Asist (`tertiaryAssists++`, `goalChainTouches++`).

### 9. Hücum 3. Bölge Girişi (Final Third Entries)
* Başarılı bir pasın rakip ceza sahası / hücum bölgesine ($|x| \ge 200$, Futsal için $|x| \ge 350$) girmesi durumunda pası atan oyuncuya ve takıma `finalThirdEntries++` yazılır.

### 10. Süpürücü Kaleci Hamleleri (Sweeper Actions)
* Derin ceza sahasında en çok bulunan birincil kalecinin, ceza sahası dışına ($|x| < 200$, Futsal için $|x| < 350$) çıkarak yaptığı aktif savunma dokunuşları (`sweeperActions++`) sayılır.

### 11. Baskıdan Kurtulma (Pressure Relief)
* **Baskıdan Kurtulma (`pressureRelief`):** Rakip baskısı altında olmadan veya top kaybına uğramadan yapılan pas/top temas oranı ($\%$).

### 12. Oyuncu Reyting Algoritması (Sofascore Tarzı)
* **Taban Puan:** `6.0`
* **Hücum:** Gol (`+1.15`), (Gol - xG) bitiricilik primi (`+0.40`), Asist (`+0.85`), xA (`+0.50`), Kilit Pas (`+0.28`), İleri Pas (`+0.04`), Kontra Atak (`+0.15`).
* **Pas:** %70 üzeri isabet için bonus.
* **Savunma:** Kurtarış (`+0.45`), Düello Kazanımı (`+0.12`), Pas Arası (`+0.18`), Top Kapma (`+0.16`), Uzaklaştırma (`+0.15`), Dönen Top (`+0.08`).
* **Cezalar:** Tehlikeli top kaybı (`-0.40`), harcanan net fırsatlar (`-0.45`).
* **Galibiyet Primi & MOTM:** Kazanan takım oyuncularına `+0.25`, maçın en yüksek reytingli oyuncusuna **👑 MOTM**.

---

## 📊 Arayüz Düzeni ve Standartları

1. **Takım İstatistik Çubukları:**
   * Beklenen Gol (xG), Topla Oynama (Genel & Efektif %), Saha Hakimiyeti (Field Tilt), Toplam Şut (İsabetli), Pas İsabeti %, İleri Pas & 3. Bölge Girişi, Düello Kazanma Oranı %, Baskıdan Kurtulma %, Dönen Toplar, Hızlı Geçişler, Top Kapma & Pas Arası, Kaleci Kurtarışları & Süpürücü.

2. **12 Sütunlu Oyuncu Tablosu:**
   `OYUNCU | REYTİNG | GOL | ASİST | ŞUT (İSB) | XG | XA | PAS (İSB %) | İLERİ PAS | DÜELLO (% KAZ.) | TOP KAPMA | KURTARIŞ`

3. **Oyuncu Modalı (16 Detaylı Kart):**
   * Sol Sütun: 5 Eksenli Radar Grafiği + Güçlü Yönler + Gelişim Alanları.
   * Sağ Sütun: Gol/Asist, 2./3. Asist (Gol Zinciri), Şut & xG, xA, Kilit Pas, Pas İsabeti, İleri/Yan/Geri Pas, İlerletici Pas & 3. Bölge Girişi, Düello Başarısı, Top Kapma/Pas Arası, Baskıdan Kurtulma, Dönen Toplar, Kontra Ataklar, Kurtarış & Önlenen xG, Süpürücü Hamleler, Uzaklaştırma, Tehlikeli Kayıplar.

4. **Yapay Zeka JSON Çıktısı (`PromptBuilder`):**
   * Tekil maç (`Maç İstatistiklerini JSON Olarak Kopyala`) ve Tüm kayıt (`Tüm Kaydı JSON Olarak Kopyala`) butonları.
   * Eklenen tüm derin metrikler (`final_third_entries`, `secondary_assists`, `tertiary_assists`, `goal_chain_touches`, `sweeper_actions`, `pressure_relief_pct`) JSON'a eklenmiştir.

---

## 🛠️ Çözülen Önemli Hatalar (Bugfixes Log)
1. **CSS Yüklenme Hatası:** `index.html` içinde eksik olan CSS importları (`main.css`, `components.css`, `pitch.css`) tamamlandı.
2. **Tablo Sütun Kayması:** `renderPlayerTable` içinde eksik olan `tackles` hücresi düzeltilerek 12 sütunun başlıklarla 1:1 hizalanması sağlandı.
3. **Radar Grafiği Yazı Kırpılması:** `Top Güvenliği` ve `Pas & İlerleme` yazılarının taşması dinamik eksen hizalaması (`textAlign = 'right'/'left'`) ve güvenli yarıçap (`radius <= 88px`) ile giderildi.
4. **Pas Ağı (Pass Network) Boşluk Hatası:** `PassEngine` fonksiyonunun `passes` dizisini eksik dönmesi düzeltildi, tüm pas bağlantıları sahaya aktarıldı.
5. **Hayalet Kurtarış Hatası:** Gol çizgisi geçilirken forvetin yaptığı ikinci temasların kaleciye haksız kurtarış yazılması engellendi.
6. **Maç Geçişinde xG Şut Haritası Boşluğu Hatası:** `PitchRenderer.setData()` fonksiyonunda oyuncu filtresinin (`selectedPlayer = 'ALL'`) ve hover durumunun sıfırlanması, `drawShotMap()` içinde `shot.x`/`shot.from.x` koordinat güvenceleri, `worldToCanvas` finite number kontrolleri ve `resize()` içinde transform matrisi sıfırlaması (`setTransform`) eklenerek giderildi.
7. **Özel Koyu Tema Kaydırma Çubuğu (Custom Dark Scrollbar):** İşletim sisteminin kalın beyaz yatay scrollbar'ı yerine, karanlık cam temasıyla uyumlu neon mavi vurgulu (`rgba(56, 189, 248, ...)`) 5px ince custom scrollbar ve fare tekerleğiyle yatay kaydırma (mouse wheel horizontal scroll) desteği eklendi.
8. **Dinamik ve Açıklayıcı Taktiksel Saha Göstergesi (Dynamic Pitch Legend):** Statik ve karmaşık metinler yerine, seçili moda (`🎯 xG Şut Haritası`, `⚡ Pas Ağı & İlerleme`, `🔥 Isı Haritası`) göre dinamik olarak güncellenen, renkli rozetler, xG halka büyüklükleri ve yönlendirici ipuçları içeren açıklayıcı kılavuz alanı geliştirildi.
9. **Logo Taşma ve Önbellek (Cache) Hatası:** `src/icon.png` görselinin yüksek çözünürlüğü ve tarayıcı CSS önbelleği nedeniyle devasa boyutta görünmesi; `index.html` üzerinde doğrudan `width="44" height="44"` inline boyut kısıtlamaları, `css/main.css` içinde `!important` ve `max-width: 44px` kuralları ile CSS linklerine `?v=1.2` cache-busting parametresi eklenerek kalıcı olarak çözüldü.
10. **Statik Yükleme Alanı ve Sadeleştirme:** Sağ üstteki gereksiz `.hbr2 dosyası seç` butonu kaldırıldı, dropzone altındaki uzun parantez metni sadeleştirildi; üstteki dosya yükleme alanı (dropzone) maç yüklendikten sonra da kaybolmayacak şekilde sabit (statik) bırakıldı ve analiz süreci sağ alttaki modern durum bildirimleriyle (`⏳ Replay analiz ediliyor...` -> `✅ X maç analiz edildi!`) sağlandı.

---

## 🚀 Yeni Sohbet İçin Başlangıç İpuçları
* Proje tamamen bağımsız ve yerel çalışmaktadır.
* Test için çalışma alanında `HBReplay-2026-08-02-01h16m.hbr2` replay dosyası mevcuttur.
* Tarayıcıda test ederken **`Ctrl + F5`** (Hard Refresh) ile önbellek temizlenerek çalıştırılmalıdır.
