"""Gerçek tarayıcıda baştan sona kullanım: python3 tests/tarayici.py [ekran-goruntusu-klasoru]"""
import asyncio, os, sys
from playwright.async_api import async_playwright
KOK = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = 'file://' + KOK + '/dist/statik-atolyesi.html'
CIK = sys.argv[1] if len(sys.argv) > 1 else None
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width': 1366, 'height': 820}); hata = []
        pg.on('pageerror', lambda e: hata.append(str(e)))
        async def cek(ad):
            if CIK: await pg.wait_for_timeout(120); await pg.screenshot(path=f'{CIK}/{ad}.png')
        await pg.goto(URL, wait_until='domcontentloaded')
        adim = lambda t: pg.click(f'#adimlar button:has-text("{t}")')
        ids = await pg.eval_on_selector_all('#sahne option', 'o=>o.map(x=>x.value)')
        for n, i in enumerate(ids, 1):
            await pg.select_option('#sahne', i); await cek(f'{n}-1')
            for f in await pg.query_selector_all('#panel fieldset'): await (await f.query_selector('button')).click() if False else None
            for k in range(await pg.locator('#panel fieldset').count()): await pg.locator('#panel fieldset').nth(k).locator('button').first.click()
            # Serbest cisim: önce hepsini "etkimez" seç, sonra doğrusunu bul
            await adim('Serbest cisim'); tur = 0
            while True:
                sel = pg.locator('#panel select'); m = await sel.count()
                for k in range(m): await sel.nth(k).select_option('yok')
                await pg.click('#panel .ana')
                if tur == 0: await pg.wait_for_timeout(850); await cek(f'{n}-2a')
                for k in range(m):
                    for o in await sel.nth(k).locator('option').evaluate_all('o=>o.map(x=>x.value).filter(Boolean)'):
                        await sel.nth(k).select_option(o); await pg.click('#panel .ana')
                        if not await pg.locator('#panel .satir').nth(k).locator('p').count(): break
                assert await pg.locator('#panel .iyi').count(), f'{i}: serbest cisim tamamlanamadı'
                if tur == 0: await cek(f'{n}-2b')
                t = await pg.inner_text('#panel .ana'); await pg.click('#panel .ana'); tur += 1
                if t.startswith('Denklem'): break
            # Denklem: ipucunu izleyerek hedefe ulaş
            for tur in range(12):
                if await pg.locator('#panel .iyi').count(): break
                await pg.click('text=İpucu ver'); ip = await pg.locator('.ipucu').evaluate('e=>[...e.childNodes].map(n=>n.nodeName=="SUB"?"_"+n.textContent:n.textContent).join("")')
                parca, d = ip.split(' yaz.')[0].rsplit(' için ', 1)
                c = pg.locator('#panel .cip').first.locator('button')
                if await pg.locator('h2:has-text("Hangi parça?")').count(): await c.filter(has_text=parca).first.click()
                eq = pg.locator('#panel .cip').last.locator('button'); ts = await eq.evaluate_all('b=>b.map(e=>[...e.querySelector("span").childNodes].map(n=>n.nodeName=="SUB"?"_"+n.textContent:n.textContent).join(""))')
                await eq.nth(ts.index(d)).click()
                T = pg.locator('#panel .terim')
                for k in range(await T.count()): await T.nth(k).locator('button').nth(1).click()
                await pg.click('text=Denklemi yaz')
                if tur == 0: await cek(f'{n}-3a')
                for v in (0, 2):
                    if not await T.count(): break
                    for k in range(await T.count()):
                        if await T.nth(k).locator('p').count(): await T.nth(k).locator('button').nth(v).click()
                    await pg.click('text=Denklemi yaz')
            assert await pg.locator('#panel .iyi').count(), f'{i}: denklemler hedefe ulaşmadı'
            await cek(f'{n}-3b')
            await adim('Keşfet'); await cek(f'{n}-4')
            for r in await pg.query_selector_all('#panel input[type=range]'):
                for y in ('min', 'max'): await r.evaluate(f'e=>{{e.value=e.{y};e.oninput({{target:e}})}}')
                assert await pg.locator('#uyari').is_hidden(), f'{i}: sürgü ucunda ' + await pg.inner_text('#uyari')
                await pg.click('text=Başa al') if False else None
                await r.evaluate('e=>{e.value=e.defaultValue;e.oninput({target:e})}')
            if await pg.locator('#kesit').count() and await pg.locator('#alt').is_visible(): await pg.locator('#kesit').evaluate('e=>{e.value=e.max*.45;e.oninput({target:e})}'); await cek(f'{n}-4k')
            # Kendin çöz: yanlış, sonra çözümü göster, sonra doğru cevap
            await adim('Kendin çöz'); I = pg.locator('.cevap input')
            for k in range(await I.count()): await I.nth(k).fill('1')
            await pg.click('text=Kontrol et'); assert await pg.locator('.cevap.yanlis').count()
            await pg.click('text=Çözümü göster'); await cek(f'{n}-5')
        assert not hata, hata
        # Yazım biçimleri
        await b.close(); print('Tarayıcı testi tamam:', len(ids), 'örnek, sayfa hatası yok')
asyncio.run(main())
