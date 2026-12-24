"""Tek soruluk sayfa: bölümler yazıldıkça model gözün önünde kuruluyor mu, sonra açılıyor mu?"""
import asyncio, glob, json, os, sys
from playwright.async_api import async_playwright
KOK = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); CIK = sys.argv[1] if len(sys.argv) > 1 else None
TAKLIT = """
const M=/*VERI*/{},L=[];const snap=p=>({exists:p in M,id:p.split('/').pop(),data:()=>structuredClone(M[p]),metadata:{fromCache:false}})
const col=c=>({docs:Object.keys(M).filter(k=>k.startsWith(c+'/')).map(snap),metadata:{fromCache:false}})
window.__yaz=(p,d)=>{M[p]=d;for(const l of L)if(l.d===p)l.f(snap(p));else if(l.c&&p.startsWith(l.c+'/'))l.f(col(l.c))};window.__M=M
const db={doc:p=>({set:async d=>window.__yaz(p,structuredClone(d)),onSnapshot:f=>{L.push({d:p,f});setTimeout(()=>f(snap(p)))}}),collection:c=>({onSnapshot:f=>{L.push({c,f});setTimeout(()=>f(col(c)))}})}
window.claude={use:async n=>n==='db'?db:null}
"""
def bol(s):
    ilk = ['id', 'dim', 'up', 'units', 'title', 'given', 'params', 'solve', 'parts', 'points', 'bodies']; orta = ['connections', 'scenery']
    return [{k: s[k] for k in ilk if k in s}, {k: s[k] for k in orta if k in s}, {k: v for k, v in s.items() if k not in ilk + orta} | {'son': True}]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); hata = []
        async def ac(veri={}):
            c = await b.new_context(viewport={'width': 1366, 'height': 820}); g = await c.new_page(); g.on('pageerror', lambda e: hata.append(str(e)))
            await g.add_init_script(TAKLIT.replace('/*VERI*/{}', json.dumps(veri))); await g.goto('file://' + KOK + '/dist/statik-atolyesi.html', wait_until='domcontentloaded'); await g.wait_for_timeout(150); return g
        yaz = lambda g, p, d: g.evaluate('([p,d])=>__yaz(p,d)', [p, d]); durum = lambda g: g.evaluate('__statik.durum()')
        for f in ('3-vinc', '4-kafes', '5-direk'):
            s = json.load(open(glob.glob(f'{KOK}/ornekler/{f[0]}-*.json')[0])); B = bol(s); g = await ac()
            async def cek(ad):
                if CIK: await g.screenshot(path=f'{CIK}/{f}-{ad}.png')
            # Soru gelmeden: başka soru, liste ya da örnek görünmez
            assert (await durum(g))['kuruluyor'] and await g.locator('#kurulum').is_visible() and not await g.locator('header').is_visible(); await cek('0')
            await yaz(g, 'sahne/1', B[0]); await g.wait_for_timeout(500); assert await g.inner_text('#baslik') == s['title']; await cek('1a')
            await g.wait_for_timeout(3600); await cek('1b'); n = await g.locator('#adimlar li').count()
            await yaz(g, 'sahne/2', B[1]); await g.wait_for_timeout(3900); await cek('2'); assert await g.locator('#adimlar li').count() > n
            await yaz(g, 'sahne/3', B[2]); await g.wait_for_timeout(1900); assert not await g.locator('#kurulum').is_visible(); await cek('3')
            if s['dim'] == 2: assert await g.evaluate('__statik.sc.karsidan()'), f
            t = next(x for x in await g.evaluate('__statik.sis.tutamaklar()') if x['tip'] == 'uc'); kt = await g.locator('#sis canvas').bounding_box(); x, y = kt['x'] + t['xy'][0], kt['y'] + t['xy'][1]
            once = (await durum(g))['cevap']; await g.mouse.move(x, y); await g.mouse.down(); await g.mouse.move(x + 4, y + 25); await g.wait_for_timeout(60); await g.mouse.up(); await g.wait_for_timeout(60)
            cekili = (await durum(g))['cevap']; assert cekili != once
            # Yalnız açıklama değişirse çekilen kuvvet durur; fizik değişirse model yenilenir
            await yaz(g, 'sahne/4', {'given': ['Düzeltilmiş veri']}); await g.wait_for_timeout(100); assert (await durum(g))['cevap'] == cekili and 'Düzeltilmiş' in await g.inner_text('#bilgi')
            k = next(k for k, v in s['params'].items() if isinstance(v, dict)); await yaz(g, 'sahne/5', {'params': {k: s['params'][k]['value'] * 1.05}}); await g.wait_for_timeout(100); c = (await durum(g))['cevap']; assert c not in (cekili, once), c
            await g.wait_for_timeout(1400); m = await g.evaluate('__M["ilerleme/son"]'); assert m['bakilanCisim'] and m['bilinmeyenler'] and m['degerler'], m
            # Sonradan açılınca kurulum yeniden oynatılmaz, model hemen açılır
            g = await ac(await g.evaluate('__M')); await g.wait_for_function('!__statik.durum().kuruluyor', timeout=5000); assert not await g.locator('#adimlar li').count(); d = await durum(g); assert not d['kuruluyor'] and all(abs(d['cevap'][q] - c[q]) < 1e-6 * max(1, abs(c[q])) for q in c), (d, c); await cek('4')
        print(json.dumps(m, ensure_ascii=False)[:700])
        # Çözülemeyen son bölüm sayfayı düşürmez, düzeltme gelince açılır
        g = await ac(); s = json.load(open(KOK + '/ornekler/3-vinc.json')); B = bol(s); await yaz(g, 'sahne/1', B[0]); await yaz(g, 'sahne/2', {'connections': s['connections'][:2]}); await yaz(g, 'sahne/3', B[2]); await g.wait_for_timeout(2500)
        assert 'düzeltme' in await g.inner_text('#durum'); await yaz(g, 'sahne/4', {'connections': s['connections'][2:]}); await g.wait_for_timeout(1200); assert not (await durum(g))['kuruluyor']
        # Tek parça gelen (hafızadan kurulan) sahne ve zararlı içerik: metin olarak kalmalı
        g = await ac(); s |= {'id': 'xss', 'title': '<img src=x onerror=window.__x=1>', 'question': '<script>window.__x=1</script>', 'image': 'javascript:1', 'given': ['<img src=x onerror=window.__x=1>'], 'son': True}
        s['loads'][0]['name'] = '<b onclick=1>W</b>'; await yaz(g, 'sahne/1', s); await g.wait_for_timeout(2200); assert not (await durum(g))['kuruluyor']
        await g.locator('#tablo button.duz').first.click(); assert await g.inner_text('#neyi') == s['loads'][0]['name']
        assert await g.evaluate('window.__x===undefined') and not await g.locator('#bilgi img').count() and not await g.locator('#degistir b').count()
        assert not hata, hata
        # Hafıza sayfası
        g = await (await b.new_context(viewport={'width': 700, 'height': 600})).new_page(); g.on('pageerror', lambda e: hata.append(str(e))); await g.add_init_script(TAKLIT); await g.goto('file://' + KOK + '/src/hafiza.html'); await g.wait_for_timeout(150); assert 'Henüz model yok' in await g.inner_text('main')
        await yaz(g, 'durum/kutuphane', {'sayac': 4, 'aktif': [{'id': 'a', 'ad': 'Motor vinci', 'asama': 'yeni', 'bitis': 6, 'ozet': '2B, kol; mafsal'}, {'id': 'b', 'ad': 'Kiriş', 'asama': 'kalici', 'ozet': '2B'}], 'arsiv': [{'id': 'c', 'ad': 'Eski', 'ozet': '3B'}]}); m = await g.inner_text('main'); assert '2 soru daha' in m and 'Kalıcı' in m and 'Arşiv' in m, m
        if CIK: await g.screenshot(path=f'{CIK}/hafiza.png')
        assert not hata, hata; await b.close(); print('Bağlantı testi tamam')
asyncio.run(main())
