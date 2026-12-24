# ST3M

This project is created for engineering students who wants to learn the systems more clear with ai. It is a skill which helps to create a basic 3d model and free body diagram of your systems.

**Statik Atölyesi**, bu projenin ilk parçası: Claude'a bir statik sorusu gönderirsin, o soruyu elinle çekip oynayabileceğin bir 3B modele çevirir.

![Sistem ve serbest cisim yan yana](docs/ekran.png)

- **Solda sistem, sağda serbest cisim.** Solda 3B model, sağda ders kitabındaki gibi sade çizgiler ve oklar. 3B sorularda ikisi birlikte döner.
- **Kuvveti tut, çek.** Ucundan çekince büyür ve döner, noktasından tutunca parça boyunca kayar. Mesnet tepkileri ve çubuk kuvvetleri anında değişir.
- **Sayıya tıkla, değiştir.** Altı noktalı her değerin (yük, ölçü, açı, kütle) üstüne yenisini yazabilirsin; `28*g` gibi işlemler de olur.
- **Parçaya tıkla.** Serbest cisim o parçaya geçer. Kafeste düğüm ya da kesim, istersen bütün düzenek.
- **Kurulurken izle.** Claude soruyu modellerken parçalar sayfanda tek tek yerine oturur, son parçayla birlikte kuvvetler açılır.
- **Renkler:** turuncu verilen yük, mor mesnet tepkisi, mavi çekme, kırmızı bası.

## Kullanım

**Claude ile:** [statik-atolyesi.skill](statik-atolyesi.skill) dosyasını indirip Claude'da skill olarak ekle. Sonra bir sorunun fotoğrafını gönderip "bu soruyu modelle" de. Her soru sana ait, özel bir sayfada açılır. Skill her oturumda uygulamanın güncel dosyalarını bu depodan alır; yeniden kurman gerekmez.

**Claude olmadan:** [skill/assets/statik-atolyesi.html](skill/assets/statik-atolyesi.html) dosyasını indirip tarayıcıda aç. Altı örnekle çevrimdışı çalışır.

## Modeller nereden geliyor?

Claude şekle bakıp kısa bir sahne dosyası yazar: noktalar, cisimler, bağlantılar, yükler. Mafsal, çubuk, kablo, makara gibi yapı taşlarının nasıl çizileceğini ve hesaplanacağını uygulama bilir.

Kurulan model hatırlanır. Aynı düzenek yeniden gelirse Claude yalnız farkları yazar:

1. Yeni model **3 soru** boyunca akılda kalır.
2. Bu sürede kullanılırsa **10 soru** daha kalır.
3. O 10 soruda 2 kez daha kullanılırsa **kalıcı** olur.
4. Süresi dolan silinmez, arşive iner; gerekirse oradan geri gelir.

Hafıza sana ait ayrı bir sayfada durur, başkası görmez. Sayımı kod yapar ([src/hafiza.mjs](src/hafiza.mjs)).

## Neye güvenebilirsin?

Modeli yapay zekâ kurar, sayıları kod hesaplar. Kod her sahnede dengeyi ayrıca doğrular ve tek çözüm olup olmadığına bakar. Bu kontroller **şeklin yanlış okunmasını yakalayamaz.** Bu yüzden skill, ortam izin verirse ikinci bir modelle bağımsız kontrol yapar ve okuduğu verileri sana gösterir. "Soru ve okunan veriler" bölümünü şekille karşılaştır.

## Kapsam

| Var | Henüz yok |
|---|---|
| Parçacık dengesi (2B, 3B), yay ve kablo | Sürtünme |
| Rijit cisim dengesi (2B, 3B) | Ağırlık merkezi, atalet momenti |
| Kafes: düğüm ve kesim yöntemi | Vektör toplama, kuvvet sistemi indirgeme |
| Çerçeve, makine, makara | Eğri eksenli elemanda diyagram |
| Düz kirişte N, V, M diyagramı | İngilizce arayüz |

## Geliştirme

Node.js 20 veya üstü gerekir.

```sh
npm ci
npm test          # derler ve çözücü testlerini çalıştırır
```

Tarayıcı testleri Python ve Playwright ister: `python3 tests/tarayici.py` ve `python3 tests/baglanti.py`.

| Yer | İçerik |
|---|---|
| `src/motor.mjs` | Genel 2B/3B denge çözücüsü |
| `src/anlat.mjs` | Etiketler, denklem terimleri ve çözüm yolu |
| `src/hafiza.mjs`, `src/parcalar.mjs` | Model hafızası, farkla yazma, hazır parçalar |
| `src/taslak.mjs` | Canlı kurulum: yarım sahnenin çizilebilen kısmı |
| `src/iskelet.mjs` | Serbest cismin sade çizgileri |
| `src/deger.mjs` | Ekrandaki sayının üstüne yazma |
| `src/hafiza.html` | Hatırlanan modellerin sayfası |
| `src/gorunum.mjs` | İki pencereli Three.js görünümü ve çekme |
| `src/uygulama.mjs`, `src/sayfa.html` | Arayüz ve canlı bağlantı |
| `ornekler/` | Örnek sahneler |
| `skill/` | Claude skill'i. `scripts/`, `assets/` ve `ornekler/` alt klasörlerini `npm run build` üretir |

Sahne biçimi [skill/references/sahne-dili.md](skill/references/sahne-dili.md) dosyasında. Hata ve fikirler için [issue aç](https://github.com/Kaptankoymat/ST3M/issues); yanlış modellenen bir soru bildiriyorsan sahne metnini de ekle ("Soru ekle → Açık sahneyi kopyala").

Kitap ve ders notu sayfalarını repoya ekleme. Örnek soruları kendi cümlelerin ve kendi sayılarınla yaz.
