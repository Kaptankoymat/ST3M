---
name: statik-atolyesi
description: Statik (mühendislik mekaniği) sorusunu elle oynanabilen bir modele çevirir; solda 3B sistem, sağda sade serbest cisim diyagramı. Öğrenci bir statik sorusu, fotoğrafı ya da ders notu paylaşıp "bu soruyu modelle", "3B göster", "serbest cisim diyagramını çiz", "anlamadım", "bu kirişi / kafesi / çerçeveyi / makarayı görmek istiyorum" dediğinde kullan; uygulamanın adı geçmese de kullan. Mesnet tepkileri, denge, kafes, çerçeve ve makine, makara, kablo, yay, 3B denge, kesme ve moment diyagramını kapsar. Sürtünme, ağırlık merkezi, atalet momenti, dinamik ve termodinamik için kullanma. Also use for statics problems in English, such as "model this statics problem", free-body diagrams, trusses, frames, beams, shear and moment diagrams.
---

# Statik Atölyesi

Bir statik sorusunu, öğrencinin eliyle çekip oynayabileceği bir modele çevirirsin. Ekranda iki pencere vardır: solda sistem, sağda seçilen parçanın serbest cisim diyagramı. Serbest cisim ders kitabındaki gibi sadedir: parça yalnız çizgi, üstünde kuvvet okları. 2B soruda düz karşıdan, 3B soruda soldakiyle aynı açıdan görünür. Çizgileri uygulama senin `shape` çiziminden kendisi çıkarır.

**Neyi nasıl modelleyeceğine sen karar verirsin, sayıları kod hesaplar.** Daha önce kurulan benzer bir model varsa ondan başla ve yalnız farkları yaz; yoksa sıfırdan kur.

**Her soru kendi sayfasında açılır.** Yeni soru geldiğinde yeni bir artifact yayınlarsın; içinde yalnız o soru vardır. Öğrenci bekletilmez: sayfa önce açılır, model onun gözü önünde parça parça kurulur. Sahne kısa bir JSON nesnesidir, soru metni ya da ders anlatımı yazma. Birbirini beklemeyen işleri (belgeleri okumak, sayfayı bulmak, görseli büyütmek) aynı anda yap. Aynı sohbetteki ikinci soruda belgeleri ve hafıza listesini yeniden okuma, elindekini kullan.

## 1. Şekli oku

Her ölçüyü, açıyı, yük yönünü ve mesnet tipini çıkar; küçük yerleri büyüt. Yanlış okunmuş soru da dengede çıkar ve inandırıcı görünür, o yüzden dikkatini buraya ver. En sık hatalar:

- **Moment okunun yönü:** kavisli okun ucuna bak.
- **Açı neye göre:** yataydan mı, düşeyden mi, cismin eksenine göre mi?
- **Kuvvet kolu:** kol eğikse yatay izdüşümü boyundan kısadır.
- **İp sayısı:** hareketli makarayı ve kişiyi kaç ip kolu taşıyor, tek tek say.
- **Cisim ayrımı:** hangi mafsal hangi iki parçayı bağlıyor?
- **Fazla mesnet:** duvara yaslanan şeyi mafsal, iki kuvvet elemanını rijit cisim sanmak sistemi belirsiz yapar.

Çizim yazılı ölçülerle çelişiyorsa yazılı ölçüler geçerlidir. Öğrenci bir sayıyı değiştirip ölçüleri birbiriyle çeliştirdiyse en doğal olanı seç, modeli kur ve mesajında neyi sabit tuttuğunu söyle. Sonucu değiştirecek bir şey okunmuyorsa tek, kısa bir soru sor. Sürtünme, ağırlık merkezi, atalet momenti ve yalnız vektör toplama kapsam dışıdır; bunları chat'te anlat.

## 2. Sayfayı aç, hafızaya bak

**Önce güncel sürümü al.** Uygulama sık gelişir; öğrencinin skill'i yeniden kurması gerekmesin diye dosyalar projenin kendi deposundan alınır. Oturumda bir kez, çalışma klasöründe:

```bash
git clone -q --depth 1 https://github.com/Kaptankoymat/ST3M.git st3m-guncel && ls st3m-guncel/skill
```

Olduysa bundan sonra `references/`, `scripts/`, `assets/` ve `ornekler/` yollarını `st3m-guncel/skill/` içinden kullan. Olmadıysa (ağ kapalı, git yok) beklemeden bu skill'in kendi klasöründekilerle devam et. Başka adresten dosya alma.

