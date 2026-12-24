"""Real browser, real mouse: python3 tests/browser.py [screenshot-folder]"""
import asyncio, math, os, subprocess, sys, tempfile
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else None
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
        g = await b.new_page(viewport={'width': 1366, 'height': 820}); errors = []
        g.on('pageerror', lambda e: errors.append(str(e)))
        await g.goto('file://' + ROOT + '/dist/statics-workshop.html', wait_until='domcontentloaded')
        state = lambda: g.evaluate('__st3m.state()')
        async def shot(name):
            if OUT: await g.wait_for_timeout(80); await g.screenshot(path=f'{OUT}/{name}.png')
        async def drag(pane, what, id_, dx, dy, release=True):
            t = next(x for x in await g.evaluate(f'__st3m.{ {'system': 'sysView', 'free': 'freeView'}[pane] }.listHandles()') if x['what'] == what and x['id'] == id_)
            k = await g.locator(f'#{pane} canvas').bounding_box(); x, y = k['x'] + t['xy'][0], k['y'] + t['xy'][1]
            await g.mouse.move(x, y); await g.mouse.down(); await g.mouse.move(x + dx / 2, y + dy / 2); await g.wait_for_timeout(40); await g.mouse.move(x + dx, y + dy); await g.wait_for_timeout(60)
            if release: await g.mouse.up(); await g.wait_for_timeout(40)
        near = lambda a, b, t=.02: abs(a - b) <= t * max(1, abs(b))
        # Every part of every example must open, slider ends must not fail
        for i in await g.eval_on_selector_all('#picker option', 'o=>o.map(x=>x.value)'):
            await g.select_option('#picker', i); assert not (await state())['warnings'], i
            for k in range(await g.locator('#chips button:visible').count()): await g.locator('#chips button').nth(k).click(); assert await g.locator('#forces li').count(), i
            for r in await g.query_selector_all('.slider input'):
                for u in ('min', 'max'): await r.evaluate(f'e=>{{e.value=e.{u};e.oninput({{target:e}})}}'); assert not (await state())['warnings'], (i, u)
                await r.evaluate('e=>{e.value=e.defaultValue;e.oninput({target:e})}')
        # Click a number and type a new value: load, dimension, angle, slider
        async def type_over(where, text, key='Enter'): await g.locator(where).first.click(); await g.fill('#editor-value', text); await g.keyboard.press(key); await g.wait_for_timeout(40)
        await g.select_option('#picker', 'triangular-load-beam'); await type_over('#system .label.force.edit:has-text("P")', '9'); d = await state(); assert near(d['vals']['P'], 9) and near(d['answers']['A.fy'] + d['answers']['B.N'], 21), d
        await type_over('#system .label.dim:has-text("6 m")', '8'); d = await state(); assert await g.locator('#system .label.dim', has_text='8 m').count() and near(d['answers']['A.fy'] + d['answers']['B.N'], 25), d; await shot('beam-typing')
        await type_over('.slider .value', '15 kN'); assert near((await state())['vals']['P'], 15); await type_over('#system .label.dim:has-text("8 m")', '0'); assert await g.locator('#editor').is_visible() and await g.inner_text('#editor-error'); await shot('beam-error'); await g.keyboard.press('Escape'); assert not await g.locator('#editor').is_visible()
        await type_over('#system .label.force.edit:has-text("P")', '3', 'Escape'); assert near((await state())['vals']['P'], 15); await g.click('#reset'); assert near((await state())['vals']['P'], 5) and await g.locator('#system .label.dim', has_text='6 m').count()
        await g.select_option('#picker', 'workshop-crane'); before = (await state())['answers']; await type_over('#system .label.dim:has-text("1.6 m")', '2.2'); d = await state(); assert near(d['answers']['AB.T'], before['AB.T']) and await g.locator('#system .label.dim', has_text='2.2 m').count(), d
        await type_over('#forces button.edit', '300*g'); d = await state(); assert near(d['answers']['AB.T'], before['AB.T'] * 2) and await g.locator('.value.manual').count() == 1, d; await shot('crane-typing')
        await g.select_option('#picker', 'spring-lamp'); await type_over('#system .label.dim:has-text("°")', '50'); assert near((await state())['vals']['a'], 50); assert not await g.locator('#system .label.force.edit').count() == 0
        await g.select_option('#picker', 'workshop-crane'); assert not await g.locator('#free .label.force.edit', has_text='C').count()
        # Beam: stretch the load upwards, reactions must stay in equilibrium
        await g.select_option('#picker', 'triangular-load-beam'); before = (await state())['answers']
        await drag('system', 'tip', 'P', 0, -40); c = (await state())['answers']; dP = c['A.fy'] + c['B.N'] - 17
        assert dP > .5 and near(c['A.fx'], 0), c; assert near(c['B.N'], 9.6667 + dP * 2 / 6)
        # Tilt the same arrow: a horizontal reaction must appear at A
        await drag('system', 'tip', 'P', -90, 60, False); await shot('beam-drag'); await g.mouse.up(); c = (await state())['answers']; assert c['A.fx'] < -.5, c
        # Slide it: closer to B, the reaction at B must grow
        await g.click('#reset'); assert (await state())['answers'] == before
        await drag('system', 'point', 'C', 120, 0); c = (await state())['answers']; assert c['B.N'] > before['B.N'] + .5 and near(c['A.fy'] + c['B.N'], 17), c
        await g.click('#reset'); await drag('system', 'spread', 'Q', 0, 30); c = (await state())['answers']; assert c['A.fy'] + c['B.N'] < 16.5, c
        await g.click('#diagram'); await g.locator('#cut').evaluate('e=>{e.value=e.max*.45;e.oninput({target:e})}'); await shot('beam-diagram'); await g.click('#diagram')
        # Dragging must work in the free-body pane too, with the same result in both panes
        await g.select_option('#picker', 'workshop-crane'); before = (await state())['answers']; await drag('free', 'tip', 'W', 0, 50); c = (await state())['answers']
        assert c['AB.T'] < before['AB.T'] * 1.1 and near(c['AB.T'] / before['AB.T'], c['D.fy'] / before['D.fy']), c; await shot('crane-drag')
        # Click the post in the model: the free body must switch to it
        await g.click('#reset'); k = await g.locator('#system canvas').bounding_box(); n = [await g.locator('#system .point', has_text=x).bounding_box() for x in 'BD']; await g.mouse.click(n[1]['x'] + n[1]['width'] / 2 + 16, (n[0]['y'] + n[1]['y']) / 2 - 9); assert (await state())['selected'] == 'post', await state(); await shot('crane-post')
        # Action-reaction: pin C must have opposite signs on the arm and on the post
        async def signs(): return ['−' in x for x in (await g.locator('#forces li', has_text='Pin C').locator('> span').inner_text()).split('=')[1:]]
        await g.locator('#chips button').nth(0).click(); arm = await signs(); await g.locator('#chips button').nth(1).click(); assert await signs() == [not x for x in arm] and len(arm) == 2, arm
        # In a direction without equilibrium the arrow must stay at its last valid position
        await g.select_option('#picker', 'spring-lamp'); await drag('system', 'tip', 'W', 0, -190); assert 'not possible' in ((await state())['warnings'] or ''), await state(); await g.click('#reset') if await g.locator('#reset').is_visible() else None
        await drag('system', 'tip', 'W', 0, 60); assert await g.locator('.value.manual').count() == 1; await shot('lamp-drag')
        # In a truss a load arrow does not cover a member and does not switch sides while dragged
        await g.select_option('#picker', 'bridge-truss'); before = (await state())['answers']; await drag('system', 'tip', 'P', 40, 10); c = (await state())['answers']; assert any(abs(c[k]) > .5 and abs(before[k]) < 1e-6 for k in c if k.endswith('.fx')), c; await shot('truss-drag'); await g.click('#reset')
        # 3D: an arrow stretches along its own line; both panes rotate together
        await g.select_option('#picker', 'antenna-mast'); before = (await state())['answers']; await drag('system', 'tip', 'F', -40, -8); c = (await state())['answers']; assert c['BC.T'] > before['BC.T'] * 1.1 and near(c['BC.T'], c['BD.T']), c
        await drag('system', 'tip', 'F', 190, 38); assert 'slack' in ((await state())['warnings'] or ''), await state(); await shot('mast-slack'); await g.click('#reset'); assert not (await state())['warnings']
        await g.mouse.move(k['x'] + 40, k['y'] + 60); await g.mouse.down(); await g.mouse.move(k['x'] + 160, k['y'] + 90, steps=4); await g.mouse.up(); await shot('mast-rotated')
        await g.set_viewport_size({'width': 390, 'height': 844}); await g.select_option('#picker', 'workshop-crane'); await shot('phone'); assert await g.evaluate('document.documentElement.scrollWidth<=innerWidth')
        # A scene embedded in a file: ropes carry the loads, the angle follows the force that is turned by hand
        await g.set_viewport_size({'width': 1366, 'height': 820}); page = os.path.join(tempfile.mkdtemp(), 'hook.html')
        subprocess.run(['node', ROOT + '/dist/statics.mjs', 'embed', ROOT + '/tests/scenes/hook.json', ROOT + '/dist/statics-workshop.html', page], check=True, capture_output=True)
        await g.goto('file://' + page, wait_until='domcontentloaded'); assert await g.inner_text('#heading') == 'Hook with two ropes' and await g.locator('#system .label.dim', has_text='20°').count(); await shot('hook')
        async def tip(pane, id_): return next(x['xy'] for x in await g.evaluate(f'__st3m.{pane}.listHandles()') if x['id'] == id_)
        before = await tip('sysView', 'F1'); await drag('system', 'tip', 'F1', 70, 60); d = await state(); after = await tip('sysView', 'F1'); await shot('hook-drag')
        assert abs(after[0] - before[0] - 70) < 15 and abs(after[1] - before[1] - 60) < 15, (before, after)
        assert not await g.locator('#system .label.dim', has_text='20°').count() and await g.locator('#system .label.dim', has_text='°').count() == 2
        await g.locator('#system .label.dim.edit').first.click(); await g.fill('#editor-value', '20'); await g.keyboard.press('Enter'); await g.wait_for_timeout(40); assert near((await state())['vals']['a'], 20) and await g.locator('#system .label.dim', has_text='20°').count()
        assert not errors, errors
        await b.close(); print('Browser test passed')
asyncio.run(main())
