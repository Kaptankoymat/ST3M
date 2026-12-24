# ST3M

Statik sorularını 3B modelleyip adım adım öğreten uygulama ve Claude skill'i. Öğrenci cevabı okumamalı, bulmalı.

- Kaynak `src/` içinde. `skill/scripts`, `skill/assets` ve `skill/ornekler` derleme çıktısıdır, elle değiştirme; `npm run build` üretir.
- Her değişiklikten sonra `npm test`. Arayüz değiştiyse `python3 tests/tarayici.py` ve `python3 tests/baglanti.py`.
- Sayıları her zaman kod hesaplar. Tahmin cevabı, ipucu ve çözüm yolu sahneye elle yazılmaz.
- Sahne dilini değiştirirsen `skill/references/sahne-dili.md` dosyasını da güncelle ve eski sahnelerin açılmasını koru.
- Sahne metni dışarıdan gelir: ekrana yalnız `textContent` ile yaz.
- Kitap ya da ders notu içeriği ekleme.