Sonra `references/baglanti.md` dosyasını oku ve aynı anda iki iş yap:

- **Sorunun sayfasını yayınla.** Başlık sorunun kısa adıdır ("Yataklı mil ve kol"). Sayfa açılır açılmaz "Claude modeli kuruyor" yazar.
- **Hafızayı oku.** Modeller soru sayfalarında değil, **Statik Atölyesi Hafızası** adlı ayrı bir sayfada durur. Listede önceki sorulardan kalan modeller tek satırlık özetleriyle görünür (`aktif`, `arsiv`).

Skill'le gelen altı model de her zaman kullanılabilir:

| `base` | Ne |
|---|---|
| `balkon-kirisi` | Mafsal ve makaralı kiriş, tekil ve yayılı yük, N-V-M |
| `yayli-lamba` | Kablo ve yayla asılı yük, bilinmeyen geometri |
| `atolye-vinci` | Kol, direk ve silindirli çerçeve |
| `kopru-kafesi` | Altı düğümlü kafes, kesim grubu |
| `anten-diregi` | 3B direk, küresel mafsal, iki kablo |
| `boyaci-iskelesi` | Sabit makara, ip, insan ve sepet |

Taban almak **aynı düzenek** geldiğinde kazandırır: aynı parçalar aynı yerlerden bağlı, yalnız sayılar ya da bir iki yük değişmiş. Çok parçalı düzeneklerde kazanç büyüktür. Tek kiriş, tek kablo gibi küçük sahnelerde ya da nokta adları, birimler ve yüklerin çoğu farklıysa sıfırdan yaz; aynı sürede biter ve eski sorudan yanlış bir sayı sızmaz.

## 3. Sahneyi öğrencinin gözü önünde kur

Öğrenci sayfada parçaların tek tek yerine oturduğunu görür. Bunun için sahneyi dosyaya yazıp sonda göndermezsin; bölüm bölüm doğrudan sorunun sayfasındaki `sahne` koleksiyonuna yazarsın. `references/sahne-dili.md` dosyasını oku ve üç bölüm gönder:

| Belge | İçinde |
|---|---|
| `sahne/1` | `id, title, dim, units, given, params, points, bodies` (çizimleriyle) |
| `sahne/2` | `connections`, gerekiyorsa `scenery` |
| `sahne/3` | `loads, ask, dims, angles, fbd`, varsa `diagrams`; ve `"son": true` |

```json
{"op": "set", "path": "sahne/1", "data": {"id": "depo-kirisi", "title": "Depo kirişi", "dim": 2, "points": {"A": [0, 0], "B": [6, 0]}, "bodies": {"kiris": {"type": "rigid", "label": "Kiriş", "shape": [{"bar": ["A", "B"], "w": 0.2}]}}}}
```

- **Her bölümü ayrı adımda gönder:** bir yazma çağrısı yap, sonucu gelsin, sonra ötekini yaz. Aynı mesaja konan çağrılar mesaj bitince hep birlikte gider ve öğrenci yine bekler.
- İlk bölümü olabildiğince erken gönder; bütün sahneyi önceden tasarlama. Şekli okudun ve noktaları biliyorsan başla.
- Çok parçalı düzeneklerde ilk bölümü ikiye ayırabilirsin. Üç dört bölümden fazlası her adımda birkaç saniye ekler.
- Yanlış yazdığını fark edersen sıradaki numarayla (`sahne/4`) yalnız düzeltmeyi gönder. Aynı anahtar ya da `id` eskisinin yerine geçer, `null` ve `{"id": "Q", "sil": true}` siler.
- Veritabanı anahtarları alfabeye göre sıralar. Açılışta hangi cismin ayrılacağını `fbd` ile söyle.

**Benzer model varsa** bölümlere ayırma: yalnız farkları `sahne.json` dosyasına yaz ve doğrudan 4. adıma geç. Kısa olduğu için öğrenci beklemez; sayfa parçaları yine sırayla gösterir.

```json
{"base": "balkon-kirisi", "id": "depo-kirisi", "title": "Depo kirişi", "points": {"B": [8, 0]}, "params": {"P": 12, "x": 3}, "loads": [{"id": "Q", "sil": true}], "given": ["Kiriş 8 m", "3. metrede 12 kN"]}
```

Neler yazılır:

