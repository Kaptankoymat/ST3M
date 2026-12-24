# ST3M

This project is created for engineering students who wants to learn the systems more clear with ai. It is a skill which helps to create a basic 3d model and free body diagram of your systems.

**Statik Atölyesi**, bu projenin ilk parçası: Claude'a bir statik sorusu gönderirsin, o soruyu çalışan bir 3B modele çevirir, sen de adım adım çözersin.

![Serbest cisim, kafes, moment diyagramı ve 3B denge ekranları](docs/ekran.png)

## Nasıl öğretiyor?

1. **Tahmin:** Hesaptan önce ne olacağını söylersin.
2. **Serbest cisim:** Cismi ayırır, her mesnedin yerine kuvvet koyarsın. Bir şeyi unutursan cisim gerçekten o yöne kayar.
3. **Denklem:** Hangi parçaya, hangi noktaya göre denklem yazacağını sen seçersin. Uygulama kaç bilinmeyen kaldığını gösterir.
4. **Keşfet:** Sürgülerle oynarsın; kuvvetler, çubukların çekme ve basısı, N-V-M diyagramları canlı değişir.
5. **Kendin çöz:** Aynı düzenek, yeni sayılar, ipucu yok.

## Kullanım

**Claude ile:** [statik-atolyesi.skill](statik-atolyesi.skill) dosyasını indirip Claude'da skill olarak ekle. Sonra bir sorunun fotoğrafını gönderip "bu soruyu modelle" de. Skill sana ait, özel bir uygulama sayfası açar ve soruları oraya gönderir.

**Claude olmadan:** [skill/assets/statik-atolyesi.html](skill/assets/statik-atolyesi.html) dosyasını indirip tarayıcıda aç. Altı örnek soruyla çevrimdışı çalışır.

## Neye güvenebilirsin?

Modeli yapay zekâ kurar, sayıları kod hesaplar. Kod her sahnede dengeyi ayrıca doğrular ve tek çözüm olup olmadığına bakar. Bu kontroller **şeklin yanlış okunmasını yakalayamaz.** Bu yüzden skill soruyu iki kez bağımsız modeller ve okuduğu verileri sana gösterir. "Soruyu böyle okudum" bölümünü şekille karşılaştır.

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
npm test          # derler, çözücü ve öğretme testlerini çalıştırır
```

Tarayıcı testleri Python ve Playwright ister: `python3 tests/tarayici.py` ve `python3 tests/baglanti.py`.

| Yer | İçerik |
|---|---|
| `src/motor.mjs` | Genel 2B/3B denge çözücüsü |
| `src/ogren.mjs` | Serbest cisim denetimi, ipucu ve çözüm yolu |
| `src/gorunum.mjs` | Three.js sahnesi |
| `src/uygulama.mjs`, `src/sayfa.html` | Arayüz ve canlı bağlantı |
| `ornekler/` | Örnek sahneler |
| `skill/` | Claude skill'i. `scripts/`, `assets/` ve `ornekler/` alt klasörlerini `npm run build` üretir |

Sahne biçimi [skill/references/sahne-dili.md](skill/references/sahne-dili.md) dosyasında. Hata ve fikirler için [issue aç](https://github.com/Kaptankoymat/ST3M/issues); yanlış modellenen bir soru bildiriyorsan sahne metnini de ekle ("Soru ekle → Açık sahneyi kopyala").

Kitap ve ders notu sayfalarını repoya ekleme. Örnek soruları kendi cümlelerin ve kendi sayılarınla yaz.
