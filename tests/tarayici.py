"""Gerçek tarayıcıda gerçek fareyle: python3 tests/tarayici.py [ekran-goruntusu-klasoru]"""
import asyncio, math, os, sys
from playwright.async_api import async_playwright
KOK = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CIK = sys.argv[1] if len(sys.argv) > 1 else None
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
        g = await b.new_page(viewport={'width': 1366, 'height': 820}); hata = []
        g.on('pageerror', lambda e: hata.append(str(e)))
        await g.goto('file://' + KOK + '/dist/statik-atolyesi.html', wait_until='domcontentloaded')
        durum = lambda: g.evaluate('__statik.durum()')
        async def cek(ad):
            if CIK: await g.wait_for_timeout(80); await g.screenshot(path=f'{CIK}/{ad}.png')
        async def tut(pencere, tip, kimlik, dx, dy, birak=True):
            t = next(x for x in await g.evaluate(f'__statik.{pencere}.tutamaklar()') if x['tip'] == tip and x['id'] == kimlik)
            k = await g.locator(f'#{pencere} canvas').bounding_box(); x, y = k['x'] + t['xy'][0], k['y'] + t['xy'][1]
            await g.mouse.move(x, y); await g.mouse.down(); await g.mouse.move(x + dx / 2, y + dy / 2); await g.wait_for_timeout(40); await g.mouse.move(x + dx, y + dy); await g.wait_for_timeout(60)
            if birak: await g.mouse.up(); await g.wait_for_timeout(40)
        yakin = lambda a, b, t=.02: abs(a - b) <= t * max(1, abs(b))
        # Her örnekte her parça açılabilmeli, sürgü uçları hata vermemeli
        for i in await g.eval_on_selector_all('#sahne option', 'o=>o.map(x=>x.value)'):
            await g.select_option('#sahne', i); assert not (await durum())['uyari'], i
            for k in range(await g.locator('#cipler button:visible').count()): await g.locator('#cipler button').nth(k).click(); assert await g.locator('#tablo li').count(), i
            for r in await g.query_selector_all('.surgu input'):
                for u in ('min', 'max'): await r.evaluate(f'e=>{{e.value=e.{u};e.oninput({{target:e}})}}'); assert not (await durum())['uyari'], (i, u)
                await r.evaluate('e=>{e.value=e.defaultValue;e.oninput({target:e})}')
        # Sayının üstüne tıkla, yeni değer yaz: yük, ölçü, açı, sürgü
        async def yazdir(yer, metin, tus='Enter'): await g.locator(yer).first.click(); await g.fill('#yeni', metin); await g.keyboard.press(tus); await g.wait_for_timeout(40)
        await g.select_option('#sahne', 'balkon-kirisi'); await yazdir('#sis .et.kuv.duz:has-text("P")', '9'); d = await durum(); assert yakin(d['vals']['P'], 9) and yakin(d['cevap']['A.fy'] + d['cevap']['B.N'], 21), d
        await yazdir('#sis .et.olc:has-text("6 m")', '8'); d = await durum(); assert await g.locator('#sis .et.olc', has_text='8 m').count() and yakin(d['cevap']['A.fy'] + d['cevap']['B.N'], 25), d; await cek('kiris-yazma')
        await yazdir('.surgu .deger', '15 kN'); assert yakin((await durum())['vals']['P'], 15); await yazdir('#sis .et.olc:has-text("8 m")', '0'); assert await g.locator('#degistir').is_visible() and await g.inner_text('#olmadi'); await cek('kiris-hata'); await g.keyboard.press('Escape'); assert not await g.locator('#degistir').is_visible()
        await yazdir('#sis .et.kuv.duz:has-text("P")', '3', 'Escape'); assert yakin((await durum())['vals']['P'], 15); await g.click('#basaal'); assert yakin((await durum())['vals']['P'], 5) and await g.locator('#sis .et.olc', has_text='6 m').count()
        await g.select_option('#sahne', 'atolye-vinci'); once = (await durum())['cevap']; await yazdir('#sis .et.olc:has-text("1,6 m")', '2,2'); d = await durum(); assert yakin(d['cevap']['AB.T'], once['AB.T']) and await g.locator('#sis .et.olc', has_text='2,2 m').count(), d
        await yazdir('#tablo button.duz', '300*g'); d = await durum(); assert yakin(d['cevap']['AB.T'], once['AB.T'] * 2) and await g.locator('.deger.elle').count() == 1, d; await cek('vinc-yazma')
        await g.select_option('#sahne', 'yayli-lamba'); await yazdir('#sis .et.olc:has-text("°")', '50'); assert yakin((await durum())['vals']['a'], 50); assert not await g.locator('#sis .et.kuv.duz').count() == 0
        await g.select_option('#sahne', 'atolye-vinci'); assert not await g.locator('#sc .et.kuv.duz', has_text='C').count()
        # Kiriş: yükü yukarı uzat, tepkiler dengede kalmalı
        await g.select_option('#sahne', 'balkon-kirisi'); once = (await durum())['cevap']
        await tut('sis', 'uc', 'P', 0, -40); c = (await durum())['cevap']; dP = c['A.fy'] + c['B.N'] - 17
        assert dP > .5 and yakin(c['A.fx'], 0), c; assert yakin(c['B.N'], 9.6667 + dP * 2 / 6)
        # Aynı oku yatır: A'da yatay tepki doğmalı
        await tut('sis', 'uc', 'P', -90, 60, False); await cek('kiris-cekme'); await g.mouse.up(); c = (await durum())['cevap']; assert c['A.fx'] < -.5, c
        # Kaydır: B'ye yaklaşınca B tepkisi artmalı
        await g.click('#basaal'); assert (await durum())['cevap'] == once
        await tut('sis', 'nokta', 'C', 120, 0); c = (await durum())['cevap']; assert c['B.N'] > once['B.N'] + .5 and yakin(c['A.fy'] + c['B.N'], 17), c
        await g.click('#basaal'); await tut('sis', 'yayili', 'Q', 0, 30); c = (await durum())['cevap']; assert c['A.fy'] + c['B.N'] < 16.5, c
        await g.click('#diy'); await g.locator('#kesit').evaluate('e=>{e.value=e.max*.45;e.oninput({target:e})}'); await cek('kiris-diyagram'); await g.click('#diy')
        # Serbest cisim penceresinden de çekilebilmeli; iki pencere aynı sonucu göstermeli
        await g.select_option('#sahne', 'atolye-vinci'); once = (await durum())['cevap']; await tut('sc', 'uc', 'W', 0, 50); c = (await durum())['cevap']
        assert c['AB.T'] < once['AB.T'] * 1.1 and yakin(c['AB.T'] / once['AB.T'], c['D.fy'] / once['D.fy']), c; await cek('vinc-cekme')
        # Modelde direğe tıkla: serbest cisim ona geçmeli
        await g.click('#basaal'); k = await g.locator('#sis canvas').bounding_box(); n = [await g.locator('#sis .nok', has_text=x).bounding_box() for x in 'BD']; await g.mouse.click(n[1]['x'] + n[1]['width'] / 2 + 16, (n[0]['y'] + n[1]['y']) / 2 - 9); assert (await durum())['secili'] == 'direk', await durum(); await cek('vinc-direk')
        # Etki-tepki: C mafsalının işareti kolda ve direkte zıt görünmeli
        async def isaret(): return ['−' in x for x in (await g.locator('#tablo li', has_text='C mafsalı').locator('> span').inner_text()).split('=')[1:]]
        await g.locator('#cipler button').nth(0).click(); kol = await isaret(); await g.locator('#cipler button').nth(1).click(); assert await isaret() == [not x for x in kol] and len(kol) == 2, kol
        # Denge kurulamayan yönde ok son dengeli hâlinde kalmalı
        await g.select_option('#sahne', 'yayli-lamba'); await tut('sis', 'uc', 'W', 0, -190); assert 'kurulamıyor' in ((await durum())['uyari'] or ''), await durum(); await g.click('#basaal') if await g.locator('#basaal').is_visible() else None
        await tut('sis', 'uc', 'W', 0, 60); assert await g.locator('.deger.elle').count() == 1; await cek('lamba-cekme')
        # Kafeste yük oku çubuğun üstüne binmez, çekerken yan değiştirmez
        await g.select_option('#sahne', 'kopru-kafesi'); once = (await durum())['cevap']; await tut('sis', 'uc', 'P', 40, 10); c = (await durum())['cevap']; assert any(abs(c[k]) > .5 and abs(once[k]) < 1e-6 for k in c if k.endswith('.fx')), c; await cek('kafes-cekme'); await g.click('#basaal')
        # 3B: ok kendi doğrultusunda uzar; döndürünce iki pencere birlikte döner
        await g.select_option('#sahne', 'anten-diregi'); once = (await durum())['cevap']; await tut('sis', 'uc', 'F', -40, -8); c = (await durum())['cevap']; assert c['BC.T'] > once['BC.T'] * 1.1 and yakin(c['BC.T'], c['BD.T']), c
        await tut('sis', 'uc', 'F', 190, 38); assert 'gevşer' in ((await durum())['uyari'] or ''), await durum(); await cek('direk-gevsek'); await g.click('#basaal'); assert not (await durum())['uyari']
        await g.mouse.move(k['x'] + 40, k['y'] + 60); await g.mouse.down(); await g.mouse.move(k['x'] + 160, k['y'] + 90, steps=4); await g.mouse.up(); await cek('direk-donmus')
        await g.set_viewport_size({'width': 390, 'height': 844}); await g.select_option('#sahne', 'atolye-vinci'); await cek('telefon'); assert await g.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert not hata, hata
        await b.close(); print('Tarayıcı testi tamam')
asyncio.run(main())
