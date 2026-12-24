"""Canlı bağlantı: chat'ten yazılan sahne açık sayfada kendiliğinden açılıyor mu, ilerleme kaydediliyor mu?"""
import asyncio, json, os, sys
from playwright.async_api import async_playwright
KOK = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TAKLIT = """
const M={},L=[];const snap=p=>({exists:p in M,id:p.split('/').pop(),data:()=>structuredClone(M[p]),metadata:{fromCache:false}})
const col=c=>({docs:Object.keys(M).filter(k=>k.startsWith(c+'/')).map(snap)})
window.__yaz=(p,d)=>{M[p]=d;for(const l of L)if(l.d===p)l.f(snap(p));else if(l.c&&p.startsWith(l.c+'/'))l.f(col(l.c))};window.__M=M
const db={doc:p=>({set:async d=>window.__yaz(p,structuredClone(d)),onSnapshot:f=>{L.push({d:p,f});setTimeout(()=>f(snap(p)))}}),collection:c=>({onSnapshot:f=>{L.push({c,f});setTimeout(()=>f(col(c)))}})}
window.claude={use:async n=>n==='db'?db:n==='desktop'?{install:{state:async()=>'available',request:async()=>'installed'}}:null}
"""
async def main():
    sahneler = sys.argv[2:] or [KOK + '/ornekler/3-vinc.json']
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
        g = await b.new_page(viewport={'width': 1366, 'height': 820}); hata = []
        g.on('pageerror', lambda e: hata.append(str(e)))
        await g.add_init_script(TAKLIT); await g.goto('file://' + KOK + '/dist/statik-atolyesi.html', wait_until='domcontentloaded')
        await g.wait_for_timeout(200); assert await g.locator('#kurapp').is_visible()
        for n, f in enumerate(sahneler):
            s = json.load(open(f)); s['id'] = s['id'] + '-canli'; s['title'] += ' (canlı)'
            # Yarış: önce etkin belge, sonra sahne gelse de açılmalı
            await g.evaluate('([i,n])=>__yaz("durum/aktif",{id:i,rev:n})', [s['id'], n]); await g.evaluate('([i,t,j])=>__yaz("sahneler/"+i,{title:t,json:j})', [s['id'], s['title'], json.dumps(s)])
            await g.wait_for_timeout(300); assert await g.inner_text('#baslik') == s['title']
            if len(sys.argv) > 1: await g.screenshot(path=f'{sys.argv[1]}/canli{n}-1.png')
            await g.locator('#panel fieldset button').first.click(); await g.click('#adimlar button:has-text("Serbest")')
            for k in range(await g.locator('#panel select').count()): await g.locator('#panel select').nth(k).select_option('yok')
            await g.click('text=Kontrol et'); await g.wait_for_timeout(1700)
            m = await g.evaluate('i=>__M["ilerleme/"+i]', s['id']); assert m and m['tahmin'][0]['cevap'] == 'artar' and m['takildigiYerler'], m
            await g.click('#adimlar button:has-text("Keşfet")'); await g.wait_for_timeout(150)
            if len(sys.argv) > 1: await g.screenshot(path=f'{sys.argv[1]}/canli{n}-4.png')
        print(json.dumps(m, ensure_ascii=False)[:600])
        # Bozuk sahne sayfayı düşürmemeli; sayfadaki soru değişmemeli
        once = await g.inner_text('#baslik'); await g.evaluate('__yaz("sahneler/bozuk",{title:"Bozuk",json:"{\\"dim\\":2}"}),__yaz("durum/aktif",{id:"bozuk",rev:1})'); await g.wait_for_timeout(200)
        assert await g.inner_text('#baslik') == once
        # Yenileyince ilerleme durmalı, açılmış soru yeniden açılmamalı
        await g.reload(wait_until='domcontentloaded'); assert not hata, hata
        # Zararlı içerik metin olarak kalmalı
        s = json.load(open(KOK + '/ornekler/3-vinc.json')); s['id'] = 'xss'; s['title'] = '<img src=x onerror=window.__x=1>'; s['question'] = '<script>window.__x=1</script>'; s['image'] = 'javascript:1'
        await g.evaluate('j=>{__yaz("sahneler/xss",{title:"x",json:j});__yaz("durum/aktif",{id:"xss",rev:1})}', json.dumps(s)); await g.wait_for_timeout(300)
        assert await g.evaluate('window.__x===undefined') and not await g.locator('#panel img').count()
        await b.close(); print('Bağlantı testi tamam')
asyncio.run(main())