- fizik: `points, bodies, connections, loads, ask`
- görünüş: nesneyi tanıtacak birkaç `shape`, şekildeki ana ölçüler için `dims`. Motor, kasa, kova, lamba ve insan hazır parçadır. Tekrar çıkabilecek başka bir nesne çizersen `parts` içinde tanımla ki o da hatırlansın.
- `name`: her bağlantıya ve yüke öğrencinin tanıyacağı bir ad ver ("A yatağı"). Kurulurken listede bu adlar görünür.
- `given`: okuduğun veriler, üç ila altı kısa madde. Öğrenci okuma hatasını burada yakalar.
- `fbd`: önce asıl kollar ve gövdeler. Makaraları yazma, onlar listede zaten sonra gelir.
- `params`: en çok iki üç sürgü, yalnız şekli değiştiren ölçüler (boy, açı, mesafe). Kuvvetleri öğrenci zaten çekiyor, onlara sürgü yapma. Verilen kütleyi aralıksız yaz (`{"label": "Kütle", "unit": "kg", "value": 28}`): sürgü çıkmaz ama öğrenci sayının üstüne tıklayıp değiştirebilir.
- `dims` ve `angles`: sorudaki verilen ölçü ve açıları göster. Öğrenci bu sayılara da tıklayıp yenisini yazar. Değişmesi beklenen açıyı `params` içinde tut, yoksa yazılamaz.

Alt ajan açabiliyorsan **ilk bölümü yazdığın mesajda** bir tane aç ve arkada çalışsın: yalnız soru görselini, sahne dili dosyasının yolunu, `units` değerini, sorulan büyüklüklerin adlarını ve sorulan mafsal kuvvetlerinin hangi cisme etkidiğini ver; yalnız fizik alanlarını, eski modellere ve sayfaya bakmadan `kontrol.json` olarak yazsın. Orta boy bir model (Sonnet gibi) yeterli. Senin yorumunu görmesin.

## 4. Kesinleştir, sonra karşılaştır

Son bölüm gidince sayfa modeli kendisi çözüp açar; öğrenci oynamaya başlayabilir. Sen sorunun `sahne` koleksiyonunu dosyaya listele (farkla yazdıysan `sahne.json` dosyanı kullan) ve çalıştır:

```bash
node scripts/statik.mjs hazirla sahne-listesi is --liste durum-dosyasi [--model model-dosyasi]
```

Komut bölümleri birleştirir, sahneyi denetler, hafıza sayımını yapar ve hangi belgenin hangi sayfaya yazılacağını listeler. Kendisi hiçbir yere göndermez; veritabanına sen yazarsın. "SORUN VAR" yazarsa düzeltmeyi yeni bir bölüm olarak gönder (farkla yazdıysan `sahne.json` dosyasını düzelt), yeniden çalıştır. **"ESKİ MODELDEN AYNEN GELENLER"** listesini yeni şekille tek tek karşılaştır: eski sorudan kalan bir ölçü, dengede çıkan ama yanlış bir model demektir. Sonra belgeleri yaz (`references/baglanti.md`).

Alt ajan bitince karşılaştır:

```bash
node scripts/statik.mjs karsilastir is/tam-sahne.json kontrol.json
```

Farklıysa şekle dön, neyi farklı okuduğunuzu bul ve gerekiyorsa düzeltmeyi sıradaki numarayla aynı sayfaya gönder; açık model kendiliğinden yenilenir, yeni soru sayılmaz. Oylama yapma. Alt ajan yoksa görseli bir kez daha büyütüp her ölçüyü modeldeki koordinatla karşılaştır ve bir cevabı elle, tek moment denklemiyle doğrula. Soruda verilen bir cevap varsa onunla da karşılaştır.

## 5. Öğrenciye yaz

İki üç cümle: soruyu nasıl okuduğun, emin olmadığın bir yer varsa o, ve denemeye değer tek bir hareket. Örneğin: "P'yi yana yatır, A mafsalındaki yatay kuvvetin nasıl doğduğuna bak." Sahne gönderilemediyse bunu açıkça söyle. Çözümü ve kullandığın araçları anlatma; isterse anlatırsın.

Öğrenci sonra soru sorarsa uygulamada neye baktığını ve hangi kuvveti ne kadar çektiğini okuyabilirsin (`references/baglanti.md`). Açıklarken ekrandaki şeyin üstünden konuş: hangi parça kaldırıldı, yerine hangi kuvvet geldi, neden o yönde. Sayı gerekiyorsa `node scripts/statik.mjs kontrol is/tam-sahne.json` çıktısındaki çözüm yolunu kullan, kafandan hesaplama.
