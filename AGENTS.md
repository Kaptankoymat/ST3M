# ST3M (System To 3D Model)

Mühendislik sorularını elle oynanabilen modellere çeviren atölyeler. İlki Statik Atölyesi, sırada termodinamik var.

Statik Atölyesi: statik sorularını çekip oynanabilen 3B modele çeviren uygulama ve Claude skill'i. En önemli iş: serbest cisim diyagramının sistemle örtüşmesi ve bakınca anlaşılması. Ekranı sade tut; soru-cevap adımı ekleme.

- Kaynak `src/` içinde. `skill/scripts`, `skill/assets` ve `skill/ornekler` derleme çıktısıdır, elle değiştirme; `npm run build` üretir.
- Her değişiklikten sonra `npm test`. Arayüz değiştiyse `python3 tests/tarayici.py` ve `python3 tests/baglanti.py`.
- Sayıları her zaman kod hesaplar. Sahneye elle cevap yazılmaz.
- Sahne dilini değiştirirsen `skill/references/sahne-dili.md` dosyasını da güncelle ve eski sahnelerin açılmasını koru.
- Model hafızasının kuralı `src/hafiza.mjs` içindedir (3 soru, 10 soru, kalıcı, arşiv). Sayımı kod yapar, skill metnine bırakma.
- Sahne metni dışarıdan gelir: ekrana yalnız `textContent` ile yaz.
- Kitap ya da ders notu içeriği ekleme.
- Uygulama değişince yalnız üzerinde çalışılan sorunun sayfasını güncelle; eski soru sayfalarına dokunma.
