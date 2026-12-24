---
name: statik-atolyesi
description: Statik (mühendislik mekaniği) sorusunu 3B simülasyona çevirir. Solda sistem, sağda aynı açıyla serbest cisim diyagramı durur; öğrenci kuvvetleri tutup çeker, tepkiler canlı değişir. Öğrenci bir statik sorusu, fotoğrafı ya da ders notu paylaşıp "bu soruyu modelle", "3B göster", "serbest cisim diyagramını anlamadım", "bu kirişi / kafesi / çerçeveyi / makarayı görmek istiyorum" dediğinde kullan; uygulamanın adı geçmese de kullan. Mesnet tepkileri, denge, kafes, çerçeve ve makine, kablo, yay, 3B denge, kesme ve moment diyagramı konularını kapsar. Also use for statics problems in English, such as "model this statics problem", free-body diagrams, trusses, frames, beams, shear and moment diagrams.
---

# Statik Atölyesi

Bir statik sorusunu, öğrencinin eliyle çekip oynayabileceği bir modele çevirirsin. Ekranda iki pencere vardır: solda sistem, sağda seçilen parçanın serbest cisim diyagramı. Aynı açıyla dururlar, kaldırılan parçalar soluk bir iz olarak kalır, kuvvetler onların yerine geçer.

**Neyi nasıl modelleyeceğine sen karar verirsin, sayıları kod hesaplar.** Daha önce kurulan benzer bir model varsa ondan başla ve yalnız farkları yaz; yoksa sıfırdan kur.

Hızlı ol: öğrenci bekliyor. Sahne kısa bir JSON dosyasıdır, soru metni ya da ders anlatımı yazma. Birbirini beklemeyen işleri (belgeleri okumak, sayfayı bulmak, görseli büyütmek) aynı anda yap. Aynı sohbetteki ikinci soruda belgeleri ve hafıza listesini yeniden okuma, elindekini kullan.

## 1. Şekli oku

Her ölçüyü, açıyı, yük yönünü ve mesnet tipini çıkar; küçük yerleri büyüt. Yanlış okunmuş soru da dengede çıkar ve inandırıcı görünür, o yüzden dikkatini buraya ver. En sık hatalar:

- **Moment okunun yönü:** kavisli okun ucuna bak.
- **Açı neye göre:** yataydan mı, düşeyden mi, cismin eksenine göre mi?
- **Kuvvet kolu:** kol eğikse yatay izdüşümü boyundan kısadır.
- **İp sayısı:** hareketli makarayı ve kişiyi kaç ip kolu taşıyor, tek tek say.
- **Cisim ayrımı:** hangi mafsal hangi iki parçayı bağlıyor?
- **Fazla mesnet:** duvara yaslanan şeyi mafsal, iki kuvvet elemanını rijit cisim sanmak sistemi belirsiz yapar.

Çizim yazılı ölçülerle çelişiyorsa yazılı ölçüler geçerlidir. Öğrenci bir sayıyı değiştirip ölçüleri birbiriyle çeliştirdiyse en doğal olanı seç, modeli kur ve mesajında neyi sabit tuttuğunu söyle. Sonucu değiştirecek bir şey okunmuyorsa tek, kısa bir soru sor. Sürtünme, ağırlık merkezi, atalet momenti ve yalnız vektör toplama kapsam dışıdır; bunları chat'te anlat.

## 2. Benzer model var mı?

`references/baglanti.md` dosyasındaki tek okuma çağrısıyla sayfanın hafıza listesini al. Listede önceki sorulardan kalan modeller tek satırlık özetleriyle durur (`aktif`, `arsiv`). Skill'le gelen altı model de her zaman kullanılabilir:

| `base` | Ne |
|---|---|
| `balkon-kirisi` | Mafsal ve makaralı kiriş, tekil ve yayılı yük, N-V-M |
| `yayli-lamba` | Kablo ve yayla asılı yük, bilinmeyen geometri |
| `atolye-vinci` | Kol, direk ve silindirli çerçeve |
| `kopru-kafesi` | Altı düğümlü kafes, kesim grubu |
| `anten-diregi` | 3B direk, küresel mafsal, iki kablo |
| `boyaci-iskelesi` | Sabit makara, ip, insan ve sepet |

