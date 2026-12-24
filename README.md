# ST3M

**System To 3D Model.** Mühendislik öğrencileri için: derste gördüğün sistemi yapay zekâyla elinle oynayabileceğin bir modele çevirir.

*Türkçe · [English](README.en.md)*

![Vinç modeli parça parça kuruluyor, sonra yük çekiliyor ve kol boyu değiştiriliyor](docs/tanitim.gif)

| Atölye | Durum |
|---|---|
| **Statik Atölyesi** | Kullanılabilir |
| Termodinamik | Sırada |
| Diğer dersler | [Fikrini yaz](https://github.com/Kaptankoymat/ST3M/issues) |

## Statik Atölyesi

Sorunun fotoğrafını Claude'a gönderirsin. Solda sistemin 3B modeli, sağda ders kitabındaki gibi sade bir serbest cisim diyagramı açılır.

- **Kuvveti ucundan tut, çek.** Tepkiler ve çubuk kuvvetleri anında değişir.
- **Sayıya tıkla, yenisini yaz.** Yük, ölçü, açı, kütle. `28*g` gibi işlemler de olur.
- **Parçaya tıkla.** Serbest cisim o parçaya geçer. Kafeste düğüme ya da kesime bakabilirsin.
- **Renge bak.** Turuncu verilen yük, mor mesnet tepkisi, mavi çekme, kırmızı bası.

### Başla

1. [statik-atolyesi.skill](https://github.com/Kaptankoymat/ST3M/raw/main/statik-atolyesi.skill) dosyasını indir.
2. Claude'a skill olarak yükle ([nasıl yapılır?](https://support.claude.com/en/articles/12512180-use-skills-in-claude)).
3. Sorunun fotoğrafını at, "bu soruyu modelle" de.

Her soru yalnız senin gördüğün, ayrı bir sayfada açılır. Skill uygulamanın güncel dosyalarını bu depodan kendisi alır.

Claude kullanmadan denemek için [bu dosyayı](https://github.com/Kaptankoymat/ST3M/raw/main/skill/assets/statik-atolyesi.html) indirip tarayıcıda aç. Altı örnekle çevrimdışı çalışır.

### Hangi konular var?

| Var | Henüz yok |
|---|---|
| Parçacık ve rijit cisim dengesi, 2B ve 3B | Sürtünme |
| Kafes: düğüm ve kesim yöntemi | Ağırlık merkezi, atalet momenti |
| Çerçeve, makine, makara | Vektör toplama, kuvvet sistemi indirgeme |
| Kablo ve yay | Eğri eksenli elemanda diyagram |
| Düz kirişte N, V, M diyagramı | İngilizce arayüz |

### Sonuca ne kadar güvenebilirsin?

Modeli yapay zekâ kurar, **sayıları kod hesaplar** ve dengeyi ayrıca doğrular. Kodun yakalayamadığı tek şey şeklin yanlış okunmasıdır. Bu yüzden ortam izin verirse ikinci bir yapay zekâ aynı şekli bağımsız okur ve sonuçlar karşılaştırılır. Sen de ekrandaki "Soru ve okunan veriler" listesine bir göz at.

### Kullandıkça hızlanır

Kurulan model akılda tutulur, benzer soru gelince yalnız farklar yazılır. Yeni model 3 soru boyunca hatırlanır. O sırada yeniden kullanılırsa 10 soru daha kalır, bu 10 soruda 2 kez daha kullanılırsa kalıcı olur. Hafıza sana ait bir sayfada durur, başkası görmez.

## Katkı

Yanlış modellenen bir soru gördüysen ya da fikrin varsa [issue aç](https://github.com/Kaptankoymat/ST3M/issues). Kodla ilgileniyorsan [CONTRIBUTING.md](CONTRIBUTING.md) dosyasından başla.

## Lisans

[MIT](LICENSE). Kullanabilir, değiştirebilir ve paylaşabilirsin; telif satırını koruman yeterli. 3B çizim için [three.js](https://threejs.org) kullanılıyor, o da MIT lisanslı.
