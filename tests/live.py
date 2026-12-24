"""Single-problem page: does the model build up as pieces are written, and open at the end?"""
import asyncio, glob, json, os, sys
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = sys.argv[1] if len(sys.argv) > 1 else None
MOCK = """
const M=/*DATA*/{},L=[];const snap=p=>({exists:p in M,id:p.split('/').pop(),data:()=>structuredClone(M[p]),metadata:{fromCache:false}})
const col=c=>({docs:Object.keys(M).filter(k=>k.startsWith(c+'/')).map(snap),metadata:{fromCache:false}})
window.__put=(p,d)=>{M[p]=d;for(const l of L)if(l.d===p)l.f(snap(p));else if(l.c&&p.startsWith(l.c+'/'))l.f(col(l.c))};window.__M=M
const db={doc:p=>({set:async d=>window.__put(p,structuredClone(d)),onSnapshot:f=>{L.push({d:p,f});setTimeout(()=>f(snap(p)))}}),collection:c=>({onSnapshot:f=>{L.push({c,f});setTimeout(()=>f(col(c)))}})}
window.claude={use:async n=>n==='db'?db:null}
"""
def cut_up(s):
    first = ['id', 'dim', 'up', 'units', 'title', 'given', 'params', 'solve', 'parts', 'points', 'bodies']; middle = ['connections', 'scenery']
    return [{k: s[k] for k in first if k in s}, {k: s[k] for k in middle if k in s}, {k: v for k, v in s.items() if k not in first + middle} | {'done': True}]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); errors = []
        async def open_page(data={}):
            c = await b.new_context(viewport={'width': 1366, 'height': 820}); g = await c.new_page(); g.on('pageerror', lambda e: errors.append(str(e)))
            await g.add_init_script(MOCK.replace('/*DATA*/{}', json.dumps(data))); await g.goto('file://' + ROOT + '/dist/statics-workshop.html', wait_until='domcontentloaded'); await g.wait_for_timeout(150); return g
        put = lambda g, p, d: g.evaluate('([p,d])=>__put(p,d)', [p, d]); state = lambda g: g.evaluate('__st3m.state()')
        for f in ('3-crane', '4-truss', '5-mast'):
            s = json.load(open(glob.glob(f'{ROOT}/examples/{f[0]}-*.json')[0])); B = cut_up(s); g = await open_page()
            async def shot(name):
                if OUT: await g.screenshot(path=f'{OUT}/{f}-{name}.png')
            # Before the problem arrives no other problem, list or example is visible
            assert (await state(g))['building'] and await g.locator('#build').is_visible() and not await g.locator('header').is_visible(); await shot('0')
            await put(g, 'scene/1', B[0]); await g.wait_for_timeout(500); assert await g.inner_text('#heading') == s['title']; await shot('1a')
            await g.wait_for_timeout(3600); await shot('1b'); n = await g.locator('#steps li').count()
            await put(g, 'scene/2', B[1]); await g.wait_for_timeout(3900); await shot('2'); assert await g.locator('#steps li').count() > n
            await put(g, 'scene/3', B[2]); await g.wait_for_timeout(1900); assert not await g.locator('#build').is_visible(); await shot('3')
            if s['dim'] == 2: assert await g.evaluate('__st3m.freeView.headOn()'), f
            t = next(x for x in await g.evaluate('__st3m.sysView.listHandles()') if x['what'] == 'tip'); kt = await g.locator('#system canvas').bounding_box(); x, y = kt['x'] + t['xy'][0], kt['y'] + t['xy'][1]
            before = (await state(g))['answers']; await g.mouse.move(x, y); await g.mouse.down(); await g.mouse.move(x + 4, y + 25); await g.wait_for_timeout(60); await g.mouse.up(); await g.wait_for_timeout(60)
            pulled = (await state(g))['answers']; assert pulled != before
            # If only text changes a pulled force stays; if the physics changes the model is renewed
            await put(g, 'scene/4', {'given': ['Corrected data']}); await g.wait_for_timeout(100); assert (await state(g))['answers'] == pulled and 'Corrected' in await g.inner_text('#info')
            k = next(k for k, v in s['params'].items() if isinstance(v, dict)); await put(g, 'scene/5', {'params': {k: s['params'][k]['value'] * 1.05}}); await g.wait_for_timeout(100); c = (await state(g))['answers']; assert c not in (pulled, before), c
            await g.wait_for_timeout(1400); m = await g.evaluate('__M["progress/last"]'); assert m['viewing'] and m['unknowns'] and m['values'], m
            # Opened later, the build is not replayed and the model opens at before
            g = await open_page(await g.evaluate('__M')); await g.wait_for_function('!__st3m.state().building', timeout=5000); assert not await g.locator('#steps li').count(); d = await state(g); assert not d['building'] and all(abs(d['answers'][q] - c[q]) < 1e-6 * max(1, abs(c[q])) for q in c), (d, c); await shot('4')
        print(json.dumps(m, ensure_ascii=False)[:700])
        # An unsolvable last piece does not break the page; it opens when the correction arrives
        g = await open_page(); s = json.load(open(ROOT + '/examples/3-crane.json')); B = cut_up(s); await put(g, 'scene/1', B[0]); await put(g, 'scene/2', {'connections': s['connections'][:2]}); await put(g, 'scene/3', B[2]); await g.wait_for_timeout(2500)
        assert 'corrections' in await g.inner_text('#status'); await put(g, 'scene/4', {'connections': s['connections'][2:]}); await g.wait_for_timeout(1200); assert not (await state(g))['building']
        # A scene in one piece (built from memory) and hostile content: it must stay text
        g = await open_page(); s |= {'id': 'xss', 'title': '<img src=x onerror=window.__x=1>', 'question': '<script>window.__x=1</script>', 'image': 'javascript:1', 'given': ['<img src=x onerror=window.__x=1>'], 'done': True}
        s['loads'][0]['name'] = '<b onclick=1>W</b>'; await put(g, 'scene/1', s); await g.wait_for_timeout(2200); assert not (await state(g))['building']
        await g.locator('#forces button.edit').first.click(); assert await g.inner_text('#editor-name') == s['loads'][0]['name']
        assert await g.evaluate('window.__x===undefined') and not await g.locator('#info img').count() and not await g.locator('#editor b').count()
        assert not errors, errors
        # Memory page
        g = await (await b.new_context(viewport={'width': 700, 'height': 600})).new_page(); g.on('pageerror', lambda e: errors.append(str(e))); await g.add_init_script(MOCK); await g.goto('file://' + ROOT + '/src/memory.html'); await g.wait_for_timeout(150); assert 'No models yet' in await g.inner_text('main')
        await put(g, 'memory/library', {'counter': 4, 'active': [{'id': 'a', 'title': 'Engine hoist', 'stage': 'fresh', 'expires': 6, 'summary': '2D, arm; pin'}, {'id': 'b', 'title': 'Beam', 'stage': 'permanent', 'summary': '2D'}], 'archive': [{'id': 'c', 'title': 'Old', 'summary': '3D'}]}); m = await g.inner_text('main'); assert '2 more problems' in m and 'Permanent' in m and 'Archive' in m, m
        if OUT: await g.screenshot(path=f'{OUT}/memory.png')
        assert not errors, errors; await b.close(); print('Live build test passed')
asyncio.run(main())
