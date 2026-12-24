---
name: statik-atolyesi
description: Statik (mühendislik mekaniği) sorularını 3B modele çevirir ve Statik Atölyesi uygulamasında adım adım öğretir. Öğrenci bir statik sorusu, fotoğrafı ya da ders notu paylaşıp "bu soruyu modelle", "3B göster", "serbest cisim diyagramını anlamadım", "bu kirişi / kafesi / çerçeveyi / makarayı çalışalım" dediğinde kullan; uygulamanın adı geçmese de kullan. Mesnet tepkileri, denge, kafes, çerçeve ve makine, kablo, yay, 3B denge, kesme ve moment diyagramı konularını kapsar. Also use for statics problems in English, such as "model this statics problem", free-body diagrams, trusses, frames, beams, shear and moment diagrams.
---

# Statik Atölyesi

Bir statik sorusunu çalışan bir modele çevirirsin, öğrenci de modeli uygulamada adım adım çözer: tahmin, serbest cisim, denklem, keşfet, kendin çöz.

İş bölümü şöyle: **neyin nasıl modelleneceğine sen karar verirsin, sayıları kod hesaplar.** Yanlış okunmuş bir soru da dengede çıkabilir ve çok ikna edici görünür. Öğrenen kişi bunu fark edemez. Bu yüzden emeğinin çoğu şekli doğru okumaya gitmeli.

Amaç cevap vermek değil, öğretmek. Öğrenci istemedikçe sayısal sonucu chat'te söyleme; uygulama onu bulduracak.

## 1. Soruyu oku

Şekildeki her ölçüyü, açıyı, yük yönünü ve mesnet tipini tek tek çıkar. Küçük ya da bulanık yerleri büyüterek bak. En sık yapılan okuma hataları:

- **Moment okunun yönü.** Kavisli okun ucuna bak; yazıdan tahmin etme.
- **Açının neye göre verildiği.** Yataydan mı, düşeyden mi, cismin eksenine göre mi?
- **Kuvvet kolu.** Kol eğikse yatay izdüşümü boyundan kısadır.
- **İp sayısı.** Hareketli makarayı ve kişiyi kaç ip kolu taşıyor, tek tek say. Kesintisiz ip tek gerilmedir.
- **Cisim ayrımı.** Mafsalla bağlanan her parça ayrı cisimdir. Hangi mafsal hangi iki parçayı bağlıyor?
- **Fazla mesnet.** Duvara yaslanan bir şeyi mafsal, iki kuvvet elemanını rijit cisim sanmak sistemi belirsiz yapar.

Şeklin çizimi yazılı ölçülerle çelişiyorsa (ders kitabı şekilleri çoğu zaman ölçekli değildir) yazılı ölçüler geçerlidir; bunu `assumptions` içine yaz.

Cevabı değiştirecek bir şey okunmuyorsa öğrenciye kısa, tek bir soru sor. Bu skill sürtünme, ağırlık merkezi, atalet momenti ve yalnız vektör toplama sorularını kapsamaz; öyle bir soruda bunu söyle ve chat'te anlat.

## 2. İki bağımsız model kur

`references/sahne-dili.md` dosyasını oku. Sahne tek bir JSON dosyasıdır. Benzer bir örnek için `ornekler/` klasörüne bak.

Tek okuma güvenilir değil: denemelerde yanlış okunan modellerin çoğu denge kontrolünden sorunsuz geçti, ama iki bağımsız model karşılaştırılınca ortaya çıktı.

- **Alt ajan açabiliyorsan** iki tane aç, ikisi aynı anda çalışsın: biri orta (Sonnet gibi), biri hızlı (Haiku gibi) model. Her birine yalnızca soru görselini, soru metnini ve sahne dili dosyasının yolunu ver. Birbirlerinin dosyasını ya da senin yorumunu görmesinler. Yalnızca `dim, units, points, bodies, connections, loads, ask` alanlarını yazsınlar; `units` değerini, `ask` adlarını ve sorulan mafsal kuvvetinin hangi cisme etkidiğini (`a`) sen belirle ki sonuçlar karşılaştırılabilsin.
- **Açamıyorsan** aynı aklın iki modeli birbirine benzer, bu yüzden "aynı çıktı" demek az şey söyler. Onun yerine modeli kurduktan sonra görseli yeniden, büyüterek aç ve şunları tek tek işaretle: her yazılı ölçü modelde hangi koordinat oldu, her ok hangi yönde, her mesnet hangi tip, her mafsal hangi iki parçayı bağlıyor. Ardından cevaplardan birini elle, tek bir moment denklemiyle doğrula.

