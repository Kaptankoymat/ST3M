---
name: statik-atolyesi
description: Statik (mühendislik mekaniği) sorusunu 3B simülasyona çevirir. Solda sistem, sağda aynı açıyla serbest cisim diyagramı durur; öğrenci kuvvetleri tutup çeker, tepkiler canlı değişir. Öğrenci bir statik sorusu, fotoğrafı ya da ders notu paylaşıp "bu soruyu modelle", "3B göster", "serbest cisim diyagramını anlamadım", "bu kirişi / kafesi / çerçeveyi / makarayı görmek istiyorum" dediğinde kullan; uygulamanın adı geçmese de kullan. Mesnet tepkileri, denge, kafes, çerçeve ve makine, kablo, yay, 3B denge, kesme ve moment diyagramı konularını kapsar. Also use for statics problems in English, such as "model this statics problem", free-body diagrams, trusses, frames, beams, shear and moment diagrams.
---

# Statik Atölyesi

Bir statik sorusunu, öğrencinin eliyle çekip oynayabileceği bir modele çevirirsin. Ekranda iki pencere vardır: solda sistem, sağda seçilen parçanın serbest cisim diyagramı. Aynı açıyla dururlar, kaldırılan parçalar soluk bir iz olarak kalır, kuvvetler onların yerine geçer.

**Neyi nasıl modelleyeceğine sen karar verirsin, sayıları kod hesaplar.** Her soruda sahneyi şekle bakarak sıfırdan yaz; örnekler yalnızca yazım biçimini gösterir.

Hızlı ol: öğrenci bekliyor. Sahne kısa bir JSON dosyasıdır, soru metni ya da ders anlatımı yazma.

## 1. Şekli oku

Her ölçüyü, açıyı, yük yönünü ve mesnet tipini çıkar; küçük yerleri büyüt. Yanlış okunmuş soru da dengede çıkar ve inandırıcı görünür, o yüzden dikkatini buraya ver. En sık hatalar:

- **Moment okunun yönü:** kavisli okun ucuna bak.
- **Açı neye göre:** yataydan mı, düşeyden mi, cismin eksenine göre mi?
- **Kuvvet kolu:** kol eğikse yatay izdüşümü boyundan kısadır.
- **İp sayısı:** hareketli makarayı ve kişiyi kaç ip kolu taşıyor, tek tek say.
- **Cisim ayrımı:** hangi mafsal hangi iki parçayı bağlıyor?
- **Fazla mesnet:** duvara yaslanan şeyi mafsal, iki kuvvet elemanını rijit cisim sanmak sistemi belirsiz yapar.

Çizim yazılı ölçülerle çelişiyorsa yazılı ölçüler geçerlidir. Sonucu değiştirecek bir şey okunmuyorsa tek, kısa bir soru sor. Sürtünme, ağırlık merkezi, atalet momenti ve yalnız vektör toplama kapsam dışıdır; bunları chat'te anlat.

## 2. Sahneyi yaz

`references/sahne-dili.md` dosyasını oku ve `sahne.json` yaz. Yeterli olan:

- fizik: `points, bodies, connections, loads, ask`
- görünüş: nesneyi tanıtacak birkaç `shape`, şekildeki ana ölçüler için `dims`
- `given`: okuduğun veriler, üç ila altı kısa madde. Öğrenci okuma hatasını burada yakalar.
- `params`: en çok iki üç sürgü, yalnız şekli değiştiren ölçüler (boy, açı, mesafe). Kuvvetleri öğrenci zaten çekiyor, onlara sürgü yapma.

Alt ajan açabiliyorsan **sahneyi yazmaya başlamadan önce** bir tane aç ve arkada çalışsın: yalnız soru görselini, sahne dili dosyasının yolunu, `units` değerini, `ask` adlarını ve sorulan mafsal kuvvetlerinin hangi cisme etkidiğini ver; yalnız fizik alanlarını `kontrol.json` olarak yazsın. Orta boy bir model (Sonnet gibi) yeterli. Senin yorumunu görmesin.

```bash
node scripts/statik.mjs kontrol sahne.json
```

"SORUN VAR" yazarsa düzelt. Node yoksa geç; uygulama aynı denetimi sahneyi açarken yapar.

## 3. Gönder, sonra karşılaştır

1. `references/baglanti.md` dosyasını izleyip sahneyi uygulamaya **hemen** gönder.
2. Alt ajan bitince karşılaştır:

```bash
node scripts/statik.mjs karsilastir sahne.json kontrol.json
```

Farklıysa şekle dön, neyi farklı okuduğunuzu bul ve gerekiyorsa düzeltilmiş sahneyi yeniden gönder. Oylama yapma. Alt ajan yoksa görseli bir kez daha büyütüp her ölçüyü modeldeki koordinatla karşılaştır ve bir cevabı elle, tek moment denklemiyle doğrula. Soruda verilen bir cevap varsa onunla da karşılaştır.

## 4. Öğrenciye yaz

İki üç cümle: soruyu nasıl okuduğun, emin olmadığın bir yer varsa o, ve denemeye değer tek bir hareket. Örneğin: "P'yi yana yatır, A mafsalındaki yatay kuvvetin nasıl doğduğuna bak." Sahne gönderilemediyse bunu açıkça söyle. Çözümü ve kullandığın araçları anlatma; isterse anlatırsın.

Öğrenci sonra soru sorarsa uygulamada neye baktığını ve hangi kuvveti ne kadar çektiğini okuyabilirsin (`references/baglanti.md`). Açıklarken ekrandaki şeyin üstünden konuş: hangi parça kaldırıldı, yerine hangi kuvvet geldi, neden o yönde. Sayı gerekiyorsa `kontrol` çıktısındaki çözüm yolunu kullan, kafandan hesaplama.
