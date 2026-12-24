# Katkı rehberi

## Yanlış modellenen bir soru bildirmek

Issue açarken üç şey yaz: sorudaki veriler (kendi cümlelerinle), uygulamanın gösterdiği sonuç, olması gereken sonuç. Sahne metnini de ekleyebilirsen hatayı bulmak çok kolaylaşır; bunun için Claude'a "bu sorunun sahne metnini ver" de.

Kitap ve ders notu sayfalarını issue'ya ya da depoya ekleme. Örnek soruları kendi cümlelerin ve kendi sayılarınla yaz.

## Kodu çalıştırmak

Node.js 20 veya üstü gerekir.

```sh
npm ci
npm test          # derler ve birim testlerini çalıştırır
```

Tarayıcı testleri Python ve Playwright ister: `python3 tests/tarayici.py` ve `python3 tests/baglanti.py`.

`skill/scripts`, `skill/assets` ve `skill/ornekler` klasörlerini `npm run build` üretir, elle değiştirme.

| Yer | İçerik |
|---|---|
| `src/motor.mjs` | Genel 2B/3B denge çözücüsü |
| `src/anlat.mjs` | Etiketler, denklem terimleri ve çözüm yolu |
| `src/iskelet.mjs` | Serbest cismin sade çizgileri |
| `src/gorunum.mjs` | Three.js görünümü ve çekme |
| `src/deger.mjs` | Ekrandaki sayının üstüne yazma |
| `src/taslak.mjs` | Canlı kurulum: yarım sahnenin çizilebilen kısmı |
| `src/hafiza.mjs`, `src/parcalar.mjs` | Model hafızası, farkla yazma, hazır parçalar |
| `src/uygulama.mjs`, `src/sayfa.html` | Arayüz ve canlı bağlantı |
| `src/hafiza.html` | Hatırlanan modellerin sayfası |
| `src/arac.mjs` | Skill'in kullandığı komut satırı aracı |
| `ornekler/` | Örnek sahneler |

Sahne biçimi [skill/references/sahne-dili.md](skill/references/sahne-dili.md) dosyasında.