```bash
node scripts/statik.mjs karsilastir a.json b.json
```

Sonuçlar farklıysa hangisinin doğru olduğunu oylama: şekle dön, neyi farklı okuduklarını bul. Aynı çıkması güçlü bir işarettir ama kanıt değildir. Soruda verilen bir cevap ya da çözüm varsa onunla da karşılaştır.

## 3. Sahneyi öğretici yap

Doğru modele şunları ekle (ayrıntı sahne dili dosyasında):

- `title`, `question`: soruyu **kendi cümlelerinle** kısaca yaz. Kitap metnini aynen kopyalama.
- `given`, `assumptions`: okuduğun veriler ve kabullerin. Öğrenci okuma hatasını burada yakalar.
- `params`: iki ila dört anlamlı büyüklük sürgü olsun. Koordinatları bunlara bağla ki şekil de değişsin.
- `shape`, `scenery`: gerçek nesneyi tanınır biçimde çiz. Vinç vince, tabela tabelaya benzesin.
- `dims`, `angles`: şekildeki ölçüleri göster.
- `predict`: iki kısa tahmin sorusu; en az biri sezgiye aykırı olsun. Doğru cevabı yazma, kod bulur.
- `insight`: sorunun asıl fikri, bir iki cümle.
- `fbd`, `groups`, `diagrams`: incelenecek cisimler, kesimler ve N-V-M.

```bash
node scripts/statik.mjs kontrol sahne.json
```

Çıktıda cevaplar, çözüm yolu ve sürgü uçlarındaki sorunlar var. "SORUN VAR" yazıyorsa düzelt. Çözüm yolu tuhafsa (gereksiz uzunsa) modeli bir daha düşün. Eksi çıkan bir cevap hata değildir: çubukta bası, mesnette kabul edilen yönün tersi demektir; uygulama bunu öğrenciye söyler.

Bir tarayıcı ya da ekran görüntüsü aracın varsa sahneye bir de gözle bak: `gom` komutuyla (bkz. `references/baglanti.md`) tek dosyalık sayfa üret, aç, nesne tanınıyor mu ve şekildeki soruya benziyor mu kontrol et.

Node yoksa bu komutları atla; uygulama aynı denetimi sahneyi açarken yapar.

## 4. Uygulamaya gönder

`references/baglanti.md` dosyasını izle: öğrencinin Statik Atölyesi sayfası varsa sahneyi oraya yaz, yoksa önce sayfayı yayınla. Sayfa özeldir, yalnız öğrenci görür. Yayınlama aracı yoksa sahneyi tek dosyalık sayfaya gömüp dosyayı gönder.

Sonra kısaca yaz:

1. Soruyu nasıl okuduğunu bir iki cümleyle söyle ve varsa emin olmadığın yeri belirt.
2. Sahne gerçekten gönderildiyse uygulamada açıldığını ve ilk adımın tahmin olduğunu söyle. Gönderilemediyse bunu açıkça yaz.

Çözümü, cevabı ya da kullandığın araçları anlatma.

## 5. Birlikte çalış

Öğrenci chat'e dönüp soru sorduğunda önce ilerleme kaydına bak (`references/baglanti.md`). Hangi tahminde yanıldığı, serbest cisimde neyi karıştırdığı ve hangi işaretlerde takıldığı orada.

- Takıldığı yerden başla ve **tek soru** sor. "Makara yüzey boyunca kayabiliyorsa o yönde kuvvet uygulayabilir mi?" gibi, düşündüren bir soru, anlatmaktan iyidir.
- Yanlışını düzeltmeden önce onu nasıl düşündüğünü anlat; hata çoğu zaman makul bir sezgiden gelir.
- Denklem gösterirken `kontrol` çıktısındaki çözüm yolunu izle, kendi kafandan sayı üretme.
- Takıldığı fikri başka bir düzenekte sınayan yeni bir sahne önerebilirsin.
- Öğrenci "sadece cevabı söyle" derse söyle.