Taban almak **aynı düzenek** geldiğinde kazandırır: aynı parçalar aynı yerlerden bağlı, yalnız sayılar ya da bir iki yük değişmiş. Çok parçalı düzeneklerde kazanç büyüktür. Tek kiriş, tek kablo gibi küçük sahnelerde ya da nokta adları, birimler ve yüklerin çoğu farklıysa sıfırdan yaz; aynı sürede biter ve eski sorudan yanlış bir sayı sızmaz.

## 3. Sahneyi yaz

`references/sahne-dili.md` dosyasını oku ve `sahne.json` yaz.

**Benzer model varsa** yalnız farkları yaz:

```json
{"base": "balkon-kirisi", "id": "depo-kirisi", "title": "Depo kirişi", "points": {"B": [8, 0]}, "params": {"P": 12, "x": 3}, "loads": [{"id": "Q", "sil": true}], "given": ["Kiriş 8 m", "3. metrede 12 kN"]}
```

**Yoksa** şunlar yeter:

- fizik: `points, bodies, connections, loads, ask`
- görünüş: nesneyi tanıtacak birkaç `shape`, şekildeki ana ölçüler için `dims`. Motor, kasa, kova, lamba ve insan hazır parçadır. Tekrar çıkabilecek başka bir nesne çizersen `parts` içinde tanımla ki o da hatırlansın.
- `given`: okuduğun veriler, üç ila altı kısa madde. Öğrenci okuma hatasını burada yakalar.
- `params`: en çok iki üç sürgü, yalnız şekli değiştiren ölçüler (boy, açı, mesafe). Kuvvetleri öğrenci zaten çekiyor, onlara sürgü yapma.

Alt ajan açabiliyorsan **sahneyi yazmaya başlamadan önce** bir tane aç ve arkada çalışsın: yalnız soru görselini, sahne dili dosyasının yolunu, `units` değerini, `ask` adlarını ve sorulan mafsal kuvvetlerinin hangi cisme etkidiğini ver; yalnız fizik alanlarını, eski modellere bakmadan `kontrol.json` olarak yazsın. Orta boy bir model (Sonnet gibi) yeterli. Senin yorumunu görmesin.

## 4. Hazırla, yaz, sonra karşılaştır

```bash
node scripts/statik.mjs hazirla sahne.json is --liste durum-dosyasi [--model model-dosyasi]
```

Komut farkları işler, sahneyi denetler, hafıza sayımını yapar ve yazılacak belgeleri sırasıyla listeler. Kendisi hiçbir yere göndermez; veritabanına sen yazarsın. "SORUN VAR" yazarsa düzelt. **"ESKİ MODELDEN AYNEN GELENLER"** listesini yeni şekille tek tek karşılaştır: eski sorudan kalan bir ölçü, dengede çıkan ama yanlış bir model demektir. Sonra listelenen belgeleri **hemen**, tek çağrıda yaz (`references/baglanti.md`).

Alt ajan bitince karşılaştır:

```bash
node scripts/statik.mjs karsilastir is/tam-sahne.json kontrol.json
```

Farklıysa şekle dön, neyi farklı okuduğunuzu bul ve gerekiyorsa düzeltilmiş sahneyi aynı `id` ile yeniden gönder; yeni soru sayılmaz. Oylama yapma. Alt ajan yoksa görseli bir kez daha büyütüp her ölçüyü modeldeki koordinatla karşılaştır ve bir cevabı elle, tek moment denklemiyle doğrula. Soruda verilen bir cevap varsa onunla da karşılaştır.

## 5. Öğrenciye yaz

İki üç cümle: soruyu nasıl okuduğun, emin olmadığın bir yer varsa o, ve denemeye değer tek bir hareket. Örneğin: "P'yi yana yatır, A mafsalındaki yatay kuvvetin nasıl doğduğuna bak." Sahne gönderilemediyse bunu açıkça söyle. Çözümü ve kullandığın araçları anlatma; isterse anlatırsın.

Öğrenci sonra soru sorarsa uygulamada neye baktığını ve hangi kuvveti ne kadar çektiğini okuyabilirsin (`references/baglanti.md`). Açıklarken ekrandaki şeyin üstünden konuş: hangi parça kaldırıldı, yerine hangi kuvvet geldi, neden o yönde. Sayı gerekiyorsa `node scripts/statik.mjs kontrol is/tam-sahne.json` çıktısındaki çözüm yolunu kullan, kafandan hesaplama.
