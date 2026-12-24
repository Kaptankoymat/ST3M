# Sahne dili

Sahne tek bir JSON nesnesidir. Sayı beklenen her yere sayı ya da ifade yazılabilir: `"L*cos(a)"`. İfadelerde `+ - * / ^`, parantez, `sin cos tan asin acos atan atan2 sqrt abs min max pi` ve `g` (9,81) kullanılır. **Açılar derecedir.**

İçindekiler: [Eksenler](#eksenler-ve-birimler) · [Noktalar ve cisimler](#noktalar-ve-cisimler) · [Bağlantılar](#bağlantılar-bilinmeyenler) · [Yükler](#yükler-bilinenler) · [Sorulanlar](#sorulanlar) · [Sürgüler](#sürgüler-ve-aranan-geometri) · [Serbest cisim ve metin](#serbest-cisim-ve-metin) · [Çizim](#çizim) · [Eski modelden başlamak](#eski-modelden-başlamak) · [Kalıplar](#sık-kalıplar) · [Örnek](#küçük-örnek)

Canlı kurulumda bu nesneyi bölümlere ayırıp gönderirsin (SKILL.md, 3. adım). Sonuncuya ayrıca `"son": true` yazılır. Henüz gelmemiş bir noktaya bağlı parça, o nokta gelene kadar görünmez.

## Eksenler ve birimler

- `dim`: `2` ya da `3`.
- 2B: +x sağa, +y yukarı. Moment + saat yönünün tersi.
- 3B: şekildeki eksenleri kullan (sağ el). z yukarı varsayılır; şekilde başka bir eksen yukarı bakıyorsa `"up": "y"` ya da `"up": "x"` yaz.
- `units`: `{"force": "kN", "length": "m"}`. Bütün sahnede tek takım kullan. Kütle verildiyse ağırlığı `m*g` ile yaz; kN sahnesinde `m*g/1000`.

## Noktalar ve cisimler

```json
"points": {"A": [0, 0], "C": ["-b", 1.6]},
"bodies": {"kol": {"type": "rigid", "label": "Yatay kol", "shape": [...]}, "B": "particle"}
```

- `rigid`: kuvvet ve moment dengesi kurulur.
- `particle`: yalnız kuvvet dengesi. Kafes düğümü, halka, pim, küçük makara ve kuvvetleri tek noktadan geçen her şey.
- Zemin ve duvar cisim değildir, `"ground"` olarak geçer.
- Tek büyük harfli nokta adları şekilde yazılır. Yardımcı noktalara `M1` gibi adlar ver.
- Üzerinde yük olmayan, iki ucu mafsallı parçayı cisim yapma; `link` olarak yaz.

## Bağlantılar (bilinmeyenler)

Her birinin benzersiz `id`si var (harf, rakam, `_`). Bulunan kuvvet **`a` cismine etkiyen** kuvvettir; `b` cismine tersi uygulanır. `b` yazılmazsa zemindir.

| `type` | Alanlar | Sonuç |
|---|---|---|
| `pin` | `at, a, b` | `fx, fy` (3B'de `fz`), `mag`. 3B'de küresel mafsal |
| `roller` | `at, a, b, normal` | `N`. Makara, pürüzsüz yüzey, temas. `normal` a cismini **iten** yöndür |
| `fixed` | `at, a, b` | `fx, fy, mz` (3B'de altı bileşen). Ankastre |
| `bearing` | `at, a, axis` | 3B radyal yatak: eksene dik iki kuvvet. Eksenel yatak için `pin` |
| `link` | `from, to, a, b` | `T`, + çekme. Kafes çubuğu, silindir, iki kuvvet elemanı. `from` a'da, `to` b'de |
| `cable` | `from, to, a, b` | `T`. Yalnız çeker |
| `rope` | `pulls: [{"body","at","toward"}]` ya da `"dir"` | `T`. Makaradan geçen kesintisiz ip: çektiği her cisim ve yer için bir satır. `route`: çizim için nokta listesi |
| `force` | `at, a, dir` | `F`. Büyüklüğü aranan dış kuvvet |
| `moment` | `a, at, dir` | `M`. Büyüklüğü aranan dış moment |

Ek alanlar: `name` (öğrencinin göreceği ad: "C mafsalı"), `label` (kuvvet simgesi: "F_AB"), `spring: true` (yay çizer), `look: "piston"` (silindir çizer), `side: [1, 0]` (zeminden cisme bakan yön; duvara bağlı mesnetlerde yaz), `bothSides: true` (roller iki yönde de tutabiliyorsa).

`name` serbest cisim listesinde kuvvetin yanında görünür: hangi kuvvetin hangi parçanın yerine geldiğini o söyler.

## Yükler (bilinenler)

```json
{"id": "W", "name": "Motorun ağırlığı", "label": "W", "body": "kol", "at": "G", "force": [0, "-m*g"], "hang": true}
{"id": "Q", "name": "Yayılı yük", "label": "Q", "body": "kiris", "from": "A", "to": "B", "w0": 0, "w1": 4, "dir": [0, -1]}
{"id": "M", "name": "Dış moment", "label": "M", "body": "kiris", "at": "C", "moment": -20}
```

- Yayılı yük `from` ucunda `w0`, `to` ucunda `w1` şiddetindedir, arası doğrusaldır. Parabolik yükü parçalara böl ya da bileşkesini yaz.
- 3B'de `moment` vektördür: `[0, 200, 0]`. Saat yönündeki 2B moment eksidir.
- `hang: true`: ok noktadan dışarı doğru çizilir. Asılı ağırlıklarda kullan.
- Tekil ve yayılı yükleri öğrenci ucundan tutup çeker. Yükün noktası hiçbir bağlantıda ve `shape` içinde kullanılmıyorsa parça boyunca da kaydırabilir; bu yüzden kiriş üstündeki yüke ayrı bir nokta ver.

## Sorulanlar

```json
"ask": [{"name": "F_AB", "of": "AB", "comp": "T"}, {"name": "AC boyu", "expr": "d/cos(a)", "unit": "m"}]
```

İfadelerde `AB.T`, `C.fx`, `C.mag` gibi sonuçlar ve `A.x` gibi koordinatlar da geçebilir.

## Sürgüler ve aranan geometri

```json
"params": {"m": {"label": "Motorun kütlesi", "unit": "kg", "value": 150, "min": 20, "max": 300, "step": 5}, "L0": 0.4}
```

Düz sayı yazılan parametre sabittir. `min` ve `max` yazılmazsa sürgü çıkmaz, yalnız üstüne tıklanıp değiştirilebilen bir sayı görünür. Aralığı, düzeneğin anlamını bozmayacak kadar geniş tut.

Geometri bilinmiyorsa (sarkma, yay uzaması) koşul yaz:

```json
"solve": {"params": {"d": {"guess": 0.9, "min": 0.05, "label": "Uzaklık", "message": "Yay duvara değdi."}}, "conditions": ["AB.T = k*(D-d-L0)"]}
```

`limits` (isteğe bağlı): `[{"expr": "L-x", "message": "Yük kirişin dışında."}]` ifadesi eksiye düşerse sahne geçersizdir.

## Serbest cisim ve metin

- `title`, `given: []`, `assumptions: []`. `question` isteğe bağlı; yazarsan kendi cümlelerinle, bir cümle.
- `fbd`: sağ pencerede önce gösterilecek cisim ya da grup adları. İlk yazılan açılışta seçilidir. Yazılmazsa rijit cisimler sırayla gelir. Bütün cisimler ve "Tüm düzenek" zaten seçilebilir.
- `groups`: birlikte ayrılacak cisimler. Kafeste kesim yöntemi böyle kurulur: `{"sol": {"label": "Kesitin solu (A, B, F)", "bodies": ["A", "B", "F"]}}`.
- `diagrams`: `[{"body": "kiris", "from": "A", "to": "B"}]` kesme ve moment diyagramı düğmesini açar. Yalnız soru istiyorsa, 2B'de ve düz eksenli cisimde. O cisimdeki dış momentlere `at` yaz.

## Çizim

Cismin `shape` listesi onunla birlikte hareket eder; `scenery` listesi sabit çevredir (duvar, zemin). Nokta yerine ad ya da koordinat yazılabilir. Boyutlar sahnenin uzunluk birimindedir.

| Parça | Alanlar |
|---|---|
| `{"bar": ["A", "B", "C"]}` | düz profil, `w` kalınlık |
| `{"cyl": ["A", "B"]}` | silindir, `r` |
| `{"tube": ["A", [1, 2], "B"]}` | kıvrımlı boru, `r` |
| `{"cone": ["taban", "tepe"]}` | koni, `r` |
| `{"box": "G"}` | merkezi G olan kutu, `size: [x, y, z]`, `turn` derece |
| `{"ball": "A"}` | küre, `r` |
| `{"disk": "M"}` | makara ya da tekerlek, `r`, `w` kalınlık, `axis` |
| `{"plate": ["A", "B", "C", "D"]}` | düz levha, `w` kalınlık |

| `{"part": "motor", "at": "G"}` | hazır parça: `motor kasa kova lamba` (`at` noktasından asılı), `insan` (ayakları `at` noktasında). `scale`, `flip: true` |

Kendi parçanı da tanımlayabilirsin: `"parts": {"varil": [{"cyl": [[0, 0], [0, -0.5]], "r": 0.2}]}`. Koordinatlar bağlantı noktasına göredir ve düz sayıdır. Kullanınca adıyla hafızaya girer.

`c` renk: `steel navy light orange teal wood red blue green concrete white black yellow` ya da `"#rrggbb"`. `shape` yazılmazsa cisim noktalarını birleştiren çubuklarla çizilir. Mesnetler, kablolar, `link` çubukları ve kuvvet okları kendiliğinden çizilir; onları `shape` olarak tekrar çizme. Mesnedin küçük tabanı çizilir ama arkasındaki duvar ya da zemin çizilmez; istersen ekle: `"scenery": [{"box": [-0.25, 1.5], "size": [0.2, 4, 0.8]}]`.

- 2B sahnede de `shape` koordinatına üçüncü bir sayı yazabilirsin: `[1, 2, 0.15]` parçayı öne alır. Birbirine bağlanmadan geçen çubukları böyle ayır.
- Serbest cisim penceresi `shape` çizimini göstermez; `bar`, `cyl` ve `tube` eksenlerinden kuvvetlerin değdiği noktaları birleştiren çizgileri çıkarır. Makara (`disk`) daire, kutu ve levha dış hat olur. Çıkan çizgi parçayı anlatmıyorsa cisme elle yaz: `"line": [["A", "B", "C"]]`.
- `dims`: `[{"from": "A", "to": "B", "offset": [0, -1]}]`. Uzunluğu kod yazar; `offset` ekran ölçeğindedir, 0,5 ile 1,5 arası iyi durur; `[0, -1]` ölçüyü nesnenin altına, `[1, 0]` sağına koyar. 3B'de sahne eksenlerinde üç bileşen yaz: `[0, 0, -0.8]`.
- Öğrenci yüklerin, `dims` ölçülerinin ve `params` içindeki bir açıya bağlı `angles` değerlerinin üstüne tıklayıp yeni sayı yazabilir. Ölçü bir parametreye bağlıysa parametre değişir, değilse ölçünün bir ucundaki noktalar kayar. `solve` ile bulunan uzunluk yazılamaz.
- `angles`: `[{"at": "A", "from": [-1, 0], "to": "C"}]`. `from` ve `to`: yön ya da nokta.
- 3B sahne +x ve +z tarafından, hafif sağdan görünür; öğrenci döndürebilir.
- `labels`: gösterilecek nokta adları; boş liste hiçbirini göstermez.

## Eski modelden başlamak

`"base": "KIMLIK"` yazınca o model alınır, senin yazdıkların üstüne işlenir. `id` ve `title` yeni olmalı.

- `points, bodies, params, units`: yalnız yazdığın anahtarlar değişir, `null` siler. Parametreye düz sayı yazmak değerini değiştirir, sürgü aralığı kendiliğinden genişler.
- `connections, loads`: `id` ile, `ask`: `name` ile eşleşir. Yazdığın alanlar değişir; `{"id": "Q", "sil": true}` siler; yeni `id` ekler.
- `shape, dims, angles, fbd, diagrams`: yazarsan tamamı değişir, yazmazsan aynen kalır.
- `given, assumptions, question` eski sorudan taşınmaz, yenisini yaz.

## Sık kalıplar

- **Kafes:** her düğüm `particle`, her çubuk `link`. Çubuk sayısı + tepki sayısı = 2 × düğüm sayısı.
- **Çerçeve ve makine:** her parça ayrı `rigid`, aralarında `pin`.
- **Bir pimde üç ya da daha çok parça:** pimi `particle` yap, her parçayı ona ayrı `pin` ile bağla. Aynı noktadaki iki parça doğrudan `pin` ile bağlanır.
- **Sabit makara:** makara `rigid`, ortasından `pin`; ip `rope` ile iki teğet noktadan çeker.
- **Hareketli makara:** makara `particle` ya da `rigid`; aynı `rope` onu iki kez yukarı çeker.
- **İnsan ve sepet:** ikisi ayrı cisim, aralarında `roller` (temas).
- **Bir noktadaki iç kuvvetler (N, V, M):** cismi o noktada ikiye böl, `fixed` ile bağla. Diyagram için bölmeye gerek yok.
- **Yalnız paralel çubuklarla asılı kol** yana kayabilir; yatay yük yoksa sorun değildir, denge çözülür.
- **Bir yere göre ölçülen nokta:** sayıyı toplama, noktaya bağla: `"0.5+x"` yerine `"B.x+x"` yazılamaz (noktalar birbirini görmez), o yüzden ortak uzunluğu `params` içine sabit olarak koy: `"LB+x"`.
- **Aranan yük** ("dengeleyen kütleyi bul"): `force` bağlantısı yap, kütleyi `ask` içinde `"expr": "L.F/g"` ile iste.
- **Pürüzsüz duvar:** `roller`, `normal` duvardan dışarı.
- **3B menteşe ya da yatak çiftleri:** yalnız sorunun izin verdiği tepkileri koy, yoksa sistem belirsiz olur.

## Küçük örnek

```json
{"v": 1, "id": "tabela", "title": "Kablolu tabela", "dim": 2, "units": {"force": "N", "length": "m"},
 "given": ["Kol 2 m", "Tabela 12 kg, B ucunda", "Kablo yatayla 40°"], "assumptions": ["Kolun ağırlığı yok"],
 "params": {"m": 12, "a": {"label": "Kablo açısı", "unit": "°", "value": 40, "min": 15, "max": 70, "step": 1}},
 "points": {"A": [0, 0], "B": [2, 0], "C": [0, "2*tan(a)"]},
 "bodies": {"kol": {"type": "rigid", "label": "Kol", "shape": [{"bar": ["A", "B"], "w": 0.08}, {"plate": [[1.4, -0.2], [2, -0.2], [2, -0.7], [1.4, -0.7]], "w": 0.04, "c": "green"}]}},
 "connections": [{"id": "A", "type": "pin", "at": "A", "a": "kol", "name": "A mafsalı", "side": [1, 0]}, {"id": "BC", "type": "cable", "from": "B", "to": "C", "a": "kol", "name": "BC kablosu", "label": "T_BC"}],
 "loads": [{"id": "W", "name": "Tabelanın ağırlığı", "label": "W", "body": "kol", "at": "B", "force": [0, "-m*g"], "hang": true}],
 "ask": [{"name": "T_BC", "of": "BC", "comp": "T"}, {"name": "A_x", "of": "A", "comp": "fx"}],
 "angles": [{"at": "B", "from": [-1, 0], "to": "C"}], "dims": [{"from": "A", "to": "B", "offset": [0, -1.4]}]}
```
